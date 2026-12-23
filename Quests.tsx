import { useState, type ReactNode } from 'react';
import { sfx } from '../game/audio';
import { GOAL_INFO, cityOf, goalIcon, goalText, type Goal } from '../game/config';
import { BOSSES, BOSS_BY, ENERGY_MAX, MEDALS, MEDAL_TOTAL, medalReward } from '../game/content';
import { DEALS_PER_CHEST, useGame } from '../game/engine';
import { clock, short } from '../game/format';
import { RANK_COLOR, XP } from '../game/player';
import { CAST, CHAPTERS } from '../game/story';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { Bar, Btn, Face, Icon, Medal, Modal, Price, Rewards, StarRow, Tabs, flyFrom } from './kit';
import { continueStory } from './Story';
import { ui } from './store';

const Head = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cn('font-display text-[0.86rem] uppercase leading-tight text-[#7c2412]', className)}>{children}</p>
);
const Check = () => (
  <svg viewBox="0 0 24 24" className="size-7 shrink-0"><circle cx="12" cy="12" r="11" fill="#74c630" stroke="#2f5f14" strokeWidth="1.6" /><path d="M6.5 12.5l3.8 3.8 7.4-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/* ---------------- Сюжет ---------------- */
function StoryGoal({ goal, xp }: { goal: Goal; xp: number }) {
  const g = useGame();
  const have = g.have(goal);
  const done = g.met(goal);
  return (
    <div className={cn('card flex items-center gap-2.5 p-2 pb-3', done && 'hot')}>
      <Icon n={goalIcon(goal)} className="size-10 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-[0.94rem] leading-tight">{goalText(goal)}</p>
        {!done && (
          <>
            <p className="text-[0.74rem] leading-tight text-ink-soft">{GOAL_INFO[goal.t].tip}</p>
            {goal.need > 1 && goal.t !== 'pay' && (
              <Bar p={have / goal.need} className="mt-1 h-[0.92rem]"><span className="ol font-display text-[0.6rem] leading-none">{short(have)} / {short(goal.need)}</span></Bar>
            )}
          </>
        )}
      </div>
      {done ? <Check /> : goal.t === 'pay' ? (
        <Btn tone={g.s.coins >= goal.need ? 'green' : 'grey'} onClick={() => { if (g.payStory()) sfx('buy'); }}><span className="ol text-[0.86rem]">ВНЕСТИ</span></Btn>
      ) : <span className="flex shrink-0 items-center gap-0.5 font-display text-[0.82rem]"><Icon n="xp" className="size-5" />{xp}</span>}
    </div>
  );
}

function StoryTab() {
  const g = useGame();
  const c = g.storyHere();
  const n = g.s.story.ch;
  if (!c) {
    const next = g.chapter();
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <Icon n="i_travel" className="animate-bob size-28" />
        <p className="px-3 text-[1rem] leading-snug">Продолжение истории ждёт в городе «{cityOf(next.city).name}».</p>
        <Btn className="glint px-8" onClick={() => ui.open('travel')}><span className="ol text-[1.1rem]">НОВЫЙ ГОРОД</span></Btn>
      </div>
    );
  }
  const ready = g.storyReady();
  const goals = g.s.story.goals;
  const done = goals.filter((q) => g.met(q)).length;
  const fight = ready && c.boss && !g.s.story.won;
  const extra = n >= CHAPTERS.length;
  return (
    <div className="flex flex-col gap-2">
      <div className="card flex items-center gap-3 p-2.5 pb-3.5">
        <Face k={CAST[c.who].k} className="size-[4.3rem]" />
        <div className="min-w-0 flex-1">
          <p className="text-[0.76rem] leading-tight text-ink-soft">{extra ? `Новые истории улицы, часть ${n - CHAPTERS.length + 1}` : `${cityOf(c.city).name}, глава ${n + 1} из ${CHAPTERS.length}`}</p>
          <p className="font-display text-[1.12rem] leading-tight text-[#7c2412]">«{c.title}»</p>
          <button type="button" className="mt-1 text-[0.8rem] text-[#2473a8] underline underline-offset-2" onClick={() => ui.talk(c.intro)}>Перечитать начало</button>
        </div>
        {c.boss && (
          <div className="text-center">
            <Face k={BOSS_BY[c.boss].k} dark={!g.s.story.won && !g.s.boss.wins[c.boss]} className="mx-auto size-[3.1rem]" />
            <span className="text-[0.66rem] text-ink-soft">босс главы</span>
          </div>
        )}
      </div>
      {goals.map((q, k) => <StoryGoal key={k} goal={q} xp={XP.task(n)} />)}
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[0.84rem] text-ink-soft">За главу</span>
        <Rewards r={{ ...c.reward, xp: XP.chapter(n) }} className="justify-end" />
      </div>
      <Btn disabled={!ready} tone={fight ? 'red' : 'green'} className={cn('sticky bottom-0 z-10 py-2.5', ready && 'glint')} onClick={continueStory}>
        <span className="ol text-[1.15rem]">{!ready ? `ВЫПОЛНЕНО ${done} ИЗ ${goals.length}` : fight ? 'НА ДУЭЛЬ!' : 'ЧТО БЫЛО ДАЛЬШЕ?'}</span>
      </Btn>
      {n > 0 && (
        <div className="mt-1">
          <Head className="mb-1.5">Пройденные главы</Head>
          <div className="flex flex-wrap gap-1.5">
            {CHAPTERS.slice(0, n).map((x, k) => (
              <button key={k} type="button" title={x.title} aria-label={`Перечитать: ${x.title}`} onClick={() => ui.talk([...x.intro, ...(x.pre ?? []), ...x.outro])}>
                <Face k={CAST[x.who].k} className="size-[2.75rem]" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Дела ---------------- */
const TIER = [
  { name: 'Обычное', color: '#7fae3c' },
  { name: 'Важное', color: '#3a93d8' },
  { name: 'Большое: две задачи', color: '#d8641a' },
];

function DealsTab() {
  const g = useGame();
  const { deals, dealsDone } = g.s;
  const step = dealsDone % DEALS_PER_CHEST;
  return (
    <div className="flex flex-col gap-2">
      <div className="card flex items-center gap-2 p-2.5 pb-3.5">
        <Icon n="d_chest" className="size-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <Head>Каждое пятое дело приносит сундук</Head>
          <Bar p={step / DEALS_PER_CHEST} tone="gold2" className="mt-1 h-[1rem]"><span className="ol font-display text-[0.66rem] leading-none">{step} / {DEALS_PER_CHEST}</span></Bar>
        </div>
      </div>
      {!deals.length && <p className="py-8 text-center text-[0.95rem] text-ink-soft">Дела появятся сразу после обучения.</p>}
      {deals.map((d) => {
        const done = g.dealDone(d);
        const t = TIER[d.tier - 1];
        return (
          <div key={d.id} className={cn('card animate-pop relative flex items-center gap-2.5 p-2 pb-3', done && 'hot')}>
            <div className="min-w-0 flex-1">
              <span className="font-display text-[0.62rem] uppercase leading-none" style={{ color: t.color }}>{t.name}</span>
              {d.goals.map((q, k) => (
                <div key={k} className="mt-0.5 flex items-center gap-2">
                  <Icon n={goalIcon(q)} className="size-9 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.88rem] leading-[1.1]">{goalText(q)}</p>
                    <Bar p={q.have / q.need} className="mt-0.5 h-[0.9rem]"><span className="ol font-display text-[0.6rem] leading-none">{short(q.have)} / {short(q.need)}</span></Bar>
                  </div>
                </div>
              ))}
            </div>
            {done ? (
              <Btn className="glint w-[6rem] flex-col gap-0.5 px-1" onClick={(e) => {
                const r = g.claimDeal(d.id);
                if (!r) return;
                flyFrom(e, r.r);
                if (r.bonus) ui.toast('Пятое дело! Сундук ждёт на улице', 'd_chest');
              }}>
                <Rewards r={d.reward} className="justify-center gap-x-1" />
                <span className="ol text-[0.72rem] leading-none">ЗАБРАТЬ</span>
              </Btn>
            ) : (
              <div className="flex w-[6rem] flex-col items-center gap-1">
                <Rewards r={d.reward} className="justify-center gap-x-1" />
                <button type="button" onClick={() => { if (g.swapDeal(d.id)) sfx('whoosh'); }} className="flex items-center gap-0.5 rounded-full border-[0.08rem] border-[#c99a68] bg-white/70 px-2 py-0.5 text-[0.68rem] text-ink-soft">
                  Заменить <Icon n="i_soda" className="size-3.5" />6
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Боссы ---------------- */
function BossTab() {
  const g = useGame();
  const energy = g.energy();
  const { boss } = g.s;
  return (
    <div className="flex flex-col gap-2">
      <div className="card flex items-center justify-between gap-2 p-2.5 pb-3.5">
        <div>
          <Head>Силы на реванш</Head>
          <span className="mt-1 flex items-center">
            {Array.from({ length: Math.max(ENERGY_MAX, energy) }, (_, k) => <Icon key={k} n="i_bolt" className={cn('size-6', k >= energy && 'opacity-25 grayscale')} />)}
            {boss.at > 0 && <span className="ml-1.5 text-[0.76rem] text-ink-soft">+1 через {clock(g.left(boss.at))}</span>}
          </span>
        </div>
        <div className="text-right"><span className="text-[0.76rem] text-ink-soft">Сила кухни</span><p className="font-display text-[1.4rem] leading-none text-[#4d8a1f]">{g.power()}</p></div>
      </div>
      <p className="px-1 text-[0.8rem] leading-tight text-ink-soft">Дуэли приносят опыт. Чем выше ранг за бой, тем больше награда: за S дают королевский сундук. С каждой победой соперник злее.</p>
      {BOSSES.map((b, k) => {
        const wins = boss.wins[b.id] ?? 0;
        const rank = boss.rank[b.id];
        const ch = CHAPTERS.findIndex((c) => c.boss === b.id);
        return (
          <div key={b.id} className={cn('card flex items-center gap-2.5 p-2 pb-3', !wins && 'opacity-75')}>
            <span className="relative shrink-0">
              <Face k={b.k} dark={!wins} className="size-[3.9rem]" />
              {rank && <span className="ol ol-fat absolute -bottom-1 -right-1 font-display text-[1.5rem] leading-none" style={{ color: RANK_COLOR[rank] }}>{rank}</span>}
            </span>
            <div className="min-w-0 flex-1">
              <Head>{wins ? b.name : '???'}</Head>
              {wins ? (
                <>
                  <p className="text-[0.78rem] leading-tight text-ink-soft">{b.epithet}. Побед: {wins}</p>
                  <Rewards r={{ xp: XP.rematch(k, wins, 'B'), chest: (wins + 1) % 3 === 0 ? 'royal' : 'chest', gems: 2 }} className="mt-0.5" />
                </>
              ) : <p className="text-[0.8rem] leading-tight text-ink-soft">Ждёт в главе {ch + 1}, {cityOf(CHAPTERS[ch].city).name}</p>}
            </div>
            {wins > 0 && <Btn tone={energy > 0 ? 'red' : 'grey'} className="flex-col gap-0.5 px-2.5" onClick={() => ui.duel(b.id, false)}><span className="ol text-[0.86rem]">РЕВАНШ</span><Price icon="i_bolt" n={1} className="text-[0.86rem]" /></Btn>}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Медали ---------------- */
function MedalsTab() {
  const g = useGame();
  const n = g.medalN;
  const list = MEDALS.map((m) => g.medalState(m.id)).sort((a, b) => Number(b.ready) - Number(a.ready) || Number(a.done) - Number(b.done) || b.have / b.need - a.have / a.need);
  return (
    <div className="flex flex-col gap-2">
      <div className="card flex items-center gap-3 p-2.5 pb-3.5">
        <Medal tier={1 + Math.floor((n / MEDAL_TOTAL) * 7)} className="h-[4.2rem]" />
        <div className="min-w-0 flex-1">
          <Head>Медалей {n} из {MEDAL_TOTAL}</Head>
          <Bar p={n / MEDAL_TOTAL} tone="gold2" className="mt-1 h-[1.05rem]"><span className="ol font-display text-[0.68rem] leading-none">{Math.floor((n / MEDAL_TOTAL) * 100)}%</span></Bar>
          <p className="mt-1 text-[0.8rem] leading-tight text-[#4d8a1f]">Доход +{n}% навсегда. Каждая медаль: ещё +1%</p>
        </div>
      </div>
      {list.map(({ m, tier, need, have, ready, done }) => {
        const hidden = !!m.secret && !ready && tier === 0;
        return (
          <div key={m.id} className={cn('card flex items-center gap-2 p-2 pb-3', ready && 'hot', done && 'opacity-75')}>
            <Medal tier={tier} className="h-[3.3rem] shrink-0" />
            <div className="min-w-0 flex-1">
              <Head>{hidden ? 'Тайная медаль' : m.title}</Head>
              <p className="text-[0.78rem] leading-tight text-ink-soft">{hidden ? m.secret : done ? 'Все ступени взяты' : m.text(need)}</p>
              {!done && !hidden && <Bar p={have / need} className="mt-1 h-[0.92rem]"><span className="ol font-display text-[0.6rem] leading-none">{short(Math.min(have, need))} / {short(need)}</span></Bar>}
              {m.tiers.length > 1 && <StarRow n={tier} of={m.tiers.length} className="mt-0.5 text-[0.72rem]" />}
            </div>
            {hidden ? <span className="font-display text-[1.8rem] text-[#c9a878]">?</span> : done ? <Icon n={m.icon} className="size-10" /> : (
              <Btn disabled={!ready} className="w-[5.7rem] flex-col gap-0.5 px-1" onClick={(e) => { flyFrom(e, g.claimMedal(m.id)); fx.confetti(40); }}>
                <Rewards r={medalReward(tier)} className="justify-center gap-x-1" />
                <span className="ol text-[0.68rem] leading-none">{ready ? 'ЗАБРАТЬ' : 'В ПУТИ'}</span>
              </Btn>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function QuestsModal({ tab }: { tab: number }) {
  const g = useGame();
  const dots = [g.storyReady(), g.dealsReady() > 0, false, g.medalsReady() > 0];
  const [at, setAt] = useState(() => (tab >= 0 ? tab : Math.max(0, dots.indexOf(true))));
  const body = [<StoryTab key={0} />, <DealsTab key={1} />, <BossTab key={2} />, <MedalsTab key={3} />][at];
  return (
    <Modal title="Задания" icon="i_notes" onClose={ui.close} className="h-[min(88vh,41rem)]">
      <Tabs names={['СЮЖЕТ', 'ДЕЛА', 'БОССЫ', 'МЕДАЛИ']} dots={dots} at={at} onChange={setAt} />
      <div key={at} className="scroll min-h-0 flex-1 p-2.5">{body}</div>
    </Modal>
  );
}
