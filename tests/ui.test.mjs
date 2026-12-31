// Exercises the bundled Mac interface in Chromium with a stand-in for the native bridge.
// Run: python3 scripts/bundle_ui.py && node --test tests/ui.test.mjs (needs Playwright)
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const page_url = new URL('../Braino.app/Contents/Resources/UI/index.html', import.meta.url).href;
let browser;
before(async () => (browser = await chromium.launch()));
after(() => browser.close());

// Every test starts on a Wednesday in the third quarter.
const today = '2026-07-22',
  tomorrow = '2026-07-23',
  friday = '2026-07-24';
const task = (id, title, fields = {}) => ({ id, title, date: today, ...fields });
const goal = (id, title, fields = {}) => ({ id, title, when: '2026-Q3', created: '2026-07-01', ...fields });
const allTabs = ['today', 'week', 'someday', 'goals', 'done'].map((id) => ({ id, on: true }));
const sample = () => ({
  tasks: [
    task('invoice', 'Send the invoice', { bucket: 'Work' }),
    task('dentist', 'Call the dentist'),
    task('post', 'Draft the launch post', { goal: 'users' }),
    task('friends', 'Ask three friends', { goal: 'users', date: null }),
    task('bread', 'Bake bread', { date: null, plan: 'someday' }),
  ],
  goals: [goal('users', 'Reach ten users'), goal('swim', 'Swim twice a week')],
  categories: ['Work'],
  setup: { views: allTabs.slice(0, 4), nudged: '2026-07-20' },
});
async function open(
  t,
  data = sample(),
  { now = today, motion = 'reduce', scheme = 'light', w = 410, h = 700, sharp = 1 } = {},
) {
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    reducedMotion: motion,
    colorScheme: scheme,
    deviceScaleFactor: sharp,
  });
  const problems = [];
  t.after(async () => {
    await page.close();
    assert.deepEqual(problems, []);
  });
  page.setDefaultTimeout(4000);
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('requestfailed', (r) => problems.push(r.url()));
  await page.clock.install({ time: new Date(now.includes('T') ? now : now + 'T10:00:00') });
  await page.addInitScript((data) => {
    window.sent = [];
    window.webkit = { messageHandlers: { braino: { postMessage: (m) => sent.push(structuredClone(m)) } } };
    window.brainoNativeData = data;
  }, data);
  await page.goto(page_url);
  await rest(page);
  return page;
}
/** Let animations (real time) and timers (the test clock) finish. */
async function rest(page, ms = 800) {
  if (!(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)))
    await page.waitForTimeout(260);
  await page.clock.runFor(ms);
  await page.waitForTimeout(30);
}
const rows = (page, list = 'today') =>
  page.$$eval(`[data-rows="${list}"] > [data-row]`, (all) => all.map((row) => row.dataset.row));
const words = (page, list = 'today') =>
  page.$$eval(`[data-rows="${list}"] > [data-row]`, (all) => all.map((row) => row.textContent));
const focus = (page) => page.evaluate(() => document.activeElement?.dataset.k);
const saved = (page, type = 'save') =>
  page.evaluate((type) => sent.filter((m) => m.type === type || m.name === type).at(-1), type);
const savedTask = async (page, id) => (await saved(page)).tasks.find((t) => t.id === id);
const go = async (page, id) => {
  await page.click(`[data-k="tab-${id}"]`);
  await rest(page);
};
const add = async (page, text, list = 'today') => {
  await page.fill(`[data-k="new-${list}"]`, text);
  await page.keyboard.press('Enter');
  await rest(page);
};
const undo = async (page) => {
  await page.click('[data-k="undo"]');
  await rest(page);
};
const press = async (page, ...keys) => {
  for (const key of keys) await page.keyboard.press(key);
  await rest(page);
};
const paste = async (page, list, text) => {
  await page.evaluate(
    ([list, text]) => {
      const data = new DataTransfer();
      data.setData('text', text);
      const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
      document.querySelector(`[data-k="new-${list}"]`).dispatchEvent(event);
    },
    [list, text],
  );
  await rest(page);
};

// Each test has its own window, so they can run side by side.
describe('Braino', { concurrency: 4 }, () => {
  // ---------- tasks
  test('Adding is typing and Return, and the box is ready for the next one', async (t) => {
    const page = await open(t);
    assert.equal(await focus(page), 'new-today');
    await add(page, 'Buy milk');
    assert.match((await words(page)).at(-1), /Buy milk/);
    assert.equal(await focus(page), 'new-today');
    assert.equal(await page.inputValue('[data-k="new-today"]'), '');
    await press(page, 'Control+z');
    assert.equal((await rows(page)).length, 3);
  });
  test('A typed day, due date and category are shown, applied, and can stay as text', async (t) => {
    const page = await open(t);
    await page.fill('[data-k="new-today"]', 'Pay rent due friday #work');
    assert.deepEqual(await page.$$eval('.hint', (all) => all.map((x) => x.textContent)), [
      'Due Friday',
      'Work',
    ]);
    await press(page, 'Enter');
    const rent = (await saved(page)).tasks.at(-1);
    assert.deepEqual([rent.title, rent.dueDate, rent.bucket], ['Pay rent', friday, 'Work']);
    await add(page, 'Call Mum tomorrow');
    assert.equal((await rows(page)).length, 4, 'tomorrow is not in Today');
    await go(page, 'week');
    assert.match((await words(page, 'week')).join(), /Call MumTomorrow/);
    await go(page, 'today');
    await page.fill('[data-k="new-today"]', 'Call Mum tomorrow');
    await page.click('.hint');
    await press(page, 'Enter');
    assert.match((await words(page)).at(-1), /Call Mum tomorrow/);
  });
  test('Finishing, quick undo twice, and Done bringing things back', async (t) => {
    const page = await open(t);
    await page.click('[data-k="cinvoice"]');
    await page.click('[data-k="cdentist"]');
    await rest(page);
    assert.deepEqual(await rows(page), ['post']);
    await undo(page);
    await press(page, 'Control+z');
    assert.deepEqual(await rows(page), ['invoice', 'dentist', 'post']);
    await page.click('[data-k="cinvoice"]');
    await rest(page);
    assert.ok((await savedTask(page, 'invoice')).completedAt);
    await page.click('[data-k="arrange"]');
    await page.click('[aria-label="Show Done"]');
    await go(page, 'done');
    assert.match((await words(page, 'done'))[0], /Send the invoiceToday/);
    await page.click('[data-k="cinvoice"]');
    await rest(page);
    assert.equal((await savedTask(page, 'invoice')).completedAt, null);
    assert.equal(await page.textContent('.empty'), 'What you finish waits here.');
  });
  test('Undo during a finish brings the task back at once', async (t) => {
    const page = await open(t, sample(), { motion: 'no-preference' });
    await page.click('[data-k="cinvoice"]');
    await page.click('[data-k="undo"]');
    await rest(page);
    assert.deepEqual(await rows(page), ['invoice', 'dentist', 'post']);
    assert.equal(await page.locator('.done, .away, [inert]').count(), 0);
  });
  test('Clicking a task opens its words, note and day in place', async (t) => {
    const page = await open(t);
    await page.click('[data-k="tinvoice"]');
    await rest(page);
    assert.equal(await focus(page), 'edit');
    await page.keyboard.type(' to Bob');
    await page.fill('[data-k="note"]', 'He asked twice');
    await page.click('header strong');
    await rest(page);
    const invoice = await savedTask(page, 'invoice');
    assert.deepEqual([invoice.title, invoice.notes], ['Send the invoice to Bob', 'He asked twice']);
    assert.equal(await page.locator('.editing').count(), 0);
    await page.hover('[data-note="invoice"]');
    await rest(page);
    assert.equal(await page.textContent('.tooltip'), 'He asked twice');
    await page.click('[data-k="tinvoice"]');
    await page.keyboard.type('XX');
    await press(page, 'Escape');
    assert.equal(
      (await savedTask(page, 'invoice')).title,
      'Send the invoice to Bob',
      'Escape drops the edit',
    );
  });
  test('A task moves to any day, in one or two clicks', async (t) => {
    const page = await open(t);
    await page.click('[data-k="tdentist"]');
    await page.click('.editing button:text-is("Tomorrow")');
    await rest(page);
    assert.deepEqual(await rows(page), ['invoice', 'post']);
    assert.equal((await savedTask(page, 'dentist')).date, tomorrow);
    await undo(page);
    assert.deepEqual(await rows(page), ['invoice', 'dentist', 'post']);
    await page.click('[data-k="tdentist"]');
    await page.click('[data-k="cal-dentist"]');
    await rest(page);
    assert.equal(await focus(page), 'day-on');
    await page.click('[aria-label="Later"]');
    await page.click('.day >> nth=6');
    await rest(page);
    assert.equal((await savedTask(page, 'dentist')).date, '2026-08-04');
    await go(page, 'someday');
    assert.match((await words(page, 'someday')).join(), /Call the dentist.*4/);
  });
  test('Due date and category show on an open task and can be removed', async (t) => {
    const page = await open(t, { tasks: [task('a', 'Pay rent', { dueDate: friday, bucket: 'Home' })] });
    assert.match((await words(page))[0], /Due Fri/);
    await page.click('[data-k="ta"]');
    await page.click('.chip >> nth=0');
    await page.click('.chip >> nth=0');
    await rest(page);
    const rent = await savedTask(page, 'a');
    assert.deepEqual([rent.dueDate, rent.bucket], [null, '']);
    await press(page, 'Enter');
    await undo(page);
    assert.equal((await savedTask(page, 'a')).bucket, 'Home');
  });
  test('Rows drag into a new order, and a drag never opens the task', async (t) => {
    const page = await open(t);
    const from = await page.locator('[data-row="invoice"]').boundingBox();
    await page.mouse.move(from.x + 120, from.y + 20);
    await page.mouse.down();
    for (let y = 0; y <= 60; y += 10) await page.mouse.move(from.x + 120, from.y + 20 + y);
    await page.mouse.up();
    await rest(page);
    assert.deepEqual(await rows(page), ['dentist', 'invoice', 'post']);
    assert.equal(await page.locator('.editing').count(), 0);
    await undo(page);
    assert.deepEqual(await rows(page), ['invoice', 'dentist', 'post']);
    await page.click('[data-k="tinvoice"]');
    await rest(page);
    assert.equal(await page.locator('.editing').count(), 1, 'the next click works as usual');
  });

  test('Words being typed are kept when something is ticked or deleted', async (t) => {
    for (const [act, undos] of [
      ['[data-k="cinvoice"]', 0],
      ['[data-k="cdentist"]', 0],
      ['[aria-label^="Delete Send the invoice"]', 1],
    ]) {
      const page = await open(t, sample(), { motion: 'no-preference' });
      await page.click('[data-k="tinvoice"]');
      await page.keyboard.type(' to Bob');
      await page.click(act);
      await rest(page);
      if (undos) await undo(page);
      assert.equal((await savedTask(page, 'invoice')).title, 'Send the invoice to Bob', act);
    }
  });
  test('Undoing new words also changes the field that is open', async (t) => {
    const page = await open(t);
    await page.click('[data-k="tinvoice"]');
    await page.keyboard.type(' X');
    await press(page, 'Enter');
    await page.click('[data-k="tinvoice"]');
    await undo(page);
    assert.equal(await page.inputValue('[data-k="edit"]'), 'Send the invoice');
    await page.click('header strong');
    await rest(page);
    assert.equal((await savedTask(page, 'invoice')).title, 'Send the invoice');
  });
  test('Side by side, a row moves within its own list', async (t) => {
    const data = sample();
    data.tasks.push(...['x', 'y', 'z'].map((id) => task(id, 'Task ' + id, { date: friday })));
    const page = await open(t, data, { w: 800 });
    await page.focus('[data-k="cy"]');
    await press(page, 'Alt+ArrowDown');
    assert.deepEqual(await rows(page, 'week'), ['x', 'z', 'y']);
    await press(page, 'ArrowUp');
    assert.equal(await focus(page), 'cz');
    const from = await page.locator('[data-row="x"]').boundingBox();
    await page.mouse.move(from.x + 120, from.y + 20);
    await page.mouse.down();
    for (let y = 0; y <= 50; y += 10) await page.mouse.move(from.x + 120, from.y + 20 + y);
    await page.mouse.up();
    await rest(page);
    assert.deepEqual(await rows(page, 'week'), ['z', 'x', 'y']);
    assert.deepEqual(await rows(page), ['invoice', 'dentist', 'post']);
  });
  test('Deleting two quickly and undoing both keeps the order', async (t) => {
    const page = await open(t, sample(), { motion: 'no-preference' });
    await page.focus('[data-k="cinvoice"]');
    await page.keyboard.press('Delete');
    await page.focus('[data-k="cdentist"]');
    await page.keyboard.press('Delete');
    await rest(page);
    await press(page, 'Control+z');
    await press(page, 'Control+z');
    assert.deepEqual(await rows(page), ['invoice', 'dentist', 'post']);
  });

  // ---------- the keyboard
  test('Arrows, Space, Return, Delete and Option move through the list', async (t) => {
    const page = await open(t);
    await press(page, 'ArrowUp');
    assert.equal(await focus(page), 'cpost');
    await press(page, 'ArrowUp', 'ArrowUp');
    assert.equal(await focus(page), 'cinvoice');
    await press(page, 'Alt+ArrowDown');
    assert.deepEqual(await rows(page), ['dentist', 'invoice', 'post']);
    assert.equal(await focus(page), 'cinvoice');
    await press(page, 'Space');
    assert.deepEqual(await rows(page), ['dentist', 'post']);
    assert.equal(await focus(page), 'cpost', 'focus goes to the next task');
    await press(page, 'Enter');
    assert.equal(await focus(page), 'edit');
    await press(page, 'Enter');
    assert.equal(await focus(page), 'tpost');
    await press(page, 'Delete');
    assert.deepEqual(await rows(page), ['dentist']);
    await press(page, 'Control+z');
    assert.deepEqual(await rows(page), ['dentist', 'post']);
  });
  test('Command and a number switch tabs, and arrow keys work on them', async (t) => {
    const page = await open(t);
    await press(page, 'Meta+3');
    assert.equal(await focus(page), 'new-someday');
    await page.focus('[data-k="tab-someday"]');
    await press(page, 'ArrowRight');
    assert.equal(await focus(page), 'tab-goals');
  });
  test('Escape closes one thing at a time, then the window', async (t) => {
    const page = await open(t);
    const hidden = () => page.evaluate(() => sent.some((m) => m.type === 'hide'));
    await go(page, 'goals');
    await page.click('[data-k="tusers"]');
    await page.click('[data-ring="users"]');
    await rest(page);
    await press(page, 'Escape');
    assert.equal(await page.locator('.icons').count(), 0);
    await press(page, 'Escape');
    assert.equal(await page.locator('.goal.open').count(), 0);
    await page.click('[data-k="arrange"]');
    await page.click('text=Ask an assistant');
    await press(page, 'Escape');
    assert.equal(await page.locator('.arrange').count(), 1);
    await press(page, 'Escape');
    assert.equal(await page.locator('.panel').count(), 0);
    assert.equal(await hidden(), false);
    await press(page, 'Escape');
    assert.equal(await hidden(), true);
  });

  // ---------- goals
  test('Goals start out of sight and appear with the first one', async (t) => {
    const page = await open(t, { tasks: [] });
    assert.equal(await page.locator('[data-k="tab-goals"]').count(), 0);
    await add(page, 'Goal: Save money');
    await go(page, 'goals');
    assert.match((await words(page, 'goals'))[0], /Save money/);
    await undo(page);
    assert.equal(await page.locator('[data-k="tab-goals"]').count(), 0);
  });
  test('A new goal opens for its first step; steps have no day until they get one', async (t) => {
    const page = await open(t);
    await go(page, 'goals');
    await add(page, 'Learn Spanish', 'goals');
    assert.match(await focus(page), /^step-/);
    await page.keyboard.type('Find a class');
    await press(page, 'Enter');
    await page.keyboard.type('Buy a notebook tomorrow');
    await press(page, 'Enter');
    const [first, second] = (await saved(page)).tasks.slice(-2);
    assert.deepEqual([first.date, first.plan, second.date], [null, null, tomorrow]);
    const days = await page.$$eval('.editing .step-day', (all) => all.map((x) => x.textContent));
    assert.deepEqual(days, ['Tomorrow', '']);
    await page.click(`[data-k="stepd-${first.id}"]`);
    await page.click(`[data-step="${first.id}"] button:text-is("Today")`);
    await rest(page);
    await go(page, 'today');
    assert.match((await words(page)).join(), /Find a class/);
  });
  test('Only its arrow closes a goal, and half typed steps wait', async (t) => {
    const page = await open(t);
    await go(page, 'goals');
    await page.click('[data-k="tswim"]');
    await page.fill('[data-k="step-swim"]', 'Half a tho');
    await page.click('header strong');
    await go(page, 'today');
    await go(page, 'goals');
    assert.equal(await page.inputValue('[data-k="step-swim"]'), 'Half a tho');
    await page.click('[data-k="cswim"]');
    await rest(page);
    assert.equal(await page.locator('[data-row="swim"].open').count(), 0);
    await go(page, 'today');
    await go(page, 'goals');
    assert.equal(await page.locator('[data-row="swim"].open').count(), 0, 'and it stays closed');
  });
  test('Finishing steps fills the ring, and a full goal shows its tick', async (t) => {
    const page = await open(t);
    await go(page, 'goals');
    const count = () => page.textContent('[data-row="users"] .count');
    assert.equal(await count(), '0/2');
    await page.click('[data-k="tusers"]');
    await rest(page);
    await page.click('[aria-label="Finish Draft the launch post"]');
    await rest(page);
    await page.click('[aria-label="Finish Ask three friends"]');
    await rest(page);
    assert.equal(await count(), '2/2');
    assert.equal(await page.locator('[data-row="users"] .all-done.on').count(), 1);
    assert.equal(await focus(page), 'step-users');
    await page.click('.editing button:text-is("Goal done")');
    await rest(page, 1500);
    assert.equal(await page.locator('.won-goal:has-text("Reach ten users")').count(), 1);
    assert.equal((await saved(page, 'goals')).value.find((g) => g.id === 'users').won, true);
    await page.click('[aria-label="Bring back Reach ten users"]');
    await rest(page);
    assert.equal(await count(), '2/2');
  });
  test('Deleting a goal keeps its steps, and undo puts everything back', async (t) => {
    const page = await open(t);
    await go(page, 'goals');
    await page.click('[data-k="tusers"]');
    await page.click('[aria-label="Delete goal Reach ten users"]');
    await rest(page);
    assert.deepEqual(await rows(page, 'goals'), ['swim']);
    await go(page, 'someday');
    assert.deepEqual(await rows(page, 'someday'), ['friends', 'bread']);
    await undo(page);
    assert.deepEqual(await rows(page, 'someday'), ['bread']);
    await go(page, 'goals');
    assert.deepEqual(await rows(page, 'goals'), ['users', 'swim']);
  });
  test('An icon can be chosen, and leads from a task to its goal', async (t) => {
    const page = await open(t);
    await page.hover('[data-goal="users"]');
    await rest(page);
    assert.equal(await page.textContent('.tooltip'), 'Reach ten users');
    await page.click('[data-goal="users"]');
    await rest(page);
    assert.equal(await focus(page), 'step-users');
    assert.equal(await page.locator('.tooltip').count(), 0);
    await page.click('[data-ring="users"]');
    await rest(page);
    assert.equal(await page.locator('.icons button').count(), 16);
    assert.equal(await focus(page), 'pick-on');
    await page.click('.icons button >> nth=12');
    await rest(page);
    assert.ok((await saved(page, 'goals')).value[0].icon);
    assert.equal(await focus(page), 'ring-users');
  });
  test('Quarters, and the year at a glance', async (t) => {
    const data = sample();
    data.goals.push(
      goal('move', 'Move house', { when: '2026-Q4' }),
      goal('book', 'Write a book', { when: '2026' }),
    );
    const page = await open(t, data);
    await go(page, 'goals');
    assert.deepEqual(await page.$$eval('.span', (all) => all.map((x) => x.textContent)), [
      'This quarter',
      'Q4',
      'Q1',
      'Q2',
      'Year',
    ]);
    await page.click('[data-k="span-2026-Q4"]');
    assert.deepEqual(await rows(page, 'goals'), ['move']);
    await page.click('[data-k="span-2026"]');
    await rest(page);
    assert.deepEqual(await rows(page, 'goals'), ['book', 'users', 'swim', 'move']);
    await add(page, 'Read twelve books', 'goals');
    assert.equal((await saved(page, 'goals')).value.at(-1).when, '2026');
  });
  test('On the last day each goal gets one easy answer', async (t) => {
    const page = await open(t, sample(), { now: '2026-09-30' });
    await go(page, 'goals');
    assert.equal(await page.textContent('.asking'), 'This quarter is over. What next?');
    await page.click('[data-row="users"] button:has-text("Next quarter")');
    await rest(page);
    assert.match(await page.textContent('[data-row="users"] .count'), /On to Q4/);
    await page.click('[data-row="swim"] button:has-text("Done")');
    await rest(page, 1500);
    assert.equal(await page.locator('.asking').count(), 0);
    const goals = (await saved(page, 'goals')).value;
    assert.deepEqual([goals[0].when, goals[1].won], ['2026-Q4', true]);
    await undo(page);
    assert.equal(await page.locator('.asking').count(), 1);
  });
  test('A step brought back from a finished goal gets a place of its own', async (t) => {
    const data = sample();
    data.goals[0].won = true;
    data.tasks[3].completed = true;
    data.setup.views = allTabs;
    const page = await open(t, data);
    await go(page, 'done');
    await page.click('[data-k="cfriends"]');
    await rest(page);
    await go(page, 'someday');
    assert.deepEqual(await rows(page, 'someday'), ['friends', 'bread']);
  });
  test('The year moves on at midnight, and next year has a tab once it has a goal', async (t) => {
    const data = sample();
    data.goals = [goal('book', 'Write a book', { when: '2027' })];
    const page = await open(t, data, { now: '2026-12-31T23:59:00' });
    await go(page, 'goals');
    await page.click('[data-k="span-2027"]');
    assert.deepEqual(await rows(page, 'goals'), ['book']);
    await page.click('[data-k="span-2026"]');
    await rest(page, 95000);
    assert.equal(await page.textContent('.span.on'), 'Year');
    await add(page, 'Learn Spanish', 'goals');
    assert.equal((await saved(page, 'goals')).value.at(-1).when, '2027');
    assert.equal(await page.locator('.asking').count(), 0);
  });
  test('The shortcut always finds somewhere to type', async (t) => {
    const page = await open(t, sample(), { now: '2026-09-30' });
    await go(page, 'goals');
    await page.evaluate(() => brainoFocusCapture());
    await rest(page);
    assert.equal(await focus(page), 'new-today');
  });
  test('A goal left behind waits in the current quarter', async (t) => {
    const page = await open(t, sample(), { now: '2026-11-04' });
    await go(page, 'goals');
    assert.equal(await page.textContent('.asking'), 'Last quarter is over. What next?');
    await page.click('[data-row="users"] button:has-text("This quarter")');
    await rest(page);
    assert.equal((await saved(page, 'goals')).value[0].when, '2026-Q4');
  });
  test('The Monday nudge takes one small step, once, and never the focus', async (t) => {
    const data = sample();
    data.setup.nudged = null;
    const page = await open(t, data);
    assert.match(await page.textContent('.nudge'), /Swim twice a week/);
    assert.equal(await focus(page), 'new-today');
    await page.fill('[data-k="nudge-i"]', 'Pack my goggles');
    await press(page, 'Enter');
    assert.equal(await page.locator('.nudge').count(), 0);
    assert.equal((await saved(page)).tasks.at(-1).goal, 'swim');
    assert.equal((await saved(page, 'setup')).value.nudged, '2026-07-20');
    await undo(page);
    assert.equal(await page.locator('.nudge').count(), 1);
    await go(page, 'goals');
    await page.click('[data-k="bell"]');
    await page.click('button:text-is("Never")');
    await go(page, 'today');
    assert.equal(await page.locator('.nudge').count(), 0);
    assert.equal((await saved(page, 'setup')).value.remind, 'Never');
  });

  // ---------- lists that arrive whole
  test('A pasted list lands as tasks and a goal, and one Undo takes it all back', async (t) => {
    const page = await open(t, { tasks: [] });
    await paste(
      page,
      'today',
      '- Book flights\n- Call Mum tomorrow\n- Goal: Learn Spanish\n  - Find a class',
    );
    assert.match((await words(page)).join(), /^Book flights$/);
    await go(page, 'goals');
    assert.match((await words(page, 'goals'))[0], /Learn Spanish0\/1/);
    await undo(page);
    assert.equal((await saved(page)).tasks.length, 0);
    assert.equal(await page.locator('[data-k="tab-goals"]').count(), 0);
  });
  test('What an assistant sends lands with its name, and leaves typing alone', async (t) => {
    const page = await open(t);
    const send = (items) => page.evaluate((items) => brainoArrive(items, 'Claude'), items);
    await page.fill('[data-k="new-today"]', 'half a th');
    await send([{ title: 'Buy running shoes' }]);
    await rest(page);
    assert.match((await words(page)).at(-1), /Buy running shoesClaude/);
    assert.deepEqual(
      [await focus(page), await page.inputValue('[data-k="new-today"]')],
      ['new-today', 'half a th'],
    );
    await send([{ title: 'Run a 10k', goal: true, steps: ['Pick a route', 'Find a friend tomorrow'] }]);
    await rest(page);
    const { tasks } = await saved(page);
    assert.deepEqual([tasks.at(-2).date, tasks.at(-1).date], [null, tomorrow]);
    assert.equal(await page.textContent('[role=status]'), '2 new from Claude.');
    await undo(page);
    assert.equal((await saved(page)).tasks.length, 5);
    assert.deepEqual(await rows(page), ['invoice', 'dentist', 'post']);
  });
  test('An assistant can add exact steps to a goal that is already there', async (t) => {
    const page = await open(t);
    const items = [
      { title: 'Write to Ana', of: 'reach ten users', notes: 'From the workshop' },
      { title: 'Book a room', of: 'Reach ten users', date: friday, bucket: 'work' },
      { title: 'Try the sauna', plan: 'someday', of: 'No such goal' },
    ];
    await page.evaluate((items) => brainoArrive(items, 'Claude'), items);
    await rest(page);
    const [ana, room, sauna] = (await saved(page)).tasks.slice(-3);
    assert.deepEqual([ana.goal, ana.date, ana.plan, ana.notes], ['users', null, null, 'From the workshop']);
    assert.deepEqual([room.goal, room.date, room.bucket], ['users', friday, 'Work']);
    assert.deepEqual([sauna.goal, sauna.plan], [null, 'someday']);
  });
  test('An assistant never closes what someone is editing', async (t) => {
    const page = await open(t);
    await page.click('[data-k="tdentist"]');
    await page.keyboard.type(' now');
    await page.evaluate(() => brainoArrive([{ title: 'Buy milk' }], 'Claude'));
    await rest(page);
    assert.equal(await page.inputValue('[data-k="edit"]'), 'Call the dentist now');
    await undo(page);
    assert.equal(await page.inputValue('[data-k="edit"]'), 'Call the dentist now');
    assert.equal(await focus(page), 'edit');
  });
  test('Connecting an assistant is copy and paste, with the real path', async (t) => {
    const page = await open(t, { ...sample(), helper: '/Apps/My Braino.app/braino-mcp' });
    await page.click('[data-k="arrange"]');
    await page.click('text=Ask an assistant');
    await page.click('button:text-is("Claude Code")');
    await page.click('button:text-is("Copy setup")');
    assert.equal(
      (await saved(page, 'copy')).text,
      'claude mcp add --scope user braino -- "/Apps/My Braino.app/braino-mcp"',
    );
    await page.click('button:text-is("Cursor")');
    await page.click('button:text-is("Copy setup")');
    assert.equal(
      JSON.parse((await saved(page, 'copy')).text).mcpServers.braino.command,
      '/Apps/My Braino.app/braino-mcp',
    );
    await page.evaluate(() => brainoAssistants(['Claude']));
    await page.click('button:text-is("Claude Code")');
    assert.match(await page.textContent('.how'), /Connected/);
    await page.click('[aria-label="Let it see my list"]');
    await rest(page);
    assert.equal((await saved(page, 'setup')).value.seen, true);
  });

  // ---------- making it yours
  test('Tabs hide, show and move, and are remembered', async (t) => {
    const page = await open(t);
    await page.click('[data-k="arrange"]');
    await page.click('[aria-label="Show Someday"]');
    await page.focus('[data-k="grip-goals"]');
    await press(page, 'ArrowUp', 'ArrowUp', 'ArrowUp');
    assert.equal(await focus(page), 'grip-goals');
    const tabs = await page.$$eval('[role=tab]', (all) => all.map((x) => x.textContent));
    assert.deepEqual(tabs, ['Goals', 'Today', 'This week']);
    assert.equal((await saved(page, 'setup')).value.views[0].id, 'goals');
    assert.equal(await page.locator('[aria-label="Show Today"]').count(), 0);
  });
  test('Hidden tabs come back when something lands in them', async (t) => {
    const page = await open(t, { tasks: [], setup: { views: [{ id: 'week', on: false }] } });
    assert.equal(await page.locator('[data-k="tab-week"]').count(), 0);
    await add(page, 'Call Mum tomorrow');
    assert.equal(await page.locator('[data-k="tab-week"]').count(), 1);
  });
  test('A category can have any name', async (t) => {
    const data = sample();
    data.categories = ['6" pipes'];
    data.setup.views.push({ id: '#6" pipes', on: true });
    const page = await open(t, data);
    await page.click('[role=tab] >> nth=-1');
    await page.evaluate(() => brainoFocusCapture());
    await rest(page);
    await page.keyboard.type('Order two');
    await press(page, 'Enter');
    assert.equal((await saved(page)).tasks.at(-1).bucket, '6" pipes');
  });
  test('A category can be a tab, be renamed, and be deleted without losing tasks', async (t) => {
    const page = await open(t);
    await page.click('[data-k="arrange"]');
    await page.click('[aria-label="Show Work"]');
    await go(page, '#Work');
    assert.deepEqual(await rows(page, '#Work'), ['invoice']);
    await add(page, 'Plan the review', '#Work');
    assert.equal((await saved(page)).tasks.at(-1).bucket, 'Work');
    await page.click('[data-k="arrange"]');
    await page.click('[aria-label="Rename Work"]');
    await page.fill('[data-k="rename"]', 'Studio');
    await press(page, 'Enter');
    assert.equal(await page.locator('[data-k="tab-#Studio"]').count(), 1);
    assert.equal((await savedTask(page, 'invoice')).bucket, 'Studio');
    await page.click('[aria-label="Rename Studio"]');
    await page.click('[aria-label^="Delete Studio"]');
    await rest(page);
    assert.deepEqual((await saved(page, 'categories')).categories, []);
    assert.equal((await saved(page)).tasks.length, 6);
    await undo(page);
    assert.equal((await savedTask(page, 'invoice')).bucket, 'Studio');
  });

  // ---------- first launch, the Mac and time
  test('First launch goes from a real task to the shortcut to login', async (t) => {
    const page = await open(t, { tasks: [], welcome: 'capture' });
    assert.match(await page.textContent('.empty'), /What’s on your mind/);
    await add(page, 'Buy milk');
    assert.match(await page.textContent('.welcome'), /⌃ Space/);
    await page.evaluate(() => brainoSummoned());
    await rest(page);
    assert.match(await page.textContent('.welcome'), /when your Mac starts/);
    await page.click('button:text-is("Yes, please")');
    await rest(page);
    assert.equal(await page.locator('.welcome').count(), 0);
    const sent = await page.evaluate(() => window.sent.map((m) => m.step || m.type));
    assert.deepEqual(
      sent.filter((x) => ['shortcut', 'login', 'done'].includes(x)),
      ['shortcut', 'login', 'login', 'done'],
    );
  });
  test('The shortcut goes to the add box and keeps an edit; returning to the window changes nothing', async (t) => {
    const page = await open(t);
    await page.click('[data-k="tinvoice"]');
    await page.keyboard.type(' now');
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await rest(page);
    assert.equal(await focus(page), 'edit');
    await page.evaluate(() => brainoFocusCapture());
    await rest(page);
    assert.equal(await focus(page), 'new-today');
    assert.equal((await savedTask(page, 'invoice')).title, 'Send the invoice now');
  });
  test('Words are saved while they are typed, in case Braino quits', async (t) => {
    const page = await open(t);
    await page.click('[data-k="tinvoice"]');
    await page.keyboard.type(' now');
    assert.equal((await savedTask(page, 'invoice')).title, 'Send the invoice now');
  });
  test('Problems stay on screen, and nothing is saved over a list that could not be read', async (t) => {
    const page = await open(t, { tasks: [], readOnly: true, error: 'Your tasks could not be read.' });
    assert.match(await page.textContent('[role=alert]'), /could not be read/);
    await add(page, 'Buy milk');
    assert.equal(await saved(page), undefined);
    assert.match(await page.textContent('[role=alert]'), /nothing is being saved/);
  });
  test('Nothing is saved until something changes', async (t) => {
    const page = await open(t);
    await go(page, 'goals');
    await go(page, 'today');
    assert.deepEqual(await page.evaluate(() => sent.map((m) => m.type)), ['ready']);
  });
  test('Lists catch up after midnight, but never during an edit', async (t) => {
    const data = sample();
    data.tasks[1].date = tomorrow;
    const page = await open(t, data, { now: today + 'T23:59:00' });
    await page.click('[data-k="tinvoice"]');
    await rest(page, 90000);
    assert.deepEqual(await rows(page), ['invoice', 'post']);
    await press(page, 'Escape');
    await rest(page, 31000);
    assert.deepEqual(await rows(page), ['invoice', 'dentist', 'post']);
  });
  test('A step whose goal is gone is never lost', async (t) => {
    const page = await open(t, { tasks: [task('a', 'Orphan', { date: null, goal: 'gone' })] });
    await go(page, 'someday');
    assert.deepEqual(await rows(page, 'someday'), ['a']);
  });

  // ---------- how it looks
  const sizes = [
    [410, 340],
    [320, 340],
    [410, 700],
    [760, 480],
    [1200, 800],
  ];
  const crowded = () => {
    const data = sample();
    data.tasks.push(
      task(
        'long',
        'A very long task that runs over several lines because someone wrote down everything at once',
      ),
      task('word', 'Averyveryveryveryverylongwordwithoutanyspacesatallinsideofit', { bucket: 'Work' }),
      ...Array.from({ length: 8 }, (_, i) => task('n' + i, 'Task number ' + i, { dueDate: friday })),
    );
    data.setup.views = [...allTabs, { id: '#Work', on: true }];
    return data;
  };
  test('Nothing spills sideways or gets too small, in any window', async (t) => {
    for (const [w, h] of sizes) {
      const page = await open(t, crowded(), { w, h });
      for (const look of ['today', 'edit', 'week', 'goals', 'open', 'arrange', 'assistant']) {
        if (look === 'edit') await page.click('[data-k="tinvoice"]');
        else if (look === 'open') await page.click('[data-k="tusers"]');
        else if (look === 'arrange') await page.click('[data-k="arrange"]');
        else if (look === 'assistant') await page.click('text=Ask an assistant');
        else await page.click(`[data-k="tab-${look}"]`);
        await rest(page);
        const bad = await page.evaluate(() => {
          const out = [];
          for (const node of document.querySelectorAll('.app *')) {
            if (!node.offsetParent || node.closest('.said, .tabs, svg')) continue;
            const box = node.getBoundingClientRect(),
              own = [...node.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
            if (box.right > innerWidth + 1 || box.left < -1) out.push('outside: ' + node.className);
            if (own && parseFloat(getComputedStyle(node).fontSize) < 12) out.push('small: ' + node.className);
            if (own && node.matches('.key, .tag, .day *') && node.scrollWidth > node.clientWidth + 1)
              if (!node.matches('.tag')) out.push('cut: ' + node.textContent);
          }
          return [...new Set(out)];
        });
        assert.deepEqual(bad, [], `${look} at ${w} by ${h}`);
      }
    }
  });
  test('The add box is always in reach, and no row sits half hidden behind it', async (t) => {
    for (const [w, h] of sizes) {
      const page = await open(t, crowded(), { w, h, motion: 'no-preference' });
      for (const id of [null, 'invoice', 'long']) {
        if (id) await page.click(`[data-k="t${id}"]`);
        await rest(page);
        const seen = await page.evaluate(() => {
          const list = document.querySelector('[data-list="today"]').getBoundingClientRect(),
            form = document.querySelector('[data-list="today"] .add').getBoundingClientRect(),
            open = document.querySelector('.row.editing')?.getBoundingClientRect();
          const half = [...document.querySelectorAll('[data-list="today"] [data-row]')].filter((row) => {
            const room = form.top - row.getBoundingClientRect().top;
            return room > 0 && room < 37 && getComputedStyle(row).opacity === '1';
          });
          return {
            box: form.bottom <= list.bottom && form.top > list.top,
            half: half.length,
            open: !open || (open.top >= list.top - 1 && open.bottom <= form.top + 1),
          };
        });
        assert.deepEqual(seen, { box: true, half: 0, open: true }, `${id} at ${w} by ${h}`);
      }
    }
  });
  test('Circles, icons and words share their columns', async (t) => {
    const page = await open(t, sample(), { sharp: 2 });
    const middle = (selector) =>
      page.$eval(selector, (node) => {
        const box = node.getBoundingClientRect();
        return Math.round((box.left + box.width / 2) * 2) / 2;
      });
    const left = (selector) =>
      page.$eval(selector, (node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return Math.round((node.matches('input') ? node : range).getBoundingClientRect().left * 2) / 2;
      });
    const circle = await middle('[data-k="cinvoice"] span'),
      text = await left('[data-row="invoice"] .words');
    assert.equal(await middle('[data-list="today"] .plus'), circle);
    assert.equal(await left('[data-k="new-today"]'), text);
    const pin = await page.$eval('.pin svg', (x) => x.getBoundingClientRect().right),
      card = await page.$eval('.row', (x) => x.getBoundingClientRect().right);
    assert.ok(Math.abs(pin - card) <= 2, 'the pin lines up with the cards');
    await go(page, 'goals');
    await page.click('[data-k="tusers"]');
    await rest(page);
    assert.equal(await middle('[data-ring="users"]'), circle);
    assert.equal(await middle('[data-step="post"] .circle span'), circle);
    assert.equal(await left('[data-step="post"] .words'), text);
    assert.equal(await left('[data-k="step-users"]'), text);
  });
  test('Two lists sit side by side when there is room', async (t) => {
    const page = await open(t, sample(), { w: 760, h: 500 });
    const lists = () => page.$$eval('[data-list]', (all) => all.map((x) => x.dataset.list));
    assert.deepEqual(await lists(), ['today', 'week']);
    await go(page, 'goals');
    assert.deepEqual(await lists(), ['someday', 'goals']);
    await page.setViewportSize({ width: 420, height: 500 });
    await rest(page);
    assert.deepEqual(await lists(), ['goals']);
  });
  test('Text stays readable in light and dark', async (t) => {
    for (const scheme of ['light', 'dark']) {
      const page = await open(t, crowded(), { scheme });
      for (const look of ['today', 'edit', 'goals', 'arrange']) {
        if (look === 'edit') await page.click('[data-k="tinvoice"]');
        else await page.click(look === 'arrange' ? '[data-k="arrange"]' : `[data-k="tab-${look}"]`);
        await rest(page);
        const weak = await page.evaluate(() => {
          const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
          const light = (c) =>
            c
              .slice(0, 3)
              .map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
              .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
          const out = [];
          for (const node of document.querySelectorAll('.app *')) {
            if (!node.offsetParent || node.closest('.said, svg')) continue;
            const holder = node.matches('input, textarea');
            if (!holder && ![...node.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
              continue;
            let under = node.closest('[role=tab][aria-selected=true]')
              ? document.querySelector('.tab-mark')
              : node;
            while (under && (parse(getComputedStyle(under).backgroundColor)[3] ?? 1) < 1)
              under = under.parentElement;
            const ink =
              holder && !node.value ? getComputedStyle(node, '::placeholder') : getComputedStyle(node);
            const [a, b] = [light(parse(ink.color)), light(parse(getComputedStyle(under).backgroundColor))];
            const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            if (ratio < 4.5) out.push(`${node.textContent || node.placeholder}: ${ratio.toFixed(2)}`);
          }
          return out;
        });
        assert.deepEqual(weak, [], `${look} in ${scheme}`);
      }
    }
  });
  test('Animations finish and leave nothing behind', async (t) => {
    const page = await open(t, sample(), { motion: 'no-preference', h: 340 });
    await add(page, 'Call Mum tomorrow');
    await page.click('[data-k="cinvoice"]');
    await rest(page);
    await go(page, 'goals');
    await page.click('[data-k="tusers"]');
    await rest(page);
    await page.click('[aria-label="Finish Ask three friends"]');
    await rest(page, 2000);
    await page.click('.editing button:text-is("Goal done")');
    await page.waitForTimeout(500);
    await rest(page, 2500);
    assert.equal(await page.locator('[class^="ghost-"], [inert], .pulse, .spark').count(), 0);
    assert.equal(await page.locator('.won-goal').count(), 1);
  });
});
