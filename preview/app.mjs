import {
  dayKey,
  parseDay,
  addDays,
  weekDays,
  normalize,
  activeTasks,
  completedTasks,
  toggleTask,
  captureTask,
  moveTask,
  restoreTaskOrder,
  laterTasks,
  dueLabel,
  planningChoices,
  findCategory,
  replaceCategory,
  parseCapture,
} from './model.mjs';
const $ = (s) => document.querySelector(s),
  key = 'braino-preview-v2';
const icons = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  week: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18"/>',
  someday: '<path d="M4 13a5 5 0 0 1 6-7 6 6 0 0 1 10 5 4 4 0 0 1-1 8H7a4 4 0 0 1-3-6Z"/>',
  check: '<path d="m4 10 4 4 8-9"/>',
  more: '<circle cx="5" cy="12" r=".5"/><circle cx="12" cy="12" r=".5"/><circle cx="19" cy="12" r=".5"/>',
};
const svg = (name) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  node.setAttribute('viewBox', name === 'check' ? '0 0 20 20' : '0 0 24 24');
  node.setAttribute('aria-hidden', 'true');
  node.innerHTML = icons[name];
  return node;
};
const demo = () => [
  {
    id: crypto.randomUUID(),
    title: 'Make space for a good idea',
    date: dayKey(),
    notes: '',
    bucket: '',
    completed: false,
  },
  {
    id: crypto.randomUUID(),
    title: 'A little progress on Braino',
    date: dayKey(),
    notes: 'One small step is enough.',
    bucket: '',
    completed: false,
  },
  {
    id: crypto.randomUUID(),
    title: 'Take a proper screen break',
    date: dayKey(),
    notes: '',
    bucket: '',
    completed: false,
  },
  {
    id: crypto.randomUUID(),
    title: 'Explore a new idea',
    date: addDays(dayKey(), 2),
    notes: '',
    bucket: '',
    completed: false,
  },
  {
    id: crypto.randomUUID(),
    title: 'A place for a someday thought',
    date: null,
    notes: '',
    bucket: '',
    completed: false,
  },
];
const nativeData = window.brainoNativeData;
if (nativeData) document.documentElement.classList.add('desktop');
let tasks;
if (nativeData) {
  tasks = normalize(nativeData.tasks || []);
} else {
  try {
    const stored = localStorage.getItem(key) || localStorage.getItem('braino-preview-v1');
    if (stored) tasks = normalize(JSON.parse(stored));
  } catch {}
  if (!Array.isArray(tasks)) tasks = demo();
}
let draggedTaskId = null,
  pointerReorder = null;
let renderedDay = null;
let view = 'Today',
  day = null,
  bucket = 'all',
  expanded = new Set(),
  pending = new Map(),
  lastUndo = null;
let customCategories = nativeData?.categories || [];
if (!nativeData) {
  try {
    customCategories = JSON.parse(localStorage.getItem('braino-preview-categories') || '[]');
    if (!Array.isArray(customCategories)) customCategories = [];
  } catch {}
}
const openField = new Map(),
  inlineDrafts = new Map(),
  notesOpen = new Set(),
  collapsedDays = new Set();
const defaultBucket = () => (bucket === 'all' || bucket === 'none' ? '' : bucket);
const reduce = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('reduce-motion');
const save = () => {
  if (nativeData) {
    if (nativeData.readOnly) {
      announce('Tasks could not be loaded. Reopen Braino before editing.', { sticky: true });
      return;
    }
    postNative({ type: 'save', tasks });
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(tasks));
  } catch {
    announce('Storage unavailable. Changes last for this visit.');
  }
};
let announceTimer;
// Messages clear themselves; problems stay until something replaces them.
const announce = (text, { sticky = false } = {}) => {
  clearTimeout(announceTimer);
  $('.status span').textContent = text;
  if (!sticky) announceTimer = setTimeout(() => ($('.status span').textContent = ''), 6000);
};
const undoLabels = {
  complete: 'Undo complete',
  delete: 'Undo delete',
  move: 'Undo move',
  category: 'Undo category change',
};
function setUndo(action) {
  lastUndo = action;
  const button = $('.status button');
  button.hidden = !action;
  button.textContent = action ? undoLabels[action.kind] : 'Undo';
}
const postNative = (message) => window.webkit.messageHandlers.braino.postMessage(message);
const allCategories = () =>
  [...new Set([...customCategories, ...tasks.map((t) => t.bucket).filter(Boolean)])].sort();
/** Returns the existing spelling when the category is already known. */
function addCategory(name) {
  const existing = findCategory(allCategories(), name);
  if (existing) return existing;
  customCategories = [...customCategories, name];
  saveCategories();
  return name;
}
function saveCategories() {
  if (nativeData) {
    if (!nativeData.readOnly) postNative({ type: 'categories', categories: customCategories });
    return;
  }
  try {
    localStorage.setItem('braino-preview-categories', JSON.stringify(customCategories));
  } catch {}
}
const formatDate = (key, options = { weekday: 'long', month: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat(undefined, options).format(parseDay(key));
function option(value, label) {
  const o = document.createElement('option');
  o.value = value;
  o.textContent = label;
  return o;
}
function refreshBuckets() {
  const categories = allCategories();
  const filter = $('#bucket-filter');
  $('.bucket-filter').hidden = !categories.length;
  filter.replaceChildren(
    option('all', 'All'),
    option('none', 'Uncategorized'),
    ...categories.map((c) => option(c, c)),
    option('__new__', '＋ New category…'),
    option('__edit__', 'Edit categories…'),
  );
  if (bucket !== 'all' && bucket !== 'none' && !categories.includes(bucket)) bucket = 'all';
  filter.value = bucket;
  const captureCategory = $('#capture-category');
  captureCategory.replaceChildren(option('', 'No category'), ...categories.map((c) => option(c, c)));
  captureCategory.value = $('#new-bucket').value;
  renderCategoryMenu(categories);
}
const finishingSince = new Map();
/** The task that takes this one's place when it leaves: the next row, or the one above. */
function neighbourId(id) {
  const rows = [
    ...document.querySelectorAll('.tasks .task:not(.finishing), .tasks .task[data-id="' + id + '"]'),
  ];
  const index = rows.findIndex((row) => row.dataset.id === id);
  return (rows[index + 1] || rows[index - 1])?.dataset.id;
}
function focusTask(id) {
  const check = id && document.querySelector(`.tasks [data-id="${id}"] .check`);
  if (check) check.focus();
  else focusCapture();
}
function complete(task) {
  if (pending.has(task.id)) return;
  if (task.completed) {
    Object.assign(task, toggleTask(task));
    save();
    render();
    announce('Task reopened.');
    return;
  }
  const finish = () => {
    pending.delete(task.id);
    finishingSince.delete(task.id);
    task = tasks.find((t) => t.id === task.id);
    if (!task) return;
    // Only take focus back to the list if the person has not moved on to something else.
    const active = document.activeElement;
    const own = document.querySelector(`.tasks [data-id="${task.id}"]`);
    const idle = !active || active === document.body || !!own?.contains(active);
    const next = neighbourId(task.id);
    const before = captureDragLayout();
    task.completed = true;
    task.completedAt = new Date().toISOString();
    save();
    setUndo({ kind: 'complete', id: task.id });
    render();
    animateDragLayout(before);
    announce('A little lighter. Task completed.');
    if (view === 'Today' && !activeTasks(tasks, 'Today', null, 'all').length) gatherBrain();
    if (idle) focusTask(next);
  };
  if (reduce()) {
    finish();
    return;
  }
  const row = document.querySelector(`[data-id="${task.id}"]`);
  row?.classList.add('finishing');
  row?.querySelector('.check')?.setAttribute('disabled', '');
  pending.set(task.id, setTimeout(finish, 480));
  finishingSince.set(task.id, performance.now());
}
function row(task, history = false) {
  const item = document.createElement('article');
  item.className = 'task' + (history ? ' completed' : '') + (pending.has(task.id) ? ' finishing' : '');
  item.dataset.id = task.id;
  // A redraw partway through picks the animation up where it was.
  if (finishingSince.has(task.id))
    item.style.setProperty('--elapsed', `${finishingSince.get(task.id) - performance.now()}ms`);
  const check = document.createElement('button');
  check.className = 'check';
  check.disabled = pending.has(task.id);
  check.append(svg('check'));
  check.setAttribute('aria-label', (history ? 'Reopen ' : 'Complete ') + task.title);
  check.onclick = () => complete(task);
  const body = document.createElement('div');
  body.className = 'taskbody';
  const wrap = document.createElement('span');
  wrap.className = 'title-wrap';
  const title = document.createElement('textarea');
  title.className = 'title inline-title';
  title.value = task.title;
  title.rows = 1;
  title.setAttribute('aria-label', 'Task title for ' + task.title);
  let originalTitle = task.title;
  const sizeTitle = () => {
    title.style.height = 'auto';
    title.style.height = Math.max(20, title.scrollHeight) + 'px';
  };
  title.onfocus = () => (originalTitle = task.title);
  title.oninput = () => {
    task.title = title.value;
    save();
    sizeTitle();
  };
  title.onblur = () => {
    task.title = title.value.trim() || originalTitle;
    title.value = task.title;
    save();
    sizeTitle();
  };
  title.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      title.blur();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      title.value = originalTitle;
      task.title = originalTitle;
      save();
      title.blur();
    }
  };
  requestAnimationFrame(sizeTitle);
  const scratch = document.createElement('span');
  scratch.className = 'scratch';
  scratch.setAttribute('aria-hidden', 'true');
  // Repeats the title invisibly, so the line follows the words across every wrapped line.
  const words = document.createElement('span');
  words.textContent = task.title;
  scratch.append(words);
  wrap.append(title, scratch);
  body.append(wrap);
  let noteDisclosure = null;
  if (task.notes && !expanded.has(task.id)) {
    const panel = document.createElement('div');
    panel.className = 'notes-panel' + (notesOpen.has(task.id) ? ' open' : '');
    panel.setAttribute('aria-hidden', !notesOpen.has(task.id));
    const inner = document.createElement('div');
    inner.className = 'notes-inner';
    inner.inert = !notesOpen.has(task.id);
    const note = document.createElement('textarea');
    note.className = 'inline-note';
    note.value = task.notes;
    note.rows = 1;
    note.placeholder = 'Add a note…';
    note.setAttribute('aria-label', 'Note for ' + task.title);
    let original = task.notes;
    const sizeNote = () => {
      note.style.height = 'auto';
      note.style.height = Math.max(19, note.scrollHeight) + 'px';
    };
    note.onfocus = () => {
      original = task.notes;
      sizeNote();
    };
    note.oninput = () => {
      task.notes = note.value;
      save();
      sizeNote();
    };
    note.onblur = () => {
      if (task.notes !== original) announce('Note saved.');
    };
    note.onkeydown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        note.blur();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        task.notes = original;
        note.value = original;
        save();
        sizeNote();
        note.blur();
      }
    };
    inner.append(note);
    requestAnimationFrame(sizeNote);
    panel.append(inner);
    body.append(panel);
    noteDisclosure = document.createElement('button');
    noteDisclosure.className = 'note-toggle';
    noteDisclosure.title = notesOpen.has(task.id) ? 'Hide notes' : 'Show notes';
    noteDisclosure.setAttribute('aria-expanded', notesOpen.has(task.id));
    noteDisclosure.setAttribute('aria-label', 'Notes for ' + task.title);
    noteDisclosure.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>';
    noteDisclosure.onclick = () => {
      const open = !notesOpen.has(task.id);
      open ? notesOpen.add(task.id) : notesOpen.delete(task.id);
      noteDisclosure.setAttribute('aria-expanded', open);
      noteDisclosure.title = open ? 'Hide notes' : 'Show notes';
      panel.classList.toggle('open', open);
      panel.setAttribute('aria-hidden', !open);
      inner.inert = !open;
    };
  }
  const meta = metaLine(task, history);
  body.append(meta);
  if (expanded.has(task.id)) body.append(editPanel(task, history, meta));
  const more = document.createElement('button');
  more.className = 'more';
  more.append(svg('more'));
  more.setAttribute('aria-label', 'Edit ' + task.title);
  more.setAttribute('aria-expanded', expanded.has(task.id));
  more.onclick = (e) => {
    const opening = !expanded.has(task.id);
    expanded.clear();
    openField.clear();
    if (opening) expanded.add(task.id);
    const before = !opening && byPointer(e) ? captureDragLayout() : null;
    render();
    if (before) animateDragLayout(before);
    if (opening && byPointer(e)) unfold(document.querySelector(`[data-id="${task.id}"] .task-details`));
    document.querySelector(`[data-id="${task.id}"] .more`)?.focus({ preventScroll: true });
  };
  const controls = document.createElement('div');
  controls.className = 'task-actions';
  const remove = document.createElement('button');
  remove.className = 'delete-task';
  remove.type = 'button';
  remove.title = 'Delete task';
  remove.setAttribute('aria-label', 'Delete ' + task.title);
  remove.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/></svg>';
  remove.onclick = (e) => deleteTask(task, byPointer(e));
  controls.append(remove);
  if (noteDisclosure) controls.append(noteDisclosure);
  controls.append(more);
  if (!history) {
    item.append(dragHandle(task, item));
  }
  item.append(check, body, controls);
  return item;
}
function metaLine(task, history) {
  const meta = [];
  const shortDate = { month: 'short', day: 'numeric' };
  const due = history ? null : dueLabel(task.dueDate);
  if (task.dueDate) meta.push(due === 'today' ? 'Due today' : 'Due ' + formatDate(task.dueDate, shortDate));
  if (!history && view === 'This week' && task.date > weekDays()[6])
    meta.unshift(formatDate(task.date, { weekday: 'short', ...shortDate }));
  if (task.bucket) meta.push(task.bucket);
  if (history)
    meta.push(
      task.completedAt
        ? formatDate(dayKey(task.completedAt), { month: 'short', day: 'numeric' })
        : 'Completion date unavailable',
    );
  const m = document.createElement('div');
  m.className = 'meta';
  m.hidden = !meta.length;
  if (meta.length) {
    m.textContent = meta.join(' · ');
    if (due === 'overdue') {
      const flag = document.createElement('span');
      flag.className = 'overdue';
      flag.textContent = 'Overdue';
      m.prepend(flag);
    }
  }
  return m;
}
function textButton(label, className, onclick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.onclick = onclick;
  return button;
}
function closePanel(task) {
  expanded.delete(task.id);
  openField.delete(task.id);
  render();
  document.querySelector(`[data-id="${task.id}"] .more`)?.focus({ preventScroll: true });
}
/**
 * The three-dot panel. Moving is one tap; every other detail stays folded until chosen,
 * one at a time, and saves as it changes.
 */
function editPanel(task, history, meta) {
  const panel = document.createElement('div');
  panel.className = 'task-details';
  const refresh = () => {
    const next = metaLine(task, history);
    meta.replaceWith(next);
    meta = next;
  };
  const move = (date, name, event) => {
    const ghost = byPointer(event) ? ghostRow(task.id) : null;
    expanded.delete(task.id);
    openField.delete(task.id);
    if (date) collapsedDays.delete(date);
    finishMove(task.id, { date }, { message: 'Moved to ' + name + '.', still: !ghost });
    // Fly only when the task has actually left this view.
    if (ghost && !document.querySelector(`.tasks [data-id="${task.id}"]`)) flyToTab(ghost, date);
    focusCapture();
  };
  if (!history) {
    const chips = document.createElement('div');
    chips.className = 'move-chips';
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Move ' + task.title + ' to');
    for (const { label, date } of planningChoices()) {
      const chip = textButton(label, '', (e) => move(date, label, e));
      chip.disabled = (task.date || null) === date;
      chip.setAttribute('aria-pressed', chip.disabled);
      if (date) chip.title = formatDate(date);
      chips.append(chip);
    }
    panel.append(chips);
  }
  const fields = {
    day: ['Pick a day', () => dayField(task, move)],
    note: ['Note', () => noteField(task)],
    due: ['Due date', () => dueField(task, refresh)],
    category: ['Category', () => categoryField(task)],
  };
  const links = document.createElement('div');
  links.className = 'detail-links';
  const slot = document.createElement('div');
  slot.className = 'detail-slot';
  const show = (name, focus) => {
    name ? openField.set(task.id, name) : openField.delete(task.id);
    slot.hidden = !name;
    slot.replaceChildren(...(name ? [fields[name][1]()] : []));
    for (const link of links.children) link.setAttribute('aria-expanded', link.dataset.field === name);
    if (focus) slot.querySelector('textarea, input, button')?.focus({ preventScroll: true });
  };
  for (const [name, [label]] of Object.entries(fields)) {
    if (history && name === 'day') continue;
    const link = textButton(label, '', (e) => {
      const opening = openField.get(task.id) !== name;
      show(opening ? name : null, true);
      if (opening && byPointer(e)) unfold(slot);
    });
    link.dataset.field = name;
    links.append(link);
  }
  panel.append(links, slot);
  show(openField.get(task.id));
  panel.onkeydown = (e) => {
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
      e.preventDefault();
      closePanel(task);
    }
  };
  return panel;
}
function fieldRow(...controls) {
  const row = document.createElement('div');
  row.className = 'field-row';
  row.append(...controls);
  return row;
}
function dateInput(value, label) {
  const input = document.createElement('input');
  input.type = 'date';
  input.min = '2000-01-01';
  input.value = value || '';
  input.setAttribute('aria-label', label);
  return input;
}
function dayField(task, move) {
  const input = dateInput(task.date, 'Move to another day');
  // Typing a date reports each segment, so moving waits for the button or Return.
  const go = textButton('Move', 'field-action', (e) => move(input.value, formatDate(input.value), e));
  const update = () => (go.disabled = !input.value || !input.validity.valid || input.value === task.date);
  input.oninput = update;
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !go.disabled) {
      e.preventDefault();
      go.click();
    }
  };
  update();
  return fieldRow(input, go);
}
function noteField(task) {
  const note = document.createElement('textarea');
  note.value = task.notes;
  note.rows = 2;
  note.placeholder = 'Add a little context…';
  note.setAttribute('aria-label', 'Note for ' + task.title);
  note.oninput = () => {
    task.notes = note.value;
    save();
  };
  return note;
}
function dueField(task, refresh) {
  const input = dateInput(task.dueDate, 'Due date');
  const clear = textButton('Clear', 'field-action', () => {
    input.value = '';
    apply(null);
    input.focus();
  });
  const apply = (value) => {
    task.dueDate = value;
    clear.disabled = !value;
    save();
    refresh();
  };
  clear.disabled = !task.dueDate;
  input.oninput = () => input.value && input.validity.valid && apply(input.value);
  return fieldRow(input, clear);
}
function categoryField(task) {
  const choose = (name) => {
    task.bucket = name;
    save();
    render();
    document.querySelector(`[data-id="${task.id}"] .category-choices button`)?.focus({ preventScroll: true });
  };
  const wrap = document.createElement('div');
  wrap.className = 'category-choices';
  for (const name of allCategories()) {
    const chip = textButton(name, '', () => choose(task.bucket === name ? '' : name));
    chip.setAttribute('aria-pressed', task.bucket === name);
    wrap.append(chip);
  }
  const form = document.createElement('form');
  const input = document.createElement('input');
  input.placeholder = 'New category';
  input.maxLength = 40;
  input.setAttribute('aria-label', 'New category');
  form.append(input);
  form.onsubmit = (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (name) choose(addCategory(name));
  };
  wrap.append(form);
  return wrap;
}
function groupLabel(text, secondary) {
  const el = document.createElement('div');
  el.className = 'group-label';
  el.textContent = text;
  if (secondary) {
    const span = document.createElement('span');
    span.textContent = secondary;
    el.append(span);
  }
  return el;
}
function updatePill() {
  const nav = $('nav'),
    active = nav.querySelector('.active'),
    highlight = nav.querySelector('.pill-highlight');
  if (!active || !highlight) return;
  highlight.style.width = active.offsetWidth + 'px';
  highlight.style.height = active.offsetHeight + 'px';
  highlight.style.transform = `translate3d(${active.offsetLeft}px,${active.offsetTop}px,0)`;
}
function renderTabs() {
  const nav = $('nav');
  if (!nav.children.length) {
    const highlight = document.createElement('span');
    highlight.className = 'pill-highlight';
    highlight.setAttribute('aria-hidden', 'true');
    nav.append(highlight);
    for (const [name, icon] of [
      ['Today', 'sun'],
      ['This week', 'week'],
      ['Someday', 'someday'],
    ]) {
      const b = document.createElement('button');
      b.dataset.view = name;
      b.append(svg(icon), document.createTextNode(name));
      b.onclick = (e) => {
        if (view === name) return;
        const order = [...nav.querySelectorAll('button')].map((tab) => tab.dataset.view);
        const direction = Math.sign(order.indexOf(name) - order.indexOf(view));
        view = name;
        day = null;
        resetCaptureOptions();
        $('.tasks').scrollTop = 0;
        render();
        if (view === 'This week') requestAnimationFrame(() => anchorToday());
        const area = $('.view-content');
        for (const animation of area.getAnimations()) animation.cancel();
        // The view arrives from the side of its tab; the window handles the height.
        if (byPointer(e))
          area.animate(
            [
              { opacity: 0, transform: `translateX(${direction * 14}px)` },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' },
          );
      };
      nav.append(b);
    }
    new ResizeObserver(updatePill).observe(nav);
  }
  for (const b of nav.querySelectorAll('button')) {
    b.classList.toggle('active', b.dataset.view === view);
    b.setAttribute('aria-pressed', b.dataset.view === view);
  }
  updatePill();
  requestAnimationFrame(() => nav.classList.add('ready'));
}
function weeklyDay(date, entries) {
  const section = document.createElement('section');
  section.className = 'week-day' + (date === dayKey() ? ' is-today' : '');
  section.setAttribute('aria-label', formatDate(date));
  const header = document.createElement('button');
  header.type = 'button';
  header.className = 'week-heading day-heading';
  header.dataset.day = date;
  header.setAttribute('aria-label', formatDate(date));
  header.setAttribute('aria-expanded', !collapsedDays.has(date));
  const name = document.createElement('strong');
  name.textContent = date === dayKey() ? 'Today' : formatDate(date, { weekday: 'long' });
  const number = document.createElement('span');
  number.textContent = formatDate(date, { month: 'short', day: 'numeric' });
  const count = document.createElement('span');
  count.className = 'day-count';
  count.textContent = entries.length;
  const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  arrow.setAttribute('viewBox', '0 0 16 16');
  arrow.setAttribute('aria-hidden', 'true');
  arrow.innerHTML = '<path d="m4 6 4 4 4-4"/>';
  header.append(name, number, count, arrow);
  section.append(header);
  const panel = document.createElement('div');
  panel.className = 'day-panel' + (collapsedDays.has(date) ? '' : ' open');
  panel.setAttribute('aria-hidden', collapsedDays.has(date));
  const inner = document.createElement('div');
  inner.className = 'day-inner';
  inner.inert = collapsedDays.has(date);
  panel.append(inner);
  section.append(panel);
  header.onclick = () => {
    const open = collapsedDays.has(date);
    open ? collapsedDays.delete(date) : collapsedDays.add(date);
    header.setAttribute('aria-expanded', open);
    panel.classList.toggle('open', open);
    panel.setAttribute('aria-hidden', !open);
    inner.inert = !open;
  };
  for (const task of entries) inner.append(row(task));
  const form = document.createElement('form');
  form.className = 'inline-add';
  const plus = document.createElement('span');
  plus.textContent = '+';
  plus.setAttribute('aria-hidden', 'true');
  const input = document.createElement('input');
  input.placeholder = 'add something';
  input.setAttribute('aria-label', 'Add task for ' + formatDate(date));
  input.dataset.day = date;
  input.value = inlineDrafts.get(date) || '';
  input.maxLength = 500;
  input.oninput = () => inlineDrafts.set(date, input.value);
  const button = document.createElement('button');
  button.type = 'submit';
  button.textContent = '↵';
  button.setAttribute('aria-label', 'Save task for ' + formatDate(date));
  form.append(plus, input, button);
  form.onsubmit = (e) => {
    e.preventDefault();
    const title = input.value.trim();
    if (!title) return;
    tasks.push(
      captureTask(title, 'This week', {
        day: date,
        bucket: bucket === 'all' || bucket === 'none' ? '' : bucket,
      }),
    );
    inlineDrafts.delete(date);
    save();
    render();
    document.querySelector(`.inline-add input[data-day="${date}"]`)?.focus();
    announce('Added to ' + formatDate(date, { weekday: 'long' }) + '.');
  };
  inner.append(form);
  return section;
}
/** Tasks planned beyond Sunday, so nothing moved to next week goes missing. */
function laterCard(entries) {
  const section = document.createElement('section');
  section.className = 'week-day is-later';
  section.setAttribute('aria-label', 'Later');
  const header = document.createElement('div');
  header.className = 'week-heading day-heading';
  header.dataset.day = 'later';
  const name = document.createElement('strong');
  name.textContent = 'Later';
  const hint = document.createElement('span');
  hint.textContent = 'After Sunday';
  const count = document.createElement('span');
  count.className = 'day-count';
  count.textContent = entries.length;
  header.append(name, hint, count);
  const panel = document.createElement('div');
  panel.className = 'day-panel open';
  const inner = document.createElement('div');
  inner.className = 'day-inner';
  for (const task of entries) inner.append(row(task));
  panel.append(inner);
  section.append(header, panel);
  return section;
}
// First launch: capture something real, learn the shortcut, choose whether to open at login.
// Each step is stored, so quitting halfway picks up in the same place.
let welcomeStep = nativeData?.welcome || 'done';
function setWelcomeStep(step) {
  welcomeStep = step;
  if (nativeData) postNative({ type: 'welcome', step });
  renderWelcome();
}
function finishWelcome(message = 'You’re all set.') {
  setWelcomeStep('done');
  render();
  focusCapture();
  announce(message);
}
function renderWelcome() {
  const card = $('.welcome');
  card.hidden = !['shortcut', 'login'].includes(welcomeStep);
  if (card.hidden) return;
  const text = document.createElement('p');
  const actions = document.createElement('div');
  actions.className = 'welcome-actions';
  if (welcomeStep === 'shortcut') {
    const keys = document.createElement('kbd');
    keys.textContent = $('.shortcut kbd').textContent;
    text.append('Saved. Now press ', keys, ' to tuck Braino away, and again to bring it back.');
    actions.append(
      textButton('Use another shortcut', '', () => postNative({ type: 'settings' })),
      textButton('Skip', '', () => setWelcomeStep('login')),
    );
  } else {
    text.textContent = 'Open Braino when your Mac starts, so it’s always one shortcut away?';
    actions.append(
      textButton('Open at login', 'primary', () => {
        finishWelcome('');
        postNative({ type: 'login' });
      }),
      textButton('Not now', '', () => finishWelcome()),
    );
  }
  card.replaceChildren(text, actions);
}
// The Mac app calls this when the shortcut brings Braino back.
window.brainoSummoned = () => {
  if (welcomeStep === 'shortcut') setWelcomeStep('login');
};

/** Clicks animate; the same button pressed from the keyboard does not. */
const byPointer = (event) => event?.detail > 0 && !reduce();
function unfold(node) {
  if (!node) return;
  const height = node.getBoundingClientRect().height;
  node.animate(
    [
      { height: '0px', opacity: 0, overflow: 'hidden' },
      { height: height + 'px', opacity: 1, overflow: 'hidden' },
    ],
    { duration: 180, easing: 'cubic-bezier(.22,1,.36,1)' },
  );
}
/** Leave a copy of a row behind while the real list updates underneath it. */
function ghostRow(id) {
  const source = document.querySelector(`.tasks [data-id="${id}"]`);
  if (!source) return null;
  const rect = source.getBoundingClientRect();
  const ghost = source.cloneNode(true);
  ghost.querySelector('.task-details')?.remove();
  ghost.classList.add('row-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.removeAttribute('data-id');
  ghost.inert = true;
  Object.assign(ghost.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px' });
  return ghost;
}
function playGhost(ghost, frames, options) {
  document.body.append(ghost);
  const animation = ghost.animate(frames, { fill: 'forwards', ...options });
  animation.onfinish = animation.oncancel = () => ghost.remove();
}
function flyToTab(ghost, date) {
  const name = date === null ? 'Someday' : date === dayKey() ? 'Today' : 'This week';
  const tab = document.querySelector(`nav button[data-view="${name}"]`);
  document.body.append(ghost);
  const from = ghost.getBoundingClientRect(),
    to = tab.getBoundingClientRect();
  const x = to.left + to.width / 2 - (from.left + from.width / 2),
    y = to.top + to.height / 2 - (from.top + from.height / 2);
  playGhost(
    ghost,
    [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${x}px,${y}px) scale(.2)`, opacity: 0 },
    ],
    { duration: 280, easing: 'cubic-bezier(.4,0,.2,1)' },
  );
  tab.animate([{ scale: 1 }, { scale: 1.08 }, { scale: 1 }], { delay: 200, duration: 220 });
}
/** Clearing Today gathers the brain from its pixels. */
function gatherBrain() {
  const img = $('.tasks .empty img');
  if (!img || reduce()) return;
  const { width, height } = img.getBoundingClientRect();
  const cells = 8;
  const stage = document.createElement('div');
  stage.className = 'gather';
  stage.setAttribute('aria-hidden', 'true');
  Object.assign(stage.style, {
    width: width + 'px',
    height: height + 'px',
    opacity: getComputedStyle(img).opacity,
  });
  for (let index = 0; index < cells * cells; index++) {
    const x = ((index % cells) * width) / cells,
      y = (Math.floor(index / cells) * height) / cells;
    const piece = document.createElement('i');
    Object.assign(piece.style, {
      left: x + 'px',
      top: y + 'px',
      width: width / cells + 'px',
      height: height / cells + 'px',
      backgroundSize: `${width}px ${height}px`,
      backgroundPosition: `${-x}px ${-y}px`,
    });
    const angle = Math.random() * Math.PI * 2,
      distance = 30 + Math.random() * 50;
    piece.animate(
      [
        {
          transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance}px)`,
          opacity: 0,
        },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 480, delay: Math.random() * 120, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
    );
    stage.append(piece);
  }
  img.replaceWith(stage);
  setTimeout(() => stage.replaceWith(img), 640);
}
// The list asks the window for the height it wants, then fits whatever height it gets.
let layoutQueued = false,
  reportedHeight = 0;
let glide = 0,
  lastPointer = -Infinity;
addEventListener('pointerdown', () => (lastPointer = performance.now()), { capture: true, passive: true });
/** After a click the window glides to its new height; from the keyboard it is simply there. */
function glideTo(height) {
  cancelAnimationFrame(glide);
  const from = innerHeight,
    start = performance.now();
  // Small steps are already part of an unfolding panel.
  if (reduce() || start - lastPointer > 900 || Math.abs(height - from) < 24) {
    postNative({ type: 'layout', height });
    return;
  }
  const step = (now) => {
    const progress = Math.min(1, Math.max(0, now - start) / 200);
    postNative({ type: 'layout', height: from + (height - from) * (1 - (1 - progress) ** 4) });
    if (progress < 1) glide = requestAnimationFrame(step);
  };
  glide = requestAnimationFrame(step);
}
function reportLayout() {
  if (!nativeData || layoutQueued) return;
  layoutQueued = true;
  requestAnimationFrame(() => {
    layoutQueued = false;
    const list = $('.tasks');
    const listHeight = list.offsetHeight;
    // Layout sizes, not drawn positions: views animate while this runs. The footer is added
    // separately because it moves down with a taller window.
    const area = $('.view-content');
    let content = area.offsetHeight;
    for (let node = area; node; node = node.offsetParent) content += node.offsetTop;
    const rest = content + $('footer').offsetHeight - listHeight;
    document.documentElement.style.setProperty('--list-room', Math.max(60, innerHeight - rest) + 'px');
    updateFade();
    const capped = getComputedStyle(list).maxHeight !== 'none';
    const most = expanded.size ? 440 : 360;
    const wanted = !capped ? listHeight : view === 'This week' ? 320 : Math.min(most, list.scrollHeight);
    const height = Math.ceil(rest + wanted);
    // Unchanged content never overrides a height the person dragged the window to.
    if (height === reportedHeight) return;
    reportedHeight = height;
    glideTo(height);
  });
}
function render() {
  renderedDay = dayKey();
  if (pointerReorder) endPointerReorder(false);
  refreshBuckets();
  renderTabs();
  $('h1').textContent = view;
  $('.days').hidden = true;
  const shown = activeTasks(tasks, view, null, bucket);
  $('.count').textContent = shown.length;
  $('.count').hidden = !shown.length;
  if (welcomeStep === 'capture' && tasks.length) setWelcomeStep('shortcut');
  const list = $('.tasks');
  const typing = document.activeElement?.matches('.tasks textarea') ? document.activeElement : null;
  const typingIn = typing && {
    selector: `[data-id="${typing.closest('.task').dataset.id}"] textarea.${typing.classList[typing.classList.length - 1]}`,
    range: [typing.selectionStart, typing.selectionEnd],
  };
  const scrolled = list.scrollTop;
  list.replaceChildren();
  list.classList.toggle('weekly', view === 'This week');
  $('.capture-wrap').hidden = view === 'This week';
  if (view === 'This week') {
    for (const date of weekDays())
      list.append(
        weeklyDay(
          date,
          shown.filter((t) => t.date === date),
        ),
      );
    const later = laterTasks(tasks, bucket);
    if (later.length) list.append(laterCard(later));
  } else for (const t of shown) list.append(row(t));
  if (!shown.length && view !== 'This week') {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const img = document.createElement('img');
    img.src = './icon.png';
    img.alt = '';
    const h = document.createElement('h2');
    h.textContent = view === 'Today' ? 'A little breathing room.' : 'Let an idea land here.';
    const p = document.createElement('p');
    p.textContent = 'Add one thing below. Take it at your pace.';
    empty.append(img, h, p);
    if (welcomeStep === 'capture') {
      h.textContent = 'What’s on your mind?';
      p.textContent = 'Type one small thing below, then press Return.';
      empty.append(textButton('Skip intro', 'skip-welcome', () => finishWelcome()));
    }
    list.append(empty);
  }
  renderHistory();
  if (view === 'This week') requestAnimationFrame(layoutWeekTail);
  list.scrollTop = scrolled;
  const resumed = typingIn && list.querySelector(typingIn.selector);
  if (resumed) {
    resumed.focus({ preventScroll: true });
    resumed.setSelectionRange(...typingIn.range);
  }
  updateFade();
  rowSizes.disconnect();
  for (const row of list.children) rowSizes.observe(row);
  reportLayout();
  requestAnimationFrame(() => {
    if (expanded.size) showOpenPanel();
    updateFade();
  });
}
/** An open panel is never left half hidden in a short list. */
function showOpenPanel() {
  $('.tasks .task-details')?.closest('.task').scrollIntoView({ block: 'nearest' });
}
// Rows grow without a redraw when a detail opens or a title wraps.
const rowSizes = new ResizeObserver(() => {
  reportLayout();
  updateFade();
});
/** A soft edge shows there is more list below. */
function updateFade() {
  const list = $('.tasks');
  // Whatever width macOS gives the scrollbar, cards keep the same right edge.
  list.style.setProperty('--bar', list.offsetWidth - list.clientWidth + 'px');
  list.classList.toggle('fades', list.scrollHeight - list.scrollTop - list.clientHeight > 4);
}
$('.tasks').addEventListener('scroll', updateFade, { passive: true });
function renderHistory() {
  $('.completed-section').hidden = !tasks.some((t) => t.completed);
  const history = completedTasks(tasks, $('#history-range').value, $('#from').value, $('#to').value, bucket);
  $('.completed-count').textContent = tasks.filter(
    (t) => t.completed && (bucket === 'all' || (bucket === 'none' ? !t.bucket : t.bucket === bucket)),
  ).length;
  const target = $('.history');
  target.replaceChildren();
  let lastDay;
  for (const task of history) {
    const key = task.completedAt ? dayKey(task.completedAt) : 'unknown';
    if (key !== lastDay) {
      target.append(
        groupLabel(
          key === 'unknown' ? 'Earlier · date unavailable' : key === dayKey() ? 'Today' : formatDate(key),
        ),
      );
      lastDay = key;
    }
    target.append(row(task, true));
  }
  if (!history.length) {
    const msg = document.createElement('p');
    msg.className = 'history-empty';
    msg.textContent =
      $('#history-range').value === 'custom' && $('#from').value > $('#to').value
        ? 'Choose an end date on or after the start date.'
        : 'No completed tasks in this range. They’ll be here when you need them.';
    target.append(msg);
  }
}
let readLiterally = false;
/** What the capture field will save, combining typed shortcuts with the options below it. */
function readCapture() {
  const text = $('#new-task').value;
  return readLiterally ? { title: text.trim() } : parseCapture(text, allCategories());
}
const relativeDay = (date) => {
  if (date === null) return 'Someday';
  if (date === dayKey()) return 'Today';
  if (date === addDays(dayKey(), 1)) return 'Tomorrow';
  return formatDate(date, { weekday: 'short', month: 'short', day: 'numeric' });
};
function previewCapture() {
  const { date, dueDate, bucket: category } = readCapture();
  const parts = [];
  if (date !== undefined) parts.push(relativeDay(date));
  if (dueDate) parts.push('Due ' + relativeDay(dueDate));
  if (category) parts.push(category);
  const preview = $('.capture-preview');
  preview.hidden = !parts.length;
  preview.querySelector('span').textContent = parts.join(' · ');
}
$('#new-task').oninput = () => {
  if (!$('#new-task').value) readLiterally = false;
  previewCapture();
};
$('.capture-preview button').onclick = () => {
  readLiterally = true;
  previewCapture();
  $('#new-task').focus();
};
$('.capture').onsubmit = (e) => {
  e.preventDefault();
  const typed = readCapture();
  if (!typed.title) return;
  const task = captureTask(typed.title, view, {
    dueDate: typed.dueDate || $('#new-date').value || null,
    bucket: typed.bucket ? addCategory(typed.bucket) : $('#new-bucket').value.trim(),
  });
  if (typed.date !== undefined) task.date = typed.date;
  tasks.unshift(task);
  $('#new-task').value = '';
  readLiterally = false;
  previewCapture();
  resetCaptureOptions();
  save();
  render();
  $('.tasks').scrollTop = 0;
  $('#new-task').focus();
  announce(typed.date === undefined ? 'Added. One thing at a time.' : `Added to ${relativeDay(typed.date)}.`);
};
$('.capture-options').onclick = (e) => {
  const el = $('.capture-details');
  el.hidden = !el.hidden;
  $('.capture-options').setAttribute('aria-expanded', !el.hidden);
  if (!el.hidden && byPointer(e)) unfold(el);
};
$('#bucket-filter').onchange = (e) => {
  if (e.target.value === '__new__') {
    $('#bucket-filter').value = bucket;
    $('.new-category').hidden = false;
    $('.new-category input').focus();
    return;
  }
  if (e.target.value === '__edit__') {
    $('#bucket-filter').value = bucket;
    openCategoryManager();
    return;
  }
  bucket = e.target.value;
  resetCaptureOptions();
  render();
};
$('.disclosure').onclick = (e) => {
  const el = $('.completed-panel');
  el.hidden = !el.hidden;
  $('.disclosure').setAttribute('aria-expanded', !el.hidden);
  if (el.hidden) return;
  if (byPointer(e)) unfold(el);
  setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: reduce() ? 'auto' : 'smooth' }), 260);
};
$('#history-range').onchange = () => {
  $('.custom-dates').hidden = $('#history-range').value !== 'custom';
  renderHistory();
};
for (const el of [$('#from'), $('#to')]) el.onchange = renderHistory;
$('#from').value = addDays(dayKey(), -6);
$('#to').value = dayKey();
$('.pin').onclick = () => {
  const on = $('.pin').classList.toggle('active');
  $('.pin').setAttribute('aria-pressed', on);
  if (nativeData) {
    postNative({ type: 'pin', enabled: on });
    return;
  }
  announce('Keep on top pins Braino above other windows in the Mac app. This is a browser preview.');
};
$('.status button').onclick = (e) => {
  const before = byPointer(e) ? captureDragLayout() : null;
  undoLast();
  if (!before) return;
  animateDragLayout(before);
  // What comes back fades into the space its neighbours make.
  for (const node of document.querySelectorAll('.tasks .task'))
    if (!before.has(dragLayoutKey(node)))
      node.animate(
        [
          { opacity: 0, transform: 'scale(.98)' },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: 180,
          easing: 'cubic-bezier(.22,1,.36,1)',
        },
      );
};
function undoLast() {
  if (!lastUndo) return;
  const undone = lastUndo.kind;
  if (lastUndo.kind === 'delete') {
    if (!tasks.some((t) => t.id === lastUndo.task.id))
      tasks.splice(Math.min(lastUndo.index, tasks.length), 0, lastUndo.task);
  } else if (lastUndo.kind === 'move') {
    tasks = restoreTaskOrder(tasks, lastUndo.order, lastUndo.id, lastUndo.date);
  } else if (undone === 'category') {
    const { ids, from, to, categories } = lastUndo;
    for (const t of tasks) if (ids.has(t.id) && t.bucket === to) t.bucket = from;
    customCategories = categories;
    saveCategories();
  } else {
    const task = tasks.find((t) => t.id === lastUndo.id);
    if (task) {
      task.completed = false;
      task.completedAt = null;
    }
  }
  save();
  render();
  setUndo(null);
  announce(undone === 'category' ? 'Category restored.' : 'Task restored.');
  $('.category-manager').hidden = true;
}
$('#reset').onclick = () => {
  for (const id of pending.values()) clearTimeout(id);
  pending.clear();
  tasks = demo();
  setUndo(null);
  expanded.clear();
  bucket = 'all';
  save();
  render();
  announce('Demo reset.');
};
$('#motion').onclick = () => {
  const on = document.body.classList.toggle('reduce-motion');
  $('#motion').setAttribute('aria-pressed', on);
  $('#motion').textContent = on ? 'Motion reduced' : 'Reduce motion';
};
document.addEventListener('keydown', (e) => {
  if (!nativeData && e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && e.code === 'Space') {
    e.preventDefault();
    focusCapture();
  }
});
$('#history-range').value = 'week';
save();
render();

$('.new-category').onsubmit = (e) => {
  e.preventDefault();
  const input = $('.new-category input'),
    name = input.value.trim();
  if (!name) return;
  const existing = findCategory(allCategories(), name);
  addCategory(name);
  input.value = '';
  $('.new-category').hidden = true;
  render();
  announce(existing ? `“${existing}” already exists.` : `“${name}” is ready to use on any task.`);
  $('.category-trigger').focus();
};
$('.cancel-category').onclick = () => {
  $('.new-category').hidden = true;
  $('.new-category input').value = '';
  $('.category-trigger').focus();
};
$('.new-category input').onkeydown = (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    $('.cancel-category').click();
  }
};

$('#capture-category').onchange = (e) => {
  $('#new-bucket').value = e.target.value;
};

function resetCaptureOptions() {
  $('#new-date').value = '';
  $('#new-bucket').value = $('#capture-category').value = defaultBucket();
  $('.capture-details').hidden = true;
  $('.capture-options').setAttribute('aria-expanded', 'false');
}
function openCategoryManager() {
  const manager = $('.category-manager');
  manager.hidden = false;
  renderCategoryManager();
  manager.querySelector('input')?.focus();
}
function changeCategory(from, to) {
  const ids = new Set(tasks.filter((t) => t.bucket === from).map((t) => t.id));
  const previous = customCategories;
  const result = replaceCategory(tasks, allCategories(), from, to);
  tasks = result.tasks;
  customCategories = result.categories;
  if (bucket === from) bucket = result.name || 'all';
  if ($('#new-bucket').value === from) $('#new-bucket').value = result.name;
  setUndo({ kind: 'category', ids, from, to: result.name, categories: previous });
  saveCategories();
  save();
  render();
  renderCategoryManager();
  announce(result.name ? `Renamed to “${result.name}”.` : `“${from}” deleted. Its tasks are kept.`);
}
function renderCategoryManager() {
  const manager = $('.category-manager');
  const close = () => {
    manager.hidden = true;
    $('.category-trigger').focus();
  };
  const rows = allCategories().map((name) => {
    const form = document.createElement('form');
    const input = document.createElement('input');
    input.value = name;
    input.maxLength = 40;
    input.setAttribute('aria-label', 'Rename ' + name);
    const rename = document.createElement('button');
    rename.type = 'submit';
    rename.textContent = 'Rename';
    rename.disabled = true;
    input.oninput = () => (rename.disabled = !input.value.trim() || input.value.trim() === name);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!rename.disabled) changeCategory(name, input.value);
    };
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'delete-category';
    remove.textContent = 'Delete';
    remove.setAttribute('aria-label', 'Delete category ' + name);
    remove.onclick = () => changeCategory(name, '');
    form.append(input, rename, remove);
    return form;
  });
  const done = document.createElement('button');
  done.type = 'button';
  done.className = 'done-categories';
  done.textContent = 'Done';
  done.onclick = close;
  manager.replaceChildren(...rows, done);
  manager.onkeydown = (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    close();
  };
  if (!rows.length) manager.hidden = true;
}

function closeCategories() {
  const menu = $('.category-menu');
  menu.hidden = true;
  $('.category-trigger').setAttribute('aria-expanded', 'false');
}
function renderCategoryMenu(categories) {
  $('.category-trigger span').textContent =
    bucket === 'all' ? 'All' : bucket === 'none' ? 'Uncategorized' : bucket;
  const menu = $('.category-menu');
  menu.replaceChildren();
  for (const [value, label] of [
    ['all', 'All'],
    ['none', 'Uncategorized'],
    ...categories.map((c) => [c, c]),
    ['__new__', '＋ New category…'],
    ...(categories.length ? [['__edit__', 'Edit categories…']] : []),
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('role', value.startsWith('__') ? 'menuitem' : 'menuitemradio');
    if (!value.startsWith('__')) button.setAttribute('aria-checked', bucket === value);
    button.onclick = () => {
      closeCategories();
      $('#bucket-filter').value = value;
      $('#bucket-filter').dispatchEvent(new Event('change', { bubbles: true }));
    };
    menu.append(button);
  }
}
$('.category-trigger').onclick = (e) => {
  const open = $('.category-menu').hidden;
  $('.category-menu').hidden = !open;
  $('.category-trigger').setAttribute('aria-expanded', open);
  if (open && byPointer(e))
    $('.category-menu').animate(
      [
        { opacity: 0, transform: 'translateY(-4px) scale(.97)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 130, easing: 'cubic-bezier(.22,1,.36,1)' },
    );
  if (open) $('.category-menu button')?.focus();
};
$('.category-menu').onkeydown = (e) => {
  const items = [...$('.category-menu').querySelectorAll('button')];
  if (e.key === 'Escape') {
    e.preventDefault();
    closeCategories();
    $('.category-trigger').focus();
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const index = items.indexOf(document.activeElement);
    items[(index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  }
};
document.addEventListener('click', (e) => {
  if (!e.target.closest('.bucket-filter')) closeCategories();
});
// Braino can stay open for days, so catch up whenever the calendar date changes.
function refreshDay() {
  if (renderedDay === dayKey() || pointerReorder || pending.size) return;
  if ($('#to').value === renderedDay) $('#to').value = dayKey();
  render();
  if (view === 'This week') requestAnimationFrame(anchorToday);
}
const isEditing = () => {
  const active = document.activeElement;
  if (active === $('#new-task') || (active?.matches('.inline-add input') && !active.value)) return false;
  return !!active?.closest('input, textarea, select, form');
};
setInterval(() => {
  if (isEditing()) return;
  const typing = document.activeElement?.matches('.inline-add input');
  refreshDay();
  if (typing) focusCapture();
}, 30000);
function focusCapture() {
  refreshDay();
  // Keep details open when something has been chosen, so it is never applied unseen.
  if (!$('#new-date').value && $('#new-bucket').value === defaultBucket()) resetCaptureOptions();
  if (view === 'This week' && collapsedDays.has(dayKey()))
    document.querySelector(`.day-heading[data-day="${dayKey()}"]`)?.click();
  const input =
    view === 'This week'
      ? document.querySelector(`.inline-add input[data-day="${dayKey()}"]`)
      : $('#new-task');
  input?.focus({ preventScroll: view !== 'This week' });
}
// Returning to Braino keeps an edit in progress. The shortcut always goes to capture.
window.addEventListener('focus', () => {
  if (!isEditing()) focusCapture();
});
requestAnimationFrame(focusCapture);

function deleteTask(task, animate = false) {
  const index = tasks.findIndex((t) => t.id === task.id);
  if (index < 0) return;
  if (pending.has(task.id)) {
    clearTimeout(pending.get(task.id));
    pending.delete(task.id);
  }
  setUndo({ kind: 'delete', task: structuredClone(task), index });
  const ghost = animate ? ghostRow(task.id) : null,
    before = animate ? captureDragLayout() : null;
  tasks.splice(index, 1);
  save();
  render();
  if (before) animateDragLayout(before);
  if (ghost) playGhost(ghost, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], { duration: 150 });
  announce('Task deleted.');
}

function layoutWeekTail() {
  const list = $('.tasks.weekly'),
    today = list?.querySelector('.is-today');
  if (!list || !today) return;
  const previousScroll = list.scrollTop;
  list.style.setProperty('--week-tail', '0px');
  const offset = today.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
  const remainder = list.scrollHeight - offset;
  list.style.setProperty('--week-tail', Math.max(0, list.clientHeight - remainder) + 'px');
  list.scrollTop = previousScroll;
}
function anchorToday() {
  layoutWeekTail();
  const list = $('.tasks.weekly'),
    today = list?.querySelector('.is-today');
  if (list && today) list.scrollTop += today.getBoundingClientRect().top - list.getBoundingClientRect().top;
}

window.brainoFocusCapture = focusCapture;
window.brainoSaveFailed = (message) => announce(message, { sticky: true });
window.brainoSetShortcut = (label) => {
  $('.shortcut kbd').textContent = label;
  renderWelcome();
};
window.brainoSetShortcut(nativeData?.shortcut || '⌃ Space');
$('.shortcut').onclick = () => {
  if (nativeData) postNative({ type: 'settings' });
  else announce('In the Mac app, this opens settings for the shortcut and launch at login.');
};
if (nativeData) {
  $('.pin').classList.toggle('active', !!nativeData.floating);
  $('.pin').setAttribute('aria-pressed', !!nativeData.floating);
  postNative({ type: 'ready' });
  if (nativeData.error) announce(nativeData.error, { sticky: true });
}

if (nativeData) {
  new ResizeObserver(reportLayout).observe($('.view-content'));
  new ResizeObserver(reportLayout).observe($('footer'));
}
addEventListener('resize', () => {
  reportLayout();
  const list = $('.tasks.weekly');
  const today = list?.querySelector('.is-today');
  const gap = () => today.getBoundingClientRect().top - list.getBoundingClientRect().top;
  // Today stays at the top through a resize, unless the person has scrolled elsewhere.
  const pinned = today && Math.abs(gap()) < 80;
  requestAnimationFrame(() => {
    layoutWeekTail();
    if (pinned && today.isConnected) list.scrollTop += gap();
    showOpenPanel();
    updateFade();
  });
});

function clearDropMarks() {
  for (const el of document.querySelectorAll('.drop-before,.drop-after,.day-drop'))
    el.classList.remove('drop-before', 'drop-after', 'day-drop');
}
function finishMove(id, options, animation = {}) {
  const source = tasks.find((t) => t.id === id);
  if (!source) return;
  const previous = { kind: 'move', id, order: tasks.map((t) => t.id), date: source.date };
  const result = moveTask(tasks, id, options);
  if (result === tasks) return;
  const before = animation.before || captureDragLayout();
  tasks = result;
  setUndo(previous);
  save();
  render();
  if (!animation.still) animateDragLayout(before, animation.from ? id : null);
  settleDraggedTask(id, animation.from);
  announce(animation.message || 'Task moved.');
  clearDropMarks();
}
function autoScrollDrag(y) {
  const list = $('.tasks');
  const rect = list.getBoundingClientRect();
  if (y < rect.top + 30) list.scrollTop -= 12;
  else if (y > rect.bottom - 30) list.scrollTop += 12;
}
function dragHandle(task, item) {
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'drag-handle';
  handle.draggable = false;
  handle.onpointerdown = (e) => startPointerReorder(e, task, item, handle);
  handle.title = 'Drag to reorder · Option + ↑ / ↓';
  handle.setAttribute('aria-label', 'Move ' + task.title);
  handle.innerHTML =
    '<svg viewBox="0 0 12 20" aria-hidden="true"><path d="M4 5h.01M8 5h.01M4 10h.01M8 10h.01M4 15h.01M8 15h.01"/></svg>';
  handle.onkeydown = (e) => {
    if (!e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const peers = activeTasks(tasks, view, null, bucket).filter(
      (t) => view !== 'This week' || t.date === task.date,
    );
    const index = peers.findIndex((t) => t.id === task.id);
    const target = peers[index + (e.key === 'ArrowDown' ? 1 : -1)];
    if (target) {
      finishMove(task.id, { targetId: target.id, after: e.key === 'ArrowDown' });
      document.querySelector(`[data-id="${task.id}"] .drag-handle`)?.focus({ preventScroll: true });
    }
  };
  return handle;
}

function dragLayoutKey(node) {
  return node.classList.contains('week-day')
    ? 'day:' + node.querySelector('.day-heading').dataset.day
    : 'task:' + node.dataset.id;
}
function captureDragLayout() {
  const positions = new Map();
  for (const node of document.querySelectorAll('.tasks .week-day,.tasks .task:not(.is-dragging)')) {
    const rect = node.getBoundingClientRect();
    positions.set(dragLayoutKey(node), { top: rect.top, left: rect.left });
  }
  return positions;
}
function animateDragLayout(before, skipId = null) {
  if (reduce()) return;
  const nodes = [...document.querySelectorAll('.tasks .week-day,.tasks .task:not(.is-dragging)')];
  for (const node of nodes)
    for (const animation of node.getAnimations())
      if (!(animation instanceof CSSAnimation)) animation.cancel();
  const after = new Map(nodes.map((node) => [dragLayoutKey(node), node.getBoundingClientRect()]));
  for (const node of nodes) {
    const key = dragLayoutKey(node),
      first = before.get(key),
      last = after.get(key);
    if (!first || !last || key === 'task:' + skipId) continue;
    let dx = first.left - last.left,
      dy = first.top - last.top;
    if (node.classList.contains('task')) {
      const day = node.closest('.week-day');
      if (day) {
        const parentKey = dragLayoutKey(day),
          oldParent = before.get(parentKey),
          newParent = after.get(parentKey);
        if (oldParent && newParent) {
          dx -= oldParent.left - newParent.left;
          dy -= oldParent.top - newParent.top;
        }
      }
    }
    if (Math.abs(dx) + Math.abs(dy) > 0.5)
      node.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'translate(0,0)' }], {
        duration: 240,
        easing: 'cubic-bezier(.22,1,.36,1)',
      });
  }
}
function settleDraggedTask(id, from) {
  const node = document.querySelector(`.tasks [data-id="${id}"]`);
  if (!node) return;
  if (!reduce() && from) {
    const to = node.getBoundingClientRect();
    node.animate(
      [
        {
          transform: `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${from.width / to.width})`,
          boxShadow: '0 10px 26px #26331b20',
        },
        { transform: 'translate(0,0) scale(1)', boxShadow: '0 0 0 #26331b00' },
      ],
      { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' },
    );
  }
  node.classList.add('just-placed');
  setTimeout(() => node.classList.remove('just-placed'), 650);
}
function makeDropGap(height) {
  const gap = document.createElement('div');
  gap.className = 'reorder-placeholder';
  gap.style.height = height + 'px';
  gap.setAttribute('aria-hidden', 'true');
  gap.innerHTML = '<span class="drop-gap-dot"></span><span>Place here</span>';
  return gap;
}
function pointInside(rect, x, y) {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}
function pointerDestination(x, y, id) {
  const s = pointerReorder;
  if (!s) return null;
  // Hold a slot while the pointer sits in it; moving neighbors never makes it jitter.
  if (pointInside(s.gap.getBoundingClientRect(), x, y)) return s.destination;
  const list = $('.tasks');
  if (!pointInside(list.getBoundingClientRect(), x, y)) return null;
  let parent = list,
    day = null,
    date;
  if (view === 'This week') {
    day = [...list.querySelectorAll('.week-day:not(.is-later)')].find((node) =>
      pointInside(node.getBoundingClientRect(), x, y),
    );
    if (!day) return null;
    date = day.querySelector('.day-heading').dataset.day;
    const panel = day.querySelector('.day-panel');
    if (!panel.classList.contains('open'))
      return { key: 'day:' + date, parent: day, before: panel, node: day, options: { date } };
    parent = day.querySelector('.day-inner');
  }
  const rows = [...parent.querySelectorAll(':scope > .task:not(.completed)')].filter(
    (node) => node.dataset.id !== id,
  );
  const next = rows.find((node) => {
    const rect = node.getBoundingClientRect();
    return y < rect.top + rect.height / 2;
  });
  const target = next || rows.at(-1);
  if (target) {
    const after = !next;
    return {
      key: `${date || ''}:${target.dataset.id}:${after}`,
      parent,
      before: after ? target.nextSibling : target,
      node: target,
      options: { targetId: target.dataset.id, after, ...(date ? { date } : {}) },
    };
  }
  if (day)
    return {
      key: 'day:' + date,
      parent,
      before: parent.querySelector('.inline-add'),
      node: day,
      options: { date },
    };
  return null;
}
function updatePointerDrop() {
  const s = pointerReorder;
  if (!s?.active) return;
  const destination = pointerDestination(s.x, s.y, s.id);
  if (!destination) return;
  if (destination.key === s.slotKey) return;
  const before = captureDragLayout();
  clearDropMarks();
  s.destination = destination;
  s.slotKey = destination.key;
  destination.parent.insertBefore(
    s.gap,
    destination.before === s.gap ? s.gap.nextSibling : destination.before,
  );
  if (destination.node.classList.contains('week-day')) destination.node.classList.add('day-drop');
  animateDragLayout(before);
}
function endPointerReorder(commit) {
  const s = pointerReorder;
  if (!s) return;
  const before = captureDragLayout(),
    from = s.ghost?.getBoundingClientRect();
  pointerReorder = null;
  cancelAnimationFrame(s.frame);
  s.ghost?.remove();
  s.gap?.remove();
  s.item.classList.remove('is-dragging');
  s.item.style.removeProperty('left');
  s.item.style.removeProperty('top');
  s.item.style.removeProperty('width');
  document.body.classList.remove('is-reordering');
  try {
    s.handle.releasePointerCapture(s.pointer);
  } catch {}
  draggedTaskId = null;
  clearDropMarks();
  if (commit && s.active && s.destination) {
    if (s.destination.options.date) collapsedDays.delete(s.destination.options.date);
    finishMove(s.id, s.destination.options, { before, from });
  } else if (s.active) {
    animateDragLayout(before, s.id);
    settleDraggedTask(s.id, from);
  }
}
function startPointerReorder(event, task, item, handle) {
  if (event.button !== 0 || pending.has(task.id)) return;
  event.preventDefault();
  handle.focus({ preventScroll: true });
  const rect = item.getBoundingClientRect();
  const s = {
    id: task.id,
    item,
    handle,
    pointer: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    x: event.clientX,
    y: event.clientY,
    rect,
    active: false,
    destination: null,
    slotKey: 'origin',
    frame: 0,
  };
  pointerReorder = s;
  handle.setPointerCapture(event.pointerId);
  handle.onpointermove = (e) => {
    if (pointerReorder !== s) return;
    s.x = e.clientX;
    s.y = e.clientY;
    if (!s.active && Math.hypot(s.x - s.startX, s.y - s.startY) > 4) {
      s.active = true;
      draggedTaskId = task.id;
      s.ghost = item.cloneNode(true);
      s.ghost.classList.add('drag-preview');
      s.ghost.setAttribute('aria-hidden', 'true');
      s.ghost.inert = true;
      s.ghost.style.width = rect.width + 'px';
      document.body.append(s.ghost);
      const before = captureDragLayout();
      s.gap = makeDropGap(rect.height);
      item.parentNode.insertBefore(s.gap, item);
      const list = $('.tasks'),
        listRect = list.getBoundingClientRect();
      item.style.left = rect.left - listRect.left + 'px';
      item.style.top = rect.top - listRect.top + list.scrollTop + 'px';
      item.style.width = rect.width + 'px';
      item.classList.add('is-dragging');
      document.body.classList.add('is-reordering');
      animateDragLayout(before, task.id);
      const tick = () => {
        if (pointerReorder !== s || !s.active) return;
        autoScrollDrag(s.y);
        updatePointerDrop();
        s.frame = requestAnimationFrame(tick);
      };
      s.frame = requestAnimationFrame(tick);
    }
    if (s.active) {
      s.ghost.style.left = rect.left + (s.x - s.startX) + 'px';
      s.ghost.style.top = rect.top + (s.y - s.startY) + 'px';
      updatePointerDrop();
    }
  };
  handle.onpointerup = () => endPointerReorder(true);
  handle.onpointercancel = () => endPointerReorder(false);
  handle.onlostpointercapture = () => {
    if (pointerReorder === s) endPointerReorder(false);
  };
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && pointerReorder) {
    e.preventDefault();
    endPointerReorder(false);
  }
});
// Command–1, 2 and 3 switch between Today, This week and Someday.
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || !['1', '2', '3'].includes(e.key)) return;
  e.preventDefault();
  $('nav').querySelectorAll('button')[e.key - 1].click();
  focusCapture();
});
// Escape backs out one step at a time: anything open first, then the window itself.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
  const open = tasks.find((t) => expanded.has(t.id));
  if (open) closePanel(open);
  else if (!$('.capture-details').hidden) {
    resetCaptureOptions();
    $('#new-task').focus();
  } else if (nativeData) postNative({ type: 'hide' });
});
// Lists work like other Mac task apps: arrows move, Space completes, Return edits, Delete removes.
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing) return;
  const from = document.activeElement;
  const checks = [...document.querySelectorAll('.tasks .check:not(:disabled)')].filter((n) => n.offsetParent);
  if (from === $('#new-task')) {
    if (e.key !== 'ArrowUp' || !checks.length) return;
    e.preventDefault();
    checks.at(-1).focus();
    return;
  }
  const index = checks.indexOf(from);
  if (index < 0) return;
  const id = from.closest('.task').dataset.id;
  if (e.key === 'ArrowUp') checks[index - 1]?.focus();
  else if (e.key === 'ArrowDown') {
    if (checks[index + 1]) checks[index + 1].focus();
    else if (view !== 'This week') $('#new-task').focus();
  } else if (e.key === 'Enter') {
    const title = from.closest('.task').querySelector('.title');
    title.focus();
    title.setSelectionRange(title.value.length, title.value.length);
  } else if (e.key === 'Backspace' || e.key === 'Delete') {
    const next = neighbourId(id);
    deleteTask(tasks.find((t) => t.id === id));
    focusTask(next);
  } else return;
  e.preventDefault();
});
// Command-Z undoes the last action, unless there is text it should undo instead.
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
  const from = document.activeElement;
  const undo = $('.status button');
  if (undo.hidden || (from?.matches('input, textarea') && from.value)) return;
  e.preventDefault();
  undo.click();
});
