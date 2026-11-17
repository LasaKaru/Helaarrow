import { h } from './dom';

/** The studio (H1). */
export const STUDIO = 'HelaO2';

/** The HelaO2 wordmark; `light` is the cream version for dark backgrounds. */
export function studioLogo(cls = '', light = false): HTMLImageElement {
  return h('img', { class: `studio-logo ${cls}`, src: `${import.meta.env?.BASE_URL ?? '/'}brand/helao2${light ? '-light' : ''}.webp`, alt: STUDIO, width: '900', height: '278', draggable: 'false' });
}

/** "HelaO2 presents", as on the boot screen and the start of the intro. */
export function studioPresents(cls = ''): HTMLElement {
  return h('div', { class: `studio-presents ${cls}` }, studioLogo(), h('span', { text: 'presents' }));
}

/** A small "A HelaO2 game" mark for screen corners. */
export function studioMark(cls = ''): HTMLElement {
  return h('div', { class: `studio-mark ${cls}` }, h('span', { text: 'A game by' }), studioLogo());
}
