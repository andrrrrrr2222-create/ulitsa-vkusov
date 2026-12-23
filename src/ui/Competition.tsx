import { useEffect, useRef, useState } from 'react';
import { game, useGame } from '../game/engine';
import { activeEventAt, leagueFor, miniGameClaimKey, eventWeekKey, LEAGUES, leaguePromotionReward, seasonReward, remainingRoundSeconds } from '../game/competition';
import { fmt } from '../game/format';
import { Bar, Btn, Icon, Modal, Rewards } from './kit';
import { ui } from './store';

const ROUND_SECONDS = 15;
const ROUND_DURATION_MS = ROUND_SECONDS * 1000;


function DailyMemoryGame() {
  const g = useGame();
  const id = 'recipe-memory' as const;
  const key = miniGameClaimKey(id, Date.now());
  const played = g.s.competition.miniGameClaims.includes(key);
  const pattern = ['🍅', '🥕', '🍄'];
  const [show, setShow] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [finalScore, setFinalScore] = useState<number | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setShow(false), 2500);
    return () => window.clearTimeout(timer);
  }, []);
  const choose = (symbol: string) => {
    if (show || done || played) return;
    const next = [...picked, symbol];
    setPicked(next);
    if (next.length === pattern.length) {
      const score = next.reduce((sum, item, index) => sum + (item === pattern[index] ? 333 : 0), 0);
      game.claimMiniGameResult(id, score);
      setFinalScore(score);
      setDone(true);
    }
  };
  return (
    <section className="rounded-xl border border-[#c18a56] bg-[#fff9e9] p-3">
      <div className="font-display text-[0.92rem] text-[#71391e]">Кулинарная память</div>
      <p className="mt-1 text-[0.72rem] text-[#78543b]">{played ? 'Сегодня уже сыграно.' : show ? 'Запомни порядок ингредиентов…' : 'Повтори последовательность, нажимая ингредиенты по порядку.'}</p>
      <div className="my-2 flex justify-center gap-2 text-[1.7rem]">
        {(show ? pattern : ['❔', '❔', '❔']).map((item, index) => <span key={index} className="grid size-10 place-items-center rounded-lg bg-[#f5e5c7]">{item}</span>)}
      </div>
      <div className="flex justify-center gap-2">
        {['🍅', '🥕', '🍄', '🧀'].map((item) => (
          <button key={item} type="button" disabled={show || done || played} onClick={() => choose(item)} className="size-11 rounded-lg border border-[#b67b48] bg-[#ffe9bd] text-[1.45rem] disabled:opacity-40">{item}</button>
        ))}
      </div>
      {done && <p className="mt-2 text-center text-[0.72rem] font-bold text-[#7c6a51]">Результат: {finalScore} очков. Награда начислена!</p>}
    </section>
  );
}

function PerfectRecipeGame() {
  const g = useGame();
  const id = 'perfect-recipe' as const;
  const key = miniGameClaimKey(id, Date.now());
  const played = g.s.competition.miniGameClaims.includes(key);
  const [target] = useState(() => 6 + Math.floor(Math.random() * 9));
  const [value, setValue] = useState(10);
  const [done, setDone] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const confirm = () => {
    if (played || done) return;
    const score = Math.max(0, 1000 - Math.abs(target - value) * 150);
    game.claimMiniGameResult(id, score);
    setRevealed(true);
    setDone(true);
  };
  return (
    <section className="rounded-xl border border-[#c18a56] bg-[#fff9e9] p-3">
      <div className="font-display text-[0.92rem] text-[#71391e]">Идеальный рецепт</div>
      <p className="mt-1 text-[0.72rem] text-[#78543b]">Подбери точное количество специй. Цель спрятана — попробуй угадать!</p>
      <div className="my-2 flex items-center justify-center gap-4">
        <Btn tone="beige" disabled={played || done || value <= 1} className="size-10 p-0 text-xl" onClick={() => setValue((v) => Math.max(1, v - 1))}>−</Btn>
        <span className="min-w-12 text-center font-display text-[1.8rem] text-[#71391e]">{value}</span>
        <Btn tone="beige" disabled={played || done || value >= 20} className="size-10 p-0 text-xl" onClick={() => setValue((v) => Math.min(20, v + 1))}>+</Btn>
      </div>
      {!done && !played && <Btn className="w-full py-2" onClick={confirm}>ЗАФИКСИРОВАТЬ РЕЦЕПТ</Btn>}
      {(done || played) && <p className="text-center text-[0.72rem] font-bold text-[#7c6a51]">{revealed ? `Точный рецепт: ${target}. Твой выбор: ${value}.` : 'Сегодняшняя попытка использована.'}</p>}
    </section>
  );
}

export function CompetitionModal() {
  const g = useGame();
  const profile = g.s.competition;
  const league = leagueFor(profile.rating);
  const nextThreshold = league.max === Number.MAX_SAFE_INTEGER ? league.min + 1000 : league.max + 1;
  const progress = league.max === Number.MAX_SAFE_INTEGER
    ? Math.min(1, (profile.rating - league.min) / 1000)
    : (profile.rating - league.min) / (league.max - league.min + 1);
  const event = activeEventAt(Date.now());
  const eventClaimed = profile.weeklyEventClaims.includes(eventWeekKey(Date.now()));
  const [seconds, setSeconds] = useState(ROUND_SECONDS);
  const [score, setScore] = useState(0);
  const scoreRef = useRef(0);
  const deadlineRef = useRef(0);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ score: number; reward: ReturnType<typeof game.claimMiniGameResult> } | null>(null);
  const todayKey = miniGameClaimKey('ingredient-rush', Date.now());
  const playedToday = profile.miniGameClaims.includes(todayKey);

  useEffect(() => {
    const ended = game.rotateCompetition();
    if (ended) setResult({ score: 0, reward: null });
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setSeconds(remainingRoundSeconds(deadlineRef.current, Date.now())), 200);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!running || seconds > 0) return;
    setRunning(false);
    const finalScore = scoreRef.current;
    const outcome = game.claimMiniGameResult('ingredient-rush', finalScore);
    setResult({ score: finalScore, reward: outcome });
  }, [running, seconds]);

  const start = () => {
    scoreRef.current = 0;
    setScore(0);
    setSeconds(ROUND_SECONDS);
    deadlineRef.current = Date.now() + ROUND_DURATION_MS;
    setResult(null);
    setRunning(true);
  };
  const tap = () => {
    if (!running || remainingRoundSeconds(deadlineRef.current, Date.now()) === 0) {
      setSeconds(0);
      return;
    }
    scoreRef.current = Math.min(1000, scoreRef.current + 35 + Math.floor(Math.random() * 16));
    setScore(scoreRef.current);
  };

  return (
    <Modal title="Кубки и события" icon="i_star" onClose={ui.close}>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-3">
        <section className="rounded-xl border-2 border-[#a35c32] bg-gradient-to-br from-[#fff1bd] to-[#f8c56d] p-3 text-center">
          <div className="text-[0.72rem] font-bold uppercase tracking-wider text-[#92502b]">Твой личный рейтинг</div>
          <div className="mt-1 font-display text-[2rem] leading-none text-[#5e2811]">{fmt(profile.rating)}</div>
          <div className="mt-1 font-display text-[1rem] text-[#7c2412]">{league.name} лига</div>
          <Bar p={progress} className="mt-2 h-3" />
          <div className="mt-1 flex justify-between text-[0.68rem] text-[#754426]">
            <span>{league.min} очков</span>
            <span>{nextThreshold} — следующая лига</span>
          </div>
          <div className="mt-2 flex justify-center gap-4 text-[0.75rem] text-[#754426]">
            <span>Сезон: <b>{profile.seasonPoints}</b></span>
            <span>Победы: <b>{profile.wins}/{profile.played}</b></span>
          </div>
        </section>

        <section className="rounded-xl border border-[#c18a56] bg-[#fff9e9] p-3">
          <div className="flex items-center gap-2">
            <Icon n="i_notes" className="size-8" />
            <div className="min-w-0 flex-1">
              <div className="font-display text-[0.9rem] text-[#71391e]">Событие недели</div>
              <div className="text-[0.82rem] font-bold text-[#9b542b]">{event.name}</div>
            </div>
            <span className="rounded-full bg-[#ffe0a1] px-2 py-1 text-[0.62rem] font-bold text-[#8b4b22]">АКТИВНО</span>
          </div>
          <p className="mt-1 text-[0.75rem] text-[#78543b]">{event.description}</p>
          <p className="mt-1 text-[0.68rem] font-bold text-[#9b542b]">{eventClaimed ? "Награда события получена на этой неделе ✓" : "Сыграй любую мини-игру на этой неделе: бонус 💎 2 и 🥤 10."}</p>
        </section>

        <section className="rounded-xl border border-[#c18a56] bg-[#fff9e9] p-3">
          <div className="flex items-center justify-between">
            <div className="font-display text-[0.95rem] text-[#71391e]">Мини-игра: Ловец ингредиентов</div>
            <span className="text-[0.72rem] font-bold text-[#a65a2c]">{running ? `${seconds} сек.` : playedToday ? 'Сыграно сегодня' : '15 секунд'}</span>
          </div>
          <p className="mt-1 text-[0.75rem] text-[#78543b]">Нажимай на большую кнопку как можно быстрее. Чем больше соберёшь ингредиентов, тем ценнее награда.</p>
          <div className="my-3 flex items-center justify-center gap-4">
            <div className="text-center">
              <div className="font-display text-[1.65rem] leading-none text-[#71391e]">{score}</div>
              <div className="text-[0.62rem] uppercase text-[#9b6b4a]">очки</div>
            </div>
            <Btn tone="orange" disabled={!running} className="size-[5.4rem] rounded-full p-0 text-[1.5rem]" onClick={tap}>
              <Icon n="i_soda" className="size-12" />
            </Btn>
            <div className="text-center">
              <div className="font-display text-[1.65rem] leading-none text-[#71391e]">{seconds}</div>
              <div className="text-[0.62rem] uppercase text-[#9b6b4a]">секунд</div>
            </div>
          </div>
          {!running && !playedToday && <Btn className="w-full py-2" onClick={start}>НАЧАТЬ ИГРУ</Btn>}
          {!running && playedToday && <p className="text-center text-[0.76rem] font-bold text-[#7c6a51]">Новая попытка откроется завтра.</p>}
          {result?.reward && <div className="mt-2 rounded-lg bg-[#f7e4b7] p-2 text-center"><div className="mb-1 text-[0.76rem] font-bold text-[#71391e]">Награда за результат</div><Rewards r={result.reward.reward} />{result.reward.eventReward && <div className="mt-1 text-[0.7rem] font-bold text-[#8b4b22]">Бонус события недели: 💎 2 · 🥤 10</div>}</div>}
        </section>

        <DailyMemoryGame />
        <PerfectRecipeGame />

        <section className="rounded-xl border border-[#c18a56] bg-[#fff9e9] p-3">
          <div className="font-display text-[0.95rem] text-[#71391e]">Кубок лиг</div>
          <p className="mt-1 text-[0.72rem] text-[#78543b]">За первое достижение каждой новой лиги выдаётся разовая награда. Уже полученные награды сохраняются в профиле.</p>
          <div className="mt-2 flex flex-col gap-1">
            {LEAGUES.map((item) => {
              const reached = profile.rating >= item.min;
              const claimed = profile.claimedLeagueIds.includes(item.id);
              const reward = leaguePromotionReward(item.id);
              return <div key={item.id} className={`flex items-center justify-between rounded-lg px-2 py-1.5 ${item.id === league.id ? 'bg-[#f3d28d]' : 'bg-[#f5e5c7]'}`}>
                <div className="min-w-0">
                  <div className="text-[0.74rem] font-bold text-[#71391e]">{item.name}</div>
                  <div className="text-[0.62rem] text-[#98785d]">{item.min.toLocaleString('ru-RU')}+ рейтинга</div>
                </div>
                <div className="text-right text-[0.68rem] font-bold text-[#8b4b22]">
                  {item.id === 'bronze' ? 'Старт' : reached && claimed ? 'Получено ✓' : `💎 ${reward.gems} · 🥤 ${reward.soda}`}
                </div>
              </div>;
            })}
          </div>
        </section>

        <section className="rounded-xl border border-[#c18a56] bg-[#fff9e9] p-3">
          <div className="font-display text-[0.95rem] text-[#71391e]">Кубок сезона</div>
          <p className="mt-1 text-[0.75rem] text-[#78543b]">Набирай рейтинговые очки в испытаниях. В конце месяца личный рейтинг сохранится, а сезонные очки начнутся заново.</p>
          <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[0.65rem] text-[#78543b]">
            <div className="rounded-lg bg-[#f5e5c7] p-2"><b className="block text-[0.9rem]">500</b>💎 {seasonReward(500).gems} · 🥤 {seasonReward(500).soda}</div>
            <div className="rounded-lg bg-[#f5e5c7] p-2"><b className="block text-[0.9rem]">1500</b>💎 {seasonReward(1500).gems} · сундук</div>
            <div className="rounded-lg bg-[#f5e5c7] p-2"><b className="block text-[0.9rem]">3000</b>💎 {seasonReward(3000).gems} · королевский сундук</div>
          </div>
          <p className="mt-2 text-[0.62rem] text-[#98785d]">Рейтинг пока локальный — только на этом устройстве. Глобальные таблицы и защита результатов появятся после подключения сервера.</p>
        </section>
      </div>
    </Modal>
  );
}
