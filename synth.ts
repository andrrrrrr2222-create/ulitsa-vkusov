/*
 * Инструменты считаются в массивы сэмплов обычной арифметикой, без внешних файлов.
 * Готовый звук кешируется, поэтому во время игры браузеру остаётся только проигрывать буферы.
 */
const TAU = Math.PI * 2;

class Biquad {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0;
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  constructor(private kind: 'lp' | 'hp' | 'bp', f: number, q: number, private sr: number) {
    this.set(f, q);
  }
  set(f: number, q: number) {
    const w = (TAU * Math.min(f, this.sr * 0.45)) / this.sr;
    const c = Math.cos(w);
    const al = Math.sin(w) / (2 * q);
    const a0 = 1 + al;
    if (this.kind === 'bp') {
      this.b0 = al / a0;
      this.b1 = 0;
      this.b2 = -al / a0;
    } else {
      const k = this.kind === 'lp' ? 1 - c : 1 + c;
      this.b0 = k / 2 / a0;
      this.b1 = (this.kind === 'lp' ? k : -k) / a0;
      this.b2 = k / 2 / a0;
    }
    this.a1 = (-2 * c) / a0;
    this.a2 = (1 - al) / a0;
  }
  run(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

function noise(seed = 1) {
  let s = seed * 48271 + 11;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s / 1073741823.5) - 1;
  };
}
const blep = (t: number, d: number) => {
  if (t < d) {
    const x = t / d;
    return x + x - x * x - 1;
  }
  if (t > 1 - d) {
    const x = (t - 1) / d;
    return x * x + x + x + 1;
  }
  return 0;
};
/** Пилы с расстройкой: основа для меди, струнных и хора. */
class Saws {
  private p: number[];
  constructor(private det: number[]) {
    this.p = det.map((_, i) => (i * 0.37) % 1);
  }
  run(f: number, sr: number) {
    let s = 0;
    for (let k = 0; k < this.det.length; k++) {
      const d = (f * this.det[k]) / sr;
      this.p[k] += d;
      if (this.p[k] >= 1) this.p[k] -= 1;
      s += 2 * this.p[k] - 1 - blep(this.p[k], d);
    }
    return s / this.det.length;
  }
}

function make(sec: number, sr: number, fn: (t: number, i: number) => number) {
  const n = Math.floor(sec * sr);
  const out = new Float32Array(n);
  const tail = Math.min(n, Math.floor(sr * 0.012));
  for (let i = 0; i < n; i++) out[i] = fn(i / sr, i) * (n - i < tail ? (n - i) / tail : 1);
  return out;
}
/** Огибающая: атака, спад к уровню s, отпускание после len. */
const adsr = (t: number, len: number, a: number, d: number, s: number, r: number) =>
  Math.min(1, t / a) * (s + (1 - s) * Math.exp(-t / d)) * (t < len ? 1 : Math.max(0, 1 - (t - len) / r));

/** Струна Карплуса: шумовой щипок бегает по линии задержки. */
function pluck(f: number, sec: number, sr: number, bright: number, damp: number, bend = 0) {
  const r = noise(Math.round(f * 10));
  const size = Math.ceil(sr / f) + 4;
  const buf = new Float32Array(size);
  let lp = 0;
  for (let i = 0; i < size; i++) buf[i] = lp += (r() - lp) * bright;
  let w = 0;
  let last = 0;
  const body = new Biquad('bp', 420, 0.8, sr);
  return make(sec, sr, (t) => {
    const len = sr / (f * (1 + bend * Math.exp(-t * 22))) - 0.5;
    let p = w - len;
    while (p < 0) p += size;
    const i0 = Math.floor(p);
    const fr = p - i0;
    const v = buf[i0 % size] * (1 - fr) + buf[(i0 + 1) % size] * fr;
    const y = (v + last) * 0.5 * damp;
    last = v;
    buf[w] = y;
    w = (w + 1) % size;
    return (v + body.run(v) * 0.9) * Math.min(1, t / 0.002);
  });
}

export type Inst =
  | 'whistle' | 'glock' | 'marimba' | 'uke' | 'koto' | 'steel' | 'accord' | 'bells' | 'vibes' | 'bass'
  | 'brass' | 'spic' | 'strings' | 'choir' | 'timp' | 'growl';
export type Drum =
  | 'kick' | 'snare' | 'clap' | 'hat' | 'ohat' | 'shaker' | 'tamb' | 'crash' | 'tomA' | 'tomB' | 'rim' | 'taiko' | 'war' | 'riser' | 'boom' | 'clang';

/** Инструменты, у которых длина ноты важна; у остальных звук затухает сам. */
export const SUSTAIN = new Set<Inst>(['whistle', 'accord', 'brass', 'strings', 'choir', 'growl']);

const INST: Record<Inst, (f: number, len: number, sr: number) => Float32Array> = {
  whistle(f, len, sr) {
    const r = noise(7);
    const air = new Biquad('bp', f * 1.01, 9, sr);
    let p = 0;
    return make(len + 0.07, sr, (t) => {
      const vib = t > 0.11 ? Math.sin(TAU * 5.8 * t) * 0.0065 * Math.min(1, (t - 0.11) * 6) : 0;
      p += (f * (1 + vib - 0.045 * Math.exp(-t * 42))) / sr;
      return adsr(t, len, 0.016, 0.3, 0.8, 0.07) * (Math.sin(TAU * p) + 0.17 * Math.sin(TAU * 2 * p) + 0.05 * Math.sin(TAU * 3 * p) + air.run(r()) * 0.7);
    });
  },
  glock: (f, _l, sr) => make(0.9, sr, (t) => Math.sin(TAU * f * t) * Math.exp(-t * 5) + 0.45 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 11) + 0.2 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t * 20)),
  marimba: (f, _l, sr) => make(0.55, sr, (t) => Math.min(1, t / 0.0015) * (Math.sin(TAU * f * t) * Math.exp(-t * 8) + 0.42 * Math.sin(TAU * f * 3.93 * t) * Math.exp(-t * 20) + 0.14 * Math.sin(TAU * f * 9.2 * t) * Math.exp(-t * 48))),
  uke: (f, _l, sr) => pluck(f, 0.55, sr, 0.5, 0.986),
  koto: (f, _l, sr) => pluck(f, 0.95, sr, 0.85, 0.9955, 0.02),
  steel: (f, _l, sr) => make(0.8, sr, (t) => Math.min(1, t / 0.002) * (Math.sin(TAU * f * t + 1.5 * Math.exp(-t * 9) * Math.sin(TAU * f * 2 * t)) * Math.exp(-t * 4.6) + 0.22 * Math.sin(TAU * f * 3.02 * t) * Math.exp(-t * 10))),
  accord(f, len, sr) {
    const s = new Saws([0.9968, 1.0034, 2.001]);
    const lp = new Biquad('lp', 2300, 0.7, sr);
    return make(len + 0.07, sr, (t) => adsr(t, len, 0.022, 0.4, 0.85, 0.07) * lp.run(s.run(f, sr)) * (1 + 0.1 * Math.sin(TAU * 6 * t)) * 1.5);
  },
  bells: (f, _l, sr) => make(1.3, sr, (t) => Math.sin(TAU * f * t) * Math.exp(-t * 3) + 0.5 * Math.sin(TAU * f * 2.01 * t) * Math.exp(-t * 4.5) + 0.3 * Math.sin(TAU * f * 3.53 * t) * Math.exp(-t * 9) + 0.12 * Math.sin(TAU * f * 6.3 * t) * Math.exp(-t * 16)),
  vibes: (f, _l, sr) => make(1.1, sr, (t) => Math.min(1, t / 0.003) * (Math.sin(TAU * f * t) * Math.exp(-t * 3) + 0.25 * Math.sin(TAU * f * 4 * t) * Math.exp(-t * 9)) * (1 + 0.24 * Math.sin(TAU * 5.2 * t))),
  bass(f, _l, sr) {
    const lp = new Biquad('lp', 620, 0.8, sr);
    return make(0.42, sr, (t) => {
      const p = (f * t) % 1;
      const tri = 4 * Math.abs(p - 0.5) - 1;
      return Math.tanh((lp.run(tri * 1.1 + (p < 0.5 ? 0.35 : -0.35)) + 0.55 * Math.sin(TAU * f * t)) * 1.3) * Math.min(1, t / 0.004) * Math.exp(-t * 5.2);
    });
  },
  brass(f, len, sr) {
    const s = new Saws([0.9952, 1, 1.0046, 0.5]);
    const lp = new Biquad('lp', 900, 0.9, sr);
    return make(len + 0.13, sr, (t, i) => {
      const e = adsr(t, len, 0.032, 0.5, 0.82, 0.13);
      if (i % 24 === 0) lp.set(380 + 3300 * e * (0.5 + 0.5 * Math.exp(-t * 3.5)), 0.95);
      const vib = t > 0.28 ? Math.sin(TAU * 5.3 * t) * 0.004 : 0;
      return Math.tanh(lp.run(s.run(f * (1 + vib - 0.022 * Math.exp(-t * 34)), sr)) * 2.3) * e;
    });
  },
  spic(f, _l, sr) {
    const s = new Saws([0.9958, 1.0005, 1.0052]);
    const lp = new Biquad('lp', 2600, 0.8, sr);
    return make(0.26, sr, (t, i) => {
      if (i % 24 === 0) lp.set(650 + 3100 * Math.exp(-t * 16), 0.9);
      return lp.run(s.run(f, sr)) * 1.7 * Math.min(1, t / 0.005) * Math.exp(-t * 11);
    });
  },
  strings(f, len, sr) {
    const s = new Saws([0.9942, 0.998, 1.0017, 1.006]);
    const lp = new Biquad('lp', 1900, 0.7, sr);
    return make(len + 0.25, sr, (t) => adsr(t, len, 0.14, 1, 0.9, 0.25) * lp.run(s.run(f * (1 + Math.sin(TAU * 5 * t) * 0.003), sr)) * 1.5);
  },
  choir(f, len, sr) {
    const s = new Saws([0.993, 0.998, 1.0025, 1.007]);
    const form = [new Biquad('bp', 720, 5, sr), new Biquad('bp', 1150, 7, sr), new Biquad('bp', 2700, 9, sr)];
    const g = [2.6, 1.7, 0.8];
    const low = new Biquad('lp', 500, 0.7, sr);
    return make(len + 0.3, sr, (t) => {
      const x = s.run(f * (1 + Math.sin(TAU * 5.1 * t) * 0.006), sr);
      return adsr(t, len, 0.075, 1, 0.9, 0.3) * (form.reduce((a, b, k) => a + b.run(x) * g[k], 0) + low.run(x) * 0.5);
    });
  },
  timp(f, _l, sr) {
    const r = noise(5);
    const lp = new Biquad('lp', 500, 0.7, sr);
    return make(1.3, sr, (t) => Math.tanh((Math.sin(TAU * f * t * (1 + 0.03 * Math.exp(-t * 20))) * Math.exp(-t * 3.2) + 0.45 * Math.sin(TAU * f * 1.5 * t) * Math.exp(-t * 5) + 0.3 * Math.sin(TAU * f * 1.98 * t) * Math.exp(-t * 7) + lp.run(r()) * 1.6 * Math.exp(-t * 26)) * 1.3));
  },
  /** Рычащий низ для боя. */
  growl(f, len, sr) {
    const s = new Saws([0.995, 1.005, 0.5]);
    const lp = new Biquad('lp', 500, 1.6, sr);
    return make(len + 0.05, sr, (t, i) => {
      if (i % 24 === 0) lp.set(240 + 900 * Math.exp(-t * 9), 1.7);
      return Math.tanh(lp.run(s.run(f, sr)) * 3) * adsr(t, len, 0.006, 0.2, 0.7, 0.05);
    });
  },
};

const DRUM: Record<Drum, (sr: number) => Float32Array> = {
  kick(sr) {
    let p = 0;
    return make(0.32, sr, (t) => {
      p += (46 + 118 * Math.exp(-t * 34)) / sr;
      return Math.tanh(Math.sin(TAU * p) * 1.9) * Math.exp(-t * 10) + Math.exp(-t * 420) * 0.35;
    });
  },
  snare(sr) {
    const r = noise(3);
    const hp = new Biquad('hp', 1500, 0.7, sr);
    return make(0.24, sr, (t) => hp.run(r()) * Math.exp(-t * 19) * 0.95 + (Math.sin(TAU * 196 * t) + 0.6 * Math.sin(TAU * 331 * t)) * Math.exp(-t * 27) * 0.55);
  },
  clap(sr) {
    const r = noise(9);
    const bp = new Biquad('bp', 1500, 1.1, sr);
    return make(0.24, sr, (t) => bp.run(r()) * 2.4 * ([0, 0.011, 0.023].reduce((a, d) => a + (t >= d ? Math.exp(-(t - d) * 190) : 0), 0) * 0.75 + (t > 0.03 ? Math.exp(-(t - 0.03) * 22) * 0.55 : 0)));
  },
  hat(sr) {
    const r = noise(4);
    const hp = new Biquad('hp', 7600, 0.8, sr);
    return make(0.07, sr, (t) => hp.run(r()) * Math.exp(-t * 68));
  },
  ohat(sr) {
    const r = noise(6);
    const hp = new Biquad('hp', 6800, 0.8, sr);
    return make(0.34, sr, (t) => hp.run(r()) * Math.exp(-t * 13));
  },
  shaker(sr) {
    const r = noise(8);
    const bp = new Biquad('bp', 6200, 0.9, sr);
    return make(0.09, sr, (t) => bp.run(r()) * 1.6 * Math.min(1, t / 0.014) * Math.exp(-t * 44));
  },
  tamb(sr) {
    const r = noise(12);
    const hp = new Biquad('hp', 5200, 0.7, sr);
    return make(0.22, sr, (t) => (hp.run(r()) * 0.8 + 0.12 * Math.sin(TAU * 8170 * t) + 0.1 * Math.sin(TAU * 9630 * t)) * Math.exp(-t * 21));
  },
  crash(sr) {
    const r = noise(15);
    const hp = new Biquad('hp', 3200, 0.6, sr);
    return make(1.7, sr, (t) => hp.run(r()) * Math.exp(-t * 2.7) * Math.min(1, t / 0.002));
  },
  tomA: (sr) => tom(168, sr),
  tomB: (sr) => tom(112, sr),
  rim: (sr) => make(0.06, sr, (t) => (Math.sin(TAU * 1720 * t) + 0.7 * Math.sin(TAU * 2480 * t)) * Math.exp(-t * 78)),
  taiko(sr) {
    const r = noise(21);
    const lp = new Biquad('lp', 420, 0.8, sr);
    let p = 0;
    return make(0.8, sr, (t) => {
      p += (60 + 46 * Math.exp(-t * 26)) / sr;
      return Math.tanh((Math.sin(TAU * p) * Math.exp(-t * 5.6) + 0.35 * Math.sin(TAU * p * 1.62) * Math.exp(-t * 11) + lp.run(r()) * 2.2 * Math.exp(-t * 30)) * 1.7);
    });
  },
  /** Дробный боевой барабан повыше. */
  war(sr) {
    const r = noise(23);
    const bp = new Biquad('bp', 900, 0.8, sr);
    let p = 0;
    return make(0.34, sr, (t) => {
      p += (118 + 70 * Math.exp(-t * 34)) / sr;
      return Math.tanh((Math.sin(TAU * p) * Math.exp(-t * 13) + bp.run(r()) * 1.5 * Math.exp(-t * 34)) * 1.6);
    });
  },
  riser(sr) {
    const r = noise(31);
    const bp = new Biquad('bp', 400, 1.6, sr);
    return make(1.6, sr, (t, i) => {
      if (i % 48 === 0) bp.set(300 * 2 ** (t * 2.9), 1.6);
      return bp.run(r()) * 2.2 * (t / 1.6) ** 2;
    });
  },
  boom(sr) {
    const r = noise(33);
    const lp = new Biquad('lp', 260, 0.7, sr);
    let p = 0;
    return make(1.6, sr, (t) => {
      p += (30 + 62 * Math.exp(-t * 7)) / sr;
      return Math.tanh((Math.sin(TAU * p) * Math.exp(-t * 2.4) + lp.run(r()) * 2.4 * Math.exp(-t * 6)) * 1.8);
    });
  },
  clang: (sr) => make(0.9, sr, (t) => [1, 1.47, 2.09, 2.56, 3.39, 4.08].reduce((a, k, i) => a + Math.sin(TAU * 610 * k * t) * Math.exp(-t * (4 + i * 2.4)) * (1 - i * 0.12), 0) * 0.34 * Math.min(1, t / 0.001)),
};
function tom(f: number, sr: number) {
  let p = 0;
  return make(0.42, sr, (t) => {
    p += (f * (1 + 0.55 * Math.exp(-t * 24))) / sr;
    return Math.tanh(Math.sin(TAU * p) * 1.5) * Math.exp(-t * 9);
  });
}

/** Приводит все инструменты к одной громкости, чтобы баланс задавал только микшер. */
function level(x: Float32Array, sr: number) {
  const n = Math.min(x.length, Math.floor(sr * 0.16));
  let e = 0;
  let peak = 0;
  for (let i = 0; i < x.length; i++) {
    if (i < n) e += x[i] * x[i];
    peak = Math.max(peak, Math.abs(x[i]));
  }
  const g = Math.min(0.24 / Math.sqrt(e / n + 1e-9), 1 / (peak + 1e-9));
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}
export const renderInst = (k: Inst, midi: number, len: number, sr: number) => level(INST[k](440 * 2 ** ((midi - 69) / 12), len, sr), sr);
export const renderDrum = (k: Drum, sr: number) => DRUM[k](sr);

/** Импульс зала: стереошум с плавным затуханием. */
export function renderRoom(sec: number, sr: number, dark: number): [Float32Array, Float32Array] {
  return [1, 2].map((s) => {
    const r = noise(s * 77);
    const lp = new Biquad('lp', dark, 0.6, sr);
    return make(sec, sr, (t) => lp.run(r()) * Math.exp((-t * 6.2) / sec) * (t < 0.012 ? t / 0.012 : 1));
  }) as [Float32Array, Float32Array];
}
