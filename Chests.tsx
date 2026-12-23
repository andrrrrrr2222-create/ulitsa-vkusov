import { useState } from 'react';
import { sfx } from '../game/audio';
import { STALLS } from '../game/config';
import { CARD_STEPS, CHESTS, cardInfo, cardLevel } from '../game/content';
import { useGame, type ChestLoot } from '../game/engine';
import { plural } from '../game/format';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { Bar, Btn, Icon, Modal, Rewards } from './kit';
import { ui } from './store';

/** Страница книги рецептов. */
export function RecipeCard({ id, tag, className }: { id: string; tag?: string; className?: string }) {
  const g = useGame();
  const c = cardInfo(id);
  const n = g.s.cards[id] ?? 0;
  const lvl = cardLevel(n);
  const next = CARD_STEPS[lvl];
  const prev = CARD_STEPS[lvl - 1] ?? 0;
  return (
    <div className={cn('relative flex flex-col items-center rounded-[0.8rem] border-[0.13rem] px-1 pb-1.5 pt-1 text-center', className)} style={{ borderColor: n ? c.color : '#c9b89c', background: n ? `linear-gradient(#fffdf6, ${c.soft})` : '#efe3cc' }}>
      {tag && <span className="ol absolute -right-1 -top-2 z-10 rotate-6 font-display text-[0.72rem]" style={{ color: tag === 'НОВЫЙ' ? '#ffe14d' : '#b6f27a' }}>{tag}</span>}
      <Icon n={c.icon} className={cn('size-[2.7rem]', !n && 'opacity-25 brightness-0')} />
      <span className="mt-0.5 flex h-[1.5rem] items-center text-[0.66rem] leading-[1.02]">{n ? c.title : '???'}</span>
      {n > 0 ? (
        <>
          <span className="font-display text-[0.62rem] leading-none" style={{ color: c.color }}>+{Math.round(c.bonus * lvl * 100)}%</span>
          <Bar p={next ? (n - prev) / (next - prev) : 1} tone="blue" className="mt-0.5 h-[0.72rem] w-full"><span className="ol font-display text-[0.5rem] leading-none">{next ? `${n}/${next}` : 'МАКС'}</span></Bar>
          <span className="absolute left-0.5 top-0.5 grid size-[1.05rem] place-items-center rounded-full border-[0.08rem] border-white font-display text-[0.62rem] text-white" style={{ background: c.color }}>{lvl}</span>
        </>
      ) : <span className="text-[0.6rem] leading-none text-ink-soft">{c.rarity}</span>}
    </div>
  );
}

/** Вся книга: четыре страницы на каждый киоск. */
export function RecipeBook() {
  const g = useGame();
  const have = Object.keys(g.s.cards).length;
  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-center text-[0.84rem] leading-tight text-ink-soft">Собрано {have} из {STALLS.length * 4}. Страницы лежат в сундуках, а одинаковые повышают уровень рецепта.</p>
      {STALLS.map((d, i) => (
        <div key={d.id} className="card p-2 pb-3">
          <div className="mb-1.5 flex items-baseline justify-between px-1">
            <span className="font-display text-[0.86rem] uppercase text-[#7c2412]">{d.name}</span>
            <span className="text-[0.78rem] text-[#4d8a1f]">доход +{Math.round((g.cardMult(i) - 1) * 100)}%</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">{[0, 1, 2, 3].map((r) => <RecipeCard key={r} id={`${i}${r}`} />)}</div>
        </div>
      ))}
    </div>
  );
}

export function ChestModal() {
  const g = useGame();
  const [loot, setLoot] = useState<ChestLoot | null>(null);
  const [shake, setShake] = useState(false);
  const left = g.s.chests.length;
  const kind = loot?.kind ?? g.s.chests[0];
  if (!kind) return null;
  const d = CHESTS[kind];
  const open = () => {
    if (shake || loot) return;
    setShake(true);
    sfx('tap');
    setTimeout(() => sfx('tap'), 220);
    setTimeout(() => {
      const r = g.openChest();
      setLoot(r);
      setShake(false);
      sfx('unlock');
      fx.confetti(kind === 'royal' ? 130 : 60);
      if (r) fx.reward(r.reward);
    }, 620);
  };
  return (
    <Modal title={d.name} onClose={ui.close} lock={shake}>
      <div className="relative flex min-h-[19rem] flex-col items-center justify-center gap-3 overflow-hidden p-3.5">
        <span className="rays animate-rays absolute left-1/2 top-[42%] size-[30rem] -translate-x-1/2 -translate-y-1/2" />
        {!loot ? (
          <>
            <button type="button" aria-label="Открыть" onClick={open} className="relative" style={shake ? { animation: 'jolt .3s ease-in-out infinite' } : undefined}>
              <Icon n={d.icon} className={cn('size-[11rem] drop-shadow-[0_0.5rem_0_rgba(120,60,20,.25)]', !shake && 'animate-bob')} />
            </button>
            <Btn className="glint relative px-9 py-2.5" disabled={shake} onClick={open}><span className="ol text-[1.2rem]">ОТКРЫТЬ</span></Btn>
            {left > 1 && <p className="relative text-[0.86rem] text-ink-soft">И ещё {left - 1} {plural(left - 1, 'ждёт', 'ждут', 'ждут')} своей очереди</p>}
          </>
        ) : (
          <>
            <div className={cn('relative grid w-full justify-center gap-2', loot.cards.length === 1 ? 'grid-cols-[7rem]' : 'grid-cols-3')}>
              {loot.cards.map((c, k) => (
                <div key={k} style={{ animation: `flip .42s cubic-bezier(.2,1.3,.4,1) ${0.15 + k * 0.17}s both` }}>
                  <RecipeCard id={c.id} tag={c.fresh ? 'НОВЫЙ' : c.up ? 'УРОВЕНЬ!' : undefined} />
                </div>
              ))}
            </div>
            <div className="relative" style={{ animation: `fade-in .4s ease ${0.3 + loot.cards.length * 0.17}s both` }}><Rewards r={loot.reward} /></div>
            <Btn className="relative px-9 py-2.5" onClick={() => (left ? setLoot(null) : ui.close())}><span className="ol text-[1.15rem]">{left ? `СЛЕДУЮЩИЙ (${left})` : 'ОТЛИЧНО!'}</span></Btn>
          </>
        )}
      </div>
    </Modal>
  );
}
