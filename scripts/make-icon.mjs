// HELARROW's icon: a bow at full draw in ink, its arrow loosed up and to the right through a red ink sun, on paper.
// node scripts/make-icon.mjs <out-dir>  (needs sharp: npm i --no-save sharp) writes icon.svg, icon-small.svg (the
// simpler drawing used at 32 px and under), icon-<size>.png and icon.ico. In use: public/favicon.svg (small),
// public/apple-touch-icon.png (180), public/brand/icon.svg, desktop/build/icon.png (512) and icon.ico.
import sharp from 'sharp';
import fs from 'fs';
const out = process.argv[2];
const P = (v) => v.map((x) => x.toFixed(1)).join(' ');
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const ang = -38 * Math.PI / 180;
const a = [Math.cos(ang), Math.sin(ang)];          // the arrow's flight
const n = [-a[1], a[0]];                             // across it (down-right)
const G = [222, 300];                                // where the bow is held
const T1 = add(add(G, n, -160), a, -74), T2 = add(add(G, n, 160), a, -74);
const Co = add(G, a, 92), Ci = add(G, a, 44);        // the bow's back and belly
const N = add(G, a, -128);                           // the drawn string
const H = add(G, a, 268);                            // the arrowhead's point
const mid = (p, q, c) => [0.25 * p[0] + 0.5 * c[0] + 0.25 * q[0], 0.25 * p[1] + 0.5 * c[1] + 0.25 * q[1]];
const grip = mid(T1, T2, add(G, a, 68));
const tri = (tip, len, w) => { const b = add(tip, a, -len); return `M${P(tip)} L${P(add(b, n, w))} L${P(add(b, a, len * 0.28))} L${P(add(b, n, -w))} Z`; };
const feather = (side) => { const at = (k, w) => add(add(N, a, k), n, side * w); return `M${P(at(2, 7))} L${P(at(-6, 30))} L${P(at(46, 26))} L${P(at(70, 7))} Z`; };
const make = (small) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
  <radialGradient id="paper" cx="40%" cy="35%" r="80%"><stop offset="0" stop-color="#f7f3ea"/><stop offset="1" stop-color="#e6dfd0"/></radialGradient>
  <radialGradient id="sun" cx="42%" cy="38%" r="70%"><stop offset="0" stop-color="#f0283c"/><stop offset="1" stop-color="#b50f24"/></radialGradient>
  <filter id="brush" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="7"/></filter>
</defs>
<rect width="512" height="512" rx="112" fill="url(#paper)"/>
${small ? "" : `<rect x="14" y="14" width="484" height="484" rx="100" fill="none" stroke="#16130f" stroke-opacity="0.12" stroke-width="6"/>`}
<g filter="url(#brush)">
  <circle cx="340" cy="184" r="116" fill="#8f0c1d" opacity="0.22"/>
  <circle cx="332" cy="176" r="112" fill="url(#sun)"/>
  ${small ? '' : '<circle cx="448" cy="306" r="9" fill="#d4142e"/><circle cx="424" cy="336" r="5" fill="#d4142e"/><circle cx="468" cy="268" r="4" fill="#d4142e"/>'}
</g>
<g>
  ${small ? '' : `<path d="M${P(T1)} L${P(N)} L${P(T2)}" fill="none" stroke="#16130f" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`}
  <path d="M${P(T1)} Q${P(small ? add(G, a, 110) : Co)} ${P(T2)} Q${P(small ? add(G, a, 30) : Ci)} ${P(T1)} Z" fill="#16130f"/>
  <path d="M${P(add(grip, n, -24))} L${P(add(grip, n, 24))}" stroke="#d4142e" stroke-width="20" stroke-linecap="round"/>
  <path d="M${P(N)} L${P(add(H, a, -40))}" stroke="#16130f" stroke-width="${small ? 26 : 15}" stroke-linecap="round"/>
  <path d="${tri(H, small ? 80 : 62, small ? 44 : 30)}" fill="#16130f"/>
  <path d="${feather(1)}" fill="#d4142e"/><path d="${feather(-1)}" fill="#d4142e"/>
</g>
</svg>`;
const svg = make(false), svgSmall = make(true);
fs.writeFileSync(`${out}/icon.svg`, svg);
fs.writeFileSync(`${out}/icon-small.svg`, svgSmall);
for (const s of [16, 24, 32, 48, 64, 128, 180, 256, 512]) await sharp(Buffer.from(s <= 32 ? svgSmall : svg), { density: 384 }).resize(s, s).png().toFile(`${out}/icon-${s}.png`);
// A Windows .ico of PNG images.
const sizes = [16, 24, 32, 48, 64, 128, 256];
const imgs = sizes.map((s) => fs.readFileSync(`${out}/icon-${s}.png`));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((s, i) => { const e = 6 + 16 * i; head.writeUInt8(s >= 256 ? 0 : s, e); head.writeUInt8(s >= 256 ? 0 : s, e + 1); head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(imgs[i].length, e + 8); head.writeUInt32LE(off, e + 12); off += imgs[i].length; });
fs.writeFileSync(`${out}/icon.ico`, Buffer.concat([head, ...imgs]));
console.log('ok');
