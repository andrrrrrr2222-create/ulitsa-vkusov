/*
 * Арены дуэлей. Каждая рисуется кодом один раз в отдельный холст.
 * Единицы: ноль — центр линии горизонта, высота экрана около 170 единиц.
 */
import type { BossId } from '../game/content';
import { rng } from '../game/format';
import { IMG } from '../world/sprites';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export interface Arena {
  sky: [string, string, string];
  floor: [string, string];
  line: string;
  /** Цвет сияния, прожекторов и эмблемы на полу. */
  glow: string;
  /** Оттенок публики: зрители сидят в тени. */
  crowd: string;
  mote: 'dust' | 'spark' | 'ash' | 'petal' | 'bubble' | 'leaf' | 'snow' | 'ember';
  back: (c: Ctx) => void;
  /** [спрайт, x, y, ширина] */
  props: [string, number, number, number][];
}

const rect = (c: Ctx, x: number, y: number, w: number, h: number, f: string) => {
  c.fillStyle = f;
  c.fillRect(x, y, w, h);
};
const poly = (c: Ctx, p: number[], f: string, s?: string, lw = 0.6) => {
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  c.fillStyle = f;
  c.fill();
  if (!s) return;
  c.strokeStyle = s;
  c.lineWidth = lw;
  c.stroke();
};
const disc = (c: Ctx, x: number, y: number, r: number, f: string, ry = r) => {
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, TAU);
  c.fillStyle = f;
  c.fill();
};
const glow = (c: Ctx, x: number, y: number, r: number, rgb: string, a = 0.8) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
};
const lantern = (c: Ctx, x: number, y: number, r: number, f = '#e8402c') => {
  glow(c, x, y, r * 4.5, '255,150,70', 0.55);
  c.strokeStyle = '#2a1410';
  c.lineWidth = 0.4;
  c.beginPath();
  c.moveTo(x, y - r * 2.4);
  c.lineTo(x, y);
  c.stroke();
  disc(c, x, y, r, f, r * 1.16);
  disc(c, x, y, r * 0.55, '#ffb35c', r);
  rect(c, x - r * 0.5, y - r * 1.35, r, r * 0.3, '#ffd67a');
  rect(c, x - r * 0.5, y + r * 1.05, r, r * 0.3, '#ffd67a');
};
const garland = (c: Ctx, y: number, sag: number, colors: string[]) => {
  for (let k = -4; k < 4; k++) {
    const x0 = k * 44;
    c.beginPath();
    c.moveTo(x0, y);
    c.quadraticCurveTo(x0 + 22, y + sag * 2, x0 + 44, y);
    c.strokeStyle = '#231a33';
    c.lineWidth = 0.5;
    c.stroke();
    for (let q = 1; q < 8; q++) {
      const p = q / 8;
      const x = x0 + 44 * p;
      const yy = y + sag * 4 * p * (1 - p) + 1;
      glow(c, x, yy, 4.5, '255,220,130', 0.5);
      disc(c, x, yy, 0.95, colors[(q + k + 8) % colors.length]);
    }
  }
};
const gear = (c: Ctx, x: number, y: number, r: number, n: number, f: string) => {
  c.beginPath();
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * TAU;
    const q = i % 4 < 2 ? r : r * 0.82;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.fillStyle = f;
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,.35)';
  c.lineWidth = 0.7;
  c.stroke();
  disc(c, x, y, r * 0.42, 'rgba(0,0,0,.28)');
};
const pagoda = (c: Ctx, x: number, w: number, n: number, f: string, rim: string) => {
  let y = 0;
  for (let k = 0; k < n; k++) {
    const q = w * (1 - k * 0.17);
    rect(c, x - q * 0.34, y - 13, q * 0.68, 13, f);
    for (const d of [-0.18, 0, 0.18]) rect(c, x + q * d - 1.2, y - 10, 2.4, 5, '#ffb14a');
    y -= 13;
    c.beginPath();
    c.moveTo(x - q * 0.62, y + 1);
    c.quadraticCurveTo(x - q * 0.34, y - 1, x - q * 0.26, y - 7);
    c.lineTo(x + q * 0.26, y - 7);
    c.quadraticCurveTo(x + q * 0.34, y - 1, x + q * 0.62, y + 1);
    c.closePath();
    c.fillStyle = rim;
    c.fill();
    c.strokeStyle = '#ffcf5a';
    c.lineWidth = 0.6;
    c.stroke();
    y -= 6;
  }
};

export const ARENAS: Record<BossId, Arena> = {
  raccoon: {
    sky: ['#141a4a', '#3a3a86', '#a2629c'], floor: ['#6f6a86', '#3d3a58'], line: 'rgba(255,255,255,.13)', glow: '255,214,120', crowd: 'rgba(28,24,66,.62)', mote: 'dust',
    back(c) {
      const r = rng(5);
      for (let i = 0; i < 90; i++) disc(c, -150 + r() * 300, -110 + r() * 70, 0.25 + r() * 0.4, 'rgba(255,255,255,.8)');
      glow(c, 25, -72, 46, '255,240,180', 0.75);
      disc(c, 25, -72, 12, '#fff2c2');
      disc(c, 21, -75, 2.6, '#efd99a');
      disc(c, 29, -69, 1.8, '#efd99a');
      for (let x = -160, k = 0; x < 160; k++) {
        const w = 13 + r() * 11;
        const h = 26 + r() * 32;
        rect(c, x, -h, w, h, k % 2 ? '#2b2a58' : '#363469');
        rect(c, x, -h, w, 1.6, '#4a4886');
        for (let yy = -h + 5; yy < -14; yy += 6) for (let xx = x + 2.5; xx < x + w - 3; xx += 4.6) rect(c, xx, yy, 2.4, 3.2, r() < 0.42 ? '#ffd873' : '#201f49');
        x += w;
      }
      rect(c, -170, -13, 340, 13, '#7b4a55');
      c.strokeStyle = 'rgba(40,20,36,.45)';
      c.lineWidth = 0.4;
      for (let y = -13, k = 0; y < 0; y += 2.6, k++) {
        c.beginPath();
        c.moveTo(-170, y);
        c.lineTo(170, y);
        for (let x = -170 + (k % 2) * 3.5; x < 170; x += 7) {
          c.moveTo(x, y);
          c.lineTo(x, y + 2.6);
        }
        c.stroke();
      }
      garland(c, -47, 5, ['#fff2b8', '#ffb35c', '#ff8a6b', '#9be0ff']);
    },
    props: [['d_trash', -36, 7, 27], ['d_trash', 37, 5, 24], ['p_lamp', -21, 1, 12], ['d_weeds', 62, 9, 24], ['p_lamp', 74, 2, 14], ['d_trash', -76, 10, 30]],
  },
  robot: {
    sky: ['#3f5663', '#6d8a98', '#a9c1cb'], floor: ['#8a9aa1', '#4b5a62'], line: 'rgba(20,34,40,.28)', glow: '255,110,90', crowd: 'rgba(38,56,66,.6)', mote: 'spark',
    back(c) {
      for (let x = -160; x < 160; x += 20) {
        rect(c, x, -110, 19.4, 110, x % 40 ? '#5f7b89' : '#688593');
        for (const y of [-100, -60, -20]) for (const d of [2, 17]) disc(c, x + d, y, 0.7, '#3f5663');
      }
      for (const [y, f, lw] of [[-84, '#8fa9b5', 6], [-73, '#b06a4c', 3.6], [-64, '#7f98a4', 4.6]] as [number, string, number][]) {
        c.strokeStyle = '#33454f';
        c.lineWidth = lw + 1.2;
        c.beginPath();
        c.moveTo(-170, y);
        c.lineTo(170, y);
        c.stroke();
        c.strokeStyle = f;
        c.lineWidth = lw;
        c.stroke();
        rect(c, -170, y - lw * 0.3, 340, lw * 0.18, 'rgba(255,255,255,.35)');
      }
      for (let x = -155; x < 160; x += 31) {
        glow(c, x, -52, 17, '255,70,50', 0.75);
        rect(c, x - 2.6, -57, 5.2, 2, '#2f3e47');
        disc(c, x, -52.5, 2.5, '#ff5a45');
      }
      rect(c, -170, -29, 340, 6.4, '#2e3b43');
      for (let x = -168; x < 170; x += 8) disc(c, x, -25.8, 2, '#55686f');
      for (let x = -164; x < 170; x += 15) {
        poly(c, [x, -38, x + 5, -40.5, x + 10, -38, x + 5, -35.5], '#d7dcdf', '#4a5359', 0.4);
        poly(c, [x, -38, x + 5, -35.5, x + 5, -29.5, x, -32], '#9aa3a8', '#4a5359', 0.4);
        poly(c, [x + 10, -38, x + 5, -35.5, x + 5, -29.5, x + 10, -32], '#7e878c', '#4a5359', 0.4);
      }
      for (let x = -170; x < 170; x += 7) poly(c, [x, -4, x + 3.5, -4, x + 6.2, 0, x + 2.7, 0], '#ffcf3a');
    },
    props: [['k_crate', -36, 7, 21], ['k_crate', 38, 6, 19], ['k_crate', 72, 9, 24], ['k_crate', -74, 8, 23]],
  },
  tycoon: {
    sky: ['#2e2c38', '#4b4856', '#77717d'], floor: ['#8d8791', '#47434e'], line: 'rgba(255,255,255,.2)', glow: '215,225,255', crowd: 'rgba(34,31,42,.6)', mote: 'ash',
    back(c) {
      const r = rng(9);
      rect(c, -170, -112, 340, 112, '#3b3843');
      for (let k = -4; k <= 4; k++) {
        const x = k * 36 - 15;
        const g = c.createLinearGradient(0, -92, 0, -10);
        g.addColorStop(0, '#5f6d86');
        g.addColorStop(1, '#c4c9cf');
        c.fillStyle = g;
        c.fillRect(x, -92, 30, 82);
        for (let b = 0; b < 6; b++) {
          const h = 16 + r() * 34;
          rect(c, x + b * 5, -10 - h, 4.8, h, ['#6a7385', '#586074', '#7a8292'][b % 3]);
          for (let y = -7 - h + 4; y < -14; y += 4) if (r() < 0.5) rect(c, x + b * 5 + 1.4, y, 1.6, 1.8, '#f7e6a8');
        }
        c.strokeStyle = '#231f29';
        c.lineWidth = 2.2;
        c.strokeRect(x, -92, 30, 82);
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(x + 15, -92);
        c.lineTo(x + 15, -10);
        c.moveTo(x, -52);
        c.lineTo(x + 30, -52);
        c.stroke();
      }
      for (const x of [-54, -18, 18, 54, 90, -90]) {
        poly(c, [x - 5, -98, x + 5, -98, x + 3.2, -40, x + 4, -8, x - 4, -8, x - 3.2, -40], '#7a2438', '#3d0f1b', 0.6);
        rect(c, x - 4.4, -41, 8.8, 2, '#e8b64a');
      }
      for (const x of [-36, 36]) {
        glow(c, x, -80, 26, '255,226,160', 0.7);
        rect(c, x - 0.4, -112, 0.8, 28, '#c79a3c');
        for (let q = -2; q <= 2; q++) disc(c, x + q * 3, -81 + Math.abs(q), 1.2, '#fff4c9');
        rect(c, x - 7.5, -84, 15, 1.4, '#e8b64a');
      }
    },
    props: [['h_statue', -35, 5, 14], ['h_statue', 36, 5, 14], ['d_topiary', 66, 7, 14], ['d_topiary', -66, 7, 14]],
  },
  panda: {
    sky: ['#7d4a26', '#c98a4c', '#ffd9a0'], floor: ['#d9a05c', '#9a6231'], line: 'rgba(90,44,16,.3)', glow: '255,226,150', crowd: 'rgba(92,46,22,.5)', mote: 'petal',
    back(c) {
      for (let k = -4; k <= 4; k++) {
        const x = k * 36 - 16;
        const g = c.createLinearGradient(0, -80, 0, -6);
        g.addColorStop(0, '#fff6dc');
        g.addColorStop(1, '#ffe0a6');
        c.fillStyle = g;
        c.fillRect(x, -80, 32, 74);
        if (k % 2 === 0) {
          c.save();
          c.beginPath();
          c.rect(x, -80, 32, 74);
          c.clip();
          const im = IMG.p_sakura;
          c.drawImage(im, x - 6, -58, 44, 48);
          c.fillStyle = 'rgba(255,240,205,.5)';
          c.fillRect(x, -80, 32, 74);
          c.restore();
        }
        c.strokeStyle = '#7a4a26';
        c.lineWidth = 0.7;
        c.beginPath();
        for (let q = 1; q < 4; q++) {
          c.moveTo(x + q * 8, -80);
          c.lineTo(x + q * 8, -6);
        }
        for (let y = -68; y < -8; y += 12.4) {
          c.moveTo(x, y);
          c.lineTo(x + 32, y);
        }
        c.stroke();
        rect(c, x - 4, -104, 4, 104, '#6b3f1f');
        rect(c, x - 3.4, -104, 1, 104, '#8c5930');
      }
      rect(c, -170, -86, 340, 7, '#5f361a');
      rect(c, -170, -85, 340, 1.4, '#94602f');
      rect(c, -170, -6, 340, 6, '#5f361a');
      for (let x = -144; x <= 150; x += 24) lantern(c, x, -69, 4.4, x % 48 ? '#f6e9d2' : '#e8402c');
      disc(c, 0, 14, 53, '#8a5628', 16);
      disc(c, 0, 13, 50, '#f0d49b', 14.6);
      c.strokeStyle = '#fff6de';
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(0, 13, 45, 12.4, 0, 0, TAU);
      c.stroke();
    },
    props: [['p_sakura', -64, 3, 34], ['p_sakura', 66, 3, 34]],
  },
  crab: {
    sky: ['#37417f', '#ef7a62', '#ffd27a'], floor: ['#b5753f', '#6e4021'], line: 'rgba(60,26,8,.38)', glow: '255,224,150', crowd: 'rgba(82,36,30,.52)', mote: 'bubble',
    back(c) {
      glow(c, 0, -22, 74, '255,232,150', 0.95);
      disc(c, 0, -20, 16, '#fff0b0');
      rect(c, -170, -17, 340, 17, '#2c86a8');
      for (let y = -15, k = 0; y < 0; y += 3, k++) {
        c.strokeStyle = `rgba(255,240,200,${0.55 - k * 0.07})`;
        c.lineWidth = 0.6;
        c.beginPath();
        for (let x = -170; x <= 170; x += 4) c.lineTo(x, y + Math.sin(x * 0.4 + k * 2) * 0.7);
        c.stroke();
      }
      disc(c, -66, -14, 26, '#3f9a55', 5);
      c.drawImage(IMG.p_palm, -82, -46, 34, 34);
      for (const x of [-37, 37, 96, -96]) {
        rect(c, x - 1.8, -116, 3.6, 116, '#5f361a');
        rect(c, x - 1.2, -116, 1, 116, '#99653a');
        const d = x > 0 ? 1 : -1;
        c.beginPath();
        c.moveTo(x - 17, -100);
        c.quadraticCurveTo(x + d * 12, -78, x - 17, -52);
        c.lineTo(x + 17, -52);
        c.quadraticCurveTo(x + 17 + d * 12, -78, x + 17, -100);
        c.closePath();
        c.fillStyle = '#fff3da';
        c.fill();
        c.save();
        c.clip();
        for (let y = -100; y < -50; y += 13) rect(c, x - 40, y, 80, 6, '#e2543f');
        c.restore();
        c.strokeStyle = '#5a2a16';
        c.lineWidth = 0.7;
        c.stroke();
        rect(c, x - 20, -101.5, 40, 2.4, '#7a4a28');
      }
      c.strokeStyle = 'rgba(60,28,14,.7)';
      c.lineWidth = 0.5;
      for (const x of [-37, 37]) {
        c.beginPath();
        c.moveTo(x, -112);
        c.lineTo(x + 46, 0);
        c.moveTo(x, -112);
        c.lineTo(x - 46, 0);
        c.stroke();
      }
      rect(c, -170, -12, 340, 2.6, '#8f5a2e');
      for (let x = -168; x < 170; x += 7) rect(c, x, -10, 2.4, 10, '#7a4a26');
      rect(c, -170, -2, 340, 2.6, '#5f361a');
    },
    props: [['k_crate', -36, 7, 20], ['d_chest', 38, 7, 19], ['k_crate', 74, 9, 23], ['d_chest', -76, 9, 22]],
  },
  pumpkin: {
    sky: ['#1d1236', '#6a2a5e', '#ff9238'], floor: ['#6a4a2c', '#33203a'], line: 'rgba(255,170,80,.12)', glow: '255,170,70', crowd: 'rgba(30,14,44,.66)', mote: 'leaf',
    back(c) {
      const r = rng(31);
      glow(c, 0, -52, 92, '255,190,90', 0.85);
      disc(c, 0, -52, 34, '#ffd98a');
      for (const [x, y, q] of [[-12, -62, 6], [10, -44, 8], [14, -68, 4], [-8, -40, 3.4]]) disc(c, x, y, q, 'rgba(240,170,80,.4)');
      const tree = (x: number, d: number, k: number) => {
        c.strokeStyle = '#1e0f2c';
        c.lineCap = 'round';
        const br = (a: number, b: number, ang: number, len: number, lw: number) => {
          if (lw < 0.5) return;
          const u = a + Math.cos(ang) * len;
          const v = b + Math.sin(ang) * len;
          c.lineWidth = lw;
          c.beginPath();
          c.moveTo(a, b);
          c.quadraticCurveTo((a + u) / 2 + d * 2, (b + v) / 2, u, v);
          c.stroke();
          br(u, v, ang - 0.5 - r() * 0.3, len * 0.72, lw * 0.62);
          br(u, v, ang + 0.42 + r() * 0.3, len * 0.72, lw * 0.62);
        };
        br(x, 2, -Math.PI / 2 + d * 0.2, 24 * k, 5.4 * k);
      };
      tree(-40, 1, 1.05);
      tree(42, -1, 1.1);
      tree(-92, 1, 1.3);
      tree(96, -1, 1.25);
      for (let x = -168; x < 170; x += 8) {
        poly(c, [x, 0, x, -11, x + 1.6, -13.4, x + 3.2, -11, x + 3.2, 0], '#33203a');
      }
      rect(c, -170, -9, 340, 1.8, '#33203a');
      for (let k = 0; k < 34; k++) {
        const x = -160 + r() * 320;
        const y = -1 + r() * 5;
        const q = 2.6 + r() * 2.6;
        for (const d of [-0.55, 0.55, 0]) disc(c, x + d * q, y - q * 0.7, q * 0.62, d ? '#c9601a' : '#f08a2c', q * 0.78);
        rect(c, x - 0.5, y - q * 1.75, 1, q * 0.5, '#4d6b1c');
      }
    },
    props: [['p_autumn', -62, 3, 32], ['p_autumn', 64, 3, 34], ['p_lamp', -33, 3, 11], ['p_lamp', 34, 3, 11]],
  },
  yeti: {
    sky: ['#0f2a5c', '#2f7fc0', '#a9e6ff'], floor: ['#bfe3f7', '#6ea3cf'], line: 'rgba(255,255,255,.45)', glow: '170,235,255', crowd: 'rgba(22,58,104,.55)', mote: 'snow',
    back(c) {
      const r = rng(17);
      glow(c, 0, -46, 84, '180,240,255', 0.8);
      for (const d of [-1, 1]) {
        poly(c, [d * 170, -112, d * 30, -112, d * 44, -86, d * 34, -62, d * 50, -36, d * 40, -14, d * 52, 2, d * 170, 2], '#1b4580');
        poly(c, [d * 170, -112, d * 52, -112, d * 60, -80, d * 52, -50, d * 66, -22, d * 58, 2, d * 170, 2], '#14366b');
      }
      for (let k = 0; k < 22; k++) {
        const d = k % 2 ? 1 : -1;
        const x = d * (30 + r() * 96);
        const h = 12 + r() * 30;
        const w = 4 + r() * 5;
        glow(c, x, -h * 0.5, h * 0.9, '120,225,255', 0.35);
        poly(c, [x - w, 1, x - w * 0.7, -h * 0.72, x, -h, x, 1], '#c9f3ff', '#3d8fc4', 0.4);
        poly(c, [x + w, 1, x + w * 0.8, -h * 0.66, x, -h, x, 1], '#72c8ee', '#3d8fc4', 0.4);
      }
      for (let x = -168; x < 170; x += 6 + r() * 5) {
        const h = 8 + r() * 22;
        poly(c, [x, -114, x + 5, -114, x + 2.5, -114 + h], '#d9f6ff', '#7fc3e6', 0.4);
      }
    },
    props: [['p_pine', -37, 4, 25], ['p_snowman', 37, 6, 17], ['p_pine', 60, 5, 30], ['p_pine', -66, 6, 32], ['p_bush_snow', 88, 9, 24]],
  },
  dragon: {
    sky: ['#170b2a', '#5e1838', '#ff6a2c'], floor: ['#6a2a34', '#2a1024'], line: 'rgba(255,140,60,.26)', glow: '255,140,60', crowd: 'rgba(42,10,28,.64)', mote: 'ember',
    back(c) {
      glow(c, 0, 0, 96, '255,120,40', 0.9);
      pagoda(c, -96, 58, 4, '#331226', '#7a1f2c');
      pagoda(c, 98, 58, 4, '#331226', '#7a1f2c');
      pagoda(c, -38, 38, 3, '#3d1630', '#93262e');
      pagoda(c, 39, 38, 3, '#3d1630', '#93262e');
      for (const x of [-20, 20]) rect(c, x - 2, -66, 4, 66, '#a82a2c');
      rect(c, -29, -70, 58, 5, '#c5322f');
      rect(c, -25, -60, 50, 3, '#a82a2c');
      poly(c, [-33, -70, 33, -70, 37, -75, -37, -75], '#5b1420', '#ffcf5a', 0.7);
      for (let x = -140; x <= 150; x += 20) lantern(c, x + 10, -84 + Math.abs(((x + 400) % 80) - 40) * 0.2, 3.6);
      const g = c.createLinearGradient(0, -4, 0, 5);
      g.addColorStop(0, '#ffdf6a');
      g.addColorStop(1, '#ff5a1c');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-170, 0);
      for (let x = -170; x <= 170; x += 5) c.lineTo(x, -3 + Math.sin(x * 0.22) * 1.2);
      for (let x = 170; x >= -170; x -= 5) c.lineTo(x, 4 + Math.sin(x * 0.17 + 2) * 1.4);
      c.fill();
    },
    props: [['d_clock', -33, 6, 7], ['d_clock', 34, 6, 7]],
  },
  mech: {
    sky: ['#12131f', '#33304a', '#8a3d2c'], floor: ['#5a5c70', '#23243a'], line: 'rgba(255,150,80,.2)', glow: '255,150,70', crowd: 'rgba(18,18,34,.66)', mote: 'spark',
    back(c) {
      const r = rng(44);
      rect(c, -170, -114, 340, 114, '#24253a');
      for (let k = 0; k < 13; k++) gear(c, -150 + k * 25 + r() * 8, -96 + r() * 54, 9 + r() * 13, 9 + Math.floor(r() * 5), ['#3a3c58', '#43456a', '#33354f'][k % 3]);
      for (const x of [-120, -76, -36, 36, 76, 120]) {
        glow(c, x, -16, 34, '255,130,40', 0.75);
        c.beginPath();
        c.moveTo(x - 14, 0);
        c.lineTo(x - 14, -24);
        c.arc(x, -24, 14, Math.PI, 0);
        c.lineTo(x + 14, 0);
        c.closePath();
        c.fillStyle = '#4a4d6c';
        c.fill();
        c.strokeStyle = '#15162a';
        c.lineWidth = 1;
        c.stroke();
        c.beginPath();
        c.moveTo(x - 9, 0);
        c.lineTo(x - 9, -22);
        c.arc(x, -22, 9, Math.PI, 0);
        c.lineTo(x + 9, 0);
        c.closePath();
        const g = c.createLinearGradient(0, -31, 0, 0);
        g.addColorStop(0, '#7a1c10');
        g.addColorStop(0.55, '#ff6a1c');
        g.addColorStop(1, '#ffe27a');
        c.fillStyle = g;
        c.fill();
        c.strokeStyle = '#15162a';
        for (const d of [-4.5, 0, 4.5]) {
          c.beginPath();
          c.moveTo(x + d, 0);
          c.lineTo(x + d, -26);
          c.stroke();
        }
      }
      for (const [y, lw] of [[-104, 7], [-50, 4]]) {
        rect(c, -170, y, 340, lw, '#565a7c');
        rect(c, -170, y + lw * 0.16, 340, lw * 0.2, '#8a8fb4');
        for (let x = -165; x < 170; x += 22) rect(c, x, y - 1, 3.4, lw + 2, '#3a3d5c');
      }
    },
    props: [['k_crate', -58, 9, 22], ['k_crate', 60, 9, 22]],
  },
};

/** Рисует неподвижную часть арены. hy — линия горизонта в пикселях, s — пикселей в единице. */
export function paintArena(c: Ctx, w: number, h: number, hy: number, s: number, id: BossId) {
  const a = ARENAS[id];
  const top = -hy / s;
  const bot = (h - hy) / s;
  const half = w / 2 / s + 2;
  c.save();
  c.translate(w / 2, hy);
  c.scale(s, s);
  const g = c.createLinearGradient(0, top, 0, 0);
  a.sky.forEach((f, i) => g.addColorStop(i / 2, f));
  c.fillStyle = g;
  c.fillRect(-half, top, half * 2, -top + 1);
  c.save();
  // верх арены рассчитан на 114 единиц: на высоких экранах слегка растягиваем её вверх
  c.scale(1, Math.max(1, -top / 114));
  a.back(c);
  c.restore();
  const f = c.createLinearGradient(0, 0, 0, bot);
  f.addColorStop(0, a.floor[0]);
  f.addColorStop(1, a.floor[1]);
  c.fillStyle = f;
  c.globalCompositeOperation = 'destination-over';
  c.fillRect(-half, 0, half * 2, bot + 1);
  c.globalCompositeOperation = 'source-over';
  if (id !== 'panda') {
    c.fillStyle = f;
    c.fillRect(-half, 4.6, half * 2, bot);
  }
  c.strokeStyle = a.line;
  c.lineWidth = 0.6;
  c.beginPath();
  for (let k = -16; k <= 16; k++) {
    c.moveTo(k * 10, 0);
    c.lineTo(k * 34, 90);
  }
  for (const y of [3, 8, 16, 28, 46, 72]) {
    c.moveTo(-half, y);
    c.lineTo(half, y);
  }
  c.stroke();
  for (const [k, x, y, ww] of a.props) {
    const im = IMG[k];
    if (!im) continue;
    const hh = (ww * im.naturalHeight) / im.naturalWidth;
    disc(c, x, y - 0.6, ww * 0.44, 'rgba(0,0,0,.3)', ww * 0.11);
    c.save();
    c.translate(x, y);
    if (x > 0) c.scale(-1, 1);
    c.drawImage(im, -ww / 2, -hh, ww, hh);
    c.restore();
  }
  c.restore();
  /* затемнение по краям собирает внимание в центре */
  const v = c.createRadialGradient(w / 2, hy - 30 * s, 20 * s, w / 2, hy - 20 * s, Math.max(w, h) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(8,4,20,.62)');
  c.fillStyle = v;
  c.fillRect(0, 0, w, h);
}
