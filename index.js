// Dice Tray for Grid Zero. Import this file in Cyberdeck → Modules.
const MODULE_ID = 'ext.dice-tray';
const TRAY_KIND = `${MODULE_ID}:tray`;
const HELP_ID = `${MODULE_ID}:manual`;
const OWNER = Symbol(MODULE_ID);
const SIDES = [4, 6, 8, 10, 12, 20, 100];
const SIZES = { small: 0.32, medium: 0.55, large: 0.95 };
const MAX_DICE = 40; // in one throw; a d100 counts as two, because it is two ten-sided dice
const MAX_TABLE = 60; // lying around in all; past this the oldest go first
const COLORS = {
  4: '#2fd6a3',
  6: '#ff5d73',
  8: '#ffb13d',
  10: '#4aa8ff',
  12: '#b56bff',
  20: '#6d4dff',
  100: '#ff7ad9',
};

// ---------- dice shapes ----------

function dieVertices(sides) {
  const p = (1 + Math.sqrt(5)) / 2,
    q = 1 / p,
    v = [];
  if (sides === 4)
    return [
      [1, 1, 1],
      [1, -1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
    ];
  if (sides === 6) {
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) v.push([x, y, z]);
    return v;
  }
  if (sides === 8)
    return [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
  if (sides === 10) {
    // Pentagonal trapezohedron: ten kites. The zig-zag height makes every kite flat.
    const c = Math.cos(Math.PI / 5),
      h = 0.105,
      apex = (h * (1 + c)) / (1 - c);
    for (let i = 0; i < 10; i++)
      v.push([Math.cos((i * Math.PI) / 5), i % 2 ? h : -h, Math.sin((i * Math.PI) / 5)]);
    v.push([0, apex, 0], [0, -apex, 0]);
    return v;
  }
  if (sides === 12) {
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) v.push([x, y, z]);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) v.push([0, a * q, b * p], [a * q, b * p, 0], [a * p, 0, b * q]);
    return v;
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) v.push([0, a, b * p], [a, b * p, 0], [a * p, 0, b]);
  return v;
}

// Every flat face of a convex solid, as ordered vertex loops.
function hullFaces(THREE, verts) {
  const faces = [],
    n = new THREE.Vector3(),
    e1 = new THREE.Vector3(),
    e2 = new THREE.Vector3();
  for (let a = 0; a < verts.length; a++)
    for (let b = a + 1; b < verts.length; b++)
      for (let c = b + 1; c < verts.length; c++) {
        n.crossVectors(e1.subVectors(verts[b], verts[a]), e2.subVectors(verts[c], verts[a]));
        if (n.lengthSq() < 1e-9) continue;
        n.normalize();
        let d = n.dot(verts[a]);
        if (d < 0) {
          n.negate();
          d = -d;
        }
        if (verts.some((v) => n.dot(v) > d + 1e-4)) continue;
        if (faces.some((f) => f.normal.dot(n) > 0.9999)) continue;
        const loop = verts.map((v, i) => i).filter((i) => Math.abs(n.dot(verts[i]) - d) < 1e-3);
        const center = loop
          .reduce((s, i) => s.add(verts[i]), new THREE.Vector3())
          .multiplyScalar(1 / loop.length);
        const u = verts[loop[0]].clone().sub(center).normalize(),
          w = new THREE.Vector3().crossVectors(n, u);
        loop.sort((i, j) => {
          const angle = (k) => {
            const r = verts[k].clone().sub(center);
            return Math.atan2(r.dot(w), r.dot(u));
          };
          return angle(i) - angle(j);
        });
        faces.push({ normal: n.clone(), center, loop });
      }
  return faces;
}

// Opposite faces add up to sides + 1, as on real dice, and neighbours are kept far apart in value.
function numberFaces(faces, sides) {
  if (sides === 4) {
    faces.forEach((f, i) => {
      f.value = i + 1;
    });
    return;
  }
  const order = [],
    left = [...faces];
  let low = 1,
    high = sides;
  left.sort(
    (a, b) =>
      b.normal.y - a.normal.y || Math.atan2(a.normal.z, a.normal.x) - Math.atan2(b.normal.z, b.normal.x),
  );
  while (left.length) {
    const face = order.length
      ? left.reduce((best, f) =>
          f.normal.dot(order.at(-1).normal) < best.normal.dot(order.at(-1).normal) ? f : best,
        )
      : left[0];
    left.splice(left.indexOf(face), 1);
    const other = left.reduce((best, f) =>
      f.normal.dot(face.normal) < best.normal.dot(face.normal) ? f : best,
    );
    left.splice(left.indexOf(other), 1);
    const flip = order.length % 4 >= 2;
    face.value = flip ? low : high;
    other.value = flip ? high : low;
    low++;
    high--;
    order.push(face, other);
  }
}

// `part` turns a d10 into one half of a d100: 'tens' reads 00 to 90, 'ones' reads 0 to 9.
function buildDie(THREE, sides, part = null) {
  const verts = dieVertices(sides).map((v) => new THREE.Vector3(...v));
  const longest = Math.max(...verts.map((v) => v.length()));
  for (const v of verts) v.multiplyScalar(1 / longest);
  const faces = hullFaces(THREE, verts);
  numberFaces(faces, sides);
  for (const f of faces) {
    if (part) f.value = (f.value % 10) * (part === 'tens' ? 10 : 1);
    f.text = part === 'tens' && !f.value ? '00' : String(f.value);
  }
  const cell = 256,
    cols = Math.ceil(Math.sqrt(faces.length)),
    rows = Math.ceil(faces.length / cols);
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const g = canvas.getContext('2d'),
    glow = document.createElement('canvas');
  glow.width = canvas.width;
  glow.height = canvas.height;
  const e = glow.getContext('2d');
  e.fillStyle = '#000';
  e.fillRect(0, 0, glow.width, glow.height);
  const base = new THREE.Color(COLORS[part ? 100 : sides]),
    dark = base.clone().multiplyScalar(0.42).getStyle(),
    mid = base.getStyle();
  const pos = [],
    uv = [],
    nor = [];
  faces.forEach((face, index) => {
    const { normal, center, loop, text } = face,
      ox = (index % cols) * cell,
      oy = Math.floor(index / cols) * cell;
    // "Up" for the numeral points at a corner, except on d6 where it points at an edge.
    const up =
      sides === 6
        ? verts[loop[0]].clone().add(verts[loop[1]]).multiplyScalar(0.5).sub(center).normalize()
        : (sides === 10
            ? loop.map((i) => verts[i]).reduce((a, b) => (Math.abs(b.y) > Math.abs(a.y) ? b : a))
            : verts[loop[0]]
          )
            .clone()
            .sub(center)
            .normalize();
    const right = new THREE.Vector3().crossVectors(up, normal).normalize();
    const flat = loop.map((i) => {
      const r = verts[i].clone().sub(center);
      return [r.dot(right), r.dot(up)];
    });
    const reach = Math.max(...flat.map(([x, y]) => Math.hypot(x, y))),
      k = (cell / 2 - 6) / reach;
    const px = flat.map(([x, y]) => [ox + cell / 2 + x * k, oy + cell / 2 - y * k]);
    g.save();
    g.beginPath();
    px.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    const shade = g.createRadialGradient(
      ox + cell / 2,
      oy + cell / 2,
      8,
      ox + cell / 2,
      oy + cell / 2,
      cell / 2,
    );
    shade.addColorStop(0, mid);
    shade.addColorStop(1, dark);
    g.fillStyle = shade;
    g.fill();
    g.lineJoin = 'round';
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(255,255,255,.72)';
    g.stroke();
    g.restore();
    e.beginPath();
    px.forEach(([x, y], i) => (i ? e.lineTo(x, y) : e.moveTo(x, y)));
    e.closePath();
    e.lineWidth = 7;
    e.lineJoin = 'round';
    e.strokeStyle = '#8b8b8b';
    e.stroke();
    const inner =
      Math.min(
        ...flat.map(([x, y], i) => {
          const [x2, y2] = flat[(i + 1) % flat.length];
          return Math.abs(x * y2 - x2 * y) / Math.hypot(x2 - x, y2 - y);
        }),
      ) * k;
    const write = (text, x, y, size, turn = 0) => {
      for (const [ctx, color] of [
        [g, '#fff'],
        [e, '#fff'],
      ]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.font = `800 ${size}px "Avenir Next", "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = color;
        ctx.fillText(text, 0, size * 0.05);
        if (text === '6' || text === '9') ctx.fillRect(-size * 0.26, size * 0.46, size * 0.52, size * 0.075);
        ctx.restore();
      }
    };
    if (sides === 4) {
      // A d4 is read at its top point: each corner carries the number of the face it does not touch.
      loop.forEach((vertex, i) => {
        const [x, y] = flat[i],
          opposite = faces.find((f) => !f.loop.includes(vertex)).value;
        write(
          String(opposite),
          ox + cell / 2 + x * k * 0.52,
          oy + cell / 2 - y * k * 0.52,
          56,
          Math.atan2(x, y),
        );
      });
    } else
      write(
        text,
        ox + cell / 2,
        oy + cell / 2 + (sides === 10 ? 12 : 0),
        inner * (sides === 6 ? 1.25 : text.length > 1 ? 0.98 : 1.12),
      );
    for (let i = 1; i < loop.length - 1; i++)
      for (const j of [0, i, i + 1]) {
        pos.push(...verts[loop[j]].toArray());
        nor.push(...normal.toArray());
        uv.push(px[j][0] / canvas.width, 1 - px[j][1] / canvas.height);
      }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const map = new THREE.CanvasTexture(canvas),
    emissiveMap = new THREE.CanvasTexture(glow);
  for (const t of [map, emissiveMap]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
  }
  const material = new THREE.MeshStandardMaterial({
    map,
    emissiveMap,
    emissive: '#ffffff',
    emissiveIntensity: 0.42,
    roughness: 0.28,
    metalness: 0.08,
  });
  return {
    sides,
    verts,
    faces,
    geometry,
    material,
    dispose() {
      geometry.dispose();
      material.dispose();
      map.dispose();
      emissiveMap.dispose();
    },
  };
}

// ---------- dice notation ----------

const bodies = (dice) => dice.reduce((n, s) => n + (s === 100 ? 2 : 1), 0);

function parseRoll(text) {
  const source = String(text || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/d%/g, 'd100');
  if (source.length > 512 || !source || !/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(source)) return null;
  const dice = [];
  let modifier = 0;
  for (const part of source.match(/[+-]?[^+-]+/g)) {
    const sign = part[0] === '-' ? -1 : 1,
      body = part.replace(/^[+-]/, '');
    if (!body.includes('d')) {
      modifier += sign * Number(body);
      continue;
    }
    const [prefix, suffix] = body.split('d');
    const count = prefix === '' ? 1 : Number(prefix),
      sides = Number(suffix);
    if (!Number.isInteger(count) || count < 1 || count > MAX_DICE) return null;
    if (!SIDES.includes(sides) || sign < 0) return null;
    for (let i = 0; i < count; i++) dice.push(sides);
    if (bodies(dice) > MAX_DICE) return null;
  }
  return dice.length && Number.isSafeInteger(modifier) && Math.abs(modifier) < 10000
    ? { dice, modifier }
    : null;
}

function describeRoll({ dice, modifier }) {
  const counts = SIDES.map((s) => [dice.filter((d) => d === s).length, s])
    .filter(([n]) => n)
    .map(([n, s]) => `${n}d${s}`)
    .join(' + ');
  return counts + (modifier ? ` ${modifier > 0 ? '+' : '−'} ${Math.abs(modifier)}` : '');
}

// ---------- the module ----------

export const manifest = {
  id: 'ext.dice-tray',
  name: 'Dice Tray',
  version: '0.1.0',
  description: 'Roll d4 through d100 with Grid physics, modifiers and a local roll history.',
  author: 'TheCuriousNerd',
  dependencies: ['core.ui', 'core.scene', 'core.physics', 'core.console'],
};

export default {
  onLoad(grid, ctx) {
    this.paused = false;
    this.grid = grid;
    this.ctx = ctx;
    this.THREE = window.THREE;
    this.api = Object.fromEntries(Object.entries(this.methods).map(([name, fn]) => [name, fn.bind(this)]));
    this.kits = new Map();
    this.dice = new Map();
    this.rolls = new Set();
    this.labels = new Set();
    this.panes = new Set();
    const kept = ctx.previousState || {};
    this.history = kept.history || [];
    this.picks = kept.picks || { 20: 1 };
    this.modifier = kept.modifier || 0;
    this.size = grid.storage.get('size', 'medium');
    this.keep = grid.storage.get('keepDice', true) !== false;
    this.serial = 0;
    this.clock = 0;
    this.random = Math.random;
    this.muted = false;
    this.group = new this.THREE.Group();
    this.group.name = 'grid-dice-set';
    this._scene()?.scene?.add(this.group);

    const ui = grid.modules.get('core.ui').api,
      owner = { owner: grid.moduleId };
    this._styles();
    ctx.use(ui.registerWindowKind(TRAY_KIND, () => this._trayOptions()));
    ctx.use(
      ui.registerModuleAction(
        { id: `${MODULE_ID}:open`, label: 'Open dice tray', primary: true, run: () => this.api.openTray() },
        owner,
      ),
    );
    ctx.use(
      ui.registerPointerTool(
        {
          id: 'throw-dice',
          label: 'Throw dice',
          icon: 'play',
          onStart: ({ point }) => {
            if (point) this._quietly(this.api.roll(this._picked(), { target: point }));
          },
        },
        owner,
      ),
    );
    ctx.use(
      ui.registerHelpPage(
        {
          id: HELP_ID,
          title: 'Dice Tray',
          blurb: 'Roll real dice on the Grid floor.',
          order: 40,
          searchText: 'dice roll tabletop battle map d20 d100 percentile rpg board game',
          build: () => this._help(),
        },
        owner,
      ),
    );
    ctx.use(
      grid.modules.get('core.console')?.api?.registerCommand?.(
        'roll',
        (args) => {
          const roll = parseRoll(Array.isArray(args) ? args.join('') : args);
          const say = (text) => grid.modules.get('core.console')?.api?.log?.(text);
          if (!roll) return say('Try: roll 2d20+3   (d4, d6, d8, d10, d12, d20 and d100, up to 40 dice)');
          say(`Rolling ${describeRoll(roll)}…`);
          this._quietly(
            this.api
              .roll(roll)
              .then((r) =>
                say(
                  `${r.notation}: ${r.values.join(', ')}${r.modifier ? ` (${r.modifier > 0 ? '+' : ''}${r.modifier})` : ''} = ${r.total}`,
                ),
              ),
          );
        },
        'Roll physical dice, for example: roll 2d20+3',
        { ...owner, usage: 'roll <dice>', examples: ['roll d20', 'roll 2d6+3', 'roll d100'] },
      ),
    );
    grid.modules.on('layer:changed', () => {
      this.api.clear();
      ctx.setTimeout(() => this._refresh(), 800);
    });
    grid.modules.on('module:reloaded', ({ id }) => {
      if (id === 'core.physics' || id === 'core.scene') this._rebuildAfterReload(id);
    });
    if (kept.reopen) this.api.openTray();
  },

  onUnload(grid, { reloading } = {}) {
    const state = { history: this.history, picks: this.picks, modifier: this.modifier };
    state.reopen =
      reloading &&
      [...(grid.modules.get('core.ui')?.windowManager?.windows || [])].some(
        (w) => w.kind === TRAY_KIND && !w.entityId && !w.minimized,
      );
    this.paused = true;
    this.api.clear();
    this._closeTray();
    this.rolls.clear();
    grid.modules.get('core.physics')?.api?.unregisterPhysicsOwner?.(OWNER);
    this.group?.removeFromParent();
    for (const kit of this.kits.values()) kit.dispose();
    this.kits.clear();
    document.getElementById('grid-dice-styles')?.remove();
    if (reloading) return state;
  },

  onDisable() {
    this.paused = true;
    this.api.clear();
    this._closeTray();
  },
  onEnable() {
    this.paused = false;
    this._refresh();
  },
  _closeTray() {
    const windows = this.grid.modules.get('core.ui')?.windowManager?.windows || [];
    for (const win of [...windows]) if (win.kind === TRAY_KIND && !win.entityId) win.close();
  },

  // ---- frame ----

  onUpdate(delta) {
    const physics = this.grid.modules.get('core.physics')?.api;
    if (!physics) {
      if (this.dice.size) this.api.clear();
      return;
    }
    this.clock += delta;
    for (const die of this.dice.values()) {
      const state = physics.getBodyState(OWNER, die.id);
      if (!state) {
        this.api.clear();
        break;
      }
      die.mesh.position.copy(state.position);
      die.mesh.quaternion.set(state.rotation.x, state.rotation.y, state.rotation.z, state.rotation.w);
      // Knocked onto another face by a late die: read it again.
      if (die.value != null) {
        if (!this.rolls.has(die.roll) || this._read(die).value === die.value) continue;
        die.value = null;
        die.rest = null;
        die.still = 0;
        if (die.label) this._dropLabel(die.label);
        die.label = null;
      }
      const speed = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z),
        spin = Math.hypot(state.angularVelocity.x, state.angularVelocity.y, state.angularVelocity.z);
      const sample = Math.hypot(
        state.velocity.x - die.v.x,
        state.velocity.y - die.v.y,
        state.velocity.z - die.v.z,
      );
      if (sample > 1.1 && this.clock - die.lastHit > 0.05) {
        die.lastHit = this.clock;
        this._sound('dice', Math.min(1, sample / 9), die.sides);
      }
      die.v = state.velocity;
      const calm = state.sleeping || (speed < 0.09 && spin < 0.16);
      die.still = calm ? die.still + delta : 0;
      const age = this.clock - die.born,
        top = this._read(die),
        p = state.position;
      // At rest means flat, on one face, in one spot. Speed alone never reads zero while several dice share the floor.
      const rest = die.rest;
      if (top.lean > 0.012) die.rest = null;
      else if (
        !rest ||
        rest.value !== top.value ||
        Math.hypot(p.x - rest.x, p.y - rest.y, p.z - rest.z) > die.radius * 0.05
      )
        die.rest = { value: top.value, x: p.x, y: p.y, z: p.z, at: this.clock };
      if (die.still > 0.16 || age > 9 || (die.rest && this.clock - die.rest.at > 0.3)) {
        // Leaning on something: give it a small honest shove instead of guessing.
        if (top.lean > 0.12 && age < 9) {
          die.still = 0;
          physics.applyImpulse(OWNER, die.id, {
            x: (this.random() - 0.5) * 2 * die.mass,
            y: 2.4 * die.mass,
            z: (this.random() - 0.5) * 2 * die.mass,
          });
          continue;
        }
        die.value = top.value;
        this._settle(die);
      }
    }
    const up = (this._up ||= new this.THREE.Vector3()),
      camera = this._scene()?.api?.getInteractionCamera?.();
    if (camera) up.setFromMatrixColumn(camera.matrixWorld, 1);
    for (const label of [...this.labels]) {
      label.age += delta;
      const t = label.age,
        grow = Math.min(1, t / 0.22),
        ease = 1 + 2.6 * (grow - 1) ** 3 + 1.6 * (grow - 1) ** 2;
      const fade = label.life ? Math.max(0, Math.min(1, (label.life - t) / 0.4)) : 1;
      label.sprite.position
        .copy(label.at)
        .addScaledVector(up, label.lift * (0.85 + 0.15 * Math.min(1, t * 2)));
      label.sprite.position.y += label.lift * 0.4;
      label.sprite.scale.set(label.w * ease, label.h * ease, 1);
      label.sprite.material.opacity = fade;
      if (label.life && t > label.life) this._dropLabel(label);
    }
  },

  _read(die) {
    const n = (this._v ||= new this.THREE.Vector3()),
      low = die.sides === 4;
    let best = null,
      score = -2;
    for (const face of die.kit.faces) {
      const y = n.copy(face.normal).applyQuaternion(die.mesh.quaternion).y * (low ? -1 : 1);
      if (y > score) {
        score = y;
        best = face;
      }
    }
    return { value: best.value, lean: 1 - score, face: best };
  },

  // Oldest first, never a die whose throw is still being counted.
  _trim(coming = 0) {
    for (const old of [...this.dice.values()]) {
      if (this.dice.size + coming <= MAX_TABLE) break;
      if (!this.rolls.has(old.roll)) this._take(old);
    }
  },

  // Take one die off the table.
  _take(die) {
    this.grid?.modules?.get('core.physics')?.api?.removeBody?.(OWNER, die.id);
    die.mesh.removeFromParent();
    this.dice.delete(die.id);
    if (die.label) this._dropLabel(die.label);
    die.label = null;
  },

  _settle(die) {
    const roll = die.roll;
    if (!roll) return;
    if (roll.dice.length <= 12)
      die.label = this._label(
        this._read(die).face.text,
        die.mesh.position,
        die.radius * 1.75,
        die.sides === 20 && die.value === 20
          ? '#ffd45e'
          : die.sides === 20 && die.value === 1
            ? '#ff6b6b'
            : '#ffffff',
        die.radius * 1.5,
        3.6,
      );
    if (roll.dice.some((d) => d.value == null)) return;
    this.rolls.delete(roll);
    const values = roll.units.map((u) =>
        u.sides === 100 ? u.dice[0].value + u.dice[1].value || 100 : u.dice[0].value,
      ),
      total = values.reduce((a, b) => a + b, 0) + roll.modifier;
    const result = {
      notation: describeRoll({ dice: roll.units.map((u) => u.sides), modifier: roll.modifier }),
      values,
      modifier: roll.modifier,
      total,
    };
    this.history = [result, ...this.history].slice(0, 30);
    this._trim();
    this._sound('result', 1, total);
    this._refresh();
    this.grid.modules.emit?.('dice-tray:rolled', result);
    roll.resolve(result);
  },

  // ---- helpers ----

  _scene() {
    return this.grid.modules.get('core.scene');
  },
  _quietly(promise) {
    promise?.catch?.((error) => {
      if (!/cleared|unloaded/.test(error?.message))
        this.grid.modules.get('core.ui')?.api?.showNotification?.(error.message, 3000);
    });
  },
  _picked() {
    const dice = [];
    for (const s of SIDES) for (let i = 0; i < (this.picks[s] || 0); i++) dice.push(s);
    return { dice: dice.length ? dice : [20], modifier: this.modifier };
  },
  _kit(sides, part = null) {
    const key = part || sides;
    if (!this.kits.has(key)) this.kits.set(key, buildDie(this.THREE, sides, part));
    return this.kits.get(key);
  },
  _sound(kind, level, pitch) {
    if (this.muted) return;
    try {
      const audio = this.grid.modules.get('core.audio')?.api?.getListener?.()?.context;
      if (audio?.state !== 'running') return;
      const now = audio.currentTime,
        gain = audio.createGain();
      gain.connect(audio.destination);
      const hit = (f, length, volume, type = 'triangle') => {
        const o = audio.createOscillator(),
          g = audio.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, now);
        o.frequency.exponentialRampToValueAtTime(f * 0.6, now + length);
        g.gain.setValueAtTime(volume, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + length);
        o.connect(g).connect(gain);
        o.start(now);
        o.stop(now + length);
      };
      if (kind === 'dice') {
        hit(900 + Math.random() * 500, 0.05, 0.16 * level);
        hit(240 + Math.random() * 60, 0.09, 0.2 * level);
      } else
        [523, 784, 1047].forEach((f, i) => this.ctx.setTimeout(() => hit(f, 0.35, 0.05, 'sine'), i * 70));
    } catch {
      /* sound is optional */
    }
  },

  _label(text, at, lift, color, size, life = 0) {
    const T = this.THREE,
      canvas = document.createElement('canvas'),
      g = canvas.getContext('2d'),
      font = '800 150px "Avenir Next", "Segoe UI", Arial, sans-serif';
    g.font = font;
    canvas.width = Math.ceil(g.measureText(text).width) + 60;
    canvas.height = 200;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 26;
    g.strokeStyle = 'rgba(10,10,32,.85)';
    g.strokeText(text, canvas.width / 2, 104);
    g.fillStyle = color;
    g.fillText(text, canvas.width / 2, 104);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map, transparent: true, depthTest: false, toneMapped: false, fog: false }),
    );
    sprite.renderOrder = 50;
    sprite.raycast = () => {};
    sprite.position.copy(at);
    this.group.add(sprite);
    const label = {
      sprite,
      at: at.clone(),
      lift,
      h: size,
      w: (size * canvas.width) / canvas.height,
      age: 0,
      life,
    };
    sprite.scale.set(0.001, 0.001, 1);
    this.labels.add(label);
    return label;
  },
  _dropLabel(label) {
    if (!this.labels.delete(label)) return;
    label.sprite.removeFromParent();
    label.sprite.material.map.dispose();
    label.sprite.material.dispose();
  },

  _rebuildAfterReload(id) {
    if (id === 'core.scene') this._scene()?.scene?.add(this.group);
    else this.api.clear();
  },

  // ---- public ----  (bound to this module in onLoad, so other modules can call them directly)

  methods: {
    parse: parseRoll,

    /**
     * Throw dice. `what` is notation ("2d6+1", "d100") or { dice, modifier }. Resolves with the result once every die is at rest.
     * keep: leave earlier dice where they lie (the tray's "Keep dice" setting unless given). tag: a name for clear({ tag }).
     */
    roll(
      what,
      { target = null, from = null, size = this.size, power = 1, keep = this.keep, tag = null } = {},
    ) {
      const wanted = typeof what === 'string' ? parseRoll(what) : what;
      if (this.paused || this.ctx.signal.aborted) return Promise.reject(new Error('Dice Tray is inactive.'));
      if (
        !Array.isArray(wanted?.dice) ||
        !wanted.dice.length ||
        wanted.dice.length > MAX_DICE ||
        !Array.from(wanted.dice).every((s) => SIDES.includes(s)) ||
        !Number.isSafeInteger(wanted.modifier ?? 0) ||
        Math.abs(wanted.modifier ?? 0) >= 10000
      )
        return Promise.reject(new Error('Could not read that roll. Try 2d20+3.'));
      const physics = this.grid.modules.get('core.physics')?.api;
      if (!physics) return Promise.reject(new Error('Dice need Grid physics, which is switched off.'));
      const units = wanted.dice.map((sides) => ({ sides, dice: [] })),
        thrown = units.flatMap((unit) =>
          unit.sides === 100
            ? [
                [10, 'tens', unit],
                [10, 'ones', unit],
              ]
            : [[unit.sides, null, unit]],
        );
      if (thrown.length > MAX_DICE)
        return Promise.reject(new Error(`That is more than ${MAX_DICE} dice in one throw.`));
      if (!keep) this.api.clear();
      else {
        const active = [...this.rolls].reduce((sum, roll) => sum + roll.dice.length, 0);
        if (active + thrown.length > MAX_TABLE)
          return Promise.reject(new Error('Wait for the current dice to settle.'));
        this._trim(thrown.length);
      }
      const T = this.THREE,
        radius = typeof size === 'number' ? size : SIZES[size] || SIZES.medium,
        count = thrown.length;
      let goal = target ? new T.Vector3(target.x, target.y || 0, target.z) : null,
        start = from ? new T.Vector3(from.x, from.y, from.z) : null;
      if (!goal || !start) {
        const scene = this._scene().api,
          pose = scene.getPlayerPose?.() || { position: { x: 0, y: 0, z: 0 } },
          flat = scene.getViewMode?.() === 'flatland';
        const look = new T.Vector3(0, 0, -1);
        if (!flat) scene.getInteractionCamera?.()?.getWorldDirection?.(look);
        look.y = 0;
        if (look.lengthSq() < 0.01) look.set(0, 0, -1);
        look.normalize();
        const here = new T.Vector3(pose.position.x, 0, pose.position.z);
        goal ||= here.clone().addScaledVector(look, flat ? 0 : 5 + radius * 3);
        start ||= goal
          .clone()
          .addScaledVector(look, -(4 + radius * 3))
          .setY(goal.y + 1.5 + radius);
      }
      const roll = { modifier: wanted.modifier || 0, dice: [], units, tag };
      const promise = new Promise((resolve, reject) => Object.assign(roll, { resolve, reject }));
      const aim = goal.clone().sub(start);
      const reach = Math.hypot(aim.x, aim.z) || 1,
        dir = new T.Vector3(aim.x / reach, 0, aim.z / reach),
        side = new T.Vector3(-dir.z, 0, dir.x),
        rnd = this.random;
      const perRow = Math.max(1, Math.ceil(Math.sqrt(count)));
      thrown.forEach(([sides, part, unit], i) => {
        const kit = this._kit(sides, part),
          r = radius * (sides === 6 ? 0.98 : sides === 4 ? 1.12 : 1),
          id = `${MODULE_ID}:die:${++this.serial}`,
          mass = 1.1 * (r / 0.55) ** 2;
        const column = (i % perRow) - (perRow - 1) / 2,
          row = Math.floor(i / perRow);
        const p = start
          .clone()
          .addScaledVector(side, column * r * 2.15)
          .addScaledVector(dir, -row * r * 2.15);
        p.y += (row % 2) * r * 0.6 + rnd() * 0.2;
        p.y = Math.max(p.y, goal.y + r * 1.05);
        const q = new T.Quaternion().setFromEuler(new T.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3)),
          speed = (reach * 1.5 + 1.5) * power * (0.9 + rnd() * 0.25);
        const v = dir
          .clone()
          .multiplyScalar(speed)
          .addScaledVector(side, (rnd() - 0.5) * 1.4);
        v.y = 0.6 + rnd() * 1.2;
        const w = side
          .clone()
          .multiplyScalar((speed / r) * 0.85)
          .add(new T.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(9));
        physics.createBody(OWNER, {
          id,
          type: 'dynamic',
          mass,
          position: p,
          rotation: { x: q.x, y: q.y, z: q.z, w: q.w },
          velocity: v,
          angularVelocity: w,
          gravityScale: 1.9,
          friction: 0.42,
          restitution: 0.34,
          linearDamping: 0.12,
          angularDamping: 0.32,
          sleepDelay: 0.3,
          colliders: [
            {
              id: 'hull',
              shape: {
                type: 'convex',
                vertices: kit.verts.map((x) => ({ x: x.x * r, y: x.y * r, z: x.z * r })),
              },
            },
          ],
        });
        const mesh = new T.Mesh(kit.geometry, kit.material);
        mesh.scale.setScalar(r);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.position.copy(p);
        mesh.quaternion.copy(q);
        mesh.raycast = () => {};
        this.group.add(mesh);
        const die = {
          id,
          sides,
          part,
          kit,
          mesh,
          radius: r,
          mass,
          roll,
          value: null,
          still: 0,
          born: this.clock,
          lastHit: -1,
          v: { x: v.x, y: v.y, z: v.z },
        };
        this.dice.set(id, die);
        roll.dice.push(die);
        unit.dice.push(die);
      });
      this.rolls.add(roll);
      this._refresh();
      return promise;
    },

    /** Remove every die and number, or only the dice thrown with { tag }. */
    clear({ tag = null } = {}) {
      if (tag != null) {
        for (const roll of [...this.rolls])
          if (roll.tag === tag) {
            this.rolls.delete(roll);
            roll.reject(new Error('Dice cleared'));
          }
        for (const die of [...this.dice.values()]) if (die.roll.tag === tag) this._take(die);
        this._refresh();
        return;
      }
      for (const die of [...this.dice.values()]) this._take(die);
      for (const label of [...this.labels]) this._dropLabel(label);
      for (const roll of this.rolls) roll.reject(new Error('Dice cleared'));
      this.rolls.clear();
      this._refresh();
    },

    isRolling() {
      return this.rolls.size > 0;
    },
    /** Whether earlier dice stay on the table when new ones are thrown. */
    setKeep(value) {
      this.keep = value !== false;
      this.grid.storage.set('keepDice', this.keep);
      this._refresh();
    },
    getDice() {
      return [...this.dice.values()].map((d) => ({
        sides: d.part ? 100 : d.sides,
        part: d.part,
        value: d.value,
        position: d.mesh.position.toArray(),
        radius: d.radius,
      }));
    },
    getHistory() {
      return structuredClone(this.history);
    },
    setMuted(value) {
      this.muted = value === true;
    },

    openTray() {
      if (this.paused || this.ctx.signal.aborted) return null;
      const ui = this.grid.modules.get('core.ui')?.api,
        open = [...this.grid.modules.get('core.ui').windowManager.windows].find((w) => w.kind === TRAY_KIND);
      if (open) {
        open.minimized ? open.restore() : open.activate();
        return open;
      }
      return ui.createWindow({ kind: TRAY_KIND, params: {}, ...this._trayOptions() });
    },
  },

  // ---- dice tray ----

  _trayOptions() {
    const root = document.createElement('div');
    root.className = 'grid-dice-tray';
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const button = (cls, text, run, label) => {
      const b = el('button', cls, text);
      b.type = 'button';
      if (label) {
        b.title = label;
        b.setAttribute('aria-label', label);
      }
      b.addEventListener('click', run);
      return b;
    };
    const dice = el('div', 'grid-dice-set'),
      counts = new Map();
    const SHAPE = {
      4: '50,8 94,86 6,86',
      6: '14,14 86,14 86,86 14,86',
      8: '50,4 92,50 50,96 8,50',
      10: '50,4 94,42 82,72 50,96 18,72 6,42',
      12: '50,4 94,36 77,90 23,90 6,36',
      20: '50,3 91,26 91,74 50,97 9,74 9,26',
      100: '50,4 94,42 82,72 50,96 18,72 6,42',
    };
    for (const s of SIDES) {
      const b = button(
        'grid-dice-die',
        null,
        () => {
          this.picks[s] = Math.min(12, (this.picks[s] || 0) + 1);
          this._refresh();
        },
        s === 100 ? 'Add a d100: one die for the tens, one for the ones' : `Add a d${s}`,
      );
      b.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="${SHAPE[s]}" fill="${COLORS[s]}" fill-opacity=".28" stroke="${COLORS[s]}" stroke-width="6" stroke-linejoin="round"/><text x="50" y="${s === 4 ? 72 : 61}" text-anchor="middle" font-size="${s === 100 ? 27 : 31}" font-weight="800" fill="#fff">${s}</text></svg><span></span>`;
      b.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.picks[s] = Math.max(0, (this.picks[s] || 0) - 1);
        this._refresh();
      });
      counts.set(s, b.querySelector('span'));
      dice.append(b);
    }
    const formula = el('div', 'grid-dice-formula'),
      mod = el('div', 'grid-dice-mod'),
      modText = el('b');
    mod.append(
      button(
        '',
        '−',
        () => {
          this.modifier = Math.max(-99, this.modifier - 1);
          this._refresh();
        },
        'Lower the modifier',
      ),
      modText,
      button(
        '',
        '+',
        () => {
          this.modifier = Math.min(99, this.modifier + 1);
          this._refresh();
        },
        'Raise the modifier',
      ),
    );
    const undo = button(
        'grid-dice-undo',
        '×',
        () => {
          this.picks = {};
          this.modifier = 0;
          this._refresh();
        },
        'Clear selection (defaults to d20)',
      ),
      left = el('div', 'grid-dice-left');
    left.append(formula, undo);
    const line = el('div', 'grid-dice-line');
    line.append(left, mod);
    const roll = button('grid-dice-roll', 'Roll', () => this._quietly(this.api.roll(this._picked())));
    const total = el('div', 'grid-dice-total'),
      list = el('div', 'grid-dice-list'),
      foot = el('div', 'grid-dice-foot');
    const sizes = el('select');
    sizes.setAttribute('aria-label', 'Dice size');
    for (const s of Object.keys(SIZES)) {
      const o = el('option', '', s[0].toUpperCase() + s.slice(1));
      o.value = s;
      sizes.append(o);
    }
    sizes.addEventListener('change', () => {
      this.size = sizes.value;
      this.grid.storage.set('size', this.size);
    });
    const clear = button('', 'Clear dice', () => this.api.clear(), 'Take every die off the table');
    const keep = el('label', 'grid-dice-keep'),
      box = el('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => this.api.setKeep(box.checked));
    keep.append(box, el('span', '', 'Keep dice'));
    keep.title = 'On: every throw adds dice. Off: a new throw replaces the last one.';
    const options = el('div', 'grid-dice-options');
    options.append(keep, sizes);
    foot.append(clear);
    root.append(dice, line, roll, total, list, options, foot);
    const pane = {
      refresh: () => {
        for (const s of SIDES) {
          const n = this.picks[s] || 0;
          counts.get(s).textContent = n || '';
          counts.get(s).hidden = !n;
        }
        formula.textContent = describeRoll(this._picked());
        modText.textContent = this.modifier > 0 ? '+' + this.modifier : String(this.modifier);
        sizes.value = this.size;
        undo.hidden = !this.modifier && !Object.values(this.picks).some(Boolean);
        box.checked = this.keep;
        clear.disabled = !this.dice.size;
        clear.textContent = this.dice.size > 1 ? `Clear ${this.dice.size} dice` : 'Clear dice';
        const rolling = this.rolls.size > 0,
          last = this.history[0];
        roll.disabled = rolling || this.paused || bodies(this._picked().dice) > MAX_DICE;
        roll.textContent =
          bodies(this._picked().dice) > MAX_DICE ? 'Pick at most 40 dice' : rolling ? 'Rolling…' : 'Roll';
        total.textContent = rolling ? '…' : last ? last.total : '–';
        total.classList.toggle(
          'is-crit',
          !rolling &&
            last?.values.length === 1 &&
            ((last.values[0] === 20 && /d20\b/.test(last.notation)) ||
              (last.values[0] === 100 && /d100/.test(last.notation))),
        );
        list.replaceChildren(
          ...this.history.slice(0, 8).map((h) => {
            const row = el('div');
            row.append(
              el('span', '', h.notation),
              el('i', '', h.values.length > 10 ? `${h.values.length} dice` : h.values.join(' · ')),
              el('b', '', h.total),
            );
            return row;
          }),
        );
      },
    };
    this.panes.add(pane);
    pane.refresh();
    return {
      title: 'Dice Tray',
      content: root,
      width: 380,
      height: 520,
      resizable: true,
      onDispose: () => this.panes.delete(pane),
    };
  },
  _refresh() {
    for (const pane of this.panes || []) pane.refresh();
  },

  _help() {
    const page = document.createElement('div');
    page.innerHTML = `<p>Dice are solid objects. They bounce off whatever is in the way, and the number on top is your result.</p>
<h3>Rolling</h3><ul><li>Open the <b>Dice Tray</b> from Cyberdeck → Modules → Dice Tray. Click a die to add it, right-click to take one away. Use × to clear your selection. An empty tray rolls one d20.</li>
<li>In the Console, type <code>roll 2d20+3</code>.</li><li>In Pointer Tools or the Flatland toolbar, pick <b>Throw dice</b> and click where they should land.</li>
<li>Thrown dice stay on the table. <b>Clear dice</b> takes them away, or turn off <b>Keep dice</b> to have each throw replace the last. Past ${MAX_TABLE} dice, the oldest are removed.</li>
<li>A <b>d100</b> is two ten-sided dice, one for the tens and one for the ones. 00 and 0 together are 100.</li></ul>
<p>Dice are visible only to you. Read out your roll or use chat.</p>`;
    return page;
  },

  _styles() {
    document.getElementById('grid-dice-styles')?.remove();
    const style = document.createElement('style');
    style.id = 'grid-dice-styles';
    style.textContent = `.grid-dice-tray{display:flex;flex-direction:column;gap:8px;height:100%;overflow:auto;box-sizing:border-box;padding:4px;color:#e9ecff;font:500 14px "Avenir Next","Segoe UI",system-ui,sans-serif}
.grid-dice-tray button{font:inherit;color:inherit;cursor:pointer;border:0;background:#262842;border-radius:8px;padding:7px 11px}.grid-dice-tray button:hover{background:#343762}.grid-dice-tray button:focus-visible{outline:2px solid #7cc7ff;outline-offset:2px}
.grid-dice-set{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.grid-dice-tray .grid-dice-die{position:relative;padding:5px;background:none;border-radius:10px}.grid-dice-tray .grid-dice-die:hover{background:#23253f}.grid-dice-die svg{display:block;width:100%}
.grid-dice-die span{position:absolute;top:0;right:0;min-width:18px;height:18px;line-height:18px;border-radius:9px;background:#fff;color:#14152b;font-size:12px;font-weight:800;text-align:center}
.grid-dice-line{display:flex;align-items:center;justify-content:space-between;gap:10px}.grid-dice-formula{font-size:17px;font-weight:700}.grid-dice-mod{display:flex;align-items:center;gap:8px}.grid-dice-mod b{min-width:26px;text-align:center}
.grid-dice-tray .grid-dice-roll{background:#6d4dff;font-size:19px;font-weight:800;padding:12px}.grid-dice-tray .grid-dice-roll:hover{background:#8064ff}
.grid-dice-total{text-align:center;font-size:50px;line-height:1;font-weight:800}.grid-dice-total.is-crit{color:#ffd45e}
.grid-dice-list{flex:1 1 0;min-height:31px;overflow:auto;display:flex;flex-direction:column;gap:3px}.grid-dice-list div{display:grid;grid-template-columns:auto 1fr auto;gap:12px;padding:5px 8px;border-radius:6px}.grid-dice-list div:first-child{background:#23253f}.grid-dice-list i{font-style:normal;color:#aab0d8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.grid-dice-left{display:flex;align-items:center;gap:8px;min-width:0}.grid-dice-tray .grid-dice-undo{padding:0;width:24px;height:24px;border-radius:12px;flex:none}.grid-dice-tray [hidden]{display:none}.grid-dice-tray button:disabled{opacity:.45;cursor:default}.grid-dice-keep{display:flex;align-items:center;gap:9px;cursor:pointer}.grid-dice-keep input{width:18px;height:18px;margin:0;accent-color:#7c61ff}
.grid-dice-foot{display:flex;gap:8px}.grid-dice-foot button{white-space:nowrap;flex:1}.grid-dice-options{display:flex;align-items:center;justify-content:space-between;gap:10px}.grid-dice-options select{font:inherit;color:inherit;background:#262842;border:0;border-radius:8px;padding:6px 8px}`;
    document.head.append(style);
  },
};
