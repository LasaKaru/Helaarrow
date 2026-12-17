// Key-art cutouts: the trailer's staged shots, frozen on one frame, with everything but the subjects hidden in front
// of a flat blue backdrop (keyed out later). Real in-game renders, used as layers for the gallery thumbnail.
import shots from '/home/user/Helaarrow/scripts/trailer/shots.mjs';

const src = (f) => {
  const s = f.toString();
  if (/^(async\s+)?function\b|^(async\s*)?\(/.test(s)) return s;
  return /^async\s+/.test(s) ? s.replace(/^async\s+/, 'async function ') : 'function ' + s;
};

// The isolation: keep the subjects (and every light) visible, hide the rest, flat blue sky.
const ISO = `window.ISO = (subjects, cam) => {
  const g = T.g, sc = g.scene, keep = new Set();
  const up = (o) => { while (o && o !== sc) { keep.add(o); o = o.parent; } };
  for (const s of subjects) if (s) { up(s); s.traverse((c) => keep.add(c)); }
  sc.traverse((o) => { if (o.isLight) up(o); });
  sc.traverse((o) => { if (o !== sc && !keep.has(o) && !o.isLight) o.visible = false; });
  let Color = null;
  sc.traverse((o) => { if (!Color && o.material && o.material.color) Color = o.material.color.constructor; });
  sc.background = new Color(0x0000ff);
  sc.fog = null;
};
window.MASK = () => {
  const g = T.g, sc = g.scene, r = g.renderer;
  let Basic = null, Color = null;
  sc.traverse((o) => { const m = o.material; if (m && !Array.isArray(m)) { if (!Basic && m.type === 'MeshBasicMaterial') Basic = m.constructor; if (!Color && m.color) Color = m.color.constructor; } });
  const bg = sc.background;
  const white = new Basic({ color: 0xffffff });
  // Transparent bits (contact-shadow blobs, tags, glows) belong to no silhouette.
  const off = [];
  sc.traverse((o) => { const m = o.material; const t = o.isSprite || (m && (Array.isArray(m) ? m.some((x) => x.transparent) : m.transparent)); if (o.visible && t) { o.visible = false; off.push(o); } });
  sc.overrideMaterial = white;
  sc.background = new Color(0x000000);
  r.setRenderTarget(null);
  r.render(sc, g.cam.camera);
  const url = r.domElement.toDataURL('image/png');
  for (const o of off) o.visible = true;
  sc.overrideMaterial = null;
  sc.background = bg;
  return url;
};
window.OBJ = (e) => e.model && e.model.root;`;

// name, source shot, the frame to freeze, the subjects (page-side expression), an optional camera override.
const PICKS = [
  ['k-kumara', 'hero', 60, '[T.g.player.model.root]',
    'const P = S.P, yaw = S.yaw, a = yaw + 0.85, r = 4.3; T.cam(P.x + Math.sin(a) * r, P.y + 0.55, P.z + Math.cos(a) * r, P.x, P.y + 1.0, P.z, 34);'],
  ['k-heroes', 'heroes', 110, '[T.g.player.model.root, ...S.friends.map((f) => f.m.root)]', null],
  ['k-lion', 'lion', 75, '[T.g.pets.group, ...[...T.g.enemies.enemies.values()].map(OBJ)]', null],
  ['k-warden', 'warden', 40, '[...T.g.enemies.enemies.values()].map(OBJ)', null],
];

export default PICKS.map(([name, from, at, subjects, cam]) => {
  const s = shots.find((x) => x.name === from);
  return {
    name, frames: at + 1, look: 'realistic', settings: { ...(s.settings ?? {}), weather: false, damageNumbers: false },
    setup: `async function () { ${ISO}; return (${src(s.setup)})(); }`,
    frame: `function (i, n) { const S = window.S; const r = (${src(s.frame)})(i, ${s.frames}); if (i === ${at}) { ${cam ?? ''} window.ISO(${subjects}); return { mask: window.MASK() }; } return r; }`,
  };
});
