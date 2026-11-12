// Helpers the shots use (window.T).
window.T = (() => {
  const g = window.helarrow;
  g.renderer.setAnimationLoop(null);
  const T = { g };
  T.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { g.update(dt); g.input.endFrame(); } };
  T.start = (zone) => {
    g.startGame('campaign', zone);
    for (let k = 0; k < 8; k++) { g.cutscene.abort(); T.step(30); }
    g.sinceStart = 999;
  };
  T.clear = () => { for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id); };
  T.V = g.player.pos.constructor;
  T.cam = (px, py, pz, tx, ty, tz, fov) => {
    const c = g.cam.camera;
    c.position.set(px, py, pz);
    c.lookAt(tx, ty, tz);
    if (fov && c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
  };
  T.ground = (x, z) => g.world.heightAt(x, z);
  T.ease = (t) => t * t * (3 - 2 * t);
  T.lerp = (a, b, t) => a + (b - a) * t;
  // Game UI that lives in the world: quest "!" markers and enemy health bars stay out of the trailer.
  T.clean = () => {
    if (!T.markers || T.markersAt !== g.scene.children.length) {
      T.markers = [];
      T.markersAt = g.scene.children.length;
      g.scene.traverse((o) => {
        if (o.isGroup && o.children.length === 2 && o.children[0].geometry?.parameters?.height === 0.5 && o.children[0].geometry?.parameters?.width === 0.16 && o.children[1].geometry?.parameters?.radius === 0.1) T.markers.push(o);
      });
    }
    for (const m of T.markers) m.visible = false;
    for (const e of g.enemies.enemies.values()) if (e.bar) e.bar.visible = false;
  };
  T.grab = () => { T.clean(); g.render(); return g.renderer.domElement.toDataURL('image/jpeg', 0.92); };
  return T;
})();
'ok';
// --- More helpers for the trailer shots. ---
(() => {
  const g = window.helarrow, T = window.T;
  T.mine = new Set();
  /** Keep only the enemies a shot placed (the world spawns its own patrols and sieges). */
  T.clearOthers = () => { for (const e of [...g.enemies.enemies.values()]) if (!T.mine.has(e.id)) g.enemies.despawn(e.id); };
  T.foe = (kind, x, z, opts = {}) => {
    const e = g.enemies.spawn(kind, x, z, -1, -1);
    T.mine.add(e.id);
    if (opts.human) g.enemies.makeHuman(e, opts.human[0], opts.human[1]);
    if (opts.alarm) g.enemies.alarm(e); else g.enemies.makeSentry(e);
    if (opts.hp) e.maxHp = e.hp = opts.hp;
    return e;
  };
  /** Place the hero, facing yaw (forward is (sin yaw, cos yaw)); the camera rig follows so they aim that way. */
  T.hero = (x, z, yaw) => {
    const p = g.player;
    p.spawn(x, z, yaw);
    g.cam.yaw = yaw;
    p.yaw = yaw;
    T.step(2);
    return p;
  };
  T.dir = (yaw) => new T.V(Math.sin(yaw), 0, Math.cos(yaw));
  T.side = (yaw) => new T.V(Math.cos(yaw), 0, -Math.sin(yaw));
  /** At (along, across, up) from a point in a facing's frame. */
  T.at = (o, yaw, along, across, up) => new T.V(o.x + Math.sin(yaw) * along + Math.cos(yaw) * across, o.y + up, o.z + Math.cos(yaw) * along - Math.sin(yaw) * across);
  T.sun = (x, y, z) => g.sky.setSun(new T.V(x, y, z));
  T.safe = () => { const p = g.player; p.iFrames = 99; p.health = p.maxHealth; };
  /** One frame of a shot: n game steps, the hero kept safe, stray enemies cleared. */
  T.tick = (n = 2, dt = 1 / 60) => { for (let i = 0; i < n; i++) { T.safe(); T.clearOthers(); g.update(dt); g.input.endFrame(); } };
  /** A friend standing beside the hero (the co-op shot): another hero's model, drawing a bow. */
  T.friend = (id, x, z, yaw) => {
    const M = g.player.model.constructor;
    const m = new M(window.SHOT.looks[id]);
    m.addTo(g.scene);
    m.root.position.set(x, T.ground(x, z), z);
    m.root.rotation.y = yaw;
    const anim = { dt: 1 / 60, speed: 0, moveX: 0, moveZ: 1, grounded: true, verticalVelocity: 0, crouch: 0, sprint: false, upper: 'bow', action: 0, actionStage: 0, aimPitch: 0.05, lookYaw: 0, roll: -1, fall: 0, flinch: 0, seated: null, groundAt: T.ground };
    return { m, anim, yaw, x, z };
  };
  T.pose = (f, draw, dt) => {
    f.anim.dt = dt;
    f.anim.action = draw;
    f.m.update(f.anim, T.dir(f.yaw), true);
  };
})();
'ok';
