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
async function open(
  t,
  tasks,
  { now = '2026-12-27T10:00:00', native = {}, motion = 'reduce', scheme = 'light' } = {},
) {
  const page = await browser.newPage({
    viewport: { width: 410, height: 700 },
    reducedMotion: motion,
    colorScheme: scheme,
  });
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
  assert.equal(await page.locator('.task-details :is(input, textarea)').count(), 0);
  await page.click('.detail-links [data-field=note]');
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
  await page.click('.detail-links [data-field=day]');
  await page.fill('.field-row input', '2027-02-03');
  await page.click('.field-action');
  assert.equal((await saved(page))[0].date, '2027-02-03');
});
test('Overdue Someday tasks surface in Today', async (t) => {
  const page = await open(t, [task('late', null, { dueDate: '2026-12-20' })]);
  assert.deepEqual(await titles(page), ['late']);
  assert.equal(await page.innerText('.overdue'), 'Overdue');
});
test('Creating a category hides nothing; rename, delete and undo keep tasks', async (t) => {
  const page = await open(t, [task('one', '2026-12-27')]);
  assert.ok(!(await page.isVisible('.category-trigger')));
  await page.click('.tasks .more');
  await page.click('.detail-links [data-field=category]');
  await page.fill('.category-choices input', 'Wrok');
  await page.press('.category-choices input', 'Enter');
  assert.deepEqual(await titles(page), ['one']);
  assert.equal((await saved(page))[0].bucket, 'Wrok');
  await page.keyboard.press('Escape');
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
  const page = await open(t, [task('one', '2026-12-27', { bucket: 'Home' })]);
  await page.click('.title');
  await page.keyboard.press('Escape');
  await page.click('.tasks .more');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.task-details').count(), 0);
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
test('Typed days and categories are previewed, applied and refusable', async (t) => {
  const page = await open(t, [], { native: { categories: ['Work'] } });
  await page.fill('#new-task', 'Call Sam tomorrow #work');
  assert.equal(await page.innerText('.capture-preview span'), 'Tomorrow · Work');
  await page.press('#new-task', 'Enter');
  let [first] = await saved(page);
  assert.deepEqual([first.title, first.date, first.bucket], ['Call Sam', '2026-12-28', 'Work']);
  assert.equal(await page.innerText('.status span'), 'Added to Tomorrow.');
  await page.fill('#new-task', 'Plan for tomorrow');
  await page.click('.capture-preview button');
  await page.press('#new-task', 'Enter');
  [first] = await saved(page);
  assert.deepEqual([first.title, first.date], ['Plan for tomorrow', '2026-12-27']);
  await page.fill('#new-task', 'Pay rent due friday');
  await page.press('#new-task', 'Enter');
  [first] = await saved(page);
  assert.deepEqual([first.title, first.date, first.dueDate], ['Pay rent', '2026-12-27', '2027-01-01']);
});
test('Due dates save and clear in place, one detail open at a time', async (t) => {
  const page = await open(t, [task('one', '2026-12-27')]);
  await page.click('.tasks .more');
  await page.click('.detail-links [data-field=note]');
  await page.click('.detail-links [data-field=due]');
  assert.equal(await page.locator('.task-details textarea').count(), 0);
  await page.fill('.field-row input', '2026-12-20');
  assert.equal((await saved(page))[0].dueDate, '2026-12-20');
  assert.equal(await page.innerText('.overdue'), 'Overdue');
  await page.click('.field-action');
  assert.equal((await saved(page))[0].dueDate, null);
});
test('Command–number switches views', async (t) => {
  const page = await open(t, []);
  await page.keyboard.press('Meta+3');
  assert.equal(await page.innerText('h1'), 'Someday');
});

test('First launch goes from a real task to the shortcut to login, and remembers each step', async (t) => {
  const page = await open(t, [], { native: { welcome: 'capture', shortcut: '⌥ Space' } });
  const steps = () => page.evaluate(() => sent.filter((m) => m.type === 'welcome').map((m) => m.step));
  assert.equal(await page.innerText('.empty h2'), 'What’s on your mind?');
  await add(page, 'Buy stamps');
  assert.equal(await page.innerText('.welcome kbd'), '⌥ Space');
  await page.evaluate(() => brainoSetShortcut('⌘J'));
  assert.equal(await page.innerText('.welcome kbd'), '⌘J');
  await page.evaluate(() => brainoSummoned());
  await page.click('.welcome .primary');
  assert.deepEqual(await steps(), ['shortcut', 'login', 'done']);
  assert.ok((await sentTypes(page)).includes('login'));
  assert.ok(!(await page.isVisible('.welcome')));
});
test('The introduction can be skipped, resumes, and never greets existing users', async (t) => {
  let page = await open(t, [], { native: { welcome: 'capture' } });
  await page.click('.skip-welcome');
  assert.equal(await page.innerText('.empty h2'), 'A little breathing room.');
  page = await open(t, [task('one', '2026-12-27')], { native: { welcome: 'login' } });
  assert.match(await page.innerText('.welcome'), /when your Mac starts/);
  page = await open(t, [], { native: { welcome: 'done' } });
  assert.equal(await page.locator('.skip-welcome').count(), 0);
});
test('Pointer actions animate and clean up; keyboard actions are instant', async (t) => {
  const today = () => [task('one', '2026-12-27'), task('two', '2026-12-27')];
  let page = await open(t, today(), { motion: 'no-preference' });
  const unfolding = () =>
    page.evaluate(() => document.querySelector('.task-details').getAnimations().length > 0);
  await page.click('.tasks .more');
  assert.ok(await unfolding());
  await page.click('.move-chips button:text-is("Tomorrow")');
  assert.equal(await page.locator('.row-ghost').count(), 1);
  await page.clock.runFor(1000);
  await page.waitForFunction(() => !document.querySelector('.row-ghost'));
  assert.deepEqual(await titles(page), ['two']);
  await page.focus('.tasks .more');
  await page.keyboard.press('Enter');
  assert.ok(!(await unfolding()));
  page = await open(t, today());
  await page.hover('.task');
  await page.click('.delete-task >> nth=0');
  assert.equal(await page.locator('.row-ghost').count(), 0);
});
test('Clearing Today gathers the brain, then leaves the plain image', async (t) => {
  const page = await open(t, [task('last', '2026-12-27')], { motion: 'no-preference' });
  await page.click('.tasks .check');
  await page.clock.runFor(500);
  assert.equal(await page.locator('.gather i').count(), 64);
  await page.clock.runFor(1000);
  assert.equal(await page.locator('.gather').count(), 0);
  assert.equal(await page.locator('.empty img').count(), 1);
});
test('Text stays readable in light and dark', async (t) => {
  for (const scheme of ['light', 'dark']) {
    const page = await open(t, [task('late', '2026-12-27', { dueDate: '2026-12-20', bucket: 'Home' })], {
      scheme,
      native: { welcome: 'login' },
    });
    await page.click('.tasks .more');
    const failures = await page.evaluate(() => {
      const parse = (c) => c.match(/[\d.]+/g).map(Number);
      const luminance = ([r, g, b]) =>
        [r, g, b]
          .map((v) => ((v /= 255) <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const background = (node) => {
        const layers = [];
        for (let n = node; n; n = n.parentElement) {
          const [r, g, b, a = 1] = parse(getComputedStyle(n).backgroundColor);
          layers.push([r, g, b, a]);
          if (a === 1) break;
        }
        return layers
          .reverse()
          .reduce((under, [r, g, b, a]) => under.map((u, i) => u * (1 - a) + [r, g, b][i] * a), [0, 0, 0]);
      };
      const selector =
        'h1, .title, .meta, .overdue, .move-chips button, .detail-links button, .welcome p, .welcome button, footer span, .shortcut kbd, .count';
      return [...document.querySelectorAll(selector)]
        .filter((n) => n.offsetParent && n.textContent + (n.value || ''))
        .map((n) => {
          const [a, b] = [luminance(parse(getComputedStyle(n).color)), luminance(background(n))].sort(
            (x, y) => y - x,
          );
          return [n.className || n.tagName, (a + 0.05) / (b + 0.05)];
        })
        .filter(([, ratio]) => ratio < 4.5);
    });
    assert.deepEqual(failures, [], scheme);
  }
});
test('The first screen never scrolls, even in a short window', async (t) => {
  const page = await open(t, [], { native: { welcome: 'capture' } });
  await page.setViewportSize({ width: 410, height: 420 });
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.querySelector('.tasks')).overflowY),
    'visible',
  );
});
const focused = (page) =>
  page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.id);
test('Arrows, Space, Return, Delete and Undo work the list from the keyboard', async (t) => {
  const page = await open(t, [
    task('one', '2026-12-27'),
    task('two', '2026-12-27'),
    task('three', '2026-12-27'),
  ]);
  await page.focus('#new-task');
  await page.keyboard.press('ArrowUp');
  assert.equal(await focused(page), 'Complete three');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  assert.deepEqual(await titles(page), ['one', 'three']);
  assert.equal(await focused(page), 'Complete three');
  await page.keyboard.press('Backspace');
  assert.deepEqual(await titles(page), ['one']);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await titles(page), ['one', 'three']);
  await page.focus('.tasks .check');
  await page.keyboard.press('Enter');
  assert.equal(await focused(page), 'Task title for one');
});
test('Finishing a task never takes focus from what is being typed', async (t) => {
  const page = await open(t, [task('one', '2026-12-27'), task('two', '2026-12-27')], {
    motion: 'no-preference',
  });
  await page.click('.tasks .check');
  await page.click('.title >> nth=1');
  await page.keyboard.press('End');
  await page.keyboard.type(' more');
  await page.clock.runFor(700);
  await page.keyboard.type(' words');
  assert.deepEqual(await titles(page), ['two more words']);
});
test('The list asks for the height it needs and respects a dragged window', async (t) => {
  const many = Array.from({ length: 7 }, (_, i) => task('t' + i, '2026-12-27'));
  const page = await open(t, many);
  const asked = () => page.evaluate(() => sent.filter((m) => m.type === 'layout'));
  const overflow = () =>
    page.evaluate(() => {
      const list = document.querySelector('.tasks');
      return list.scrollHeight - list.clientHeight;
    });
  // The browser reports a resize on its next real frame, so keep the clock moving until it lands.
  const until = async (check) => {
    for (let i = 0; i < 40; i++) {
      await page.clock.runFor(50);
      if (await check()) return true;
      await new Promise((done) => setTimeout(done, 25));
    }
    return false;
  };
  assert.ok(await until(async () => (await asked()).length));
  await page.setViewportSize({ width: 410, height: Math.ceil((await asked()).at(-1).height) });
  assert.ok(await until(async () => (await overflow()) <= 1));
  const count = (await asked()).length;
  await page.setViewportSize({ width: 410, height: 420 });
  assert.ok(await until(async () => (await overflow()) > 1));
  assert.equal((await asked()).length, count);
  assert.ok(
    await page.evaluate(
      () => document.querySelector('.capture').getBoundingClientRect().bottom < innerHeight,
    ),
  );
});
test('Icons and words line up in columns, measured on the drawing itself', async (t) => {
  const page = await open(t, [task('one', '2026-12-27')]);
  const box = (selector) =>
    page.evaluate((s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return { left: r.left, middle: Math.round((r.left + r.width / 2) * 10) / 10 };
    }, selector);
  assert.equal((await box('.tasks .check')).middle, (await box('.capture button svg')).middle);
  assert.equal((await box('.tasks .title')).left, (await box('#new-task')).left);
  const column = (await box('.tasks .more svg')).middle;
  assert.equal((await box('.capture-options svg')).middle, column);
  assert.equal((await box('.pin svg')).middle, column);
  const right = (selector) =>
    page.evaluate((s) => document.querySelector(s).getBoundingClientRect().right, selector);
  assert.equal(await right('.tasks .task'), await right('.capture'));
  await page.click('nav button[data-view="This week"]');
  assert.equal(await right('.week-day'), await right('.count'));
});
test('A click glides the window to its new height without overshooting; keys are instant', async (t) => {
  const page = await open(t, [task('one', '2026-12-27'), task('two', '2026-12-27')], {
    motion: 'no-preference',
  });
  await page.clock.runFor(500);
  const heights = () =>
    page.evaluate(() =>
      sent
        .splice(0)
        .filter((m) => m.type === 'layout')
        .map((m) => m.height),
    );
  await heights();
  await page.click('nav button[data-view="This week"]');
  await page.clock.runFor(600);
  const glided = await heights();
  assert.ok(glided.length > 4);
  const last = glided.at(-1);
  assert.ok(glided.every((h, i) => !i || Math.abs(last - h) <= Math.abs(last - glided[i - 1])));
  await page.clock.runFor(1000);
  await page.keyboard.press('Control+1');
  await page.clock.runFor(600);
  assert.equal((await heights()).length, 1);
});
test('Nothing overflows and the footer stays at the bottom, from the smallest window to a large one', async (t) => {
  const many = Array.from({ length: 12 }, (_, i) =>
    task(
      i % 3 ? 'Task ' + i : 'https://example.com/a-very-long-address-without-any-breaks-in-it-at-all',
      '2026-12-27',
      {
        bucket: i % 2 ? 'Home' : '',
        notes: i % 4 ? '' : 'A note',
      },
    ),
  );
  many.push(task('done', '2026-12-27', { completed: true, completedAt: '2026-12-27T09:00:00' }));
  const states = {
    empty: [[], async () => {}],
    list: [many, async () => {}],
    week: [many, (page) => page.click('nav button[data-view="This week"]')],
    panel: [many, (page) => page.click('.tasks .more >> nth=8')],
    options: [many, (page) => page.click('.capture-options')],
    menu: [many, (page) => page.click('.category-trigger')],
    undo: [many, (page) => page.click('.tasks .check')],
    completed: [many, (page) => page.click('.disclosure')],
  };
  for (const [name, [tasks, act]] of Object.entries(states)) {
    const page = await open(t, structuredClone(tasks));
    await act(page);
    for (const [width, height] of [
      [410, 340],
      [410, 720],
      [900, 900],
    ]) {
      await page.setViewportSize({ width, height });
      for (let i = 0; i < 4; i++) {
        await page.clock.runFor(50);
        await new Promise((done) => setTimeout(done, 25));
      }
      const result = await page.evaluate(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const row = document.querySelector('.tasks .task-details')?.getBoundingClientRect();
        return {
          sideways: document.documentElement.scrollWidth - innerWidth,
          footer: Math.round(innerHeight - box('footer').bottom),
          shortcut: Math.round(innerWidth - box('.shortcut kbd').right),
          page: document.documentElement.scrollHeight - innerHeight,
          panelSeen: !row || row.top < innerHeight,
        };
      });
      const where = `${name} at ${width}x${height}`;
      assert.ok(result.sideways <= 0, where + ' scrolls sideways');
      assert.equal(result.footer, 0, where + ' footer');
      assert.equal(result.shortcut, 18, where + ' shortcut');
      assert.ok(result.panelSeen, where + ' panel');
      if (['list', 'week', 'undo'].includes(name))
        assert.ok(result.page <= 0, where + ' page scrolls ' + result.page);
    }
  }
});
test('A list that is cut off always fades, including after a panel opens', async (t) => {
  const many = Array.from({ length: 14 }, (_, i) => task('t' + i, '2026-12-27'));
  const page = await open(t, many);
  const cut = () =>
    page.evaluate(() => {
      const list = document.querySelector('.tasks');
      return list.scrollHeight - list.clientHeight > 4;
    });
  await page.click('.tasks .more');
  await page.clock.runFor(300);
  assert.ok(await cut());
  assert.ok(await page.locator('.tasks.fades').count());
  await page.evaluate(() => (document.querySelector('.tasks').scrollTop = 9999));
  await page.waitForFunction(() => !document.querySelector('.tasks.fades'));
});
test('Opening a detail grows the window, or fades the list when it cannot', async (t) => {
  const page = await open(t, [task('one', '2026-12-27', { bucket: 'Home' }), task('two', '2026-12-27')]);
  await page.click('.tasks .more');
  await page.clock.runFor(300);
  const last = () => page.evaluate(() => sent.filter((m) => m.type === 'layout').at(-1).height);
  const before = await last();
  await page.click('[data-field=category]');
  for (let i = 0; i < 20 && (await last()) === before; i++) {
    await new Promise((done) => setTimeout(done, 25));
    await page.clock.runFor(50);
  }
  assert.ok((await last()) > before + 20);
});
test('Each view opens at the top', async (t) => {
  const many = Array.from({ length: 30 }, (_, i) => task('t' + i, i % 2 ? '2026-12-27' : null));
  const page = await open(t, many);
  const top = () => page.evaluate(() => document.querySelector('.tasks').scrollTop);
  await page.evaluate(() => (document.querySelector('.tasks').scrollTop = 200));
  assert.ok((await top()) > 0);
  await page.click('nav button[data-view="Someday"]');
  assert.equal(await top(), 0);
});
