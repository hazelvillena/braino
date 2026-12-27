// Renders the media kit from the real interface.
// Run: python3 scripts/bundle_ui.py && node docs/portfolio/source/render.mjs [names…]
// Needs Playwright and ffmpeg.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = fileURLToPath(new URL('../assets/', import.meta.url));
const FPS = 60;
const shapes = {
  wide: [1440, 900, 2],
  tall: [540, 675, 2],
  social: [1280, 640, 1],
  demo: [1440, 900, 4 / 3],
  loop: [1200, 900, 1],
};
const browser = await chromium.launch();

async function open(scene, shape, motion) {
  const [width, height, deviceScaleFactor] = shapes[shape];
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor,
    reducedMotion: motion ? 'no-preference' : 'reduce',
    colorScheme: 'light',
  });
  page.on('pageerror', (e) => console.error(scene, e.message));
  await page.clock.install({ time: new Date('2027-01-11T09:41:00') });
  await page.addInitScript(() => {
    if (window.top === window) return;
    window.webkit = {
      messageHandlers: {
        braino: { postMessage: (m) => m.type === 'layout' && parent.postMessage({ height: m.height }, '*') },
      },
    };
    window.brainoNativeData = {
      floating: false,
      readOnly: false,
      error: '',
      shortcut: '⌃ Space',
      welcome: 'done',
      ...JSON.parse(window.name),
    };
  });
  await page.goto(new URL(`stage.html#${scene}/${shape}`, import.meta.url).href);
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  await page.clock.runFor(600);
  await page.waitForTimeout(200);
  await page.clock.runFor(600);
  const app = async (id) => (await page.$(`#${id} iframe`)).contentFrame();
  return { page, app };
}

const before = {
  async views({ app }) {
    await (await app('b')).click('nav button[data-view="This week"]');
    await (await app('c')).click('nav button[data-view="Someday"]');
  },
  async edit({ page, app }, shape) {
    const ui = await app('a');
    await ui.click('.tasks .more >> nth=1');
    await page.clock.runFor(400);
    await ui.click('[data-field=category]');
    await page.clock.runFor(400);
    if (shape !== 'wide') return;
    const at = async (s) => await (await ui.$(s)).boundingBox();
    const chips = await at('.move-chips'),
      field = await at('[data-field=category]');
    await page.evaluate(
      ([a, b]) => {
        const row = (y, t, d) =>
          `<div class="note" style="left:88px;top:${y - 18}px;width:380px"><b>${t}</b><span>${d}</span></div>`;
        document.getElementById('notes').innerHTML =
          row(a, 'Move it', 'Today, tomorrow or whenever') +
          row(b, 'Add a detail', 'One at a time, only if you need it') +
          `<svg class="lines"><path d="M480 ${a} H748"/><path d="M480 ${b} H748"/></svg>`;
      },
      [chips.y + chips.height / 2, field.y + field.height / 2 + 34],
    );
  },
};

async function still(scene, shape, file) {
  const s = await open(scene, shape);
  await before[scene]?.(s, shape);
  for (let i = 0; i < 6; i++) {
    await s.page.clock.runFor(200);
    await s.page.waitForTimeout(40);
  }
  await s.page.mouse.move(2, 2);
  await s.page.evaluate(() => scrollTo(0, 0));
  if (scene !== 'dark') await s.page.screenshot({ path: `${out}${file}.png` });
  else {
    // An iframe follows the page's colour scheme, so the two halves are shot one at a time.
    const half = shape === 'wide' ? { x: 0, y: 0, width: 720, height: 900 } : null;
    const light = half && (await s.page.screenshot({ clip: half }));
    await s.page.emulateMedia({ colorScheme: 'dark' });
    await s.page.clock.runFor(500);
    if (!half) await s.page.screenshot({ path: `${out}${file}.png` });
    else {
      await s.page.evaluate(
        (src) =>
          new Promise((done) => {
            const img = Object.assign(new Image(), { onload: done, src });
            img.style.cssText = 'position:absolute;left:0;top:0;width:720px;height:900px;z-index:9';
            document.body.append(img);
          }),
        'data:image/png;base64,' + light.toString('base64'),
      );
      await s.page.screenshot({ path: `${out}${file}.png` });
    }
  }
  await s.page.close();
  console.log(file);
}

// Moves every CSS and Web Animation by the same clock as the scripts, so each frame is exact.
const settle = () => {
  const seen = (window.kitSeen ??= new Map()),
    now = performance.now();
  for (const a of document.getAnimations()) {
    if (a.playState === 'finished') continue;
    if (!seen.has(a)) {
      seen.set(a, now);
      a.pause();
    }
    const t = now - seen.get(a),
      end = a.effect.getComputedTiming().endTime;
    if (t >= end) a.finish();
    else a.currentTime = t;
  }
};
async function film(scene, shape, file, script) {
  const s = await open(scene === 'demo-tall' ? 'demo' : scene, shape, true),
    { page } = s;
  const ff = spawn(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-c:v',
      'mjpeg',
      '-r',
      FPS,
      '-i',
      '-',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      `${out}${file}.mp4`,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  let frames = 0;
  const frame = async () => {
    await page.clock.runFor(frames % 3 === 2 ? 16 : 17);
    await Promise.all(page.frames().map((f) => f.evaluate(settle)));
    const shot = await page.screenshot({ type: 'jpeg', quality: 96 });
    if (!ff.stdin.write(shot)) await once(ff.stdin, 'drain');
    frames++;
  };
  const wait = async (ms) => {
    for (let i = Math.round((ms * FPS) / 1000); i > 0; i--) await frame();
  };
  // An eased step from 0 to 1, one call per frame.
  const tween = async (ms, step, ease = (t) => 1 - (1 - t) ** 3) => {
    const count = Math.round((ms * FPS) / 1000);
    for (let i = 1; i <= count; i++) {
      await step(ease(i / count));
      await frame();
    }
  };
  let at = [1080, 820];
  const place = async (x, y) => {
    at = [x, y];
    await page.mouse.move(x, y);
    await page.evaluate(
      ([x, y]) => (document.querySelector('.cursor').style.transform = `translate(${x - 3}px,${y - 2}px)`),
      [x, y],
    );
  };
  const point = async (ui, selector, ms = 600) => {
    const b = await (await ui.$(selector)).boundingBox(),
      [x, y] = at,
      to = [b.x + b.width / 2, b.y + b.height / 2];
    await tween(
      ms,
      (t) => place(x + (to[0] - x) * t, y + (to[1] - y) * t),
      (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
    );
  };
  const click = async (ui, selector, ms) => {
    await point(ui, selector, ms);
    await wait(80);
    await page.mouse.down();
    await wait(80);
    await page.mouse.up();
  };
  if (await page.$('.cursor')) await place(...at);
  let first;
  await script({
    ...s,
    wait,
    tween,
    click,
    point,
    place,
    start: async () => (first = await page.screenshot({ type: 'jpeg', quality: 96 })),
  });
  // Fade back to the opening frame, so the loop has no jump.
  await page.evaluate(
    (src) =>
      new Promise((done) =>
        document.body.append(Object.assign(new Image(), { id: 'first', onload: done, src })),
      ),
    'data:image/jpeg;base64,' + first.toString('base64'),
  );
  await tween(
    300,
    (t) => page.evaluate((t) => (document.getElementById('first').style.opacity = t), t),
    (t) => t,
  );
  ff.stdin.end();
  await once(ff, 'close');
  await page.close();
  console.log(file, (frames / FPS).toFixed(1) + 's');
}

const films = {
  move: [
    'loop',
    'loop-move',
    async ({ app, start, wait, click, place, tween }) => {
      const ui = await app('a');
      await start();
      await wait(300);
      await click(ui, '.tasks .more >> nth=1', 700);
      await wait(500);
      await click(ui, '.move-chips button >> nth=1', 600);
      await wait(500);
      await tween(500, (t) => place(700 + 380 * t, 500 + 320 * t));
      await wait(500);
    },
  ],
  finish: [
    'loop',
    'loop-finish',
    async ({ app, start, wait, click, place, tween }) => {
      const ui = await app('a');
      await start();
      await wait(400);
      await click(ui, '.tasks .check', 800);
      await wait(300);
      await tween(500, (t) => place(300 + 780 * t, 400 + 420 * t));
      await wait(1900);
    },
  ],
  switch: [
    'loop',
    'loop-views',
    async ({ app, start, wait, click, place, tween }) => {
      const ui = await app('a');
      await start();
      await wait(200);
      await click(ui, 'nav button[data-view="This week"]', 700);
      await wait(800);
      await click(ui, 'nav button[data-view="Someday"]', 400);
      await wait(700);
      await click(ui, 'nav button[data-view="Today"]', 400);
      await wait(250);
      await tween(400, (t) => place(400 + 680 * t, 180 + 640 * t));
    },
  ],
  demo: ['demo', 'demo-wide', demo],
  'demo-tall': ['tall', 'demo-tall', demo],
};
async function demo({ page, app, start, wait, tween }) {
  const ui = await app('a');
  const show = (t) =>
    page.evaluate((t) => {
      const m = document.getElementById('a');
      m.style.opacity = t;
      m.style.transform = `translateY(${(1 - t) * 14}px) scale(${0.97 + 0.03 * t})`;
    }, t);
  const press = async (then) => {
    const set = (t) =>
      page.evaluate(
        (t) =>
          document.querySelectorAll('#keys .key').forEach((k) => {
            k.style.transform = `translateY(${t * 4}px)`;
            k.style.boxShadow = `0 0 0 1px #0001, 0 ${5 - 4 * t}px 0 #d3d1c3, 0 ${14 - 8 * t}px ${26 - 12 * t}px #26291c26`;
            k.style.background = t > 0.5 ? '#f5d928' : '#fff';
          }),
        t,
      );
    await tween(100, set);
    await then();
    await tween(160, (t) => set(1 - t));
  };
  const fade = (t) => page.evaluate((t) => (document.getElementById('keys').style.opacity = t), t);
  const type = (text) =>
    page.evaluate(
      (text) => (document.getElementById('typing').innerHTML = text + '<span class="caret"></span>'),
      text,
    );
  await show(0);
  await fade(0);
  await type('Pack light, and');
  await start();
  const line = ' leave the second day free.';
  await wait(300);
  for (let i = 1; i <= 6; i++) {
    await type('Pack light, and' + line.slice(0, i));
    await wait(70);
  }
  await tween(250, fade);
  await wait(250);
  await press(() => tween(200, show));
  await ui.focus('#new-task');
  await tween(200, (t) => fade(1 - t));
  await wait(250);
  const words = 'Call Sam #work';
  for (const c of words) {
    await ui.type('#new-task', c);
    await wait(c === ' ' ? 110 : 62);
  }
  await wait(700);
  await ui.press('#new-task', 'Enter');
  await wait(1200);
  await tween(200, fade);
  await press(() => tween(170, (t) => show(1 - t)));
  await tween(200, (t) => fade(1 - t));
  for (let i = 7; i <= line.length; i++) {
    await type('Pack light, and' + line.slice(0, i));
    await wait(55);
  }
  await wait(900);
}

await mkdir(out, { recursive: true });
const boards = ['hero', 'loop', 'sentence', 'views', 'edit', 'dark', 'local'];
const only = process.argv.slice(2),
  wanted = (n) => !only.length || only.includes(n);
const jobs = [
  ...boards
    .filter(wanted)
    .flatMap((b) => [() => still(b, 'wide', `${b}-wide`), () => still(b, 'tall', `${b}-tall`)]),
  ...(wanted('social') ? [() => still('social', 'social', 'social-preview')] : []),
  ...Object.entries(films)
    .filter(([n]) => wanted('film-' + n))
    .map(
      ([scene, [shape, file, script]]) =>
        () =>
          film(scene, shape, file, script),
    ),
];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (jobs.length) await jobs.shift()();
  }),
);
await browser.close();
