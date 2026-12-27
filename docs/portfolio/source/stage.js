// Lays out one scene. The scene and shape come from the hash, such as #hero/wide.
{
  const [name, shape] = location.hash.slice(1).split('/');
  const tall = shape === 'tall';
  document.body.className = `${name} ${shape}`;
  const today = '2027-01-11'; // A Monday; the renderer fixes the clock to it.
  let n = 0;
  const task = (title, date = today, more = {}) => ({
    id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    title,
    notes: '',
    date,
    dueDate: null,
    bucket: '',
    completed: false,
    completedAt: null,
    ...more,
  });
  const day = [
    task('Send the invoice', today, { bucket: 'Work' }),
    task('Call the dentist'),
    task('Water the plants', today, { bucket: 'Home' }),
    task('Renew passport', null, { dueDate: '2027-01-08', bucket: 'Admin' }),
  ];
  const week = [
    ...day.slice(0, 2),
    task('Book train tickets', '2027-01-12', { bucket: 'Travel' }),
    task('Return library books', '2027-01-13'),
  ];
  const someday = [
    task('Learn to make pasta', null),
    task('Visit the lighthouse', null, { bucket: 'Travel' }),
    task('Frame the old photos', null, { bucket: 'Home' }),
    task('Try film photography', null),
  ];
  // x, y are the window's top left corner; s is its scale.
  const mac = (id, x, y, s, tasks, dark) => {
    const data = JSON.stringify({ tasks, categories: ['Work', 'Home', 'Admin', 'Travel'] }).replaceAll(
      '"',
      '&quot;',
    );
    return `<div class="mac ${dark ? 'dark' : ''}" id="${id}" style="left:${x}px;top:${y}px"><div style="transform:scale(${s})"><header><i></i><i></i><i></i></header><iframe name="${data}" src="../../../Braino.app/Contents/Resources/UI/index.html" height="430"></iframe></div></div>`;
  };
  const brand = '<div class="brand"><img src="../../../Assets/BrainoGlyph.png" />braino</div>';
  const copy = (title, text, logo = '') =>
    `<div class="copy">${logo}<h1>${title}</h1>${text ? `<p>${text}</p>` : ''}</div>`;
  const keys = (x, y) =>
    `<div class="at keys" style="left:${x}px;top:${y}px"><span class="key">control</span><span class="key">Space</span></div>`;
  const note = (x, y, title, text, more = '') =>
    `<div class="note" style="left:${x}px;top:${y}px;${more}"><b>${title}</b><span>${text}</span></div>`;
  const lines = (...d) => `<svg class="lines">${d.map((p) => `<path d="${p}"/>`).join('')}</svg>`;

  const scenes = {
    hero: () =>
      tall
        ? copy('One shortcut.<br>Start typing.', 'A tiny Mac app for small tasks.', brand) +
          mac('a', 65, 292, 1, day)
        : copy('One shortcut.<br>Start typing.', 'A tiny Mac app for small tasks.', brand) +
          mac('a', 730, 84, 1.5, day),
    loop: () => {
      document.body.classList.add('yellow');
      return tall
        ? copy('There and back.', 'Press, type, press. Then carry on.') +
            lines('M70 205 V240 C70 300 255 260 255 325 V560 C255 625 70 580 70 640 V675') +
            note(92, 194, 'What you’re doing', '') +
            keys(255, 318) +
            note(385, 304, 'Open', '') +
            `<div class="at slip" style="left:255px;top:438px"><i></i>Send the invoice</div>` +
            note(385, 425, 'Type,<br>Return', '') +
            keys(255, 558) +
            note(385, 544, 'Hide', '') +
            note(92, 632, 'Back to it', '')
        : copy('There and back.', 'Press, type, press. Then carry on where you left off.') +
            lines('M0 400 H300 C430 400 390 700 540 700 H900 C1050 700 1010 400 1140 400 H1440') +
            note(88, 340, 'What you’re doing', '') +
            note(1130, 340, 'Back to it', '', 'width:222px;text-align:right') +
            keys(395, 550) +
            note(140, 532, 'Open', '', 'width:120px;text-align:right') +
            `<div class="at slip" style="left:720px;top:700px"><i></i>Send the invoice</div>` +
            note(
              500,
              768,
              'Type it, press Return',
              'Saved. Details can wait.',
              'width:440px;text-align:center',
            ) +
            keys(1045, 550) +
            note(1180, 532, 'Hide', '');
    },
    sentence: () => {
      const words = tall ? 34 : 76;
      return (
        copy('Write it how<br>you’d say it.', tall ? '' : 'Braino picks out the day and the category.') +
        `<div class="say" style="position:absolute;left:0;right:0;top:${tall ? 215 : 405}px;text-align:center;font:700 ${words}px/1 'Inter Display',Inter;letter-spacing:-.04em"><span>Call Sam</span> <span style="background:var(--yellow);border-radius:.18em;padding:0 .12em">tomorrow</span> <span style="background:#dfe6cf;border-radius:.18em;padding:0 .12em">#work</span></div><svg class="lines" id="links"></svg>` +
        `<div id="card" style="position:absolute;left:50%;top:${tall ? 385 : 625}px;transform:translateX(-50%);width:${tall ? 460 : 1040}px;background:#fff;border-radius:${tall ? 20 : 32}px;box-shadow:0 24px 60px #26291c1f;padding:${tall ? '26px 26px' : '42px 48px'};display:grid;grid-template-columns:repeat(3,1fr);gap:12px"></div>` +
        (tall
          ? `<p style="position:absolute;left:40px;right:40px;top:555px;color:var(--muted);font-size:20px;text-wrap:balance">Meant the words literally? Choose “Keep as text”.</p>`
          : '')
      );
    },
    views: () =>
      tall
        ? copy('Now, soon,<br>or someday.', '') +
          mac('c', 188, 182, 0.8, someday) +
          mac('b', 106, 276, 0.8, week) +
          mac('a', 24, 370, 0.8, day)
        : copy('Now, soon, or someday.', 'Three views, and nothing else to set up.') +
          mac('a', 88, 330, 1, day) +
          mac('b', 515, 330, 1, week) +
          mac('c', 942, 330, 1, someday),
    edit: () => {
      document.body.classList.add('yellow');
      return tall
        ? copy('Change your<br>mind in one tap.', '') + mac('a', 44, 205, 1.1, day.slice(0, 3))
        : copy('Change your<br>mind in<br>one tap.', '') +
            mac('a', 676, 70, 1.65, day.slice(0, 3)) +
            `<div id="notes"></div>`;
    },
    dark: () => {
      document.body.classList.add('night');
      return tall
        ? copy('Easy on<br>late nights.', 'Dark mode follows your Mac.') + mac('a', 65, 265, 1, day, true)
        : `<div style="position:absolute;inset:0 50% 0 0;background:var(--ground)"></div>` +
            `<div class="copy" style="color:var(--ink)"><h1 style="font-size:72px">Day</h1></div><div class="copy" style="left:811px"><h1 style="font-size:72px">Night</h1></div>` +
            mac('a', 88, 200, 1.3, day) +
            mac('b', 811, 200, 1.3, day, true);
    },
    local: () => {
      const box = (x, y, w, h, title, text, style = '') =>
        `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${tall ? 16 : 24}px;background:#fff;padding:${tall ? '14px 18px' : '28px 30px'};${style}"><div class="note" style="position:static"><b>${title}</b><span>${text}</span></div></div>`;
      const ends =
        '<defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1 8 5 1 9" style="stroke-width:1.8"/></marker></defs>';
      const arrow = (d, both) =>
        `<path d="${d}" marker-end="url(#tip)" ${both ? 'marker-start="url(#tip)"' : ''}/>`;
      const label = (x, y, t) =>
        `<div class="at" style="left:${x}px;top:${y}px;font-size:${tall ? 15 : 19}px;white-space:nowrap;color:var(--muted)">${t}</div>`;
      const frame = (x, y, w, h) =>
        `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border:2.5px solid var(--ink);border-radius:${tall ? 26 : 40}px"></div><div style="position:absolute;left:${x + (tall ? 24 : 40)}px;top:${y - (tall ? 14 : 18)}px;background:var(--ground);padding:0 12px;font-weight:700;font-size:${tall ? 19 : 25}px">Your Mac</div>`;
      return tall
        ? copy('Your tasks stay<br>on your Mac.', '') +
            frame(40, 210, 460, 396) +
            box(70, 240, 400, 80, 'Interface', 'What you see and click') +
            box(70, 370, 400, 80, 'Mac app', 'Window, shortcut and menu bar') +
            box(
              70,
              500,
              400,
              80,
              'Two plain files',
              'tasks.json and categories.json',
              'background:var(--yellow)',
            ) +
            `<svg class="lines">${ends}${arrow('M110 326 V362', true)}${arrow('M110 456 V492')}</svg>` +
            `<div class="note" style="left:130px;top:334px;font-size:16px"><span>tasks and edits</span></div><div class="note" style="left:130px;top:464px;font-size:16px"><span>saves every change</span></div>` +
            `<p style="position:absolute;left:40px;top:626px;font-size:18px;color:var(--muted)">No account. No cloud. No analytics.</p>`
        : copy('Your tasks stay on your Mac.', 'No account, no cloud and no analytics.') +
            frame(88, 400, 1264, 380) +
            box(136, 490, 300, 200, 'Interface', 'What you see and click. HTML, CSS and JavaScript.') +
            box(570, 490, 300, 200, 'Mac app', 'Window, shortcut and menu bar. Swift.') +
            box(
              1004,
              490,
              300,
              200,
              'Two plain files',
              'tasks.json and categories.json',
              'background:var(--yellow)',
            ) +
            `<svg class="lines">${ends}${arrow('M448 590 H558', true)}${arrow('M882 590 H992')}</svg>` +
            label(503, 562, 'edits') +
            label(937, 562, 'saves');
    },
    social: () =>
      copy('One shortcut.<br>Start typing.', 'A tiny Mac app for small tasks. Free and open source.', brand) +
      mac('a', 750, 56, 1.2, day),
    demo: () => {
      const [doc, app, keysAt] = tall
        ? ['left:24px;top:50px;width:492px;height:600px', [85, 188, 0.9], [270, 622]]
        : ['left:80px;top:100px;width:770px;height:700px', [878, 90, 1.2], [465, 710]];
      return (
        `<div class="wall"></div><div class="menubar"><b>Notes</b><span>File</span><span>Edit</span><span>View</span><img src="../../../Assets/BrainoGlyph.png" /><span>Mon 9:41</span></div>` +
        `<div class="doc" style="${doc}"><header><i></i><i></i><i></i></header><article><h2>Spring trip ideas</h2>${tall ? '' : '<p>Somewhere by the sea, with good walks and a slow train there.</p><p>Two nights in the old town, then one by the harbour.</p>'}<p id="typing"></p></article></div>` +
        mac('a', ...app, day.slice(0, 3)) +
        `<div class="at keys" id="keys" style="left:${keysAt[0]}px;top:${keysAt[1]}px;z-index:5"><span class="key">control</span><span class="key">Space</span></div>`
      );
    },
  };
  scenes.move = scenes.finish = scenes.switch = () => '';
  const loops = {
    move: ['yellow', day.slice(0, 3), [272, 36, 1.6]],
    finish: ['', [task('Send the invoice')], [251, 50, 1.7]],
    switch: ['', [...week, ...someday.slice(0, 3)], [292, 44, 1.5]],
  };
  if (loops[name]) {
    if (loops[name][0]) document.body.classList.add(loops[name][0]);
    document.body.innerHTML =
      mac('a', ...loops[name][2], loops[name][1]) +
      "<img class=\"cursor\" src=\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 26'%3E%3Cpath d='M2 2v18l5-4 3 7 3-1-3-7h6z' fill='%23191a17' stroke='white' stroke-width='1.5'/%3E%3C/svg%3E\">";
  } else document.body.innerHTML = scenes[name]();
  // Braino asks for a height, exactly as it asks the Mac window.
  addEventListener('message', (e) => {
    const frame = [...document.querySelectorAll('iframe')].find((f) => f.contentWindow === e.source);
    if (frame && e.data.height) frame.style.height = Math.max(340, Math.min(720, e.data.height)) + 'px';
  });
  if (name === 'sentence') {
    const card = document.getElementById('card');
    card.innerHTML = [
      ['Task', 'Call Sam'],
      ['Day', 'Tomorrow'],
      ['Category', 'Work'],
    ]
      .map(
        ([k, v]) =>
          `<div class="note" style="position:static;text-align:center"><span>${k}</span><b style="font-size:${tall ? 24 : 44}px;letter-spacing:-.035em">${v}</b></div>`,
      )
      .join('');
    document.fonts.ready.then(() => {
      const mid = (r) => r.left + r.width / 2;
      document.getElementById('links').innerHTML = [...document.querySelectorAll('.say span')]
        .map((word, i) => {
          const from = word.getBoundingClientRect(),
            to = card.children[i].getBoundingClientRect(),
            x = mid(to),
            a = from.bottom + 14,
            b = card.getBoundingClientRect().top - 12,
            m = (a + b) / 2;
          return `<path d="M${mid(from)} ${a} C${mid(from)} ${m} ${x} ${m} ${x} ${b}"/>`;
        })
        .join('');
    });
  }
}
