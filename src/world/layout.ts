/*
 * Геометрия улицы в условных единицах: ширина колонки 1000.
 * Киоски стоят у краёв, дорога петляет по центру, а между ними остаются лужайки под украшения.
 */
export const COL = 1000;
const STEP = 360;
const XL = 372;
const XR = 628;
const HALF = 106;
export const ROAD = 104;

/** 8 киосков + площадка «Новый город» на вершине улицы. */
export const TRAVEL_SLOT = 8;
const TIP0 = 3500;
export const WORLD_BOTTOM = TIP0 + 540;
export const WORLD_TOP = TIP0 - TRAVEL_SLOT * STEP - 640;
/** Центр киоска на левой стороне. */
export const SX = 172;

/** Y передней кромки площадки, на которой стоит киоск i (0 — самый нижний). */
export const tipY = (i: number) => TIP0 - i * STEP;
export const isLeft = (i: number) => ((i % 2) + 2) % 2 === 0;
/** Зеркалит X для киосков на правой стороне. */
export const mx = (i: number, x: number) => (isLeft(i) ? x : COL - x);

type Pt = [number, number];

const center: Pt[] = [];
for (let i = 12; i >= -4; i--) {
  const x = isLeft(i) ? XR : XL;
  center.push([x, tipY(i) - HALF], [x, tipY(i) + HALF]);
}

const cum: number[] = [0];
for (let k = 1; k < center.length; k++) {
  cum.push(cum[k - 1] + Math.hypot(center[k][0] - center[k - 1][0], center[k][1] - center[k - 1][1]));
}
export const PATH_LEN = cum[cum.length - 1];

/** Точка осевой линии на расстоянии s от начала (сверху вниз). */
export function pathAt(s: number): Pt {
  const c = Math.max(0, Math.min(PATH_LEN - 0.01, s));
  let k = 1;
  while (cum[k] < c) k++;
  const t = (c - cum[k - 1]) / (cum[k] - cum[k - 1]);
  const [a, b] = [center[k - 1], center[k]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Обратная функция: расстояние вдоль дороги для заданной высоты. */
export function pathS(y: number) {
  let k = 1;
  while (k < center.length - 1 && center[k][1] < y) k++;
  const [a, b] = [center[k - 1], center[k]];
  return cum[k - 1] + ((y - a[1]) / (b[1] - a[1])) * (cum[k] - cum[k - 1]);
}

/** Место в очереди к киоску i. */
export const queueSpot = (i: number, n: number): Pt => [mx(i, 322 + n * 54), tipY(i) + 84 + n * 30];
export const chefSpot = (i: number): Pt => [mx(i, 366), tipY(i) - 2];

/** Полигон дороги со скруглёнными углами. */
export function roadPath(ctx: CanvasRenderingContext2D, dy = 0) {
  const left = center.map(([x, y]): Pt => [x - ROAD, y + dy]);
  const right = center.map(([x, y]): Pt => [x + ROAD, y + dy]).reverse();
  const pts = [...left, ...right];
  ctx.beginPath();
  const n = pts.length;
  const start: Pt = [(pts[0][0] + pts[n - 1][0]) / 2, pts[0][1]];
  ctx.moveTo(start[0], start[1]);
  for (let k = 0; k < n; k++) {
    const p = pts[k];
    const q = pts[(k + 1) % n];
    ctx.arcTo(p[0], p[1], q[0], q[1], 60);
  }
  ctx.closePath();
}

export function roadCenterX(y: number) {
  return pathAt(pathS(y))[0];
}
export function onRoad(x: number, y: number, pad = 0) {
  return Math.abs(x - roadCenterX(y)) < ROAD + pad;
}

/* ------------------------------------------------------------------ */
/* Завалы и правила благоустройства                                      */
/* ------------------------------------------------------------------ */

/** Завал: row — ряд киоска, вместе с которым его можно разобрать. */
export interface Spot { id: string; row: number; x: number; y: number; big: boolean }

export const JUNK: Spot[] = Array.from({ length: TRAVEL_SLOT }, (_, i): Spot[] => [
  { id: `${i}a`, row: i, x: mx(i, 872), y: tipY(i) + 34, big: true },
  { id: `${i}b`, row: i, x: mx(i, 456), y: tipY(i) - 116, big: false },
  { id: `${i}c`, row: i, x: mx(i, 806), y: tipY(i) - 78, big: false },
]).flat();

/** Почему здесь нельзя поставить украшение. */
export type Block = 'road' | 'stall' | 'edge' | 'junk' | 'decor' | null;

/** Запретная зона вокруг киоска: сам киоск, повар, очередь и кнопка улучшения. */
export function stallZone(i: number) {
  const a = mx(i, -80);
  const b = mx(i, 404);
  return { x: Math.min(a, b), y: tipY(i) - 214, w: 484, h: 446 };
}

/** Проверка точки основания украшения шириной w и высотой h. */
export function blockedAt(x: number, y: number, w: number, h: number): Block {
  if (y < WORLD_TOP + 150 || y > WORLD_BOTTOM - 60 || x < -1450 || x > COL + 1450) return 'edge';
  const r = w * 0.4;
  if (onRoad(x, y, r + 8) || onRoad(x, y - w * 0.12, r + 8)) return 'road';
  for (let i = 0; i <= TRAVEL_SLOT; i++) {
    const z = stallZone(i);
    // высокие вещи ниже киоска ставим чуть дальше, чтобы они не заслоняли прилавок
    const under = Math.min(90, h * 0.3);
    if (x > z.x - r * 0.6 && x < z.x + z.w + r * 0.6 && y > z.y && y < z.y + z.h + under) return 'stall';
  }
  return null;
}

/** Пересекаются ли основания двух предметов. */
export const overlap = (ax: number, ay: number, aw: number, bx: number, by: number, bw: number) => {
  const s = aw + bw;
  return ((ax - bx) / (s * 0.4)) ** 2 + ((ay - by) / (s * 0.17)) ** 2 < 1;
};
