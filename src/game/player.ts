import type { ChestKind, Reward } from './config';
import type { BossId } from './content';

/* ------------------------------------------------------------------ */
/* Уровень игрока: опыт дают только сюжет и дуэли                         */
/* ------------------------------------------------------------------ */

export const LEVEL_MAX = 200;
/** Сколько опыта нужно, чтобы перейти с уровня lvl на следующий. */
export const xpNeed = (lvl: number) => Math.round((60 + 20 * lvl + 0.08 * lvl * lvl) / 5) * 5;

export type Rank = 'S' | 'A' | 'B' | 'C';
export const RANK_MULT: Record<Rank, number> = { S: 1.5, A: 1.25, B: 1, C: 0.8 };
export const RANK_COLOR: Record<Rank, string> = { S: '#ffcf2e', A: '#7ddc4a', B: '#58b9f5', C: '#c9b8a6' };

export const XP = {
  task: (ch: number) => 30 + 10 * ch,
  chapter: (ch: number) => 100 + 40 * ch,
  storyDuel: (k: number) => 200 + 100 * k,
  /** k — место босса в сюжете, wins — сколько раз уже побеждён. */
  rematch: (k: number, wins: number, rank: Rank) => Math.round(((60 + 25 * k) * (1 + 0.12 * Math.min(20, wins)) * RANK_MULT[rank]) / 5) * 5,
};

export const TITLES: [number, string][] = [
  [1, 'Посудомойщик'], [5, 'Поварёнок'], [12, 'Помощник повара'], [20, 'Повар'], [35, 'Су-шеф'], [50, 'Шеф-повар'],
  [75, 'Бренд-шеф'], [100, 'Мастер вкуса'], [130, 'Гранд-шеф'], [160, 'Магистр кухни'], [200, 'Легенда Улицы Вкусов'],
];
export const titleOf = (lvl: number) => TITLES.reduce((a, t) => (lvl >= t[0] ? t[1] : a), '');

export interface Frame { lvl: number; name: string; a: string; b: string; c: string }
/** Рамка портрета и значка уровня: чем выше уровень, тем дороже материал. */
export const FRAMES: Frame[] = [
  { lvl: 1, name: 'Дерево', a: '#d9a468', b: '#a8703c', c: '#6e4320' },
  { lvl: 10, name: 'Бронза', a: '#f3b27a', b: '#c9753a', c: '#7d3f17' },
  { lvl: 25, name: 'Серебро', a: '#f4f8fb', b: '#a9bac8', c: '#5c6f80' },
  { lvl: 50, name: 'Золото', a: '#fff0a0', b: '#f7b32b', c: '#96560c' },
  { lvl: 75, name: 'Изумруд', a: '#a9f7c4', b: '#2fb56d', c: '#0f5f38' },
  { lvl: 100, name: 'Сапфир', a: '#a8e0ff', b: '#3385e6', c: '#143f86' },
  { lvl: 130, name: 'Рубин', a: '#ffb3a6', b: '#e23a3a', c: '#7c1220' },
  { lvl: 160, name: 'Аметист', a: '#ecc8ff', b: '#9a4de0', c: '#4a1a80' },
  { lvl: 200, name: 'Радуга', a: '#ffe66d', b: '#ff5fa2', c: '#5b3bd6' },
];
export const frameOf = (lvl: number) => FRAMES.reduce((a, f) => (lvl >= f.lvl ? f : a), FRAMES[0]);

/** Подарок за достижение уровня. */
export function levelGift(lvl: number): Reward {
  const r: Reward = { gems: 2 + Math.floor(lvl / 12), soda: 8 + lvl };
  if (lvl % 5 === 0) r.chest = 'chest';
  if (lvl % 10 === 0) {
    r.chest = 'royal';
    r.gems = 10 + Math.floor(lvl / 2);
  }
  if (lvl % 25 === 0) r.gems = 30 + lvl;
  if (lvl % 3 === 0) r.energy = 1;
  return r;
}

/** Складывает подарки за несколько уровней сразу. */
export function sumGifts(from: number, to: number) {
  const total: Reward = {};
  const chests: ChestKind[] = [];
  for (let l = from; l <= to; l++) {
    const r = levelGift(l);
    total.gems = (total.gems ?? 0) + (r.gems ?? 0);
    total.soda = (total.soda ?? 0) + (r.soda ?? 0);
    if (r.energy) total.energy = (total.energy ?? 0) + r.energy;
    if (r.chest) chests.push(r.chest);
  }
  return { total, chests };
}

/* ------------------------------------------------------------------ */
/* Облик и имя                                                          */
/* ------------------------------------------------------------------ */

export interface AvatarDef { k: string; lvl?: number; stall?: number; boss?: BossId }
export const AVATARS: AvatarDef[] = [
  ...['c_girl', 'c_boy', 'c_afro', 'c_hipster', 'c_sport', 'c_tourist', 'c_office', 'c_granny', 'c_grandpa'].map((k) => ({ k })),
  ...['onigiri', 'pho', 'croissant', 'burger', 'taco', 'pizza', 'boba', 'pelmeni'].map((id, i) => ({ k: `chef_${id}`, stall: i })),
  { k: 'v_lady', lvl: 15 }, { k: 'v_star', lvl: 25 }, { k: 'v_critic', lvl: 40 }, { k: 'h_cat', lvl: 60 },
  ...(['raccoon', 'robot', 'tycoon', 'panda', 'crab', 'pumpkin', 'yeti', 'dragon', 'mech'] as BossId[]).map((b) => ({ k: `b_${b}`, boss: b })),
];
export const FREE_AVATARS = AVATARS.filter((a) => a.lvl === undefined && a.stall === undefined && !a.boss).map((a) => a.k);

export const NAME_MAX = 14;
export const cleanName = (s: string) => s.replace(/[^\p{L}\p{N} _.!-]/gu, '').replace(/\s+/g, ' ').trimStart().slice(0, NAME_MAX);
export const NAMES = [
  'Шеф Перчик', 'Капитан Борщ', 'Мастер Рамен', 'Барон Багет', 'Тётя Чили', 'Сэр Пельмень', 'Мадам Базилик', 'Укропыч', 'Лаврушка', 'Дядя Нори',
  'Доктор Кекс', 'Леди Карри', 'Профитроль', 'Граф Чеддер', 'Матча Латте', 'Ниндзя Суши', 'Королева Фо', 'Мистер Гриль', 'Соус Тысяча', 'Хрустик',
  'Синьор Томато', 'Фея Ванили', 'Боцман Бургер', 'Мятный Чай', 'Маэстро Паста', 'Сырная Луна', 'Тапиока', 'Имбирёк',
];
