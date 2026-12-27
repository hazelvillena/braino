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
export function weekDays(now = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(dayKey(d), i));
}
export function normalize(tasks, now = new Date()) {
  return tasks
    .filter((t) => t && typeof t.title === 'string')
    .map((t) => ({
      ...t,
      notes: typeof t.notes === 'string' ? t.notes : '',
      bucket: typeof t.bucket === 'string' ? t.bucket : '',
      date: t.date || (t.today ? dayKey(now) : null),
      completed: !!t.completed,
      completedAt: t.completedAt || null,
      dueDate: t.dueDate || null,
    }));
}
export const matchesBucket = (task, bucket) =>
  bucket === 'all' || (bucket === 'none' ? !task.bucket : task.bucket === bucket);
// A task reaches Today when its planned day arrives or when it falls due, whichever is first.
export function activeTasks(tasks, view, day, bucket, now = new Date()) {
  const today = dayKey(now),
    week = weekDays(now);
  return tasks.filter((t) => {
    if (t.completed || !matchesBucket(t, bucket)) return false;
    if (view === 'Today') return (!!t.date && t.date <= today) || (!!t.dueDate && t.dueDate <= today);
    if (view === 'Someday') return !t.date;
    return day ? t.date === day : t.date >= week[0] && t.date <= week[6];
  });
}
/** Open tasks planned after this week, soonest first. */
export function laterTasks(tasks, bucket, now = new Date()) {
  const sunday = weekDays(now)[6];
  return tasks
    .filter((t) => !t.completed && t.date > sunday && matchesBucket(t, bucket))
    .sort((a, b) => a.date.localeCompare(b.date));
}
export function dueLabel(dueDate, now = new Date()) {
  const today = dayKey(now);
  return !dueDate ? null : dueDate < today ? 'overdue' : dueDate === today ? 'today' : 'upcoming';
}
/** Quick destinations offered by “Move to”. */
export function planningChoices(now = new Date()) {
  const today = dayKey(now);
  return [
    { label: 'Today', date: today },
    { label: 'Tomorrow', date: addDays(today, 1) },
    { label: 'Next week', date: addDays(weekDays(now)[0], 7) },
    { label: 'Someday', date: null },
  ];
}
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
export function completedTasks(tasks, range, start, end, bucket, now = new Date()) {
  const today = dayKey(now),
    lower =
      range === 'day'
        ? today
        : range === 'week'
          ? addDays(today, -6)
          : range === 'month'
            ? addDays(today, -29)
            : range === 'custom'
              ? start
              : null;
  return tasks
    .filter(
      (t) =>
        t.completed &&
        (bucket === 'all' || (bucket === 'none' ? !t.bucket : t.bucket === bucket)) &&
        (!lower ||
          (!!t.completedAt &&
            dayKey(t.completedAt) >= lower &&
            dayKey(t.completedAt) <= (range === 'custom' ? end : today))),
    )
    .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
}
export function toggleTask(task, now = new Date()) {
  return { ...task, completed: !task.completed, completedAt: task.completed ? null : now.toISOString() };
}

export function captureTask(title, view, { dueDate = null, bucket = '', day = null } = {}, now = new Date()) {
  return {
    id: crypto.randomUUID(),
    title: title.trim(),
    notes: '',
    date: view === 'Someday' ? null : day || dayKey(now),
    dueDate,
    bucket,
    completed: false,
    completedAt: null,
  };
}

export function moveTask(tasks, id, { targetId = null, after = false, date = undefined } = {}) {
  const source = tasks.find((t) => t.id === id);
  if (!source || source.completed || targetId === id) return tasks;
  const target = targetId ? tasks.find((t) => t.id === targetId) : null;
  if (targetId && (!target || target.completed)) return tasks;
  if (!targetId && date === undefined) return tasks;
  const result = tasks.filter((t) => t.id !== id);
  const moved = date === undefined ? source : { ...source, date };
  let index;
  if (target) {
    index = result.findIndex((t) => t.id === targetId) + (after ? 1 : 0);
  } else {
    const siblings = result.map((t, i) => ({ t, i })).filter(({ t }) => !t.completed && t.date === date);
    index = siblings.length ? siblings.at(-1).i + 1 : result.length;
  }
  result.splice(index, 0, moved);
  return result;
}

export function restoreTaskOrder(tasks, order, movedId, previousDate) {
  const ranks = new Map(order.map((id, index) => [id, index]));
  return tasks
    .map((t) => (t.id === movedId ? { ...t, date: previousDate } : t))
    .sort((a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity));
}

const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const dayPhrase = new RegExp(
  `(?:^|\\s)(?:(due|on|by)\\s+)?(today|tomorrow|tmrw|next week|someday|${weekdayNames.join('|')}|` +
    '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|' +
    'oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\s+\\d{1,2})$',
  'i',
);
function phraseToDay(phrase, now) {
  const today = dayKey(now);
  if (phrase === 'today') return today;
  if (phrase === 'tomorrow' || phrase === 'tmrw') return addDays(today, 1);
  if (phrase === 'next week') return addDays(weekDays(now)[0], 7);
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
 * Read a day at the end of a task and a #category anywhere in it.
 * “due” or “by” sets the due date; anything else sets the planned day.
 * Fields that were not mentioned are left undefined.
 */
export function parseCapture(text, categories = [], now = new Date()) {
  const literal = { title: text.trim() };
  const found = {};
  let title = literal.title;
  const tag = title.match(/(?:^|\s)#(\p{L}[\p{L}\p{N}_-]{0,39})(?=\s|$)/u);
  if (tag) {
    found.bucket =
      findCategory(categories, tag[1]) || findCategory(categories, tag[1].replaceAll('-', ' ')) || tag[1];
    title = (title.slice(0, tag.index) + title.slice(tag.index + tag[0].length)).trim();
  }
  const day = title.match(dayPhrase);
  if (day) {
    const value = phraseToDay(day[2].toLowerCase(), now);
    const isDue = /^(due|by)$/i.test(day[1] || '');
    if (value !== undefined && !(isDue && value === null)) {
      found[isDue ? 'dueDate' : 'date'] = value;
      title = title.slice(0, day.index).trim();
    }
  }
  return title ? { title, ...found } : literal;
}
