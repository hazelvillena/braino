// What Braino knows and does. The markup is in view.mjs and the planning rules are in model.mjs.
import { mount } from './dom.mjs';
import { suggestIcon } from './icons.mjs';
import {
  addDays,
  captureTask,
  carryOn,
  dayKey,
  findCategory,
  goalToNudge,
  isOver,
  isYear,
  moveTask,
  normalize,
  normalizeGoals,
  normalizeViews,
  parseCapture,
  parseEdit,
  parseList,
  placeOf,
  planFor,
  quarterName,
  quarterOf,
  reminderPeriod,
  replaceCategory,
  restoreOrder,
  soonestFirst,
  tasksIn,
  yearOf,
} from './model.mjs';
import { draw } from './view.mjs';

const native = window.brainoNativeData;
const postNative = (message) => window.webkit.messageHandlers.braino.postMessage(message);
const previewKey = 'braino-preview-v3';
const wide = 620;
const spring = 'cubic-bezier(.2,1.25,.4,1)';

/** What the browser preview starts with. The Mac app starts with whatever is saved. */
function demo() {
  const today = dayKey(),
    goal = 'goal-ten-users';
  return {
    tasks: [
      captureTask('Send the invoice', { date: today, bucket: 'Work' }),
      captureTask('Call the dentist', { date: today }),
      captureTask('Draft the launch post', { date: addDays(today, 2), goal }),
      captureTask('Learn to make focaccia', { plan: 'someday' }),
    ],
    goals: [{ id: goal, title: 'Reach ten users', when: quarterOf(), created: today }],
    categories: ['Work'],
  };
}
function load() {
  if (native) return native;
  try {
    const stored = JSON.parse(localStorage.getItem(previewKey));
    if (stored) return stored;
    const earlier = JSON.parse(localStorage.getItem('braino-preview-v2'));
    if (earlier) return { tasks: earlier };
  } catch {}
  return demo();
}

export class Braino {
  constructor(host) {
    const data = load(),
      goals = normalizeGoals(data.goals),
      // A step whose goal is gone would show up nowhere, so it becomes an ordinary task.
      tasks = normalize(data.tasks || []).map((t) =>
        t.goal && !goals.some((g) => g.id === t.goal) ? { ...t, goal: null } : t,
      ),
      setup = data.setup || {},
      categories = [
        ...new Set([...(data.categories || []), ...tasks.map((t) => t.bucket).filter(Boolean)]),
      ].sort();
    this.host = host;
    this.state = {
      // Saved
      tasks,
      goals,
      categories,
      views: normalizeViews(setup.views, categories),
      remind: ['Mondays', 'Monthly', 'Never'].includes(setup.remind) ? setup.remind : 'Mondays',
      nudged: setup.nudged || null,
      seen: !!setup.seen, // Whether assistants may read the list.
      pinned: !!data.floating,
      // On screen
      day: dayKey(),
      view: 'today',
      span: quarterOf(),
      width: innerWidth,
      height: innerHeight,
      drafts: {},
      asText: {},
      halves: {}, // Steps typed but not added yet, by goal.
      leaving: {}, // Rows on their way out: { kind, height, token, open }.
      fresh: {},
      kept: [], // Goals carried on today, which still answer in the quarter they left.
      welcome: data.welcome || 'done',
      shortcut: data.shortcut || '⌃ Space',
      helper: data.helper || '/Applications/Braino.app/Contents/MacOS/braino-mcp',
      assistants: data.assistants || [],
      assistant: null,
      problem: data.error || '',
      ghosts: [],
    };
    this.readOnly = !!data.readOnly;
    this.history = [];
    this.effects = [];
    this.saved = this.toSave();
    this.state.nudge = this.nextNudge();
    this.want = 'new-today';
    this.render();
    this.listen();
  }

  // ---------- drawing
  set(changes) {
    this.state = { ...this.state, ...changes };
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => this.render());
  }
  render() {
    this.queued = false;
    mount(this.host, [draw(this)]);
    this.el = this.host.firstElementChild;
    this.settle();
    this.save();
  }
  find(selector) {
    return this.el?.querySelector(selector);
  }
  /** The control with this `data-k`. A category in it can hold any character. */
  byKey(key) {
    return this.find(`[data-k="${CSS.escape(key)}"]`);
  }
  finds(selector) {
    return this.el ? [...this.el.querySelectorAll(selector)] : [];
  }
  calm() {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  later(ms, act) {
    this.effects.push(setTimeout(act, ms));
  }
  /** Where something is, measured from the window’s corner. */
  box(node) {
    const a = node.getBoundingClientRect(),
      b = this.el.getBoundingClientRect();
    return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
  }

  /** After each draw: finish what needs real sizes, and put focus where it was asked for. */
  settle() {
    const s = this.state;
    if (this.stepMark && s.step !== this.stepMark.id) this.sealStep(true);
    if (this.tops) {
      const before = this.tops;
      this.tops = null;
      this.glideRows(before);
    }
    if (this.slid !== s.view + JSON.stringify(s.views)) this.slideTabs(240);
    const at = [s.view, s.span, s.panel].join();
    if (this.at && this.at !== at) for (const list of this.finds('[data-list]')) list.scrollTop = 0;
    this.at = at;
    for (const area of this.finds('textarea')) {
      area.style.height = '20px';
      area.style.height = area.scrollHeight + 'px';
    }
    if (this.seek && s.view === 'goals') {
      const row = this.find(`[data-row="${this.seek}"]`);
      this.seek = null;
      if (row) this.reveal(row);
    }
    this.measureEdges();
    clearTimeout(this.edgeTimer);
    this.edgeTimer = setTimeout(() => this.measureEdges(), 260);
    if (this.landed) {
      const { landed, from } = this;
      this.landed = this.from = null;
      this.land(landed, from);
    }
    this.placeFocus();
  }
  placeFocus() {
    const { want, still } = this;
    this.want = null;
    this.still = false;
    if (want) {
      const target = this.byKey(want) || this.byKey('new-' + this.state.view);
      if (!target) return;
      target.focus({ preventScroll: true });
      if (want === 'edit') target.setSelectionRange(target.value.length, target.value.length);
      // What opens around it takes a moment to reach its size.
      if (want === 'edit' || want === 'day-on' || want.startsWith('step'))
        setTimeout(() => target.isConnected && this.reveal(target), 190);
      if (!still) this.reveal(target);
    } else if (this.undone) {
      this.undone = false;
      const { edit, view } = this.state;
      if (document.activeElement && document.activeElement !== document.body) return;
      const key = edit ? (edit.goal ? 'step-' + edit.id : 'edit') : 'new-' + view;
      (this.byKey(key) || this.byKey('tab-' + view))?.focus({
        preventScroll: true,
      });
    }
  }
  slideTabs(ms) {
    const bar = this.find('.tabs'),
      tab = bar?.querySelector('[aria-selected="true"]');
    if (!tab) return;
    this.slid = this.state.view + JSON.stringify(this.state.views);
    bar.style.setProperty('--slide', ms + 'ms');
    bar.style.setProperty('--tab-x', tab.offsetLeft + 'px');
    bar.style.setProperty('--tab-w', tab.offsetWidth + 'px');
  }
  /** Remember where the rows are, so the next draw can move them instead of making them jump. */
  rise() {
    this.tops = {};
    for (const row of this.finds('[data-rows] > [data-row]')) this.tops[row.dataset.row] = this.box(row).y;
  }
  glideRows(before) {
    if (this.calm()) return;
    for (const row of this.finds('[data-rows] > [data-row]')) {
      if (this.state.drag?.id === row.dataset.row || !(row.dataset.row in before)) continue;
      const y = before[row.dataset.row] - this.box(row).y;
      if (Math.abs(y) > 1)
        row.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], {
          duration: 220,
          easing: 'cubic-bezier(.3,0,.2,1)',
        });
    }
  }
  /** Rows never sit half hidden behind the add box, and pinned goal names show when they are pinned. */
  measureEdges() {
    for (const list of this.finds('[data-list]')) {
      const more = list.scrollHeight - list.scrollTop - list.clientHeight > 4;
      list.dataset.more = more ? 1 : 0;
      const dock = list.querySelector('.dock')?.getBoundingClientRect().top;
      const room = (node) => (dock === undefined ? 99 : dock - node.getBoundingClientRect().top);
      const marks = [...list.querySelectorAll('.group-title,[data-row]')];
      const hidden = new Map();
      for (const row of marks)
        if (row.dataset.row) hidden.set(row, more && room(row) < 38 && !row.classList.contains('editing'));
      marks.forEach((node, index) => {
        if (!node.dataset.row) hidden.set(node, more && (room(node) < 30 || !!hidden.get(marks[index + 1])));
      });
      for (const [node, hide] of hidden) node.dataset.peek = hide ? 1 : 0;
      for (const name of list.querySelectorAll('.goal-head')) {
        const card = name.closest('[data-row]').getBoundingClientRect();
        name.dataset.stuck = name.getBoundingClientRect().top - card.top > 14 ? 1 : 0;
      }
    }
  }
  /** Scroll just enough to show something, and rest on a whole step rather than half of one. */
  reveal(node) {
    const list = node.closest('[data-list]');
    if (!list) return;
    const row = node.closest('[data-row]') || node.closest('form') || node,
      step = node.closest('[data-step]'),
      part = step && row.offsetHeight > list.offsetHeight - 74 ? step : row,
      a = part.getBoundingClientRect(),
      b = list.getBoundingClientRect(),
      dock = list.querySelector('.dock'),
      foot = dock && !dock.contains(node) ? dock.offsetHeight + 8 : 12,
      header = list.querySelector('.spans'),
      loose = !!header?.classList.contains('loose'),
      top = 10 + (header && !loose ? header.offsetHeight + 8 : 0);
    const go = (by) => list.scrollTo({ top: list.scrollTop + by, behavior: this.calm() ? 'auto' : 'smooth' });
    // While a tall goal scrolls under its own name, stop where the next whole step begins.
    const name = row.querySelector('.goal-head'),
      steps = name ? [...row.querySelectorAll('[data-step]')] : [];
    const rest = (by) => {
      if (!steps.length || row.offsetHeight <= list.offsetHeight - top - foot) return by;
      const edge = name.offsetHeight + parseFloat(getComputedStyle(name).top) + 20;
      const gap = steps.map((x) => x.getBoundingClientRect().top - b.top - by - edge).find((v) => v >= -1);
      if (gap === undefined || gap >= 60) return by;
      by += Math.max(0, gap);
      const had = parseFloat(list.style.getPropertyValue('--extra')) || 0,
        short = by - (list.scrollHeight - list.scrollTop - list.clientHeight - had);
      list.style.setProperty('--extra', Math.ceil(Math.max(0, short)) + 'px');
      return by;
    };
    if (a.bottom > b.bottom - foot) {
      const by = rest(a.bottom - b.bottom + foot);
      go(loose && a.height < list.offsetHeight - 10 - foot ? Math.max(by, a.top - b.top - 10) : by);
    } else if (a.top - b.top < top && (a.height < list.offsetHeight - top - foot || !node.closest('form'))) {
      go(a.top - b.top - top);
    } else if (name && name.getBoundingClientRect().top - row.getBoundingClientRect().top > 14) {
      const by = rest(0);
      if (by > 1) go(by);
    }
  }
  /** New rows rise out of the add box, or travel from where they were typed. */
  land(ids, from) {
    const rows = ids.map((id) => this.find(`[data-row="${id}"]`)).filter(Boolean);
    if (!rows.length) return;
    if (from && !this.calm()) {
      const y = from.y - this.box(rows[0]).y;
      rows[0].animate(
        [
          { transform: `translateY(${y}px)`, zIndex: 5, boxShadow: '0 8px 18px #0000001c' },
          { transform: 'none', zIndex: 5 },
        ],
        { duration: 340, easing: 'cubic-bezier(.3,.1,.2,1)' },
      );
      setTimeout(() => rows[0].isConnected && this.reveal(rows[0]), 360);
      return;
    }
    const list = rows[0].closest('[data-list]'),
      over = list.scrollHeight > list.clientHeight + 1;
    if (over) list.scrollTop = list.scrollHeight;
    if (this.calm()) return;
    const timing = (index) => ({ duration: 320, delay: index * 70, easing: spring, fill: 'backwards' });
    const start = { transform: 'translateY(50px)', zIndex: 4 },
      end = { transform: 'none', zIndex: 4 };
    if (over && rows.length === 1) rows[0].parentNode.animate([start, end], timing(0));
    else
      rows.forEach((row, index) =>
        row.animate(
          [
            { ...start, opacity: rows.length > 1 ? 0 : 1 },
            { boxShadow: '0 8px 18px #0000001c', zIndex: 4, opacity: 1, offset: 0.55 },
            end,
          ],
          timing(index),
        ),
      );
  }
  /** Leave a copy behind that flies to the tab a task went to. */
  fly(node, tabId, title) {
    const tab = this.byKey('tab-' + tabId);
    if (!node || !tab || this.calm()) return [];
    const a = this.box(node),
      b = this.box(tab);
    this.later(300, () => this.set({ ghosts: [] }));
    return [
      {
        kind: 'fly',
        title,
        x: a.x,
        y: a.y,
        w: a.w,
        h: 44,
        dx: b.x + b.w / 2 - a.x - a.w / 2,
        dy: b.y + b.h / 2 - a.y - 22,
      },
    ];
  }
  /** A tab that just received something gives a small jump. */
  bump(id, delay = 0) {
    if (id === this.state.view) return;
    this.later(delay, () => {
      this.set({ pulse: id });
      this.later(450, () => this.set({ pulse: null }));
    });
  }
  nod() {
    this.set({ nods: (this.state.nods || 0) + 1 });
  }

  // ---------- saving
  toSave() {
    const { tasks, goals, categories, views, remind, nudged, seen, edit } = this.state;
    // Words being edited are saved as they are typed, in case Braino quits first.
    const typed = edit?.draft.trim();
    const withDraft = (list) =>
      typed && list.some((x) => x.id === edit.id && x.title !== typed)
        ? list.map((x) => (x.id === edit.id ? { ...x, title: typed } : x))
        : list;
    return {
      tasks: withDraft(tasks),
      goals: withDraft(goals),
      categories,
      setup: { views, remind, nudged, seen },
    };
  }
  save() {
    const now = this.toSave(),
      before = this.saved;
    const changed = Object.keys(now).filter((key) =>
      key === 'setup'
        ? Object.keys(now.setup).some((k) => now.setup[k] !== before.setup[k])
        : now[key] !== before[key],
    );
    if (!changed.length) return;
    this.saved = now;
    if (!native) {
      try {
        localStorage.setItem(previewKey, JSON.stringify(now));
      } catch {}
      return;
    }
    if (this.readOnly) {
      this.set({ problem: 'Your tasks could not be loaded, so nothing is being saved. Reopen Braino.' });
      return;
    }
    if (changed.includes('tasks')) postNative({ type: 'save', tasks: now.tasks });
    if (changed.includes('categories')) postNative({ type: 'categories', categories: now.categories });
    if (changed.includes('goals')) postNative({ type: 'store', name: 'goals', value: now.goals });
    if (changed.includes('setup')) postNative({ type: 'store', name: 'setup', value: now.setup });
  }

  // ---------- telling and undoing
  /** Said aloud by screen readers. On screen, the list itself is the answer. */
  say(message, { undo = false, stay = false } = {}) {
    clearTimeout(this.sayTimer);
    this.set({ message, undo });
    if (!stay) this.sayTimer = setTimeout(() => this.set({ message: '', undo: false }), undo ? 8000 : 1800);
  }
  did(message, back, stay = false) {
    this.history.push(back);
    if (this.history.length > 20) this.history.shift();
    this.say(message, { undo: true, stay });
  }
  undo() {
    const back = this.history.pop();
    if (!back) return;
    this.effects.forEach(clearTimeout);
    this.effects = [];
    this.want = null;
    this.set({ ghosts: [], pulse: null, lit: null, fresh: {} });
    this.say(back() || 'Back again.');
    this.undone = true;
  }

  // ---------- small helpers
  task(id) {
    return this.state.tasks.find((t) => t.id === id);
  }
  goal(id) {
    return this.state.goals.find((g) => g.id === id);
  }
  changeTask(id, changes) {
    this.set({ tasks: this.state.tasks.map((t) => (t.id === id ? { ...t, ...changes } : t)) });
  }
  changeGoal(id, changes) {
    this.set({ goals: this.state.goals.map((g) => (g.id === id ? { ...g, ...changes } : g)) });
  }
  stay(id) {
    const { [id]: _, ...leaving } = this.state.leaving;
    this.set({ leaving });
  }
  isOn(id) {
    return this.state.views.some((v) => v.id === id && v.on);
  }
  /** Something never lands in a tab that cannot be seen. */
  show(id) {
    if (id && !this.isOn(id))
      this.set({ views: this.state.views.map((v) => (v.id === id ? { ...v, on: true } : v)) });
  }
  hide(id) {
    this.set({ views: this.state.views.map((v) => (v.id === id ? { ...v, on: false } : v)) });
  }
  /** Returns the existing spelling when the category is already known. */
  addCategory(name) {
    const { categories, views } = this.state,
      known = findCategory(categories, name);
    if (known) return known;
    const next = [...categories, name].sort();
    this.set({ categories: next, views: normalizeViews(views, next) });
    return name;
  }
  changeCategory(from, to) {
    const { tasks, categories, views, view } = this.state,
      result = replaceCategory(tasks, categories, from, to);
    if (result.name === from) return this.set({ renaming: null });
    const back = () =>
      this.set({
        categories,
        views,
        tasks: this.state.tasks.map((t) =>
          tasks.some((old) => old.id === t.id && old.bucket === from) ? { ...t, bucket: from } : t,
        ),
      });
    this.want = 'arrange';
    this.set({
      renaming: null,
      tasks: result.tasks,
      categories: result.categories,
      view: view === '#' + from ? 'today' : view,
      views: normalizeViews(
        views.map((v) =>
          v.id === '#' + from && result.name && !categories.includes(result.name)
            ? { ...v, id: '#' + result.name }
            : v,
        ),
        result.categories,
      ),
    });
    this.did(result.name ? 'Renamed.' : 'Category deleted. Its tasks are kept.', back);
  }
  /** Open steps of a goal, soonest first. */
  steps(id) {
    return soonestFirst(this.state.tasks.filter((t) => t.goal === id && !t.completed));
  }
  /** Finished and total steps, counting one the moment it is ticked. */
  progress(id) {
    const { tasks, leaving } = this.state,
      steps = tasks.filter((t) => t.goal === id && leaving[t.id]?.kind !== 'away');
    return {
      done: steps.filter((t) => t.completed || leaving[t.id]?.kind === 'done').length,
      all: steps.length,
    };
  }
  usedIcons(except) {
    return this.state.goals.filter((g) => !g.won && g.id !== except).map((g) => this.iconOf(g));
  }
  iconOf(goal) {
    return goal.icon || suggestIcon(goal.title);
  }

  // ---------- adding
  /** What the add box will save. */
  reading(view) {
    const text = this.state.drafts[view] || '';
    return this.state.asText[view] ? { title: text.trim() } : parseCapture(text, this.state.categories);
  }
  type(view, text) {
    const { drafts, asText } = this.state;
    this.set({
      drafts: { ...drafts, [view]: text },
      asText: { ...asText, [view]: !!text && !!asText[view] },
    });
  }
  keepAsText(view) {
    this.want = 'new-' + view;
    this.set({ asText: { ...this.state.asText, [view]: true } });
  }
  /** Mark rows as new for as long as their spark lasts. */
  freshen(ids) {
    this.set({ fresh: { ...this.state.fresh, ...Object.fromEntries(ids.map((id) => [id, true])) } });
    setTimeout(() => {
      const fresh = { ...this.state.fresh };
      for (const id of ids) delete fresh[id];
      this.set({ fresh });
    }, 1300);
  }
  /** The day fields for something typed, or those of the list it was typed in. */
  whenFor(typed, view) {
    if (typed.date) return { date: typed.date, plan: null };
    if (typed.date === null) return { date: null, plan: 'someday' };
    return planFor(view.startsWith('#') ? 'today' : view);
  }
  add(view) {
    const typed = this.reading(view);
    if (!typed.title) return;
    if (typed.goal) return this.addGoalFrom(view, typed.title);
    const bucket = typed.bucket ? this.addCategory(typed.bucket) : view.startsWith('#') ? view.slice(1) : '';
    const task = captureTask(typed.title, {
      ...this.whenFor(typed, view),
      dueDate: typed.dueDate || null,
      bucket,
    });
    const place = placeOf(task),
      stays = view.startsWith('#') ? '#' + bucket === view : place === view;
    const form = this.byKey('new-' + view)?.closest('form');
    this.set({ tasks: [...this.state.tasks, task] });
    this.type(view, '');
    this.nod();
    this.freshen([task.id]);
    if (this.state.welcome === 'capture') this.setWelcome('shortcut');
    const back = () => {
      this.set({ tasks: this.state.tasks.filter((t) => t.id !== task.id) });
      return 'Taken back.';
    };
    if (stays) {
      this.landed = [task.id];
      this.history.push(back);
      this.say('Added.');
    } else {
      this.show(place);
      this.set({ ghosts: this.fly(form, place, task.title) });
      this.did(`Saved to ${this.nameOf(place)}.`, back);
      this.bump(place, 240);
    }
  }
  newGoal(title, when) {
    return {
      id: crypto.randomUUID(),
      title,
      when,
      icon: suggestIcon(title, this.usedIcons()),
      created: dayKey(),
      open: false,
      won: false,
    };
  }
  addGoalFrom(view, title) {
    const goal = this.newGoal(title, quarterOf()),
      hidden = !this.isOn('goals');
    this.show('goals');
    this.set({
      goals: [...this.state.goals, goal],
      ghosts: this.fly(this.byKey('new-' + view).closest('form'), 'goals', title),
    });
    this.type(view, '');
    this.nod();
    this.bump('goals', 260);
    this.did('Saved to Goals.', () => {
      this.set({ goals: this.state.goals.filter((g) => g.id !== goal.id) });
      if (hidden) this.hide('goals');
      return 'Taken back.';
    });
  }
  addGoal() {
    const title = (this.state.drafts.goals || '').trim().replace(/^goal:\s*/i, '');
    if (!title) return;
    const goal = this.newGoal(title, this.state.span);
    this.landed = [goal.id];
    this.set({ goals: [...this.state.goals, goal] });
    this.type('goals', '');
    this.nod();
    // Open it for its first step, unless the person is already typing the next goal.
    setTimeout(
      () => {
        const { view, drafts, edit } = this.state;
        if (view === 'goals' && !drafts.goals && !edit && this.goal(goal.id)) this.open(goal.id, true);
      },
      this.calm() ? 0 : 340,
    );
    this.did('Goal added.', () => {
      this.want = 'new-goals';
      this.set({
        edit: null,
        goals: this.state.goals.filter((g) => g.id !== goal.id),
        tasks: this.state.tasks.map((t) => (t.goal === goal.id ? { ...t, goal: null } : t)),
      });
      return 'Taken back.';
    });
  }
  addStep(goalId) {
    if (this.state.leaving[goalId]) return;
    const typed = parseCapture(this.state.halves[goalId] || '', this.state.categories);
    if (!typed.title) return;
    const dated = typed.date !== undefined;
    const task = captureTask(typed.title, {
      goal: goalId,
      dueDate: typed.dueDate || null,
      bucket: typed.bucket ? this.addCategory(typed.bucket) : '',
      ...(dated ? this.whenFor(typed, 'today') : {}),
    });
    this.want = 'step-' + goalId;
    // “Goal done” takes the place of “Add”, so it waits until a second click cannot reach it.
    clearTimeout(this.holdTimer);
    this.holdTimer = setTimeout(() => this.set({ hold: false }), 700);
    this.set({
      hold: true,
      step: null,
      halves: { ...this.state.halves, [goalId]: '' },
      tasks: [...this.state.tasks, task],
    });
    this.nod();
    if (dated) {
      this.show(placeOf(task));
      this.bump(placeOf(task));
    }
    this.did(`Added ${task.title}.`, () => {
      if (this.state.edit?.id === goalId) this.want = 'step-' + goalId;
      this.set({ tasks: this.state.tasks.filter((t) => t.id !== task.id) });
      return 'Taken back.';
    });
  }
  paste(view, event) {
    const text = event.clipboardData.getData('text') || '';
    if (text.split(/\r?\n/).filter((line) => line.trim()).length < 2) return;
    event.preventDefault();
    const items = parseList(text, view === 'goals');
    if (!items.length) return;
    this.want = 'new-' + view;
    this.still = true;
    this.arrive(items, '', view);
  }
  /**
   * Things that come in together: a pasted list, or what an assistant sent. One Undo takes back all
   * of it, including a tab it switched on. It never takes focus or closes what someone is editing.
   */
  arrive(items, who, view = 'today') {
    const last = this.arrival;
    const same =
      who && last?.who === who && this.state.undo && last.back === this.history.at(-1) ? last : null;
    if (same) this.history.pop();
    const base = ['week', 'someday'].includes(view) || view.startsWith('#') ? view : 'today';
    const tasks = [],
      goals = [];
    // A line of text is read like something typed. An assistant can also be exact about each part.
    const put = (item, fields, undated) => {
      const typed = parseCapture(item.title, this.state.categories);
      if (!typed.title) return;
      if (item.date) typed.date = item.date;
      else if (item.plan === 'someday') typed.date = null;
      if (item.dueDate) typed.dueDate = item.dueDate;
      if (item.bucket) typed.bucket = item.bucket;
      const when = undated && typed.date === undefined ? {} : this.whenFor(typed, base);
      const bucket = typed.bucket
        ? this.addCategory(typed.bucket)
        : base.startsWith('#')
          ? base.slice(1)
          : '';
      tasks.push(
        captureTask(typed.title, {
          ...when,
          bucket,
          dueDate: typed.dueDate || null,
          source: who || null,
          notes: item.notes || '',
          ...fields,
        }),
      );
    };
    for (const item of items) {
      const named = !item.goal && parseCapture(item.title);
      if (!item.goal && !named.goal) {
        const wanted = item.of?.trim().toLocaleLowerCase(),
          of = wanted && this.state.goals.find((g) => !g.won && g.title.toLocaleLowerCase() === wanted);
        put(item, of ? { goal: of.id } : {}, !!of);
        continue;
      }
      const when = item.when || (this.state.view === 'goals' ? this.state.span : quarterOf());
      const title = named ? named.title : item.title,
        goal = this.newGoal(title, when);
      goal.icon = suggestIcon(title, [...this.usedIcons(), ...goals.map((g) => g.icon)]);
      goals.push(goal);
      for (const step of item.steps || [])
        put(typeof step === 'string' ? { title: step } : step, { goal: goal.id }, true);
    }
    if (!tasks.length && !goals.length) return;
    const places = new Set(tasks.map((t) => placeOf(t)).filter(Boolean));
    if (goals.length) places.add('goals');
    const turnedOn = [...(same?.turnedOn || []), ...[...places].filter((id) => !this.isOn(id))];
    const ids = [...(same?.ids || []), ...tasks.map((t) => t.id), ...goals.map((g) => g.id)];
    const count = (same?.count || 0) + items.length;
    this.set({ tasks: [...this.state.tasks, ...tasks], goals: [...this.state.goals, ...goals] });
    for (const id of places) this.show(id);
    this.nod();
    this.freshen(tasks.map((t) => t.id));
    const here = tasks.filter((t) => tasksIn([t], this.state.view).length).map((t) => t.id);
    if (!this.state.edit) this.landed = here.length ? here : goals.map((g) => g.id);
    if (goals.length && this.state.view !== 'goals') {
      this.seek = goals[0].id;
      this.set({ span: goals[0].when });
    }
    const away = goals.length ? 'goals' : [...places].find((id) => id !== this.state.view);
    if (away) this.bump(away, 260);
    const back = () => {
      const { edit, view: current, views } = this.state;
      this.set({
        edit: edit && ids.includes(edit.id) ? null : edit,
        view: turnedOn.includes(current) ? 'today' : current,
        views: views.map((v) => (turnedOn.includes(v.id) ? { ...v, on: false } : v)),
        tasks: this.state.tasks.filter((t) => !ids.includes(t.id)),
        goals: this.state.goals.filter((g) => !ids.includes(g.id)),
      });
      return 'Taken back.';
    };
    this.arrival = { who, ids, count, turnedOn, back };
    this.did(who ? `${count > 1 ? count + ' new' : 'New'} from ${who}.` : 'Added your list.', back, !!who);
  }

  // ---------- finishing, moving, deleting
  /** The row that focus goes to when this one leaves. */
  nextTo(id) {
    const row = this.find(`[data-row="${id}"]`);
    if (!row?.contains(document.activeElement)) return null;
    const next = row.nextElementSibling || row.previousElementSibling;
    if (!next?.dataset.row) return 'new-' + this.state.view;
    return (document.activeElement.classList.contains('circle') ? 'c' : 't') + next.dataset.row;
  }
  /** Show a row leaving, then make the change. Undo in the meantime cancels it. */
  leave(id, kind, ms, change, { height, open = false } = {}) {
    const row = this.find(`[data-row="${id}"]`),
      next = this.nextTo(id),
      token = {};
    const leaving = { kind, token, open, height: height ?? row?.offsetHeight ?? 44 };
    this.set({ leaving: { ...this.state.leaving, [id]: leaving } });
    setTimeout(
      () => {
        if (this.state.leaving[id]?.token !== token) return;
        // Browsers take focus from a leaving row sooner or later. Either way it moves on, unless the
        // person has gone somewhere else.
        const focus = document.activeElement,
          left = !focus || focus === document.body;
        if (next && (left || this.find(`[data-row="${id}"]`)?.contains(focus))) this.want = next;
        this.stay(id);
        change();
      },
      this.calm() ? 0 : ms,
    );
  }
  finish(id) {
    const task = this.task(id),
      { leaving } = this.state;
    if (!task || leaving[id]) return;
    if (task.completed) return this.reopen(id);
    if (leaving[task.goal]) return;
    this.commit();
    this.sealStep();
    const goal = task.goal && this.goal(task.goal) ? task.goal : null;
    const { edit } = this.state;
    if (goal) {
      // Two class names take turns, so ticking quickly restarts the ring’s bounce.
      const glow = (this.glow = (this.glow || 0) + 1);
      this.set({ lit: goal });
      setTimeout(() => this.glow === glow && this.set({ lit: null }), 1300);
    }
    this.set({ step: null, cal: null, edit: edit?.goal ? edit : null });
    this.leave(id, 'done', this.state.view === 'goals' ? 480 : 430, () => {
      const inside = goal && this.find(`[data-row="${goal}"]`)?.contains(document.activeElement);
      if (this.state.edit?.goal) this.want = 'step-' + goal;
      else if (inside && this.state.view === 'goals') {
        this.want = 't' + goal;
        this.still = true;
      }
      this.changeTask(id, { completed: true, completedAt: new Date().toISOString() });
      if (goal) this.bump('goals');
    });
    const { done, all } = goal ? this.progress(goal) : {};
    this.did(goal ? (done === all ? 'Every step done.' : `${done} of ${all} steps done.`) : 'Done.', () => {
      if (!this.state.edit?.goal) this.want = 't' + id;
      this.skipFold();
      this.stay(id);
      this.changeTask(id, { completed: false, completedAt: null });
    });
  }
  reopen(id) {
    const { completedAt, plan, date, goal } = this.task(id);
    // A finished goal no longer shows its steps, so this one needs a place of its own.
    const place = !date && this.goal(goal)?.won ? 'someday' : plan;
    this.leave(id, 'away', 210, () =>
      this.changeTask(id, { completed: false, completedAt: null, plan: place }),
    );
    this.did('Back on your list.', () => {
      this.stay(id);
      this.changeTask(id, { completed: true, completedAt, plan });
    });
  }
  /** What comes back is there at once, instead of unfolding while the rest is already in place. */
  skipFold() {
    this.instant = true;
    setTimeout(() => (this.instant = false), 80);
  }
  /** `when` is { date, plan }. */
  move(id, when, message) {
    const task = this.task(id);
    if (!task || this.state.leaving[id]) return;
    this.commit();
    const was = { date: task.date, plan: task.plan };
    const { view } = this.state,
      to = placeOf({ ...task, ...when });
    if (view.startsWith('#') || to === view) {
      this.want = 't' + id;
      this.rise();
      this.changeTask(id, when);
    } else {
      const title = this.task(id).title;
      this.show(to);
      this.set({ ghosts: this.fly(this.find(`[data-row="${id}"]`), to, title) });
      this.leave(id, 'away', 210, () => this.changeTask(id, when));
      this.bump(to, 240);
    }
    this.set({ edit: null, cal: null });
    this.did(message, () => {
      this.want = 't' + id;
      this.rise();
      this.stay(id);
      this.changeTask(id, was);
    });
  }
  putBack(task, order) {
    const others = this.state.tasks.filter((t) => t.id !== task.id);
    this.stay(task.id);
    this.set({ tasks: restoreOrder([...others, task], order) });
  }
  remove(id) {
    if (!this.task(id) || this.state.leaving[id]) return;
    this.commit();
    const task = this.task(id),
      order = this.state.tasks.map((t) => t.id);
    this.leave(id, 'away', 210, () => this.set({ tasks: this.state.tasks.filter((t) => t.id !== id) }));
    this.set({ edit: null, cal: null });
    this.did('Deleted.', () => {
      this.want = 't' + id;
      this.putBack(task, order);
    });
  }
  /** Swap a task with its neighbour in the list on screen. Returns whether it moved. */
  reorder(id, by, view) {
    const { tasks } = this.state,
      list = tasksIn(tasks, view),
      task = this.task(id),
      other = list[list.indexOf(task) + by];
    // In This week the day decides, so order only matters within a day.
    if (!task || !other || view === 'done' || (view === 'week' && other.date !== task.date)) return false;
    this.rise();
    this.set({ tasks: moveTask(tasks, id, other.id, by > 0) });
    return true;
  }
  reorderKey(id, by, view) {
    const order = this.state.tasks.map((t) => t.id),
      circle = document.activeElement.classList.contains('circle');
    if (!this.reorder(id, by, view)) return;
    this.want = (circle ? 'c' : 't') + id;
    this.did('Moved.', () => this.set({ tasks: restoreOrder(this.state.tasks, order) }));
  }
  /** Drag a row to a new place. A press that hardly moves is still a click. */
  lift(id, event, view) {
    const { edit, leaving } = this.state;
    if (event.button || event.pointerType !== 'mouse' || edit?.id === id || leaving[id] || view === 'done')
      return;
    if (event.target.closest('.circle')) return;
    let from = event.clientY,
      lifted = false;
    const order = this.state.tasks.map((t) => t.id);
    this.track(
      (e) => {
        let dy = e.clientY - from;
        if (!lifted && Math.abs(dy) < 6) return;
        lifted = true;
        const row = this.find(`[data-rows="${CSS.escape(view)}"] > [data-row="${id}"]`);
        if (!row) return;
        const list = row.closest('[data-list]'),
          edge = list.getBoundingClientRect(),
          foot = list.querySelector('.dock')?.offsetHeight || 0,
          nudge = e.clientY < edge.top + 24 ? -8 : e.clientY > edge.bottom - foot - 12 ? 8 : 0,
          before = list.scrollTop;
        if (nudge) list.scrollTop += nudge;
        from -= list.scrollTop - before;
        dy = e.clientY - from;
        for (const by of [1, -1]) {
          const beside = by > 0 ? row.nextElementSibling : row.previousElementSibling;
          const size = beside?.dataset.row && beside.offsetHeight + 8;
          if (size && dy * by > size / 2 + 4 && this.reorder(id, by, view)) {
            from += size * by;
            dy -= size * by;
            break;
          }
        }
        this.set({ drag: { id, dy, view } });
      },
      () => {
        if (!lifted) return;
        this.set({ drag: null });
        // The click that ends a drag should not open the task.
        const swallow = (e) => {
          e.stopPropagation();
          e.preventDefault();
        };
        this.el.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => this.el.removeEventListener('click', swallow, { capture: true }), 0);
        if (order.join() !== this.state.tasks.map((t) => t.id).join())
          this.did('Moved.', () => {
            this.rise();
            this.set({ tasks: restoreOrder(this.state.tasks, order) });
          });
      },
    );
  }

  // ---------- opening and editing
  open(id, isGoal = false) {
    const item = isGoal ? this.goal(id) : this.task(id);
    if (!item || this.state.leaving[id]) return;
    this.commit();
    this.want = isGoal ? 'step-' + id : item.completed ? 't' + id : 'edit';
    if (isGoal) this.changeGoal(id, { open: true });
    this.set({
      edit: { id, goal: isGoal, draft: (isGoal ? this.goal(id) : this.task(id)).title },
      pick: null,
      hold: false,
      step: null,
      cal: null,
      panel: null,
    });
  }
  /** Keep the words being edited. */
  commit() {
    const { edit } = this.state;
    if (!edit) return;
    const key = edit.goal ? 'goals' : 'tasks',
      old = this.state[key].find((x) => x.id === edit.id);
    if (!old || !edit.draft.trim() || edit.draft.trim() === old.title) return;
    const read = edit.goal ? { title: edit.draft.trim() } : parseEdit(edit.draft, this.state.categories);
    if (read.bucket) read.bucket = this.addCategory(read.bucket);
    const was = Object.fromEntries(Object.keys(read).map((k) => [k, old[k]]));
    const change = (fields) =>
      this.set({ [key]: this.state[key].map((x) => (x.id === edit.id ? { ...x, ...fields } : x)) });
    change(read);
    this.set({ edit: { ...edit, draft: read.title } });
    this.did('Changed.', () => {
      this.want = 't' + edit.id;
      change(was);
      if (this.state.edit?.id === edit.id) {
        this.want = null;
        this.set({ edit: { ...this.state.edit, draft: was.title } });
      }
      return 'Words put back.';
    });
  }
  close(keep) {
    const { edit } = this.state;
    if (!edit) return;
    if (edit.goal) return this.fold(edit.id, 't', keep);
    this.want = 't' + edit.id;
    if (keep) this.commit();
    this.set({ edit: null, cal: null });
  }
  /** Close a goal. Clicking elsewhere only stops editing it; this is its arrow or Escape. */
  fold(id, focus, keep) {
    if (keep) this.commit();
    this.want = focus + id;
    this.still = true;
    setTimeout(() => {
      const target = this.byKey(focus + id);
      if (target) this.reveal(target);
    }, 200);
    this.changeGoal(id, { open: false });
    this.set({ pick: null, edit: null });
  }
  toggleGoal(id, isOpen, event) {
    if (isOpen) return this.fold(id, 'c', true);
    // An opening goal can scroll its arrow away. A second click in the same spot still closes it.
    if (event.detail) this.spot = { id, x: event.clientX, y: event.clientY, at: Date.now() };
    this.open(id, true);
  }
  /** Start working inside an open goal. */
  touch(id, changes = {}) {
    if (this.state.leaving[id]) return;
    this.commit();
    this.set({
      hold: false,
      pick: null,
      step: null,
      cal: null,
      edit: { id, goal: true, draft: this.goal(id).title },
      ...changes,
    });
  }
  goTo(goal) {
    this.unhover();
    this.commit();
    this.set({ view: 'goals', span: goal.when, edit: null });
    this.show('goals');
    this.open(goal.id, true);
  }
  setIcon(id, name) {
    const goal = this.goal(id),
      was = goal.icon;
    this.want = 'ring-' + id;
    this.set({ pick: null });
    if (this.iconOf(goal) === name) return;
    this.changeGoal(id, { icon: name });
    this.did('New icon.', () => this.changeGoal(id, { icon: was }));
  }
  openStep(task) {
    this.sealStep();
    this.stepMark = { id: task.id, was: task.title };
    this.want = 'stept-' + task.id;
    this.touch(task.goal, { step: task.id, stepText: task.title, stepWas: task.title });
  }
  closeStep(task, keep) {
    if (!keep) {
      this.changeTask(task.id, { title: this.state.stepWas });
      this.stepMark = null;
    }
    this.want = 'step-' + task.goal;
    this.set({ step: null, cal: null });
  }
  /** A step’s words are saved as they are typed. When it closes, that becomes one thing to undo. */
  sealStep(tell = false) {
    const mark = this.stepMark;
    this.stepMark = null;
    const task = mark && this.task(mark.id);
    if (!task || task.title === mark.was) return;
    const back = () => {
      this.want = 'stepd-' + mark.id;
      this.set({ step: null });
      this.changeTask(mark.id, { title: mark.was });
      return 'Words put back.';
    };
    if (tell) this.did('Changed.', back);
    else this.history.push(back);
  }
  setStepDay(task, when, message) {
    this.sealStep();
    const was = { date: task.date, plan: task.plan },
      place = placeOf({ ...task, ...when });
    this.want = 'stepd-' + task.id;
    this.still = true;
    this.set({ step: null, cal: null });
    this.changeTask(task.id, when);
    if (place) {
      this.show(place);
      this.bump(place, 120);
    }
    this.did(message, () => {
      this.want = 'stepd-' + task.id;
      this.changeTask(task.id, was);
    });
  }
  removeStep(task) {
    this.sealStep();
    const order = this.state.tasks.map((t) => t.id),
      kept = this.task(task.id),
      open = this.state.step === task.id;
    this.want = 'step-' + task.goal;
    const height = this.find(`[data-step="${task.id}"]`)?.offsetHeight ?? 37;
    this.set({ step: null, cal: null });
    this.leave(
      task.id,
      'away',
      210,
      () => this.set({ tasks: this.state.tasks.filter((t) => t.id !== task.id) }),
      { height, open },
    );
    this.did('Step deleted.', () => {
      this.skipFold();
      this.seek = task.goal;
      this.putBack(kept, order);
    });
  }

  // ---------- goals
  /** Rows that swap places should not animate from their old sizes. */
  snap(change) {
    const lists = this.finds('[data-rows="goals"]');
    for (const list of lists) list.classList.add('snap');
    change();
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        for (const list of lists) list.classList.remove('snap');
      }),
    );
  }
  showSpan(span, focus) {
    this.snap(() => {
      this.commit();
      if (focus) {
        this.want = 'span-' + span;
        this.still = true;
      }
      this.set({ span, edit: null, pick: null });
    });
  }
  /** Finish a goal, or let it go. */
  goalAway(id, won) {
    if (!this.goal(id) || this.state.leaving[id]) return;
    this.commit();
    const goal = this.goal(id),
      { goals, tasks, edit } = this.state,
      row = this.find(`[data-row="${id}"]`),
      beside = [row?.nextElementSibling, row?.previousElementSibling].find((n) => n?.dataset.row),
      next = beside ? 't' + beside.dataset.row : 'tab-goals',
      asking = isOver(goal) && !this.state.kept.includes(id),
      index = goals.indexOf(goal),
      steps = tasks.filter((t) => t.goal === id).map((t) => ({ id: t.id, plan: t.plan }));
    if (won && !this.calm()) this.celebrate(id);
    this.leave(
      id,
      won ? 'won' : 'away',
      won ? 420 : 210,
      () =>
        this.snap(() => {
          const focus = document.activeElement;
          if (!focus || focus === document.body || focus.closest('[data-rows]'))
            this.want = beside ? next : 'new-goals';
          if (won) return this.changeGoal(id, { won: true, wonAt: new Date().toISOString(), open: false });
          this.set({
            goals: this.state.goals.filter((g) => g.id !== id),
            // Steps are ordinary tasks, so they stay. One without a day goes to Someday.
            tasks: this.state.tasks.map((t) =>
              t.goal === id
                ? { ...t, goal: null, plan: t.plan || (t.date || t.completed ? null : 'someday') }
                : t,
            ),
          });
        }),
      { open: (goal.open && !asking) || edit?.id === id },
    );
    this.want = next;
    this.still = true;
    this.set({ edit: null, pick: null });
    this.did(won ? 'You did it.' : asking ? 'Let go. That’s fine.' : 'Goal deleted.', () => {
      const list = this.state.goals.filter((g) => g.id !== id);
      list.splice(index, 0, goal);
      this.want = 't' + id;
      this.stay(id);
      this.set({
        goals: list,
        tasks: this.state.tasks.map((t) => {
          const step = steps.find((x) => x.id === t.id);
          return step ? { ...t, goal: id, plan: t.date ? t.plan : step.plan } : t;
        }),
      });
    });
  }
  /** Eight dots leave the finished ring and fly into the brain. */
  celebrate(id) {
    const brain = this.box(this.find('.brain')),
      ring = this.box(this.find(`[data-ring="${id}"]`));
    this.set({
      ghosts: Array.from({ length: 8 }, (_, index) => {
        const angle = (index * Math.PI) / 4 - Math.PI / 2,
          x = ring.x + ring.w / 2 + 12.5 * Math.cos(angle) - 3,
          y = ring.y + ring.h / 2 + 12.5 * Math.sin(angle) - 3;
        const dx = brain.x + brain.w / 2 - x - 3,
          dy = brain.y + brain.h / 2 - y - 3;
        return { kind: 'dot', x, y, w: 6, h: 6, dx, dy, delay: index * 28 };
      }),
    });
    this.later(470, () => this.nod());
    this.later(900, () => this.set({ ghosts: [] }));
  }
  bringBack(goal) {
    this.want = 't' + goal.id;
    this.changeGoal(goal.id, { won: false });
    this.say('Back on it.');
  }
  carry(goal, nextId) {
    const was = goal.when,
      when = carryOn(goal);
    this.want = 't' + (nextId || goal.id);
    this.changeGoal(goal.id, { when });
    this.set({ kept: [...this.state.kept, goal.id] });
    this.did(`On to ${isYear(when) ? when : quarterName(when)}.`, () => {
      this.want = 't' + goal.id;
      this.set({ kept: this.state.kept.filter((id) => id !== goal.id) });
      this.changeGoal(goal.id, { when: was });
    });
  }

  // ---------- the Monday nudge
  nextNudge() {
    const { goals, tasks, remind, nudged, welcome } = this.state;
    if (welcome !== 'done') return null;
    return goalToNudge(goals, tasks, { remind, nudged })?.id || null;
  }
  answerNudge(step) {
    const { nudge, nudged, remind, nudgeOut } = this.state,
      goal = this.goal(nudge);
    if (!goal || nudgeOut) return;
    const typed = step ? parseCapture(step, this.state.categories) : null;
    const task =
      typed &&
      captureTask(typed.title, {
        ...this.whenFor(typed, 'today'),
        goal: goal.id,
        dueDate: typed.dueDate || null,
        bucket: typed.bucket ? this.addCategory(typed.bucket) : '',
      });
    const place = task && placeOf(task);
    if (place === 'today') {
      this.from = this.box(this.find('[data-k="nudge-i"]').closest('form'));
      this.landed = [task.id];
    }
    if (task) {
      this.show(place);
      this.set({ tasks: [...this.state.tasks, task] });
      this.freshen([task.id]);
      this.nod();
      this.bump(place, 60);
    }
    this.want = 'new-today';
    this.set({ nudgeOut: true, nudgeText: '', nudged: reminderPeriod(remind) });
    this.changeGoal(goal.id, { nudged: dayKey() });
    setTimeout(
      () => this.state.nudgeOut && this.set({ nudge: null, nudgeOut: false }),
      this.calm() ? 0 : 210,
    );
    const later = remind === 'Monthly' ? 'Next month, then.' : 'Next Monday, then.';
    this.did(task ? `Saved to ${this.nameOf(place)}.` : later, () => {
      this.want = 'nudge-i';
      this.changeGoal(goal.id, { nudged: goal.nudged });
      this.set({ nudge: goal.id, nudgeOut: false, nudged });
      if (task) this.set({ tasks: this.state.tasks.filter((t) => t.id !== task.id) });
    });
  }
  setRemind(remind) {
    this.want = 'bell';
    this.set({ remind, bell: false });
    this.set({ nudge: remind === 'Never' ? null : this.state.nudge });
    this.say(remind === 'Never' ? 'Reminders are off.' : `Reminders on: ${remind}.`);
  }

  // ---------- tabs and panels
  nameOf(id) {
    const names = {
      today: 'Today',
      week: 'This week',
      someday: 'Someday',
      goals: 'Goals',
      done: 'Done',
    };
    return names[id] || id.slice(1);
  }
  tabs() {
    return this.state.views.filter((v) => v.on).map((v) => v.id);
  }
  /** One list, or two side by side when there is room. */
  columns() {
    const tabs = this.tabs(),
      at = tabs.indexOf(this.state.view),
      beside = this.state.width >= wide && tabs.length > 1 ? tabs[at + 1] || tabs[at - 1] : null;
    return [this.state.view, beside].filter(Boolean).sort((a, b) => tabs.indexOf(a) - tabs.indexOf(b));
  }
  go(id) {
    this.commit();
    this.set({ view: id, edit: null, pick: null, panel: null });
  }
  togglePanel(panel) {
    this.commit();
    this.set({ edit: null, renaming: null, panel: this.state.panel ? null : panel });
  }
  /** Go between the two panels, keeping the keyboard in place. */
  showPanel(panel) {
    this.want = panel === 'assistant' ? 'panel-back' : 'panel-assistant';
    this.set({ panel });
  }
  flip(id) {
    const on = this.isOn(id);
    if (on) this.hide(id);
    else {
      this.show(id);
      this.bump(id);
    }
    if (on && this.state.view === id) this.set({ view: 'today' });
  }
  orderTab(id, by) {
    const views = [...this.state.views],
      from = views.findIndex((v) => v.id === id),
      to = from + by;
    if (to < 0 || to >= views.length) return false;
    views.splice(to, 0, views.splice(from, 1)[0]);
    this.want = 'grip-' + id;
    this.set({ views });
    return true;
  }
  grabTab(id, event) {
    event.preventDefault();
    let from = event.clientY;
    this.set({ grab: { id, dy: 0 } });
    this.track(
      (e) => {
        let dy = e.clientY - from;
        for (const by of [1, -1])
          if (dy * by > 18 && this.orderTab(id, by)) {
            from += 34 * by;
            dy -= 34 * by;
          }
        this.set({ grab: { id, dy: Math.max(-26, Math.min(26, dy)) } });
      },
      () => this.set({ grab: null }),
    );
  }
  track(move, done) {
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      done();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  }
  native(message) {
    if (native) postNative(message);
    else this.say('This part belongs to the Mac app.');
  }
  /** The page fills the window, title bar included, so its header moves the window. */
  dragWindow(type = 'drag') {
    if (native) postNative({ type });
  }
  pin() {
    const pinned = !this.state.pinned;
    this.set({ pinned });
    this.say(pinned ? 'Staying on top.' : 'No longer on top.');
    if (native) postNative({ type: 'pin', enabled: pinned });
  }
  async copySetup(text) {
    let copied = -1;
    if (native) {
      postNative({ type: 'copy', text });
      copied = 1;
    } else
      try {
        await navigator.clipboard.writeText(text);
        copied = 1;
      } catch {}
    this.set({ copied });
  }

  // ---------- first launch
  /** Each step is stored, so quitting halfway picks up in the same place. */
  setWelcome(welcome) {
    this.set({ welcome });
    if (native) postNative({ type: 'welcome', step: welcome });
    if (welcome === 'done') this.want = 'new-' + this.state.view;
  }

  // ---------- hover, clicks and keys
  /** Which goal a step belongs to and what else is lined up, or what a note says. */
  hover(event) {
    const mark = event.target.closest('[data-goal],[data-note]'),
      byKey = event.type === 'focusin';
    if (!mark) return this.unhover();
    if (mark === this.hovered || (byKey ? !mark.matches(':focus-visible') : event.pointerType !== 'mouse'))
      return;
    this.unhover();
    this.hovered = mark;
    this.hoverTimer = setTimeout(
      () => {
        if (!mark.isConnected) return;
        const row = mark.closest('[data-row]'),
          at = this.box(mark),
          card = this.box(row),
          { width, height } = this.state,
          up = card.y + card.h + 100 > height && card.y > 160;
        const place = {
          right: Math.max(12, width - at.x - at.w - 4),
          ...(up ? { bottom: height - card.y + 4 } : { top: card.y + card.h + 4 }),
        };
        if (mark.dataset.note) {
          this.set({ hover: { note: this.task(mark.dataset.note)?.notes, list: [], ...place } });
          return;
        }
        const goal = this.goal(mark.dataset.goal);
        if (!goal) return;
        const others = this.steps(goal.id)
          .filter((t) => t.id !== row.dataset.row && !this.state.leaving[t.id])
          .filter((t) => tasksIn([t], row.parentNode.dataset.rows).length)
          .map((t) => t.title);
        const list = others.length > 3 ? [...others.slice(0, 2), `and ${others.length - 2} more`] : others;
        this.set({ hover: { title: goal.title, list, ...place } });
      },
      byKey ? 0 : 220,
    );
  }
  unhover() {
    this.hovered = null;
    clearTimeout(this.hoverTimer);
    if (this.state.hover) this.set({ hover: null });
  }
  /** Clicking away keeps what was typed and stops editing. An open goal stays open. */
  outside(event) {
    delete this.el.dataset.keys;
    this.unhover();
    const { edit } = this.state;
    if (!edit || event.target.closest('[data-k="undo"]')) return;
    if (event.target.closest(`[data-row="${edit.id}"]`)) return;
    const end = () => {
      if (this.state.edit?.id !== edit.id) return;
      this.commit();
      this.set({ edit: null, pick: null, cal: null });
    };
    if (!event.target.closest('[data-list] button, .add')) return end();
    // The card closes under the pointer, so let the click land on what was pressed first.
    let timer;
    const finish = () => {
      clearTimeout(timer);
      removeEventListener('click', finish);
      removeEventListener('pointercancel', finish);
      removeEventListener('pointerup', up);
      setTimeout(end, 0);
    };
    const up = () => (timer = setTimeout(finish, 400));
    addEventListener('click', finish);
    addEventListener('pointercancel', finish);
    addEventListener('pointerup', up);
  }
  keys(event) {
    const { key, target } = event,
      command = event.metaKey || event.ctrlKey;
    if (key === 'Tab' || /^Arrow/.test(key)) this.el.dataset.keys = 1;
    if (key === 'Escape') this.unhover();
    if (command && !event.altKey && !event.shiftKey) {
      const typing = /INPUT|TEXTAREA/.test(target.tagName) && target.value;
      if (key.toLowerCase() === 'z' && !typing && this.history.length) {
        event.preventDefault();
        return this.undo();
      }
      const tab = /^[1-9]$/.test(key) && this.tabs()[key - 1];
      if (tab) {
        event.preventDefault();
        this.go(tab);
        this.want = tab === 'done' ? 'tab-done' : 'new-' + tab;
      }
      return;
    }
    if (event.defaultPrevented || event.isComposing) return;
    if (key === 'Escape') {
      event.preventDefault();
      return this.stepBack();
    }
    this.listKeys(event);
  }
  /** Escape backs out one step at a time: whatever is open first, then the window itself. */
  stepBack() {
    const { pick, edit, bell, panel, renaming } = this.state;
    if (pick) {
      this.want = 'ring-' + pick;
      this.set({ pick: null });
    } else if (edit) this.close(true);
    else if (bell) {
      this.want = 'bell';
      this.set({ bell: false });
    } else if (renaming) this.set({ renaming: null });
    else if (panel) {
      this.want = 'arrange';
      panel === 'assistant' ? this.showPanel('views') : this.set({ panel: null });
    } else if (native) postNative({ type: 'hide' });
  }
  /** Lists work like other Mac task apps: arrows move, Space completes, Return edits, Delete removes. */
  listKeys(event) {
    const { key, target } = event,
      view = target.closest('[data-list]')?.dataset.list || this.state.view;
    const stops = this.finds(`[data-list="${CSS.escape(view)}"] [data-row]:not([inert])`).map(
      (row) => row.querySelector(view === 'goals' ? '.title' : '.circle') || row.querySelector('button'),
    );
    if (target.dataset.k === 'new-' + view) {
      if (key === 'ArrowUp' && stops.length) {
        event.preventDefault();
        stops.at(-1).focus();
        this.reveal(stops.at(-1));
      }
      return;
    }
    const row = target.closest('[data-row]');
    if (!row || !target.matches('.title, .circle') || target.closest('[data-step]')) return;
    const id = row.dataset.row,
      at = stops.findIndex((stop) => row.contains(stop));
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      event.preventDefault();
      const by = key === 'ArrowUp' ? -1 : 1;
      if (event.altKey) return this.task(id) && this.reorderKey(id, by, view);
      const next = stops[at + by] || (by > 0 && this.byKey('new-' + view));
      if (!next) return;
      next.focus({ preventScroll: true });
      this.reveal(next);
    } else if (key === 'Enter' && target.matches('.circle')) {
      event.preventDefault();
      if (this.task(id)) this.open(id);
    } else if ((key === 'Backspace' || key === 'Delete') && this.task(id)) {
      event.preventDefault();
      this.remove(id);
    }
  }

  // ---------- time, the window and the Mac
  /** Braino can stay open for days, so lists catch up when the date changes. */
  refreshDay() {
    const { day, edit, drag, span } = this.state;
    if (day === dayKey() || edit || drag) return;
    const before = new Date(day + 'T12:00:00');
    const moved = span === quarterOf(before) ? quarterOf() : span === yearOf(before) ? yearOf() : span;
    this.set({ day: dayKey(), kept: [], span: moved });
    this.set({ nudge: this.nextNudge() });
  }
  isEditing() {
    const active = document.activeElement;
    return !!active?.closest('input, textarea') && !active.closest('.dock');
  }
  /** The shortcut always goes to the add box. */
  capture() {
    this.refreshDay();
    if (this.state.panel) this.set({ panel: null });
    if (this.state.edit) {
      this.commit();
      this.set({ edit: null });
    }
    // Done has no add box, and neither do goals that wait for an answer.
    this.render();
    if (!this.byKey('new-' + this.state.view)) this.set({ view: 'today' });
    this.want = 'new-' + this.state.view;
    this.set({});
  }
  listen() {
    const { el } = this;
    // On the document, so keys still work when nothing has focus.
    document.addEventListener('keydown', (e) => this.keys(e));
    el.addEventListener('paste', (e) => {
      const key = e.target.dataset?.k;
      if (key?.startsWith('new-')) this.paste(key.slice(4), e);
    });
    for (const type of ['pointerover', 'pointermove', 'focusin'])
      el.addEventListener(type, (e) => this.hover(e));
    for (const type of ['pointerleave', 'focusout']) el.addEventListener(type, () => this.unhover());
    el.addEventListener(
      'scroll',
      () => {
        this.measureEdges();
        this.unhover();
      },
      { capture: true, passive: true },
    );
    el.addEventListener('pointermove', (e) => {
      if (this.spot && Math.hypot(e.clientX - this.spot.x, e.clientY - this.spot.y) > 14) this.spot = null;
    });
    el.addEventListener(
      'click',
      (e) => {
        const { spot } = this,
          { edit, pick, step } = this.state;
        this.spot = null;
        if (!spot || Date.now() - spot.at > 1200 || edit?.id !== spot.id || pick || step) return;
        e.stopPropagation();
        e.preventDefault();
        this.fold(spot.id, 'c', true);
      },
      { capture: true },
    );
    // Clicking a card’s empty space should not take the caret out of its words.
    el.addEventListener('mousedown', (e) => {
      if (e.target.closest('.row.editing') && !e.target.closest('input, textarea, button'))
        e.preventDefault();
    });
    new ResizeObserver(() => {
      const { width, height } = this.state;
      if (el.clientWidth !== width || el.clientHeight !== height)
        this.set({ width: el.clientWidth, height: el.clientHeight });
      this.slideTabs(0);
    }).observe(el);
    setInterval(() => this.refreshDay(), 30000);
    document.addEventListener('visibilitychange', () => document.hidden || this.refreshDay());
    // Returning to Braino keeps an edit in progress.
    addEventListener('focus', () => this.isEditing() || this.state.edit || this.capture());
  }
}

const app = new Braino(document.querySelector('.window'));
Object.assign(window, {
  brainoFocusCapture: () => app.capture(),
  brainoSaveFailed: (problem) => app.set({ problem }),
  brainoSay: (message) => app.say(message),
  brainoSetShortcut: (shortcut) => app.set({ shortcut }),
  // The shortcut brought Braino back, which is what the first introduction card asks for.
  brainoSummoned: () => app.state.welcome === 'shortcut' && app.setWelcome('login'),
  brainoArrive: (items, who) => app.arrive(items, who),
  brainoAssistants: (assistants) => app.set({ assistants }),
});
if (native) {
  document.documentElement.classList.add('desktop');
  postNative({ type: 'ready' });
}
