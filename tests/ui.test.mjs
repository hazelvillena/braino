// Exercises the bundled Mac interface in Chromium with a stand-in for the native bridge.
// Run: python3 scripts/bundle_ui.py && node --test tests/ui.test.mjs (needs Playwright)
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const page_url = new URL('../Braino.app/Contents/Resources/UI/index.html', import.meta.url).href;
let browser;
before(async () => (browser = await chromium.launch()));
after(() => browser.close());

let nextId = 0;
const task = (title, date, extra = {}) => ({
  id: `t${++nextId}`,
  title,
  notes: '',
  date,
  dueDate: null,
  bucket: '',
  completed: false,
  completedAt: null,
  ...extra,
});
async function open(t, tasks, { now = '2026-12-27T10:00:00', native = {} } = {}) {
  const page = await browser.newPage({ viewport: { width: 410, height: 700 }, reducedMotion: 'reduce' });
  t.after(() => page.close());
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('requestfailed', (r) => page.problems.push(r.url()));
  await page.clock.install({ time: new Date(now) });
  await page.addInitScript(
    ([tasks, native]) => {
      window.sent = [];
      window.webkit = { messageHandlers: { braino: { postMessage: (m) => sent.push(structuredClone(m)) } } };
      window.brainoNativeData = {
        tasks,
        categories: [],
        floating: false,
        readOnly: false,
        error: '',
        ...native,
      };
    },
    [tasks, native],
  );
  await page.goto(page_url);
  await page.clock.runFor(200);
  return page;
}
const titles = (page) => page.$$eval('.tasks .title', (els) => els.map((e) => e.value));
const view = async (page, name) => {
  await page.click(`nav button[data-view="${name}"]`);
  await page.clock.runFor(100);
};
const add = async (page, title) => {
  await page.fill('#new-task', title);
  await page.press('#new-task', 'Enter');
};
const saved = (page) => page.evaluate(() => sent.filter((m) => m.type === 'save').at(-1).tasks);
const sentTypes = (page) => page.evaluate(() => sent.map((m) => m.type));

test('First run loads every asset', async (t) => {
  const page = await open(t, []);
  assert.ok(await page.$eval('.empty img', (i) => i.naturalWidth > 0));
  assert.deepEqual(page.problems, []);
});
test('Today catches up after midnight, both on its own and when summoned', async (t) => {
  for (const summon of [false, true]) {
    const page = await open(t, [task('tomorrow', '2026-12-23')], { now: '2026-12-22T23:59:00' });
    assert.deepEqual(await titles(page), []);
    if (summon) {
      await page.clock.setFixedTime(new Date('2026-12-23T08:00:00'));
      await page.evaluate(() => brainoFocusCapture());
    } else await page.clock.runFor(120000);
    assert.deepEqual(await titles(page), ['tomorrow']);
  }
});
test('Midnight never interrupts an edit', async (t) => {
  const page = await open(t, [task('editing', '2026-12-22')], { now: '2026-12-22T23:59:00' });
  await page.click('.title');
  await page.clock.runFor(120000);
  assert.equal(await page.evaluate(() => document.activeElement.value), 'editing');
});
test('A chosen category applies to one task only', async (t) => {
  const page = await open(t, [], { native: { categories: ['Work'] } });
  await page.click('.capture-options');
  await page.selectOption('#capture-category', 'Work');
  await add(page, 'first');
  await add(page, 'second');
  assert.deepEqual(
    (await saved(page)).map((t) => t.bucket),
    ['', 'Work'],
  );
});
test('Undo says what it will undo', async (t) => {
  const page = await open(t, [task('one', '2026-12-27')]);
  await page.hover('.task');
  await page.click('.delete-task');
  await add(page, 'two');
  assert.equal(await page.innerText('.status button'), 'Undo delete');
  await page.click('.status button');
  assert.deepEqual((await titles(page)).sort(), ['one', 'two']);
});
test('Returning to the window keeps an edit; the shortcut goes to capture', async (t) => {
  const page = await open(t, [task('one', '2026-12-27')]);
  const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.className);
  await page.click('.title');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.match(await active(), /inline-title/);
  await page.evaluate(() => brainoFocusCapture());
  assert.equal(await active(), 'new-task');
});
test('Move to reaches every plan, keeps typed notes, and can be undone', async (t) => {
  const page = await open(t, [task('stale', '2026-12-15')]);
  const moveTo = async (name) => {
    await page.click('.tasks .more');
    await page.click(`.move-chips button:text-is("${name}")`);
  };
  await page.click('.tasks .more');
  await page.fill('.task-details textarea', 'typed first');
  await page.click('.move-chips button:text-is("Tomorrow")');
  let [moved] = await saved(page);
  assert.equal(moved.date, '2026-12-28');
  assert.equal(moved.notes, 'typed first');
  await view(page, 'This week');
  assert.deepEqual(await page.$$eval('.is-later .title', (e) => e.map((x) => x.value)), ['stale']);
  await moveTo('Someday');
  assert.equal((await saved(page))[0].date, null);
  await view(page, 'Someday');
  await moveTo('Today');
  assert.equal((await saved(page))[0].date, '2026-12-27');
  await page.click('.status button');
  assert.equal((await saved(page))[0].date, null);
  await page.click('.tasks .more');
  await page.fill('.move-date input', '2027-02-03');
  await page.click('.move-other button');
  assert.equal((await saved(page))[0].date, '2027-02-03');
});
test('Overdue Someday tasks surface in Today', async (t) => {
  const page = await open(t, [task('late', null, { dueDate: '2026-12-20' })]);
  assert.deepEqual(await titles(page), ['late']);
  assert.equal(await page.innerText('.overdue'), 'Overdue');
});
test('Creating a category hides nothing; rename, delete and undo keep tasks', async (t) => {
  const page = await open(t, [task('one', '2026-12-27')]);
  await page.click('.category-trigger');
  await page.click('.category-menu button:last-child');
  await page.fill('.new-category input', 'Wrok');
  await page.press('.new-category input', 'Enter');
  assert.deepEqual(await titles(page), ['one']);
  await page.click('.tasks .more');
  await page.fill('.detail-grid input[list]', 'wrok');
  await page.click('.save-edit');
  assert.equal((await saved(page))[0].bucket, 'Wrok');
  await page.click('.category-trigger');
  await page.click('.category-menu button:last-child');
  await page.fill('.category-manager input', 'Work');
  await page.click('.category-manager button[type=submit]');
  assert.equal((await saved(page))[0].bucket, 'Work');
  await page.click('.delete-category');
  assert.equal((await saved(page))[0].bucket, '');
  await page.click('.status button');
  assert.equal((await saved(page))[0].bucket, 'Work');
  assert.deepEqual(await page.evaluate(() => sent.filter((m) => m.type === 'categories').at(-1).categories), [
    'Work',
  ]);
});
test('Escape closes what is open before hiding the window', async (t) => {
  const page = await open(t, [task('one', '2026-12-27')]);
  await page.click('.title');
  await page.keyboard.press('Escape');
  await page.click('.capture-options');
  await page.keyboard.press('Escape');
  await page.click('.category-trigger');
  await page.keyboard.press('Escape');
  assert.ok(!(await sentTypes(page)).includes('hide'));
  await page.keyboard.press('Escape');
  assert.ok((await sentTypes(page)).includes('hide'));
});
test('The shortcut label is live and opens settings; problems stay on screen', async (t) => {
  const page = await open(t, [], { native: { shortcut: '⌥ Space' } });
  assert.equal(await page.innerText('.shortcut'), '⌥ Space');
  await page.click('.shortcut');
  assert.ok((await sentTypes(page)).includes('settings'));
  await page.evaluate(() => brainoSaveFailed('Shortcut unavailable.'));
  await page.clock.runFor(20000);
  assert.equal(await page.innerText('.status span'), 'Shortcut unavailable.');
});
