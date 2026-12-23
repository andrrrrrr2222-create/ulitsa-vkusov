/*
 * Партитуры. Такт — 16 шагов; «.» пауза, «_» продлевает предыдущую ноту.
 * Функции шага ничего не знают о браузере: они лишь сообщают, что и когда сыграть.
 */
import type { Drum, Inst } from './synth';

const STEP: Record<string, number> = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, Bb: 10, B: 11 };
export const midi = (s: string) => {
  const m = /^([A-G](?:#|b)?)(\d)$/.exec(s)!;
  return STEP[m[1]] + 12 * (Number(m[2]) + 1);
};
interface Ev { s: number; m: number; l: number }
function bar(src: string): Ev[] {
  const out: Ev[] = [];
  src.trim().split(/\s+/).forEach((t, s) => {
    if (t === '_') {
      if (out.length) out[out.length - 1].l++;
    } else if (t !== '.') out.push({ s, m: midi(t), l: 1 });
  });
  return out;
}
/** Аккорд: бас и три голоса в удобном регистре. */
interface Chord { root: number; minor: boolean; notes: number[] }
function chord(name: string, lo: number): Chord {
  const minor = name.endsWith('m');
  const pc = STEP[minor ? name.slice(0, -1) : name];
  const notes = [0, minor ? 3 : 4, 7].map((i) => {
    let n = pc + i;
    while (n < lo) n += 12;
    return n;
  }).sort((a, b) => a - b);
  let root = pc + 36;
  if (root > 43) root -= 12;
  return { root, minor, notes };
}
const chords = (s: string, lo: number) => s.split(' ').map((c) => chord(c, lo));

/** Голос: канал микшера, инструмент, нота, длина в шагах, громкость, задержка в секундах. */
export interface Out {
  note: (ch: string, inst: Inst, m: number, len: number, vol: number, late?: number) => void;
  drum: (d: Drum, vol: number, late?: number) => void;
}

/* ------------------------------------------------------------------ */
/* Ярмарка вкусов: до мажор, 132 удара                                    */
/* ------------------------------------------------------------------ */

const A = [
  'E5 . E5 . G5 _ . E5 . C5 _ . D5 _ . .',
  'C5 . C5 . E5 _ . C5 . A4 _ . B4 _ . .',
  'A4 . A4 . C5 _ . A4 . F4 _ . A4 _ C5 _',
  'D5 _ B4 _ G4 _ . . A4 _ B4 _ C5 _ D5 _',
  'E5 . E5 . G5 _ . E5 . C5 _ . G5 _ . .',
  'A5 _ G5 _ E5 _ . C5 . E5 _ . D5 _ C5 _',
  'A4 _ C5 _ F5 _ . E5 . D5 _ . B4 _ . .',
  'C5 _ . . G4 _ . . C5 _ _ _ . . . .',
].map(bar);
const B = [
  'C6 _ _ . A5 _ . . F5 _ . A5 _ . C6 _',
  'B5 _ _ . G5 _ . . D5 _ . G5 _ . B5 _',
  'G5 _ . G5 . G5 A5 _ B5 _ . . G5 _ . .',
  'A5 _ . . E5 _ . . C5 _ . E5 _ . A5 _',
  'C6 _ _ . A5 _ . . F5 _ . A5 _ . C6 _',
  'D6 _ _ . B5 _ . . G5 _ . B5 _ . D6 _',
  'E6 _ D6 _ C6 _ G5 _ E5 _ G5 _ C6 _ _ _',
  '. . . . G5 . G5 . G5 . A5 . B5 _ . .',
].map(bar);
const C = [
  'D5 . F5 . A5 . F5 . D5 . F5 . A5 _ . .',
  'D5 . G5 . B5 . G5 . D5 . G5 . B5 _ . .',
  'E5 . G5 . C6 . G5 . E5 . G5 . C6 _ . .',
  'C5 . E5 . A5 . E5 . C5 _ . . . . . .',
  'F5 . E5 . D5 . F5 . A5 . G5 . F5 . A5 .',
  'G5 . F5 . D5 . F5 . B5 . A5 . G5 . B5 .',
  'C6 _ . G5 . . E5 _ . C5 . D5 . E5 . .',
  'D5 . D5 . D5 . E5 . F5 . F5 . G5 . . .',
].map(bar);
const CH_A = chords('C Am F G C Am F C', 60);
const CH_B = chords('F G Em Am F G C C', 60);
const CH_C = chords('Dm G C Am Dm G C G', 60);
/** В седьмом такте куплета гармония меняется на середине. */
const HALF_G = chord('G', 60);

type Part = { m: Ev[][] | null; c: Chord[]; lead: 'main' | 'marimba' | 'accord'; dup?: 'glock' | 'third'; brass?: boolean; claps?: boolean };
const SONG: Part[] = [
  { m: null, c: CH_A, lead: 'main', claps: true },
  { m: A, c: CH_A, lead: 'main' },
  { m: A, c: CH_A, lead: 'main', dup: 'glock', claps: true },
  { m: B, c: CH_B, lead: 'accord', brass: true, claps: true },
  { m: A, c: CH_A, lead: 'marimba', dup: 'third' },
  { m: C, c: CH_C, lead: 'marimba', claps: true },
  { m: B, c: CH_B, lead: 'main', dup: 'glock', brass: true, claps: true },
  { m: A, c: CH_A, lead: 'main', dup: 'third', brass: true, claps: true },
];
export const THEME = { bpm: 132, swing: 0.035, steps: SONG.length * 128 };
const SCALE = [0, 2, 4, 5, 7, 9, 11];
/** Терция вниз внутри до мажора. */
const third = (m: number) => {
  const pc = m % 12;
  const k = SCALE.indexOf(pc);
  return k < 0 ? m - 4 : m - ((pc - SCALE[(k + 5) % 7] + 12) % 12);
};

export function themeStep(step: number, out: Out, o: { lead: Inst; key: number; calm: boolean }) {
  const p = SONG[Math.floor(step / 128) % SONG.length];
  const b = Math.floor(step / 16) % 8;
  const k = step % 16;
  const c = p.c[b];
  const now = p.m === A && b === 6 && k >= 8 ? HALF_G : c;
  const next = b < 7 ? p.c[b + 1] : SONG[(Math.floor(step / 128) + 1) % SONG.length].c[0];

  if (p.m) {
    for (const e of p.m[b]) {
      if (e.s !== k) continue;
      const inst: Inst = p.lead === 'main' ? o.lead : p.lead;
      out.note('lead', inst, e.m + o.key, e.l, 0.9);
      if (p.lead === 'main') out.note('spark', 'marimba', e.m + o.key, 1, 0.35);
      if (p.dup === 'glock') out.note('spark', 'glock', e.m + 12 + o.key, 1, 0.3);
      if (p.dup === 'third') out.note('second', p.lead === 'marimba' ? 'marimba' : 'accord', third(e.m) + o.key, e.l, 0.55);
    }
  }
  /* бас «ум-па» с подводом к следующему аккорду */
  if (k === 0 || k === 8) out.note('bass', 'bass', now.root + o.key, 3, 1);
  if (k === 4 || k === 12) out.note('bass', 'bass', now.root + 7 - (now.root > 38 ? 12 : 0) + o.key, 2, 0.8);
  if (k === 14) out.note('bass', 'bass', (next.root === now.root ? now.root + (now.minor ? 3 : 4) : next.root - (next.root > now.root ? 1 : -1)) + o.key, 1, 0.72);
  /* укулеле на слабые доли */
  const strum = [2, 6, 10, 14].includes(k) ? 1 : k === 7 || k === 15 ? 0.45 : 0;
  if (strum) {
    const list = k % 4 === 2 ? now.notes : [...now.notes].reverse();
    [...list, list[0] + 12].forEach((n, i) => out.note('chords', 'uke', n + o.key, 1, strum * (0.8 - i * 0.08), i * 0.009));
  }
  if (p.brass && (k === 0 || k === 6) && b % 2 === 0) now.notes.forEach((n) => out.note('horns', 'brass', n + o.key, k ? 2 : 3, 0.5));

  /* ударные */
  if (o.calm) {
    if (k % 2 === 0) out.drum('shaker', k % 4 ? 0.35 : 0.2);
    return;
  }
  const fill = b === 7 && k >= 8;
  if (k === 0 || k === 8 || (k === 10 && b % 2 === 1)) out.drum('kick', k === 10 ? 0.6 : 0.95);
  if ((k === 4 || k === 12) && !fill) {
    out.drum('snare', 0.55);
    if (p.claps) out.drum('clap', 0.62);
  }
  if (k % 4 === 2) out.drum(b % 4 === 3 && k === 14 ? 'ohat' : 'hat', 0.5);
  out.drum('shaker', k % 4 === 0 ? 0.22 : k % 2 ? 0.14 : 0.34);
  if (p.claps && k % 8 === 4) out.drum('tamb', 0.4);
  if (fill) {
    if (k === 8 || k === 9 || k === 10) out.drum('snare', 0.35 + (k - 8) * 0.1);
    if (k === 12) out.drum('tomA', 0.8);
    if (k === 13 || k === 14) out.drum('tomB', 0.8);
  }
  if (b === 0 && k === 0 && p.m) out.drum('crash', 0.4);
}

/* ------------------------------------------------------------------ */
/* Битва аппетитов: ре минор, от 152 ударов                               */
/* ------------------------------------------------------------------ */

const HERO1 = [
  'D4 _ _ _ _ _ A4 _ _ _ _ _ G4 _ F4 _', 'E4 _ _ _ F4 _ _ _ D4 _ _ _ _ _ . .',
  'Bb4 _ _ _ _ _ A4 _ _ _ _ _ G4 _ F4 _', 'G4 _ _ _ E4 _ _ _ C4 _ _ _ E4 _ G4 _',
  'A4 _ _ _ _ _ D5 _ _ _ _ _ C5 _ A4 _', 'Bb4 _ _ _ A4 _ _ _ G4 _ _ _ Bb4 _ D5 _',
  'F5 _ _ _ _ _ E5 _ _ _ D5 _ _ _ Bb4 _', 'C#5 _ _ _ _ _ _ _ E5 _ _ _ A4 _ _ _',
].map(bar);
const HERO2 = [
  'D5 _ _ D5 _ _ D5 _ F5 _ _ _ E5 _ D5 _', 'C5 _ _ C5 _ _ C5 _ F5 _ _ _ A5 _ _ _',
  'G5 _ _ G5 _ _ E5 _ C5 _ _ _ E5 _ G5 _', 'D5 _ _ _ Bb4 _ _ _ G4 _ _ _ Bb4 _ D5 _',
  'F5 _ _ F5 _ _ D5 _ Bb4 _ _ _ D5 _ F5 _', 'G5 _ _ G5 _ _ E5 _ C5 _ _ _ E5 _ G5 _',
  'A5 _ _ _ _ _ _ _ G5 _ _ _ F5 _ _ _', 'E5 _ _ _ C#5 _ _ _ A4 _ A4 _ A4 _ A4 _',
].map(bar);
const BC1 = chords('Dm Dm Bb C Dm Gm Bb A', 57);
const BC2 = chords('Dm F C Gm Bb C A A', 57);
const RUN_MIN = [0, 0, 7, 0, 0, 3, 0, 2, 0, 0, 7, 0, 8, 7, 3, 2];
const RUN_MAJ = [0, 0, 7, 0, 0, 4, 0, 2, 0, 0, 7, 0, 9, 7, 4, 2];
export const BOSS = { steps: 256, bpm: [96, 152, 158, 170] };

/** Накал: 0 — затишье перед боем, 1–3 — фазы дуэли; last — тикают последние секунды. */
export function bossStep(step: number, out: Out, heat: number, last: boolean) {
  const cyc = Math.floor(step / 128) % 2;
  const b = Math.floor(step / 16) % 8;
  const k = step % 16;
  const c = (cyc ? BC2 : BC1)[b];
  const key = heat >= 3 ? 2 : 0;

  if (heat === 0) {
    // гул, пульс сердца и далёкий хор
    if (k === 0 && b % 2 === 0) {
      out.note('low', 'strings', 38, 30, 0.8);
      out.note('choir', 'choir', b % 4 ? 62 : 57, 28, 0.35);
    }
    if (k === 0 || k === 3) out.drum('taiko', k ? 0.5 : 0.8);
    if (k % 4 === 0) out.drum('rim', 0.25);
    if (k === 8 && b % 2 === 1) out.note('low', 'timp', 38, 1, 0.5);
    return;
  }
  const run = c.minor ? RUN_MIN : RUN_MAJ;
  out.note('ostinato', 'spic', c.root + 12 + run[k] + key, 1, k % 4 === 0 ? 0.95 : 0.66);
  if (heat >= 2) out.note('high', 'spic', c.root + 36 + run[(k * 3) % 16] + key, 1, 0.38);
  if ([0, 3, 6, 8, 11, 14].includes(k)) out.note('low', 'growl', c.root - (c.root > 38 ? 12 : 0) + 12 + key, 2, k % 8 === 0 ? 0.95 : 0.7);
  for (const e of (cyc ? HERO2 : HERO1)[b]) {
    if (e.s !== k) continue;
    out.note('hero', 'brass', e.m + key, e.l, 0.95);
    if (heat >= 2) out.note('hero', 'brass', e.m - 12 + key, e.l, 0.6);
    if (heat >= 3) out.note('high', 'strings', e.m + 12 + key, e.l, 0.5);
  }
  if (k === 0) {
    c.notes.forEach((n) => out.note('choir', 'choir', n + key, heat >= 3 ? 5 : 14, 0.5));
    out.note('low', 'timp', c.root + 12 + key, 1, 0.75);
  }
  if (heat >= 3 && (k === 6 || k === 12)) c.notes.forEach((n) => out.note('choir', 'choir', n + 12 + key, 3, 0.42));

  /* барабаны: ритм 3-3-2, который не даёт расслабиться */
  if ([0, 3, 6, 8, 11, 14].includes(k)) out.drum('taiko', k === 0 ? 1 : 0.7);
  if (k === 4 || k === 12) {
    out.drum('snare', heat >= 2 ? 0.85 : 0.6);
    if (heat >= 2) out.drum('war', 0.6);
  }
  if (heat >= 2 && k % 4 === 0) out.drum('kick', 0.8);
  if (heat >= 3 && [2, 3, 10, 11, 15].includes(k)) out.drum('kick', 0.6);
  if (k % 2 === 0) out.drum('hat', heat >= 2 ? 0.42 : 0.28);
  if (heat >= 2 && k % 2 === 1) out.drum('war', [1, 5, 9, 13].includes(k) ? 0.16 : 0.28);
  if (last && k % 4 === 0) out.drum('rim', 0.7);
  if (b % 4 === 3 && k >= 10) out.drum(k % 2 ? 'war' : 'tomA', 0.45 + (k - 10) * 0.07);
  if (b % 4 === 0 && k === 0) out.drum('crash', 0.55);
  if (b === 7 && k === 0) out.drum('riser', 0.5);
}

/** Короткие финалы дуэли: [шаг, канал, инструмент, нота, длина, громкость]. */
type Jingle = [number, string, Inst, string, number, number][];
export const WIN: Jingle = [
  ...([[0, 'D4'], [2, 'F#4'], [4, 'A4'], [6, 'D5']] as [number, string][]).map(([s, n]): Jingle[number] => [s, 'hero', 'brass', n, 2, 0.9]),
  [10, 'hero', 'brass', 'A4', 2, 0.9], [12, 'hero', 'brass', 'D5', 12, 1], [12, 'hero', 'brass', 'F#5', 12, 0.9], [12, 'hero', 'brass', 'A5', 12, 0.8],
  [0, 'low', 'timp', 'D2', 1, 0.9], [6, 'low', 'timp', 'A2', 1, 0.8], [12, 'low', 'timp', 'D2', 1, 1], [12, 'choir', 'choir', 'D4', 14, 0.6], [12, 'choir', 'choir', 'A4', 14, 0.6],
  ...(['D5', 'F#5', 'A5', 'D6', 'F#6', 'A6'].map((n, i): Jingle[number] => [12 + i, 'high', 'spic', n, 1, 0.8])),
];
export const LOSE: Jingle = [
  [0, 'hero', 'brass', 'D4', 3, 0.7], [3, 'hero', 'brass', 'C4', 3, 0.7], [6, 'hero', 'brass', 'Bb3', 3, 0.7], [9, 'hero', 'brass', 'A3', 10, 0.75],
  [9, 'low', 'timp', 'A2', 1, 0.8], [0, 'low', 'strings', 'D2', 18, 0.6], [9, 'choir', 'choir', 'E4', 10, 0.45],
];
