import { useEffect, useRef, useState } from 'react';
import { game, useGame } from '../game/engine';
import { activeEventAt, leagueFor, miniGameClaimKey } from '../game/competition';
import { fmt } from '../game/format';
import { Bar, Btn, Icon, Modal, Rewards } from './kit';
import { ui } from './store';

const ROUND_SECONDS = 15;

export function CompetitionModal() {
  const g = useGame();
  const profile = g.s.competition;
  const league = leagueFor(profile.rating);
  const nextLeague = leagueFor(profile.rating + 1);
  const nextThreshold = league.max === Number.MAX_SAFE_INTEGER ? league.min + 1000 : league.max + 1;
  const progress = league.max === Number.MAX_SAFE_INTEGER
    ? Math.min(1, (profile.rating - league.min) / 1000)
    : (profile.rating - league.min) / (league.max - league.min + 1);
  const event = activeEventAt(Date.now());
  const [seconds, setSeconds] = useState(ROUND_SECONDS);
  const [score, setScore] = useState(0);
  const scoreRef = useRef(0);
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
    const id = window.setInterval(() => {
      setSeconds((left) => {
        if (left <= 1) {
          window.clearInterval(id);
          setRunning(false);
          const finalScore = scoreRef.current;
          const outcome = game.claimMiniGameResult('ingredient-rush', finalScore);
          setResult({ score: finalScore, reward: outcome });
          return 0;
        }
        return left - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const start = () => {
    scoreRef.current = 0;
    setScore(0);
    setSeconds(ROUND_SECONDS);
    setResult(null);
    setRunning(true);
  };
  const tap = () => {
    if (!running) return;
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
            <Icon n="i_calendar" className="size-8" />
            <div className="min-w-0 flex-1">
              <div className="font-display text-[0.9rem] text-[#71391e]">Событие недели</div>
              <div className="text-[0.82rem] font-bold text-[#9b542b]">{event.name}</div>
            </div>
            <span className="rounded-full bg-[#ffe0a1] px-2 py-1 text-[0.62rem] font-bold text-[#8b4b22]">АКТИВНО</span>
          </div>
          <p className="mt-1 text-[0.75rem] text-[#78543b]">{event.description}</p>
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
          {!running && !playedToday && <Btn block className="w-full py-2" onClick={start}>НАЧАТЬ ИГРУ</Btn>}
          {!running && playedToday && <p className="text-center text-[0.76rem] font-bold text-[#7c6a51]">Новая попытка откроется завтра.</p>}
          {result?.reward && <div className="mt-2 rounded-lg bg-[#f7e4b7] p-2 text-center"><div className="mb-1 text-[0.76rem] font-bold text-[#71391e]">Награда за результат</div><Rewards r={result.reward.reward} /></div>}
        </section>

        <section className="rounded-xl border border-[#c18a56] bg-[#fff9e9] p-3">
          <div className="font-display text-[0.95rem] text-[#71391e]">Кубок сезона</div>
          <p className="mt-1 text-[0.75rem] text-[#78543b]">Набирай рейтинговые очки в испытаниях. В конце месяца личный рейтинг сохранится, а сезонные очки начнутся заново.</p>
          <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[0.65rem] text-[#78543b]">
            <div className="rounded-lg bg-[#f5e5c7] p-2"><b className="block text-[0.9rem]">500</b>10 алмазов</div>
            <div className="rounded-lg bg-[#f5e5c7] p-2"><b className="block text-[0.9rem]">1500</b>сундук</div>
            <div className="rounded-lg bg-[#f5e5c7] p-2"><b className="block text-[0.9rem]">3000</b>королевский сундук</div>
          </div>
          <p className="mt-2 text-[0.62rem] text-[#98785d]">Рейтинг пока локальный — только на этом устройстве. Глобальные таблицы и защита результатов появятся после подключения сервера.</p>
        </section>
      </div>
    </Modal>
  );
}
