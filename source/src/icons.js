// The game's own icon set: small flat 'sticker' drawings (navy outline, bright fills) used instead of phone emoji.
// Every emoji that reaches the screen is swapped for one of these, or dropped, by iconize() below.
const O = 'stroke="#0b2a6b" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
const ICONS = {
  star: `<path d="M16 3.5l3.7 7.6 8.3 1.2-6 5.9 1.4 8.3L16 22.6l-7.4 3.9 1.4-8.3-6-5.9 8.3-1.2z" fill="#ffc928" ${O}/><path d="M12.5 12.5l2.2-.4" stroke="#fff6c8" stroke-width="2" stroke-linecap="round"/>`,
  heart: `<path d="M16 27S4 19.6 4 11.6C4 7.8 6.9 5 10.4 5c2.4 0 4.4 1.3 5.6 3.2C17.2 6.3 19.2 5 21.6 5 25.1 5 28 7.8 28 11.6 28 19.6 16 27 16 27z" fill="#ff5c7c" ${O}/><path d="M9 10.5c.4-1.4 1.4-2.2 2.6-2.4" stroke="#ffd0da" stroke-width="2" stroke-linecap="round" fill="none"/>`,
  coin: `<circle cx="16" cy="16" r="12" fill="#ffc928" ${O}/><circle cx="16" cy="16" r="8.4" fill="none" stroke="#e0a100" stroke-width="1.6"/><text x="16" y="21" text-anchor="middle" font-family="Rubik,Arial" font-weight="800" font-size="14" fill="#9a6400">฿</text>`,
  plane: `<path d="M28 6.5c-1-1-2.8-.6-4.2.8l-4.3 4.3L8 8l-2.5 2.5 9 4.6-3.8 3.8-3.6-.6L5 20.4l4.5 2.1 2.1 4.5 2.1-2.1-.6-3.6 3.8-3.8 4.6 9 2.5-2.5-3.6-11.5 4.3-4.3c1.4-1.4 1.8-3.2.8-4.2z" fill="#eaf6ff" ${O}/><path d="M22 10l2.5-2.5" stroke="#14c1b8" stroke-width="2.2" stroke-linecap="round"/>`,
  map: `<path d="M4 8l7-3 10 3 7-3v19l-7 3-10-3-7 3z" fill="#9fe08a" ${O}/><path d="M11 5v19M21 8v19" stroke="#0b2a6b" stroke-width="1.6"/><path d="M5.5 17c3-2 6 1 9-1s5-4 7-2 4 1 6 0" stroke="#3aa0e0" stroke-width="2" fill="none"/><path d="M19 4.5c-2.6 0-4.5 2-4.5 4.4 0 3.3 4.5 7.6 4.5 7.6s4.5-4.3 4.5-7.6c0-2.4-1.9-4.4-4.5-4.4z" fill="#ff4d4d" ${O}/><circle cx="19" cy="9" r="1.7" fill="#fff"/>`,
  check: `<circle cx="16" cy="16" r="12" fill="#38c172" ${O}/><path d="M10 16.5l4 4 8-9" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  cross: `<circle cx="16" cy="16" r="12" fill="#ff4d5e" ${O}/><path d="M11.5 11.5l9 9M20.5 11.5l-9 9" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>`,
  swap: `<circle cx="16" cy="16" r="12" fill="#14c1b8" ${O}/><path d="M10 13.5h11l-3-3M22 18.5H11l3 3" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  bolt: `<path d="M18.5 3L7 18h7.5L12.5 29 25 13h-7.5z" fill="#ffd23f" ${O}/>`,
  target: `<circle cx="16" cy="16" r="12" fill="#ff4d5e" ${O}/><circle cx="16" cy="16" r="8" fill="#fff"/><circle cx="16" cy="16" r="4.3" fill="#ff4d5e"/><circle cx="16" cy="16" r="1.6" fill="#fff"/>`,
  lock: `<path d="M10.5 14v-3.5a5.5 5.5 0 0111 0V14" stroke="#0b2a6b" stroke-width="3" fill="none"/><rect x="6.5" y="13.5" width="19" height="14" rx="3.5" fill="#ffc928" ${O}/><circle cx="16" cy="19.5" r="2" fill="#0b2a6b"/><path d="M16 21v3" stroke="#0b2a6b" stroke-width="2.2" stroke-linecap="round"/>`,
  gift: `<rect x="5" y="13" width="22" height="15" rx="2.5" fill="#ff4d5e" ${O}/><rect x="3.5" y="9" width="25" height="6" rx="2" fill="#ff6f80" ${O}/><path d="M16 9v19" stroke="#ffc928" stroke-width="4"/><path d="M16 9c-2-4-7-5-7-2s4 2 7 2zM16 9c2-4 7-5 7-2s-4 2-7 2z" fill="#ffc928" ${O}/>`,
  share: `<rect x="5" y="12" width="22" height="16" rx="4" fill="#14c1b8" ${O}/><path d="M16 21V4M10.5 9.5L16 4l5.5 5.5" stroke="#0b2a6b" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  down: `<path d="M12 4h8v12h5.5L16 28 6.5 16H12z" fill="#ffc928" ${O}/>`,
  warn: `<path d="M16 3.5L29 27H3z" fill="#ffc928" ${O}/><path d="M16 11v8" stroke="#0b2a6b" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="23" r="1.8" fill="#0b2a6b"/>`,
  trophy: `<path d="M9 4h14v7a7 7 0 01-14 0z" fill="#ffc928" ${O}/><path d="M9 7H4.5c0 4 2 6.5 5 6.5M23 7h4.5c0 4-2 6.5-5 6.5" stroke="#0b2a6b" stroke-width="2" fill="none"/><path d="M14 18h4v4h-4z" fill="#e0a100" ${O}/><rect x="9" y="22" width="14" height="6" rx="1.5" fill="#8a5a2b" ${O}/><path d="M13 7.5v4" stroke="#fff6c8" stroke-width="2" stroke-linecap="round"/>`,
  medal: `<path d="M9 3h5l3 9h-5zM23 3h-5l-3 9h5z" fill="#3a7bd5" ${O}/><circle cx="16" cy="20" r="8.5" fill="#ffc928" ${O}/><path d="M16 15.2l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" fill="#fff4c2"/>`,
  compass: `<circle cx="16" cy="16" r="12" fill="#eaf6ff" ${O}/><path d="M16 6l3.2 10H12.8z" fill="#ff4d5e" stroke="#0b2a6b" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 26l-3.2-10h6.4z" fill="#fff" stroke="#0b2a6b" stroke-width="1.4" stroke-linejoin="round"/><circle cx="16" cy="16" r="1.8" fill="#0b2a6b"/>`,
  passport: `<rect x="7" y="3.5" width="18" height="25" rx="2.5" fill="#1d4fa8" ${O}/><circle cx="16" cy="14" r="5" fill="none" stroke="#ffc928" stroke-width="1.8"/><path d="M11 14h10M16 9c-2 3-2 7 0 10M16 9c2 3 2 7 0 10" stroke="#ffc928" stroke-width="1.4" fill="none"/><path d="M11.5 23h9" stroke="#ffc928" stroke-width="2" stroke-linecap="round"/>`,
  bulb: `<path d="M16 3.5a8.5 8.5 0 00-5 15.4V22h10v-3.1A8.5 8.5 0 0016 3.5z" fill="#ffe066" ${O}/><path d="M12 25h8M13 28h6" stroke="#0b2a6b" stroke-width="2.4" stroke-linecap="round"/><path d="M13 10a3.6 3.6 0 013-2" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none"/>`,
  build: `<path d="M18.5 12.5L6 25a2.1 2.1 0 003 3l12.5-12.5" fill="#c98a4b" ${O}/><path d="M15 6l5-2.5 8.5 8.5-3.5 3.5-2-2-3 3-6-6 3-3z" fill="#b9c4d6" ${O}/>`,
  sun: `<circle cx="16" cy="16" r="6.5" fill="#ffc928" ${O}/><path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M6.8 25.2l2.8-2.8M22.4 9.6l2.8-2.8" stroke="#ff9f1c" stroke-width="2.6" stroke-linecap="round"/>`,
  moon: `<path d="M20.5 4.5A11.5 11.5 0 1027.5 21 9 9 0 0120.5 4.5z" fill="#ffe680" ${O}/><circle cx="14" cy="14" r="1.6" fill="#e6c34a"/><circle cx="17" cy="21" r="1.2" fill="#e6c34a"/>`,
  rain: `<path d="M9 19a5 5 0 01-.4-10A7 7 0 0122 7.5a5.8 5.8 0 01.8 11.5z" fill="#eaf2ff" ${O}/><path d="M11 23l-1.5 3.5M17 23l-1.5 3.5M23 23l-1.5 3.5" stroke="#3aa0e0" stroke-width="2.4" stroke-linecap="round"/>`,
  sunset: `<path d="M6 21a10 10 0 0120 0z" fill="#ff9f1c" ${O}/><path d="M3 21h26M7 25.5h18" stroke="#0b2a6b" stroke-width="2.2" stroke-linecap="round"/><path d="M16 4v4M6.5 8.5l2.5 2.5M25.5 8.5L23 11" stroke="#ff6f3c" stroke-width="2.4" stroke-linecap="round"/>`,
  party: `<path d="M16 2.5l1.6 7 6.4-3.4-3.4 6.4 7 1.6-7 1.6 3.4 6.4-6.4-3.4-1.6 7-1.6-7-6.4 3.4 3.4-6.4-7-1.6 7-1.6L8 6.1l6.4 3.4z" fill="#ff6ad8" ${O}/><circle cx="16" cy="14" r="3" fill="#ffe14d"/><circle cx="6" cy="26" r="1.8" fill="#14c1b8"/><circle cx="26" cy="27" r="1.6" fill="#ffc928"/>`,
  wave: `<path d="M3 20c3-6 7-9 12-8.5 3.5.4 5 3 3.5 5.5 3-.2 5.5-2.5 6-5.5 2.5 2.5 4 6 4.5 8.5v6H3z" fill="#3aa0e0" ${O}/><path d="M6 25c2.5-1.5 4.5-1.5 7 0s4.5 1.5 7 0 4.5-1.5 7 0" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  ride: `<path d="M5 9h17.5c2 0 3.5 1.5 3.5 3.5V21H5z" fill="#14c1b8" ${O}/><path d="M3.5 9h20" stroke="#0b2a6b" stroke-width="3" stroke-linecap="round"/><path d="M8 12.5h5v5H8z" fill="#bff3ef" stroke="#0b2a6b" stroke-width="1.6"/><path d="M26 15l3.5 2v4H26" fill="#ffc928" ${O}/><circle cx="9" cy="23" r="3.6" fill="#24324f" ${O}/><circle cx="24" cy="23" r="3.6" fill="#24324f" ${O}/><circle cx="9" cy="23" r="1.3" fill="#fff"/><circle cx="24" cy="23" r="1.3" fill="#fff"/>`,
  boat: `<path d="M3 17h26l-4.5 8.5H8.5z" fill="#ff8a3c" ${O}/><path d="M15 17V4l9 11z" fill="#fff" ${O}/><path d="M15 6l-7 9h7" fill="#ffe066" ${O}/><path d="M3 28.5c2.5-1.5 4.5-1.5 6.5 0s4.5 1.5 6.5 0 4.5-1.5 6.5 0 4-1.5 6.5 0" stroke="#3aa0e0" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  shop: `<path d="M5 14h22v14H5z" fill="#fff6e6" ${O}/><path d="M3.5 7.5l2.5-4h20l2.5 4v3a3.3 3.3 0 01-6.2 1.6 3.3 3.3 0 01-6.3 0 3.3 3.3 0 01-6.3 0A3.3 3.3 0 013.5 10.5z" fill="#ff4d5e" ${O}/><path d="M10 4l-1.2 8M16 4v8M22 4l1.2 8" stroke="#fff" stroke-width="2"/><path d="M13 28v-7h6v7" fill="#14c1b8" ${O}/>`,
  person: `<circle cx="16" cy="11" r="6" fill="#ffcf9e" ${O}/><path d="M10.5 9.5c1-4 10-5 11 0-2-1.2-4-1.5-5.5-.6-1.5-.9-3.5-.6-5.5.6z" fill="#5a3418" stroke="#0b2a6b" stroke-width="1.4" stroke-linejoin="round"/><path d="M5.5 28c0-6 4.7-9.5 10.5-9.5S26.5 22 26.5 28z" fill="#14c1b8" ${O}/>`,
  palm: `<path d="M16 13c1 5 .5 10-1 15h3c1.2-5 1.2-10 0-15z" fill="#c98a4b" ${O}/><path d="M17 13c-3-4-8-5-12-3 4 0 7 1.5 9 4M17 13c3-4 8-5 12-3-4 0-7 1.5-9 4M17 13c-1-4-4-7-8-8 3 2 5 4.5 6.5 8M17 13c1-4 4-7 8-8-3 2-5 4.5-6.5 8" fill="#38c172" ${O}/><path d="M3 28.5h26" stroke="#ffc979" stroke-width="3" stroke-linecap="round"/>`,
  temple: `<path d="M16 2l2.5 6h-5z" fill="#ffc928" ${O}/><path d="M7 14l9-6 9 6z" fill="#ff6f3c" ${O}/><path d="M4 20l12-6.5L28 20z" fill="#ff4d5e" ${O}/><path d="M7 20h18v8H7z" fill="#ffe7b0" ${O}/><path d="M14 28v-5h4v5" fill="#c98a4b" stroke="#0b2a6b" stroke-width="1.6"/>`,
  shield: `<path d="M16 3l11 4v8c0 7-4.8 11.6-11 14C9.8 26.6 5 22 5 15V7z" fill="#7cc4ff" ${O}/><path d="M16 7.5l7 2.6v5c0 4.6-3 7.8-7 9.6z" fill="#e8f5ff" opacity=".85"/>`,
  magnet: `<path d="M6 5h6v10a4 4 0 008 0V5h6v10a10 10 0 01-20 0z" fill="#ff4d5e" ${O}/><path d="M6 5h6v4H6zM20 5h6v4h-6z" fill="#e6ecf5" ${O}/>`,
  ticket: `<path d="M3.5 9.5h25v4a2.5 2.5 0 000 5v4h-25v-4a2.5 2.5 0 000-5z" fill="#ffc928" ${O}/><path d="M20 10v12" stroke="#0b2a6b" stroke-width="1.6" stroke-dasharray="2 2"/><path d="M9.5 16h6" stroke="#9a6400" stroke-width="2.4" stroke-linecap="round"/>`,
  stats: `<rect x="4" y="4" width="24" height="24" rx="4" fill="#fff" ${O}/><path d="M10 22v-5M16 22V10M22 22v-8" stroke="#14c1b8" stroke-width="3.4" stroke-linecap="round"/>`,
  test: `<path d="M12 4h8M13 4v8L6 25a2.5 2.5 0 002.2 3.6h15.6A2.5 2.5 0 0026 25l-7-13V4" fill="#eaf6ff" ${O}/><path d="M9 20h14l3 5.5c.4.9-.2 1.8-1.2 1.8H7.2c-1 0-1.6-.9-1.2-1.8z" fill="#7dffb0"/>`,
  lantern: `<path d="M16 2.5v3" stroke="#0b2a6b" stroke-width="2" stroke-linecap="round"/><path d="M11.5 6h9l-1 2h-7z" fill="#ffc928" ${O}/><path d="M9 9.5c0-1 1-1.5 2-1.5h10c1 0 2 .5 2 1.5 2.5 3.2 2.5 9.8 0 13 0 1-1 1.5-2 1.5H11c-1 0-2-.5-2-1.5-2.5-3.2-2.5-9.8 0-13z" fill="#ff7a2f" ${O}/><path d="M13 9v14M19 9v14" stroke="#c94a12" stroke-width="1.4"/><path d="M11 11.5c-.8 2.5-.8 5.5 0 8" stroke="#ffd9a0" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M12 24h8l-1 2.5h-6z" fill="#ffc928" ${O}/><path d="M16 26.5v3" stroke="#ff3b4e" stroke-width="2" stroke-linecap="round"/>`,
  bowl: `<path d="M9 9c1-2 1-3 0-5M14 8c1-2 1-3 0-5" stroke="#c9d6ee" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M18 4l9 11M22 3l6 10" stroke="#8a5a2b" stroke-width="2.2" stroke-linecap="round"/><path d="M3.5 15h25a12.5 12 0 01-25 0z" fill="#ff5a3c" ${O}/><path d="M6 15c3-3 6-2 9-1s7 1 11-1" stroke="#ffd36b" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M7 19.5c4 2 14 2 18 0" stroke="#fff" stroke-width="1.6" stroke-dasharray="2 2.5" fill="none"/><path d="M11 27h10" stroke="#0b2a6b" stroke-width="2.4" stroke-linecap="round"/>`,
  lotus: `<path d="M16 6c3 3 4 8 0 15-4-7-3-12 0-15z" fill="#ff8fc0" ${O}/><path d="M16 21c-3-5-8-7-12-6 1 4 5 7 12 6z" fill="#ff6fae" ${O}/><path d="M16 21c3-5 8-7 12-6-1 4-5 7-12 6z" fill="#ff6fae" ${O}/><path d="M16 21c-2-4-1-9 2-11" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".7"/><path d="M5 24c3 2 19 2 22 0" stroke="#38c172" stroke-width="3" stroke-linecap="round"/>`,
  binoc: `<rect x="4" y="11" width="10" height="15" rx="4" fill="#3d4a63" ${O}/><rect x="18" y="11" width="10" height="15" rx="4" fill="#3d4a63" ${O}/><path d="M12.5 14h7v6h-7z" fill="#56637d" ${O}/><path d="M6 8h6v4H6zM20 8h6v4h-6z" fill="#ffc928" ${O}/><circle cx="9" cy="21" r="3" fill="#8fd7ff" stroke="#0b2a6b" stroke-width="1.4"/><circle cx="23" cy="21" r="3" fill="#8fd7ff" stroke="#0b2a6b" stroke-width="1.4"/><circle cx="8" cy="20" r="1" fill="#fff"/><circle cx="22" cy="20" r="1" fill="#fff"/>`,
  bed: `<path d="M3.5 9v18M28.5 17v10" stroke="#0b2a6b" stroke-width="2.6" stroke-linecap="round"/><path d="M4 17h24v6H4z" fill="#9b6bff" ${O}/><path d="M5 12.5h7a2 2 0 012 2V17H5z" fill="#fff" ${O}/><path d="M14 13.5h12a2 2 0 012 2V17H14z" fill="#c9b0ff" ${O}/><path d="M4 23h24" stroke="#5a32b0" stroke-width="2"/>`,
  flag: `<path d="M7 28V4" stroke="#0b2a6b" stroke-width="2.6" stroke-linecap="round"/><path d="M7.5 5h18l-3.5 5.5 3.5 5.5h-18z" fill="#fff" ${O}/><path d="M7.5 5h4.5v5.5H7.5zM16.5 5H21v5.5h-4.5zM12 10.5h4.5V16H12zM21 10.5h1l3.5 5.5H21z" fill="#0b2a6b"/>`,
};
// which icon each emoji becomes ('' = simply dropped: decoration that adds nothing next to the words)
const EMOJI = {
  '★': 'star', '⭐': 'star', '✨': 'party', '♥': 'heart', '❤': 'heart', '💑': 'heart',
  '🪙': 'coin', '💰': 'coin', '✈': 'plane', '🗺': 'map', '✅': 'check', '✓': 'check', '✔': 'check', '🤝': 'check', '❌': 'cross', '⛔': 'cross',
  '🔄': 'swap', '⚡': 'bolt', '🎯': 'target', '🔒': 'lock', '🎁': 'gift', '📤': 'share', '👇': 'down', '⚠': 'warn', '🚦': 'warn', '🥥': 'warn',
  '🏆': 'trophy', '🏁': 'flag', '🏅': 'medal', '🧭': 'compass', '🛂': 'passport', '💡': 'bulb', '🏗': 'build', '☀': 'sun', '🌙': 'moon', '🌕': 'moon',
  '🌧': 'rain', '🌇': 'sunset', '🌅': 'sunset', '🎆': 'party', '🎉': 'party', '🏮': 'party', '🐘': 'party', '🌊': 'wave', '🏄': 'wave',
  '🛺': 'ride', '🚙': 'ride', '🛵': 'ride', '🏍': 'ride', '🏎': 'ride', '🚐': 'ride', '🚤': 'boat', '🛶': 'boat', '⛴': 'boat', '⛵': 'boat', '🛟': 'boat', '🎋': 'boat', '🍌': 'boat',
  '🏪': 'shop', '🥤': 'shop', '💆': 'shop', '🏨': 'shop', '🍜': 'shop', '☕': 'shop', '⛺': 'shop', '🥞': 'shop', '🛖': 'shop', '🏙': 'shop', '🥊': 'shop', '🍍': 'shop', '🍚': 'magnet', '🛍': 'shop',
  '🛕': 'temple', '🌴': 'palm', '🏖': 'palm', '🏝': 'palm', '🧲': 'magnet', '🎫': 'ticket', '📊': 'stats', '🧪': 'test',
  '🧑': 'person', '🤹': 'person', '💼': 'person', '🧘': 'person', '🧗': 'person', '🎒': 'person', '🧳': 'person', '🧮': 'person', '😱': 'person', '😎': 'person',
  '😊': '', '👋': '', '👉': '', '👈': '',
};
const url = (svg) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${svg}</svg>`)}")`;
export function iconCSS() {
  let css = '.ic{display:inline-block;width:1.15em;height:1.15em;vertical-align:-.2em;background:center/contain no-repeat;flex:none}\n';
  for (const [k, v] of Object.entries(ICONS)) css += `.ic-${k}{background-image:${url(v)}}\n`;
  return css;
}
export const icon = (name) => (ICONS[name] ? `<i class="ic ic-${name}" aria-hidden="true"></i>` : '');
// one emoji, with its joiners and variation marks (so 🧑‍🤝‍🧑 or 🗺️ is one match)
const RX = /(?:\p{Extended_Pictographic}|[★✓✔♥])(?:️|‍(?:\p{Extended_Pictographic}|[★✓✔♥])️?)*/gu;
const first = (m) => { for (const ch of m) if (ch !== '️' && ch !== '‍') return ch; return m; };
export const hasEmoji = (t) => { RX.lastIndex = 0; return RX.test(t); };
// for canvas text (share picture, 3D labels): emoji simply removed
export const noEmoji = (t) => String(t).replace(RX, '').replace(/\s{2,}/g, ' ').trim();
function swapNode(node) {
  const t = node.nodeValue; RX.lastIndex = 0; if (!RX.test(t)) return;
  const p = node.parentNode; if (!p || /^(SCRIPT|STYLE|TEXTAREA|text|tspan|title|OPTION)$/i.test(p.nodeName)) return;
  const frag = document.createDocumentFragment(); let last = 0; RX.lastIndex = 0; let m;
  while ((m = RX.exec(t))) {
    const before = t.slice(last, m.index), name = EMOJI[first(m[0])] ?? '';
    if (before) frag.appendChild(document.createTextNode(before));
    if (name) { const i = document.createElement('i'); i.className = 'ic ic-' + name; i.setAttribute('aria-hidden', 'true'); frag.appendChild(i); }
    last = m.index + m[0].length;
    // a dropped emoji at the start of the text, or after a space, takes the space that followed it too
    if (!name && (m.index === 0 || /\s$/.test(before))) while (t[last] === ' ') last++;
    RX.lastIndex = last;
  }
  const rest = t.slice(last); if (rest) frag.appendChild(document.createTextNode(rest));
  p.replaceChild(frag, node);
}
function walk(root) {
  if (root.nodeType === 3) { swapNode(root); return; }
  if (root.nodeType !== 1 || /^(SCRIPT|STYLE|CANVAS)$/i.test(root.nodeName)) return;
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
  while (tw.nextNode()) list.push(tw.currentNode);
  for (const n of list) swapNode(n);
}
// keeps the whole page emoji-free: the first pass and then every change (new sheets, toasts, popups, labels)
export function iconize(root = document.body) {
  const st = document.createElement('style'); st.textContent = iconCSS(); document.head.appendChild(st);
  walk(root);
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'characterData') swapNode(m.target);
      else for (const n of m.addedNodes) walk(n);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
