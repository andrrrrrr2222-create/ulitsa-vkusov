/**
 * Локальная соревновательная прогрессия.
 *
 * Важно: этот модуль хранит только личный прогресс устройства. Он не является
 * источником глобального рейтинга. Для онлайна операции записи должны быть
 * перенесены на сервер, который проверяет результат и дедуплицирует resultId.
 */
export const COMPETITION_SCHEMA = 1;

export const LEAGUES = [
  { id: 'bronze', name: 'Бронзовая', min: 0, max: 999 },
  { id: 'silver', name: 'Серебряная', min: 1000, max: 1999 },
  { id: 'gold', name: 'Золотая', min: 2000, max: 3499 },
  { id: 'platinum', name: 'Платиновая', min: 3500, max: 5499 },
  { id: 'diamond', name: 'Алмазная', min: 5500, max: 7999 },
  { id: 'royal', name: 'Королевская', min: 8000, max: Number.MAX_SAFE_INTEGER },
] as const;

export type LeagueId = typeof LEAGUES[number]['id'];
export interface CompetitionProfile {
  schema: number;
  rating: number;
  seasonPoints: number;
  seasonId: string;
  seasonBest: number;
  played: number;
  wins: number;
  lastResultAt: number;
  /** Ограниченный журнал для защиты от повторного начисления одного результата. */
  recentResultIds: string[];
  claimedSeasonIds: string[];
  claimedLeagueIds: LeagueId[];
  miniGameClaims: string[];
  weeklyEventClaims: string[];
}

export interface CompetitionResult {
  resultId: string;
  delta: number;
  won: boolean;
  playedAt: number;
}

export const STARTING_RATING = 0;
export const MAX_RESULT_DELTA = 60;
export const MIN_RESULT_DELTA = -40;
export const RESULT_DEDUPE_LIMIT = 100;
export const CLAIMED_SEASONS_LIMIT = 24;

export function leagueFor(rating: number) {
  const points = Number.isFinite(rating) ? Math.max(0, Math.floor(rating)) : 0;
  return [...LEAGUES].reverse().find((league) => points >= league.min) ?? LEAGUES[0];
}

/** Сезон длится календарный месяц UTC: одинаковый идентификатор на всех устройствах. */
export function seasonIdAt(timestamp: number): string {
  const date = new Date(Number.isFinite(timestamp) ? timestamp : 0);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function createCompetitionProfile(now = Date.now()): CompetitionProfile {
  return {
    schema: COMPETITION_SCHEMA,
    rating: STARTING_RATING,
    seasonPoints: 0,
    seasonId: seasonIdAt(now),
    seasonBest: 0,
    played: 0,
    wins: 0,
    lastResultAt: 0,
    recentResultIds: [],
    claimedSeasonIds: [],
    claimedLeagueIds: [],
    miniGameClaims: [],
    weeklyEventClaims: [],
  };
}

export function normalizeCompetitionProfile(raw: unknown, now = Date.now()): CompetitionProfile {
  const base = createCompetitionProfile(now);
  if (!raw || typeof raw !== 'object') return base;
  const value = raw as Partial<CompetitionProfile>;
  const safeInt = (n: unknown, fallback = 0) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
  const recent = Array.isArray(value.recentResultIds)
    ? value.recentResultIds.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(-RESULT_DEDUPE_LIMIT)
    : [];
  const claimed = Array.isArray(value.claimedSeasonIds)
    ? value.claimedSeasonIds.filter((x): x is string => typeof x === 'string').slice(-CLAIMED_SEASONS_LIMIT)
    : [];
  const claimedLeagueIds = Array.isArray(value.claimedLeagueIds)
    ? value.claimedLeagueIds.filter((x): x is LeagueId => LEAGUES.some((league) => league.id === x)).slice(-LEAGUES.length)
    : [];
  const miniGameClaims = Array.isArray(value.miniGameClaims)
    ? value.miniGameClaims.filter((x): x is string => typeof x === 'string').slice(-90)
    : [];
  const weeklyEventClaims = Array.isArray(value.weeklyEventClaims)
    ? value.weeklyEventClaims.filter((x): x is string => typeof x === 'string').slice(-16)
    : [];
  const seasonId = typeof value.seasonId === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value.seasonId)
    ? value.seasonId : base.seasonId;
  return {
    schema: COMPETITION_SCHEMA,
    rating: safeInt(value.rating),
    seasonPoints: safeInt(value.seasonPoints),
    seasonId,
    seasonBest: safeInt(value.seasonBest),
    played: safeInt(value.played),
    wins: safeInt(value.wins),
    lastResultAt: safeInt(value.lastResultAt),
    recentResultIds: recent,
    claimedSeasonIds: claimed,
    claimedLeagueIds,
    miniGameClaims,
    weeklyEventClaims,
  };
}


export function leaguePromotionReward(id: LeagueId) {
  const rewards: Record<LeagueId, { gems: number; soda: number }> = {
    bronze: { gems: 0, soda: 0 },
    silver: { gems: 5, soda: 20 },
    gold: { gems: 10, soda: 35 },
    platinum: { gems: 15, soda: 50 },
    diamond: { gems: 25, soda: 75 },
    royal: { gems: 40, soda: 120 },
  };
  return rewards[id];
}

export function ratingDeltaForGrade(grade: 'S' | 'A' | 'B' | 'C', won: boolean): number {
  if (!won) return -12;
  return ({ S: 35, A: 25, B: 15, C: 8 })[grade];
}

export function applyCompetitionResult(
  profile: CompetitionProfile,
  result: CompetitionResult,
): { profile: CompetitionProfile; applied: boolean; delta: number; unlockedLeagueIds: LeagueId[] } {
  const id = typeof result.resultId === 'string' ? result.resultId.trim() : '';
  if (!id || profile.recentResultIds.includes(id)) return { profile, applied: false, delta: 0, unlockedLeagueIds: [] };
  const rawDelta = Number.isFinite(result.delta) ? Math.trunc(result.delta) : 0;
  const delta = Math.max(MIN_RESULT_DELTA, Math.min(MAX_RESULT_DELTA, rawDelta));
  const playedAt = Number.isFinite(result.playedAt) ? Math.max(0, Math.floor(result.playedAt)) : 0;
  const rating = Math.max(0, profile.rating + delta);
  const unlockedLeagueIds = LEAGUES.slice(1)
    .filter((league) => profile.rating < league.min && rating >= league.min && !profile.claimedLeagueIds.includes(league.id))
    .map((league) => league.id);
  const next: CompetitionProfile = {
    ...profile,
    rating,
    claimedLeagueIds: [...profile.claimedLeagueIds, ...unlockedLeagueIds].slice(-LEAGUES.length),
    seasonPoints: Math.max(0, profile.seasonPoints + delta),
    seasonBest: Math.max(profile.seasonBest, Math.max(0, profile.seasonPoints + delta)),
    played: profile.played + 1,
    wins: profile.wins + (result.won ? 1 : 0),
    lastResultAt: playedAt,
    recentResultIds: [...profile.recentResultIds, id].slice(-RESULT_DEDUPE_LIMIT),
  };
  return { profile: next, applied: true, delta, unlockedLeagueIds };
}

export function seasonReward(seasonPoints: number) {
  const points = Math.max(0, Math.floor(Number.isFinite(seasonPoints) ? seasonPoints : 0));
  if (points >= 3000) return { gems: 35, soda: 120, chest: 'royal' as const, title: 'Чемпион сезона' };
  if (points >= 1500) return { gems: 20, soda: 80, chest: 'chest' as const, title: 'Мастер сезона' };
  if (points >= 500) return { gems: 10, soda: 40, title: 'Участник сезона' };
  return { gems: 3, soda: 15, title: 'Новичок сезона' };
}

export function rotateSeason(profile: CompetitionProfile, now = Date.now()) {
  const nextId = seasonIdAt(now);
  if (profile.seasonId === nextId) return { profile, endedSeasonId: null as string | null, reward: null };
  const endedSeasonId = profile.seasonId;
  const reward = seasonReward(profile.seasonPoints);
  return {
    profile: { ...profile, seasonId: nextId, seasonPoints: 0, seasonBest: 0 },
    endedSeasonId,
    reward,
  };
}

export function claimSeasonReward(profile: CompetitionProfile, endedSeasonId: string) {
  if (!endedSeasonId || profile.claimedSeasonIds.includes(endedSeasonId)) {
    return { profile, claimed: false };
  }
  return {
    profile: {
      ...profile,
      claimedSeasonIds: [...profile.claimedSeasonIds, endedSeasonId].slice(-CLAIMED_SEASONS_LIMIT),
    },
    claimed: true,
  };
}

/** Стабильная ротация тематических событий по неделям UTC. */
export const EVENTS = [
  { id: 'street-food', name: 'Фестиваль уличной еды', description: 'Больше очков за разнообразие блюд.' },
  { id: 'night-market', name: 'Ночной рынок', description: 'Испытания на скорость и серию.' },
  { id: 'chef-duel', name: 'Кубок шеф-поваров', description: 'Соревнование результатов дуэлей.' },
  { id: 'golden-weekend', name: 'Золотой уикенд', description: 'Дополнительные задания на заработок.' },
] as const;

export function activeEventAt(timestamp: number) {
  const date = new Date(Number.isFinite(timestamp) ? timestamp : 0);
  const day = (date.getUTCDay() + 6) % 7;
  const monday = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day);
  const week = Math.floor(monday / 604800000);
  return EVENTS[((week % EVENTS.length) + EVENTS.length) % EVENTS.length];
}

/** Лимиты результатов мини-игр — локальная защита от случайных/аномальных значений. */
export const MINI_GAMES = [
  { id: 'ingredient-rush', name: 'Ловец ингредиентов', durationSec: 15, maxScore: 1000 },
  { id: 'recipe-memory', name: 'Кулинарная память', durationSec: 45, maxScore: 1000 },
  { id: 'perfect-recipe', name: 'Идеальный рецепт', durationSec: 40, maxScore: 1000 },
] as const;
export type MiniGameId = typeof MINI_GAMES[number]['id'];

export function remainingRoundSeconds(deadline: number, now: number) {
  if (!Number.isFinite(deadline) || !Number.isFinite(now)) return 0;
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function normalizeMiniGameScore(id: MiniGameId, score: number) {
  const game = MINI_GAMES.find((item) => item.id === id);
  if (!game || !Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(game.maxScore, Math.floor(score)));
}

export function miniGameReward(score: number) {
  const value = Math.max(0, Math.min(1000, Math.floor(Number.isFinite(score) ? score : 0)));
  if (value >= 900) return { gems: 3, soda: 12 };
  if (value >= 650) return { gems: 2, soda: 8 };
  if (value >= 350) return { gems: 1, soda: 5 };
  return { soda: 2 };
}

export function miniGameClaimKey(id: MiniGameId, now: number) {
  const date = new Date(Number.isFinite(now) ? now : 0);
  const day = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  return `${day}:${id}`;
}

export function claimMiniGame(profile: CompetitionProfile, id: MiniGameId, now: number) {
  const key = miniGameClaimKey(id, now);
  if (profile.miniGameClaims.includes(key)) return { profile, claimed: false };
  return {
    profile: { ...profile, miniGameClaims: [...profile.miniGameClaims, key].slice(-90) },
    claimed: true,
  };
}

export function eventWeekKey(timestamp: number) {
  const date = new Date(Number.isFinite(timestamp) ? timestamp : 0);
  const day = (date.getUTCDay() + 6) % 7;
  const monday = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day);
  return String(Math.floor(monday / 604800000));
}

export function claimWeeklyEvent(profile: CompetitionProfile, now: number) {
  const key = eventWeekKey(now);
  if (profile.weeklyEventClaims.includes(key)) return { profile, claimed: false };
  return {
    profile: { ...profile, weeklyEventClaims: [...profile.weeklyEventClaims, key].slice(-16) },
    claimed: true,
  };
}
