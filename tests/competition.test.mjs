import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/game/competition.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2022 },
}).outputText;
const rules = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('league thresholds are stable and never mix with player XP', () => {
  assert.equal(rules.leagueFor(0).id, 'bronze');
  assert.equal(rules.leagueFor(999).id, 'bronze');
  assert.equal(rules.leagueFor(1000).id, 'silver');
  assert.equal(rules.leagueFor(2000).id, 'gold');
  assert.equal(rules.leagueFor(3500).id, 'platinum');
  assert.equal(rules.leagueFor(5500).id, 'diamond');
  assert.equal(rules.leagueFor(8000).id, 'royal');
});

test('monthly season identifiers use UTC and roll over at month boundary', () => {
  assert.equal(rules.seasonIdAt(Date.UTC(2026, 0, 31, 23, 59)), '2026-01');
  assert.equal(rules.seasonIdAt(Date.UTC(2026, 1, 1)), '2026-02');
});

test('competition results are clamped and duplicate result IDs are ignored', () => {
  const profile = rules.createCompetitionProfile(Date.UTC(2026, 0, 1));
  const first = rules.applyCompetitionResult(profile, { resultId: 'match-1', delta: 999, won: true, playedAt: 10 });
  assert.equal(first.applied, true);
  assert.equal(first.delta, 60);
  assert.equal(first.profile.rating, 60);
  const duplicate = rules.applyCompetitionResult(first.profile, { resultId: 'match-1', delta: 40, won: true, playedAt: 20 });
  assert.equal(duplicate.applied, false);
  assert.equal(duplicate.profile.rating, 60);
  const loss = rules.applyCompetitionResult(first.profile, { resultId: 'match-2', delta: -999, won: false, playedAt: 30 });
  assert.equal(loss.delta, -40);
  assert.equal(loss.profile.rating, 20);
});

test('season rewards are tiered and a season can only be claimed once', () => {
  assert.equal(rules.seasonReward(0).gems, 3);
  assert.equal(rules.seasonReward(500).gems, 10);
  assert.equal(rules.seasonReward(1500).chest, 'chest');
  assert.equal(rules.seasonReward(3000).chest, 'royal');
  const profile = rules.createCompetitionProfile(0);
  const once = rules.claimSeasonReward(profile, '2026-01');
  const twice = rules.claimSeasonReward(once.profile, '2026-01');
  assert.equal(once.claimed, true);
  assert.equal(twice.claimed, false);
});

test('season rotation preserves lifetime rating and resets only seasonal progress', () => {
  const profile = { ...rules.createCompetitionProfile(Date.UTC(2026, 0, 1)), rating: 2345, seasonPoints: 900 };
  const rotated = rules.rotateSeason(profile, Date.UTC(2026, 1, 1));
  assert.equal(rotated.endedSeasonId, '2026-01');
  assert.equal(rotated.profile.rating, 2345);
  assert.equal(rotated.profile.seasonPoints, 0);
  assert.equal(rotated.reward.gems, 10);
});

test('weekly events are deterministic for the same UTC week', () => {
  const a = rules.activeEventAt(Date.UTC(2026, 2, 2));
  const b = rules.activeEventAt(Date.UTC(2026, 2, 7));
  assert.equal(a.id, b.id);
});

test('round timer uses an absolute deadline and cannot extend in a background tab', () => {
  assert.equal(rules.remainingRoundSeconds(15_000, 0), 15);
  assert.equal(rules.remainingRoundSeconds(15_000, 14_001), 1);
  assert.equal(rules.remainingRoundSeconds(15_000, 15_000), 0);
  assert.equal(rules.remainingRoundSeconds(15_000, 20_000), 0);
  assert.equal(rules.remainingRoundSeconds(Number.NaN, 0), 0);
});

test('mini-game scores and rewards are bounded', () => {
  assert.equal(rules.normalizeMiniGameScore('ingredient-rush', 99999), 1000);
  assert.equal(rules.normalizeMiniGameScore('ingredient-rush', -5), 0);
  assert.equal(rules.normalizeMiniGameScore('recipe-memory', Number.NaN), 0);
  assert.equal(rules.miniGameReward(950).gems, 3);
  assert.equal(rules.miniGameReward(700).gems, 2);
  assert.equal(rules.miniGameReward(400).gems, 1);
});

test('mini-game reward can be claimed once per UTC day and mode', () => {
  const profile = rules.createCompetitionProfile(0);
  const id = 'ingredient-rush';
  const first = rules.claimMiniGame(profile, id, Date.UTC(2026, 0, 1, 10));
  const duplicate = rules.claimMiniGame(first.profile, id, Date.UTC(2026, 0, 1, 20));
  const nextDay = rules.claimMiniGame(first.profile, id, Date.UTC(2026, 0, 2, 0));
  assert.equal(first.claimed, true);
  assert.equal(duplicate.claimed, false);
  assert.equal(nextDay.claimed, true);
});

test('ranked duel grade points are separate from XP progression', () => {
  assert.equal(rules.ratingDeltaForGrade('S', true), 35);
  assert.equal(rules.ratingDeltaForGrade('A', true), 25);
  assert.equal(rules.ratingDeltaForGrade('B', true), 15);
  assert.equal(rules.ratingDeltaForGrade('C', true), 8);
  assert.equal(rules.ratingDeltaForGrade('S', false), -12);
});

test('legacy or malformed competition save data is normalized safely', () => {
  const clean = rules.normalizeCompetitionProfile({
    rating: -50,
    seasonPoints: Number.NaN,
    seasonId: 'broken',
    played: 4.8,
    recentResultIds: ['ok', 12, ''],
    miniGameClaims: ['2026-01-01:ingredient-rush', null],
  }, Date.UTC(2026, 0, 1));
  assert.equal(clean.rating, 0);
  assert.equal(clean.seasonPoints, 0);
  assert.equal(clean.seasonId, '2026-01');
  assert.equal(clean.played, 4);
  assert.deepEqual(clean.recentResultIds, ['ok']);
  assert.deepEqual(clean.miniGameClaims, ['2026-01-01:ingredient-rush']);
});

test('league promotion milestones unlock once and persist', () => {
  const profile = { ...rules.createCompetitionProfile(Date.UTC(2026, 0, 1)), rating: 980 };
  const first = rules.applyCompetitionResult(profile, { resultId: 'promotion-1', delta: 30, won: true, playedAt: 1 });
  assert.deepEqual(first.unlockedLeagueIds, ['silver']);
  assert.deepEqual(first.profile.claimedLeagueIds, ['silver']);
  const next = rules.applyCompetitionResult({ ...first.profile, rating: 1990 }, { resultId: 'promotion-2', delta: 30, won: true, playedAt: 2 });
  assert.deepEqual(next.unlockedLeagueIds, ['gold']);
  assert.deepEqual(next.profile.claimedLeagueIds, ['silver', 'gold']);
  assert.equal(rules.leaguePromotionReward('gold').gems, 10);
});

test('weekly event bonus is claimable only once per UTC week', () => {
  const profile = rules.createCompetitionProfile(0);
  const first = rules.claimWeeklyEvent(profile, Date.UTC(2026, 0, 5, 10));
  const duplicate = rules.claimWeeklyEvent(first.profile, Date.UTC(2026, 0, 10, 10));
  const nextWeek = rules.claimWeeklyEvent(first.profile, Date.UTC(2026, 0, 12, 0));
  assert.equal(first.claimed, true);
  assert.equal(duplicate.claimed, false);
  assert.equal(nextWeek.claimed, true);
});

test('season identifiers with valid month values survive normalization', () => {
  const valid = rules.normalizeCompetitionProfile({ seasonId: '2026-12' }, Date.UTC(2027, 0, 1));
  const invalid = rules.normalizeCompetitionProfile({ seasonId: 'not-a-month' }, Date.UTC(2027, 0, 1));
  const invalidMonth = rules.normalizeCompetitionProfile({ seasonId: '2026-99' }, Date.UTC(2027, 0, 1));
  const zeroMonth = rules.normalizeCompetitionProfile({ seasonId: '2026-00' }, Date.UTC(2027, 0, 1));
  assert.equal(valid.seasonId, '2026-12');
  assert.equal(invalid.seasonId, '2027-01');
  assert.equal(invalidMonth.seasonId, '2027-01');
  assert.equal(zeroMonth.seasonId, '2027-01');
});
