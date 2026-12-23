import { rng } from '../game/format';
import { COL, JUNK, ROAD, TRAVEL_SLOT, isLeft, mx, onRoad, pathAt, pathS, roadCenterX, roadPath, tipY } from './layout';
import { neglected, type Prop, type Theme } from './themes';

export const X0 = -1500;
export const X1 = COL + 1500;
const Y0 = -720;
const Y1 = 4860;

interface Blob { x: number; y: number; rx: number; ry: number; a: number; k: number[] }
interface Tuft { x: number; y: number; n: number; dark: boolean; s: number }
export interface Placed { k: string; x: number; y: number; w: number; ph: number; near: boolean }

export interface Bulb { x: number; y: number; c: string }
export interface Scenery {
  stones: Blob[]; tufts: Tuft[]; patches: Blob[]; rims: Tuft[]; props: Placed[];
  /** Награды рейтинга: цветы вдоль дороги, столбики с гирляндой, узор мостовой. И трещины, пока улица заброшена. */
  flora: (Bulb & { s: number })[]; pegs: [number, number][][]; bulbs: Bulb[]; tiles: [number, number][]; cracks: [number, number][][];
}

/** Зона, где стоят киоск, повар, очередь или табличка: сюда декор не ставим. */
function busy(x: number, y: number) {
  for (let i = -1; i <= TRAVEL_SLOT + 1; i++) {
    const t = tipY(i);
    const lx = isLeft(i) ? x : COL - x;
    if (lx > -10 && lx < 470 && y > t - 175 && y < t + 185) return true;
  }
  return false;
}

export function makeScenery(theme: Theme, seed: number): Scenery {
  const r = rng(seed * 977 + 13);
  const pick = (list: Prop[]) => {
    let v = r() * list.reduce((a, p) => a + p[2], 0);
    return list.find((p) => (v -= p[2]) < 0) ?? list[0];
  };

  const stones: Blob[] = [];
  const addStones = (tries: number, r0: number, r1: number) => {
    for (let n = 0; n < tries; n++) {
      const y = Y0 + r() * (Y1 - Y0);
      const rx = r0 + r() * (r1 - r0);
      const x = roadCenterX(y) + (r() - 0.5) * (ROAD * 2 - rx * 1.1);
      const ry = rx * (0.56 + r() * 0.12);
      if (stones.every((s) => Math.hypot((s.x - x) / (s.rx + rx + 9), (s.y - y) / (s.ry + ry + 7)) > 1)) {
        stones.push({ x, y, rx, ry, a: -0.35 + r() * 0.5, k: Array.from({ length: 9 }, () => 0.86 + r() * 0.24) });
      }
    }
  };
  addStones(620, 40, 64);
  addStones(1000, 22, 38);
  addStones(1300, 9, 17);

  const tufts: Tuft[] = [];
  for (let n = 0; n < 1500; n++) {
    const x = X0 + r() * (X1 - X0);
    const y = Y0 + r() * (Y1 - Y0);
    if (!onRoad(x, y, 34)) tufts.push({ x, y, n: r() < 0.3 ? 2 : 3, dark: false, s: 0.8 + r() * 0.5 });
  }
  const rims: Tuft[] = [];
  for (let y = Y0; y < Y1; y += 34 + r() * 60) {
    const side = r() < 0.5 ? -1 : 1;
    const x = roadCenterX(y) + side * (ROAD + 12);
    rims.push({ x, y: y + 4, n: 1 + Math.floor(r() * 3), dark: true, s: 0.8 + r() * 0.4 });
  }

  const patches: Blob[] = [];
  for (let n = 0; n < 380; n++) {
    const rx = 90 + r() * 190;
    patches.push({
      x: X0 + r() * (X1 - X0), y: Y0 + r() * (Y1 - Y0), rx, ry: rx * 0.36, a: r() < 0.5 ? -0.51 : 0.51,
      k: Array.from({ length: 9 }, () => 0.8 + r() * 0.34),
    });
  }

  const props: Placed[] = [];
  const put = (p: Prop, x: number, y: number, scale = 1, near = true) =>
    props.push({ k: p[0], x, y, w: p[1] * scale, ph: r() * 6.28, near });

  // Обрамление каждого островка: композиция повторяет референс.
  for (let i = -2; i <= TRAVEL_SLOT + 2; i++) {
    const t = tipY(i);
    put(theme.tall, mx(i, -26 + r() * 10), t - 170 + r() * 16);
    put(theme.bush, mx(i, -16 + r() * 10), t + 236 + r() * 14, 0.9);
    put(theme.tall, mx(i, 1030), t - 60 + r() * 24, 0.92);
    put(theme.bush, mx(i, 1012), t + 110 + r() * 24, 0.8);
  }
  // Лес за пределами колонки: виден на широких экранах.
  const cells = new Map<string, Placed>();
  for (let n = 0; n < 7800; n++) {
    const right = r() < 0.5;
    const d = 26 + r() ** 1.25 * 1440;
    const x = right ? COL + d : -d;
    const y = Y0 + r() * (Y1 - Y0);
    if (busy(x, y)) continue;
    const p = pick(theme.forest);
    const gap = 66 + p[1] * 0.22;
    const cx = Math.floor(x / 150);
    const cy = Math.floor(y / 150);
    let free = true;
    for (let a = -1; a <= 1 && free; a++) {
      for (let b = -1; b <= 1 && free; b++) {
        for (let c = 0; c < 6; c++) {
          const o = cells.get(`${cx + a}:${cy + b}:${c}`);
          if (!o) break;
          if (Math.hypot(o.x - x, (o.y - y) * 1.45) < gap) free = false;
        }
      }
    }
    if (!free) continue;
    put(p, x, y, 0.86 + r() * 0.34, false);
    for (let c = 0; c < 6; c++) {
      const key = `${cx}:${cy}:${c}`;
      if (!cells.has(key)) {
        cells.set(key, props[props.length - 1]);
        break;
      }
    }
  }
  props.sort((a, b) => a.y - b.y);

  const s0 = pathS(Y0 + 60);
  const s1 = pathS(Y1 - 90);
  const clear = (x: number, y: number) => JUNK.every((p) => Math.hypot(p.x - x, (p.y - 14 - y) * 1.5) > 46);
  const flora: Scenery['flora'] = [];
  for (let s = s0; s < s1; s += 31) {
    const [cx, cy] = pathAt(s);
    for (const d of [-1, 1]) {
      const x = cx + d * (ROAD + 13 + r() * 12);
      const y = cy + r() * 16;
      if (r() < 0.82 && clear(x, y)) flora.push({ x, y, c: BLOOM[Math.floor(r() * BLOOM.length)], s: 0.75 + r() * 0.5 });
    }
  }
  const pegs: Scenery['pegs'] = [[], []];
  const bulbs: Bulb[] = [];
  for (let s = s0; s < s1; s += 96) {
    const [cx, cy] = pathAt(s);
    [-1, 1].forEach((d, k) => {
      const at: [number, number] = [cx + d * (ROAD + 7), cy];
      const prev = pegs[k][pegs[k].length - 1];
      if (prev) for (const q of [0.25, 0.5, 0.75]) bulbs.push({ x: prev[0] + (at[0] - prev[0]) * q, y: prev[1] + (at[1] - prev[1]) * q - 27 + Math.sin(q * Math.PI) * 13, c: LIGHTS[bulbs.length % LIGHTS.length] });
      pegs[k].push(at);
    });
  }
  const tiles: Scenery['tiles'] = [];
  for (let s = s0 + 40; s < s1; s += 112) tiles.push(pathAt(s));
  const cracks: Scenery['cracks'] = [];
  for (let n = 0; n < 110; n++) {
    const y = Y0 + r() * (Y1 - Y0);
    let p: [number, number] = [roadCenterX(y) + (r() - 0.5) * 170, y];
    const line = [p];
    for (let k = 0; k < 4; k++) line.push((p = [p[0] + (r() - 0.5) * 46, p[1] + 9 + r() * 15]));
    cracks.push(line);
  }
  return { stones, tufts, patches, rims, props, flora, pegs, bulbs, tiles, cracks };
}

const BLOOM = ['#ff8fb4', '#ffd94a', '#ffffff', '#ff7a5e', '#b79bff'];
const LIGHTS = ['#ffd23c', '#ff7d63', '#79d0ff', '#a6ea6e'];

function blob(ctx: CanvasRenderingContext2D, b: Blob) {
  const n = b.k.length;
  const cos = Math.cos(b.a);
  const sin = Math.sin(b.a);
  const pt = (i: number) => {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * b.rx * b.k[i % n];
    const y = Math.sin(a) * b.ry * b.k[i % n];
    return [b.x + x * cos - y * sin, b.y + x * sin + y * cos];
  };
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i);
    const [u, v] = pt((i + 1) % n);
    if (i === 0) {
      const [w, z] = pt(n - 1);
      ctx.moveTo((x + w) / 2, (y + z) / 2);
    }
    ctx.quadraticCurveTo(x, y, (x + u) / 2, (y + v) / 2);
  }
  ctx.closePath();
}

/** Вертикальная «капсула» — фирменный штрих травы из референса. */
export function capsule(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = w / 2;
  ctx.moveTo(x - r, y);
  ctx.lineTo(x - r, y - h + r);
  ctx.arc(x, y - h + r, r, Math.PI, 0);
  ctx.lineTo(x + r, y);
}

/** Рисует полосу земли в текущей системе координат мира. */
export function paintGround(ctx: CanvasRenderingContext2D, look: Theme, sc: Scenery, stars: number, x: number, y: number, w: number, h: number) {
  const theme = stars ? look : neglected(look);
  const inside = (bx: number, by: number, m: number) => bx > x - m && bx < x + w + m && by > y - m && by < y + h + m;
  ctx.fillStyle = theme.grass;
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);

  ctx.fillStyle = theme.patch;
  ctx.globalAlpha = 0.6;
  for (const p of sc.patches) {
    if (!inside(p.x, p.y, 330)) continue;
    blob(ctx, p);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const t of sc.tufts) {
    if (!inside(t.x, t.y, 40)) continue;
    const g = ctx.createLinearGradient(0, t.y - 30 * t.s, 0, t.y);
    g.addColorStop(0, theme.blade);
    g.addColorStop(1, theme.blade + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let k = 0; k < t.n; k++) capsule(ctx, t.x + (k - 1) * 15 * t.s, t.y + (k === 1 ? -7 : k * 2) * t.s, 10 * t.s, (k === 1 ? 26 : 19) * t.s);
    ctx.fill();
  }

  ctx.lineJoin = 'round';
  ctx.strokeStyle = theme.rim;
  ctx.lineWidth = 30;
  roadPath(ctx);
  ctx.stroke();
  ctx.fillStyle = theme.rim;
  ctx.beginPath();
  for (const t of sc.rims) {
    if (!inside(t.x, t.y, 40)) continue;
    for (let k = 0; k < t.n; k++) capsule(ctx, t.x + (k - 0.5) * 14 * t.s, t.y + k * 3, 9.5 * t.s, (k === 1 ? 27 : 19) * t.s);
  }
  ctx.fill();

  roadPath(ctx);
  ctx.fillStyle = theme.road;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = theme.stone;
  for (const s of sc.stones) {
    if (!inside(s.x, s.y, 90)) continue;
    blob(ctx, s);
    ctx.fill();
  }
  if (stars === 0) {
    ctx.strokeStyle = 'rgba(74,58,48,.38)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const c of sc.cracks) {
      if (!inside(c[0][0], c[0][1], 90)) continue;
      c.forEach(([a, b], k) => (k ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
    }
    ctx.stroke();
  }
  if (stars >= 4) {
    for (const [a, b] of sc.tiles) {
      if (!inside(a, b, 40)) continue;
      ctx.fillStyle = 'rgba(255,240,205,.92)';
      ctx.strokeStyle = 'rgba(150,120,90,.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a, b + 13);
      ctx.bezierCurveTo(a - 34, b - 4, a - 17, b - 22, a, b - 9);
      ctx.bezierCurveTo(a + 17, b - 22, a + 34, b - 4, a, b + 13);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
  roadPath(ctx);
  ctx.strokeStyle = theme.edge;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  if (stars >= 2) {
    for (const f of sc.flora) {
      if (!inside(f.x, f.y, 20)) continue;
      const q = 4.6 * f.s;
      ctx.fillStyle = '#5f9a24';
      ctx.fillRect(f.x - 1.4, f.y - 2, 2.8, 12 * f.s);
      ctx.fillStyle = f.c;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.moveTo(f.x + Math.cos(a) * q + q, f.y - 4 + Math.sin(a) * q);
        ctx.arc(f.x + Math.cos(a) * q, f.y - 4 + Math.sin(a) * q, q, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.fillStyle = f.c === '#ffd94a' ? '#c9691c' : '#ffb52e';
      ctx.beginPath();
      ctx.arc(f.x, f.y - 4, q * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (stars >= 3) {
    for (const side of sc.pegs) {
      ctx.strokeStyle = '#6b4a38';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      side.forEach(([a, b], k) => {
        if (!k) return ctx.moveTo(a, b - 27);
        const [c, d] = side[k - 1];
        ctx.quadraticCurveTo((a + c) / 2, (b + d) / 2 - 1, a, b - 27);
      });
      ctx.stroke();
      for (const [a, b] of side) {
        if (!inside(a, b, 30)) continue;
        ctx.fillStyle = '#8a6148';
        ctx.strokeStyle = '#4d2f22';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.rect(a - 3.6, b - 30, 7.2, 32);
        ctx.fill();
        ctx.stroke();
      }
    }
    for (const b of sc.bulbs) {
      if (!inside(b.x, b.y, 12)) continue;
      ctx.fillStyle = b.c;
      ctx.strokeStyle = 'rgba(90,42,22,.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
