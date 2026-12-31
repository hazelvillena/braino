// The interface as a function of what Braino knows. Actions live in app.mjs, looks in styles.css.
import { h } from './dom.mjs';
import { goalIcon, goalIcons, grip, icon } from './icons.mjs';
import {
  addDays,
  dayKey,
  daysAway,
  dueLabel,
  formatDay,
  isOver,
  isYear,
  lastDayOf,
  longDay,
  placeOf,
  quarterMonths,
  quarterName,
  quarterOf,
  shiftPeriod,
  shortDay,
  tasksIn,
  yearOf,
} from './model.mjs';

const px = (value) => value + 'px';
const cx = (...names) => names.filter(Boolean).join(' ');
/** A button with a visible edge that goes down when pressed. */
const key = (props, ...children) =>
  h('button', { type: 'button', ...props, class: cx('key', props.class) }, ...children);
const iconButton = (name, label, props, size) =>
  h(
    'button',
    { type: 'button', 'aria-label': label, title: label, ...props, class: cx('icon-button', props.class) },
    icon(name, size),
  );
const tick = () => h('span', { class: 'tick-mark' }, icon('check'));

export function draw(app) {
  const s = app.state;
  return h(
    'div',
    {
      class: cx('app', s.width < 360 && 'narrow'),
      onpointerdown: (e) => app.outside(e),
    },
    header(app),
    tabBar(app),
    s.problem &&
      h(
        'div',
        { key: 'problem', class: 'problem', role: 'alert' },
        h('span', null, s.problem),
        iconButton('x', 'Dismiss', { onclick: () => app.set({ problem: '' }) }),
      ),
    s.panel === 'views' && arrange(app),
    s.panel === 'assistant' && assistant(app),
    !s.panel &&
      h(
        'div',
        { key: 'columns', class: 'columns' },
        app.columns().map((id, index, all) => column(app, id, all.length > 1)),
      ),
    s.hover && tooltip(s.hover),
    s.ghosts.map(ghost),
  );
}

// ---------- the top
function header(app) {
  const s = app.state;
  return h(
    'header',
    {
      onpointerdown: (e) => {
        if (!e.button && !e.target.closest('button')) app.dragWindow();
      },
      ondblclick: (e) => e.target.closest('button') || app.dragWindow('zoom'),
    },
    h('span', { class: 'lights', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
    h('img', { class: cx('brain', s.nods && 'nod-' + (s.nods % 2)), src: './icon.png', alt: '' }),
    h('strong', null, 'braino'),
    s.undo && key({ key: 'undo', class: 'undo', 'data-k': 'undo', onclick: () => app.undo() }, 'Undo'),
    h('span', { class: 'said', role: 'status' }, s.message || ''),
    key(
      {
        class: cx('quiet square push', s.panel && 'lit'),
        'data-k': 'arrange',
        'aria-label': 'Make it yours',
        title: 'Make it yours',
        'aria-pressed': !!s.panel,
        onclick: () => app.togglePanel('views'),
      },
      icon('sliders'),
    ),
    key(
      {
        class: cx('quiet square pin', s.pinned && 'chosen'),
        'aria-label': 'Keep on top',
        title: 'Keep on top',
        'aria-pressed': s.pinned,
        onclick: () => app.pin(),
      },
      icon('pin'),
    ),
  );
}
const viewIcons = { today: 'sun', week: 'cal', someday: 'cloud', goals: 'flag', done: 'done' };
const viewIcon = (id) => icon(viewIcons[id] || 'tag');
function tabBar(app) {
  const s = app.state,
    tabs = app.tabs(),
    roomy = tabs.length < 4;
  return h(
    'div',
    { class: cx('tabs-wrap', tabs.length > 5 && 'many') },
    h(
      'div',
      {
        class: cx('tabs', roomy && 'roomy', tabs.length > 4 && 'full'),
        role: 'tablist',
        'aria-label': 'Lists',
      },
      h('span', { class: 'tab-mark', 'aria-hidden': 'true' }),
      tabs.map((id) => {
        const on = id === s.view;
        return h(
          'button',
          {
            key: id,
            type: 'button',
            role: 'tab',
            'aria-selected': on,
            tabindex: on ? 0 : -1,
            'data-k': 'tab-' + id,
            class: cx(s.pulse === id && !on && 'pulse'),
            onclick: () => app.go(id),
            onkeydown: (e) => {
              const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
              if (!by) return;
              e.preventDefault();
              const next = tabs[(tabs.indexOf(id) + by + tabs.length) % tabs.length];
              app.go(next);
              app.want = 'tab-' + next;
            },
          },
          (roomy || (on && tabs.length < 5)) && viewIcon(id),
          h('span', null, app.nameOf(id)),
        );
      }),
    ),
  );
}

// ---------- a list
function column(app, id, titled) {
  const goals = id === 'goals';
  return h(
    'section',
    { key: 'list-' + id, class: 'list', 'data-list': id, 'aria-label': app.nameOf(id) },
    titled && !goals && h('h2', null, app.nameOf(id)),
    goals ? goalList(app) : taskList(app, id),
  );
}
function taskList(app, id) {
  const s = app.state,
    tasks = tasksIn(s.tasks, id),
    shown = id === 'done' ? tasks.slice(0, 200) : tasks;
  return [
    id === 'today' && s.nudge && nudge(app),
    id === 'today' && ['shortcut', 'login'].includes(s.welcome) && welcome(app),
    h(
      'div',
      { key: 'rows', class: 'rows', 'data-rows': id },
      shown.map((task) => row(app, task, id)),
    ),
    !shown.length && h('p', { key: 'empty', class: 'empty arrive' }, emptyText(app, id)),
    id === 'done' ? h('span', { key: 'end', class: 'end' }) : addBox(app, id),
  ];
}
function emptyText(app, id) {
  if (id === 'today' && app.state.welcome === 'capture')
    return 'What’s on your mind? Type it, then press Return.';
  return { today: 'All clear. Enjoy it.', done: 'What you finish waits here.' }[id] || 'Nothing here yet.';
}
/** The one or two words at the end of a row: whatever matters most in this list. */
function rowTag(task, id) {
  if (id === 'done') {
    const day = task.completedAt && dayKey(task.completedAt);
    if (!day) return '';
    const ago = -daysAway(day);
    return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : formatDay(day, { day: 'numeric', month: 'short' });
  }
  const due = dueLabel(task.dueDate);
  if (due) return due;
  if (task.date && id !== 'today' && shortDay(task.date)) return shortDay(task.date);
  return (id.startsWith('#') ? '' : task.bucket) || task.source || '';
}
function circle(app, task, props = {}) {
  const leaving = app.state.leaving[task.id]?.kind;
  const full = leaving === 'done' || (task.completed && leaving !== 'away');
  return h(
    'span',
    { class: cx('circle-wrap', leaving === 'done' && 'ticked') },
    h(
      'button',
      {
        type: 'button',
        class: cx('circle', full && 'full'),
        'data-k': 'c' + task.id,
        'aria-label': (task.completed ? 'Bring back ' : 'Finish ') + task.title,
        onclick: () => app.finish(task.id),
        ...props,
      },
      h('span', null, icon('check')),
    ),
  );
}
const words = (task, struck) => h('span', { class: cx('words', struck && 'struck') }, task.title);

function row(app, task, id) {
  const s = app.state,
    leaving = s.leaving[task.id],
    editing = s.edit?.id === task.id && !s.edit.goal,
    dragged = s.drag?.id === task.id && s.drag.view === id,
    done = task.completed,
    goal = !done && app.isOn('goals') && task.goal && app.goal(task.goal),
    // An open task shows its due date and category below, so only its day stays up here.
    tag = editing && !done ? (id !== 'today' && task.date && shortDay(task.date)) || '' : rowTag(task, id),
    tight = (app.columns().length > 1 ? s.width / 2 : s.width) < 400;
  return h(
    'div',
    {
      key: task.id,
      class: cx('row card', editing && 'editing', leaving?.kind, dragged && 'dragged'),
      'data-row': task.id,
      inert: !!leaving,
      style: {
        '--height': leaving && px(leaving.height),
        transform: dragged && `translateY(${s.drag.dy}px) scale(1.02)`,
      },
      onpointerdown: (e) => app.lift(task.id, e, id),
    },
    s.fresh[task.id] && h('span', { key: 'spark', class: 'spark', 'aria-hidden': 'true' }),
    h(
      'div',
      { class: 'line' },
      circle(app, task),
      editing && !done
        ? h('textarea', {
            key: 'edit',
            rows: 1,
            class: 'words',
            'data-k': 'edit',
            'aria-label': 'Edit task',
            maxlength: 500,
            value: s.edit.draft,
            oninput: (e) => app.set({ edit: { ...s.edit, draft: e.target.value } }),
            onkeydown: editKeys(app),
          })
        : h(
            'button',
            {
              key: 'title',
              type: 'button',
              class: 'title',
              'data-k': 't' + task.id,
              'aria-label': (done ? 'Open ' : 'Edit ') + task.title,
              onclick: () => (editing ? app.close(true) : app.open(task.id)),
            },
            words(task, leaving?.kind === 'done'),
          ),
      tag && h('span', { key: 'tag', class: cx('tag', tag === 'Overdue' && 'late') }, tag),
      task.notes &&
        !editing &&
        h(
          'button',
          {
            key: 'note',
            type: 'button',
            class: 'mark',
            'data-note': task.id,
            'aria-label': 'Note on ' + task.title,
            onclick: () => app.open(task.id),
          },
          icon('note'),
        ),
      goal &&
        !goal.won &&
        h(
          'button',
          {
            key: 'goal',
            type: 'button',
            class: 'mark',
            'data-goal': goal.id,
            'aria-label': 'Open goal ' + goal.title,
            onclick: () => app.goTo(goal),
          },
          goalIcon(app.iconOf(goal), 15),
        ),
      editing &&
        tight &&
        !done &&
        iconButton('trash', 'Delete', {
          key: 'bin',
          class: 'mark',
          'aria-label': 'Delete ' + task.title,
          onclick: () => app.remove(task.id),
        }),
    ),
    h(
      'div',
      { class: cx('fold', editing && 'open') },
      h('div', null, editing || leaving ? details(app, task, tight) : null),
    ),
  );
}
const editKeys = (app) => (e) => {
  if (e.key !== 'Enter' && e.key !== 'Escape') return;
  if (e.isComposing) return;
  e.preventDefault();
  app.close(e.key === 'Enter');
};
/** What opens under a task: its note, anything set on it, and when to do it. */
function details(app, task, tight) {
  const remove = (label, fields, message) => {
    const was = Object.fromEntries(Object.keys(fields).map((name) => [name, task[name]]));
    return key(
      {
        key: label,
        class: 'chip',
        'aria-label': `Remove “${label}” from ${task.title}`,
        title: 'Remove',
        onclick: () => {
          app.commit();
          app.want = 'edit';
          app.changeTask(task.id, fields);
          app.did(message, () => app.changeTask(task.id, was));
        },
      },
      label,
      icon('x', 10),
    );
  };
  return [
    h('textarea', {
      key: 'note',
      rows: 1,
      class: 'note',
      'data-k': 'note',
      placeholder: 'add a note',
      'aria-label': 'Note for ' + task.title,
      value: task.notes,
      oninput: (e) => app.changeTask(task.id, { notes: e.target.value }),
      onkeydown: (e) => {
        if (e.key !== 'Escape' && !(e.key === 'Enter' && (e.metaKey || e.ctrlKey))) return;
        e.preventDefault();
        app.close(true);
      },
    }),
    !task.completed &&
      (task.dueDate || task.bucket) &&
      h(
        'div',
        { key: 'chips', class: 'chips' },
        task.dueDate && remove(dueLabel(task.dueDate), { dueDate: null }, 'Due date removed.'),
        task.bucket && remove(task.bucket, { bucket: '' }, 'Category removed.'),
      ),
    task.completed
      ? h(
          'div',
          { key: 'delete', class: 'when' },
          key({ class: 'choice wide', onclick: () => app.finish(task.id) }, icon('check'), 'Bring back'),
          binKey(app, task, () => app.remove(task.id)),
        )
      : whenChoices(app, task, {
          tight,
          bin: !tight,
          choices: [
            ['Today', { date: dayKey(), plan: null }],
            ['Tomorrow', { date: addDays(dayKey(), 1), plan: null }],
            ['Someday', { date: null, plan: 'someday' }],
          ],
          choose: (when, message, on) => (on ? app.close(true) : app.move(task.id, when, message)),
          remove: () => app.remove(task.id),
        }),
  ];
}
const binKey = (app, task, onclick) =>
  key(
    { key: 'bin', class: 'choice icon-only', 'aria-label': 'Delete ' + task.title, title: 'Delete', onclick },
    icon('trash'),
  );
/** Today, Tomorrow or a date. The calendar takes the place of the row, one week at a time. */
function whenChoices(app, task, { tight, bin, choices, choose, remove }) {
  const s = app.state,
    away = task.date ? daysAway(task.date) : null,
    today = dayKey();
  const isOn = (when) =>
    when.date
      ? when.date === task.date || (when.date === today && !!task.date && task.date < today)
      : !task.date && placeOf(task) === 'someday';
  const named = choices.some(([, when]) => isOn(when));
  if (s.cal !== task.id)
    return h(
      'div',
      { key: 'when', class: 'when', role: 'group', 'aria-label': 'When' },
      choices.map(([name, when]) => {
        const on = isOn(when);
        return key(
          {
            key: name,
            class: cx('choice', on && 'soft'),
            'aria-pressed': on,
            onclick: () => choose(when, `Moved to ${name}.`, on),
          },
          on && !tight && icon('check'),
          name,
        );
      }),
      key(
        {
          key: 'cal',
          class: cx('choice icon-only', task.date && !named && 'soft'),
          'data-k': 'cal-' + task.id,
          'aria-label': 'Pick a date for ' + task.title,
          title: 'Pick a date',
          onclick: () => {
            app.want = 'day-on';
            app.still = true;
            app.set({ cal: task.id, calWeek: away > 0 ? Math.floor(away / 7) : 0 });
          },
        },
        icon('cal'),
      ),
      bin && binKey(app, task, remove),
    );
  const week = s.calWeek || 0;
  const back = () => {
    app.want = 'cal-' + task.id;
    app.still = true;
    app.set({ cal: null });
  };
  const inWeek = away !== null && away >= week * 7 && away < week * 7 + 7;
  return h(
    'div',
    {
      key: 'dates',
      class: 'dates arrive',
      role: 'group',
      'aria-label': 'Pick a date for ' + task.title,
      onkeydown: (e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        back();
      },
    },
    iconButton('chev', week ? 'Earlier' : 'Back', {
      key: 'prev',
      class: 'back',
      onclick: () => (week ? app.set({ calWeek: week - 1 }) : back()),
    }),
    Array.from({ length: 7 }, (_, index) => {
      const date = addDays(today, week * 7 + index),
        on = date === task.date,
        full = formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' });
      return h(
        'button',
        {
          key: 'day' + index,
          type: 'button',
          class: cx('day', on && 'soft'),
          'data-k': on || (!index && !inWeek) ? 'day-on' : 'day' + index,
          'aria-label': full,
          'aria-pressed': on,
          onclick: () => choose({ date, plan: null }, `Saved for ${full}.`, false),
        },
        h(
          'small',
          null,
          formatDay(date, week && !index ? { month: 'short' } : { weekday: tight ? 'narrow' : 'short' }),
        ),
        h('b', null, String(Number(date.slice(8)))),
      );
    }),
    iconButton('chev', 'Later', { key: 'next', onclick: () => app.set({ calWeek: week + 1 }) }),
  );
}

// ---------- the add box
function addBox(app, id) {
  const s = app.state,
    draft = s.drafts[id] || '',
    typed = !!draft.trim(),
    read = id === 'goals' ? {} : app.reading(id);
  const chips = [
    read.goal && 'Goal',
    read.date !== undefined && (read.date ? longDay(read.date) : 'Someday'),
    read.dueDate && 'Due ' + longDay(read.dueDate).replace(/^To/, 'to'),
    read.bucket,
  ].filter(Boolean);
  const label = id === 'goals' ? goalPrompt(s).label : 'New task for ' + app.nameOf(id);
  return [
    h('span', { key: 'room', class: 'room', 'aria-hidden': 'true' }),
    h(
      'div',
      { key: 'dock', class: 'dock' },
      h(
        'form',
        {
          class: cx('add', typed && 'typed', s.focus === id && 'ready'),
          onsubmit: (e) => {
            e.preventDefault();
            id === 'goals' ? app.addGoal() : app.add(id);
          },
        },
        h(
          'button',
          { class: 'plus', 'aria-label': 'Add' },
          h('span', { class: 'plus-ring' }),
          h('span', { class: 'plus-sign' }, icon('plus')),
        ),
        h('input', {
          'data-k': 'new-' + id,
          'aria-label': label,
          placeholder: id === 'goals' ? goalPrompt(s).placeholder : 'add something',
          maxlength: 500,
          autocomplete: 'off',
          value: draft,
          oninput: (e) => app.type(id, e.target.value),
          onfocus: () => app.set({ focus: id }),
          onblur: () => app.set({ focus: null }),
        }),
        chips.map((text) =>
          h(
            'button',
            {
              key: text,
              type: 'button',
              class: 'hint arrive',
              'aria-label': text + '. Click to keep it as text',
              title: 'Click to keep it as text',
              onclick: () => app.keepAsText(id),
            },
            text,
            icon('x', 10),
          ),
        ),
      ),
    ),
  ];
}

// ---------- cards above the list
function nudge(app) {
  const s = app.state,
    goal = app.goal(s.nudge);
  if (!goal) return null;
  const later = s.remind === 'Monthly' ? 'Not this month' : 'Not this week';
  return h(
    'div',
    {
      key: 'nudge',
      class: cx('nudge card', s.nudgeOut ? 'away' : 'arrive'),
      style: { '--height': '90px' },
      role: 'group',
      'aria-label': 'A nudge about ' + goal.title,
    },
    h(
      'div',
      { class: 'nudge-head' },
      h('span', { class: 'badge', 'aria-hidden': 'true' }, goalIcon(app.iconOf(goal))),
      h(
        'button',
        {
          type: 'button',
          class: 'title goal-name',
          'aria-label': 'Open goal ' + goal.title,
          onclick: () => app.goTo(goal),
        },
        goal.title,
      ),
      iconButton('x', later, { onclick: () => app.answerNudge(null) }),
    ),
    h(
      'form',
      {
        class: 'step-form',
        onsubmit: (e) => {
          e.preventDefault();
          const text = (s.nudgeText || '').trim();
          if (text) app.answerNudge(text);
        },
      },
      h('span', { class: 'plus-sign', 'aria-hidden': 'true' }, icon('plus')),
      h('input', {
        'data-k': 'nudge-i',
        'aria-label': 'One small step for ' + goal.title,
        placeholder: s.remind === 'Monthly' ? 'one small step this month?' : 'one small step this week?',
        autocomplete: 'off',
        value: s.nudgeText || '',
        oninput: (e) => app.set({ nudgeText: e.target.value }),
      }),
    ),
  );
}
/** First launch: press the shortcut once, then choose whether Braino opens with the Mac. */
function welcome(app) {
  const s = app.state,
    shortcut = s.welcome === 'shortcut';
  return h(
    'div',
    {
      key: 'welcome-' + s.welcome,
      class: 'welcome card arrive',
      role: 'group',
      'aria-label': 'Getting started',
    },
    h(
      'p',
      null,
      shortcut
        ? ['Now press ', h('kbd', null, s.shortcut), ' to hide me, and again to come back.']
        : 'Open Braino when your Mac starts?',
    ),
    h(
      'div',
      { class: 'when' },
      shortcut
        ? [
            key(
              { key: 'change', class: 'choice', onclick: () => app.native({ type: 'settings' }) },
              'Change it',
            ),
            key({ key: 'skip', class: 'choice', onclick: () => app.setWelcome('login') }, 'Skip'),
          ]
        : [
            key(
              {
                key: 'yes',
                class: 'choice',
                onclick: () => {
                  app.native({ type: 'login' });
                  app.setWelcome('done');
                },
              },
              'Yes, please',
            ),
            key({ key: 'no', class: 'choice', onclick: () => app.setWelcome('done') }, 'Not now'),
          ],
    ),
  );
}

// ---------- goals
const spansFrom = (now) => [0, 1, 2, 3].map((by) => shiftPeriod(quarterOf(now), by));
function goalPrompt(s) {
  if (isYear(s.span) && s.span !== yearOf())
    return { placeholder: 'add a goal for ' + s.span, label: 'New goal for ' + s.span };
  if (isYear(s.span)) return { placeholder: 'add a goal for the year', label: 'New goal for this year' };
  if (s.span !== quarterOf()) {
    const months = quarterMonths(s.span);
    return { placeholder: 'add a goal for ' + months, label: 'New goal for ' + months };
  }
  const any = s.goals.some((g) => g.when === s.span);
  return {
    placeholder: any ? 'add a goal' : 'what would make this quarter good?',
    label: 'New goal for this quarter',
  };
}
/** Unfinished goals from an earlier quarter wait in this one until they get an answer. */
function goalsFor(s, when) {
  const current = when === quarterOf() || when === yearOf();
  return s.goals.filter(
    (g) =>
      g.when === when ||
      (current && isYear(g.when) === isYear(when) && (s.kept.includes(g.id) || (!g.won && g.when < when))),
  );
}
function goalList(app) {
  const s = app.state,
    year = isYear(s.span),
    mine = goalsFor(s, s.span),
    asking = mine.filter((g) => isOver(g) && !s.kept.includes(g.id)),
    current = quarterOf(),
    low = s.height < 420;
  const titleOf = (when) => {
    if (when === current) return 'This quarter';
    if (!isYear(when)) return quarterName(when);
    return when === yearOf() ? 'Year' : when;
  };
  const longTitle = (when) => {
    if (isYear(when) && when === yearOf()) return 'This year';
    return isYear(when) || when === current ? titleOf(when) : `${quarterName(when)}, ${quarterMonths(when)}`;
  };
  // Next year only appears once something is planned for it.
  const nextYear = shiftPeriod(yearOf(), 1),
    spans = [...spansFrom(), yearOf(), ...(s.goals.some((g) => g.when === nextYear) ? [nextYear] : [])];
  // A year shows its quarters at a glance. Past ones only appear if something was planned.
  const itsYear = s.span.slice(0, 4),
    itsQuarters = [1, 2, 3, 4].map((n) => `${itsYear}-Q${n}`),
    ahead = itsYear === yearOf() ? spans.filter((when) => !isYear(when)) : [];
  const quarters = [...new Set([...itsQuarters, ...ahead])].filter(
    (when) => goalsFor(s, when).length || (when >= current && when.startsWith(itsYear)),
  );
  const over = asking.length && asking.every((g) => g.when < (year ? yearOf() : current));
  const ending = year ? (over ? 'Last year' : 'This year') : over ? 'Last quarter' : 'This quarter';
  return [
    h(
      'div',
      { key: 'spans', class: cx('spans', low && 'loose') },
      spans.map((when) =>
        h(
          'button',
          {
            key: when,
            type: 'button',
            class: cx('span', s.span === when && 'on'),
            'data-k': 'span-' + when,
            'aria-pressed': s.span === when,
            'aria-label': longTitle(when),
            title: longTitle(when),
            onclick: () => app.showSpan(when),
          },
          h('span', null, titleOf(when)),
        ),
      ),
      key(
        {
          class: cx('quiet bell', s.bell && 'lit', s.remind === 'Never' && 'off'),
          'data-k': 'bell',
          'aria-label': s.remind === 'Never' ? 'Reminders are off' : 'Reminds you: ' + s.remind,
          title: s.remind === 'Never' ? 'Reminders are off' : 'Reminds you: ' + s.remind,
          'aria-expanded': !!s.bell,
          onclick: () => app.set({ bell: !s.bell }),
        },
        icon('bell'),
      ),
    ),
    s.bell &&
      h(
        'div',
        { key: 'bell', class: 'when arrive', role: 'group', 'aria-label': 'Remind me about my goals' },
        ['Mondays', 'Monthly', 'Never'].map((name) =>
          key(
            {
              key: name,
              class: cx('choice', s.remind === name && 'soft'),
              'aria-pressed': s.remind === name,
              onclick: () => app.setRemind(name),
            },
            s.remind === name && icon('check'),
            name,
          ),
        ),
      ),
    asking.length > 0 && h('p', { key: 'ask', class: 'asking' }, `${ending} is over. What next?`),
    h(
      'div',
      { key: 'goals', class: 'rows', 'data-rows': 'goals' },
      mine.map((g) => goalCard(app, g, asking)),
    ),
    year &&
      quarters.map((when) => {
        const list = goalsFor(s, when);
        const reachable = spans.includes(when);
        return h(
          'div',
          { key: 'group-' + when, class: 'group' },
          h(
            reachable ? 'button' : 'div',
            {
              type: reachable ? 'button' : null,
              class: 'group-title',
              'aria-label': `${titleOf(when)}, ${list.length ? quarterMonths(when) : 'nothing yet'}`,
              onclick: () => reachable && app.showSpan(when, true),
            },
            titleOf(when),
            h('span', null, list.length ? quarterMonths(when) : 'Nothing yet'),
          ),
          list.length > 0 &&
            h(
              'div',
              { class: 'rows', 'data-rows': 'goals' },
              list.map((g) => goalCard(app, g, asking)),
            ),
        );
      }),
    asking.length ? h('span', { key: 'end', class: 'end' }) : addBox(app, 'goals'),
  ];
}
function goalCard(app, goal, asking) {
  const s = app.state;
  if (goal.won)
    return h(
      'div',
      { key: goal.id, class: 'row card won-goal', 'data-row': goal.id },
      h(
        'div',
        { class: 'line' },
        h(
          'button',
          {
            type: 'button',
            class: 'badge title',
            'data-k': 't' + goal.id,
            'aria-label': 'Bring back ' + goal.title,
            title: 'Bring it back',
            onclick: () => app.bringBack(goal),
          },
          icon('check'),
        ),
        h('span', { class: 'goal-name' }, goal.title),
        h('span', { class: 'tag' }, 'Done'),
      ),
    );
  const leaving = s.leaving[goal.id],
    won = leaving?.kind === 'won',
    kept = s.kept.includes(goal.id),
    ask = isOver(goal) && !kept,
    editing = s.edit?.id === goal.id,
    held = won && leaving.open,
    open = editing || held || (goal.open && !ask),
    picking = editing && s.pick === goal.id,
    half = s.halves[goal.id] || '',
    steps = app.steps(goal.id),
    { done, all } = app.progress(goal.id),
    full = all > 0 && done === all && !won && !kept,
    stepOpen = editing && steps.some((t) => t.id === s.step && !s.leaving[t.id]),
    roomy = !stepOpen && (editing || held || !!half || !steps.some((t) => !s.leaving[t.id])),
    allTicked = steps.length > 0 && steps.every((t) => s.leaving[t.id]?.kind === 'done'),
    askOpen = ask && !editing && !leaving?.open,
    lit = s.lit === goal.id && app.glow % 2,
    canWin = (editing && !half.trim() && !s.hold && done > 0) || held;
  // The empty step field folds after the last tick has been seen.
  const foldTiming = {
    'transition-duration': app.instant ? '0ms' : null,
    'transition-delay': allTicked && !editing ? '220ms' : null,
  };
  const iconLabel = 'Change the icon for ' + goal.title;
  return h(
    'div',
    {
      key: goal.id,
      class: cx('row card goal', editing && 'editing', open && 'open', won ? 'winning' : leaving?.kind),
      'data-row': goal.id,
      inert: !!leaving,
      style: { '--height': leaving && px(leaving.height) },
    },
    h(
      'div',
      { class: cx('line goal-head', s.height < 420 && 'low') },
      h(
        'button',
        {
          type: 'button',
          class: cx('ring', open && !leaving && 'key', won && 'gold'),
          'data-ring': goal.id,
          'data-k': 'ring-' + goal.id,
          tabindex: open && !leaving ? 0 : -1,
          'aria-hidden': !(open && !leaving),
          'aria-label': iconLabel,
          'aria-expanded': picking,
          onclick: () => {
            if (!open) return app.open(goal.id, true);
            app.want = picking ? 'ring-' + goal.id : 'pick-on';
            if (editing) app.set({ pick: picking ? null : goal.id });
            else app.touch(goal.id, { pick: goal.id });
          },
        },
        h('svg', {
          class: cx('arc', s.lit === goal.id && 'bounce-' + lit),
          viewBox: '0 0 28 28',
          width: 28,
          height: 28,
          fill: 'none',
          'stroke-width': 2.5,
          'aria-hidden': 'true',
          style: {
            '--arc': (done && !won ? (done / all) * 78.54 : 0) + 'px',
            '--arc-on': done && !won ? 1 : 0,
          },
          html: '<circle class="track" cx="14" cy="14" r="12.5"/><circle class="so-far" cx="14" cy="14" r="12.5"/>',
        }),
        won ? icon('check') : goalIcon(app.iconOf(goal), 14),
      ),
      editing
        ? h('textarea', {
            key: 'edit',
            rows: 1,
            class: 'words goal-name',
            'data-k': 'edit',
            'aria-label': 'Edit goal',
            maxlength: 200,
            value: s.edit.draft,
            oninput: (e) => app.set({ edit: { ...s.edit, draft: e.target.value } }),
            onkeydown: (e) => {
              if ((e.key !== 'Enter' && e.key !== 'Escape') || e.isComposing) return;
              e.preventDefault();
              if (e.key === 'Escape') return app.close(false);
              app.commit();
              app.want = 't' + goal.id;
              app.set({ edit: null, pick: null });
            },
          })
        : h(
            'button',
            {
              key: 'title',
              type: 'button',
              class: 'title goal-name',
              'data-k': 't' + goal.id,
              'aria-label': 'Open goal ' + goal.title,
              onclick: () => app.open(goal.id, true),
            },
            goal.title,
          ),
      h(
        'span',
        { class: 'count' },
        won ? 'Done' : kept ? `On to ${isYear(goal.when) ? goal.when : quarterName(goal.when)}` : '',
        !won &&
          !kept &&
          all > 0 &&
          h(
            'span',
            { role: 'img', 'aria-label': `${done} of ${all} steps done` },
            h('b', { class: cx(s.lit === goal.id && 'roll-' + lit) }, String(done)),
            '/' + all,
          ),
        h(
          'span',
          { class: cx('all-done', full && 'on') },
          full &&
            h('span', { class: s.lit === goal.id ? 'pop' : 'appear', 'aria-hidden': 'true' }, icon('check')),
        ),
      ),
      !ask &&
        !leaving &&
        iconButton('chev', (open ? 'Close ' : 'Open ') + goal.title, {
          key: 'arrow',
          class: cx('arrow', open && 'down'),
          title: null,
          'data-k': 'c' + goal.id,
          'aria-expanded': !!open,
          onclick: (e) => app.toggleGoal(goal.id, open, e),
        }),
    ),
    ask &&
      h(
        'div',
        { key: 'ask', class: cx('fold', askOpen && 'open') },
        h('div', null, answers(app, goal, asking)),
      ),
    h(
      'div',
      {
        class: cx('fold goal-body', open && 'open', open && !roomy && !picking && 'snug'),
        style: foldTiming,
      },
      h(
        'div',
        null,
        picking &&
          h(
            'div',
            { key: 'icons', class: 'icons arrive', role: 'group', 'aria-label': iconLabel },
            Object.entries(goalIcons).map(([name, [label]]) => {
              const on = app.iconOf(goal) === name;
              return key(
                {
                  key: name,
                  class: cx(on && 'chosen'),
                  'data-k': on ? 'pick-on' : 'pick-' + name,
                  'aria-label': label,
                  title: label,
                  'aria-pressed': on,
                  onclick: () => app.setIcon(goal.id, name),
                },
                goalIcon(name, 18),
              );
            }),
          ),
        !picking &&
          h(
            'div',
            { key: 'steps', class: 'steps' },
            steps.map((task) => step(app, goal, task, editing)),
            h(
              'div',
              { key: 'foot', class: cx('fold', roomy && 'open'), style: foldTiming },
              h('div', null, stepForm(app, goal, { editing, held, half, canWin })),
            ),
          ),
      ),
    ),
  );
}
/** The two answers when a quarter or a year is over. */
function answers(app, goal, asking) {
  const current = isYear(goal.when) ? yearOf() : quarterOf(),
    unit = isYear(goal.when) ? 'year' : 'quarter',
    next = asking.find((g) => g.id !== goal.id);
  return h(
    'div',
    { class: 'when', role: 'group', 'aria-label': 'What to do with ' + goal.title },
    key({ class: 'choice', onclick: () => app.goalAway(goal.id, true) }, icon('check'), 'Done'),
    key(
      { class: 'choice', onclick: () => app.carry(goal, next?.id) },
      icon('next'),
      (goal.when < current ? 'This ' : 'Next ') + unit,
    ),
    goal.when < current || lastDayOf(goal.when) === dayKey()
      ? key(
          {
            class: 'choice icon-only',
            'aria-label': 'Let go of ' + goal.title,
            title: 'Let it go',
            onclick: () => app.goalAway(goal.id, false),
          },
          icon('trash'),
        )
      : null,
  );
}
function stepForm(app, goal, { editing, held, half, canWin }) {
  return h(
    'div',
    { class: 'step-foot' },
    h(
      'form',
      {
        class: 'step-form',
        onsubmit: (e) => {
          e.preventDefault();
          app.addStep(goal.id);
        },
        onclick: (e) => e.currentTarget.querySelector('input').focus(),
      },
      h('span', { class: 'plus-sign', 'aria-hidden': 'true' }, icon('plus')),
      h('input', {
        'data-k': 'step-' + goal.id,
        'aria-label': 'Next step for ' + goal.title,
        placeholder: 'add a step',
        maxlength: 500,
        autocomplete: 'off',
        value: half,
        oninput: (e) => app.set({ halves: { ...app.state.halves, [goal.id]: e.target.value } }),
        onfocus: () => editing || app.touch(goal.id),
      }),
    ),
    editing &&
      half.trim() &&
      key({ key: 'add', class: 'choice', onclick: () => app.addStep(goal.id) }, 'Add'),
    canWin &&
      key(
        {
          key: 'win',
          class: 'choice',
          'aria-label': 'Goal done: ' + goal.title,
          onclick: () => app.goalAway(goal.id, true),
        },
        'Goal done',
      ),
    (editing || held) &&
      key(
        {
          key: 'bin',
          class: 'choice icon-only',
          'aria-label': 'Delete goal ' + goal.title,
          title: 'Delete',
          onclick: () => app.goalAway(goal.id, false),
        },
        icon('trash'),
      ),
  );
}
function step(app, goal, task, editing) {
  const s = app.state,
    leaving = s.leaving[task.id],
    open = (editing && s.step === task.id && !leaving) || (leaving?.kind === 'away' && leaving.open),
    place = placeOf(task);
  const when =
    dueLabel(task.dueDate) ||
    (task.date
      ? shortDay(task.date) || 'Today'
      : place === 'week'
        ? 'This week'
        : place === 'someday'
          ? 'Someday'
          : '');
  return h(
    'div',
    {
      key: task.id,
      class: cx('step', leaving?.kind),
      'data-step': task.id,
      inert: !!leaving,
      style: { '--height': leaving && px(leaving.height) },
    },
    h(
      'div',
      { class: 'step-line' },
      circle(app, task, { 'data-k': null }),
      open
        ? h('input', {
            key: 'edit',
            'data-k': 'stept-' + task.id,
            'aria-label': 'Edit step',
            maxlength: 500,
            autocomplete: 'off',
            value: s.stepText,
            oninput: (e) => {
              app.set({ stepText: e.target.value });
              app.changeTask(task.id, { title: e.target.value.trim() || s.stepWas });
            },
            onkeydown: (e) => {
              if ((e.key !== 'Enter' && e.key !== 'Escape') || e.isComposing) return;
              e.preventDefault();
              app.closeStep(task, e.key === 'Enter');
            },
          })
        : h(
            'button',
            {
              key: 'words',
              type: 'button',
              class: 'step-title',
              'aria-label': 'Edit step ' + task.title,
              onclick: () => app.openStep(task),
            },
            words(task, leaving?.kind === 'done'),
          ),
      !(open && !when) &&
        h(
          'button',
          {
            key: 'day',
            type: 'button',
            class: cx('step-day', !when && 'icon-only'),
            'data-k': 'stepd-' + task.id,
            'aria-label': `${when ? when + '. Change' : 'Choose'} the day for ${task.title}`,
            title: when ? 'Change the day' : 'Choose a day',
            onclick: () => app.openStep(task),
          },
          when || icon('cal'),
        ),
    ),
    h(
      'div',
      { class: cx('fold', open && 'open') },
      h(
        'div',
        null,
        (open || editing) &&
          whenChoices(app, task, {
            tight: s.width / app.columns().length < 400,
            bin: true,
            choices: [
              ['Today', { date: dayKey(), plan: null }],
              ['Tomorrow', { date: addDays(dayKey(), 1), plan: null }],
            ],
            choose: (when, message, on) =>
              app.setStepDay(task, on ? { date: null, plan: null } : when, on ? 'No day.' : message),
            remove: () => app.removeStep(task),
          }),
      ),
    ),
  );
}

// ---------- make it yours
function arrange(app) {
  const s = app.state;
  return h(
    'div',
    { key: 'arrange', class: 'panel arrive', role: 'group', 'aria-label': 'Make it yours' },
    h(
      'div',
      { class: 'card arrange' },
      s.views.map(({ id, on }) => {
        const grabbed = s.grab?.id === id,
          category = id.startsWith('#') && id.slice(1),
          renaming = category && s.renaming === category;
        const name = app.nameOf(id);
        return h(
          'div',
          {
            key: id,
            class: cx('arrange-row', grabbed && 'grabbed', !on && 'hidden-view'),
            style: { transform: grabbed && `translateY(${s.grab.dy}px) scale(1.03)` },
          },
          h(
            'button',
            {
              type: 'button',
              class: 'grip',
              'data-k': 'grip-' + id,
              'aria-label': `Move ${name}. Use the up and down arrow keys`,
              onpointerdown: (e) => app.grabTab(id, e),
              onkeydown: (e) => {
                const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
                if (!by) return;
                e.preventDefault();
                app.orderTab(id, by);
              },
            },
            grip(),
          ),
          viewIcon(id),
          renaming
            ? h('input', {
                key: 'rename',
                'data-k': 'rename',
                'aria-label': 'Rename ' + category,
                maxlength: 40,
                value: s.renameText,
                oninput: (e) => app.set({ renameText: e.target.value }),
                onkeydown: (e) => {
                  if (e.key !== 'Enter' || e.isComposing) return;
                  e.preventDefault();
                  if (s.renameText.trim()) app.changeCategory(category, s.renameText);
                },
              })
            : category
              ? h(
                  'button',
                  {
                    key: 'name',
                    type: 'button',
                    class: 'arrange-name',
                    'aria-label': 'Rename ' + category,
                    title: 'Rename',
                    onclick: () => {
                      app.want = 'rename';
                      app.set({ renaming: category, renameText: category });
                    },
                  },
                  name,
                )
              : h('span', { key: 'name', class: 'arrange-name' }, name),
          renaming &&
            iconButton('trash', `Delete ${category}. Its tasks are kept`, {
              key: 'bin',
              title: 'Delete. Its tasks are kept',
              onclick: () => app.changeCategory(category, ''),
            }),
          !renaming && id !== 'today' && toggle(on, 'Show ' + name, () => app.flip(id)),
        );
      }),
    ),
    link('chat', 'Ask an assistant', icon('chev'), () => app.showPanel('assistant')),
    link('key', 'Shortcut', h('kbd', null, s.shortcut), () => app.native({ type: 'settings' })),
  );
}
const toggle = (on, label, onclick) =>
  h(
    'button',
    { type: 'button', class: 'switch', role: 'switch', 'aria-checked': on, 'aria-label': label, onclick },
    h('span', null, h('i')),
  );
const link = (name, label, end, onclick) =>
  h(
    'button',
    { type: 'button', class: 'link', 'data-k': name === 'chat' ? 'panel-assistant' : null, onclick },
    icon(name),
    label,
    h('span', null, end),
  );

// How each assistant learns about Braino’s small helper. Everything runs on this Mac.
const assistants = {
  'Claude Code': {
    setup: (path) => `claude mcp add --scope user braino -- ${/\s/.test(path) ? `"${path}"` : path}`,
    steps: ['Copy the setup', 'Paste it into Terminal'],
  },
  ChatGPT: {
    setup: (path) => path,
    steps: ['Copy the setup', 'Open Settings in the Mac app', 'Paste it as a new MCP server'],
  },
  Cursor: {
    setup: (path) => JSON.stringify({ mcpServers: { braino: { command: path } } }),
    steps: ['Copy the setup', 'Paste it into MCP settings'],
  },
  'Any chat': { steps: ['Copy a list from the chat', 'Paste it where you add tasks'] },
};
function assistant(app) {
  const s = app.state,
    chosen = s.assistant,
    guide = assistants[chosen],
    setup = guide?.setup?.(s.helper),
    // Claude Code calls itself “Claude” once it is connected.
    live = !!chosen && s.assistants.includes(chosen.replace(' Code', ''));
  return h(
    'div',
    { key: 'assistant', class: 'panel arrive', role: 'group', 'aria-label': 'Ask an assistant' },
    h(
      'div',
      { class: 'panel-title' },
      iconButton('chev', 'Back', {
        class: 'back',
        'data-k': 'panel-back',
        onclick: () => app.showPanel('views'),
      }),
      'Ask an assistant',
    ),
    h(
      'div',
      { class: 'when wrap', role: 'group', 'aria-label': 'Which assistant?' },
      Object.keys(assistants).map((name) =>
        key(
          {
            key: name,
            class: cx('choice', chosen === name && 'chosen'),
            'aria-pressed': chosen === name,
            onclick: () => app.set({ assistant: name, copied: 0 }),
          },
          name,
        ),
      ),
    ),
    !chosen &&
      h(
        'p',
        { key: 'about', class: 'about' },
        'Ask for a task or a goal in the chat you already use, and it lands here. It can add things, never change or delete them.',
      ),
    chosen &&
      h(
        'ol',
        { key: 'how-' + chosen, class: 'card how arrive' },
        live
          ? h('li', { key: 'live' }, tick(), `Connected. Say hi to ${chosen.replace(' Code', '')}.`)
          : guide.steps.map((text, index) => h('li', { key: index }, h('b', null, String(index + 1)), text)),
      ),
    setup &&
      !live &&
      key(
        { key: 'copy', class: 'choice big', onclick: () => app.copySetup(setup) },
        s.copied > 0 ? 'Copied' : 'Copy setup',
      ),
    setup &&
      s.copied < 0 &&
      h('input', {
        key: 'by-hand',
        class: 'by-hand',
        'aria-label': 'Setup text',
        readonly: true,
        value: setup,
      }),
    s.assistants.length > 0 &&
      h(
        'div',
        { key: 'see', class: 'link plain' },
        'Let it see my list',
        toggle(s.seen, 'Let it see my list', () => app.set({ seen: !s.seen })),
      ),
  );
}

// ---------- floating things
function tooltip({ title, note, list, top, bottom, right }) {
  return h(
    'div',
    {
      key: 'tooltip',
      class: cx('tooltip', bottom === undefined ? 'below' : 'above'),
      role: 'tooltip',
      style: {
        top: top === undefined ? null : px(top),
        bottom: bottom === undefined ? null : px(bottom),
        right: px(right),
      },
    },
    note ? h('span', { class: 'tooltip-note' }, note) : h('b', null, title),
    list.map((text, index) => h('i', { key: index }, text)),
  );
}
const ghost = ({ kind, title, x, y, w, h: tall, dx, dy, delay = 0 }, index) =>
  h(
    'span',
    {
      key: kind + index,
      class: 'ghost-' + kind,
      'aria-hidden': 'true',
      style: {
        left: px(x),
        top: px(y),
        width: px(w),
        height: px(tall),
        '--dx': px(dx),
        '--dy': px(dy),
        '--delay': delay + 'ms',
      },
    },
    title,
  );
