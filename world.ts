import { sfx } from '../game/audio';
import { STALLS, catPeriod, cityOf, stallStars } from '../game/config';
import { DECOR_BY } from '../game/content';
import { game, TUT_DONE, type DecorItem, type GameEvent } from '../game/engine';
import { fmt } from '../game/format';
import { fx } from './fx';
import { capsule, makeScenery, paintGround, type Placed, type Scenery } from './ground';
import {
  COL, JUNK, SX, TRAVEL_SLOT, WORLD_BOTTOM, WORLD_TOP, chefSpot, isLeft, mx, pathAt, pathS, queueSpot, roadPath, stallZone, tipY, type Block, type Spot,
} from './layout';
import { drawMascot, type Mood } from './mascot';
import { GUESTS, IMG, VIPS, drawWalker } from './sprites';
import { THEMES, type Theme } from './themes';

const INK = '#5a2a16';
const STALL_W = [300, 286, 290, 282, 304, 292, 280, 318];
const CHEF_H = 152;
/** Обычные гости мелкие, а звезда выше их на голову. */
const GUEST_H = 108;
const VIP_H = 152;
const S_TIP = Array.from({ length: TRAVEL_SLOT + 1 }, (_, i) => pathS(tipY(i)));
const S_END = pathS(WORLD_BOTTOM + 170);

interface Guest {
  k: string; w: number; h: number; split: number; cut: number;
  s: number; off: number; x: number; y: number; spd: number;
  st: 'walk' | 'in' | 'wait' | 'out'; tgt: number; ph: number; face: number;
  wait: number; food: number; drop: number; moving: boolean; gone: boolean; hop: number; vip: number;
}
interface Can { x: number; y: number; t: number; rot: number; auto: boolean }
interface Bit {
  k: 'coin' | 'dust' | 'steam' | 'star' | 'heart' | 'text'; x: number; y: number; vx: number; vy: number; g: number;
  t: number; life: number; size: number; r: number; vr: number; c?: string; text?: string;
}
interface Mote { x: number; y: number; vx: number; vy: number; p: number; s: number; c: string }

export interface UiHooks { open: (name: string, arg?: number) => void; toast: (text: string, icon: string) => void }

const ORDER_SEC = 9;
const ORDER_TAPS = 12;
/** Сколько нажатий нужно, чтобы разобрать завал. */
const JUNK_TAPS = 5;

/** Украшение в руках: from — номер на улице или -1, если вещь новая. */
export interface Edit { id: string; x: number; y: number; f: boolean; from: number; bad: Block }

export class World {
  ui: UiHooks = { open: () => {}, toast: () => {} };
  layer: HTMLElement | null = null;
  hand: HTMLElement | null = null;
  /** Панель кнопок над украшением, которое сейчас переставляют. */
  tool: HTMLElement | null = null;
  edit: Edit | null = null;
  onEdit: (e: Edit | null) => void = () => {};
  /** Открыто окно: фоновые события не шумят и не кидают иконки поверх него. */
  quiet = false;
  /** Экономика идёт только после нажатия «Играть». */
  live = false;
  S = 0.5;
  viewH = 1422;
  viewW = COL;
  camY = 0;

  private cv!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private px = 1;
  private dpr = 1;
  private vw = 0;
  private vh = 0;
  private offX = 0;
  private raf = 0;
  private last = 0;
  private t = 0;
  private theme: Theme = THEMES.meadow;
  private sc!: Scenery;
  private near: Placed[] = [];
  private chunks = new Map<number, HTMLCanvasElement>();
  private chPx = 400;
  private cache = new Map<string, HTMLCanvasElement>();
  private camV = 0;
  private camTo: number | null = null;
  private guests: Guest[] = [];
  private queues: Guest[][] = STALLS.map(() => []);
  private cans: Can[] = [];
  private bits: Bit[] = [];
  private motes: Mote[] = [];
  private decorOn = false;
  private junk: Record<string, { hp: number; shake: number }> = {};
  /** Украшения, которые прямо сейчас падают на своё место: 0 → 1. */
  private drops = new Map<DecorItem, number>();
  private grab: { id: number; dx: number; dy: number; cy: number } | null = null;
  /** Настроение талисманов: сколько секунд ещё радоваться. */
  private glad = STALLS.map(() => ({ joy: 0, star: 0 }));
  private fireT = 6;
  private spawnT = 1;
  /** Перемешанная колода гостей, чтобы соседи не повторялись. */
  private deck: typeof GUESTS = [];
  private vipT = 45;
  private balloonT = 38;
  private balloon: { x: number; dir: number; y: number; t: number } | null = null;
  private catT = 0;
  /** Срочный заказ: успей настучать по киоску, пока не вышло время. */
  private order: { i: number; left: number; have: number; kick: number } | null = null;
  private orderT = 26;
  private sq = STALLS.map(() => ({ v: 0, d: 0 }));
  private build = STALLS.map(() => 1);
  private chefPop = STALLS.map(() => 1);
  private chefHop = STALLS.map(() => 0);
  private pop = STALLS.map(() => ({ sum: 0, t: 0 }));
  private night = 0;
  private dayAnim = 0;
  private drag: { id: number; y: number; x: number; cam: number; moved: boolean; lastY: number; lastT: number } | null = null;
  private suppressClick = false;
  private off: (() => void) | null = null;

  /* ================= жизненный цикл ================= */
  start(cv: HTMLCanvasElement) {
    this.cv = cv;
    this.ctx = cv.getContext('2d', { alpha: false })!;
    this.applyTheme();
    this.resize();
    this.camY = this.maxCam();
    this.off = game.on((e) => this.onEvent(e));
    for (let i = 0; i < 10; i++) this.spawn(pathS(this.camY + 300 + Math.random() * 1400));
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const real = Math.max(0, (now - this.last) / 1000);
      this.last = now;
      if (this.live) game.tick(Math.min(real, game.offlineCap()));
      const dt = Math.min(0.05, real);
      this.update(dt);
      this.draw();
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.off?.();
    this.guests = [];
    this.queues = STALLS.map(() => []);
    this.cans = [];
    this.bits = [];
  }
  resize() {
    this.vw = innerWidth;
    this.vh = innerHeight;
    const col = Math.min(this.vw, Math.max(this.vh * 0.575, Math.min(this.vw, 330)));
    this.S = (col / COL) * (game.s.set.zoom || 1);
    document.documentElement.style.setProperty('--wu', `${this.S}px`);
    document.documentElement.style.fontSize = `${col / 25}px`;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.px = this.S * this.dpr;
    this.viewH = this.vh / this.S;
    this.viewW = this.vw / this.S;
    this.offX = (COL - this.viewW) / 2;
    if (!this.cv) return;
    this.cv.width = Math.round(this.vw * this.dpr);
    this.cv.height = Math.round(this.vh * this.dpr);
    this.chPx = Math.round(480 * this.px);
    this.chunks.clear();
    this.cache.clear();
    this.camY = this.clampCam(this.camY);
    fx.resize();
  }
  private applyTheme() {
    const city = cityOf(game.s.city);
    this.theme = THEMES[city.theme];
    this.sc = makeScenery(this.theme, game.s.city + 3);
    this.near = this.sc.props.filter((p) => p.near);
    this.chunks.clear();
    this.cache.clear();
    this.motes = [];
  }
  private maxCam() {
    // в режиме декора низ экрана занят каталогом, поэтому улицу можно поднять выше
    return WORLD_BOTTOM + (this.decorOn ? 420 : 0) - this.viewH;
  }
  private clampCam(y: number) {
    const max = this.maxCam();
    return Math.max(Math.min(WORLD_TOP, max), Math.min(max, y));
  }
  get dragging() {
    return !!this.drag?.moved;
  }
  setDecor(on: boolean) {
    if (this.decorOn === on) return;
    this.decorOn = on;
    this.setEdit(null);
    this.camTo = this.clampCam(this.camY + (on ? 180 : 0));
  }

  /* ---------- перестановка украшений ---------- */
  private setEdit(e: Edit | null) {
    this.edit = e;
    this.onEdit(e && { ...e });
  }
  /** Сдвигает предмет в руках и сообщает интерфейсу, если изменилась возможность поставить. */
  private moveEdit(x: number, y: number) {
    const e = this.edit!;
    const d = DECOR_BY[e.id];
    const bad = e.bad;
    e.x = Math.max(this.offX + d.w * 0.4, Math.min(this.offX + this.viewW - d.w * 0.4, x));
    e.y = Math.max(WORLD_TOP + 60, Math.min(WORLD_BOTTOM, y));
    e.bad = game.fits(e.id, e.x, e.y, e.from);
    if (bad !== e.bad) this.onEdit({ ...e });
  }
  /** Берёт в руки новую вещь: под курсор или на ближайшую свободную лужайку. */
  draft(id: string, at?: { x: number; y: number; pointer: number }) {
    let [x, y] = at ? this.toWorld(at.x, at.y) : [COL / 2, this.camY + this.viewH * 0.4];
    if (!at) {
      let best = 1e9;
      const cy = y;
      for (let gy = this.camY + 430; gy < this.camY + this.viewH - 640; gy += 26) {
        for (let gx = 40; gx < COL - 30; gx += 26) {
          const q = Math.hypot(gx - COL / 2, (gy - cy) * 0.8);
          if (q < best && !game.fits(id, gx, gy)) {
            best = q;
            [x, y] = [gx, gy];
          }
        }
      }
    }
    this.setEdit({ id, x, y, f: false, from: -1, bad: null });
    this.moveEdit(x, y);
    this.onEdit({ ...this.edit! });
    if (at) this.grab = { id: at.pointer, dx: 0, dy: 0, cy: at.y };
  }
  flipEdit() {
    if (!this.edit) return;
    this.edit.f = !this.edit.f;
    this.onEdit({ ...this.edit });
  }
  /** Ставит вещь на место; интерфейс решает, продолжать ли с такой же. */
  placeEdit() {
    const e = this.edit;
    if (!e || !game.putDecor(e.id, e.x, e.y, e.f, e.from)) return false;
    this.setEdit(null);
    return true;
  }
  dropEdit(store = false) {
    const e = this.edit;
    this.setEdit(null);
    if (store && e && e.from >= 0) game.takeDecor(e.from);
    this.chunks.clear();
  }
  private hits(e: { id: string; x: number; y: number }, x: number, y: number, pad = 0) {
    const d = DECOR_BY[e.id];
    return Math.abs(x - e.x) < d.w / 2 + pad && y < e.y + 14 + pad && y > e.y - d.w * d.r - pad;
  }
  focus(i: number) {
    this.camTo = this.clampCam(tipY(i) - this.viewH * 0.5);
  }
  toWorld(cx: number, cy: number): [number, number] {
    return [cx / this.S + this.offX, cy / this.S + this.camY];
  }
  toClient(x: number, y: number): [number, number] {
    return [(x - this.offX) * this.S, (y - this.camY) * this.S];
  }

  /* ================= события игры ================= */
  private onEvent(e: GameEvent) {
    if (e.t === 'sold') this.sold(e.i, e.amount);
    else if (e.t === 'tap') {
      this.sq[e.i].d -= 1.6;
      sfx('tap');
      if (this.order?.i === e.i) this.orderTap();
      this.glad[e.i].joy = Math.max(this.glad[e.i].joy, 0.7);
      const y = this.stallTop(e.i) + 90;
      for (let k = 0; k < 3; k++) this.bit('star', mx(e.i, SX) + (Math.random() - 0.5) * 170, y + (Math.random() - 0.5) * 110, 0.45, 13);
    } else if (e.t === 'upgrade') {
      this.sq[e.i].d += 3.4;
      this.chefHop[e.i] = 1;
      this.glad[e.i].joy = 1.1;
      for (let k = 0; k < 5; k++) {
        const x = mx(e.i, SX) + (Math.random() - 0.5) * 240;
        this.bits.push({ ...this.base('star', x, tipY(e.i) + 30 - Math.random() * 60, 0.7, 15), vy: -170 - Math.random() * 90 });
      }
    } else if (e.t === 'milestone') {
      sfx('level');
      this.glad[e.i].star = 3;
      this.text(mx(e.i, SX), this.stallTop(e.i) + 20, e.m.kind === 'inc' ? `Доход ×${e.m.mult}!` : `Скорость ×${e.m.mult}!`, 34, '#ffe14d', 1.7);
      for (let k = 0; k < 16; k++) {
        const a = Math.random() * 6.28;
        this.bits.push({ ...this.base('star', mx(e.i, SX), tipY(e.i) - 60, 0.9, 18), vx: Math.cos(a) * 230, vy: Math.sin(a) * 200 });
      }
    } else if (e.t === 'unlock') {
      this.build[e.i] = 0;
      this.glad[e.i].joy = 4;
      this.focus(e.i);
      sfx('build');
      setTimeout(() => sfx('unlock'), 520);
    } else if (e.t === 'hire') {
      this.chefPop[e.i] = 0;
      sfx('unlock');
      const [x, y] = chefSpot(e.i);
      for (let k = 0; k < 12; k++) this.bit('star', x + (Math.random() - 0.5) * 130, y - Math.random() * 170, 0.7, 17);
    } else if (e.t === 'train') {
      this.chefHop[e.i] = 1;
      sfx('level');
    } else if (e.t === 'rush') {
      this.spawnT = 0;
      sfx('vip');
    } else if (e.t === 'day') {
      this.dayAnim = 3.4;
    } else if (e.t === 'clean') {
      const { x, y } = e.spot;
      sfx('win');
      this.text(x, y - 60, '+2', 28, '#ffd9d2', 0.9);
      for (let k = 0; k < 12; k++) {
        const a = Math.random() * 6.28;
        this.bits.push({ ...this.base('dust', x, y - 24, 0.7, 20 + Math.random() * 14), vx: Math.cos(a) * 110, vy: Math.sin(a) * 70 - 40 });
        this.bit('star', x + (Math.random() - 0.5) * 100, y - Math.random() * 80, 0.7, 14);
      }
    } else if (e.t === 'decor') {
      this.drops.set(e.item, 0);
      if (e.item.x < 40 || e.item.x > COL - 40) this.chunks.clear();
    } else if (e.t === 'rating') {
      this.chunks.clear();
      sfx('star');
      const y = this.camY + this.viewH * 0.4;
      for (let k = 0; k < 34; k++) {
        const a = Math.random() * 6.28;
        const v = 160 + Math.random() * 420;
        this.bits.push({ ...this.base('star', COL / 2, y, 1.3, 22), vx: Math.cos(a) * v, vy: Math.sin(a) * v });
      }
    } else if (e.t === 'travel') {
      this.junk = {};
      this.drops.clear();
      this.edit = null;
      this.guests = [];
      this.queues = STALLS.map(() => []);
      this.cans = [];
      this.order = null;
      this.balloon = null;
      this.build = STALLS.map(() => 1);
      this.applyTheme();
      this.camY = this.maxCam();
      this.camV = 0;
      for (let i = 0; i < 10; i++) this.spawn(pathS(this.camY + 300 + Math.random() * 1400));
    }
  }
  private stallTop(i: number) {
    const im = IMG[`stall_${STALLS[i].id}`];
    return tipY(i) + 92 - (STALL_W[i] * im.naturalHeight) / im.naturalWidth;
  }
  private inView(y: number, m = 200) {
    return y > this.camY - m && y < this.camY + this.viewH + m;
  }
  private sold(i: number, amount: number) {
    const p = this.pop[i];
    p.sum += amount;
    if (this.inView(tipY(i), 260) && p.t <= 0) {
      const x = mx(i, SX);
      this.text(x + (Math.random() - 0.5) * 30, this.stallTop(i) + 62, '+' + fmt(p.sum), 28, '#fff', 1.05, true);
      for (let k = 0; k < 3; k++) {
        this.bits.push({
          ...this.base('coin', mx(i, SX + 70) + (Math.random() - 0.5) * 40, tipY(i) - 10, 0.75, 25),
          vx: (Math.random() - 0.5) * 190, vy: -280 - Math.random() * 130, g: 980, vr: (Math.random() - 0.5) * 12,
        });
      }
      if (!this.quiet) sfx('coin');
      this.sq[i].d += 0.9;
      p.sum = 0;
      p.t = 0.5;
    }
    const g = this.queues[i][0];
    if (g?.st === 'wait') this.serve(g);
  }
  private serve(g: Guest) {
    this.queues[g.tgt].shift();
    g.food = g.tgt;
    g.st = 'out';
    g.hop = 1;
    const lesson = game.s.tut === 3;
    g.drop = lesson || Math.random() < 0.34 ? S_TIP[g.tgt] + (lesson ? 110 : 160 + Math.random() * 420) : -1;
    this.chefHop[g.tgt] = Math.max(this.chefHop[g.tgt], 0.6);
    const { heart, tip } = game.guestServed(g.tgt, g.wait);
    this.pop[g.tgt].sum += tip;
    if (heart) {
      if (this.inView(g.y, 0) && !this.quiet) {
        const [x, y] = this.toClient(g.x, g.y - g.h - 14);
        fx.send('i_heart', x, y, 'hud-hearts');
        sfx('heart');
      }
      this.bits.push({ ...this.base('heart', g.x, g.y - g.h - 6, 0.8, 30), vy: -70 });
    }
  }

  /* ================= симуляция ================= */
  private base(k: Bit['k'], x: number, y: number, life: number, size: number): Bit {
    return { k, x, y, vx: 0, vy: 0, g: 0, t: 0, life, size, r: Math.random() * 6, vr: 0 };
  }
  private bit(k: Bit['k'], x: number, y: number, life: number, size: number) {
    this.bits.push(this.base(k, x, y, life, size));
  }
  private text(x: number, y: number, text: string, size: number, c = '#fff', life = 1, coin = false) {
    this.bits.push({ ...this.base('text', x, y, life, size), vy: -62, c, text, r: coin ? 1 : 0 });
  }
  private spawn(s = pathS(Math.max(-140, this.camY - 110 - Math.random() * 90)), vip = -1) {
    if (!this.deck.length) {
      // накормленные боссы становятся друзьями и гуляют по улице вместе со всеми
      const { boss, stats } = game.s;
      const pals = Object.keys(boss.wins).filter((b) => b !== 'mech' && (b !== 'tycoon' || stats.chapters > 20));
      this.deck = [...GUESTS, ...pals.map((b) => ({ k: `b_${b}`, split: 0.5, cut: 0.93 }))].sort(() => Math.random() - 0.5);
    }
    const d = vip >= 0 ? VIPS[vip] : this.deck.pop()!;
    const h = vip >= 0 ? VIP_H : d.k === 'c_boy' || d.k === 'c_girl' ? GUEST_H - 9 : GUEST_H;
    const im = IMG[d.k];
    const off = vip >= 0 ? 0 : (Math.random() - 0.5) * 128;
    const [x, y] = pathAt(s);
    const g: Guest = {
      k: d.k, w: (h * im.naturalWidth) / im.naturalHeight, h, split: d.split, cut: d.cut,
      s, off, x: x + off, y, spd: vip >= 0 ? 58 : 84 + Math.random() * 30, st: 'walk', tgt: -1, ph: Math.random() * 6, face: 1,
      wait: 0, food: -1, drop: -1, moving: true, gone: false, hop: 0, vip,
    };
    if (vip < 0) g.tgt = this.pickTarget(s);
    this.guests.push(g);
    return g;
  }
  private pickTarget(s: number) {
    const open = game.s.stalls.map((st, i) => (st.level > 0 && S_TIP[i] > s + 40 ? i : -1)).filter((i) => i >= 0);
    return open.length && Math.random() < 0.92 ? open[Math.floor(Math.random() * open.length)] : -1;
  }
  private stepGuest(g: Guest, dt: number) {
    g.moving = false;
    g.hop = Math.max(0, g.hop - dt * 2.4);
    const go = (tx: number, ty: number, sp: number) => {
      const dx = tx - g.x;
      const dy = ty - g.y;
      const d = Math.hypot(dx, dy);
      const m = sp * dt;
      if (d <= m) {
        g.x = tx;
        g.y = ty;
        return true;
      }
      g.x += (dx / d) * m;
      g.y += (dy / d) * m;
      g.moving = true;
      if (Math.abs(dx) > 2) g.face = dx > 0 ? 1 : -1;
      return false;
    };
    if (g.st === 'walk') {
      g.s += g.spd * dt;
      g.moving = true;
      const [x, y] = pathAt(g.s);
      if (Math.abs(x + g.off - g.x) > 0.25) g.face = x + g.off > g.x ? 1 : -1;
      g.x = x + g.off;
      g.y = y;
      if (g.drop > 0 && g.s > g.drop) {
        g.drop = -1;
        this.dropCan(g.x - g.face * 22, g.y + 4);
      }
      if (g.tgt >= 0 && g.s >= S_TIP[g.tgt] - 34) {
        if (this.queues[g.tgt].length < 3) {
          this.queues[g.tgt].push(g);
          g.st = 'in';
        } else g.tgt = this.pickTarget(g.s);
      }
      if (g.s > S_END) g.gone = true;
    } else if (g.st === 'out') {
      const s = S_TIP[g.tgt] + 74;
      const [x, y] = pathAt(s);
      if (go(x + g.off, y, g.spd)) {
        g.st = 'walk';
        g.s = s;
        g.tgt = -1;
      }
    } else {
      const [x, y] = queueSpot(g.tgt, this.queues[g.tgt].indexOf(g));
      if (go(x, y, g.spd * 1.15)) {
        g.st = 'wait';
        g.face = isLeft(g.tgt) ? -1 : 1;
      }
      if (g.st === 'wait') {
        g.wait += dt;
        if (g.wait > Math.max(20, game.time(g.tgt) * 4)) {
          const q = this.queues[g.tgt];
          q.splice(q.indexOf(g), 1);
          game.guestLost(g.tgt);
          g.st = 'out';
        }
      }
    }
    if (g.moving) g.ph += dt * g.spd * (g.vip >= 0 ? 0.12 : 0.145);
  }
  private dropCan(x: number, y: number) {
    if (this.cans.length >= 14) return;
    this.cans.push({ x, y, t: 0, rot: (Math.random() - 0.5) * 1.4, auto: false });
  }
  private takeCan(c: Can) {
    this.cans.splice(this.cans.indexOf(c), 1);
    const v = game.collectCan();
    const [x, y] = this.toClient(c.x, c.y - 16);
    if (this.inView(c.y, 0) && !this.quiet) {
      fx.send('i_soda', x, y, 'hud-soda');
      this.text(c.x, c.y - 34, `+${v}`, 26, '#ffd9d2', 0.8);
      sfx('can');
    }
  }
  private orderTap() {
    const o = this.order!;
    o.have++;
    o.kick = 1;
    if (o.have < ORDER_TAPS) return;
    this.order = null;
    const r = game.orderDone();
    const x = mx(o.i, SX);
    const y = this.stallTop(o.i) + 40;
    const [cx, cy] = this.toClient(x, y);
    fx.reward(r, cx, cy);
    sfx('win');
    this.chefHop[o.i] = 1;
    this.text(x, y - 20, 'УСПЕЛИ!', 44, '#ffe14d', 1.5);
    for (let k = 0; k < 18; k++) {
      const a = Math.random() * 6.28;
      this.bits.push({ ...this.base('star', x, y + 60, 0.9, 19), vx: Math.cos(a) * 260, vy: Math.sin(a) * 220 });
    }
  }
  private sweep(p: Spot) {
    if (!game.spotOpen(p)) {
      sfx('poor');
      this.ui.toast('Сначала откройте киоск рядом с этим завалом', 'k_lock');
      return;
    }
    const j = (this.junk[p.id] ??= { hp: JUNK_TAPS, shake: 0 });
    j.hp--;
    j.shake = 1;
    sfx('broom');
    for (let k = 0; k < 4; k++) this.bits.push({ ...this.base('dust', p.x + (Math.random() - 0.5) * 70, p.y - 20, 0.5, 14 + Math.random() * 10), vx: (Math.random() - 0.5) * 120, vy: -50 });
    if (j.hp <= 0) game.cleanSpot(p);
  }
  private updateStreet(dt: number) {
    for (const j of Object.values(this.junk)) j.shake = Math.max(0, j.shake - dt * 5);
    for (const [p, was] of this.drops) {
      const now = was + dt * 2.1;
      if (was < 0.5 && now >= 0.5) {
        sfx('build');
        for (let k = 0; k < 12; k++) {
          const a = Math.random() * 6.28;
          this.bits.push({ ...this.base('dust', p.x + Math.cos(a) * 34, p.y - 4 + Math.sin(a) * 12, 0.7, 20 + Math.random() * 12), vx: Math.cos(a) * 110, vy: Math.sin(a) * 40 - 20 });
        }
        for (let k = 0; k < 8; k++) this.bit('star', p.x + (Math.random() - 0.5) * 120, p.y - Math.random() * 130, 0.8, 16);
      }
      if (now >= 1) this.drops.delete(p);
      else this.drops.set(p, now);
    }
    // за звездой тянется шлейф искр
    for (const g of this.guests) if (g.vip >= 0 && Math.random() < dt * 14) this.bits.push({ ...this.base('star', g.x + (Math.random() - 0.5) * 70, g.y - Math.random() * 130, 0.9, 13 + Math.random() * 8), vy: -26, c: '#ffd23c' });
    for (const m of this.glad) {
      m.joy = Math.max(0, m.joy - dt);
      m.star = Math.max(0, m.star - dt);
    }
    // пять звёзд: над улицей время от времени гремит салют
    if (game.rating < 5 || this.quiet) return;
    this.fireT -= dt;
    if (this.fireT > 0) return;
    this.fireT = 3.5 + Math.random() * 5;
    const x = 80 + Math.random() * (COL - 160);
    const y = this.camY + 330 + Math.random() * this.viewH * 0.35;
    const c = ['#ff7d63', '#ffd23c', '#79d0ff', '#a6ea6e', '#ff9ecb'][Math.floor(Math.random() * 5)];
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2;
      const v = 130 + (k % 2) * 80;
      this.bits.push({ ...this.base('star', x, y, 1.1 + Math.random() * 0.4, 17), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 90, c });
    }
  }
  private updateOrder(dt: number) {
    const o = this.order;
    if (o) {
      o.left -= dt;
      o.kick = Math.max(0, o.kick - dt * 6);
      if (o.left <= 0) {
        this.text(mx(o.i, SX), this.stallTop(o.i) + 40, 'Не успели…', 32, '#ffd9d2', 1.3);
        this.order = null;
      }
      return;
    }
    this.orderT -= dt;
    if (this.orderT > 0) return;
    const seen = STALLS.map((_, i) => i).filter((i) => game.s.stalls[i].level > 0 && tipY(i) - 170 > this.camY + 420 && tipY(i) + 60 < this.camY + this.viewH - 240);
    if (!seen.length) return;
    this.orderT = 50 + Math.random() * 40;
    this.order = { i: seen[Math.floor(Math.random() * seen.length)], left: ORDER_SEC, have: 0, kick: 0 };
    sfx('mail');
    if (game.s.stats.orders < 2) this.ui.toast('Срочный заказ! Быстро жмите на киоск', 'i_clock');
  }
  private update(dt: number) {
    this.t += dt;
    /* камера */
    if (this.camTo !== null && !this.drag) {
      this.camY += (this.camTo - this.camY) * Math.min(1, dt * 5);
      if (Math.abs(this.camTo - this.camY) < 0.6) this.camTo = null;
    } else if (!this.drag && Math.abs(this.camV) > 2) {
      this.camY = this.clampCam(this.camY + this.camV * dt);
      this.camV *= Math.exp(-dt * 3.6);
    }

    /* предмет у края экрана подтягивает за собой улицу */
    if (this.grab && this.edit) {
      const v = this.grab.cy < this.vh * 0.24 ? -1 : this.grab.cy > this.vh * 0.62 ? 1 : 0;
      if (v) {
        const was = this.camY;
        this.camY = this.clampCam(this.camY + v * dt * 620);
        this.moveEdit(this.edit.x, this.edit.y + this.camY - was);
      }
    }

    /* гости */
    this.spawnT -= dt * game.flow();
    if (this.spawnT <= 0) {
      this.spawnT = 2.3 + Math.random() * 1.6;
      if (this.guests.length < 40) this.spawn();
    }
    for (const g of this.guests) this.stepGuest(g, dt);
    if (this.guests.some((g) => g.gone)) this.guests = this.guests.filter((g) => !g.gone);

    /* VIP, шар с подарком, кот */
    const calm = game.s.tut >= TUT_DONE;
    if (calm) this.vipT -= dt * (1 + 0.15 * game.s.home.statue);
    if (this.vipT <= 0 && !this.guests.some((g) => g.vip >= 0)) {
      this.vipT = 70 + Math.random() * 35;
      this.spawn(pathS(Math.max(-100, this.camY + 330)), Math.floor(Math.random() * VIPS.length));
      if (!this.quiet) sfx('vip');
      if (game.s.stats.vip < 3) this.ui.toast('На улице VIP! Нажмите на звезду, чтобы обслужить', 'k_crown');
    }
    if (calm) this.balloonT -= dt;
    if (this.balloonT <= 0 && !this.balloon) {
      this.balloonT = 80 + Math.random() * 40;
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.balloon = { dir, x: dir > 0 ? this.offX - 90 : this.offX + this.viewW + 90, y: this.viewH * (0.3 + Math.random() * 0.3), t: 0 };
      if (game.s.stats.balloons < 2) this.ui.toast('Лови шар с подарком!', 'p_balloon');
    }
    if (this.balloon) {
      const b = this.balloon;
      b.t += dt;
      b.x += b.dir * dt * Math.max(72, this.viewW / 22);
      if (b.x < this.offX - 160 || b.x > this.offX + this.viewW + 160) this.balloon = null;
    }
    if (calm && !this.quiet && !this.decorOn) this.updateOrder(dt);
    this.updateStreet(dt);
    if (game.s.home.cat > 0) {
      this.catT += dt;
      if (this.catT > catPeriod(game.s.home.cat) && this.cans.length) {
        this.catT = 0;
        this.takeCan(this.cans[0]);
      }
    }
    for (const c of this.cans) c.t += dt;

    /* пружины киосков, прыжки поваров, пар */
    for (let i = 0; i < STALLS.length; i++) {
      const q = this.sq[i];
      q.d += (-q.v * 260 - q.d * 13) * dt;
      q.v += q.d * dt;
      if (this.build[i] < 1) {
        const b = this.build[i];
        this.build[i] = Math.min(1, b + dt / 0.75);
        if (b < 0.45 && this.build[i] >= 0.45) {
          for (let k = 0; k < 22; k++) {
            const a = Math.random() * Math.PI * 2;
            this.bits.push({
              ...this.base('dust', mx(i, SX) + Math.cos(a) * 110, tipY(i) + 46 + Math.sin(a) * 50, 0.9, 34 + Math.random() * 26),
              vx: Math.cos(a) * 130, vy: Math.sin(a) * 60 - 30,
            });
          }
          sfx('pop');
        }
      }
      this.chefPop[i] = Math.min(1, this.chefPop[i] + dt * 2.4);
      this.chefHop[i] = Math.max(0, this.chefHop[i] - dt * 2.6);
      const p = this.pop[i];
      p.t -= dt;
      const st = game.s.stalls[i];
      if (st.level > 0 && (st.run || st.chef > 0) && Math.random() < dt * 1.9 && this.inView(tipY(i))) {
        this.bits.push({ ...this.base('steam', mx(i, SX + 8) + (Math.random() - 0.5) * 90, this.stallTop(i) + 26, 1.5, 17), vy: -48, vx: 9 });
      }
    }

    /* частицы */
    for (const b of this.bits) {
      b.t += dt;
      b.vy += b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.k === 'text' ? 0 : b.vr * dt;
      if (b.k === 'text') b.vy *= 1 - 1.2 * dt;
      if (b.k === 'dust') b.vx *= 1 - 2.5 * dt;
    }
    this.bits = this.bits.filter((b) => b.t < b.life);
    this.updateMotes(dt);

    /* день и ночь */
    this.dayAnim = Math.max(0, this.dayAnim - dt);
    const k = this.dayAnim > 0 ? Math.sin((1 - this.dayAnim / 3.4) * Math.PI) : 0;
    this.night = Math.max(this.theme.night ? 0.16 : 0, Math.min(1, k * 1.5));
  }

  /* ================= ввод ================= */
  /** Вешаем на общий контейнер, чтобы тянуть улицу можно было и за кнопки киосков. */
  bind(el: HTMLElement) {
    const down = (e: PointerEvent) => {
      this.suppressClick = false;
      if (this.decorOn && this.edit && e.target === this.cv) {
        const [x, y] = this.toWorld(e.clientX, e.clientY);
        if (this.hits(this.edit, x, y, 26)) {
          this.grab = { id: e.pointerId, dx: this.edit.x - x, dy: this.edit.y - y, cy: e.clientY };
          el.setPointerCapture(e.pointerId);
          this.camTo = null;
          return;
        }
      }
      this.drag = { id: e.pointerId, y: e.clientY, x: e.clientX, cam: this.camY, moved: false, lastY: e.clientY, lastT: e.timeStamp };
      this.camV = 0;
      this.camTo = null;
    };
    const move = (e: PointerEvent) => {
      if (this.grab?.id === e.pointerId) {
        const [x, y] = this.toWorld(e.clientX, e.clientY);
        this.grab.cy = e.clientY;
        this.moveEdit(x + this.grab.dx, y + this.grab.dy);
        return;
      }
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      if (!d.moved && Math.hypot(e.clientY - d.y, e.clientX - d.x) > 9) {
        d.moved = true;
        this.suppressClick = true;
        el.setPointerCapture(e.pointerId);
      }
      if (!d.moved) return;
      this.camY = this.clampCam(d.cam - (e.clientY - d.y) / this.S);
      const dt = Math.max(1, e.timeStamp - d.lastT) / 1000;
      this.camV = this.camV * 0.5 + (-(e.clientY - d.lastY) / this.S / dt) * 0.5;
      d.lastY = e.clientY;
      d.lastT = e.timeStamp;
    };
    const up = (e: PointerEvent) => {
      if (this.grab?.id === e.pointerId) {
        this.grab = null;
        return;
      }
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      this.drag = null;
      if (!d.moved) {
        if (e.type === 'pointerup' && e.target === this.cv) this.tapAt(...this.toWorld(e.clientX, e.clientY), e.clientX, e.clientY);
      } else if (e.timeStamp - d.lastT > 90) this.camV = 0;
    };
    const click = (e: MouseEvent) => {
      if (!this.suppressClick) return;
      e.stopPropagation();
      e.preventDefault();
      this.suppressClick = false;
    };
    const wheel = (e: WheelEvent) => {
      this.camTo = null;
      this.camV = 0;
      this.camY = this.clampCam(this.camY + e.deltaY * (e.deltaMode === 1 ? 30 : 1) / this.S * 0.8);
    };
    const key = (e: KeyboardEvent) => {
      const dir = e.key === 'ArrowUp' || e.key === 'PageUp' ? -1 : e.key === 'ArrowDown' || e.key === 'PageDown' ? 1 : 0;
      if (dir) this.camTo = this.clampCam((this.camTo ?? this.camY) + dir * (e.key.startsWith('Page') ? 900 : 360));
    };
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener('contextmenu', menu);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', click, true);
    el.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('contextmenu', menu);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('click', click, true);
      el.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
    };
  }
  private tapAt(x: number, y: number, cx: number, cy: number) {
    // на маленьких экранах зона нажатия не меньше кончика пальца
    const fat = Math.max(0, 24 / this.S - 46);
    const junk = JUNK.find((p) => !game.s.decor.clean[p.id] && Math.abs(x - p.x) < 60 + fat && y > p.y - 90 - fat && y < p.y + 26 + fat);
    if (this.decorOn) {
      const { items } = game.s.decor;
      let pick = -1;
      items.forEach((q, k) => {
        if (this.hits(q, x, y, 6) && (pick < 0 || q.y > items[pick].y)) pick = k;
      });
      if (pick >= 0) {
        const q = items[pick];
        sfx('pop');
        this.setEdit({ id: q.id, x: q.x, y: q.y, f: !!q.f, from: pick, bad: null });
      } else if (junk) this.sweep(junk);
      return;
    }
    const far = this.farVip();
    if (far && Math.hypot(x - far.x, y - far.y) < 90) {
      sfx('vip');
      this.camTo = this.clampCam(far.g.y - this.viewH * 0.55);
      return;
    }
    const b = this.balloon;
    if (b && Math.hypot(x - b.x, y - (this.camY + b.y)) < 88) {
      this.balloon = null;
      const r = game.balloon();
      fx.reward(r, cx, cy);
      sfx('pop');
      sfx('win');
      const label = r.coins ? `+${fmt(r.coins)}` : `+${r.soda ?? r.gems ?? r.hearts}`;
      this.text(x, y - 20, label, 38, '#ffe14d', 1.4);
      for (let k = 0; k < 14; k++) {
        const a = Math.random() * 6.28;
        this.bits.push({ ...this.base('star', x, y, 0.8, 18), vx: Math.cos(a) * 220, vy: Math.sin(a) * 220 });
      }
      return;
    }
    const vip = this.guests.find((g) => g.vip >= 0 && Math.abs(x - g.x) < 84 + fat && y > g.y - 250 && y < g.y + 34);
    if (vip) {
      vip.hop = 1;
      sfx('vip');
      this.ui.open('guest', vip.vip);
      return;
    }
    let can: Can | null = null;
    let best = Math.max(62, 26 / this.S);
    for (const c of this.cans) {
      const d = Math.hypot(c.x - x, c.y - 14 - y);
      if (d < best) {
        best = d;
        can = c;
      }
    }
    if (can) return this.takeCan(can);
    if (junk) return this.sweep(junk);

    for (let i = 0; i < STALLS.length; i++) {
      const st = game.s.stalls[i];
      const [hx, hy] = chefSpot(i);
      if (st.level > 0 && st.chef > 0 && Math.abs(x - hx) < 54 && y > hy - 158 && y < hy + 12) {
        this.chefHop[i] = 1;
        sfx('click');
        this.ui.open('stall', i);
        return;
      }
      const sx = mx(i, SX);
      if (Math.abs(x - sx) < 160 && y > this.stallTop(i) - 40 && y < tipY(i) + 104) {
        if (st.level > 0) game.tap(i);
        else if (i === game.nextLocked()) game.unlock(i);
        return;
      }
    }
    if (Math.abs(x - mx(TRAVEL_SLOT, 180)) < 170 && y > tipY(TRAVEL_SLOT) - 150 && y < tipY(TRAVEL_SLOT) + 110) {
      sfx('click');
      this.ui.open('travel');
      return;
    }
    const g = this.guests.find((q) => Math.abs(x - q.x) < 38 && y > q.y - q.h - 8 && y < q.y + 10);
    if (g && g.hop <= 0) {
      g.hop = 1;
      game.s.stats.poke++;
      sfx('pop');
    }
  }
  /** Награда выдана: VIP довольна и уходит. */
  vipHappy() {
    const g = this.guests.find((q) => q.vip >= 0);
    if (!g) return;
    this.bits.push({ ...this.base('heart', g.x, g.y - g.h - 30, 1, 40), vy: -60 });
    for (let k = 0; k < 12; k++) this.bit('star', g.x + (Math.random() - 0.5) * 130, g.y - Math.random() * 190, 0.8, 18);
    g.vip = -1;
    g.spd = 95;
    this.vipT = Math.max(this.vipT, 55);
  }

  /* ================= отрисовка ================= */
  private bake(k: string, w: number, tint?: string) {
    const key = `${k}|${w}|${tint ?? ''}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const im = IMG[k];
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * this.px));
    c.height = Math.max(1, Math.round((c.width * im.naturalHeight) / im.naturalWidth));
    const x = c.getContext('2d')!;
    x.imageSmoothingQuality = 'high';
    x.drawImage(im, 0, 0, c.width, c.height);
    if (tint === 'gold') {
      x.globalCompositeOperation = 'color';
      x.fillStyle = '#f9b31a';
      x.fillRect(0, 0, c.width, c.height);
      x.globalCompositeOperation = 'destination-in';
      x.drawImage(im, 0, 0, c.width, c.height);
    } else if (tint) {
      const dusk = tint === 'dusk';
      x.globalCompositeOperation = dusk ? 'source-atop' : 'source-in';
      x.fillStyle = dusk ? 'rgba(27,31,98,.52)' : tint;
      x.fillRect(0, 0, c.width, c.height);
    }
    this.cache.set(key, c);
    return c;
  }
  private spr(k: string, w: number, x: number, y: number, o: { flip?: boolean; sx?: number; sy?: number; rot?: number; skew?: number; tint?: string; mid?: boolean } = {}) {
    const c = this.bake(k, w, o.tint);
    const h = (w * c.height) / c.width;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    if (o.skew) ctx.transform(1, 0, o.skew, 1, 0, 0);
    ctx.scale((o.flip ? -1 : 1) * (o.sx ?? 1), o.sy ?? 1);
    ctx.drawImage(c, -w / 2, o.mid ? -h / 2 : -h, w, h);
    ctx.restore();
    return h;
  }
  private shadow(x: number, y: number, rx: number, ry: number, a = 0.2) {
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(58,52,14,${a})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  private label(text: string, x: number, y: number, size: number, fill = '#fff', stroke = INK, align: CanvasTextAlign = 'center') {
    const ctx = this.ctx;
    ctx.font = `900 ${size}px Rubik, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = size * 0.27;
    ctx.strokeText(text, x, y + size * 0.08);
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }
  private star4(x: number, y: number, r: number, rot = 0) {
    const ctx = this.ctx;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4;
      const q = i % 2 ? r * 0.3 : r;
      ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    ctx.closePath();
    ctx.fill();
  }
  private diamond(cx: number, cy: number, hw: number, hh: number) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh);
    ctx.lineTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx - hw, cy);
    ctx.closePath();
  }

  /** Деревья расступаются вокруг поставленных украшений. */
  private hidden(p: Placed) {
    return game.s.decor.items.some((q) => Math.abs(q.x - p.x) < p.w * 0.42 + DECOR_BY[q.id].w * 0.5 && p.y > q.y - 60 && p.y < q.y + 190);
  }
  private chunk(k: number) {
    const c = document.createElement('canvas');
    c.width = this.cv.width;
    c.height = this.chPx;
    const x = c.getContext('2d', { alpha: false })!;
    x.imageSmoothingQuality = 'high';
    x.setTransform(this.px, 0, 0, this.px, -this.offX * this.px, -k * this.chPx);
    const y0 = (k * this.chPx) / this.px;
    const h = this.chPx / this.px;
    paintGround(x, this.theme, this.sc, game.rating, this.offX, y0, this.viewW, h);
    for (const p of this.sc.props) {
      if (p.near || p.x < this.offX - 130 || p.x > this.offX + this.viewW + 130 || this.hidden(p)) continue;
      const im = IMG[p.k];
      const ph = (p.w * im.naturalHeight) / im.naturalWidth;
      if (p.y + 30 < y0 || p.y - ph > y0 + h) continue;
      x.fillStyle = 'rgba(58,72,14,.2)';
      x.beginPath();
      x.ellipse(p.x + 5, p.y - 4, p.w * 0.42, p.w * 0.15, 0, 0, Math.PI * 2);
      x.fill();
      x.drawImage(im, p.x - p.w / 2, p.y - ph, p.w, ph);
    }
    return c;
  }

  private draw() {
    const ctx = this.ctx;
    const px = this.px;
    const camPx = Math.round(this.camY * px);
    const cam = camPx / px;

    /* земля */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const k0 = Math.floor(camPx / this.chPx);
    const k1 = Math.floor((camPx + this.cv.height) / this.chPx);
    for (let k = k0; k <= k1; k++) {
      if (!this.chunks.has(k)) this.chunks.set(k, this.chunk(k));
      ctx.drawImage(this.chunks.get(k)!, 0, k * this.chPx - camPx);
    }
    // соседние полосы готовим заранее, по одной за кадр
    for (const k of [k0 - 1, k1 + 1]) {
      const y = k * this.chPx;
      if (y > (WORLD_TOP - 700) * px && y < WORLD_BOTTOM * px && !this.chunks.has(k)) {
        this.chunks.set(k, this.chunk(k));
        break;
      }
    }

    ctx.setTransform(px, 0, 0, px, -this.offX * px, -camPx);
    ctx.imageSmoothingQuality = 'high';
    const top = cam - 40;
    const bottom = cam + this.viewH + 40;
    this.drawPlots(top, bottom);
    if (this.theme.night) this.nightGround(top, bottom);
    if (game.rating >= 3) this.drawBulbs(top, bottom);
    for (const c of this.cans) if (c.y > top && c.y < bottom + 40) this.drawCan(c);

    /* сцена с сортировкой по глубине */
    const list: { y: number; f: () => void }[] = [];
    for (const p of this.near) {
      if (p.y < top || p.y - 240 > bottom || this.hidden(p)) continue;
      list.push({
        y: p.y,
        f: () => {
          this.shadow(p.x + 5, p.y - 4, p.w * 0.42, p.w * 0.15, 0.18);
          this.spr(p.k, p.w, p.x, p.y, { skew: Math.sin(this.t * 1.1 + p.ph) * 0.022, tint: this.theme.night ? 'dusk' : undefined });
        },
      });
    }
    for (const p of JUNK) if (!game.s.decor.clean[p.id] && p.y > top && p.y - 160 < bottom) list.push({ y: p.y, f: () => this.drawJunk(p) });
    game.s.decor.items.forEach((q, k) => {
      if (k !== this.edit?.from && q.y > top && q.y - 300 < bottom) list.push({ y: q.y, f: () => this.drawDecor(q) });
    });
    for (let i = 0; i < STALLS.length; i++) {
      const y = tipY(i);
      if (y + 200 < top || y - 330 > bottom) continue;
      const st = game.s.stalls[i];
      if (st.level > 0) {
        list.push({ y: y + 20, f: () => this.drawStall(i) });
        if (st.chef > 0) list.push({ y: y + 21, f: () => this.drawChef(i) });
      } else list.push({ y: y + 40, f: () => this.drawLocked(i) });
    }
    list.push({ y: tipY(TRAVEL_SLOT) + 40, f: () => this.drawTravel() });
    for (const g of this.guests) if (g.y > top && g.y - 220 < bottom) list.push({ y: g.y, f: () => this.drawGuest(g) });
    if (this.decorOn) this.drawZones(top, bottom);
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.f();

    if (this.night > 0.01) this.drawNight();
    for (let i = 0; i < STALLS.length; i++) if (game.s.stalls[i].level > 0 && this.build[i] >= 1 && tipY(i) + 100 > top && tipY(i) - 340 < bottom) this.drawRing(i);
    for (const g of this.guests) if (g.y > top && g.y - 260 < bottom) this.drawBubble(g);
    this.drawBits();
    this.drawMotes();
    if (this.balloon) this.drawBalloon(cam);
    this.drawFarVip();
    if (this.edit) this.drawEdit(this.edit);

    /* DOM-слой едет вместе с канвасом */
    if (this.layer) this.layer.style.transform = `translate3d(${-this.offX * this.S}px, ${-camPx / this.dpr}px, 0)`;
    this.placeHand(cam);
    if (this.tool && this.edit) {
      const [x, y] = this.toClient(this.edit.x, this.edit.y);
      const half = ((this.tool.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0) / 2 + 6;
      this.tool.style.transform = `translate3d(${Math.max(half, Math.min(this.vw - half, x))}px, ${y}px, 0)`;
    }
  }

  private drawPlots(top: number, bottom: number) {
    const ctx = this.ctx;
    for (let i = 0; i <= TRAVEL_SLOT; i++) {
      const y = tipY(i);
      if (y + 140 < top || y - 120 > bottom) continue;
      const cx = mx(i, SX);
      const open = i < TRAVEL_SLOT && game.s.stalls[i].level > 0;
      if (open) {
        ctx.fillStyle = 'rgba(70,96,8,.3)';
        this.diamond(cx + 12, y + 14, 178, 92);
        ctx.fill();
        continue;
      }
      ctx.lineJoin = 'round';
      this.diamond(cx, y + 16, 150, 84);
      ctx.fillStyle = this.theme.plot;
      ctx.strokeStyle = this.theme.rim;
      ctx.lineWidth = 12;
      ctx.stroke();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.lineWidth = 5;
      ctx.setLineDash([16, 13]);
      this.diamond(cx, y + 16, 124, 69);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = this.theme.rim;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) capsule(ctx, cx - 60 + k * 38, y + 20 + (k % 2) * 14, 9, 17);
      ctx.fill();
    }
  }
  private drawCan(c: Can) {
    const a = Math.min(1, c.t * 3.2);
    const hop = c.t < 0.45 ? Math.sin((c.t / 0.45) * Math.PI) * 46 : 0;
    this.shadow(c.x, c.y, 20, 8, 0.25);
    this.spr('i_soda', 36, c.x, c.y - 24 - hop, { rot: c.rot + (hop ? c.t * 9 : 0), mid: true, sx: a, sy: a });
    const tw = (this.t * 0.9 + c.x) % 2;
    if (tw < 0.5) {
      this.ctx.fillStyle = '#fff';
      this.star4(c.x + 15, c.y - 42, 13 * Math.sin((tw / 0.5) * Math.PI));
    }
  }
  private mood(i: number): Mood {
    const st = game.s.stalls[i];
    if (this.order?.i === i) return 'panic';
    if (this.glad[i].star > 0) return 'star';
    if (this.glad[i].joy > 0) return 'joy';
    return st.run || st.chef > 0 ? 'work' : 'sleep';
  }
  private drawStall(i: number) {
    const y = tipY(i) + 92;
    const q = this.sq[i].v;
    const b = this.build[i];
    const st = game.s.stalls[i];
    let dy = 0;
    let sy = 1 + q;
    if (b < 1) {
      if (b < 0.45) dy = -620 * (1 - (b / 0.45) ** 2);
      else {
        const p = (b - 0.45) / 0.55;
        sy = 1 - 0.24 * Math.exp(-p * 4) * Math.cos(p * 14);
      }
    }
    const stars = stallStars(st.level);
    const big = 1 + stars * 0.014;
    const { id } = STALLS[i];
    const c = this.bake(`stall_${id}`, STALL_W[i]);
    const flip = !isLeft(i);
    const ctx = this.ctx;
    const centerX = mx(i, SX);

    // Premium-подиум подчёркивает открытое заведение и визуально отделяет его от улицы.
    // Рисуется под киоском; не влияет на hit-test, экономику и сохранения.
    if (b >= 0.98) {
      const pulse = 0.5 + Math.sin(this.t * 2.2 + i * 0.8) * 0.5;
      ctx.save();
      ctx.translate(centerX, y + 18);
      ctx.fillStyle = 'rgba(42, 30, 18, .19)';
      ctx.beginPath();
      ctx.ellipse(0, 9, 164, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 172);
      glow.addColorStop(0, `rgba(255, 226, 151, ${0.19 + pulse * 0.08})`);
      glow.addColorStop(0.72, `rgba(255, 181, 79, ${0.11 + pulse * 0.04})`);
      glow.addColorStop(1, 'rgba(255, 181, 79, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(0, 0, 172, 49, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8c78d';
      ctx.strokeStyle = '#8b5734';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 4, 145, 29, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 249, 218, .9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 8]);
      ctx.beginPath();
      ctx.ellipse(0, 2, 132, 21, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const x = Math.cos(a) * 145;
        const yy = 4 + Math.sin(a) * 29;
        ctx.fillStyle = `rgba(255, 249, 196, ${0.55 + pulse * 0.4})`;
        ctx.beginPath();
        ctx.arc(x, yy, 3.2 + pulse * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(centerX, y + dy);
    ctx.scale((flip ? -1 : 1) * big * (1 - (sy - 1) * 0.7), sy * big);
    drawMascot(ctx, c, id, STALL_W[i], (STALL_W[i] * c.height) / c.width, { mood: this.mood(i), t: this.t, seed: i * 1.7, stars, flip });
    ctx.restore();

    // Тёплая гирлянда над фасадом: визуально оживляет работающие рестораны.
    // Всего пять ламп на заведение; эффект не создаёт отдельных DOM-узлов.
    if (b >= 0.98) {
      const stallH = (STALL_W[i] * c.height) / c.width;
      const signY = y - stallH * 0.76;
      const pulse = 0.72 + Math.sin(this.t * 2.4 + i * 0.9) * 0.12;
      ctx.save();
      ctx.strokeStyle = 'rgba(77, 43, 26, .62)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(centerX - 100, signY - 5);
      ctx.quadraticCurveTo(centerX, signY + 13, centerX + 100, signY - 5);
      ctx.stroke();
      for (let k = 0; k < 5; k++) {
        const x = centerX - 92 + k * 46;
        const u = (x - (centerX - 100)) / 200;
        const yy = signY - 5 + 18 * (1 - (2 * u - 1) ** 2);
        const phase = pulse + Math.sin(this.t * 3.1 + k * 1.4 + i) * 0.1;
        const glow = ctx.createRadialGradient(x, yy, 1, x, yy, 15);
        glow.addColorStop(0, `rgba(255, 232, 153, ${phase * 0.7})`);
        glow.addColorStop(1, 'rgba(255, 194, 86, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, yy, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = k % 2 ? '#ffe4a0' : '#fff1c5';
        ctx.beginPath();
        ctx.arc(x, yy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  private drawChef(i: number) {
    const [x, y] = chefSpot(i);
    const k = `chef_${STALLS[i].id}`;
    const im = IMG[k];
    const w = Math.round((CHEF_H * im.naturalWidth) / im.naturalHeight);
    const p = this.chefPop[i];
    const grow = p < 1 ? 1 + Math.sin(p * Math.PI * 2.4) * (1 - p) * 0.5 - (1 - p) ** 3 : 1;
    const hop = Math.sin(this.chefHop[i] * Math.PI) * 24;
    const bob = Math.sin(this.t * 2.5 + i * 1.7) * 0.014;
    // Мягкий тёплый свет из рабочей зоны подчёркивает активную кухню.
    if (game.s.stalls[i].run) {
      const pulse = 0.72 + Math.sin(this.t * 2.6 + i) * 0.08;
      const glow = this.ctx.createRadialGradient(x, y - 18, 5, x, y - 18, 82);
      glow.addColorStop(0, `rgba(255, 211, 126, ${0.19 * pulse})`);
      glow.addColorStop(0.58, `rgba(255, 173, 83, ${0.08 * pulse})`);
      glow.addColorStop(1, 'rgba(255, 173, 83, 0)');
      this.ctx.fillStyle = glow;
      this.ctx.beginPath();
      this.ctx.ellipse(x, y - 18, 82, 34, 0, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.shadow(x, y - 2, 40 - hop * 0.4, 13, 0.24);
    this.spr(k, w, x, y - hop, { flip: !isLeft(i), sx: grow * (1 - bob), sy: grow * (1 + bob) });
    // Небольшие клубы пара показывают, что кухня действительно работает.
    // Рисуем только у активного ресторана и не создаём дополнительных игровых объектов.
    if (game.s.stalls[i].run) this.drawCookingSteam(i, x + (isLeft(i) ? 44 : -44), y - 112 - hop);
    if (game.s.soda >= game.hireCost(i) && game.s.tut >= TUT_DONE) this.drawUp(x + (isLeft(i) ? 36 : -36), y - CHEF_H - 4 + Math.sin(this.t * 5) * 4);
  }
  /** Три лёгких струйки пара над кухней: чистый Canvas-эффект без спрайтов и таймеров. */
  private drawCookingSteam(i: number, x: number, y: number) {
    const ctx = this.ctx;
    ctx.save();
    for (let k = 0; k < 3; k++) {
      const phase = this.t * 2.1 + i * 0.8 + k * 1.65;
      const rise = (phase % 2.4) / 2.4;
      const sway = Math.sin(phase * 1.7) * 5;
      const alpha = (1 - rise) * 0.34;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = k === 1 ? '#fff5d8' : '#f7e4c4';
      ctx.lineWidth = 3.2 - rise * 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + (k - 1) * 9, y + 18 - rise * 28);
      ctx.bezierCurveTo(
        x + (k - 1) * 12 + sway, y + 9 - rise * 34,
        x + (k - 1) * 3 - sway, y + 4 - rise * 43,
        x + (k - 1) * 7 + sway * 0.5, y - rise * 52,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  private drawUp(x: number, y: number) {
    const ctx = this.ctx;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - 17);
    ctx.lineTo(x + 17, y + 1);
    ctx.lineTo(x + 7, y + 1);
    ctx.lineTo(x + 7, y + 15);
    ctx.lineTo(x - 7, y + 15);
    ctx.lineTo(x - 7, y + 1);
    ctx.lineTo(x - 17, y + 1);
    ctx.closePath();
    ctx.strokeStyle = '#2f6a12';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fillStyle = '#74d02b';
    ctx.fill();
  }
  private sign(x: number, y: number, w: number, text: string, size: number) {
    this.shadow(x, y - 2, w * 0.2, w * 0.07, 0.25);
    const h = this.spr('p_sign', w, x, y);
    this.ctx.save();
    this.ctx.translate(x, y - h * 0.62);
    const lines = text.split('\n');
    lines.forEach((l, k) => this.label(l, 0, (k - (lines.length - 1) / 2) * size * 1.12, size));
    this.ctx.restore();
  }
  private drawJunk(p: Spot) {
    const j = this.junk[p.id];
    const left = (j?.hp ?? JUNK_TAPS) / JUNK_TAPS;
    const k = JUNK.indexOf(p) % 2 ? 'd_weeds' : 'd_trash';
    const full = p.big ? 116 : 82;
    const q = 0.72 + 0.28 * left;
    this.shadow(p.x, p.y - 5, full * q * 0.44, full * q * 0.15, 0.2);
    this.spr(k, full, p.x + Math.sin(this.t * 60) * 5 * (j?.shake ?? 0), p.y + 4, { sx: q, sy: q * (1 - 0.12 * (j?.shake ?? 0)) });
    const want = game.spotOpen(p) && game.s.tut >= TUT_DONE && game.s.story.goals.some((g) => g.t === 'clean' && !game.met(g));
    if (want) this.spr('k_hand', 50, p.x + 14, p.y - 66 + Math.sin(this.t * 6) * 7, { mid: true });
  }
  private drawDecor(p: DecorItem) {
    const d = DECOR_BY[p.id];
    const a = this.drops.get(p) ?? 1;
    const fall = a < 0.5 ? -420 * (1 - (a / 0.5) ** 2) : 0;
    const sy = a < 0.5 || a >= 1 ? 1 : 1 - 0.2 * Math.exp(-(a - 0.5) * 8) * Math.cos((a - 0.5) * 26);
    const live = ['tree', 'flowers', 'topiary', 'bush', 'oak', 'palm'].includes(d.id);
    const up = d.fly ? -34 + Math.sin(this.t * 1.3 + p.x) * 12 : 0;
    this.shadow(p.x + 4, p.y - 4, d.w * (d.fly ? 0.26 : 0.45), d.w * (d.fly ? 0.09 : 0.16), 0.22);
    this.spr(d.k, d.w, p.x, p.y + fall + up + 3, {
      sy, sx: 2 - sy, skew: live ? Math.sin(this.t * 1.2 + p.x) * 0.024 : 0, rot: d.fly ? Math.sin(this.t * 0.9 + p.x) * 0.05 : 0, tint: d.gold ? 'gold' : undefined, flip: p.f,
    });
    if (!d.gold) return;
    const tw = (this.t * 0.7 + p.y * 0.01) % 1.6;
    this.ctx.fillStyle = '#fff';
    if (tw < 0.6) this.star4(p.x + 18, p.y - d.w * 0.78, 15 * Math.sin((tw / 0.6) * Math.PI));
  }
  private round(x: number, y: number, w: number, h: number, r: number) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  /** Красным отмечены дорога и площадки у киосков: там украшения не ставятся. */
  private drawZones(top: number, bottom: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(226,60,38,.3)';
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 4;
    ctx.setLineDash([20, 15]);
    ctx.lineDashOffset = -this.t * 18;
    roadPath(ctx);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i <= TRAVEL_SLOT; i++) {
      const z = stallZone(i);
      if (z.y > bottom || z.y + z.h < top) continue;
      this.round(z.x, z.y, z.w, z.h, 54);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  /** Вещь в руках: парит над лужайкой, а круг под ней показывает, можно ли поставить. */
  private drawEdit(e: Edit) {
    const ctx = this.ctx;
    const d = DECOR_BY[e.id];
    const ok = !e.bad;
    ctx.save();
    ctx.globalAlpha = 0.55 + Math.sin(this.t * 6) * 0.12;
    ctx.fillStyle = ok ? '#8be04a' : '#f0452e';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y - 4, d.w * 0.56, d.w * 0.23, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.globalAlpha = ok ? 1 : 0.72;
    this.spr(d.k, d.w, e.x, e.y - (this.grab ? 16 : 7) - Math.abs(Math.sin(this.t * 3.4)) * 6, { flip: e.f, tint: d.gold ? 'gold' : undefined });
    ctx.restore();
  }
  private drawBulbs(top: number, bottom: number) {
    const ctx = this.ctx;
    const x1 = this.offX + this.viewW;
    this.sc.bulbs.forEach((b, k) => {
      if (b.y < top || b.y > bottom || b.x < this.offX || b.x > x1) return;
      const a = 0.5 + 0.5 * Math.sin(this.t * 2.6 + k * 1.9);
      ctx.fillStyle = b.c;
      ctx.globalAlpha = 0.3 * a;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.45 + 0.55 * a;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4.6, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }
  /** Украшения, которые светятся в темноте. */
  private lights() {
    return game.s.decor.items.filter((q) => DECOR_BY[q.id].glow && this.inView(q.y, 200));
  }
  private drawLocked(i: number) {
    const next = game.nextLocked() === i;
    const y = tipY(i);
    if (next) {
      this.ctx.globalAlpha = 0.34 + Math.sin(this.t * 2) * 0.05;
      this.spr(`stall_${STALLS[i].id}`, STALL_W[i], mx(i, SX), y + 92, { flip: !isLeft(i), tint: '#4d6b18' });
      this.ctx.globalAlpha = 1;
      this.sign(mx(i, SX), y + 62 + Math.abs(Math.sin(this.t * 2.2)) * -5, 190, 'УЧАСТОК\nПРОДАЁТСЯ', 23);
    } else {
      const wait = game.waitingLot() === i;
      this.sign(mx(i, SX + 26), y + 52, wait ? 156 : 134, wait ? 'ЖДЁТ\nСЮЖЕТА' : 'СКОРО', wait ? 22 : 25);
      this.spr('k_lock', 48, mx(i, SX - 74), y + 44);
    }
  }
  private drawTravel() {
    const y = tipY(TRAVEL_SLOT);
    const ready = game.canTravel();
    const hop = ready ? Math.abs(Math.sin(this.t * 3)) * 12 : 0;
    this.shadow(mx(TRAVEL_SLOT, 150), y + 48, 80, 24, 0.25);
    this.spr('i_travel', 170, mx(TRAVEL_SLOT, 150), y + 58 - hop);
    this.sign(mx(TRAVEL_SLOT, 300), y + 70, 140, 'НОВЫЙ\nГОРОД', 22);
  }
  private drawGuest(g: Guest) {
    const ctx = this.ctx;
    const { w, h } = g;
    const vip = g.vip >= 0;
    const hop = Math.sin(g.hop * Math.PI) * 24;
    const step = (c: HTMLCanvasElement) => drawWalker(ctx, c, c.width, c.height, w, h, { split: g.split, cut: g.cut, ph: g.ph, walk: g.moving, breath: Math.sin(this.t * 3 + g.off) * 0.012 });
    if (vip) this.vipLight(g);
    this.shadow(g.x, g.y - 1, w * 0.42, w * 0.14, 0.24);
    // Короткая искра благодарности в момент обслуживания подчёркивает реакцию гостя.
    if (!vip && g.st === 'out' && g.hop > 0.42) {
      const pulse = Math.sin(this.t * 13 + g.off) * 0.5 + 0.5;
      ctx.save();
      ctx.globalAlpha = Math.min(0.82, (g.hop - 0.42) * 1.7) * (0.65 + pulse * 0.35);
      ctx.fillStyle = '#fff2a8';
      this.star4(g.x + g.face * (w * 0.34 + 8), g.y - h * 0.72 - hop, 7 + pulse * 4);
      ctx.restore();
    }
    // Лёгкий след движения у посетителей добавляет ощущение живой улицы.
    if (g.moving && !vip) {
      const trail = 0.16 + (Math.sin(this.t * 8 + g.off) + 1) * 0.07;
      ctx.fillStyle = `rgba(255, 247, 220, ${trail})`;
      ctx.beginPath();
      ctx.ellipse(g.x - g.face * w * 0.22, g.y - 2, 10, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(g.x, g.y - hop);
    ctx.scale(g.face, 1);
    if (vip) {
      // толстый золотой контур: силуэт, нарисованный по кругу
      const gold = this.bake(g.k, Math.round(w), '#ffcf2e');
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        ctx.save();
        ctx.translate(Math.cos(a) * 5, Math.sin(a) * 5);
        step(gold);
        ctx.restore();
      }
    }
    // Единый мягкий контактный свет отделяет персонажа от дорожки и декораций.
    ctx.shadowColor = 'rgba(22, 29, 42, .28)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;
    step(this.bake(g.k, Math.round(w)));
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.restore();
    if (g.food >= 0 && g.st !== 'wait') this.spr(`k_${STALLS[g.food].id}`, 32, g.x + g.face * w * 0.4, g.y - h * 0.24 - hop, { mid: true, flip: g.face < 0 });
  }
  /** Софит, лучи и световой круг: звезду видно с любого конца улицы. */
  private vipLight(g: Guest) {
    const ctx = this.ctx;
    const R = 195;
    const t = this.t;
    ctx.save();
    ctx.translate(g.x, g.y);
    for (const [k, a] of [[1, 0.55], [0.66, 0.8]]) {
      ctx.fillStyle = `rgba(255,224,84,${a * (0.75 + 0.25 * Math.sin(t * 4))})`;
      ctx.beginPath();
      ctx.ellipse(0, -2, 92 * k, 34 * k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#fff6c2';
    ctx.lineWidth = 4;
    const p = (t * 0.7) % 1;
    ctx.globalAlpha = 1 - p;
    ctx.beginPath();
    ctx.ellipse(0, -2, 60 + p * 80, 22 + p * 30, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.translate(0, -g.h * 0.52);
    const gr = ctx.createRadialGradient(0, 0, 12, 0, 0, R);
    gr.addColorStop(0, 'rgba(255,248,170,1)');
    gr.addColorStop(0.5, 'rgba(255,214,48,.78)');
    gr.addColorStop(1, 'rgba(255,205,40,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    for (let k = 0; k < 12; k++) {
      const a = t * 0.6 + (k / 12) * Math.PI * 2;
      const q = R * (k % 2 ? 0.8 : 1);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - 0.14) * q, Math.sin(a - 0.14) * q);
      ctx.lineTo(Math.cos(a + 0.14) * q, Math.sin(a + 0.14) * q);
    }
    ctx.fill();
    ctx.restore();
  }
  /** Звезда гуляет за пределами экрана: у края появляется медальон со стрелкой. */
  private farVip() {
    const g = this.guests.find((q) => q.vip >= 0);
    if (!g || this.decorOn || this.quiet) return null;
    const top = this.camY + 500;
    const bottom = this.camY + this.viewH - 330;
    if (g.y - g.h * 0.5 > top - 90 && g.y - g.h * 0.5 < bottom + 60) return null;
    const up = g.y < top;
    return { g, up, x: COL / 2, y: up ? top : bottom };
  }
  private drawFarVip() {
    const f = this.farVip();
    if (!f) return;
    const ctx = this.ctx;
    const y = f.y + Math.sin(this.t * 6) * 6 * (f.up ? -1 : 1);
    const d = f.up ? -1 : 1;
    ctx.save();
    ctx.translate(f.x, y);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-26, d * 46);
    ctx.lineTo(0, d * 84);
    ctx.lineTo(26, d * 46);
    ctx.closePath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 12;
    ctx.stroke();
    const gr = ctx.createLinearGradient(0, -56, 0, 56);
    gr.addColorStop(0, '#fff09a');
    gr.addColorStop(1, '#ff9f1f');
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 45, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6d6';
    ctx.fill();
    ctx.clip();
    const c = this.bake(f.g.k, 74);
    ctx.drawImage(c, -37, -40, 74, (74 * c.height) / c.width);
    ctx.restore();
    this.label('VIP', f.x, y - d * 58, 30, '#ffe14d');
  }
  private drawBubble(g: Guest) {
    const ctx = this.ctx;
    if (g.vip >= 0) {
      const y = g.y - g.h - 30 + Math.sin(this.t * 4) * 4;
      this.spr('k_crown', 58, g.x, y - 42 + Math.sin(this.t * 4 + 0.8) * 4, { mid: true, rot: Math.sin(this.t * 2.4) * 0.12 });
      'VIP'.split('').forEach((ch, k) => {
        ctx.save();
        ctx.translate(g.x + (k - 1) * 36, y + (k === 1 ? -5 : 0));
        ctx.rotate((k - 1) * 0.17);
        const gr = ctx.createLinearGradient(0, -20, 0, 18);
        gr.addColorStop(0, '#fff3a0');
        gr.addColorStop(0.5, '#ffd23c');
        gr.addColorStop(1, '#ff9a1f');
        this.label(ch, 0, 0, 47, gr as unknown as string);
        ctx.restore();
      });
      ctx.fillStyle = '#fff';
      for (let k = 0; k < 3; k++) {
        const p = (this.t * 0.8 + k / 3) % 1;
        this.star4(g.x + Math.sin(k * 2.4 + 1) * 66, g.y - 40 - k * 62, 15 * Math.sin(p * Math.PI));
      }
      return;
    }
    if (g.st !== 'wait' || g.tgt < 0) return;
    const a = Math.min(1, g.wait * 5);
    const x = g.x + g.face * -8;
    const y = g.y - g.h - 26;
    ctx.save();
    ctx.translate(x, y + 24);
    ctx.scale(a, a);
    ctx.translate(0, -24);
    ctx.beginPath();
    ctx.arc(0, 0, 25, Math.PI * 0.62, Math.PI * 0.38 + Math.PI * 2);
    ctx.lineTo(0, 37);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.restore();
    if (a >= 1) this.spr(`k_${STALLS[g.tgt].id}`, STALLS[g.tgt].id === 'boba' ? 23 : 35, x, y, { mid: true });
  }
  private drawOrder(i: number) {
    const o = this.order!;
    const ctx = this.ctx;
    const x = isLeft(i) ? 62 : 706;
    const y = this.stallTop(i) + 34;
    const s = 1 + Math.sin(this.t * 9) * 0.035 + o.kick * 0.16;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0.2, 1.32, true);
    ctx.lineTo(62, 56);
    ctx.closePath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.stroke();
    const g = ctx.createLinearGradient(0, -56, 0, 56);
    g.addColorStop(0, '#ff7d5c');
    g.addColorStop(1, '#df3524');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineCap = 'round';
    ctx.lineWidth = 11;
    ctx.strokeStyle = 'rgba(90,20,10,.45)';
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = o.left < 3 ? '#fff' : '#ffe14d';
    ctx.beginPath();
    ctx.arc(0, 0, 44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (o.left / ORDER_SEC));
    ctx.stroke();
    this.label(String(ORDER_TAPS - o.have), 0, 2, 46);
    ctx.restore();
    this.label('СРОЧНО!', x + 10, y - 78, 30, '#ffe14d');
    this.spr('k_hand', 84, mx(i, SX + 25), tipY(i) - 6 + Math.abs(Math.sin(this.t * 9)) * 20, { mid: true });
  }
  /** Деревянный пузырь с прогрессом готовки, как в референсе. */
  private drawRing(i: number) {
    if (this.order?.i === i) return this.drawOrder(i);
    const ctx = this.ctx;
    const st = game.s.stalls[i];
    const idle = !st.run && st.chef <= 0;
    const x = isLeft(i) ? 52 : 698;
    const y = this.stallTop(i) + 30 + (idle ? Math.sin(this.t * 6) * 5 : 0);
    const R = 45;
    const fast = game.time(i) < 0.35 && !idle;
    const p = fast ? 1 : idle ? 0 : Math.min(1, st.prog);
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, R, 0.2, 1.32, true);
    ctx.lineTo(R + 5, R - 1);
    ctx.closePath();
    const wood = ctx.createLinearGradient(-R, -R, R, R);
    wood.addColorStop(0, '#9a7055');
    wood.addColorStop(1, '#6a4634');
    ctx.strokeStyle = '#47211a';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = wood;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#6e4034';
    ctx.fill();
    ctx.strokeStyle = '#3a1c16';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.clip();
    const id = STALLS[i].id;
    const w = id === 'boba' ? 31 : 50;
    this.spr(`k_${id}`, w, 0, 0, { mid: true, tint: '#3b1b14' });
    const level = 34 - 68 * p;
    ctx.beginPath();
    ctx.rect(-36, level, 72, 72);
    ctx.clip();
    const juice = ctx.createLinearGradient(0, -34, 0, 34);
    juice.addColorStop(0, '#ffdc45');
    juice.addColorStop(1, '#f7a90f');
    ctx.fillStyle = juice;
    ctx.fillRect(-36, -36, 72, 72);
    this.spr(`k_${id}`, w, 0, 0, { mid: true });
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.fillRect(-36, level, 72, 2.5);
    ctx.restore();
    if (idle && game.s.tut >= 2) this.spr('k_hand', 44, x + 26, y + 58 + Math.sin(this.t * 6) * 7, { mid: true });
  }
  private drawBits() {
    const ctx = this.ctx;
    for (const b of this.bits) {
      const p = b.t / b.life;
      if (b.k === 'text') {
        const s = b.t < 0.12 ? 0.5 + (b.t / 0.12) * 0.6 : 1;
        ctx.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
        if (b.r) {
          ctx.font = `900 ${b.size}px Rubik, sans-serif`;
          const w = ctx.measureText(b.text!).width;
          this.spr('i_coin', 30, b.x - w / 2 - 4, b.y, { mid: true, sx: s, sy: s });
          this.label(b.text!, b.x + 16, b.y, b.size * s, b.c);
        } else this.label(b.text!, b.x, b.y, b.size * s, b.c);
        ctx.globalAlpha = 1;
      } else if (b.k === 'coin') this.spr('i_coin', 26, b.x, b.y, { mid: true, sx: Math.cos(b.t * 13), rot: b.r * 0.1 });
      else if (b.k === 'heart') {
        ctx.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1;
        this.spr('i_heart', b.size, b.x + Math.sin(b.t * 7) * 5, b.y, { mid: true });
        ctx.globalAlpha = 1;
      } else if (b.k === 'star') {
        ctx.fillStyle = p < 0.3 ? '#fff' : (b.c ?? '#fff2a6');
        this.star4(b.x, b.y, b.size * Math.sin(Math.min(1, p) * Math.PI), b.r);
      } else {
        const dust = b.k === 'dust';
        ctx.fillStyle = dust ? `rgba(240,222,182,${0.85 * (1 - p)})` : `rgba(255,255,255,${0.5 * (1 - p)})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * (dust ? 0.6 + p * 0.7 : 0.5 + p * 0.9), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  private drawBalloon(cam: number) {
    const b = this.balloon!;
    const y = cam + b.y + Math.sin(b.t * 1.7) * 16;
    this.spr('p_balloon', 112, b.x, y, { mid: true, rot: Math.sin(b.t * 1.2) * 0.06 });
    this.ctx.fillStyle = '#fff';
    for (let k = 0; k < 3; k++) this.star4(b.x + Math.cos(b.t + k * 2.1) * 72, y + Math.sin(b.t * 1.3 + k * 2.1) * 84, 16 * Math.abs(Math.sin(b.t * 2 + k)));
  }
  private glow(x: number, y: number, r: number, a: number) {
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,205,110,${a})`);
    g.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  /** Ночной рынок: земля тёмная, а у киосков и фонарей лежат тёплые пятна света. */
  private nightGround(top: number, bottom: number) {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#676dbd';
    ctx.fillRect(this.offX - 5, top - 20, this.viewW + 10, bottom - top + 40);
    ctx.globalCompositeOperation = 'lighter';
    const pool = (x: number, y: number, r: number, a: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.55);
      this.glow(0, 0, r, a);
      ctx.restore();
    };
    for (let i = 0; i < STALLS.length; i++) if (game.s.stalls[i].level > 0 && this.inView(tipY(i), 300)) pool(mx(i, 244), tipY(i) + 44, 290, 0.75);
    for (const p of this.lights()) pool(p.x + 8, p.y, 190, 0.75);
    ctx.globalCompositeOperation = 'source-over';
  }
  private drawNight() {
    const ctx = this.ctx;
    const n = this.night;
    ctx.globalCompositeOperation = 'multiply';
    const mix = (a: number, b: number) => Math.round(a + (b - a) * n);
    ctx.fillStyle = `rgb(${mix(255, 92)},${mix(255, 98)},${mix(255, 178)})`;
    ctx.fillRect(this.offX - 5, this.camY - 5, this.viewW + 10, this.viewH + 10);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < STALLS.length; i++) if (game.s.stalls[i].level > 0 && this.inView(tipY(i), 300)) this.glow(mx(i, SX + 30), tipY(i) - 6, 230, 0.5 * n);
    const lamp = this.theme.night ? 0.7 : 0.62 * n;
    for (const p of this.lights()) this.glow(p.x + 10, p.y - 92, 120, lamp);
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- погода и живность ---------- */
  private updateMotes(dt: number) {
    const kind = this.theme.ambient;
    const n = Math.round((kind === 'snow' ? 60 : kind === 'butterfly' ? 5 : 22) * Math.min(2.2, this.viewW / COL));
    while (this.motes.length < n) {
      const c = kind === 'petal' ? ['#ffc2d6', '#ff9fc0'] : kind === 'leaf' ? ['#f08a2c', '#e0622a', '#f2b43a'] : kind === 'butterfly' ? ['#ff8f5a', '#6fc3ff', '#ffe066', '#ff9ccf'] : ['#ffffff'];
      this.motes.push({
        x: this.offX + Math.random() * this.viewW, y: this.camY + Math.random() * this.viewH,
        vx: 0, vy: 0, p: Math.random() * 9, s: 0.7 + Math.random() * 0.6, c: c[this.motes.length % c.length],
      });
    }
    for (const m of this.motes) {
      m.p += dt;
      if (kind === 'butterfly') {
        m.vx += (Math.cos(m.p * 0.7 + m.s * 9) * 70 - m.vx) * dt;
        m.vy += (Math.sin(m.p * 1.1 + m.s * 5) * 46 - m.vy) * dt;
      } else if (kind === 'firefly') {
        m.vx = Math.cos(m.p * 0.6 + m.s * 9) * 26;
        m.vy = Math.sin(m.p * 0.8 + m.s * 5) * 22;
      } else {
        m.vx = Math.sin(m.p * 1.4) * 34 + (kind === 'snow' ? -10 : -38);
        m.vy = (kind === 'snow' ? 78 : 62) * m.s;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const x1 = this.offX + this.viewW + 30;
      const y1 = this.camY + this.viewH + 30;
      if (m.x < this.offX - 30) m.x = x1;
      if (m.x > x1) m.x = this.offX - 30;
      if (m.y > y1) m.y = this.camY - 30;
      if (m.y < this.camY - 60) m.y = y1;
    }
  }
  private drawMotes() {
    const ctx = this.ctx;
    const kind = this.theme.ambient;
    for (const m of this.motes) {
      ctx.fillStyle = m.c;
      if (kind === 'butterfly') {
        const f = 0.35 + Math.abs(Math.sin(m.p * 13)) * 0.65;
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.vx * 0.006);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        for (const d of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(d * 7 * f, -3, 7.5 * f, 9, d * 0.5, 0, Math.PI * 2);
          ctx.ellipse(d * 5 * f, 7, 5 * f, 6, d * -0.4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fill();
        }
        ctx.fillStyle = INK;
        ctx.fillRect(-1.6, -8, 3.2, 18);
        ctx.restore();
      } else if (kind === 'firefly') {
        const a = 0.35 + 0.65 * Math.abs(Math.sin(m.p * 1.3));
        ctx.globalCompositeOperation = 'lighter';
        this.glow(m.x, m.y, 26 * m.s, 0.75 * a);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(255,250,190,${a})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 3.4 * m.s, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.p * 1.6);
        ctx.beginPath();
        if (kind === 'snow') ctx.arc(0, 0, 4.6 * m.s, 0, Math.PI * 2);
        else ctx.ellipse(0, 0, 9 * m.s, 5 * m.s * (0.4 + 0.6 * Math.abs(Math.cos(m.p * 2))), 0, 0, Math.PI * 2);
        ctx.globalAlpha = 0.9;
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /* ---------- указатель обучения ---------- */
  private placeHand(cam: number) {
    const el = this.hand;
    if (!el) return;
    const s = game.s;
    let p: [number, number] | null = null;
    if (this.quiet || this.decorOn) p = null;
    else if (s.tut === 0) p = [SX + 12, tipY(0) - 60];
    else if (s.tut === 1) p = game.plan(0).ok ? [250, tipY(0) + 176] : [SX + 12, tipY(0) - 60];
    else if (s.tut === 2) p = [380, tipY(0) + 8];
    else if (s.tut === 3 && this.cans.length) p = [this.cans[0].x + 8, this.cans[0].y + 6];
    else if (s.tut === 4 && s.coins >= game.unlockCost(1)) p = [mx(1, 250), tipY(1) + 176];
    if (!p || p[1] < cam + 380 || p[1] > cam + this.viewH) {
      el.style.opacity = '0';
      return;
    }
    const [x, y] = [(p[0] - this.offX) * this.S, (p[1] - cam) * this.S];
    el.style.opacity = '1';
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }
}

export const world = new World();
