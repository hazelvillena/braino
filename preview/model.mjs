// Planning rules. Nothing here touches the screen, so every rule can be tested on its own.

// ---------- days
export const dayKey = (value = new Date()) => {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const parseDay = (key) => new Date(`${key}T00:00:00`);
export const addDays = (key, amount) => {
  const d = parseDay(key);
  d.setDate(d.getDate() + amount);
  return dayKey(d);
};
/** Whole days from today: 0 is today, 1 tomorrow. Clock changes do not matter. */
export const daysAway = (key, now = new Date()) =>
  Math.round((parseDay(key) - parseDay(dayKey(now))) / 864e5);
export const formatDay = (key, options) => new Intl.DateTimeFormat(undefined, options).format(parseDay(key));
const mondayOf = (key) => addDays(key, -((parseDay(key).getDay() + 6) % 7));

/** The short words beside a task. Today needs none: the list already says so. */
export function shortDay(key, now = new Date()) {
  const away = daysAway(key, now);
  if (away < 1) return '';
  if (away === 1) return 'Tomorrow';
  return away < 7 ? formatDay(key, { weekday: 'short' }) : formatDay(key, { day: 'numeric', month: 'short' });
}
/** The same day, said in full. */
export function longDay(key, now = new Date()) {
  const away = daysAway(key, now);
  if (away === 0) return 'Today';
  if (away === 1) return 'Tomorrow';
  return away > 1 && away < 7
    ? formatDay(key, { weekday: 'long' })
    : formatDay(key, { day: 'numeric', month: 'short' });
}

// ---------- tasks
/**
 * What a task holds. `plan` only matters without a date: 'week' is some time this week, and
 * 'someday' puts a goal’s step in Someday. A step with neither lives in its goal.
 */
export function normalize(tasks, now = new Date()) {
  return tasks
    .filter((t) => t && typeof t.title === 'string')
    .map((t) => ({
      ...t,
      notes: typeof t.notes === 'string' ? t.notes : '',
      bucket: typeof t.bucket === 'string' ? t.bucket : '',
      date: t.date || (t.today ? dayKey(now) : null),
      plan: t.plan || null,
      goal: t.goal || null,
      source: t.source || null,
      completed: !!t.completed,
      completedAt: t.completedAt || null,
      dueDate: t.dueDate || null,
    }));
}
export const captureTask = (title, fields = {}) => ({
  id: crypto.randomUUID(),
  title: title.trim(),
  notes: '',
  bucket: '',
  date: null,
  plan: null,
  dueDate: null,
  goal: null,
  source: null,
  completed: false,
  completedAt: null,
  ...fields,
});
/**
 * The one list an open task belongs to, or null for a step that only lives in its goal.
 * It reaches Today when its day arrives or when it falls due, whichever comes first.
 */
export function placeOf(task, now = new Date()) {
  const today = dayKey(now);
  if ((task.date && task.date <= today) || (task.dueDate && task.dueDate <= today)) return 'today';
  if (task.date) return daysAway(task.date, now) < 7 ? 'week' : 'someday';
  if (task.plan === 'week') return 'week';
  return task.goal && task.plan !== 'someday' ? null : 'someday';
}
/** The fields that put a task in a list. */
export const planFor = (view, now = new Date()) =>
  view === 'today'
    ? { date: dayKey(now), plan: null }
    : { date: null, plan: view === 'week' || view === 'someday' ? view : null };
/** The open tasks of a list, in the order someone sees them. */
export function tasksIn(tasks, view, now = new Date()) {
  if (view === 'done')
    return tasks
      .filter((t) => t.completed)
      .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
  if (view.startsWith('#')) return tasks.filter((t) => !t.completed && t.bucket === view.slice(1));
  const shown = tasks.filter((t) => !t.completed && placeOf(t, now) === view);
  return view === 'week' ? soonestFirst(shown) : shown;
}
/** Dated tasks first, soonest at the top. Everything else keeps its own order. */
export const soonestFirst = (tasks) =>
  [...tasks].sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));

export function dueLabel(dueDate, now = new Date()) {
  if (!dueDate) return '';
  const away = daysAway(dueDate, now);
  if (away < 0) return 'Overdue';
  return 'Due ' + (['today', 'tomorrow'][away] || shortDay(dueDate, now));
}
/** Put a task before or after another one. */
export function moveTask(tasks, id, targetId, after = false) {
  const source = tasks.find((t) => t.id === id);
  if (!source || id === targetId || !tasks.some((t) => t.id === targetId)) return tasks;
  const result = tasks.filter((t) => t.id !== id);
  result.splice(result.findIndex((t) => t.id === targetId) + (after ? 1 : 0), 0, source);
  return result;
}
/** Go back to an earlier order without losing anything added or edited since. */
export function restoreOrder(tasks, order) {
  const ranks = new Map(order.map((id, index) => [id, index]));
  return [...tasks].sort((a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity));
}

// ---------- categories
export function findCategory(categories, name) {
  const wanted = name.trim().toLocaleLowerCase();
  return categories.find((c) => c.toLocaleLowerCase() === wanted);
}
/** Rename a category, or remove it by passing an empty name. Tasks are always kept. */
export function replaceCategory(tasks, categories, from, to) {
  const others = categories.filter((c) => c !== from);
  const name = to.trim() ? findCategory(others, to) || to.trim() : '';
  return {
    name,
    categories: name && !others.includes(name) ? [...others, name] : others,
    tasks: tasks.map((t) => (t.bucket === from ? { ...t, bucket: name } : t)),
  };
}

// ---------- reading what someone typed
const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const dayPhrase = new RegExp(
  `(?:^|\\s)(?:(due|on|by)\\s+)?(today|tomorrow|tmrw|next week|someday|${weekdayNames.join('|')}|` +
    '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|' +
    'oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\s+\\d{1,2})$',
  'i',
);
// “Plan for tomorrow” is about tomorrow. It is not a task to do then.
const partOfTheWords = /\b(for|until|till|before|after|about|is|and|or|from|of|to|the)$/i;
function phraseToDay(phrase, now) {
  const today = dayKey(now);
  if (phrase === 'today') return today;
  if (phrase === 'tomorrow' || phrase === 'tmrw') return addDays(today, 1);
  if (phrase === 'next week') return addDays(mondayOf(today), 7);
  if (phrase === 'someday') return null;
  const weekday = weekdayNames.indexOf(phrase);
  if (weekday >= 0) return addDays(today, (weekday - parseDay(today).getDay() + 7) % 7 || 7);
  const [name, number] = phrase.split(/\s+/);
  const month = monthNames.indexOf(name.slice(0, 3));
  for (const year of [now.getFullYear(), now.getFullYear() + 1]) {
    const date = new Date(year, month, Number(number));
    if (date.getMonth() !== month || date.getDate() !== Number(number)) continue;
    if (dayKey(date) >= today) return dayKey(date);
  }
  return undefined;
}
/**
 * Read “Goal: …”, a day at the end and a #category anywhere.
 * “due” or “by” sets the due date; anything else sets the planned day.
 * Fields that were not mentioned are left undefined.
 */
export function parseCapture(text, categories = [], now = new Date()) {
  const literal = { title: text.trim() };
  const goal = literal.title.match(/^goal:\s*(.+)/i);
  if (goal) return { title: goal[1], goal: true };
  const found = {};
  let title = literal.title;
  const tag = title.match(/(?:^|\s)#(\p{L}[\p{L}\p{N}_-]{0,39})(?=\s|$)/u);
  if (tag) {
    found.bucket =
      findCategory(categories, tag[1]) || findCategory(categories, tag[1].replaceAll('-', ' ')) || tag[1];
    title = (title.slice(0, tag.index) + title.slice(tag.index + tag[0].length)).trim();
  }
  const day = title.match(dayPhrase);
  if (day && !partOfTheWords.test(title.slice(0, day.index))) {
    const value = phraseToDay(day[2].toLowerCase(), now);
    const isDue = /^(due|by)$/i.test(day[1] || '');
    if (value !== undefined && !(isDue && value === null)) {
      found[isDue ? 'dueDate' : 'date'] = value;
      title = title.slice(0, day.index).trim();
    }
  }
  return title ? { title, ...found } : literal;
}
/** While editing, only “due friday” and #category are read. A bare day stays part of the words. */
export function parseEdit(text, categories = [], now = new Date()) {
  const { title, date, dueDate, bucket, goal } = parseCapture(text, categories, now);
  if (goal || date !== undefined || (!dueDate && !bucket)) return { title: text.trim() };
  return { title, ...(dueDate ? { dueDate } : {}), ...(bucket ? { bucket } : {}) };
}
/**
 * Turn several pasted lines into tasks and goals: [{ title }] or [{ title, goal: true, steps: [] }].
 * Bullets, numbers and Markdown are dropped, and lines under “Goal: …” become its steps.
 */
export function parseList(text, asGoals = false) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  const clean = (line) =>
    line
      .replace(/^\s*#+\s*/, '')
      .replace(/^\s*(?:>\s*)?(?:[-•+]|\*(?!\*)|\d+[.)](?=\s))?\s*(?:\[[ x]?\]\s*)?/i, '')
      .replace(/\*\*|__|`/g, '')
      .replace(/^\*|\*$/g, '')
      .trim();
  const bulleted = (line) => /^\s*([-*•+]|\d+[.)])\s/.test(line);
  const named = lines.some((line) => /^goal:/i.test(clean(line)));
  const items = [];
  let current = null,
    depth = 0;
  lines.forEach((line, index) => {
    const words = clean(line),
      heading = (line.match(/^\s*(#+)\s/) || ['', ''])[1].length,
      goal = words.match(/^goal:\s*(.+)/i);
    if (goal) {
      current = { title: goal[1], goal: true, steps: [] };
      depth = heading;
      items.push(current);
      return;
    }
    if (heading) {
      if (heading <= depth || !depth) current = null;
      return;
    }
    const label = /:$/.test(words) || /^\s*(\*\*|__).+(\*\*|__):?\s*$/.test(line);
    // Assistants often end with “Want me to add dates?”. In a plain list it is just the last task.
    const question =
      index === lines.length - 1 && /\?$/.test(words) && !bulleted(line) && (named || lines.some(bulleted));
    if (!words || label || question) return;
    if (!named && asGoals) items.push({ title: words, goal: true, steps: [] });
    else if (current) current.steps.push(words);
    else items.push({ title: words });
  });
  return items;
}

// ---------- goals
// A goal belongs to a quarter (“2027-Q1”) or a year (“2027”).
export const quarterOf = (now = new Date()) => {
  const d = new Date(now);
  return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
};
export const yearOf = (now = new Date()) => String(new Date(now).getFullYear());
export const isYear = (when) => !when.includes('Q');
export function shiftPeriod(when, amount) {
  if (isYear(when)) return String(Number(when) + amount);
  const [year, quarter] = when.split('-Q').map(Number);
  const index = year * 4 + quarter - 1 + amount;
  return `${Math.floor(index / 4)}-Q${(index % 4) + 1}`;
}
export const quarterName = (when) => when.split('-')[1];
export function quarterMonths(when) {
  const [year, quarter] = when.split('-Q').map(Number);
  const month = (index) =>
    new Intl.DateTimeFormat(undefined, { month: 'long' }).format(new Date(year, index, 1));
  return `${month(quarter * 3 - 3)} to ${month(quarter * 3 - 1)}`;
}
export function lastDayOf(when) {
  if (isYear(when)) return `${when}-12-31`;
  const [year, quarter] = when.split('-Q').map(Number);
  return dayKey(new Date(year, quarter * 3, 0));
}
export function normalizeGoals(goals, now = new Date()) {
  return (Array.isArray(goals) ? goals : [])
    .filter((g) => g && typeof g.id === 'string' && typeof g.title === 'string')
    .map((g) => ({
      ...g,
      when: /^\d{4}(-Q[1-4])?$/.test(g.when) ? g.when : quarterOf(now),
      open: !!g.open,
      won: !!g.won,
      created: g.created || dayKey(now),
    }));
}
/** A goal asks “what next?” on the last day of its quarter or year, and until it gets an answer. */
export function isOver(goal, now = new Date()) {
  if (goal.won) return false;
  const last = lastDayOf(goal.when),
    today = dayKey(now);
  return last < today || (last === today && goal.created < today);
}
/** Where an unfinished goal carries on: the next period, or this one when it is already late. */
export function carryOn(goal, now = new Date()) {
  const current = isYear(goal.when) ? yearOf(now) : quarterOf(now);
  return goal.when < current ? current : shiftPeriod(goal.when, 1);
}
/** The first day of the reminder period: this Monday, or the first of the month. */
export const reminderPeriod = (remind, now = new Date()) =>
  remind === 'Never' ? null : remind === 'Monthly' ? dayKey(now).slice(0, 8) + '01' : mondayOf(dayKey(now));
/** One goal of this quarter that has nothing lined up. New goals are left alone until next time. */
export function goalToNudge(goals, tasks, { remind, nudged } = {}, now = new Date()) {
  const period = reminderPeriod(remind, now);
  if (!period || (nudged && nudged >= period)) return null;
  const waiting = goals.filter(
    (g) =>
      !g.won &&
      g.when === quarterOf(now) &&
      g.created < period &&
      !tasks.some((t) => t.goal === g.id && !t.completed),
  );
  return waiting.sort((a, b) => (a.nudged || '').localeCompare(b.nudged || ''))[0] || null;
}

// ---------- the tabs
export const builtInViews = ['today', 'week', 'someday', 'goals', 'done'];
/** Saved tabs, with new categories added at the end and removed ones taken away. */
export function normalizeViews(views, categories) {
  const known = [...builtInViews, ...categories.map((name) => '#' + name)];
  const kept = (Array.isArray(views) ? views : []).filter(
    (v, i, all) => v && known.includes(v.id) && all.findIndex((other) => other?.id === v.id) === i,
  );
  const missing = known.filter((id) => !kept.some((v) => v.id === id));
  const result = [
    ...kept.map((v) => ({ id: v.id, on: !!v.on })),
    ...missing.map((id) => ({ id, on: ['today', 'week', 'someday'].includes(id) })),
  ];
  // Today is always there, so nobody can hide their way into an empty window.
  return result.map((v) => (v.id === 'today' ? { ...v, on: true } : v));
}
