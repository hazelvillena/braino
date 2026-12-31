import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../preview/model.mjs';

// Wednesday, in the third quarter.
const now = new Date('2026-07-22T10:00:00');
const task = (id, fields = {}) => ({ ...m.captureTask(id, fields), id });
const ids = (tasks) => tasks.map((t) => t.id).join();

test('Every open task is in exactly one list, and a step without a day lives in its goal', () => {
  const place = (fields) => m.placeOf(task('x', fields), now);
  assert.equal(place({ date: '2026-07-22' }), 'today');
  assert.equal(place({ date: '2026-07-01' }), 'today', 'what was missed waits in Today');
  assert.equal(place({ date: '2026-07-23' }), 'week');
  assert.equal(place({ date: '2026-07-28' }), 'week');
  assert.equal(place({ date: '2026-07-29' }), 'someday');
  assert.equal(place({ plan: 'week' }), 'week');
  assert.equal(place({}), 'someday');
  assert.equal(place({ goal: 'g' }), null);
  assert.equal(place({ goal: 'g', plan: 'someday' }), 'someday');
  assert.equal(place({ goal: 'g', date: '2026-07-22' }), 'today');
});
test('A task that falls due reaches Today, wherever it was planned', () => {
  assert.equal(m.placeOf(task('x', { dueDate: '2026-07-22' }), now), 'today');
  assert.equal(m.placeOf(task('x', { date: '2026-08-20', dueDate: '2026-07-20' }), now), 'today');
  assert.equal(m.placeOf(task('x', { dueDate: '2026-07-23' }), now), 'someday');
  assert.equal(m.dueLabel('2026-07-21', now), 'Overdue');
  assert.equal(m.dueLabel('2026-07-22', now), 'Due today');
  assert.equal(m.dueLabel('2026-07-23', now), 'Due tomorrow');
  assert.equal(m.dueLabel('2026-07-24', now), 'Due Fri');
});
test('This week is in day order, categories cross lists, and Done is newest first', () => {
  const tasks = [
    task('any', { plan: 'week' }),
    task('sat', { date: '2026-07-25' }),
    task('fri', { date: '2026-07-24', bucket: 'Work' }),
    task('now', { date: '2026-07-22', bucket: 'Work' }),
    task('old', { completed: true, completedAt: '2026-07-01T10:00:00Z' }),
    task('new', { completed: true, completedAt: '2026-07-02T10:00:00Z' }),
  ];
  assert.equal(ids(m.tasksIn(tasks, 'week', now)), 'fri,sat,any');
  assert.equal(ids(m.tasksIn(tasks, '#Work', now)), 'fri,now');
  assert.equal(ids(m.tasksIn(tasks, 'done', now)), 'new,old');
  for (const view of ['today', 'week', 'someday'])
    assert.equal(m.placeOf(task('x', m.planFor(view, now)), now), view);
});
test('Tasks saved by earlier versions still load', () => {
  const [first, second] = m.normalize(
    [{ id: 'a', title: 'Old', today: true }, { id: 'b', title: 'Later', completed: true }, null, { id: 'c' }],
    now,
  );
  assert.equal(first.date, '2026-07-22');
  assert.equal(second.completedAt, null, 'a finish time is never made up');
  assert.equal(second.goal, null);
});
test('Days follow the calendar when clocks change', () => {
  assert.equal(m.addDays('2026-03-28', 1), '2026-03-29');
  assert.equal(m.addDays('2026-10-31', 1), '2026-11-01');
  assert.equal(m.daysAway('2026-11-02', new Date('2026-10-20T23:30:00')), 13);
});
test('Moving a task keeps everyone else in order, and undo keeps later additions', () => {
  const tasks = [task('a'), task('b'), task('c')];
  assert.equal(ids(m.moveTask(tasks, 'a', 'b', true)), 'b,a,c');
  assert.equal(ids(m.moveTask(tasks, 'c', 'a')), 'c,a,b');
  assert.equal(m.moveTask(tasks, 'a', 'missing'), tasks);
  assert.equal(m.moveTask(tasks, 'a', 'a'), tasks);
  assert.equal(ids(m.restoreOrder([task('c'), task('new'), task('a')], ['a', 'b', 'c'])), 'a,c,new');
});
test('Categories rename, merge whatever their case, and go away without taking tasks', () => {
  const tasks = [task('a', { bucket: 'Work' }), task('b', { bucket: 'Home' })];
  const renamed = m.replaceCategory(tasks, ['Home', 'Work'], 'Work', ' Studio ');
  assert.deepEqual([renamed.name, renamed.tasks[0].bucket], ['Studio', 'Studio']);
  const merged = m.replaceCategory(tasks, ['Home', 'Work'], 'Work', 'home');
  assert.deepEqual([merged.categories, merged.tasks[0].bucket], [['Home'], 'Home']);
  const gone = m.replaceCategory(tasks, ['Home', 'Work'], 'Work', '');
  assert.deepEqual([gone.categories, gone.tasks.length, gone.tasks[0].bucket], [['Home'], 2, '']);
});
test('The add box reads a day at the end and a #category, and leaves ordinary words alone', () => {
  const read = (text) => m.parseCapture(text, ['Side project'], now);
  assert.deepEqual(read('Call Mum tomorrow'), { title: 'Call Mum', date: '2026-07-23' });
  assert.deepEqual(read('Pay rent due friday'), { title: 'Pay rent', dueDate: '2026-07-24' });
  assert.deepEqual(read('Ship it #side-project'), { title: 'Ship it', bucket: 'Side project' });
  assert.deepEqual(read('Party jan 3'), { title: 'Party', date: '2027-01-03' });
  assert.deepEqual(read('Read more someday'), { title: 'Read more', date: null });
  assert.deepEqual(read('Goal: Learn Spanish'), { title: 'Learn Spanish', goal: true });
  for (const words of ['Plan for tomorrow', 'Today', 'Watch Black Friday ads', 'Meet Mar 45', '#1 fan mail'])
    assert.deepEqual(read(words), { title: words });
});
test('Editing only reads what cannot be ordinary words', () => {
  assert.deepEqual(m.parseEdit('Pay rent due friday #Home', [], now), {
    title: 'Pay rent',
    dueDate: '2026-07-24',
    bucket: 'Home',
  });
  assert.deepEqual(m.parseEdit('Call Mum tomorrow', [], now), { title: 'Call Mum tomorrow' });
});
test('A pasted list becomes tasks and goals, without its Markdown or small talk', () => {
  assert.deepEqual(
    m.parseList(
      'Here is your plan:\n- Book flights\n2. **Email Sam**\n# Week 1\n- **Goal: Learn Spanish**\n  - [ ] Find a class\n  - Buy a notebook\n\nWant me to add dates?',
    ),
    [
      { title: 'Book flights' },
      { title: 'Email Sam' },
      { title: 'Learn Spanish', goal: true, steps: ['Find a class', 'Buy a notebook'] },
    ],
  );
  assert.deepEqual(m.parseList('- Buy milk\n- Where is my passport?').at(-1), {
    title: 'Where is my passport?',
  });
  assert.deepEqual(
    m.parseList('9.30 Dentist\n3.5 mm cable\nAsk Anna about Friday?').map((x) => x.title),
    ['9.30 Dentist', '3.5 mm cable', 'Ask Anna about Friday?'],
  );
  assert.deepEqual(m.parseList('Goal: Run a 10k\nFirst steps:\n- Buy shoes\n# Errands\n- Post the parcel'), [
    { title: 'Run a 10k', goal: true, steps: ['Buy shoes'] },
    { title: 'Post the parcel' },
  ]);
  assert.deepEqual(
    m.parseList('- Save money\n- Learn to swim', true).map((x) => x.goal),
    [true, true],
  );
});
test('Quarters roll over years', () => {
  assert.equal(m.quarterOf(now), '2026-Q3');
  assert.equal(m.shiftPeriod('2026-Q4', 1), '2027-Q1');
  assert.equal(m.shiftPeriod('2027-Q1', -1), '2026-Q4');
  assert.equal(m.shiftPeriod('2026', 1), '2027');
  assert.equal(m.lastDayOf('2026-Q1'), '2026-03-31');
  assert.equal(m.lastDayOf('2026'), '2026-12-31');
});
test('A goal asks what next on its last day, then until it is answered', () => {
  const goal = { when: '2026-Q3', created: '2026-07-01' },
    on = (day) => new Date(day + 'T10:00:00');
  assert.equal(m.isOver(goal, on('2026-09-29')), false);
  assert.equal(m.isOver(goal, on('2026-09-30')), true);
  assert.equal(
    m.isOver({ ...goal, created: '2026-09-30' }, on('2026-09-30')),
    false,
    'not a goal made today',
  );
  assert.equal(m.isOver({ ...goal, won: true }, on('2026-11-01')), false);
  assert.equal(m.carryOn(goal, on('2026-09-30')), '2026-Q4');
  assert.equal(m.carryOn(goal, on('2027-02-01')), '2027-Q1', 'a late goal joins the current quarter');
});
test('The nudge picks a goal with nothing lined up, once per week or month', () => {
  const goals = [
    { id: 'busy', when: '2026-Q3', created: '2026-07-01' },
    { id: 'idle', when: '2026-Q3', created: '2026-07-01', nudged: '2026-07-13' },
    { id: 'quiet', when: '2026-Q3', created: '2026-07-01' },
    { id: 'new', when: '2026-Q3', created: '2026-07-21' },
  ];
  const tasks = [task('a', { goal: 'busy' })];
  assert.equal(m.goalToNudge(goals, tasks, { remind: 'Mondays' }, now).id, 'quiet');
  assert.equal(m.goalToNudge(goals, tasks, { remind: 'Mondays', nudged: '2026-07-20' }, now), null);
  assert.equal(
    m.goalToNudge(goals, tasks, { remind: 'Monthly', nudged: '2026-06-01' }, now),
    null,
    'made this month',
  );
  assert.equal(m.goalToNudge(goals, tasks, { remind: 'Never' }, now), null);
});
test('Tabs keep their order, take in new categories, and Today can never be hidden', () => {
  const views = m.normalizeViews(
    [
      { id: 'goals', on: true },
      { id: 'today', on: false },
      { id: '#Gone', on: true },
      { id: 'goals', on: false },
    ],
    ['Work'],
  );
  assert.deepEqual(
    views.map((v) => v.id + (v.on ? '+' : '')),
    ['goals+', 'today+', 'week+', 'someday+', 'done', '#Work'],
  );
});
test('Damaged goals are repaired or skipped', () => {
  const goals = m.normalizeGoals([{ id: 'a', title: 'A', when: 'soon' }, { title: 'no id' }, null], now);
  assert.deepEqual([goals.length, goals[0].when], [1, '2026-Q3']);
  assert.deepEqual(m.normalizeGoals('nope'), []);
});
