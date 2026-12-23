import { useEffect, useRef, type PointerEvent } from 'react';
import { sfx } from '../game/audio';
import { DECOR, DECOR_BY, RATING, RATING_NAMES, RATING_PERKS, SETS } from '../game/content';
import { useGame } from '../game/engine';
import { cn } from '../utils/cn';
import type { Block } from '../world/layout';
import { world } from '../world/world';
import { Bar, Btn, Icon, Price, StarRow, useWide } from './kit';
import { ui, useUi } from './store';

const WHY: Record<Exclude<Block, null>, string> = {
  road: 'Здесь дорога', stall: 'Слишком близко к киоску', junk: 'Сначала уберите завал', decor: 'Место занято', edge: 'Дальше нельзя',
};

/** Кнопки над украшением, которое сейчас в руках. Едут вместе с ним. */
export function EditTool() {
  const g = useGame();
  const { edit } = useUi();
  if (!edit) return null;
  const d = DECOR_BY[edit.id];
  const fresh = edit.from < 0;
  const buy = fresh && g.decorFree(edit.id) <= 0;
  const cost = g.decorCost(edit.id);
  const round = 'btn size-[2.5rem] shrink-0 rounded-full p-0 pb-[0.18rem]';
  return (
    <div className="absolute left-0 top-0 flex w-max flex-col items-center gap-1" style={{ transform: `translate(-50%, calc(-100% - var(--wu) * ${Math.round(d.w * d.r + 34)}))` }}>
      <span className={cn('rounded-full border-[0.1rem] px-2.5 py-0.5 text-[0.8rem] leading-tight', edit.bad ? 'border-[#6e1810] bg-[#e2452f] text-white' : 'border-[#2f5f14] bg-[#e8f9c4] text-[#2f5f14]')}>
        {edit.bad ? WHY[edit.bad] : fresh ? 'Тяните на любое место' : d.name}
      </span>
      <div className="flex items-center gap-1.5">
        <button type="button" aria-label="Отмена" className={cn(round, 'red')} onClick={() => { sfx('click'); world.dropEdit(); }}><span className="ol text-[1.1rem]">✕</span></button>
        <button type="button" aria-label="Повернуть" className={cn(round, 'blue')} onClick={() => { sfx('pop'); world.flipEdit(); }}>
          <svg viewBox="0 0 24 24" className="size-[1.4rem]"><path d="M4 8h13l-4-4M20 16H7l4 4" fill="none" stroke="#17507f" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" /><path d="M4 8h13l-4-4M20 16H7l4 4" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        {!fresh && <button type="button" aria-label="Убрать на склад" className={cn(round, 'beige')} onClick={() => { sfx('whoosh'); world.dropEdit(true); }}><Icon n="k_crate" className="size-[1.6rem]" /></button>}
        <button
          type="button"
          aria-label="Поставить"
          disabled={!!edit.bad}
          className={cn('btn h-[2.6rem] rounded-full px-3.5 pb-[0.35rem] pt-[0.15rem]', !edit.bad && 'animate-pulse2')}
          onClick={() => world.placeEdit()}
        >
          <span className="ol text-[1.2rem]">✓</span>
          {buy && <Price icon="i_gem" n={cost} className="text-[1rem]" />}
        </button>
      </div>
    </div>
  );
}

function Card({ id }: { id: string }) {
  const g = useGame();
  const d = DECOR_BY[id];
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const free = g.decorFree(id);
  const open = free > 0 || g.decorOpen(id);
  const cost = g.decorCost(id);
  const ok = free > 0 || (open && !!d.cost && g.s.gems >= cost);
  const may = () => {
    if (!open) {
      sfx('poor');
      ui.toast(`${d.name}: откроется на ${d.lvl} уровне`, 'k_lock');
      return false;
    }
    if (!ok) {
      if (d.cost) g.emit({ t: 'poor', cur: 'gems' });
      else ui.toast('Трофей уже стоит на улице', d.k);
      return false;
    }
    return true;
  };
  // вещь можно выбрать нажатием или сразу вытянуть из каталога на улицу
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const s = start.current;
    if (!s || dragged.current || s.y - e.clientY < 14 || !ok) return;
    dragged.current = true;
    const stage = document.getElementById('stage');
    if (!stage) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    stage.setPointerCapture(e.pointerId);
    sfx('pop');
    world.draft(id, { x: e.clientX, y: e.clientY, pointer: e.pointerId });
  };
  return (
    <button
      type="button"
      onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY }; dragged.current = false; }}
      onPointerMove={move}
      onPointerUp={() => { start.current = null; }}
      onPointerLeave={() => { start.current = null; }}
      onClick={() => {
        if (dragged.current || !may()) return;
        sfx('pop');
        world.draft(id);
      }}
      className={cn('card relative flex w-[5.8rem] shrink-0 flex-col items-center px-1 pb-2 pt-1.5 text-center transition-transform active:scale-95', free > 0 && 'hot', !ok && 'opacity-70')}
    >
      <Icon n={d.k} className={cn('h-[3.3rem] w-full', d.gold && 'golden', !open && 'opacity-40 brightness-0')} />
      <span className="mt-0.5 flex h-[1.5rem] items-center text-[0.7rem] leading-[1.02]">{d.name}</span>
      <span className="text-[0.68rem] leading-none text-[#4d8a1f]">уют +{d.cozy}</span>
      <span className="mt-1 flex h-[1.15rem] items-center text-[0.86rem] leading-none">
        {free > 0 ? <span className="font-display text-[0.7rem] text-[#4d8a1f]">на складе {free}</span>
          : !d.cost ? <span className="text-[0.72rem] text-ink-soft">уже на улице</span>
          : open ? <Price icon="i_gem" n={cost} /> : <span className="flex items-center gap-0.5 font-display text-[0.7rem] text-ink-soft"><Icon n="k_lock" className="size-4" />УР {d.lvl}</span>}
      </span>
    </button>
  );
}

export function DecorMode() {
  const g = useGame();
  const wide = useWide();
  const { edit } = useUi();
  const n = g.rating;
  const prev = n ? RATING[n - 1] : 0;
  const next = RATING[n];
  const stock = DECOR.reduce((a, d) => a + Math.max(0, g.decorFree(d.id)), 0);
  const placed = g.s.decor.items.map((x) => x.id);
  const list = DECOR.filter((d) => d.cost || (g.s.decor.own[d.id] ?? 0) > 0).sort(
    (a, b) => Number(g.decorFree(b.id) > 0) - Number(g.decorFree(a.id) > 0) || Number(g.decorOpen(b.id)) - Number(g.decorOpen(a.id)) || a.lvl - b.lvl || (a.cost ?? 0) - (b.cost ?? 0),
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (world.edit) world.dropEdit();
        else ui.decor(false);
      } else if (e.key === 'Enter' && world.edit) world.placeEdit();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <>
      <div className={cn('day-panel pointer-events-none fixed left-1/2 z-20 w-[22rem] -translate-x-1/2 px-3 pb-3 pt-1', wide ? 'top-[3.05rem]' : 'top-[4.3rem]')}>
        <div className="flex items-center justify-between">
          <span className="font-display text-[0.98rem] text-[#5e2811]">Улица: {RATING_NAMES[n]}</span>
          <StarRow n={n} className="text-[1.2rem]" />
        </div>
        <Bar p={next ? (g.cozy - prev) / (next - prev) : 1} tone="gold2" className="mt-0.5 h-[1rem]">
          <span className="ol font-display text-[0.68rem] leading-none">Уют {g.cozy}{next ? ` / ${next}` : ''}</span>
        </Bar>
        <p className="mt-0.5 text-center text-[0.74rem] leading-tight text-[#5e2811]">{next ? `Следующая звезда: ${RATING_PERKS[n]}` : 'Красивее улицы нет во всём мире!'}</p>
      </div>

      <div className="panel fixed bottom-[-0.7rem] left-1/2 z-20 w-[25rem] -translate-x-1/2 rounded-b-none px-2 pb-4 pt-1.5">
        <div className="flex h-[2.6rem] items-center justify-between gap-2 px-1 pb-1">
          <p className="min-w-0 flex-1 text-[0.8rem] leading-[1.08] text-[#5e2811]">{edit ? 'Перетащите вещь и нажмите галочку' : 'Тяните вещь из каталога на лужайку. Стоящие вещи можно двигать: просто нажмите на них'}</p>
          {stock > 0 && <Btn tone="blue" className="px-2.5 py-1.5" onClick={() => { world.dropEdit(); if (g.autoDecor()) sfx('build'); }}><span className="ol text-[0.76rem]">РАССТАВИТЬ {stock}</span></Btn>}
          <Btn className="px-3 py-1.5" onClick={() => ui.decor(false)}><span className="ol text-[0.92rem]">ГОТОВО</span></Btn>
        </div>
        <div className="sheet">
          <div className="flex gap-1.5 overflow-x-auto p-2 [scrollbar-width:thin]" style={{ touchAction: 'pan-x' }}>
            {list.map((d) => <Card key={d.id} id={d.id} />)}
          </div>
          <div className="flex gap-1.5 overflow-x-auto border-t-[0.1rem] border-dashed border-[#dcb685] p-1.5 [scrollbar-width:none]" style={{ touchAction: 'pan-x' }}>
            {SETS.map((x) => (
              <div key={x.id} className={cn('w-[7.7rem] shrink-0 rounded-[0.7rem] border-[0.09rem] px-1 py-1 text-center', g.sets.includes(x.id) ? 'border-[#5b9426] bg-[#e4f7b4]' : 'border-[#dcb685] bg-[#fffaf0]')}>
                <span className="block text-[0.68rem] leading-none">{x.name}</span>
                <span className="my-0.5 flex justify-center gap-0.5">{x.items.map((i) => <Icon key={i} n={DECOR_BY[i].k} className={cn('size-5', !placed.includes(i) && 'opacity-35 grayscale')} />)}</span>
                <span className="block text-[0.62rem] leading-[1.05] text-[#4d8a1f]">{x.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
