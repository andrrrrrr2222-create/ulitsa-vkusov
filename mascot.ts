/*
 * Талисманы на крышах киосков: живые лица, руки с инструментами и наряд, который растёт с уровнем.
 * Рисуются поверх спрайта, поэтому работают и на улице, и на титульном экране.
 */
import { IMG } from './sprites';

export type Mood = 'sleep' | 'work' | 'joy' | 'panic' | 'star';
export interface MascotState {
  mood: Mood; t: number; seed: number;
  /** Звёзды киоска 0–5: гирлянда, флажки с колпаком, корона, сияние, радуга. */
  stars: number;
  /** Куда смотрит, от -1 до 1. */
  look?: number;
  flip?: boolean;
}

const INK = '#5a2a16';
const DARK = '#3b1a10';
const TAU = Math.PI * 2;
type P = [number, number];
type Tool = 'chop' | 'pin' | 'spatula' | 'maraca' | 'peel' | 'umbrella' | 'spoon' | 'ladle';

/** Всё в долях ширины спрайта; Y отсчитывается от его верхнего края. */
interface Def {
  eye: P; gap: number; slope: number; size: number; mouth: number;
  arms: [P, P];
  /** Макушка: точка, ширина шапки, поворот. */
  top: [number, number, number, number];
  /** Кромка крыши: левый угол, передний угол, правый угол. */
  roof: [P, P, P];
  /** Линия, выше которой всё «танцует». */
  cut: number;
  tool: Tool;
}

const DEF: Record<string, Def> = {
  onigiri: { eye: [0.562, 0.16], gap: 0.122, slope: -0.26, size: 1, mouth: 0.066, arms: [[0.362, 0.315], [0.748, 0.262]], top: [0.535, 0.03, 0.21, -0.06], roof: [[0.025, 0.455], [0.43, 0.655], [0.965, 0.39]], cut: 0.44, tool: 'chop' },
  croissant: { eye: [0.525, 0.148], gap: 0.122, slope: -0.3, size: 1, mouth: 0.07, arms: [[0.262, 0.215], [0.772, 0.19]], top: [0.45, 0.045, 0.21, -0.22], roof: [[0.02, 0.41], [0.405, 0.59], [0.955, 0.335]], cut: 0.42, tool: 'pin' },
  pho: { eye: [0.535, 0.352], gap: 0.13, slope: -0.12, size: 1.02, mouth: 0.068, arms: [[0.232, 0.29], [0.738, 0.27]], top: [0.335, 0.13, 0.2, -0.26], roof: [[0.02, 0.51], [0.365, 0.675], [0.925, 0.42]], cut: 0.5, tool: 'ladle' },
  burger: { eye: [0.535, 0.152], gap: 0.136, slope: -0.14, size: 1.05, mouth: 0.07, arms: [[0.258, 0.31], [0.752, 0.29]], top: [0.5, 0.032, 0.22, -0.03], roof: [[0.02, 0.505], [0.43, 0.73], [0.98, 0.47]], cut: 0.5, tool: 'spatula' },
  taco: { eye: [0.605, 0.238], gap: 0.12, slope: -0.36, size: 1, mouth: 0.07, arms: [[0.332, 0.35], [0.795, 0.215]], top: [0.5, 0.065, 0.2, -0.28], roof: [[0.02, 0.435], [0.475, 0.64], [0.985, 0.385]], cut: 0.45, tool: 'maraca' },
  pizza: { eye: [0.585, 0.305], gap: 0.122, slope: -0.18, size: 1, mouth: 0.07, arms: [[0.272, 0.32], [0.79, 0.29]], top: [0.52, 0.035, 0.21, 0], roof: [[0.02, 0.415], [0.42, 0.585], [0.93, 0.365]], cut: 0.49, tool: 'peel' },
  boba: { eye: [0.468, 0.31], gap: 0.112, slope: -0.08, size: 0.92, mouth: 0.062, arms: [[0.302, 0.335], [0.642, 0.32]], top: [0.395, 0.11, 0.19, -0.14], roof: [[0.02, 0.475], [0.36, 0.655], [0.9, 0.43]], cut: 0.53, tool: 'umbrella' },
  pelmeni: { eye: [0.625, 0.285], gap: 0.11, slope: -0.2, size: 0.92, mouth: 0.058, arms: [[0.328, 0.245], [0.79, 0.215]], top: [0.49, 0.05, 0.21, -0.05], roof: [[0.02, 0.505], [0.46, 0.645], [0.97, 0.385]], cut: 0.42, tool: 'spoon' },
};

const BULBS = ['#ffd93d', '#ff6f61', '#6fd3ff', '#a6ea6e', '#ff9ecb'];
type Ctx = CanvasRenderingContext2D;

function star5(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.46 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
}

/** Линия с обводкой: сначала тёмная потолще, потом цветная. */
function rod(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, lw: number, c: string, o: number) {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw + o * 2;
  ctx.stroke();
  ctx.strokeStyle = c;
  ctx.lineWidth = lw;
  ctx.stroke();
}
function shape(ctx: Ctx, fill: string, o: number) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = o * 1.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Инструмент в руке: начало координат в ладони, «вверх» — от ладони. */
function tool(ctx: Ctx, k: Tool, w: number) {
  const o = w * 0.009;
  const wood = '#d99a55';
  const steel = '#dfe6ec';
  if (k === 'chop') {
    rod(ctx, -w * 0.012, w * 0.05, -w * 0.03, -w * 0.17, w * 0.012, wood, o);
    rod(ctx, w * 0.012, w * 0.05, w * 0.02, -w * 0.18, w * 0.012, wood, o);
  } else if (k === 'pin') {
    rod(ctx, 0, w * 0.06, 0, -w * 0.18, w * 0.014, '#b9743c', o);
    rod(ctx, 0, w * 0.0, 0, -w * 0.125, w * 0.042, wood, o);
  } else if (k === 'spatula') {
    rod(ctx, 0, w * 0.05, 0, -w * 0.09, w * 0.014, '#c9452f', o);
    ctx.beginPath();
    ctx.rect(-w * 0.032, -w * 0.18, w * 0.064, w * 0.085);
    shape(ctx, steel, o);
    ctx.strokeStyle = '#8d9aa5';
    ctx.lineWidth = o;
    ctx.beginPath();
    for (const x of [-0.013, 0.013]) {
      ctx.moveTo(x * w, -w * 0.165);
      ctx.lineTo(x * w, -w * 0.115);
    }
    ctx.stroke();
  } else if (k === 'maraca') {
    rod(ctx, 0, w * 0.045, 0, -w * 0.07, w * 0.016, wood, o);
    ctx.beginPath();
    ctx.ellipse(0, -w * 0.115, w * 0.042, w * 0.052, 0, 0, TAU);
    shape(ctx, '#ff6f4d', o);
    ctx.fillStyle = '#ffe14d';
    ctx.fillRect(-w * 0.04, -w * 0.125, w * 0.08, w * 0.02);
  } else if (k === 'peel') {
    rod(ctx, 0, w * 0.06, 0, -w * 0.1, w * 0.016, '#c98a4a', o);
    ctx.beginPath();
    ctx.ellipse(0, -w * 0.155, w * 0.058, w * 0.06, 0, 0, TAU);
    shape(ctx, '#e9bd82', o);
  } else if (k === 'umbrella') {
    rod(ctx, 0, w * 0.05, 0, -w * 0.13, w * 0.01, '#fff3d6', o);
    ctx.beginPath();
    ctx.moveTo(-w * 0.085, -w * 0.09);
    ctx.quadraticCurveTo(0, -w * 0.24, w * 0.085, -w * 0.09);
    ctx.quadraticCurveTo(w * 0.043, -w * 0.115, 0, -w * 0.09);
    ctx.quadraticCurveTo(-w * 0.043, -w * 0.115, -w * 0.085, -w * 0.09);
    shape(ctx, '#ff8fb4', o);
  } else {
    const deep = k === 'ladle';
    rod(ctx, 0, w * 0.05, 0, -w * 0.12, w * 0.014, deep ? '#b8c2cb' : wood, o);
    ctx.beginPath();
    if (deep) ctx.arc(0, -w * 0.135, w * 0.042, -0.2, Math.PI + 0.2);
    else ctx.ellipse(0, -w * 0.15, w * 0.034, w * 0.046, 0, 0, TAU);
    ctx.closePath();
    shape(ctx, deep ? steel : wood, o);
  }
}

function arm(ctx: Ctx, w: number, s: P, h: P, dir: number, bend: number) {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s[0], s[1]);
  ctx.quadraticCurveTo((s[0] + h[0]) / 2 + dir * w * 0.02, (s[1] + h[1]) / 2 + bend * w, h[0], h[1]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = w * 0.026;
  ctx.stroke();
}
function glove(ctx: Ctx, w: number, h: P, dir: number) {
  ctx.beginPath();
  ctx.arc(h[0] - dir * w * 0.024, h[1] - w * 0.026, w * 0.017, 0, TAU);
  shape(ctx, '#fff', w * 0.008);
  ctx.beginPath();
  ctx.arc(h[0], h[1], w * 0.036, 0, TAU);
  shape(ctx, '#fff', w * 0.008);
}

function face(ctx: Ctx, d: Def, w: number, st: MascotState) {
  const { t, seed, mood } = st;
  const g = (d.gap / 2) * w;
  const u = w * d.size;
  const blink = (t * 0.31 + seed * 0.37) % 1 < 0.035 || ((t * 0.31 + seed * 0.37) % 1 > 0.07 && (t * 0.31 + seed * 0.37) % 1 < 0.095);
  const lx = (st.look ?? Math.sin(t * 0.5 + seed * 2)) * u * 0.011;
  const shut = mood === 'sleep' || mood === 'joy' || (blink && mood === 'work');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  /* щёки */
  ctx.fillStyle = mood === 'panic' ? 'rgba(120,170,255,.35)' : 'rgba(255,96,96,.5)';
  for (const q of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(q * (g + u * 0.042), u * 0.046, u * 0.027, u * 0.017, 0, 0, TAU);
    ctx.fill();
  }

  /* глаза */
  for (const q of [-1, 1]) {
    const x = q * g + (shut ? 0 : lx);
    if (shut) {
      const up = mood === 'joy';
      ctx.beginPath();
      if (up) ctx.arc(x, u * 0.018, u * 0.029, Math.PI * 1.12, Math.PI * 1.88);
      else ctx.arc(x, -u * 0.012, u * 0.029, Math.PI * 0.14, Math.PI * 0.86);
      ctx.strokeStyle = DARK;
      ctx.lineWidth = u * 0.016;
      ctx.stroke();
      continue;
    }
    if (mood === 'star') {
      star5(ctx, x, 0, u * (0.05 + Math.sin(t * 11) * 0.005));
      ctx.fillStyle = '#ffd93d';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = u * 0.01;
      ctx.stroke();
      continue;
    }
    if (mood === 'panic') {
      ctx.beginPath();
      ctx.ellipse(x, 0, u * 0.038, u * 0.05, 0, 0, TAU);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.strokeStyle = DARK;
      ctx.lineWidth = u * 0.01;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + Math.sin(t * 31) * u * 0.005, 0, u * 0.014, 0, TAU);
      ctx.fillStyle = DARK;
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(x, 0, u * 0.031, u * 0.047, 0, 0, TAU);
      ctx.fillStyle = DARK;
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(x - u * 0.009, -u * 0.018, u * 0.0125, u * 0.016, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + u * 0.011, u * 0.019, u * 0.0065, 0, TAU);
      ctx.fill();
    }
    /* брови */
    const lift = mood === 'panic' ? 0.082 : 0.068 + Math.max(0, Math.sin(t * 1.3 + seed)) * 0.008;
    const tilt = mood === 'panic' ? q * 0.018 : q * -0.004;
    ctx.beginPath();
    ctx.moveTo(x - u * 0.024, -u * (lift + tilt));
    ctx.quadraticCurveTo(x, -u * (lift + 0.014), x + u * 0.024, -u * (lift - tilt));
    ctx.strokeStyle = DARK;
    ctx.lineWidth = u * 0.0125;
    ctx.stroke();
  }

  /* рот */
  ctx.translate(lx * 0.5, d.mouth * w);
  if (mood === 'sleep') {
    ctx.beginPath();
    ctx.ellipse(0, 0, u * 0.012, u * (0.011 + Math.max(0, Math.sin(t * 1.7 + seed)) * 0.009), 0, 0, TAU);
    ctx.fillStyle = '#7a1f1a';
    ctx.fill();
  } else if (mood === 'panic') {
    ctx.beginPath();
    for (let k = 0; k <= 8; k++) ctx.lineTo((k / 8 - 0.5) * u * 0.085, Math.sin(k * 1.6 + t * 26) * u * 0.008);
    ctx.strokeStyle = DARK;
    ctx.lineWidth = u * 0.014;
    ctx.stroke();
  } else {
    const wide = mood === 'work' ? 0.034 : 0.046;
    const open = mood === 'work' ? 0.35 + 0.65 * Math.abs(Math.sin(t * 5.2 + seed)) : 1 + Math.sin(t * 16) * 0.12;
    const dep = u * (0.016 + 0.034 * open);
    ctx.beginPath();
    ctx.moveTo(-u * wide, -u * 0.006);
    ctx.quadraticCurveTo(0, u * 0.008, u * wide, -u * 0.006);
    ctx.bezierCurveTo(u * wide * 0.96, dep * 1.18, -u * wide * 0.96, dep * 1.18, -u * wide, -u * 0.006);
    ctx.closePath();
    ctx.fillStyle = '#7a1f1a';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(0, dep * 0.95, u * wide * 0.7, dep * 0.48, 0, 0, TAU);
    ctx.fillStyle = '#ff7d72';
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = DARK;
    ctx.lineWidth = u * 0.0105;
    ctx.stroke();
  }
}

/** Гирлянда по кромке крыши: лампочки, а с двух звёзд ещё и флажки. */
function garland(ctx: Ctx, d: Def, w: number, h: number, st: MascotState) {
  let n = 0;
  for (let k = 0; k < 2; k++) {
    const a = d.roof[k];
    const b = d.roof[k + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = Math.round(len / 0.074);
    const at = (q: number): P => [(a[0] + (b[0] - a[0]) * q - 0.5) * w, -h + (a[1] + (b[1] - a[1]) * q + Math.sin(q * Math.PI) * 0.035 + 0.012) * w];
    ctx.beginPath();
    for (let q = 0; q <= 12; q++) ctx.lineTo(...at(q / 12));
    ctx.strokeStyle = '#4b2a1c';
    ctx.lineWidth = w * 0.007;
    ctx.stroke();
    for (let q = 0; q < m; q++) {
      const c = BULBS[n++ % BULBS.length];
      const [x, y] = at((q + 0.5) / m);
      if (st.stars >= 2 && q % 2) {
        ctx.beginPath();
        ctx.moveTo(x - w * 0.02, y);
        ctx.lineTo(x + w * 0.02, y + (k ? -1 : 1) * w * 0.008);
        ctx.lineTo(x + Math.sin(st.t * 3 + n) * w * 0.004, y + w * 0.052);
        ctx.closePath();
        shape(ctx, c, w * 0.004);
        continue;
      }
      const a1 = 0.5 + 0.5 * Math.sin(st.t * 4 + n * 2.1);
      ctx.globalAlpha = 0.35 * a1;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y + w * 0.015, w * 0.032, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(x, y + w * 0.015, w * 0.0145, 0, TAU);
      shape(ctx, a1 > 0.45 ? '#fffbe0' : c, w * 0.0045);
    }
  }
}

/**
 * Начало координат — середина нижнего края спрайта. Для правой стороны улицы контекст уже отражён,
 * поэтому признак flip нужен только для букв.
 */
export function drawMascot(ctx: Ctx, img: HTMLImageElement | HTMLCanvasElement, id: string, w: number, h: number, st: MascotState) {
  const d = DEF[id];
  const iw = 'naturalWidth' in img ? img.naturalWidth : img.width;
  const ih = 'naturalHeight' in img ? img.naturalHeight : img.height;
  const { t, seed, mood, stars } = st;
  const at = (p: P): P => [(p[0] - 0.5) * w, -h + p[1] * w];
  const cut = d.cut * w;

  /* сияние за талисманом */
  if (stars >= 4) {
    const [cx, cy] = at([d.eye[0], d.eye[1] + 0.03]);
    const n = 14;
    for (let k = 0; k < n; k++) {
      const a = t * 0.35 + (k / n) * TAU;
      const g = ctx.createRadialGradient(cx, cy, w * 0.1, cx, cy, w * 0.48);
      const c = stars >= 5 ? `hsla(${(k * 26 + t * 60) % 360},95%,68%,` : 'rgba(255,226,110,';
      g.addColorStop(0, `${c}.75)`);
      g.addColorStop(1, `${c}0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - 0.11) * w * 0.48, cy + Math.sin(a - 0.11) * w * 0.48);
      ctx.lineTo(cx + Math.cos(a + 0.11) * w * 0.48, cy + Math.sin(a + 0.11) * w * 0.48);
      ctx.fill();
    }
  }

  /* здание стоит, а всё выше линии cut пританцовывает */
  const v = cut / h;
  ctx.drawImage(img, 0, v * ih, iw, (1 - v) * ih, -w / 2, -h + cut, w, h - cut);
  if (stars >= 1) garland(ctx, d, w, h, st);
  const pace = mood === 'sleep' ? 1.6 : mood === 'work' ? 5.2 : 13;
  const amp = mood === 'sleep' ? 0.35 : mood === 'work' ? 1 : 1.7;
  ctx.save();
  ctx.translate(0, -h + cut);
  ctx.transform(1, 0, Math.sin(t * pace * 0.5 + seed) * 0.022 * amp, 1 + Math.sin(t * pace + seed) * 0.016 * amp, mood === 'panic' ? Math.sin(t * 47) * w * 0.005 : 0, 0);
  ctx.translate(0, h - cut);
  ctx.drawImage(img, 0, 0, iw, v * ih, -w / 2, -h, w, cut + 0.6);

  /* руки */
  const [L, R] = d.arms.map(at);
  const s1 = Math.sin(t * 6 + seed);
  let hl: P;
  let hr: P;
  let rot = 0.25;
  if (mood === 'sleep') {
    hl = [L[0] - w * 0.05, L[1] + w * 0.085];
    hr = [R[0] + w * 0.05, R[1] + w * 0.085];
    rot = 2.6;
  } else if (mood === 'work') {
    hl = [L[0] - w * (0.095 + 0.012 * Math.cos(t * 3 + seed)), L[1] - w * (0.035 + 0.03 * Math.sin(t * 3 + seed))];
    hr = [R[0] + w * 0.092, R[1] - w * (0.045 + 0.028 * s1)];
    rot = 0.3 + s1 * 0.34;
  } else {
    hl = [L[0] - w * (0.07 + 0.02 * Math.sin(t * 15)), L[1] - w * (0.125 + 0.022 * Math.cos(t * 15))];
    hr = [R[0] + w * (0.07 + 0.02 * Math.cos(t * 15)), R[1] - w * (0.125 + 0.022 * Math.sin(t * 15))];
    rot = 0.2 + Math.sin(t * 15) * 0.4;
  }
  arm(ctx, w, L, hl, -1, mood === 'sleep' ? 0 : 0.045);
  arm(ctx, w, R, hr, 1, mood === 'sleep' ? 0 : 0.045);
  ctx.save();
  ctx.translate(hr[0], hr[1]);
  ctx.rotate(rot);
  tool(ctx, d.tool, w);
  ctx.restore();
  if (d.tool === 'maraca' || d.tool === 'chop') {
    ctx.save();
    ctx.translate(hl[0], hl[1]);
    ctx.rotate(-rot);
    if (d.tool === 'maraca') tool(ctx, 'maraca', w);
    ctx.restore();
  }
  glove(ctx, w, hl, -1);
  glove(ctx, w, hr, 1);

  /* колпак или корона */
  const wear = stars >= 3 ? 'k_crown' : stars >= 2 ? 'k_hat' : '';
  if (wear && IMG[wear]) {
    const im = IMG[wear];
    const [x, y] = at([d.top[0], d.top[1]]);
    const hw = d.top[2] * w * (stars >= 3 ? 0.86 : 1);
    const hh = (hw * im.naturalHeight) / im.naturalWidth;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(d.top[3] + Math.sin(t * pace * 0.5 + seed) * 0.05 * amp);
    ctx.drawImage(im, -hw / 2, -hh * 0.86, hw, hh);
    ctx.restore();
  }

  /* лицо */
  const e = at(d.eye);
  ctx.save();
  ctx.translate(e[0], e[1]);
  ctx.transform(1, d.slope, 0, 1, 0, 0);
  face(ctx, d, w, st);
  ctx.restore();

  if (mood === 'panic') {
    const p = (t * 1.3) % 1;
    const x = e[0] + w * (d.gap / 2 + 0.075);
    const y = e[1] - w * 0.05 + p * w * 0.09;
    ctx.globalAlpha = 1 - p;
    ctx.beginPath();
    ctx.moveTo(x, y - w * 0.035);
    ctx.bezierCurveTo(x + w * 0.032, y + w * 0.01, x + w * 0.012, y + w * 0.03, x, y + w * 0.03);
    ctx.bezierCurveTo(x - w * 0.012, y + w * 0.03, x - w * 0.032, y + w * 0.01, x, y - w * 0.035);
    shape(ctx, '#7fd0ff', w * 0.005);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  if (mood === 'sleep') {
    ctx.save();
    if (st.flip) ctx.scale(-1, 1);
    const x0 = (st.flip ? -1 : 1) * (e[0] + w * 0.16);
    ctx.font = `900 ${w * 0.09}px Rubik, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (let k = 0; k < 3; k++) {
      const p = (t * 0.42 + k / 3 + seed * 0.1) % 1;
      ctx.save();
      ctx.translate(x0 + (st.flip ? -1 : 1) * w * (0.03 + p * 0.1) + Math.sin(p * 7) * w * 0.012, e[1] - w * (0.05 + p * 0.2));
      ctx.scale(0.45 + p * 0.65, 0.45 + p * 0.65);
      ctx.globalAlpha = Math.sin(p * Math.PI);
      ctx.strokeStyle = INK;
      ctx.lineWidth = w * 0.026;
      ctx.strokeText('Z', 0, 0);
      ctx.fillStyle = '#fff';
      ctx.fillText('Z', 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
}
