import type { Reward } from '../game/config';
import { CHESTS } from '../game/content';
import { IMG } from './sprites';

interface Fly {
  img: string; x0: number; y0: number; x1: number; y1: number; cx: number; cy: number;
  t: number; d: number; size: number; rot: number; to: string;
}
interface Bit { x: number; y: number; vx: number; vy: number; r: number; vr: number; c: string; w: number; h: number; t: number; life: number }

const COLORS = ['#ff6b5e', '#ffd24a', '#6fd23c', '#4db8ff', '#c58bff', '#ff9ecb'];

/** Верхний слой: летящие в HUD ресурсы и конфетти поверх любых окон. */
class Fx {
  private cv: HTMLCanvasElement | null = null;
  private fly: Fly[] = [];
  private bits: Bit[] = [];
  private raf = 0;
  private last = 0;
  private dpr = 1;

  attach(cv: HTMLCanvasElement | null) {
    this.cv = cv;
    this.resize();
  }
  resize() {
    if (!this.cv) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cv.width = Math.round(innerWidth * this.dpr);
    this.cv.height = Math.round(innerHeight * this.dpr);
  }
  private rem() {
    return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  }
  send(img: string, x: number, y: number, to: string, n = 1) {
    const el = document.getElementById(to);
    if (!el || !this.cv) return;
    const b = el.getBoundingClientRect();
    const rem = this.rem();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = n > 1 ? rem * (1.2 + Math.random() * 3) : 0;
      this.fly.push({
        img, x0: x, y0: y, x1: b.x + b.width / 2, y1: b.y + b.height / 2,
        cx: x + Math.cos(a) * r * 2.4 + (Math.random() - 0.5) * rem * 4, cy: y + Math.sin(a) * r * 2 - rem * 2,
        t: -i * 0.045, d: 0.62 + Math.random() * 0.22, size: rem * 1.75, rot: (Math.random() - 0.5) * 2, to,
      });
    }
    this.kick();
  }
  reward(r: Reward, x = innerWidth / 2, y = innerHeight / 2) {
    if (r.coins) this.send('i_coin', x, y, 'hud-coins', 9);
    if (r.gems) this.send('i_gem', x, y, 'hud-gems', Math.min(8, r.gems));
    if (r.soda) this.send('i_soda', x, y, 'hud-soda', Math.min(8, Math.ceil(r.soda / 3)));
    if (r.hearts) this.send('i_heart', x, y, 'hud-hearts', Math.min(8, r.hearts));
    if (r.chest) this.send(CHESTS[r.chest].icon, x, y, 'hud-chest');
  }
  confetti(n = 110) {
    const rem = this.rem();
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0;
      this.bits.push({
        x: left ? innerWidth / 2 - rem * 12 : innerWidth / 2 + rem * 12, y: innerHeight * 0.72,
        vx: (left ? 1 : -1) * rem * (4 + Math.random() * 20), vy: -rem * (24 + Math.random() * 26),
        r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, c: COLORS[i % COLORS.length],
        w: rem * (0.35 + Math.random() * 0.35), h: rem * (0.2 + Math.random() * 0.25), t: 0, life: 2.2 + Math.random(),
      });
    }
    this.kick();
  }
  private kick() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }
  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const cv = this.cv;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) {
      this.raf = 0;
      return;
    }
    const rem = this.rem();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of this.bits) {
      b.t += dt;
      b.vy += rem * 42 * dt;
      b.vx *= 1 - 0.9 * dt;
      b.vy = Math.min(b.vy, rem * 13);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (b.life - b.t) * 2);
      ctx.translate(b.x, b.y);
      ctx.rotate(b.r);
      ctx.scale(1, Math.cos(b.r * 1.7));
      ctx.fillStyle = b.c;
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    }
    this.bits = this.bits.filter((b) => b.t < b.life);
    for (const f of this.fly) {
      f.t += dt;
      if (f.t < 0) continue;
      const p = Math.min(1, f.t / f.d);
      const e = p * p * (3 - 2 * p);
      const q = 1 - e;
      const x = q * q * f.x0 + 2 * q * e * f.cx + e * e * f.x1;
      const y = q * q * f.y0 + 2 * q * e * f.cy + e * e * f.y1;
      const im = IMG[f.img];
      const s = f.size * (p < 0.2 ? 0.5 + p * 3.5 : 1.2 - 0.45 * e);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(f.rot * q);
      const k = s / Math.max(im.naturalWidth, im.naturalHeight);
      ctx.drawImage(im, (-im.naturalWidth * k) / 2, (-im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
      ctx.restore();
      if (p >= 1) {
        document.getElementById(f.to)?.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }],
          { duration: 190, easing: 'ease-out' },
        );
      }
    }
    this.fly = this.fly.filter((f) => f.t < f.d);
    if (this.fly.length || this.bits.length) this.raf = requestAnimationFrame(this.loop);
    else {
      this.raf = 0;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
    }
  };
}

export const fx = new Fx();
