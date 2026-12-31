// Goal icons are from Lucide (https://lucide.dev), used under the ISC License.
// See LICENSES/lucide.txt. The interface icons below them were drawn for Braino.
import { h } from './dom.mjs';

/** Every icon a goal can have: its name for people, and its outline. */
export const goalIcons = {
  flag: [
    'Flag',
    'M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528',
  ],
  rocket: [
    'Rocket',
    'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2zM9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05',
  ],
  work: [
    'Work',
    'M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2z',
  ],
  money: [
    'Money',
    'M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1zM16 10h.01M2 8v1a2 2 0 0 0 2 2h1',
  ],
  book: [
    'Book',
    'M12 5v16M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z',
  ],
  pen: [
    'Pencil',
    'M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4',
  ],
  music: [
    'Music',
    'M21 16V3a1 1 0 0 0-1.28-.96l-10 2.917a1 1 0 0 0-.72.96V19M15 16a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M3 19a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  ],
  home: [
    'Home',
    'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  ],
  steps: [
    'Steps',
    'M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0M16 17h4M4 13h4',
  ],
  swim: ['Waves', 'M2 12q2.5 2 5 0t5 0 5 0 5 0M2 19q2.5 2 5 0t5 0 5 0 5 0M2 5q2.5 2 5 0t5 0 5 0 5 0'],
  bike: [
    'Bike',
    'M12 17.5v-2.672a2 2 0 0 0-.586-1.414l-2.006-2.006a.5.5 0 0 1 .053-.754l3.116-2.337a.5.5 0 0 1 .716.123l1.113 1.67a2 2 0 0 0 1.664.89H17M15 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M15 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0M2 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0',
  ],
  gym: [
    'Weights',
    'M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829zM2.5 21.5l1.4-1.4M20.1 3.9l1.4-1.4M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829zM9.6 14.4l4.8-4.8',
  ],
  heart: [
    'Heart',
    'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
  ],
  rest: [
    'Moon',
    'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401',
  ],
  leaf: [
    'Leaf',
    'M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13',
  ],
  plane: [
    'Plane',
    'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2',
  ],
};

const drawn = {
  sun: [
    '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>',
    14,
    1.8,
  ],
  cal: ['<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>', 14, 1.8],
  cloud: ['<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 11 3.6 3.6 0 0 0 7 18z"/>', 14, 1.8],
  flag: ['<path d="M6 21V4M6 5h11l-2.5 4L17 13H6"/>', 14, 1.8],
  tag: ['<path d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8.5" cy="8.5" r="1"/>', 14, 1.8],
  pin: ['<path d="m9 3 6 0-1 6 4 4v2H6v-2l4-4zM12 15v6"/>', 16, 1.8],
  sliders: ['<path d="M4 7h16M4 17h16M9 4v6M15 14v6"/>', 16, 1.8],
  check: ['<path d="m5 12.5 4.5 4.5L19 7.5"/>', 12, 3.2],
  x: ['<path d="M6 6l12 12M18 6L6 18"/>', 14, 2],
  plus: ['<path d="M12 5v14M5 12h14"/>', 14, 2],
  chev: ['<path d="m9 6 6 6-6 6"/>', 14, 2],
  chat: [
    '<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>',
    18,
    1.8,
  ],
  trash: ['<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>', 16, 1.8],
  bell: ['<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>', 16, 1.8],
  next: ['<path d="M4 12h15M13 6l6 6-6 6"/>', 14, 1.8],
  done: ['<circle cx="12" cy="12" r="8.5"/><path d="m8.4 12.3 2.5 2.5 4.8-5.2"/>', 14, 1.8],
  note: ['<path d="M5 7h14M5 12h14M5 17h8"/>', 15, 1.8],
  key: [
    '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M7 10h.01M12 10h.01M17 10h.01M8 14h8"/>',
    18,
    1.8,
  ],
};
const outline = (html, size, width) =>
  h('svg', {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': width,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    html,
  });
export const icon = (name, size) => outline(drawn[name][0], size || drawn[name][1], drawn[name][2]);
export const goalIcon = (name, size = 16) => outline(`<path d="${goalIcons[name][1]}"/>`, size, 2);
export const grip = () =>
  h('svg', {
    viewBox: '0 0 10 16',
    width: 10,
    height: 16,
    fill: 'currentColor',
    'aria-hidden': 'true',
    html: [3, 8, 13]
      .map((y) => `<circle cx="2" cy="${y}" r="1.3"/><circle cx="8" cy="${y}" r="1.3"/>`)
      .join(''),
  });

// The first match names the icon a new goal starts with.
const hints = [
  [/swim|sail|surf|\bpool/i, 'swim'],
  [/cycl|bike|\bride/i, 'bike'],
  [/\brun\b|running|\d+k\b|marathon|walk|hik/i, 'steps'],
  [/gym|strong|lift|weights|\bfit/i, 'gym'],
  [/sleep|\brest\b|calm/i, 'rest'],
  [/garden|plant|veg|grow/i, 'leaf'],
  [/read|book|learn|study|spanish|french|course/i, 'book'],
  [/writ|blog|draw|paint/i, 'pen'],
  [/music|guitar|piano|sing/i, 'music'],
  [/save|money|debt|budget/i, 'money'],
  [/house|\bhome|\bflat\b/i, 'home'],
  [/travel|trip|holiday|weeks? .*off|\bfly/i, 'plane'],
  [/family|friend|health|love/i, 'heart'],
  [/launch|ship|users|start|build/i, 'rocket'],
  [/\bjob|client|work\b|hire/i, 'work'],
];
// When the obvious icon is taken, something close to it is better than something random.
const related = {
  book: ['pen', 'music'],
  pen: ['book', 'music'],
  music: ['pen', 'heart'],
  swim: ['gym', 'bike', 'steps'],
  steps: ['bike', 'gym', 'swim'],
  bike: ['steps', 'gym'],
  gym: ['steps', 'bike', 'heart'],
  work: ['rocket', 'pen'],
  money: ['work', 'home'],
  rest: ['leaf', 'heart'],
  leaf: ['heart', 'home'],
  home: ['heart', 'leaf'],
  heart: ['rest', 'leaf'],
  plane: ['bike', 'rocket'],
  rocket: ['flag', 'work'],
};
/** Pick an icon that suits a goal’s name and that no other open goal uses. */
export function suggestIcon(title, used = []) {
  const best = hints.find(([pattern]) => pattern.test(title))?.[1] || 'flag';
  const close = /sail|boat/i.test(title) ? ['plane', 'flag'] : related[best] || [];
  const order = [
    best,
    ...close,
    'flag',
    'rocket',
    'heart',
    'leaf',
    'rest',
    'plane',
    ...Object.keys(goalIcons),
  ];
  return order.find((name) => !used.includes(name)) || best;
}
