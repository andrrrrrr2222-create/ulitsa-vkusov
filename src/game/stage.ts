/*
 * Сцена дуэли: два холста. Задний — арена, публика и босс, передний — снаряды, блюда, вспышки и надписи.
 * Правил игры здесь нет: только то, как всё выглядит и движется.
 */
import type { BossId, Move } from '../game/content';
import { GUESTS, IMG } from '../world/sprites';
import { ARENAS, paintArena } from './arena';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#3b1a10';

interface Bit {
  k: 'dot' | 'star' | 'ring' | 'smoke' | 'img' | 'flame' | 'text' | 'line'; x: number; y: number; vx: number; vy: number; g: number; t: number; life: number;
  size: number; r: number; vr: number; c: string; img?: string; text?: string; back?: boolean; drag?: number;
}
interface Food { img: string; x: number; y: number; t: number; d: number; rot: number; big: boolean; done: () => void }
export interface Shot { id: number; tile: number; x0: number; y0: number; x1: number; y1: number; t: number; d: number; x: number; y: number; r: number }
interface Banner { text: string; sub: string; c: string; t: number; d: number; big: boolean }

/** Рот босса в долях спрайта: туда летят блюда. */
const MOUTH: Record<BossId, [number, number]> = {
  raccoon: [0.44, 0.37], robot: [0.6, 0.3], tycoon: [0.6, 0.4], panda: [0.49, 0.32], crab: [0.54, 0.47], pumpkin: [0.46, 0.61], yeti: [0.56, 0.28], dragon: [0.36, 0.42], mech: [0.46, 0.5],
};
const SHOT: Record<BossId, { img?: string; c: string; hot?: boolean }> = {
  raccoon: { img: 'i_soda', c: '#ff7a63' }, robot: { c: '#c9d3d8' }, tycoon: { c: '#b9b9bd' }, panda: { c: '#8fd15a' }, crab: { c: '#8fe2ff' }, pumpkin: { c: '#ffb45c' }, yeti: { c: '#ffffff' },
  dragon: { c: '#ff8a2c', hot: true }, mech: { c: '#ffcf5a', hot: true },
};
const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export class DuelStage {
  w = 0;
  h = 0;
  /** Скорость времени: замедляется в моменты парирования и коронного блюда. */
  speed = 1;
  hype = 0.25;
  rage = 0;
  stun = 0;
  /** Радиус кольца парирования: 1 — точное совпадение; null — кольца нет. */
  ring: { q: number; ok: boolean; dead: boolean } | null = null;
  shots: Shot[] = [];
  dark = 0;
  /** Кухня на последнем издыхании: по краям пульсирует красный. */
  danger = 0;
  suck = 0;
  /** До начала боя арена пуста: босс врывается на неё с отсчётом. */
  empty = true;
  private a: Ctx;
  private b: Ctx;
  private bg = document.createElement('canvas');
  private white!: HTMLCanvasElement;
  private aura!: HTMLCanvasElement;
  private fans: { c: HTMLCanvasElement; x: number; y: number; h: number; p: number; v: number }[] = [];
  private dpr = 1;
  private s = 4;
  private hy = 0;
  private feet = 0;
  private bh = 0;
  private t = 0;
  private bits: Bit[] = [];
  private foods: Food[] = [];
  private motes: { x: number; y: number; p: number; s: number }[] = [];
  private bulges: number[] = [];
  private banner: Banner | null = null;
  private cut: { chef: string; food: string; name: string; t: number; d: number } | null = null;
  private rain: { t: number; food: string; x: number; done: () => void } | null = null;
  private shakeA = 0;
  private flash = 0;
  private flashC = '#fff';
  private zoom = 0;
  private squash = { v: 0, d: 0 };
  private hurtT = 0;
  private pose: { k: Move | 'roar' | 'win' | 'lose' | 'enter'; t: number; d: number } | null = null;
  private cracks: { a: number; l: number; w: number }[] = [];
  private crackT = 0;

  constructor(private back: HTMLCanvasElement, private front: HTMLCanvasElement, private id: BossId) {
    this.a = back.getContext('2d', { alpha: false })!;
    this.b = front.getContext('2d')!;
  }

  /** feet — где стоят ноги босса, top — нижний край верхней панели (в пикселях экрана). */
  resize(feet: number, top: number) {
    this.w = innerWidth;
    this.h = innerHeight;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [this.back, this.front]) {
      c.width = Math.round(this.w * this.dpr);
      c.height = Math.round(this.h * this.dpr);
    }
    this.s = this.h / 170;
    this.feet = feet;
    this.hy = feet - 11 * this.s;
    this.bh = Math.min(66 * this.s, (feet - top) * 0.9, this.w * 0.86);
    this.bg.width = this.back.width;
    this.bg.height = this.back.height;
    const g = this.bg.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.scale(this.dpr, this.dpr);
    paintArena(g, this.w, this.h, this.hy, this.s, this.id);
    this.bake();
  }
  private bake() {
    const im = IMG[`b_${this.id}`];
    const mk = (pad: number) => {
      const c = document.createElement('canvas');
      c.width = im.naturalWidth + pad * 2;
      c.height = im.naturalHeight + pad * 2;
      return c;
    };
    this.white = mk(0);
    const x = this.white.getContext('2d')!;
    x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#fff';
    x.fillRect(0, 0, this.white.width, this.white.height);
    // мягкое сияние: силуэт, размытый многократным сдвигом
    this.aura = mk(60);
    const y = this.aura.getContext('2d')!;
    y.globalAlpha = 0.05;
    for (let r = 6; r <= 54; r += 8) for (let k = 0; k < 14; k++) y.drawImage(this.white, 60 + Math.cos((k / 14) * TAU) * r, 60 + Math.sin((k / 14) * TAU) * r);
    y.globalAlpha = 1;
    y.globalCompositeOperation = 'source-in';
    y.fillStyle = '#ff5a1c';
    y.fillRect(0, 0, this.aura.width, this.aura.height);
    /* публика */
    const tint = ARENAS[this.id].crowd;
    const baked = GUESTS.map((g) => {
      const im2 = IMG[g.k];
      const c = document.createElement('canvas');
      c.height = Math.round(17 * this.s * this.dpr);
      c.width = Math.round((c.height * im2.naturalWidth) / im2.naturalHeight);
      const q = c.getContext('2d')!;
      q.imageSmoothingQuality = 'high';
      q.drawImage(im2, 0, 0, c.width, c.height);
      q.globalCompositeOperation = 'source-atop';
      q.fillStyle = tint;
      q.fillRect(0, 0, c.width, c.height);
      return c;
    });
    this.fans = [];
    const n = Math.ceil(this.w / (8.4 * this.s)) + 2;
    for (let row = 0; row < 2; row++) for (let k = 0; k < n; k++) this.fans.push({ c: baked[(k * 4 + row * 5) % baked.length], x: (k - (n - 1) / 2 + row * 0.5) * 8.4 * this.s, y: (row ? 3.2 : -0.6) * this.s, h: (row ? 16.5 : 14.5) * this.s, p: (k * 2.4 + row) % TAU, v: 0.8 + ((k * 7) % 5) * 0.12 });
  }
  get mouth(): [number, number] {
    const im = IMG[`b_${this.id}`];
    const m = MOUTH[this.id];
    const w = (this.bh * im.naturalWidth) / im.naturalHeight;
    return [this.w / 2 + (m[0] - 0.5) * w, this.feet - this.bh * (1 - m[1])];
  }
  /** Центр босса: сюда нужно нажимать, чтобы парировать. */
  get core(): [number, number, number] {
    return [this.w / 2, this.feet - this.bh * 0.5, this.bh * 0.3];
  }

  /* ---------- события ---------- */
  shake(a: number) {
    if (!reduce) this.shakeA = Math.max(this.shakeA, a);
  }
  blink(a: number, c = '#fff') {
    this.flash = Math.max(this.flash, reduce ? a * 0.3 : a);
    this.flashC = c;
  }
  say(text: string, sub = '', c = '#ffe14d', d = 1.5, big = true) {
    this.banner = { text, sub, c, t: 0, d, big };
  }
  play(k: Move | 'roar' | 'win' | 'lose', d: number) {
    this.pose = { k, t: 0, d };
  }
  enter() {
    this.empty = false;
    this.pose = { k: 'enter', t: 0, d: 1 };
    setTimeout(() => this.stomp(true), 540);
  }
  private bit(p: Partial<Bit> & { x: number; y: number }) {
    this.bits.push({ k: 'dot', vx: 0, vy: 0, g: 0, t: 0, life: 0.6, size: 5, r: Math.random() * TAU, vr: 0, c: '#fff', ...p });
  }
  burst(x: number, y: number, n: number, colors: string[], power: number) {
    const s = this.s;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = (0.3 + Math.random()) * power * s;
      this.bit({ k: i % 3 ? 'dot' : 'star', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * s * 0.25, g: 90 * s, life: 0.45 + Math.random() * 0.5, size: s * (0.5 + Math.random() * 1.1), c: colors[i % colors.length], vr: (Math.random() - 0.5) * 12, drag: 2.2 });
    }
  }
  wave(x: number, y: number, size: number, c: string, life = 0.45, back = false) {
    this.bit({ k: 'ring', x, y, size, life, c, back });
  }
  /** Блюдо летит с плитки в рот; done срабатывает в момент попадания. */
  throwFood(img: string, x: number, y: number, big: boolean, done: () => void) {
    this.foods.push({ img, x, y, t: 0, d: big ? 0.3 : 0.24, rot: (Math.random() - 0.5) * 9, big, done });
  }
  /** Попадание: сочность растёт вместе с серией. */
  bite(text: string, crit: boolean, combo: number, food: string) {
    const [x, y] = this.mouth;
    const s = this.s;
    const k = Math.min(1, combo / 40);
    this.squash.d += crit ? 7 : 4.4;
    this.hurtT = crit ? 0.16 : 0.09;
    this.bulges.push(0);
    this.shake((crit ? 1.5 : 0.55) + k * 0.7);
    this.wave(x, y, s * (crit ? 26 : 14 + k * 8), crit ? '#ffe14d' : '#fff', crit ? 0.42 : 0.3);
    this.burst(x, y, crit ? 26 : 10 + Math.round(k * 10), ['#fff', '#ffe14d', '#ffb14a', '#ff7a4d'], crit ? 34 : 22 + k * 8);
    if (crit) {
      this.blink(0.1, '#fff2b0');
      for (let i = 0; i < 9; i++) this.bit({ k: 'line', x, y, r: (i / 9) * TAU + Math.random() * 0.4, life: 0.26, size: s * 30, c: '#fff6c8' });
    }
    for (let i = 0; i < (crit ? 4 : 1); i++) this.bit({ k: 'img', img: food, x, y, vx: (Math.random() - 0.5) * 60 * s, vy: -(22 + Math.random() * 26) * s, g: 130 * s, life: 0.7, size: s * 4.6, vr: (Math.random() - 0.5) * 14 });
    this.bit({ k: 'text', text, x: x + (Math.random() - 0.5) * 22 * s, y: y - 14 * s, vy: -17 * s, life: 0.85, size: s * (crit ? 8.6 : 5.6 + k * 1.6), c: crit ? '#ffe14d' : '#fff', drag: 1.6 });
    this.hype = Math.min(1, this.hype + (crit ? 0.12 : 0.03));
  }
  swat(q: Shot) {
    this.wave(q.x, q.y, this.s * 13, '#fff', 0.28);
    this.burst(q.x, q.y, 14, [SHOT[this.id].c, '#fff', '#ffe14d'], 26);
    this.bit({ k: 'text', text: 'БАЦ!', x: q.x, y: q.y - 6 * this.s, vy: -14 * this.s, life: 0.6, size: this.s * 5.4, c: '#ffe14d', drag: 1.5 });
  }
  splash(x: number, y: number) {
    this.shake(1.6);
    this.blink(0.2, '#ff3a24');
    this.wave(x, y, this.s * 16, SHOT[this.id].c, 0.35);
    this.burst(x, y, 16, [SHOT[this.id].c, '#fff'], 22);
  }
  parried() {
    const [x, y] = this.core;
    this.blink(0.75);
    this.shake(2.6);
    this.speed = 0.25;
    this.zoom = 1;
    this.wave(x, y, this.s * 62, '#8fe8ff', 0.6);
    this.wave(x, y, this.s * 40, '#fff', 0.45);
    this.burst(x, y, 46, ['#fff', '#8fe8ff', '#ffe14d'], 52);
    for (let i = 0; i < 16; i++) this.bit({ k: 'line', x, y, r: (i / 16) * TAU, life: 0.4, size: this.s * 56, c: '#dff8ff' });
    this.hype = 1;
  }
  /** Удар об пол: волны, трещины и пыль. */
  stomp(hard: boolean) {
    const s = this.s;
    this.shake(hard ? 5 : 2);
    this.blink(hard ? 0.5 : 0.15, hard ? '#ff5a3a' : '#fff');
    for (let i = 0; i < 3; i++) this.bit({ k: 'ring', x: this.w / 2, y: this.feet, size: s * (40 + i * 26), life: 0.5 + i * 0.16, c: i ? '#fff0c8' : '#ffb14a', back: true, r: 0.28 });
    for (let i = 0; i < 26; i++) {
      const d = i % 2 ? 1 : -1;
      this.bit({ k: 'smoke', x: this.w / 2 + d * Math.random() * 20 * s, y: this.feet - 2 * s, vx: d * (24 + Math.random() * 46) * s, vy: -Math.random() * 16 * s, life: 0.7 + Math.random() * 0.5, size: s * (3 + Math.random() * 4), c: '255,236,205', back: true, drag: 2.6 });
    }
    this.cracks = Array.from({ length: 11 }, (_, i) => ({ a: (i / 11) * TAU + Math.random() * 0.4, l: 14 + Math.random() * 22, w: 0.7 + Math.random() * 0.8 }));
    this.crackT = 2.6;
  }
  cutin(chef: string, food: string, name: string, d: number) {
    this.cut = { chef, food, name, t: 0, d };
    this.speed = 0;
  }
  /** Гигантское блюдо падает на босса. */
  drop(food: string, done: () => void) {
    this.rain = { t: 0, food, x: this.w / 2, done };
  }
  blast(food: string) {
    const [x, y] = this.mouth;
    const s = this.s;
    this.blink(1);
    this.shake(7);
    this.zoom = 1.4;
    this.squash.d += 13;
    this.bulges.push(0, -0.12, -0.24);
    for (let i = 0; i < 4; i++) this.wave(x, y, s * (46 + i * 24), ['#fff', '#ffe14d', '#ff9a3c', '#ff5a3a'][i], 0.5 + i * 0.12);
    for (let i = 0; i < 26; i++) this.bit({ k: 'line', x, y, r: (i / 26) * TAU, life: 0.55, size: s * (70 + Math.random() * 40), c: i % 2 ? '#fff6c8' : '#ffc04a' });
    this.burst(x, y, 90, ['#fff', '#ffe14d', '#ffb14a', '#ff7a4d', '#a6ea6e'], 74);
    for (let i = 0; i < 20; i++) this.bit({ k: 'img', img: food, x, y, vx: (Math.random() - 0.5) * 150 * s, vy: -(20 + Math.random() * 90) * s, g: 150 * s, life: 1.3, size: s * (5 + Math.random() * 6), vr: (Math.random() - 0.5) * 16 });
    this.stomp(false);
    this.hype = 1;
  }
  party() {
    this.play('win', 9);
    this.blink(0.8, '#fff2b0');
    this.hype = 1;
    this.rage = 0;
    this.dark = 0;
    this.shots = [];
    const [x, y] = this.core;
    this.burst(x, y, 70, ['#ffe14d', '#fff', '#a6ea6e', '#6fd3ff', '#ff9ecb'], 66);
    for (let i = 0; i < 14; i++) this.bit({ k: 'img', img: 'i_heart', x: x + (Math.random() - 0.5) * 60 * this.s, y, vy: -(16 + Math.random() * 26) * this.s, life: 1.6 + Math.random(), size: this.s * (5 + Math.random() * 4), vr: (Math.random() - 0.5) * 3 });
  }

  /* ---------- ход времени ---------- */
  update(real: number) {
    this.t += real;
    if (this.speed < 1 && !this.cut) this.speed = Math.min(1, this.speed + real * 1.5);
    const dt = real * Math.max(0.25, this.speed);
    const s = this.s;
    this.shakeA = Math.max(0, this.shakeA - real * (6 + this.shakeA * 4));
    this.flash = Math.max(0, this.flash - real * 3.2);
    this.zoom = Math.max(0, this.zoom - real * 1.7);
    this.hurtT = Math.max(0, this.hurtT - real);
    this.hype = Math.max(0.2, this.hype - real * 0.05);
    this.crackT = Math.max(0, this.crackT - real);
    this.squash.d += (-this.squash.v * 340 - this.squash.d * 15) * real;
    this.squash.v += this.squash.d * real;
    this.bulges = this.bulges.map((p) => p + real * 1.7).filter((p) => p < 1.05);
    if (this.pose && (this.pose.t += real) > this.pose.d) this.pose = null;
    if (this.banner && (this.banner.t += real) > this.banner.d) this.banner = null;
    if (this.cut && (this.cut.t += real) > this.cut.d) {
      this.cut = null;
      this.speed = 0.6;
    }
    if (this.rain && (this.rain.t += real * 1.9) >= 1) {
      const r = this.rain;
      this.rain = null;
      this.blast(r.food);
      r.done();
    }
    for (const f of this.foods) f.t += real;
    for (const f of this.foods) if (f.t >= f.d) f.done();
    this.foods = this.foods.filter((f) => f.t < f.d);
    for (const b of this.bits) {
      b.t += dt;
      b.vy += b.g * dt;
      if (b.drag) {
        const k = Math.exp(-b.drag * dt);
        b.vx *= k;
        b.vy *= k;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;
    }
    this.bits = this.bits.filter((b) => b.t < b.life);
    /* пламя ярости и вихрь пожирателя */
    if (this.rage > 0.02 && Math.random() < real * 70 * this.rage) {
      this.bit({ k: 'flame', back: true, x: this.w / 2 + (Math.random() - 0.5) * this.bh * 0.95, y: this.feet - Math.random() * this.bh * 0.35, vy: -(24 + Math.random() * 34) * s, vx: (Math.random() - 0.5) * 8 * s, life: 0.6 + Math.random() * 0.5, size: s * (5 + Math.random() * 7), c: Math.random() < 0.5 ? '255,150,40' : '255,80,30' });
    }
    if (this.suck > 0) {
      const [mx, my] = this.mouth;
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * TAU;
        const q = (50 + Math.random() * 40) * s;
        this.bit({ k: 'dot', x: mx + Math.cos(a) * q, y: my + Math.sin(a) * q, vx: -Math.cos(a) * q * 1.9, vy: -Math.sin(a) * q * 1.9, life: 0.5, size: s * 0.9, c: '#fff' });
      }
    }
    while (this.motes.length < 34) this.motes.push({ x: Math.random(), y: Math.random(), p: Math.random() * 9, s: 0.5 + Math.random() });
  }

  /* ---------- отрисовка ---------- */
  draw() {
    const { a, b, w, h, dpr } = this;
    const j = this.shakeA * this.s * 0.8;
    const ox = (Math.random() - 0.5) * j * 2;
    const oy = (Math.random() - 0.5) * j * 2;
    const z = 1 + this.zoom * 0.05;
    const [mx, my] = this.core;
    a.setTransform(dpr * z, 0, 0, dpr * z, (mx - mx * z + ox) * dpr, (my - my * z + oy) * dpr);
    a.fillStyle = '#000';
    a.fillRect(-w, -h, w * 3, h * 3);
    const over = 1 + (j * 2.4) / Math.min(w, h);
    a.drawImage(this.bg, w / 2 - (w / 2) * over, h / 2 - (h / 2) * over, w * over, h * over);
    this.drawBeams(a);
    this.drawFans(a);
    if (this.crackT > 0) this.drawCracks(a);
    this.drawRays(a);
    for (const q of this.bits) if (q.back) this.drawBit(a, q);
    if (!this.empty) this.drawBoss(a);
    this.drawMotes(a);
    if (this.dark > 0) {
      const g = a.createRadialGradient(mx, my, this.bh * 0.2, mx, my, this.bh * 0.95);
      g.addColorStop(0, `rgba(14,8,34,${0.25 * this.dark})`);
      g.addColorStop(1, `rgba(14,8,34,${0.86 * this.dark})`);
      a.fillStyle = g;
      a.fillRect(-w, -h, w * 3, h * 3);
    }
    if (this.ring) this.drawRing(a);

    b.setTransform(dpr, 0, 0, dpr, ox * dpr * 0.6, oy * dpr * 0.6);
    b.clearRect(-60, -60, w + 120, h + 120);
    for (const q of this.shots) if (q.t > 0) this.drawShot(b, q);
    this.drawFoods(b);
    for (const q of this.bits) if (!q.back) this.drawBit(b, q);
    if (this.rain) this.drawRain(b);
    this.drawEdges(b);
    if (this.banner) this.drawBanner(b, this.banner);
    if (this.cut) this.drawCut(b);
    if (this.flash > 0) {
      b.globalAlpha = Math.min(1, this.flash);
      b.fillStyle = this.flashC;
      b.fillRect(-60, -60, w + 120, h + 120);
      b.globalAlpha = 1;
    }
  }
  private drawBeams(c: Ctx) {
    const rgb = ARENAS[this.id].glow;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 5; k++) {
      const x = this.w * ((k + 0.5) / 5);
      const a = Math.sin(this.t * (0.5 + k * 0.13) + k * 1.7) * 0.35 * (0.6 + this.hype);
      const len = this.hy * 1.15;
      const g = c.createLinearGradient(x, -10, x + Math.sin(a) * len, len);
      g.addColorStop(0, `rgba(${rgb},${0.1 + this.hype * 0.12})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x - 6, -10);
      c.lineTo(x + 6, -10);
      c.lineTo(x + Math.sin(a + 0.13) * len, Math.cos(a) * len);
      c.lineTo(x + Math.sin(a - 0.13) * len, Math.cos(a) * len);
      c.fill();
    }
    c.restore();
  }
  private drawFans(c: Ctx) {
    const beat = this.t * (4 + this.hype * 7);
    for (const f of this.fans) {
      const up = Math.abs(Math.sin(beat * f.v + f.p)) * this.s * (0.8 + this.hype * 5.5);
      const w = (f.h * f.c.width) / f.c.height;
      c.save();
      c.translate(this.w / 2 + f.x, this.hy + f.y - up);
      c.rotate(Math.sin(beat * f.v + f.p) * 0.06 * this.hype);
      c.drawImage(f.c, -w / 2, -f.h, w, f.h);
      c.restore();
    }
  }
  private drawCracks(c: Ctx) {
    c.save();
    c.translate(this.w / 2, this.feet);
    c.scale(1, 0.32);
    c.globalAlpha = Math.min(1, this.crackT);
    c.strokeStyle = 'rgba(20,6,12,.75)';
    c.lineCap = 'round';
    for (const k of this.cracks) {
      c.lineWidth = k.w * this.s;
      c.beginPath();
      c.moveTo(Math.cos(k.a) * 5 * this.s, Math.sin(k.a) * 5 * this.s);
      c.lineTo(Math.cos(k.a + 0.2) * k.l * 0.55 * this.s, Math.sin(k.a + 0.2) * k.l * 0.55 * this.s);
      c.lineTo(Math.cos(k.a - 0.06) * k.l * this.s, Math.sin(k.a - 0.06) * k.l * this.s);
      c.stroke();
    }
    c.restore();
  }
  private drawRays(c: Ctx) {
    const [x, y] = this.core;
    const R = this.bh * (0.85 + this.hype * 0.35);
    const rgb = this.rage > 0.4 ? '255,110,40' : ARENAS[this.id].glow;
    const g = c.createRadialGradient(x, y, this.bh * 0.1, x, y, R);
    const k = 0.16 + this.hype * 0.22 + this.rage * 0.14;
    g.addColorStop(0, `rgba(${rgb},${k * 1.6})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = g;
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = this.t * (0.22 + this.rage * 0.5) + (i / 16) * TAU;
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a - 0.1) * R, y + Math.sin(a - 0.1) * R);
      c.lineTo(x + Math.cos(a + 0.1) * R, y + Math.sin(a + 0.1) * R);
    }
    c.fill();
    c.restore();
  }
  /** Поза приёма: смещение, наклон и растяжение тела. */
  private body() {
    const t = this.t;
    let y = Math.sin(t * 2.1) * 0.012;
    let x = 0;
    let sx = 1 + Math.sin(t * 2.1) * 0.012;
    let sy = 1 - Math.sin(t * 2.1) * 0.014;
    let lean = Math.sin(t * 1.3) * 0.03;
    const p = this.pose;
    const q = p ? Math.min(1, p.t / p.d) : 0;
    if (p?.k === 'enter') {
      y = q < 0.55 ? 1.5 * (1 - (q / 0.55) ** 2) : 0;
      const e = Math.max(0, q - 0.55) / 0.45;
      if (q >= 0.55) {
        sy = 1 - 0.3 * Math.exp(-e * 4) * Math.cos(e * 13);
        sx = 2 - sy;
      }
    } else if (p?.k === 'slam') {
      // приседает, взлетает и рушится ровно в конце телеграфа
      if (q < 0.42) {
        sy = 1 - 0.2 * Math.sin((q / 0.42) * Math.PI * 0.5);
        sx = 2 - sy;
      } else {
        const e = (q - 0.42) / 0.58;
        y = Math.sin(Math.min(1, e) * Math.PI) * 0.62 * (1 - e * 0.2);
        sy = 1 + 0.13 * Math.sin(e * Math.PI);
        sx = 2 - sy;
        lean = 0.12 * Math.sin(e * Math.PI);
      }
    } else if (p?.k === 'volley' || p?.k === 'steal') {
      const e = Math.sin(q * Math.PI * 2);
      lean = -0.24 * e;
      sx = 1 + 0.07 * Math.abs(e);
    } else if (p?.k === 'devour') {
      const e = Math.min(1, q * 4);
      sx = 1 + e * (0.1 + Math.sin(t * 26) * 0.02);
      sy = 1 + e * 0.05;
      x = Math.sin(t * 40) * 0.006;
    } else if (p?.k === 'roar') {
      const e = Math.sin(Math.min(1, q * 1.15) * Math.PI);
      sx = 1 + e * 0.16;
      sy = 1 + e * 0.12;
      x = Math.sin(t * 70) * 0.012 * e;
    } else if (p?.k === 'win') {
      const e = Math.abs(Math.sin(t * 6.4));
      y = e * 0.13;
      sy = 0.93 + e * 0.12;
      sx = 2 - sy;
      lean = Math.sin(t * 3.2) * 0.2;
    } else if (p?.k === 'lose') {
      lean = 0.1 * q;
      sy = 1 + 0.05 * Math.sin(t * 9);
      sx = 1.05;
    } else if (p) {
      const e = Math.sin(q * Math.PI);
      sy = 1 + 0.1 * e;
      sx = 1 + 0.06 * e;
      lean = Math.sin(q * Math.PI * 6) * 0.08;
    }
    if (this.stun > 0) {
      lean = Math.sin(t * 5) * 0.16;
      sy = 0.94;
      y = 0;
    }
    sx += this.squash.v * 0.8;
    sy -= this.squash.v;
    if (this.rage > 0) x += Math.sin(t * 53) * 0.004 * this.rage;
    return { x, y, sx, sy, lean };
  }
  private drawBoss(c: Ctx) {
    const im = IMG[`b_${this.id}`];
    const H = this.bh;
    const W = (H * im.naturalWidth) / im.naturalHeight;
    const b = this.body();
    const air = Math.max(0, b.y);
    c.fillStyle = `rgba(0,0,0,${0.42 - Math.min(0.26, air * 0.4)})`;
    c.beginPath();
    c.ellipse(this.w / 2, this.feet, W * 0.42 * (1 - air * 0.4), W * 0.085 * (1 - air * 0.4), 0, 0, TAU);
    c.fill();
    c.save();
    c.translate(this.w / 2 + b.x * H, this.feet - b.y * H);
    c.scale(b.sx, b.sy);
    if (this.rage > 0.02) {
      const k = 1.02 + Math.sin(this.t * 9) * 0.02;
      const p = 60 / im.naturalHeight;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = this.rage * (0.75 + Math.sin(this.t * 13) * 0.2);
      c.transform(1, 0, -b.lean * 0.5, 1, 0, 0);
      c.drawImage(this.aura, (-W / 2 - p * H) * k, (-H - p * H) * k, (W + p * H * 2) * k, (H + p * H * 2) * k);
      c.restore();
    }
    // тело режется на полоски: по нему бежит волна от проглоченного блюда
    const n = 96;
    const strip = (img: CanvasImageSource) => {
      for (let i = 0; i < n; i++) {
        const v = i / n;
        let k = 1 + Math.sin(this.t * 2.1 - v * 3) * 0.008;
        for (const q of this.bulges) k += 0.17 * Math.exp(-(((v - (0.3 + q * 0.62)) / 0.1) ** 2));
        const off = (b.lean * (1 - v) + Math.sin(this.t * 2.6 + v * 4) * 0.006 * (1 - v)) * H * 0.5;
        c.drawImage(img, 0, v * im.naturalHeight, im.naturalWidth, im.naturalHeight / n, -(W * k) / 2 + off, -H + v * H, W * k, H / n + 0.7);
      }
    };
    strip(im);
    if (this.hurtT > 0) {
      c.globalAlpha = Math.min(0.62, this.hurtT * 6);
      c.transform(1, 0, -b.lean * 0.5, 1, 0, 0);
      c.drawImage(this.white, -W / 2, -H, W, H);
      c.globalAlpha = 1;
    }
    c.restore();
    if (this.stun > 0) {
      for (let i = 0; i < 5; i++) {
        const a = this.t * 4 + (i / 5) * TAU;
        c.fillStyle = '#ffe14d';
        this.star(c, this.w / 2 + Math.cos(a) * W * 0.34, this.feet - H * 1.02 + Math.sin(a) * W * 0.08, this.s * 3.4, a);
      }
    }
  }
  private drawRing(c: Ctx) {
    const { q, ok, dead } = this.ring!;
    const [x, y, r] = this.core;
    const col = dead ? '#a9a0a0' : ok ? '#8dff5a' : '#ffe14d';
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = INK;
    c.lineWidth = this.s * 3.2;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.stroke();
    c.strokeStyle = '#fff';
    c.lineWidth = this.s * 1.7;
    c.stroke();
    c.globalAlpha = 0.28;
    c.fillStyle = col;
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = INK;
    c.lineWidth = this.s * 3.6;
    c.beginPath();
    c.arc(x, y, r * q, 0, TAU);
    c.stroke();
    c.strokeStyle = col;
    c.lineWidth = this.s * 2.2;
    c.stroke();
    this.label(c, dead ? 'РАНО!' : ok ? 'ЖМИ!' : 'ЖДИ…', x, y, this.s * (ok ? 12 : 8.5), col);
    c.restore();
  }
  private drawMotes(c: Ctx) {
    const k = ARENAS[this.id].mote;
    const { w, s, t } = this;
    const H = this.feet + 10 * s;
    for (const m of this.motes) {
      const rise = k === 'ember' || k === 'spark' || k === 'bubble';
      const v = ((m.y + (rise ? -1 : 1) * t * 0.05 * m.s) % 1 + 1) % 1;
      const x = ((m.x + Math.sin(t * 0.5 + m.p) * 0.03 + (k === 'petal' || k === 'leaf' ? t * 0.02 : 0)) % 1) * w;
      const y = v * H;
      c.globalAlpha = Math.sin(v * Math.PI) * 0.85;
      if (k === 'ember' || k === 'spark') {
        c.fillStyle = m.p % 2 < 1 ? '#ffb14a' : '#ff7a3c';
        c.fillRect(x, y, s * 0.6 * m.s, s * (k === 'spark' ? 1.5 : 0.6) * m.s);
      } else if (k === 'bubble') {
        c.strokeStyle = 'rgba(255,255,255,.8)';
        c.lineWidth = s * 0.25;
        c.beginPath();
        c.arc(x, y, s * 1.5 * m.s, 0, TAU);
        c.stroke();
      } else {
        c.fillStyle = { petal: '#ffc2d6', leaf: '#ff9a3c', snow: '#fff', ash: '#c9c6cf', dust: '#ffe9b0' }[k as 'petal'];
        c.beginPath();
        c.ellipse(x, y, s * (k === 'petal' || k === 'leaf' ? 1.3 : 0.6) * m.s, s * 0.6 * m.s, t + m.p, 0, TAU);
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }
  private star(c: Ctx, x: number, y: number, r: number, rot: number) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4;
      const q = i % 2 ? r * 0.34 : r;
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.closePath();
    c.fill();
  }
  label(c: Ctx, text: string, x: number, y: number, size: number, fill: string) {
    c.font = `900 ${size}px Rubik, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.lineWidth = size * 0.3;
    c.strokeText(text, x, y + size * 0.09);
    c.strokeText(text, x, y);
    c.fillStyle = fill;
    c.fillText(text, x, y);
  }
  private drawBit(c: Ctx, b: Bit) {
    const p = b.t / b.life;
    if (b.k === 'ring') {
      const e = 1 - (1 - p) ** 3;
      c.save();
      c.globalAlpha = 1 - p;
      c.translate(b.x, b.y);
      if (b.back) c.scale(1, 0.3);
      c.strokeStyle = b.c;
      c.lineWidth = this.s * 3.4 * (1 - p) + 1;
      c.beginPath();
      c.arc(0, 0, b.size * e, 0, TAU);
      c.stroke();
      c.restore();
      return;
    }
    if (b.k === 'line') {
      const e = 1 - (1 - p) ** 2;
      const x0 = b.x + Math.cos(b.r) * b.size * e * 0.45;
      const y0 = b.y + Math.sin(b.r) * b.size * e * 0.45;
      c.globalAlpha = 1 - p;
      c.strokeStyle = b.c;
      c.lineCap = 'round';
      c.lineWidth = this.s * 1.5 * (1 - p) + 0.6;
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(b.x + Math.cos(b.r) * b.size * (0.45 + e * 0.55), b.y + Math.sin(b.r) * b.size * (0.45 + e * 0.55));
      c.stroke();
      c.globalAlpha = 1;
      return;
    }
    if (b.k === 'flame' || b.k === 'smoke') {
      const r = b.size * (b.k === 'flame' ? 1 - p * 0.6 : 0.7 + p * 1.2);
      const g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
      const a = (b.k === 'flame' ? 0.7 : 0.55) * (1 - p);
      g.addColorStop(0, `rgba(${b.c},${a})`);
      g.addColorStop(1, `rgba(${b.c},0)`);
      if (b.k === 'flame') c.globalCompositeOperation = 'lighter';
      c.fillStyle = g;
      c.fillRect(b.x - r, b.y - r, r * 2, r * 2);
      c.globalCompositeOperation = 'source-over';
      return;
    }
    if (b.k === 'text') {
      const k = b.t < 0.09 ? 0.4 + (b.t / 0.09) * 0.95 : 1 + Math.max(0, 0.35 - (b.t - 0.09) * 3);
      c.globalAlpha = p > 0.65 ? (1 - p) / 0.35 : 1;
      this.label(c, b.text!, b.x, b.y, b.size * k, b.c);
      c.globalAlpha = 1;
      return;
    }
    if (b.k === 'img') {
      const im = IMG[b.img!];
      const k = b.size / Math.max(im.naturalWidth, im.naturalHeight);
      c.save();
      c.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
      c.translate(b.x, b.y);
      c.rotate(b.r * 0.4);
      c.drawImage(im, (-im.naturalWidth * k) / 2, (-im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
      c.restore();
      return;
    }
    c.fillStyle = b.c;
    c.globalAlpha = Math.min(1, (1 - p) * 1.6);
    if (b.k === 'star') this.star(c, b.x, b.y, b.size * 1.9 * (1 - p * 0.5), b.r);
    else {
      c.beginPath();
      c.arc(b.x, b.y, b.size * (1 - p * 0.6), 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  private drawFoods(c: Ctx) {
    const [mx, my] = this.mouth;
    for (const f of this.foods) {
      const at = (p: number): [number, number] => {
        const e = p * p * (1.6 - 0.6 * p);
        return [f.x + (mx - f.x) * e, f.y + (my - f.y) * e - Math.sin(p * Math.PI) * 9 * this.s];
      };
      const p = Math.min(1, f.t / f.d);
      const im = IMG[f.img];
      const size = this.s * (f.big ? 21 : 14) * (1.15 - p * 0.45);
      const k = size / Math.max(im.naturalWidth, im.naturalHeight);
      for (let i = 7; i >= 1; i--) {
        const [x, y] = at(Math.max(0, p - i * 0.045));
        c.globalAlpha = 0.34 * (1 - i / 8);
        c.fillStyle = f.big ? '#ffd23c' : '#fff';
        c.beginPath();
        c.arc(x, y, size * 0.42 * (1 - i / 10), 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
      const [x, y] = at(p);
      c.save();
      c.translate(x, y);
      c.rotate(f.rot * p);
      c.drawImage(im, (-im.naturalWidth * k) / 2, (-im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
      c.restore();
    }
  }
  private drawRain(c: Ctx) {
    const r = this.rain!;
    const [mx, my] = this.mouth;
    const p = r.t ** 2;
    const im = IMG[r.food];
    const size = this.bh * 0.95;
    const k = size / Math.max(im.naturalWidth, im.naturalHeight);
    const y = -size + (my + size * 0.7) * p;
    const g = c.createLinearGradient(0, y - this.h * 0.6, 0, y);
    g.addColorStop(0, 'rgba(255,226,110,0)');
    g.addColorStop(1, 'rgba(255,226,110,.85)');
    c.fillStyle = g;
    c.fillRect(mx - size * 0.36, y - this.h * 0.6, size * 0.72, this.h * 0.6);
    c.save();
    c.translate(mx, y);
    c.rotate(Math.sin(this.t * 24) * 0.05);
    c.drawImage(im, (-im.naturalWidth * k) / 2, (-im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
    c.restore();
  }
  private drawShot(c: Ctx, q: Shot) {
    const s = SHOT[this.id];
    const p = q.t / q.d;
    const r = q.r * (0.62 + p * 0.5);
    /* цель и предупреждающее кольцо */
    c.strokeStyle = `rgba(255,70,40,${0.35 + 0.5 * p})`;
    c.lineWidth = 3;
    c.setLineDash([7, 6]);
    c.beginPath();
    c.arc(q.x1, q.y1, r * (1.9 - p), 0, TAU);
    c.stroke();
    c.setLineDash([]);
    c.save();
    c.translate(q.x, q.y);
    if (s.hot) {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2);
      g.addColorStop(0, 'rgba(255,210,80,.9)');
      g.addColorStop(1, 'rgba(255,90,20,0)');
      c.fillStyle = g;
      c.fillRect(-r * 2, -r * 2, r * 4, r * 4);
    }
    c.rotate(p * 9);
    if (s.img) {
      const im = IMG[s.img];
      const k = (r * 2.1) / Math.max(im.naturalWidth, im.naturalHeight);
      c.drawImage(im, (-im.naturalWidth * k) / 2, (-im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
    } else {
      c.lineJoin = 'round';
      c.strokeStyle = INK;
      c.lineWidth = r * 0.16;
      c.fillStyle = s.c;
      c.beginPath();
      if (this.id === 'robot' || this.id === 'tycoon') {
        for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i / 6) * TAU + 0.52) * r, Math.sin((i / 6) * TAU + 0.52) * r);
        c.closePath();
        c.fill();
        c.stroke();
        c.beginPath();
        for (const i of [0, 2, 4]) {
          c.moveTo(0, 0);
          c.lineTo(Math.cos((i / 6) * TAU + 0.52) * r, Math.sin((i / 6) * TAU + 0.52) * r);
        }
        c.stroke();
      } else if (this.id === 'mech') {
        for (let i = 0; i < 32; i++) {
          const q2 = i % 4 < 2 ? r : r * 0.76;
          c.lineTo(Math.cos((i / 32) * TAU) * q2, Math.sin((i / 32) * TAU) * q2);
        }
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = INK;
        c.beginPath();
        c.arc(0, 0, r * 0.3, 0, TAU);
        c.fill();
      } else if (this.id === 'panda') {
        c.fillRect(-r * 0.36, -r * 1.1, r * 0.72, r * 2.2);
        c.strokeRect(-r * 0.36, -r * 1.1, r * 0.72, r * 2.2);
        for (const y of [-0.4, 0.35]) {
          c.beginPath();
          c.moveTo(-r * 0.36, y * r);
          c.lineTo(r * 0.36, y * r);
          c.stroke();
        }
      } else {
        c.arc(0, 0, r * 0.92, 0, TAU);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(255,255,255,.85)';
        c.beginPath();
        c.ellipse(-r * 0.3, -r * 0.34, r * 0.26, r * 0.17, -0.6, 0, TAU);
        c.fill();
      }
    }
    c.restore();
  }
  private drawEdges(c: Ctx) {
    const { w, h } = this;
    const fire = Math.max(0, this.hype - 0.6) * 0.9;
    const red = this.danger * (0.55 + 0.45 * Math.sin(this.t * 7));
    for (const [k, rgb] of [[fire * 0.5, '255,180,50'], [red, '235,30,30']] as [number, string][]) {
      if (k < 0.02) continue;
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      g.addColorStop(0, `rgba(${rgb},0)`);
      g.addColorStop(1, `rgba(${rgb},${Math.min(0.8, k)})`);
      c.fillStyle = g;
      c.fillRect(-60, -60, w + 120, h + 120);
    }
  }
  private drawBanner(c: Ctx, b: Banner) {
    const p = b.t / b.d;
    const inn = Math.min(1, b.t / 0.16);
    const out = Math.min(1, (b.d - b.t) / 0.2);
    const y = this.feet - this.bh * (b.big ? 0.72 : 1.02);
    const want = this.s * (b.big ? 14 : 9);
    c.font = `900 ${want}px Rubik, sans-serif`;
    const size = want * Math.min(1, (this.w * 0.86) / c.measureText(b.text).width);
    c.save();
    c.globalAlpha = out;
    if (b.big) {
      c.fillStyle = 'rgba(20,8,24,.62)';
      const hh = size * (b.sub ? 2.1 : 1.6) * inn;
      c.beginPath();
      c.moveTo(-10, y - hh * 0.5 + 8);
      c.lineTo(this.w + 10, y - hh * 0.5 - 8);
      c.lineTo(this.w + 10, y + hh * 0.5 - 8);
      c.lineTo(-10, y + hh * 0.5 + 8);
      c.fill();
    }
    c.translate(this.w / 2 + (1 - inn) * -this.w * 0.5 + (p - 0.5) * 14, y - (b.sub ? size * 0.28 : 0));
    c.rotate(b.big ? -0.025 : 0);
    c.scale(1 + (1 - inn) * 0.7, 1 + (1 - inn) * 0.7);
    this.label(c, b.text, 0, 0, size, b.c);
    if (b.sub) this.label(c, b.sub, 0, size * 0.92, Math.min(size * 0.5, (this.w * 1.5) / b.sub.length), '#fff');
    c.restore();
  }
  /** Врезка: шеф пролетает через экран на фоне линий скорости. */
  private drawCut(c: Ctx) {
    const k = this.cut!;
    const { w, h, s } = this;
    const inn = Math.min(1, k.t / 0.18);
    const out = Math.min(1, Math.max(0, (k.d - k.t) / 0.16));
    const mid = this.feet - this.bh * 0.5;
    const hh = 46 * s * inn * out;
    c.save();
    c.fillStyle = `rgba(16,6,26,${0.6 * inn * out})`;
    c.fillRect(-60, -60, w + 120, h + 120);
    c.beginPath();
    c.moveTo(-20, mid - hh * 0.5 + 24);
    c.lineTo(w + 20, mid - hh * 0.5 - 24);
    c.lineTo(w + 20, mid + hh * 0.5 - 24);
    c.lineTo(-20, mid + hh * 0.5 + 24);
    c.closePath();
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#ff5a2c');
    g.addColorStop(0.5, '#ffb52e');
    g.addColorStop(1, '#ffe66d');
    c.fillStyle = g;
    c.fill();
    c.save();
    c.clip();
    c.strokeStyle = 'rgba(255,255,255,.65)';
    for (let i = 0; i < 26; i++) {
      const y = mid - 26 * s + ((i * 37) % 52) * s;
      const x = w - ((k.t * (1100 + (i % 5) * 340) + i * 173) % (w * 1.7));
      c.lineWidth = 1 + (i % 4) * 1.6;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 90 + (i % 3) * 80, y - 10);
      c.stroke();
    }
    const im = IMG[k.chef];
    const ch = 74 * s;
    const cw = (ch * im.naturalWidth) / im.naturalHeight;
    const slide = (1 - inn) * -w + k.t * 26;
    const cx = Math.max(w * 0.27, w / 2 - 34 * s);
    c.drawImage(im, cx - cw / 2 + slide, mid - 27 * s, cw, ch);
    c.restore();
    c.strokeStyle = '#fff';
    c.lineWidth = 4;
    c.stroke();
    const x = Math.min(w * 0.68, w / 2 + 16 * s);
    c.translate(x + (1 - inn) * w, mid);
    c.rotate(-0.05);
    const wide = Math.min(w * 0.6, 60 * s);
    this.label(c, 'КОРОННОЕ', 0, -9 * s, wide / 6.2, '#fff');
    this.label(c, 'БЛЮДО!', 0, 0.5 * s, wide / 4.6, '#ffe14d');
    this.label(c, k.name, 0, 10.5 * s, Math.min(wide / 8, (wide * 1.6) / k.name.length), '#fff');
    c.restore();
  }
}
