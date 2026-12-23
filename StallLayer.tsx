import { useRef, type RefObject } from 'react';
import { sfx } from '../game/audio';
import { STALLS, stallStars } from '../game/config';
import { useGame } from '../game/engine';
import { fmt } from '../game/format';
import { cn } from '../utils/cn';
import { URLS } from '../world/sprites';
import { SX, TRAVEL_SLOT, chefSpot, isLeft, mx, tipY } from '../world/layout';
import { world } from '../world/world';
import { Bar, Icon, wu } from './kit';
import { ui, useUi } from './store';

const panelX = (i: number) => mx(i, SX);

function UpgradePanel({ i }: { i: number }) {
  const g = useGame();
  const st = g.s.stalls[i];
  const plan = g.plan(i);
  const { prev, next } = g.nextMilestone(st.level);
  const hold = useRef({ timer: 0, active: false });
  const buy = () => {
    if (g.upgrade(i)) sfx('buy');
  };
  const stop = () => {
    clearTimeout(hold.current.timer);
    clearInterval(hold.current.timer);
  };
  // удержание кнопки покупает уровни очередью
  const start = () => {
    stop();
    hold.current.active = false;
    hold.current.timer = window.setTimeout(() => {
      if (world.dragging) return;
      hold.current.active = true;
      hold.current.timer = window.setInterval(() => (g.plan(i).ok && !world.dragging ? buy() : stop()), 95);
    }, 420);
  };
  return (
    <div className="absolute w-[7.3rem] -translate-x-1/2" style={{ left: wu(panelX(i)), top: wu(tipY(i) + 80) }}>
      <button
        type="button"
        aria-label={`${STALLS[i].name}, уровень ${st.level}. Подробнее`}
        onClick={() => { sfx('click'); ui.open('stall', i); }}
        className="pointer-events-auto relative z-10 -mb-[0.28rem] flex w-full items-end pl-[0.25rem] text-left"
      >
        <span className="ol z-10 flex items-baseline gap-[0.12rem] font-display leading-none">
          <span className="text-[0.78rem]">УР</span>
          <span className="text-[1.35rem]">{st.level}</span>
        </span>
        <Bar p={(st.level - prev) / (next.level - prev)} className="-ml-[0.1rem] mb-[0.18rem] h-[0.62rem] flex-1" />
        <span className="absolute bottom-[0.72rem] right-[0.1rem] flex">
          {Array.from({ length: stallStars(st.level) }, (_, k) => <Icon key={k} n="i_star" className="animate-pop -ml-[0.18rem] size-[0.92rem]" />)}
        </span>
      </button>
      <button
        type="button"
        aria-label={`Улучшить ${STALLS[i].name} на ${plan.n} за ${fmt(plan.cost)}`}
        onPointerDown={start}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onClick={() => {
          if (hold.current.active) hold.current.active = false;
          else buy();
        }}
        className={cn('stall-btn pointer-events-auto flex h-[2.25rem] w-full items-stretch', !plan.ok && 'off')}
      >
        <span className="amount grid w-[2.35rem] place-items-center pb-[0.25rem]">
          <span className={cn('ol font-display', plan.n > 99 ? 'text-[0.72rem]' : 'text-[0.9rem]', 'leading-none')}>+{plan.n}</span>
        </span>
        <span className="flex flex-1 items-center justify-center gap-[0.2rem] pb-[0.25rem]">
          <Icon n="i_coin" className="size-[1.25rem]" />
          <span className="ol font-display text-[0.96rem] leading-none">{fmt(plan.cost)}</span>
        </span>
      </button>
    </div>
  );
}

function HireButton({ i }: { i: number }) {
  const g = useGame();
  const [x, y] = chefSpot(i);
  const cost = g.hireCost(i);
  const ok = g.s.soda >= cost;
  return (
    <button
      type="button"
      aria-label={`Нанять повара: ${STALLS[i].chef}, ${cost} банок`}
      onClick={() => g.hire(i)}
      className="pointer-events-auto absolute flex -translate-x-1/2 -translate-y-full flex-col items-center transition-transform active:scale-95"
      style={{ left: wu(x), top: wu(y + 12) }}
    >
      <img
        src={URLS[`chef_${STALLS[i].id}`]}
        alt=""
        draggable={false}
        className="opacity-40"
        style={{ height: wu(152), filter: 'brightness(0) sepia(1) hue-rotate(20deg)', transform: isLeft(i) ? undefined : 'scaleX(-1)' }}
      />
      <span className={cn('btn absolute -bottom-[1.1rem] flex-col gap-0 whitespace-nowrap px-2 pb-[0.45rem] pt-[0.22rem]', ok ? 'animate-pulse2' : 'grey')}>
        <span className="ol text-[0.66rem] leading-none">НАНЯТЬ</span>
        <span className="flex items-center gap-0.5">
          <Icon n="i_soda" className="size-[1.05rem]" />
          <span className="ol text-[0.92rem] leading-none">{cost}</span>
        </span>
      </span>
    </button>
  );
}

function BuyPanel({ i }: { i: number }) {
  const g = useGame();
  const cost = g.unlockCost(i);
  const ok = g.s.coins >= cost;
  return (
    <div className="absolute w-[7.8rem] -translate-x-1/2" style={{ left: wu(panelX(i)), top: wu(tipY(i) + 88) }}>
      <button
        type="button"
        onClick={() => g.unlock(i)}
        className={cn('btn pointer-events-auto w-full flex-col gap-0.5 px-2 pb-[0.55rem] pt-[0.3rem]', ok ? 'glint animate-pulse2' : 'beige')}
      >
        <span className={cn('font-display text-[0.8rem] uppercase leading-none', ok ? 'ol' : 'text-ink')}>{STALLS[i].name}</span>
        <span className="flex items-center gap-1">
          <Icon n="i_coin" className="size-[1.3rem]" />
          <span className="ol text-[1.02rem] leading-none">{fmt(cost)}</span>
        </span>
      </button>
      {!ok && <Bar p={g.s.coins / cost} tone="gold2" className="mx-3 mt-0.5 h-[0.5rem]" />}
    </div>
  );
}

function TravelPanel() {
  const g = useGame();
  const ready = g.canTravel();
  return (
    <button
      type="button"
      onClick={() => { sfx('click'); ui.open('travel'); }}
      className={cn('btn pointer-events-auto absolute w-[7.8rem] -translate-x-1/2', ready ? 'orange glint animate-pulse2' : 'beige')}
      style={{ left: wu(panelX(TRAVEL_SLOT)), top: wu(tipY(TRAVEL_SLOT) + 86) }}
    >
      <span className="ol text-[0.92rem] leading-none">{ready ? 'ПЕРЕЕХАТЬ!' : 'ПОДРОБНЕЕ'}</span>
    </button>
  );
}

/** DOM-слой, который едет за камерой канваса: кнопки остаются чёткими и доступными. */
export function StallLayer({ layer }: { layer: RefObject<HTMLDivElement | null> }) {
  const g = useGame();
  const next = g.nextLocked();
  const { decor } = useUi();
  return (
    <div ref={layer} className="pointer-events-none absolute left-0 top-0 will-change-transform">
      {!decor && STALLS.map((d, i) => {
        const st = g.s.stalls[i];
        if (st.level > 0) return (
          <div key={d.id}>
            {st.chef <= 0 && (i > 0 || g.s.tut >= 2) && <HireButton i={i} />}
            <UpgradePanel i={i} />
          </div>
        );
        return i === next ? <BuyPanel key={d.id} i={i} /> : null;
      })}
      {!decor && <TravelPanel />}
    </div>
  );
}
