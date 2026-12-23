import { useSyncExternalStore } from 'react';
import { JUNK, blockedAt, mx, overlap, tipY, type Block, type Spot } from '../world/layout';
import {
  GIFT, GIFT_SEC, GOAL_INFO, HOME, MAILS, MILESTONES, SHOP, STALLS, STAR_BONUS, TV_MIN, TV_WAIT_SEC,
  VIP_STEPS, WHEEL, WHEEL_COST, WHEEL_FREE_SEC, cityPrices, vipGift,
  type ChestKind, type Counter, type Cur, type Goal, type HomeId, type Milestone, type Reward,
} from './config';
import {
  BOSSES, BOSS_BY, CHESTS, CONTRACTS, DECOR_BY, DECOR_GROWTH, ENERGY_MAX, ENERGY_SEC, MEDALS, RARITY, RATING, SETS,
  cardLevel, medalReward, type BossId,
} from './content';
import { LEVEL_MAX, XP, sumGifts, xpNeed, type Rank } from './player';
import { CHAPTERS, chapterAt } from './story';
import { createCompetitionProfile, normalizeCompetitionProfile, applyCompetitionResult, rotateSeason, claimSeasonReward, claimMiniGame, claimWeeklyEvent, miniGameReward, normalizeMiniGameScore, leagueFor, ratingDeltaForGrade, leaguePromotionReward, type CompetitionResult, type MiniGameId } from './competition';
import { clampReputation, reputationFlowMultiplier, reputationTipMultiplier, REPUTATION_START, serviceReputationDelta, normalizeChefFocus, canChooseChefFocus, chefIncomeMultiplier, chefSpeedMultiplier, chefServiceDelta, chefTipMultiplier, type ChefFocus } from './service';

export interface StallState { level: number; prog: number; run: boolean; chef: number; rep: number; chefFocus: ChefFocus }
/** Большие дела состоят из двух задач сразу. */
export interface Deal { id: number; tier: number; goals: Goal[]; reward: Reward }
export interface DecorItem { id: string; x: number; y: number; f?: boolean }
export interface Player { name: string; avatar: string; lvl: number; xp: number; got: number }
export interface Contract { id: number; tpl: number; tier: number; items: Goal[]; limit: number; until: number; reward: Reward }
export interface ChestLoot { kind: ChestKind; cards: { id: string; fresh: boolean; up: boolean }[]; reward: Reward }

export interface Stats extends Record<Counter, number> {
  cityEarned: number; days: number; maxStalls: number; maxLevel: number; maxRating: number; maxCard: number; sec: number;
  chapters: number; combo: number; perfect: number; rankS: number; maxPower: number; lost: number; abandoned: number; cat: number; poke: number; night: number; broke: number;
}

export interface GameState {
  coins: number; soda: number; gems: number; hearts: number;
  stalls: StallState[];
  mode: number;
  day: { n: number; goals: Goal[]; pick: Reward[] | null };
  stats: Stats;
  medals: Record<string, number>;
  deals: Deal[]; dealsDone: number;
  contracts: Contract[];
  /** got — последний уровень, подарок за который уже забрали. */
  player: Player;
  story: { ch: number; goals: Goal[]; seen: boolean; won: boolean };
  boss: { wins: Record<string, number>; rank: Record<string, Rank>; energy: number; at: number };
  cards: Record<string, number>;
  chests: ChestKind[];
  decor: { own: Record<string, number>; items: DecorItem[]; clean: Record<string, boolean> };
  mail: { id: string; read: boolean; got: boolean }[];
  wheelAt: number; giftAt: number; tvAt: number;
  tvUntil: number; turboUntil: number; rushUntil: number;
  home: Record<HomeId, number>;
  vipPts: number; vipLvl: number;
  city: number; stars: number;
  tut: number;
  uid: number;
  veteran: boolean;
  set: { sfx: boolean; music: boolean; zoom: number };
  last: number;
  /** Личный соревновательный прогресс устройства; не глобальный онлайн-рейтинг. */
  competition: ReturnType<typeof createCompetitionProfile>;
}

export type GameEvent =
  | { t: 'sold'; i: number; n: number; amount: number }
  | { t: 'tap'; i: number }
  | { t: 'upgrade'; i: number; n: number }
  | { t: 'milestone'; i: number; m: Milestone }
  | { t: 'unlock'; i: number }
  | { t: 'hire'; i: number }
  | { t: 'train'; i: number }
  | { t: 'goal'; goal: Goal; story: boolean }
  | { t: 'deal' }
  | { t: 'contract'; ok: boolean }
  | { t: 'clean'; spot: Spot }
  | { t: 'decor'; item: DecorItem }
  | { t: 'xp'; n: number }
  | { t: 'level'; n: number }
  | { t: 'rating'; n: number }
  | { t: 'day'; n: number }
  | { t: 'mail' }
  | { t: 'rush' }
  | { t: 'travel' }
  | { t: 'poor'; cur: Cur }
  | { t: 'toast'; text: string; icon: string };

export const MODES = ['×1', '×10', 'ЦЕЛЬ', 'МАКС'] as const;
export const TUT_DONE = 5;
export const DEALS_PER_CHEST = 5;
const KEY = 'ulica-vkusov-v2';
const OLD_KEY = 'ulica-vkusov-v1';

const pickOf = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const between = ([a, b]: [number, number]) => a + Math.floor(Math.random() * (b - a + 1));
/** Округление до двух значащих цифр: цели «3 412» превращаются в «3 400». */
const nice = (x: number) => {
  if (x < 100) return Math.max(1, Math.round(x));
  const e = 10 ** (Math.floor(Math.log10(x)) - 1);
  return Math.round(x / e) * e;
};

export function fresh(now = Date.now()): GameState {
  return {
    coins: 0, soda: 5, gems: 5, hearts: 0,
    stalls: STALLS.map((_, i) => ({ level: i === 0 ? 1 : 0, prog: 0, run: false, chef: 0, rep: REPUTATION_START, chefFocus: 'none' as const })),
    mode: 0,
    day: { n: 1, goals: [{ t: 'upgrades', need: 10, have: 0 }, { t: 'cans', need: 10, have: 0 }], pick: null },
    stats: {
      earned: 0, cityEarned: 0, served: 0, cans: 0, upgrades: 0, vip: 0, spins: 0, tv: 0, taps: 0, balloons: 0,
      days: 0, chef: 0, gemsSpent: 0, hearts: 0, unlock: 0, orders: 0, contracts: 0, clean: 0, boss: 0, deals: 0,
      chests: 0, decor: 0, dish: 0, hot: 0, rankA: 0, parry: 0, rankS: 0, maxPower: 0, maxStalls: 1, maxLevel: 1, maxRating: 0, maxCard: 0, sec: 0, chapters: 0,
      combo: 0, perfect: 0, lost: 0, abandoned: 0, cat: 0, poke: 0, night: 0, broke: 0,
    },
    medals: {}, deals: [], dealsDone: 0, contracts: [],
    player: { name: '', avatar: 'c_girl', lvl: 1, xp: 0, got: 1 },
    story: { ch: 0, goals: [], seen: false, won: false },
    boss: { wins: {}, rank: {}, energy: ENERGY_MAX, at: 0 },
    cards: {}, chests: [],
    decor: { own: { flowers: 1 }, items: [], clean: {} },
    mail: [],
    wheelAt: 0, giftAt: 0, tvAt: 0, tvUntil: 0, turboUntil: 0, rushUntil: 0,
    home: { house: 0, cat: 0, garden: 0, fountain: 0, sakura: 0, barn: 0, statue: 0 },
    vipPts: 0, vipLvl: 0,
    city: 0, stars: 0,
    tut: 0, uid: 1, veteran: false,
    set: { sfx: true, music: true, zoom: 1 },
    last: now,
    competition: createCompetitionProfile(now),
  };
}

/** Сохранения прошлых версий: места для декора были фиксированными, а уровня игрока не было. */
type OldState = Partial<GameState> & { decor?: { spots?: Record<string, string> } };

function restore(raw: string | null): GameState {
  const base = fresh();
  if (!raw) return base;
  try {
    const p = JSON.parse(raw) as OldState;
    const s: GameState = {
      ...base, ...p,
      competition: normalizeCompetitionProfile(p.competition, Date.now()),
      stats: { ...base.stats, ...p.stats },
      home: { ...base.home, ...p.home },
      set: { ...base.set, ...p.set },
      day: { ...base.day, ...p.day },
      story: { ...base.story, ...p.story },
      boss: { ...base.boss, ...p.boss },
      decor: { ...base.decor, ...p.decor },
      player: { ...base.player, ...p.player },
      stalls: base.stalls.map((d, i) => ({ ...d, ...p.stalls?.[i], rep: clampReputation(p.stalls?.[i]?.rep ?? REPUTATION_START), chefFocus: normalizeChefFocus(p.stalls?.[i]?.chefFocus) })),
    };
    if (!s.day.goals.length || s.day.goals.some((g) => !GOAL_INFO[g.t])) s.day.goals = base.day.goals;
    s.deals = s.deals.filter((d) => d.goals?.every((g) => GOAL_INFO[g.t]));
    s.medals = Object.fromEntries(MEDALS.filter((m) => s.medals[m.id]).map((m) => [m.id, Math.min(m.tiers.length, s.medals[m.id])]));
    const spots = p.decor?.spots;
    if (spots && !p.decor?.items) {
      s.decor.items = Object.entries(spots).filter(([, id]) => DECOR_BY[id]).map(([k, id]): DecorItem => {
        const i = Number(k[0]);
        return k === '0c' ? { id, x: 890, y: tipY(0) + 205 } : k[1] === 'a' ? { id, x: mx(i, 880), y: tipY(i) + 70 } : { id, x: mx(i, 790), y: tipY(i) - 60 };
      });
      for (const k of Object.keys(s.decor.clean)) if (k.endsWith('a')) s.decor.clean[`${k[0]}c`] = true;
      s.stats.maxRating = Math.min(5, s.stats.maxRating);
    }
    if (!p.player) {
      // опыт за уже пройденные главы и дуэли начисляем задним числом
      let xp = 0;
      for (let c = 0; c < s.story.ch; c++) xp += XP.task(c) * 4 + XP.chapter(c);
      BOSSES.forEach((b, k) => {
        const n = s.boss.wins[b.id] ?? 0;
        if (n) xp += XP.storyDuel(k);
        for (let q = 1; q < n; q++) xp += XP.rematch(k, q, 'B');
      });
      while (s.player.lvl < LEVEL_MAX && xp >= xpNeed(s.player.lvl)) xp -= xpNeed(s.player.lvl++);
      s.player.xp = xp;
    }
    return s;
  } catch {
    return base;
  }
}

export interface Offline { sec: number; coins: number }

export class Game {
  s: GameState;
  offline: Offline | null = null;
  /** Награда за последний завершённый день (для итогового окна). */
  lastDay: Reward | null = null;
  version = 0;
  /** Часы вынесены в поле, чтобы баланс можно было прогонять в симуляции. */
  now: () => number = () => Date.now();

  /* Производные величины: пересчитываются в recount(), а не каждый кадр. */
  cozy = 0;
  rating = 0;
  medalN = 0;
  sets: string[] = [];
  private cardM: number[] = STALLS.map(() => 1);

  private listeners = new Set<(e: GameEvent) => void>();
  private subs = new Set<() => void>();
  private uiT = 0;
  private slowT = 0;
  private saveT = 0;

  constructor(raw: string | null = null, veteran = false) {
    this.s = restore(raw);
    if (!raw) this.s.veteran = veteran;
    this.recount();
    if (!this.s.story.goals.length) this.startChapter();
    this.power();
  }

  /* ---------- подписки ---------- */
  on(fn: (e: GameEvent) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  emit(e: GameEvent) {
    this.listeners.forEach((l) => l(e));
  }
  subscribe = (fn: () => void) => {
    this.subs.add(fn);
    return () => void this.subs.delete(fn);
  };
  notify() {
    this.version++;
    this.subs.forEach((f) => f());
  }

  /* ---------- сохранение ---------- */
  save() {
    this.s.last = this.now();
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch {
      /* приватный режим: играем без сохранения */
    }
  }
  static read(key = KEY): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  /** Игрок застал первую версию с другой экономикой: прогресс не переносится, но подарок положен. */
  static hadOld() {
    return !!Game.read(OLD_KEY);
  }
  reset() {
    const set = this.s.set;
    this.s = { ...fresh(this.now()), set };
    this.offline = null;
    this.recount();
    this.startChapter();
    this.save();
    this.emit({ t: 'travel' });
    this.notify();
  }

  /* ---------- локальные соревнования (граница будущего серверного API) ---------- */
  competitionLeague() {
    return leagueFor(this.s.competition.rating);
  }
  rotateCompetition(now = this.now()) {
    const result = rotateSeason(this.s.competition, now);
    if (!result.endedSeasonId || !result.reward) return null;
    const claimed = claimSeasonReward(this.s.competition, result.endedSeasonId);
    this.s.competition = { ...result.profile, claimedSeasonIds: claimed.profile.claimedSeasonIds };
    const reward = claimed.claimed ? this.gain(result.reward) : null;
    this.save();
    this.notify();
    return { seasonId: result.endedSeasonId, reward };
  }
  recordCompetitionResult(result: CompetitionResult) {
    const outcome = applyCompetitionResult(this.s.competition, result);
    if (!outcome.applied) return false;
    this.s.competition = outcome.profile;
    const promotionRewards = outcome.unlockedLeagueIds.map((id) => this.gain(leaguePromotionReward(id)));
    this.save();
    this.notify();
    return { ...outcome, promotionRewards };
  }
  claimMiniGameResult(id: MiniGameId, score: number) {
    const claim = claimMiniGame(this.s.competition, id, this.now());
    if (!claim.claimed) return null;
    this.s.competition = claim.profile;
    const safeScore = normalizeMiniGameScore(id, score);
    const reward = this.gain(miniGameReward(safeScore));
    const eventClaim = claimWeeklyEvent(this.s.competition, this.now());
    this.s.competition = eventClaim.profile;
    const eventReward = eventClaim.claimed ? this.gain({ gems: 2, soda: 10 }) : null;
    this.save();
    return { score: safeScore, reward, eventReward };
  }
  /* ---------- производные ---------- */
  recount() {
    const { decor, cards, medals, stats } = this.s;
    const placed = decor.items.map((x) => x.id);
    this.cozy = placed.reduce((a, id) => a + (DECOR_BY[id]?.cozy ?? 0), 0);
    this.rating = RATING.filter((x) => this.cozy >= x).length;
    this.sets = SETS.filter((x) => x.items.every((i) => placed.includes(i))).map((x) => x.id);
    this.cardM = STALLS.map((_, i) => RARITY.reduce((m, r, k) => m + r.bonus * cardLevel(cards[`${i}${k}`] ?? 0), 1));
    this.medalN = Object.values(medals).reduce((a, b) => a + b, 0);
    stats.maxRating = Math.max(stats.maxRating, this.rating);
    stats.maxCard = Math.max(stats.maxCard, ...Object.values(cards).map(cardLevel), 0);
  }
  left(until: number) {
    return Math.max(0, (until - this.now()) / 1000);
  }

  /* ---------- формулы ---------- */
  globalMult() {
    const s = this.s;
    let m = (1 + 0.08 * s.home.house) * (1 + 0.03 * s.vipLvl) * (1 + STAR_BONUS * s.stars) * (1 + 0.01 * this.medalN) * (1 + 0.06 * this.rating) * (1 + 0.01 * (s.player.lvl - 1));
    if (this.sets.includes('fair')) m *= 1.15;
    if (s.tvUntil > this.now()) m *= 2;
    return m;
  }
  milestoneMult(level: number, kind: 'inc' | 'spd') {
    let m = 1;
    for (const x of MILESTONES) {
      if (x.level > level) break;
      if (x.kind === kind) m *= x.mult;
    }
    return m;
  }
  nextMilestone(level: number) {
    let prev = 0;
    for (const m of MILESTONES) {
      if (m.level > level) return { prev, next: m };
      prev = m.level;
    }
    return { prev, next: { level: prev + 100, kind: 'inc' as const, mult: 1 } };
  }
  chefMult(lvl: number) {
    return 1 + 0.1 * Math.max(0, lvl - 1);
  }
  cardMult(i: number) {
    return this.cardM[i];
  }
  income(i: number, level = this.s.stalls[i].level, chef = this.s.stalls[i].chef) {
    return STALLS[i].income * level * this.milestoneMult(level, 'inc') * this.chefMult(chef) * chefIncomeMultiplier(this.s.stalls[i].chefFocus) * this.cardM[i] * this.globalMult();
  }
  time(i: number, level = this.s.stalls[i].level, chef = this.s.stalls[i].chef) {
    const turbo = this.s.turboUntil > this.now() ? 2 : 1;
    return STALLS[i].time / (this.milestoneMult(level, 'spd') * 1.1 ** Math.floor(chef / 5) * chefSpeedMultiplier(this.s.stalls[i].chefFocus) * turbo);
  }
  autoRate() {
    return this.s.stalls.reduce((a, st, i) => (st.level > 0 && st.chef > 0 ? a + this.income(i) / this.time(i) : a), 0);
  }
  fullRate() {
    return this.s.stalls.reduce((a, st, i) => (st.level > 0 ? a + this.income(i) / this.time(i) : a), 0);
  }
  /** «Минуты дохода» для наград: временные усиления не учитываются. */
  minutes(min: number) {
    const boost = (this.s.tvUntil > this.now() ? 2 : 1) * (this.s.turboUntil > this.now() ? 2 : 1);
    return Math.max(12 * min * cityPrices(this.s.city), (this.fullRate() / boost) * 60 * min);
  }
  owned() {
    return this.s.stalls.reduce((a, st) => a + (st.level > 0 ? 1 : 0), 0);
  }
  /** Последний участок, который разрешает открыть текущая глава. */
  gate() {
    const c = this.storyHere();
    return c ? c.open : STALLS.length - 1;
  }
  /** Индекс участка, который продаётся сейчас, или -1. */
  nextLocked() {
    const i = this.s.stalls.findIndex((st) => st.level <= 0);
    return i > this.gate() ? -1 : i;
  }
  /** Участок, который ждёт продолжения сюжета, или -1. */
  waitingLot() {
    const i = this.s.stalls.findIndex((st) => st.level <= 0);
    return i > this.gate() ? i : -1;
  }
  unlockCost(i: number) {
    return STALLS[i].unlock * cityPrices(this.s.city);
  }
  private firstCost(i: number) {
    const d = STALLS[i];
    return d.cost * cityPrices(this.s.city) * d.growth ** (this.s.stalls[i].level - 1) * (this.sets.includes('old') ? 0.94 : 1);
  }
  costOf(i: number, n: number) {
    const d = STALLS[i];
    return (this.firstCost(i) * (d.growth ** n - 1)) / (d.growth - 1);
  }
  maxBuy(i: number) {
    const d = STALLS[i];
    return Math.max(0, Math.floor(Math.log(1 + (this.s.coins * (d.growth - 1)) / this.firstCost(i)) / Math.log(d.growth) + 1e-9));
  }
  plan(i: number) {
    const lvl = this.s.stalls[i].level;
    let n = 1;
    if (this.s.mode === 1) n = 10;
    else if (this.s.mode === 2) n = this.nextMilestone(lvl).next.level - lvl;
    else if (this.s.mode === 3) n = Math.max(1, this.maxBuy(i));
    const cost = this.costOf(i, n);
    return { n, cost, ok: this.s.coins >= cost };
  }
  hireCost(i: number) {
    const lvl = this.s.stalls[i].chef;
    return lvl <= 0 ? STALLS[i].hire : Math.round(Math.max(12, STALLS[i].hire * 0.8) * 1.5 ** (lvl - 1));
  }
  canValue() {
    return 2 + Math.floor(this.owned() / 3) + this.s.home.garden;
  }
  heartChance() {
    return Math.min(1, 0.35 + 0.05 * this.s.home.sakura);
  }
  flow() {
    const park = this.sets.includes('park') ? 1.15 : 1;
    const open = this.s.stalls.filter((st) => st.level > 0);
    const avgRep = open.length ? open.reduce((sum, st) => sum + st.rep, 0) / open.length : REPUTATION_START;
    return (1 + 0.1 * this.s.home.fountain) * (1 + 0.08 * this.rating) * park * reputationFlowMultiplier(avgRep) * (this.s.rushUntil > this.now() ? 3 : 1);
  }
  vipTip() {
    return this.minutes(0.3 * (1 + 0.15 * this.s.home.statue) * (this.sets.includes('sea') ? 1.4 : 1));
  }
  offlineCap() {
    return (2 + this.s.home.barn) * 3600;
  }

  /* ---------- учёт прогресса ---------- */
  /** Сколько сделано по цели: одни считаются накопительно, другие смотрят на улицу прямо сейчас. */
  have(g: Goal) {
    const s = this.s;
    switch (g.t) {
      case 'level': return s.stalls[g.i ?? 0].level;
      case 'open': return s.stalls[g.i ?? 0].level > 0 ? 1 : 0;
      case 'rating': return this.rating;
      case 'placed': return s.decor.items.length;
      case 'power': return this.power();
      case 'cozy': return this.cozy;
      case 'cards': return Object.keys(s.cards).length;
      case 'home': return Object.values(s.home).reduce((a, b) => a + b, 0);
      default: return g.have;
    }
  }
  met(g: Goal) {
    return this.have(g) >= g.need;
  }
  track(t: Counter, n: number, i = -1) {
    const s = this.s;
    s.stats[t] += n;
    const hit = (g: Goal) => {
      if (g.t !== t || (g.i !== undefined && g.i !== i) || g.have >= g.need) return false;
      g.have = Math.min(g.need, g.have + n);
      return g.have >= g.need;
    };
    for (const g of s.day.goals) if (hit(g)) this.emit({ t: 'goal', goal: g, story: false });
    for (const g of s.story.goals) hit(g);
    for (const d of s.deals) {
      let done = false;
      for (const g of d.goals) done = hit(g) || done;
      if (done && d.goals.every((g) => this.met(g))) this.emit({ t: 'deal' });
    }
    if (t !== 'dish') return;
    for (const c of s.contracts) {
      if (!c.until) continue;
      let done = false;
      for (const g of c.items) done = hit(g) || done;
      if (done && c.items.every((g) => this.met(g))) this.emit({ t: 'contract', ok: true });
    }
  }
  earn(n: number) {
    this.s.coins += n;
    this.s.stats.cityEarned += n;
    this.track('earned', n);
  }
  resolve(r: Reward): Reward {
    if (!r.min) return r;
    const { min, ...rest } = r;
    return { ...rest, coins: (rest.coins ?? 0) + this.minutes(min) };
  }
  gain(reward: Reward) {
    const r = this.resolve(reward);
    const s = this.s;
    if (r.coins) this.earn(r.coins);
    if (r.soda) s.soda += r.soda;
    if (r.gems) s.gems += r.gems;
    if (r.hearts) {
      s.hearts += r.hearts;
      this.track('hearts', r.hearts);
    }
    if (r.xp) this.addXp(r.xp);
    if (r.chest) s.chests.push(r.chest);
    if (r.decor) s.decor.own[r.decor] = (s.decor.own[r.decor] ?? 0) + 1;
    if (r.energy) s.boss.energy = this.energy() + r.energy;
    if (r.tv) s.tvUntil = Math.max(this.now(), s.tvUntil) + r.tv * 60000;
    this.notify();
    return r;
  }
  /** Опыт дают только сюжетные задания и дуэли с боссами. */
  addXp(n: number) {
    const p = this.s.player;
    if (n <= 0 || p.lvl >= LEVEL_MAX) return;
    p.xp += Math.round(n);
    const before = p.lvl;
    while (p.lvl < LEVEL_MAX && p.xp >= xpNeed(p.lvl)) p.xp -= xpNeed(p.lvl++);
    if (p.lvl >= LEVEL_MAX) p.xp = 0;
    this.emit({ t: 'xp', n: Math.round(n) });
    if (p.lvl > before) this.emit({ t: 'level', n: p.lvl });
  }
  levelReady() {
    return this.s.player.got < this.s.player.lvl;
  }
  /** Забирает подарки за все новые уровни сразу. */
  claimLevels() {
    const p = this.s.player;
    if (!this.levelReady()) return null;
    const from = p.got + 1;
    const { total, chests } = sumGifts(from, p.lvl);
    p.got = p.lvl;
    this.s.chests.push(...chests);
    this.gain(total);
    this.save();
    return { from, to: p.lvl, total, chests };
  }
  pay(cur: Cur, n: number) {
    if (this.s[cur] < n) {
      this.emit({ t: 'poor', cur });
      return false;
    }
    this.s[cur] -= n;
    if (cur === 'gems') {
      this.track('gemsSpent', n);
      this.s.vipPts += n / 10;
    }
    return true;
  }

  /* ---------- кухня ---------- */
  tap(i: number) {
    const st = this.s.stalls[i];
    if (st.level <= 0) return;
    if (!st.run && st.chef <= 0) st.run = true;
    else st.prog += Math.max(0.25, this.time(i) * 0.06) / this.time(i);
    this.track('taps', 1);
    this.emit({ t: 'tap', i });
  }
  upgrade(i: number) {
    const st = this.s.stalls[i];
    const { n, cost, ok } = this.plan(i);
    if (st.level <= 0) return false;
    if (!ok) {
      this.emit({ t: 'poor', cur: 'coins' });
      return false;
    }
    this.s.coins = Math.max(0, this.s.coins - cost);
    if (this.s.coins < 1 && cost > 50) this.s.stats.broke = 1;
    const before = st.level;
    st.level += n;
    this.s.stats.maxLevel = Math.max(this.s.stats.maxLevel, st.level);
    this.track('upgrades', n);
    this.emit({ t: 'upgrade', i, n });
    for (const m of MILESTONES) if (m.level > before && m.level <= st.level) this.emit({ t: 'milestone', i, m });
    this.notify();
    return true;
  }
  unlock(i: number) {
    if (this.s.stalls[i].level > 0 || i !== this.nextLocked()) return false;
    if (!this.pay('coins', this.unlockCost(i))) return false;
    this.s.stalls[i].level = 1;
    this.s.stalls[i].prog = 0;
    this.s.stats.maxStalls = Math.max(this.s.stats.maxStalls, this.owned());
    this.track('unlock', 1);
    this.emit({ t: 'unlock', i });
    this.notify();
    this.save();
    return true;
  }
  hire(i: number) {
    const st = this.s.stalls[i];
    if (st.level <= 0 || !this.pay('soda', this.hireCost(i))) return false;
    st.chef++;
    this.track('chef', 1);
    this.emit({ t: st.chef === 1 ? 'hire' : 'train', i });
    this.notify();
    return true;
  }
  /** Специализация выбирается один раз, когда шеф достигает 5-го уровня. */
  chooseChefFocus(i: number, focus: Exclude<ChefFocus, 'none'>) {
    const st = this.s.stalls[i];
    if (!st || st.level <= 0 || !canChooseChefFocus(st.chef, st.chefFocus)) return false;
    if (focus !== 'income' && focus !== 'speed' && focus !== 'service') return false;
    st.chefFocus = focus;
    this.save();
    this.notify();
    return true;
  }
  collectCan() {
    const v = this.canValue();
    this.s.soda += v;
    this.track('cans', v);
    this.notify();
    return v;
  }
  /** Гость получил заказ: оставляет чаевые и, если повезёт, сердечко. */
  guestServed(i: number, waitSeconds = 0) {
    const st = this.s.stalls[i];
    if (!st || st.level <= 0) return { tip: 0, heart: false, reputation: REPUTATION_START, delta: 0 };
    this.track('served', 1);
    const delta = chefServiceDelta(serviceReputationDelta(waitSeconds), st.chefFocus);
    st.rep = clampReputation(st.rep + delta);
    const tip = this.income(i) * (0.25 + 0.05 * this.rating) * reputationTipMultiplier(st.rep) * chefTipMultiplier(st.chefFocus);
    this.earn(tip);
    const heart = Math.random() < this.heartChance();
    if (heart) {
      this.s.hearts++;
      this.track('hearts', 1);
    }
    return { tip, heart, reputation: st.rep, delta };
  }
  /** Гость ушёл, не дождавшись заказа: ресторан теряет часть репутации. */
  guestLost(i: number) {
    const st = this.s.stalls[i];
    if (!st || st.level <= 0) return REPUTATION_START;
    st.rep = clampReputation(st.rep - 2);
    this.s.stats.abandoned++;
    return st.rep;
  }
  vipServed(double: boolean) {
    if (double && !this.pay('gems', 5)) return null;
    this.s.vipPts += 1;
    this.track('vip', 1);
    return this.gain({ coins: this.vipTip() * (double ? 3 : 1), hearts: 3, ...(double ? { chest: 'gift' as const } : {}) });
  }
  balloon() {
    this.track('balloons', 1);
    const r = Math.random();
    return this.gain(r < 0.42 ? { min: 0.35 } : r < 0.72 ? { soda: 6 + this.owned() * 2 } : r < 0.88 ? { gems: 2 } : { chest: 'gift' });
  }
  /** Срочный заказ выполнен: игрок успел настучать нужное число раз. */
  orderDone() {
    this.track('orders', 1);
    return this.gain({ min: 0.25, soda: 3 + this.owned() });
  }

  /* ---------- колесо, телевизор, лавка, усадьба ---------- */
  wheelFree() {
    return this.now() >= this.s.wheelAt;
  }
  /** Списывает оплату и выбирает сектор; приз выдаётся отдельно после анимации. */
  spin() {
    if (this.wheelFree()) this.s.wheelAt = this.now() + WHEEL_FREE_SEC * 1000;
    else if (!this.pay('gems', WHEEL_COST)) return -1;
    this.track('spins', 1);
    let r = Math.random() * WHEEL.reduce((a, w) => a + w.weight, 0);
    const k = WHEEL.findIndex((w) => (r -= w.weight) < 0);
    this.notify();
    return k < 0 ? 0 : k;
  }
  tvReady() {
    return this.now() >= this.s.tvAt;
  }
  watchTv() {
    this.s.tvAt = this.now() + TV_WAIT_SEC * 1000;
    this.track('tv', 1);
    this.gain({ tv: TV_MIN });
  }
  shop(id: string) {
    const item = SHOP.find((x) => x.id === id);
    if (!item || !this.pay('gems', item.gems)) return null;
    const now = this.now();
    if (item.boost === 'turbo') this.s.turboUntil = Math.max(now, this.s.turboUntil) + 300_000;
    if (item.boost === 'rush') {
      this.s.rushUntil = Math.max(now, this.s.rushUntil) + 90_000;
      this.emit({ t: 'rush' });
    }
    const r = item.reward ? this.gain(item.reward) : {};
    this.notify();
    return r;
  }
  giftReady() {
    return this.now() >= this.s.giftAt;
  }
  takeGift() {
    if (!this.giftReady()) return null;
    this.s.giftAt = this.now() + GIFT_SEC * 1000;
    return this.gain(GIFT);
  }
  homeCost(id: HomeId) {
    const d = HOME.find((h) => h.id === id)!;
    return Math.round(d.cost * d.growth ** this.s.home[id]);
  }
  buyHome(id: HomeId) {
    const d = HOME.find((h) => h.id === id)!;
    if (this.s.home[id] >= d.max || !this.pay('hearts', this.homeCost(id))) return false;
    this.s.home[id]++;
    this.notify();
    return true;
  }
  claimMail(id: string) {
    const m = this.s.mail.find((x) => x.id === id);
    const def = MAILS.find((x) => x.id === id);
    if (!m || !def || m.got) return null;
    m.got = m.read = true;
    return this.gain(def.reward);
  }
  mailNew() {
    return this.s.mail.filter((m) => !m.got).length;
  }
  vipReady() {
    return this.s.vipLvl < VIP_STEPS.length && this.s.vipPts >= VIP_STEPS[this.s.vipLvl];
  }
  claimVip() {
    if (!this.vipReady()) return null;
    this.s.vipLvl++;
    return this.gain(vipGift(this.s.vipLvl));
  }

  /* ---------- сюжет ---------- */
  chapter() {
    return chapterAt(this.s.story.ch);
  }
  /** Текущая глава, если она происходит в этом городе. */
  storyHere() {
    const c = this.chapter();
    return c.city < 0 || c.city === this.s.city ? c : null;
  }
  startChapter() {
    const c = this.storyHere();
    const price = cityPrices(this.s.city);
    this.s.story = {
      ch: this.s.story.ch, seen: false, won: false,
      goals: c ? c.tasks.map(([t, need, i]): Goal => ({ t, need: t === 'pay' ? nice(need * price) : need, have: 0, ...(i === undefined ? {} : { i }) })) : [],
    };
  }
  storyReady() {
    const g = this.s.story.goals;
    return !!this.storyHere() && g.length > 0 && g.every((x) => this.met(x));
  }
  payStory() {
    const g = this.s.story.goals.find((x) => x.t === 'pay' && x.have < x.need);
    if (!g || !this.pay('coins', g.need)) return false;
    g.have = g.need;
    this.notify();
    this.save();
    return true;
  }
  finishChapter() {
    const c = this.storyHere();
    if (!c || !this.storyReady() || (c.boss && !this.s.story.won)) return null;
    this.s.stats.chapters++;
    const r = this.gain({ ...c.reward, xp: XP.chapter(this.s.story.ch) });
    this.s.story.ch++;
    this.startChapter();
    this.notify();
    this.save();
    return r;
  }

  /* ---------- дела ---------- */
  private makeDeal(): Deal {
    const own = this.owned();
    const r = Math.random();
    const tier = r < 0.4 ? 1 : r < 0.78 ? 2 : 3;
    const k = [1.4, 2.7, 3.6][tier - 1];
    const open = this.s.stalls.map((st, i) => (st.level > 0 ? i : -1)).filter((i) => i >= 0);
    const dish = pickOf(open);
    const dirty = JUNK.filter((p) => this.spotOpen(p) && !this.s.decor.clean[p.id]).length;
    const few = Math.round(k * 1.15);
    const make: Partial<Record<Counter, number>> = {
      cans: (14 + own * 4) * k, served: (14 + own * 3) * k, upgrades: (8 + own * 2) * k, taps: 45 * k, hearts: (7 + own) * k,
      orders: few, contracts: few, vip: few, balloons: Math.max(1, few - 1), chef: few, chests: few, earned: this.minutes(3 * k),
      dish: Math.max(8, (95 * k) / (STALLS[dish].time / this.milestoneMult(this.s.stalls[dish].level, 'spd'))),
    };
    if (this.s.gems >= 9 * k) make.gemsSpent = 8 * k;
    if (dirty >= few) make.clean = few;
    if (this.s.stats.boss > 0) {
      if (tier >= 2) make.boss = tier - 1;
      if (tier === 3) make.parry = 4;
    }
    const busy = this.s.deals.flatMap((d) => d.goals.map((g) => g.t));
    const free = (Object.keys(make) as Counter[]).filter((x) => !busy.includes(x));
    const goals: Goal[] = [];
    for (let q = 0; q < (tier === 3 ? 2 : 1); q++) {
      const t = free.splice(Math.floor(Math.random() * free.length), 1)[0];
      goals.push({ t, need: nice(make[t]!), have: 0, ...(t === 'dish' ? { i: dish } : {}) });
    }
    const soda = 10 + own * 3;
    const prizes: Reward[][] = [
      [{ soda }, { hearts: 8 + own }, { gems: 2 }],
      [{ gems: 3, soda }, { chest: 'gift', soda, gems: 1 }, { hearts: 14 + own * 2, gems: 2 }],
      [{ chest: 'chest', gems: 4 }, { gems: 9, soda: soda * 2 }, { chest: 'gift', energy: 1, gems: 5 }],
    ];
    return { id: this.s.uid++, tier, goals, reward: pickOf(prizes[tier - 1]) };
  }
  dealDone(d: Deal) {
    return d.goals.every((g) => this.met(g));
  }
  claimDeal(id: number) {
    const k = this.s.deals.findIndex((d) => d.id === id);
    const d = this.s.deals[k];
    if (!d || !this.dealDone(d)) return null;
    this.s.dealsDone++;
    this.track('deals', 1);
    const bonus = this.s.dealsDone % DEALS_PER_CHEST === 0;
    if (bonus) this.s.chests.push('chest');
    const r = this.gain(d.reward);
    this.s.deals.splice(k, 1);
    this.s.deals.splice(k, 0, this.makeDeal());
    this.notify();
    return { r, bonus };
  }
  swapDeal(id: number) {
    const k = this.s.deals.findIndex((d) => d.id === id);
    if (k < 0 || !this.pay('soda', 6)) return false;
    this.s.deals.splice(k, 1);
    this.s.deals.splice(k, 0, this.makeDeal());
    this.notify();
    return true;
  }
  dealsReady() {
    return this.s.deals.filter((d) => this.dealDone(d)).length;
  }

  /* ---------- медали ---------- */
  medalState(id: string) {
    const m = MEDALS.find((x) => x.id === id)!;
    const tier = this.s.medals[id] ?? 0;
    const done = tier >= m.tiers.length;
    const need = m.tiers[Math.min(tier, m.tiers.length - 1)];
    const have = m.value(this.s);
    return { m, tier, done, need, have, ready: !done && have >= need };
  }
  claimMedal(id: string) {
    const st = this.medalState(id);
    if (!st.ready) return null;
    this.s.medals[id] = st.tier + 1;
    this.recount();
    return this.gain(medalReward(st.tier));
  }
  medalsReady() {
    return MEDALS.filter((m) => this.medalState(m.id).ready).length;
  }

  /* ---------- доска заказов ---------- */
  private makeContract(tier: number): Contract {
    const s = this.s;
    const open = s.stalls.map((st, i) => (st.level > 0 ? i : -1)).filter((i) => i >= 0).sort(() => Math.random() - 0.5);
    const limit = [150, 240, 330][tier - 1];
    const load = [0.7, 0.88, 1][tier - 1];
    const own = open.length;
    const items = open.slice(0, tier).map((i): Goal => {
      const st = s.stalls[i];
      const pace = (this.milestoneMult(st.level, 'spd') * 1.1 ** Math.floor(st.chef / 5)) / STALLS[i].time;
      return { t: 'dish', i, have: 0, need: Math.max(4, nice(pace * limit * load * (st.chef > 0 ? 1 : 0.6))) };
    });
    const used = s.contracts.map((c) => c.tpl);
    const tpl = pickOf(CONTRACTS.map((_, k) => k).filter((k) => !used.includes(k) && (CONTRACTS[k].when?.(s) ?? true)));
    const reward: Reward = [
      { min: 0.3, soda: 10 + own * 2, hearts: 5 },
      { min: 0.6, gems: 2, chest: 'gift' as const },
      { min: 1.2, gems: 5, chest: 'chest' as const },
    ][tier - 1];
    return { id: s.uid++, tpl, tier, items, limit, until: 0, reward };
  }
  activeContract() {
    return this.s.contracts.find((c) => c.until > 0) ?? null;
  }
  contractDone(c: Contract) {
    return c.items.every((g) => this.met(g));
  }
  acceptContract(id: number) {
    const c = this.s.contracts.find((x) => x.id === id);
    if (!c || this.activeContract()) return false;
    c.until = this.now() + c.limit * 1000;
    this.notify();
    return true;
  }
  private renewContract(id: number) {
    const k = this.s.contracts.findIndex((c) => c.id === id);
    this.s.contracts[k] = this.makeContract(this.s.contracts[k].tier);
    this.notify();
  }
  claimContract(id: number) {
    const c = this.s.contracts.find((x) => x.id === id);
    if (!c || !c.until || !this.contractDone(c)) return null;
    this.track('contracts', 1);
    if (c.tier === 3) this.track('hot', 1);
    const r = this.gain(c.reward);
    this.renewContract(id);
    return r;
  }
  /** Отказ от начатого заказа бесплатный, замена нового стоит газировки. */
  dropContract(id: number) {
    const c = this.s.contracts.find((x) => x.id === id);
    if (!c || (!c.until && !this.pay('soda', 5))) return false;
    this.renewContract(id);
    return true;
  }

  /* ---------- боссы ---------- */
  power() {
    const { stalls, player, stats } = this.s;
    const p = stalls.reduce((a, st, i) => (st.level > 0 ? a + st.level * (1 + 0.06 * st.chef) * (1 + (this.cardM[i] - 1) * 0.5) : a), 0);
    const all = Math.round(p * (1 + 0.04 * this.rating) * (1 + 0.005 * (player.lvl - 1)) * (this.sets.includes('chef') ? 1.1 : 1));
    if (all > stats.maxPower) stats.maxPower = all;
    return all;
  }
  energy() {
    const b = this.s.boss;
    while (b.at && this.now() >= b.at && b.energy < ENERGY_MAX) {
      b.energy++;
      b.at = b.energy < ENERGY_MAX ? b.at + ENERGY_SEC * 1000 : 0;
    }
    if (b.energy >= ENERGY_MAX) b.at = 0;
    return b.energy;
  }
  /** Параметры дуэли. В реваншах соперник подстраивается под текущую кухню и с каждым разом злее. */
  foe(id: BossId, story: boolean) {
    const d = BOSS_BY[id];
    const wins = this.s.boss.wins[id] ?? 0;
    const fixed = story && this.s.story.ch < CHAPTERS.length;
    const rec = fixed ? d.rec : Math.max(30, Math.round(this.power() * (0.95 + 0.05 * Math.min(10, wins))));
    return { rec, hp: rec * d.hits, wish: d.wish * (fixed ? 1 : 0.97 ** Math.min(12, wins)), wins };
  }
  startDuel(story: boolean) {
    if (story) return true;
    const b = this.s.boss;
    if (this.energy() <= 0) return false;
    b.energy--;
    if (!b.at && b.energy < ENERGY_MAX) b.at = this.now() + ENERGY_SEC * 1000;
    this.notify();
    return true;
  }
  /** Рекорд серии засчитывается в цели «собери серию». */
  private bestCombo(n: number) {
    const s = this.s;
    s.stats.combo = Math.max(s.stats.combo, n);
    for (const g of s.story.goals) if (g.t === 'combo') g.have = Math.min(g.need, Math.max(g.have, n));
  }
  endDuel(id: BossId, story: boolean, res: { win: boolean; combo: number; parry: number; clean: boolean; rank: Rank }): Reward | null {
    const { stats, boss } = this.s;
    this.bestCombo(res.combo);
    if (res.parry) this.track('parry', res.parry);
    if (!res.win) {
      stats.lost++;
      if (!story) this.recordCompetitionResult({ resultId: `duel:${stats.boss + stats.lost}`, delta: ratingDeltaForGrade(res.rank, false), won: false, playedAt: this.now() });
      this.save();
      return null;
    }
    if (res.clean) stats.perfect++;
    if (res.rank === 'S') stats.rankS++;
    if (res.rank === 'S' || res.rank === 'A') this.track('rankA', 1);
    const wins = (boss.wins[id] = (boss.wins[id] ?? 0) + 1);
    if (!boss.rank[id] || 'SABC'.indexOf(res.rank) < 'SABC'.indexOf(boss.rank[id])) boss.rank[id] = res.rank;
    this.track('boss', 1);
    if (!story) this.recordCompetitionResult({ resultId: `duel:${stats.boss + stats.lost}`, delta: ratingDeltaForGrade(res.rank, true), won: true, playedAt: this.now() });
    if (story) this.s.story.won = true;
    const k = BOSSES.findIndex((b) => b.id === id);
    const bonus = { S: 4, A: 2, B: 1, C: 0 }[res.rank];
    const r = this.gain({
      xp: story ? XP.storyDuel(k) : XP.rematch(k, wins - 1, res.rank), gems: (story ? 8 : 1) + bonus, chest: wins % 3 === 0 || res.rank === 'S' ? 'royal' : 'chest',
      ...(wins === 1 ? { decor: `gold_${id}` } : {}),
    });
    this.save();
    return r;
  }

  /* ---------- сундуки ---------- */
  openChest(): ChestLoot | null {
    const kind = this.s.chests.shift();
    if (!kind) return null;
    const d = CHESTS[kind];
    const { cards, stats } = this.s;
    const max = Math.min(STALLS.length, Math.max(3, stats.maxStalls + 1));
    const got: ChestLoot['cards'] = [];
    for (let k = 0; k < d.cards; k++) {
      let r = Math.random() * d.odds.reduce((a, b) => a + b, 0);
      let rar = Math.max(0, d.odds.findIndex((w) => (r -= w) < 0));
      if (kind === 'royal' && k === 0) rar = Math.max(2, rar);
      // книга понемногу помогает собрать себя: иногда выпадает именно недостающая страница
      const missing = Array.from({ length: max }, (_, i) => `${i}${rar}`).filter((x) => !cards[x]);
      const id = missing.length && Math.random() < 0.35 ? pickOf(missing) : `${Math.floor(Math.random() * max)}${rar}`;
      const before = cardLevel(cards[id] ?? 0);
      cards[id] = (cards[id] ?? 0) + 1;
      got.push({ id, fresh: before === 0, up: before > 0 && cardLevel(cards[id]) > before });
    }
    got.sort((a, b) => Number(a.id[1]) - Number(b.id[1]));
    this.track('chests', 1);
    this.recount();
    const reward = this.gain({ soda: between(d.soda), gems: between(d.gems), hearts: d.hearts });
    return { kind, cards: got, reward };
  }

  /* ---------- благоустройство ---------- */
  spotOpen(p: Spot) {
    return this.s.stalls[p.row].level > 0;
  }
  decorCost(id: string) {
    return Math.round((DECOR_BY[id].cost ?? 0) * DECOR_GROWTH ** (this.s.decor.own[id] ?? 0));
  }
  decorOpen(id: string) {
    return DECOR_BY[id].lvl <= this.s.player.lvl;
  }
  /** Сколько таких украшений лежит на складе. */
  decorFree(id: string) {
    return (this.s.decor.own[id] ?? 0) - this.s.decor.items.filter((x) => x.id === id).length;
  }
  cleanSpot(p: Spot) {
    if (this.s.decor.clean[p.id] || !this.spotOpen(p)) return;
    this.s.decor.clean[p.id] = true;
    this.track('clean', 1);
    this.gain({ soda: 2 });
    this.emit({ t: 'clean', spot: p });
  }
  /** Можно ли поставить вещь в точку; skip — номер предмета, который сейчас переносят. */
  fits(id: string, x: number, y: number, skip = -1): Block {
    const d = DECOR_BY[id];
    const no = blockedAt(x, y, d.w, d.w * d.r);
    if (no) return no;
    const { items, clean } = this.s.decor;
    if (JUNK.some((p) => !clean[p.id] && overlap(x, y, d.w, p.x, p.y, p.big ? 112 : 78))) return 'junk';
    if (items.some((q, k) => k !== skip && overlap(x, y, d.w, q.x, q.y, DECOR_BY[q.id].w))) return 'decor';
    return null;
  }
  private decorChanged(before: number) {
    this.recount();
    if (this.rating !== before) this.emit({ t: 'rating', n: this.rating });
    this.notify();
    this.save();
  }
  buyDecor(id: string) {
    const d = DECOR_BY[id];
    if (!d.cost || !this.decorOpen(id) || !this.pay('gems', this.decorCost(id))) return false;
    this.s.decor.own[id] = (this.s.decor.own[id] ?? 0) + 1;
    this.track('decor', 1);
    return true;
  }
  /** Ставит новую вещь (со склада или сразу покупая) либо переносит уже стоящую. */
  putDecor(id: string, x: number, y: number, f: boolean, from = -1) {
    const { items } = this.s.decor;
    if (this.fits(id, x, y, from)) return false;
    if (from < 0 && this.decorFree(id) <= 0 && !this.buyDecor(id)) return false;
    const before = this.rating;
    const item: DecorItem = from < 0 ? { id, x, y } : items[from];
    Object.assign(item, { x: Math.round(x), y: Math.round(y), f });
    if (from < 0) items.push(item);
    this.emit({ t: 'decor', item });
    this.decorChanged(before);
    return true;
  }
  takeDecor(k: number) {
    if (!this.s.decor.items[k]) return;
    const before = this.rating;
    this.s.decor.items.splice(k, 1);
    this.decorChanged(before);
  }
  /** Расставляет всё со склада по свободным лужайкам. */
  autoDecor() {
    const { items, own } = this.s.decor;
    const before = this.rating;
    let n = 0;
    const list = Object.keys(own).filter((id) => DECOR_BY[id]).sort((a, b) => DECOR_BY[b].cozy - DECOR_BY[a].cozy);
    const top = tipY(this.owned()) - 60;
    for (const id of list) {
      while (this.decorFree(id) > 0) {
        let at: [number, number] | null = null;
        for (let q = 0; q < 500 && !at; q++) {
          const x = 40 + Math.random() * 920;
          const y = top + Math.random() * (tipY(0) + 330 - top);
          if (!this.fits(id, x, y)) at = [x, y];
        }
        if (!at) break;
        items.push({ id, x: Math.round(at[0]), y: Math.round(at[1]), f: Math.random() < 0.5 });
        n++;
      }
    }
    if (n) this.decorChanged(before);
    return n;
  }

  /* ---------- дни ---------- */
  dayProgress() {
    const g = this.s.day.goals;
    return g.reduce((a, x) => a + Math.min(1, x.have / x.need), 0) / g.length;
  }
  dayReady() {
    return this.s.day.goals.every((g) => g.have >= g.need);
  }
  private makeGoals(n: number): Goal[] {
    const s = this.s;
    const make: Partial<Record<Counter, number>> = {
      cans: Math.min(130, 14 + 6 * n), served: Math.min(130, 14 + 5 * n), upgrades: Math.min(90, 12 + 3 * n),
      earned: this.minutes(Math.min(9, 3 + n * 0.4)), taps: Math.min(260, 40 + 9 * n), hearts: Math.min(70, 7 + 3 * n),
      vip: Math.min(3, 1 + Math.floor(n / 6)), balloons: Math.min(3, 1 + Math.floor(n / 7)), spins: 1, contracts: Math.min(3, 1 + Math.floor(n / 5)), deals: Math.min(4, 1 + Math.floor(n / 4)),
      chef: Math.min(3, 1 + Math.floor(n / 6)), orders: Math.min(5, 1 + Math.floor(n / 3)),
    };
    if (s.stats.boss > 0) make.boss = Math.min(2, 1 + Math.floor(n / 8));
    const gemNeed = Math.min(30, 6 + n);
    if (s.gems >= gemNeed) make.gemsSpent = gemNeed;
    const lock = this.nextLocked();
    if (lock > 0 && this.unlockCost(lock) < this.minutes(8)) make.unlock = 1;
    const fixed: Record<number, Counter[]> = { 2: ['served', 'orders'], 3: ['spins', 'chef'], 4: ['vip', 'earned'] };
    const pick = [...(fixed[n] ?? [])];
    const last = s.day.goals.map((g) => g.t);
    const pool = (Object.keys(make) as Counter[]).filter((t) => !pick.includes(t) && !last.includes(t));
    while (pick.length < 2) pick.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
    return pick.map((t) => ({ t, need: nice(make[t]!), have: 0 }));
  }
  finishDay() {
    if (!this.dayReady()) return null;
    const n = this.s.day.n;
    const r = this.gain({ min: 0.7, soda: Math.min(50, 8 + n * 2), gems: Math.min(6, 1 + Math.floor(n / 6)) });
    this.lastDay = r;
    this.s.stats.days++;
    const boxes: Reward[] = [
      { gems: 5 }, { gems: 9 }, { soda: 45 }, { hearts: 22 }, { chest: 'gift' }, { chest: 'gift', gems: 4 }, { chest: 'chest' }, { energy: 1, gems: 5 }, { min: 2 },
    ];
    this.s.day = { n: n + 1, goals: this.makeGoals(n + 1), pick: boxes.sort(() => Math.random() - 0.5).slice(0, 3).map((x) => this.resolve(x)) };
    this.emit({ t: 'day', n: n + 1 });
    this.notify();
    this.save();
    return r;
  }
  /** Одна коробка из трёх в конце дня. */
  pickBox(k: number) {
    const r = this.s.day.pick?.[k];
    if (!r) return null;
    this.s.day.pick = null;
    return this.gain(r);
  }

  /* ---------- переезд ---------- */
  canTravel() {
    const c = this.chapter();
    return c.city >= 0 ? c.city > this.s.city : this.owned() === STALLS.length && this.rating >= 3;
  }
  travelStars() {
    return 10 + 3 * this.rating + this.s.stalls.filter((st) => st.level >= 50).length;
  }
  travel() {
    if (!this.canTravel()) return false;
    const s = this.s;
    s.stars += this.travelStars();
    s.city++;
    s.coins = 0;
    s.stats.cityEarned = 0;
    s.contracts = [];
    s.decor.items = [];
    s.decor.clean = {};
    s.stalls.forEach((st, i) => Object.assign(st, { level: i === 0 ? 1 : 0, prog: 0, run: false }));
    this.recount();
    this.startChapter();
    s.day.goals = this.makeGoals(s.day.n);
    this.emit({ t: 'travel' });
    this.notify();
    this.save();
    return true;
  }

  /* ---------- время ---------- */
  startOffline() {
    const sec = Math.min((this.now() - this.s.last) / 1000, this.offlineCap());
    // временные усиления в офлайн-доход не входят
    const { tvUntil, turboUntil } = this.s;
    this.s.tvUntil = this.s.turboUntil = 0;
    const rate = this.autoRate();
    Object.assign(this.s, { tvUntil, turboUntil });
    if (sec > 90 && rate > 0) this.offline = { sec, coins: rate * sec * (0.3 + 0.05 * this.s.home.barn) };
    this.s.last = this.now();
  }
  claimOffline(double: boolean) {
    const o = this.offline;
    if (!o || (double && !this.pay('gems', 8))) return null;
    this.offline = null;
    return this.gain({ coins: o.coins * (double ? 2 : 1) });
  }
  tick(dt: number) {
    const s = this.s;
    s.stats.sec += dt;
    for (let i = 0; i < s.stalls.length; i++) {
      const st = s.stalls[i];
      if (st.level <= 0 || !(st.run || st.chef > 0)) continue;
      st.prog += dt / this.time(i);
      if (st.prog < 1) continue;
      const n = st.chef > 0 ? Math.floor(st.prog) : 1;
      st.prog = st.chef > 0 ? st.prog - n : 0;
      st.run = false;
      const amount = this.income(i) * n;
      this.earn(amount);
      this.track('dish', n, i);
      this.emit({ t: 'sold', i, n, amount });
    }
    this.uiT += dt;
    this.slowT += dt;
    this.saveT += dt;
    if (this.slowT > 0.5) {
      this.slowT = 0;
      this.slow();
    }
    if (this.uiT > 0.1) {
      this.uiT = 0;
      this.notify();
    }
    if (this.saveT > 5) {
      this.saveT = 0;
      this.save();
    }
  }
  private slow() {
    const s = this.s;
    for (const m of MAILS) {
      if (!s.mail.some((x) => x.id === m.id) && m.when(s)) {
        s.mail.unshift({ id: m.id, read: false, got: false });
        this.emit({ t: 'mail' });
      }
    }
    const steps = [
      s.stats.taps >= 3 && s.coins >= this.costOf(0, 1),
      s.stats.upgrades >= 1,
      s.stalls[0].chef > 0,
      s.stats.cans >= 6,
      s.stalls[1].level > 0,
    ];
    while (s.tut < TUT_DONE && (steps[s.tut] || (s.tut > 0 && s.stalls[1].level > 0 && s.stalls[0].chef > 0))) {
      s.tut++;
      if (s.tut === TUT_DONE) {
        this.gain({ gems: 5 });
        this.emit({ t: 'toast', text: 'Держи 5 алмазов! Дальше тебя поведёт сюжет', icon: 'i_gem' });
      }
    }
    if (s.tut < TUT_DONE) return;
    for (const g of s.story.goals) {
      if (g.ok || !this.met(g)) continue;
      g.ok = true;
      this.emit({ t: 'goal', goal: g, story: true });
      this.addXp(XP.task(s.story.ch));
    }
    while (s.deals.length < 5) s.deals.push(this.makeDeal());
    while (s.contracts.length < 3) s.contracts.push(this.makeContract(s.contracts.length + 1));
    const c = this.activeContract();
    if (c && this.now() > c.until && !this.contractDone(c)) {
      this.renewContract(c.id);
      this.emit({ t: 'contract', ok: false });
    }
    if (new Date(this.now()).getHours() < 5) s.stats.night = 1;
  }
}

const inBrowser = typeof window !== 'undefined';
export const game = new Game(inBrowser ? Game.read() : null, inBrowser && Game.hadOld());

/** Подписка компонента на состояние игры (обновляется ~10 раз в секунду). */
export function useGame(): Game {
  useSyncExternalStore(game.subscribe, () => game.version);
  return game;
}
