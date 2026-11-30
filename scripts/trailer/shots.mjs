// HELARROW trailer: the game shots. Each runs in its own page: setup() stages it, frame(i, n) advances and frames it.
// Forward for a facing yaw is (sin yaw, cos yaw); T.at(origin, yaw, along, across, up) places things in that frame.

/** Open ground in Bone Meadows for the fights: the castle and obelisks behind, nothing in the way. */
const ARENA = `T.start(0); T.clear(); T.hero(-250, 175, 0);`;

export default [
  // 1. Dawn over the Lion Rock (Sigiriya), a slow push in.
  {
    name: 'sigiriya', frames: 150, look: 'ink',
    setup() {
      T.start(1);
      T.clear();
      const R = new T.V(0, T.ground(0, 205), 205);
      T.hero(-60, 205 - 260, 0);
      T.sun(0.1, 0.1, 1);
      window.S = { R };
      return { rock: R.y, top: T.ground(0, 205) };
    },
    frame(i, n) {
      T.tick(2);
      const { R } = window.S, k = T.ease(i / (n - 1));
      T.cam(T.lerp(-150, -95, k), R.y + T.lerp(48, 36, k), R.z - T.lerp(330, 235, k), R.x, R.y + T.lerp(26, 28, k), R.z, 50);
    },
  },
  // 2. The same world as an ink scroll: an arc over Kyōhana's roofs.
  {
    name: 'inkcity', frames: 105, look: 'ink',
    setup() {
      T.start(4);
      T.clear();
      const c = new T.V(270, 0, -270);
      c.y = T.ground(c.x, c.z);
      T.hero(c.x, c.z + 20, Math.PI);
      window.S = { c };
      return { y: c.y };
    },
    frame(i, n) {
      T.tick(2);
      const { c } = window.S, a = T.lerp(3.55, 3.95, i / (n - 1));
      T.cam(c.x + Math.sin(a) * 105, c.y + 42, c.z + Math.cos(a) * 105, c.x, c.y + 4, c.z, 50);
    },
  },
  // 3. The horde: over the hero's shoulder as Yakshas pour across the meadow.
  {
    name: 'horde', frames: 90, look: 'realistic', settings: { damageNumbers: false },
    setup() {
      T.start(0);
      T.clear();
      T.hero(-250, 175, 0);
      const p = T.g.player, yaw = p.yaw, P = p.pos.clone();
      const kinds = [0, 0, 0, 2, 0, 1, 0, 2, 0, 0, 1, 0, 0, 3];
      kinds.forEach((k, j) => {
        const q = T.at(P, yaw, 34 + (j % 4) * 4 + (k === 3 ? 10 : 0), ((j * 37) % 23) - 11, 0);
        T.foe(k, q.x, q.z, { alarm: true, hp: 5000 });
      });
      T.sun(Math.sin(yaw) * 0.6, 0.16, Math.cos(yaw) * 0.6);
      T.g.input.press('Mouse0');
      window.S = { P, yaw };
      return { n: T.mine.size };
    },
    frame(i, n) {
      T.tick(2);
      const { P, yaw } = window.S, k = T.ease(i / (n - 1));
      const c = T.at(P, yaw, -2.6 + k * 0.6, 1.0, 1.55 + k * 0.15), t = T.at(P, yaw, 26, -1.5, 2.2);
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 48);
    },
  },
  // 4. The hero: a slow orbit across the face as she draws, the Lion Rock behind.
  {
    name: 'hero', frames: 105, look: 'realistic',
    setup() {
      T.start(1);
      T.clear();
      const yaw = 0.25;
      const p = T.hero(-14, 205 - 120, yaw);
      T.sun(Math.sin(yaw + 2.2) * 0.8, 0.22, Math.cos(yaw + 2.2) * 0.8);
      window.S = { P: p.pos.clone(), yaw };
      return {};
    },
    frame(i, n) {
      if (i === 18) T.g.input.press('Mouse0');
      T.tick(2);
      const { P, yaw } = window.S, k = T.ease(i / (n - 1));
      const a = yaw + T.lerp(1.15, 0.45, k), r = T.lerp(2.5, 2.1, k);
      T.cam(P.x + Math.sin(a) * r, P.y + 1.55, P.z + Math.cos(a) * r, P.x, P.y + 1.38, P.z, 40);
    },
  },
  // 5. The release: a full draw, then chase the arrow in slow motion to a Yaksha's mask.
  {
    name: 'release', frames: 75, look: 'realistic', settings: { damageNumbers: false },
    setup() {
      T.start(0);
      T.clear();
      T.hero(-250, 175, 0);
      const p = T.g.player, yaw = p.yaw;
      const P = p.pos.clone();
      const q = T.at(P, yaw, 17, 0.8, 0);
      const e = T.foe(0, q.x, q.z, {});
      T.tick(30);
      p.aimPoint = () => e.headCenter ? e.headCenter() : e.pos.clone().setY(e.pos.y + 1.6 * e.def.scale);
      T.g.input.press('Mouse0');
      T.tick(70);
      window.S = { P, yaw, e, arrow: null };
      return { e: e.id };
    },
    frame(i) {
      const S = window.S, A = T.g.arrows.arrows;
      if (i === 10) { T.g.input.release('Mouse0'); }
      if (i < 10) T.tick(1, 1 / 60);
      else T.tick(1, 1 / 120);
      if (i === 10) S.arrow = A[A.length - 1] ?? null;
      const a = S.arrow;
      if (i < 10 || !a) {
        const c = T.at(S.P, S.yaw, 0.9 - i * 0.01, 1.4, 1.55);
        const t = T.at(S.P, S.yaw, 6, -0.4, 1.4);
        T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 42);
        return;
      }
      if (!S.hit && a.vel.lengthSq() > 1) {
        const d = a.vel.clone().normalize();
        const side = new T.V(d.z, 0, -d.x).normalize();
        S.cam = a.pos.clone().addScaledVector(d, -1.7).addScaledVector(side, 0.55).add(new T.V(0, 0.22, 0));
        S.look = a.pos.clone().addScaledVector(d, 2.5);
      }
      const head = S.e.pos.clone().setY(S.e.pos.y + 1.6 * S.e.def.scale);
      if (!S.e.alive || a.vel.lengthSq() < 1 || a.pos.distanceTo(head) < 4.5) S.hit = true;
      T.cam(S.cam.x, S.cam.y, S.cam.z, S.look.x, S.look.y, S.look.z, 42);
      return { hit: !!S.hit, alive: S.e.alive };
    },
  },
  // 6. Ink Step: a side-on wide as the hero vanishes through a line of Yakshas.
  {
    name: 'step', frames: 60, look: 'realistic', settings: { damageNumbers: false },
    setup() {
      T.start(0);
      T.clear();
      T.hero(-250, 175, 0);
      const p = T.g.player, yaw = p.yaw;
      const P = p.pos.clone();
      [4.5, 7.5, 10.5, 13].forEach((d, j) => { const q = T.at(P, yaw, d, j % 2 ? 0.6 : -0.5, 0); T.foe(0, q.x, q.z, { hp: 40 }); });
      T.tick(20);
      window.S = { P, yaw };
      return {};
    },
    frame(i) {
      if (i === 14) { const pw = T.g.powers; for (const k of Object.keys(pw.cooldown)) pw.cooldown[k] = 0; T.g.player.ink = T.g.player.maxInk; pw.castId('step'); }
      if (i >= 14 && i < 34) T.tick(1, 1 / 120); else T.tick(2);
      const { P, yaw } = window.S;
      const c = T.at(P, yaw, 7 + i * 0.03, 10.5, 2.6), t = T.at(P, yaw, 7.5, 0, 1.1);
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 46);
    },
  },
  // 7. Winter Brush: the charge frozen mid-stride, then the front one shattered.
  {
    name: 'frost', frames: 60, look: 'realistic', settings: { damageNumbers: false },
    setup() {
      T.start(0);
      T.clear();
      T.hero(-250, 175, 0);
      const p = T.g.player, yaw = p.yaw;
      const P = p.pos.clone();
      [[9, -2.5, 0], [11, 1.5, 0], [8, 3.5, 2], [13, -0.5, 1], [12, -4.5, 0]].forEach(([d, s, k]) => { const q = T.at(P, yaw, d, s, 0); T.foe(k, q.x, q.z, { alarm: true, hp: 3000 }); });
      T.tick(24);
      window.S = { P, yaw };
      return {};
    },
    frame(i) {
      const g = T.g, pw = g.powers;
      if (i === 8) { for (const k of Object.keys(pw.cooldown)) pw.cooldown[k] = 0; g.player.ink = g.player.maxInk; pw.castId('frost'); }
      if (i === 40) {
        let best = null;
        for (const id of T.mine) { const e = g.enemies.enemies.get(id); if (e && e.alive && pw.frozen.has(id) && (!best || e.pos.distanceTo(g.player.pos) < best.pos.distanceTo(g.player.pos))) best = e; }
        if (best) { const m = pw.strike(best.id); g.enemies.applyDamage(best.id, 9999 * m, 2, false, T.dir(window.S.yaw), g.localId); }
      }
      if (i >= 8 && i < 22) T.tick(1, 1 / 120); else T.tick(2);
      const { P, yaw } = window.S, k = i / 59;
      const c = T.at(P, yaw, -3.2 + k * 1.2, 2.3, 1.45), t = T.at(P, yaw, 9, -0.5, 1.2);
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 50);
    },
  },
  // 8. Ink Vortex drags a pack together, it bursts, and the Thunder Sigil falls on what is left.
  {
    name: 'vortex', frames: 60, look: 'realistic', settings: { season: 'autumn', damageNumbers: false },
    setup() {
      const g = T.g;
      T.start(0);
      T.clear();
      T.hero(-250, 175, 0);
      const p = g.player, yaw = p.yaw;
      const P = p.pos.clone(), C = T.at(P, yaw, 17, 0, 0);
      C.y = T.ground(C.x, C.z);
      for (let j = 0; j < 8; j++) { const a = j * 0.8, r = 5 + (j % 3) * 1.6; T.foe(j % 4 === 3 ? 1 : 0, C.x + Math.sin(a) * r, C.z + Math.cos(a) * r, { hp: 3000 }); }
      T.tick(20);
      p.aimPoint = () => C.clone();
      for (const k of Object.keys(g.powers.cooldown)) g.powers.cooldown[k] = 0;
      p.ink = p.maxInk;
      g.powers.castId('vortex');
      T.tick(110);
      window.S = { P, yaw, C };
      return {};
    },
    frame(i) {
      const g = T.g;
      if (i === 30) {
        for (const id of T.mine) { const e = g.enemies.enemies.get(id); if (e) e.maxHp = e.hp = 200; }
        g.ultCharge = 12;
        g.powers.castId('thunder');
      }
      T.tick(2);
      const { C, yaw } = window.S, a = yaw + 2.5 + i * 0.006;
      T.cam(C.x + Math.sin(a) * 15, C.y + 9, C.z + Math.cos(a) * 15, C.x, C.y + 1.5, C.z, 52);
    },
  },
  // 9. The ride: a tracking shot beside a galloping horse.
  {
    name: 'ride', frames: 75, look: 'realistic', settings: { season: 'autumn' },
    setup() {
      const g = T.g;
      T.start(0);
      T.clear();
      T.hero(-252, 92, 0);
      const p = g.player, yaw = 0;
      const v = g.vehicles.addTamed(2 ** 40 + 7 * 2 ** 25 + 0x6b4226, p.pos.x + 1.5, p.pos.z, yaw);
      p.enterVehicle(v);
      g.cam.yaw = yaw;
      g.input.press('KeyW');
      g.input.press('ShiftLeft');
      T.tick(40);
      T.sun(0.75, 0.2, 0.5);
      window.S = { v, yaw };
      return { kind: v.kind, speed: v.speed };
    },
    frame(i) {
      T.tick(2);
      const { v } = window.S, yaw = v.yaw ?? window.S.yaw, P = v.pos;
      const c = T.at(P, yaw, 2.2, -6.5, 1.6), t = T.at(P, yaw, 1.2, 0, 1.35);
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 50);
      return { x: P.x, z: P.z, speed: v.speed };
    },
  },
  // 10. A city at market time: crane down into Paris's square.
  {
    name: 'city', frames: 75, look: 'realistic', settings: { crowdDensity: 1.6 },
    setup() {
      T.start(21);
      T.clear();
      const c = new T.V(260, 0, -250);
      c.y = T.ground(c.x, c.z);
      T.hero(c.x + 14, c.z + 14, -2.3);
      T.tick(60);
      window.S = { c };
      return {};
    },
    frame(i, n) {
      T.tick(2);
      const { c } = window.S, k = T.ease(i / (n - 1));
      T.cam(c.x - T.lerp(46, 16, k), c.y + T.lerp(40, 17, k), c.z - T.lerp(46, 16, k), c.x, c.y + 1, c.z, 50);
    },
  },
  // 11. Four wonders, quick cuts.
  {
    name: 'angkor', frames: 26, look: 'realistic',
    setup() {
      T.start(8);
      T.clear();
      const W = new T.V(40, 0, 140);
      W.y = T.ground(W.x, W.z);
      T.hero(W.x - 5, W.z - 90, 0);
      T.sun(-0.4, 0.14, 0.9);
      window.S = { W };
      return { y: W.y };
    },
    frame(i, n) {
      T.tick(2);
      const { W } = window.S, k = i / (n - 1);
      T.cam(W.x - 16 + k * 3, W.y + 7 + k * 1.5, W.z - 72 + k * 6, W.x, W.y + 16, W.z, 48);
    },
  },
  {
    name: 'castle', frames: 26, look: 'realistic',
    setup() {
      T.start(4);
      T.clear();
      const C = new T.V(150, 0, 120);
      C.y = T.ground(C.x, C.z);
      T.hero(C.x - 50, C.z - 50, 0.8);
      T.sun(-0.6, 0.15, -0.75);
      window.S = { C };
      return { y: C.y };
    },
    frame(i, n) {
      T.tick(2);
      const { C } = window.S, k = i / (n - 1);
      T.cam(C.x - 62 + k * 5, C.y + 6 + k, C.z - 52 + k * 4, C.x, C.y + 14, C.z, 46);
    },
  },
  {
    name: 'halong', frames: 26, look: 'realistic',
    setup() {
      T.start(23);
      T.clear();
      T.hero(160, -20, 1.2);
      T.sun(0.85, 0.1, 0.3);
      return {};
    },
    frame(i, n) {
      T.tick(2);
      const k = i / (n - 1);
      T.cam(186 + k * 6, 7 + k, -40 + k * 3, 310, 18, 30, 48);
    },
  },
  {
    name: 'mont', frames: 27, look: 'realistic',
    setup() {
      T.start(21);
      T.clear();
      T.hero(-120, 40, -1.6);
      T.sun(-0.85, 0.12, 0.4);
      return {};
    },
    frame(i, n) {
      T.tick(2);
      const k = i / (n - 1);
      T.cam(-118 - k * 6, 9, 30 + k * 4, -205, 16, 80, 42);
    },
  },
  // 12. A living village: hens, a child after them, smoke from the roofs.
  {
    name: 'village', frames: 75, look: 'realistic', settings: { season: 'spring' },
    setup() {
      const g = T.g;
      T.start(4);
      T.clear();
      const tl = g.townLife, [hx, hz] = tl.sites().flock, y = T.ground(hx, hz);
      T.hero(hx + 30, hz + 30, 0);
      tl.host.dayPhase = () => 0.75;
      tl.strength = 1;
      T.sun(-0.7, 0.2, -0.6);
      T.tick(240);
      window.S = { hx, hz, y };
      return tl.state();
    },
    frame(i, n) {
      T.tick(2);
      const { hx, hz, y } = window.S, k = T.ease(i / (n - 1));
      T.cam(hx + T.lerp(11, 7, k), y + T.lerp(1.5, 2.6, k), hz + T.lerp(13, 9, k), hx, y + T.lerp(1.2, 2.4, k), hz, 50);
    },
  },
  // 13. The musket: shouldered, fired in a cloud of smoke, and the ramrod worked.
  {
    name: 'musket', frames: 75, look: 'realistic', settings: { ranged: 'musket', damageNumbers: false },
    setup() {
      const g = T.g;
      T.start(20);
      T.clear();
      const p = g.player, yaw = p.yaw;
      T.hero(p.pos.x, p.pos.z, yaw);
      const P = p.pos.clone();
      const q = T.at(P, yaw, 15, 0.6, 0);
      const e = T.foe(2, q.x, q.z, { human: ['bandits', 'gunner'], hp: 400 });
      T.tick(40);
      p.aimPoint = () => e.pos.clone().setY(e.pos.y + 1.3);
      window.S = { P, yaw };
      return { ranged: p.ranged };
    },
    frame(i) {
      const g = T.g;
      if (i === 2) g.input.press('Mouse0');
      if (i === 16) g.input.release('Mouse0');
      if (i === 30) g.input.press('Mouse0');
      if (i === 32) g.input.release('Mouse0');
      T.tick(2);
      const { P, yaw } = window.S;
      const c = T.at(P, yaw, -1.9 + i * 0.008, 1.25, 1.62), t = T.at(P, yaw, 12, -0.6, 1.3);
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 46);
      return { rounds: g.player.gunRounds, reload: g.player.gunReload };
    },
  },
  // 14. Four friends on a line, loosing together at a charge.
  {
    name: 'coop', frames: 90, look: 'realistic', settings: { damageNumbers: false },
    setup() {
      const g = T.g;
      T.start(0);
      T.clear();
      T.hero(-250, 175, 0);
      const p = g.player, yaw = p.yaw;
      const P = p.pos.clone();
      const friends = [['elowen', -2.6], ['mei', 2.6], ['arun', 5.2]].map(([id, s]) => { const q = T.at(P, yaw, 0.3, s, 0); return T.friend(id, q.x, q.z, yaw); });
      for (let j = 0; j < 12; j++) { const q = T.at(P, yaw, 30 + (j % 3) * 5, ((j * 29) % 21) - 8, 0); T.foe(j % 5 === 4 ? 1 : 0, q.x, q.z, { alarm: true, hp: 160 }); }
      g.input.press('Mouse0');
      T.tick(30);
      T.sun(Math.sin(yaw + 0.5) * 0.7, 0.2, Math.cos(yaw + 0.5) * 0.7);
      window.S = { P, yaw, friends };
      return {};
    },
    frame(i, n) {
      const g = T.g, S = window.S;
      // The hero looses and draws again on a rhythm; each friend on their own beat.
      if (i % 24 === 20) g.input.release('Mouse0');
      if (i % 24 === 22) g.input.press('Mouse0');
      T.tick(2);
      S.friends.forEach((f, j) => {
        const ph = (i + j * 7) % 24, draw = ph < 18 ? Math.min(1, ph / 10) : 0;
        T.pose(f, draw, 2 / 60);
        if (ph === 18) {
          const o = new T.V(f.x, T.ground(f.x, f.z) + 1.45, f.z).add(T.dir(f.yaw).multiplyScalar(0.6));
          const target = [...T.mine].map((id) => g.enemies.enemies.get(id)).find((e) => e && e.alive);
          const aim = target ? target.pos.clone().setY(target.pos.y + 1.2) : o.clone().add(T.dir(f.yaw).multiplyScalar(30));
          const v = aim.sub(o).normalize().multiplyScalar(42);
          v.y += 1.5;
          g.arrows.fire(o, v, 0, 1, false, true);
        }
      });
      const k = T.ease(i / (n - 1));
      const c = T.at(S.P, S.yaw, -4.2, T.lerp(-6, 8, k), 1.7), t = T.at(S.P, S.yaw, 16, T.lerp(-1, 3, k), 1.4);
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 50);
    },
  },
  // 15. A Warden looms; the sky answers.
  {
    name: 'warden', frames: 90, look: 'realistic', settings: { damageNumbers: false },
    setup() {
      const g = T.g;
      T.start(0);
      T.clear();
      T.hero(-250, 175, 0);
      const p = g.player, yaw = p.yaw;
      const P = p.pos.clone();
      const q = T.at(P, yaw, 16, 0, 0);
      const w = T.foe(3, q.x, q.z, { alarm: true, hp: 99999 });
      T.tick(20);
      T.sun(-Math.sin(yaw) * 0.3, 0.12, -Math.cos(yaw) * 0.3);
      window.S = { P, yaw, w };
      return { scale: w.def.scale };
    },
    frame(i, n) {
      const g = T.g, S = window.S;
      if (i === 52) { g.ultCharge = 12; g.player.aimPoint = () => S.w.pos.clone(); g.powers.castId('thunder'); }
      T.tick(2);
      const k = T.ease(i / (n - 1));
      const w = S.w.pos, toHero = new T.V(S.P.x - w.x, 0, S.P.z - w.z).normalize(), side = new T.V(toHero.z, 0, -toHero.x);
      const c = w.clone().addScaledVector(toHero, T.lerp(7.5, 6, k)).addScaledVector(side, T.lerp(-3.2, -2.2, k));
      c.y = T.ground(c.x, c.z) + 0.45;
      T.cam(c.x, c.y, c.z, w.x, w.y + 2.1 * S.w.def.scale, w.z, 58);
      return { d: w.distanceTo(S.P) };
    },
  },
  // --- Shots for the 3D cast (v2: the trailer, the intro and the gameplay video) ---
  // The four heroes in a line below the Lion Rock: a slow dolly past their faces, then all four draw together.
  {
    name: 'heroes', frames: 120, look: 'realistic', settings: { damageNumbers: false },
    setup() {
      T.start(1);
      T.clear();
      const yaw = 0.25;
      const p = T.hero(-14, 205 - 120, yaw);
      const P = p.pos.clone();
      const friends = [['elowen', 1.5], ['mei', 3.0], ['arun', 4.5]].map(([id, s]) => { const q = T.at(P, yaw, 0, s, 0); return T.friend(id, q.x, q.z, yaw); });
      T.sun(Math.sin(yaw + 2.2) * 0.8, 0.22, Math.cos(yaw + 2.2) * 0.8);
      T.tick(20);
      window.S = { P, yaw, friends };
      return {};
    },
    frame(i, n) {
      const S = window.S;
      if (i === 72) T.g.input.press('Mouse0');
      T.tick(2);
      const draw = i < 72 ? 0 : Math.min(1, (i - 72) / 12);
      S.friends.forEach((f) => T.pose(f, draw, 2 / 60));
      const k = T.ease(i / (n - 1));
      // Along the line from Arun to Kumara, a little in front, at face height.
      const c = T.at(S.P, S.yaw, T.lerp(3.0, 3.4, k), T.lerp(5.6, -0.9, k), 1.6), t = T.at(S.P, S.yaw, 0, T.lerp(4.0, 0.9, k), 1.42);
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 40);
    },
  },
  // Rakta the demon lion: goblin raiders charge; the lion goes in beside the hero.
  {
    name: 'lion', frames: 120, look: 'realistic', settings: { damageNumbers: false, pet: 'lion', petsV: 2, season: 'summer' },
    setup() {
      const g = T.g;
      T.start(0);
      T.clear();
      T.hero(-250, 175, 0);
      const p = g.player, yaw = p.yaw, P = p.pos.clone();
      g.pets.snap(P);
      T.tick(30);
      for (let j = 0; j < 4; j++) { const q = T.at(P, yaw, 11 + j * 2.5, (j % 2 ? 2.5 : -2.5) + j * 0.4, 0); T.foe(0, q.x, q.z, { alarm: true, hp: 260 }); }
      T.sun(Math.sin(yaw + 1.9) * 0.7, 0.2, Math.cos(yaw + 1.9) * 0.7);
      window.S = { P, yaw };
      return { pet: g.pets.localPet };
    },
    frame(i, n) {
      const g = T.g, S = window.S;
      T.tick(2);
      const L = g.pets.localPos ?? S.P;
      const k = T.ease(i / (n - 1));
      // Low and to the side, following the lion into the fight.
      const c = T.at(L, S.yaw, T.lerp(-3.5, -2.5, k), 5.2, 1.75), t = T.at(L, S.yaw, 4, 0, 0.8);
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 48);
      return { lx: L.x, lz: L.z };
    },
  },
  // Yamato's warband: oni-masked samurai, the black ronin and armoured sellswords charge under the torii.
  {
    name: 'warband', frames: 90, look: 'realistic', settings: { damageNumbers: false },
    setup() {
      const g = T.g;
      T.start(4);
      T.clear();
      const P0 = new T.V(150, 0, 60);
      T.hero(P0.x, P0.z, Math.PI);
      const p = g.player, yaw = p.yaw, P = p.pos.clone();
      const roles = [['redquill', 'blade'], ['redquill', 'blade'], ['guild', 'captain'], ['mercs', 'blade'], ['mercs', 'spear'], ['redquill', 'blade'], ['mercs', 'blade']];
      roles.forEach((r, j) => { const q = T.at(P, yaw, 24 + (j % 3) * 3, ((j * 23) % 15) - 7, 0); T.foe(0, q.x, q.z, { alarm: true, hp: 5000, human: r }); });
      T.sun(Math.sin(yaw) * 0.5, 0.18, Math.cos(yaw) * 0.5);
      T.tick(10);
      window.S = { P, yaw };
      return { n: T.mine.size };
    },
    frame(i, n) {
      T.tick(2);
      const S = window.S, k = T.ease(i / (n - 1));
      // From behind the warband's front line, looking back at the hero they run at... low, as they pass.
      const c = T.at(S.P, S.yaw, T.lerp(15, 9, k), 3.5, 1.0), t = T.at(S.P, S.yaw, T.lerp(26, 18, k), -1, 1.6);
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 46);
    },
  },
  // Galle Fort at market time: stalls, townsfolk and the clock tower, at walking height.
  {
    name: 'market', frames: 105, look: 'realistic', settings: { crowdDensity: 0.9 },
    setup() {
      const g = T.g;
      T.start(1);
      T.clear();
      const st = g.townLife.sites().stall;
      const c = new T.V(st?.x ?? -255, 0, st?.z ?? -250);
      c.y = T.ground(c.x, c.z);
      T.hero(c.x + 6, c.z + 6, -2.3);
      g.townLife.host.dayPhase = () => 0.45;
      T.tick(120);
      window.S = { c };
      return { stall: !!st };
    },
    frame(i, n) {
      T.tick(2);
      const { c } = window.S, k = T.ease(i / (n - 1));
      // Toward the town square (the city's middle), over the stall, at a little above head height.
      const cx = -255, cz = -250, a = Math.atan2(c.x - cx, c.z - cz) + T.lerp(0.3, 0.75, k);
      T.cam(c.x + Math.sin(a) * 9, c.y + T.lerp(3.2, 2.6, k), c.z + Math.cos(a) * 9, c.x, c.y + 1.3, c.z, 50);
    },
  },
  // Hanyang's hills in autumn: a slow crane up over the maples and pines.
  {
    name: 'forest', frames: 90, look: 'realistic', settings: { season: 'autumn' },
    setup() {
      T.start(5);
      T.clear();
      const c = new T.V(-120, 0, 120);
      c.y = T.ground(c.x, c.z);
      T.hero(c.x, c.z, 0.8);
      T.sun(0.8, 0.16, 0.4);
      T.tick(20);
      window.S = { c };
      return { y: c.y };
    },
    frame(i, n) {
      T.tick(2);
      const { c } = window.S, k = T.ease(i / (n - 1));
      T.cam(c.x - 30 + k * 18, c.y + T.lerp(4, 22, k), c.z - 40 + k * 10, c.x + 40, c.y + T.lerp(6, 4, k), c.z + 60, 52);
    },
  },
  // Gameplay with the HUD (the page itself, not only the canvas): Level 1's progress climbing as the hero fights,
  // then Level Complete with the next mission and its count.
  {
    name: 'hud', frames: 150, look: 'realistic', ui: true, settings: { damageNumbers: true, season: 'summer' },
    setup() {
      const g = T.g;
      g.startGame('campaign', 0, false, 0);
      for (let k = 0; k < 8; k++) { g.cutscene.abort(); T.step(30); }
      g.sinceStart = 999;
      T.clear();
      g.story.load({ v: 20, chapter: 0, step: 0, count: 0, seen: true, id: 'prologue' });
      // The daily-streak reward (claimed once sinceStart passes 10 s) would put its banner across the middle of the shot.
      g.dailyPending = false;
      g.hud.bannerT = 0.001;
      T.hero(-250, 175, 0);
      const p = g.player, yaw = p.yaw, P = p.pos.clone();
      for (let j = 0; j < 5; j++) { const q = T.at(P, yaw, 14 + j * 2, ((j * 17) % 9) - 4, 0); T.foe(0, q.x, q.z, { alarm: true, hp: 60 }); }
      g.input.press('Mouse0');
      T.tick(10);
      window.S = { P, yaw };
      return {};
    },
    frame(i, n) {
      const g = T.g, S = window.S;
      if (i % 20 === 16) g.input.release('Mouse0');
      if (i % 20 === 18) g.input.press('Mouse0');
      if (i === 30) g.story.progress.step = 1;
      if (i === 60) g.story.progress.step = 2;
      if (i === 100) {
        g.input.release('Mouse0');
        g.levels.done(g.story.chapter, '+120 ◆');
        // The card counts down in real time and a captured frame takes seconds: count in the shot's time instead.
        g.levelCard.stop();
      }
      if (i > 100) { const c = document.querySelector('.lc-count'); if (c) c.textContent = String(5 - Math.floor((i - 100) / 30)); }
      if (i < 100) T.tick(2);
      const k = T.ease(Math.min(1, i / 100));
      const c = T.at(S.P, S.yaw, -4.2, T.lerp(1.4, 0.9, k), 2.1), t = T.at(S.P, S.yaw, 12, 0, 1.4);
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 55);
    },
  },
  // 16. Dawn over Hạ Long Bay, the hero on the shore (drawn twice: in ink, and in colour, to wipe between).
  ...['ink', 'realistic'].map((look) => ({
    name: `finale-${look}`, frames: 105, look,
    setup() {
      T.start(23);
      T.clear();
      const yaw = 1.42;
      const p = T.hero(163, -24, yaw);
      T.sun(0.93, 0.07, 0.36);
      T.tick(30);
      window.S = { P: p.pos.clone(), yaw };
      return {};
    },
    frame(i, n) {
      T.tick(2);
      const { P, yaw } = window.S, k = T.ease(i / (n - 1));
      const c = T.at(P, yaw, T.lerp(-3.0, -8.0, k), T.lerp(1.1, 2.0, k), T.lerp(1.6, 3.4, k)), t = T.at(P, yaw, 120, 0, T.lerp(10, 18, k));
      T.cam(c.x, c.y, c.z, t.x, t.y, t.z, 46);
    },
  })),
];
