// Icons for the function-row label strip, drawn for this project (GPL-3.0).
// Each is the inside of a 24×24 SVG. Outline icons use a 2-unit round
// stroke; media icons are solid, like the keys they stand for.

const LINE = 'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const S = `fill="none" ${LINE}`;
const F = 'fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"';
// Shapes that sit on top of others are filled with the label colour.
const BG = 'fill="var(--label-bg, #fff)"';
const SB = `${LINE} ${BG}`;

const rays = (r1, r2, n = 8) => Array.from({ length: n }, (_, i) => {
  const a = (i * 2 * Math.PI) / n;
  const p = (r) => `${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`;
  return `M${p(r1)}L${p(r2)}`;
}).join('');

const speaker = `<path ${F} d="M3 9.5h3.5L11.5 5.5v13l-5-4H3z"/>`;

export const ICONS = {
  'brightness-down': { label: 'Brightness down', svg: `<circle ${S} cx="12" cy="12" r="3.5"/><path ${S} d="${rays(7, 7.6)}"/>` },
  'brightness-up': { label: 'Brightness up', svg: `<circle ${S} cx="12" cy="12" r="4"/><path ${S} d="${rays(7, 10)}"/>` },
  emoji: { label: 'Emoji', svg: `<circle ${S} cx="12" cy="12" r="9.5"/><circle fill="currentColor" cx="8.8" cy="9.8" r="1.4"/><circle fill="currentColor" cx="15.2" cy="9.8" r="1.4"/><path ${S} d="M7.8 14.2c2.3 3.2 6.1 3.2 8.4 0"/>` },
  search: { label: 'Search', svg: `<circle ${S} cx="10.5" cy="10.5" r="6.5"/><path ${S} d="M15.3 15.3L21 21"/>` },
  screenshot: { label: 'Screenshot', svg: `<rect ${S} x="3" y="5" width="18" height="14" rx="1.5" stroke-dasharray="3.2 2.6"/>` },
  'mission-control': { label: 'Mission Control', svg: `<rect ${S} x="2" y="3.5" width="8.5" height="6" rx="1.2"/><rect ${S} x="13.5" y="3.5" width="8.5" height="6" rx="1.2"/><rect ${S} x="5.5" y="13" width="13" height="7.5" rx="1.2"/>` },
  launchpad: { label: 'Launchpad', svg: [3, 10, 17].flatMap((x) => [5.5, 13].map((y) => `<rect ${S} x="${x - 0.5}" y="${y}" width="4" height="4" rx="1"/>`)).join('') },
  'quick-settings': { label: 'Quick Settings', svg: `<path ${S} d="M3 7.5h18M3 16.5h18"/><circle ${SB} cx="8.5" cy="7.5" r="2.8"/><circle ${SB} cx="15.5" cy="16.5" r="2.8"/>` },
  notifications: { label: 'Notifications', svg: `<path ${S} d="M6 16.5v-5.5a6 6 0 0 1 12 0v5.5l1.8 2.2H4.2z"/><path ${S} d="M10 21.2h4"/>` },
  'task-view': { label: 'Task View', svg: `<rect ${S} x="2.5" y="4" width="13" height="10" rx="1.5"/><rect ${SB} x="8.5" y="10" width="13" height="10" rx="1.5"/>` },
  prev: { label: 'Previous track', svg: `<path ${F} d="M11.5 6v12L3 12zM20.5 6v12L12 12z"/>` },
  'play-pause': { label: 'Play / pause', svg: `<path ${F} d="M2.5 6v12l8.5-6z"/><path ${F} d="M14 6h2.6v12H14zM18.6 6h2.6v12h-2.6z"/>` },
  next: { label: 'Next track', svg: `<path ${F} d="M3.5 6v12L12 12zM12.5 6v12L21 12z"/>` },
  mute: { label: 'Mute', svg: `${speaker}<path ${S} d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>` },
  'volume-down': { label: 'Volume down', svg: `${speaker}<path ${S} d="M14.8 9.2a4 4 0 0 1 0 5.6"/>` },
  'volume-up': { label: 'Volume up', svg: `${speaker}<path ${S} d="M14.8 9.2a4 4 0 0 1 0 5.6M17.6 6.4a8 8 0 0 1 0 11.2"/>` },
  cut: { label: 'Cut', svg: `<circle ${S} cx="6.5" cy="17.5" r="3"/><circle ${S} cx="17.5" cy="17.5" r="3"/><path ${S} d="M8.6 15.4L17.5 3M15.4 15.4L6.5 3"/>` },
  copy: { label: 'Copy', svg: `<path ${S} d="M14 4.5V4a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 4v11A1.5 1.5 0 0 0 5 16.5h2"/><path ${SB} d="M8.5 9A1.5 1.5 0 0 1 10 7.5h6l4.5 4.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10a1.5 1.5 0 0 1-1.5-1.5z"/><path ${S} d="M11.5 14h6M11.5 17.5h6"/>` },
  paste: { label: 'Paste', svg: `<path ${S} d="M8 4.5H6A1.5 1.5 0 0 0 4.5 6v13.5A1.5 1.5 0 0 0 6 21h2.5M16 4.5h1.5A1.5 1.5 0 0 1 19 6v2.5"/><rect ${SB} x="8" y="2.5" width="8" height="4" rx="1"/><rect ${SB} x="10.5" y="10" width="10" height="12" rx="1.5"/><path ${S} d="M13.5 14.5h4M13.5 18h4"/>` },
  lock: { label: 'Lock screen', svg: `<rect ${S} x="5" y="10.5" width="14" height="10" rx="1.8"/><path ${S} d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>` },
  calculator: { label: 'Calculator', svg: `<rect ${S} x="5" y="2.5" width="14" height="19" rx="2"/><path ${S} d="M8.5 7h7"/><path fill="currentColor" d="M8 11h2v2H8zM11 11h2v2h-2zM14 11h2v2h-2zM8 15h2v2H8zM11 15h2v2h-2zM14 15h2v2h-2z"/>` },
};

/** Remap targets that have an obvious icon, whichever preset (if any) set them. */
export const TOKEN_ICONS = {
  prev: 'prev', next: 'next', play: 'play-pause', mute: 'mute', 'vol-': 'volume-down', 'vol+': 'volume-up', calc: 'calculator',
};

/** A complete <svg> for an icon. */
export function iconSvg(id, attrs = '') {
  const ic = ICONS[id];
  if (!ic) return '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${attrs}>${ic.svg}</svg>`;
}
