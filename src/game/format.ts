const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/** 12 345 678 -> "12.3M" (три значащие цифры, как в референсе). */
export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  if (n < 0) return '-' + fmt(-n);
  if (n < 1000) return String(Math.floor(n + 1e-6));
  let e = Math.floor(Math.log10(n) / 3 + 1e-12);
  let v = n / 10 ** (e * 3);
  if (v >= 1000) {
    v /= 1000;
    e++;
  }
  const digits = v < 10 ? 2 : v < 100 ? 1 : 0;
  const k = 10 ** digits;
  v = Math.floor(v * k + 1e-6) / k;
  return v.toFixed(digits) + (SUFFIX[e] ?? `e${e * 3}`);
}

/** То же, но без хвостовых нулей: 1K вместо 1.00K. Для целей и порогов. */
export const short = (n: number) => fmt(n).replace(/\.0+(?=[A-Za-z])|(\.\d*?[1-9])0+(?=[A-Za-z])/, '$1');

export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(Math.floor(n)) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b > 1 && b < 5) return few;
  return many;
}

/** 75 -> "1:15", 3700 -> "1:01:40" */
export function clock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

export function duration(sec: number): string {
  const s = Math.floor(sec);
  if (s < 60) return `${s} сек`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} мин`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} ч ${m % 60} мин` : `${h} ч`;
}

export function seconds(s: number): string {
  if (s >= 10) return `${Math.round(s)} с`;
  return `${s.toFixed(s < 1 ? 2 : 1)} с`;
}

/** Детерминированный генератор случайных чисел. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
