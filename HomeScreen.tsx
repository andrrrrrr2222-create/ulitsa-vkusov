import { useEffect, useRef, useState } from 'react';
import { sfx } from '../game/audio';
import { HOME, cityOf, type HomeId } from '../game/config';
import { useGame } from '../game/engine';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { RecipeBook } from './Chests';
import { Bar, Btn, Gold, Icon, Price, Tabs, u } from './kit';
import { ui } from './store';

const INK = '#5a2a16';

/** Положение построек на острове: центр низа и ширина (единицы SVG острова). */
const SPOT: Record<HomeId, [number, number, number]> = {
  house: [368, 232, 212],
  sakura: [172, 246, 176],
  barn: [574, 246, 170],
  garden: [212, 334, 172],
  fountain: [376, 340, 146],
  statue: [548, 326, 70],
  cat: [446, 388, 88],
};

function fringe(x0: number, y0: number, x1: number, y1: number, n: number) {
  let d = `M${x0} ${y0}L${x1} ${y1}v16`;
  for (let i = n; i > 0; i--) {
    const at = (k: number): [number, number] => [x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n + 16];
    const [ax, ay] = at(i);
    const [bx, by] = at(i - 1);
    const drop = 20 + ((i * 7) % 5) * 5;
    d += `Q${ax} ${ay + drop} ${(ax + bx) / 2} ${(ay + by) / 2 + drop}T${bx} ${by}`;
  }
  return d + 'Z';
}

function Island() {
  return (
    <svg viewBox="0 0 736 610" className="absolute inset-x-0 top-0 w-full">
      <path d="M28 240L368 410v176l-52-44-40 18-52-68-48 4-38-64-44-10-38-66-28-22z" fill="#86604a" stroke={INK} strokeWidth="7" strokeLinejoin="round" />
      <path d="M708 240L368 410v176l46-38 44 14 46-66 52 2 34-62 46-12 36-64 32-22z" fill="#a87c5f" stroke={INK} strokeWidth="7" strokeLinejoin="round" />
      <path d="M96 326l70 36M190 404l62 30M640 322l-74 40M536 408l-58 28M300 470l40 18M430 484l-36 16" stroke="#6a4735" strokeWidth="8" strokeLinecap="round" opacity=".55" />
      <path d="M368 62L712 236 368 410 24 236z" fill="#b9de4a" stroke={INK} strokeWidth="7" strokeLinejoin="round" />
      <path d="M368 92L650 236 368 380 86 236z" fill="#c9e863" opacity=".7" />
      <path d="M368 262q74 30 150 24M368 262q-84 34-150 30M368 262q6 40 10 66" stroke="#e3cf9a" strokeWidth="24" strokeLinecap="round" fill="none" />
      <path d={fringe(24, 236, 368, 410, 9)} fill="#9ccb34" stroke="#4d7a10" strokeWidth="5" strokeLinejoin="round" />
      <path d={fringe(712, 236, 368, 410, 9)} fill="#a9d63e" stroke="#4d7a10" strokeWidth="5" strokeLinejoin="round" />
    </svg>
  );
}

function Cloud({ top, size, dur, delay }: { top: string; size: string; dur: number; delay: number }) {
  return (
    <svg viewBox="0 0 130 66" className="animate-drift absolute left-0" style={{ top, width: size, animationDuration: `${dur}s`, animationDelay: `${delay}s` }}>
      <path d="M24 60a19 19 0 0 1 2-38 28 28 0 0 1 52-6 21 21 0 0 1 31 16 14 14 0 0 1 0 28z" fill="#fff" opacity=".92" />
    </svg>
  );
}

export function HomeScreen() {
  const g = useGame();
  const [pick, setPick] = useState<HomeId>('house');
  const [tab, setTab] = useState(0);
  const rows = useRef<Partial<Record<HomeId, HTMLDivElement | null>>>({});
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !ui.get().modal) ui.home(false);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const choose = (id: HomeId) => {
    sfx('click');
    setTab(0);
    if (id === 'cat' && g.s.home.cat > 0) {
      g.s.stats.cat++;
      sfx('heart');
      ui.toast('Мур-р-р. Кот доволен', 'h_cat');
    }
    setPick(id);
    rows.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  return (
    <div className="premium-home animate-fade fixed inset-0 z-[25] overflow-hidden bg-gradient-to-b from-[#6cc9f2] via-[#b4e8f6] to-[#f3f8d6]">
      <span className="rays animate-rays absolute left-1/2 top-[30%] size-[60rem] -translate-x-1/2 -translate-y-1/2 opacity-70" />
      <Cloud top="11%" size="9rem" dur={70} delay={-20} />
      <Cloud top="26%" size="6rem" dur={52} delay={-40} />
      <Cloud top="40%" size="11rem" dur={88} delay={-60} />

      <div className="absolute left-1/2 top-[3.35rem] flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border-[0.1rem] border-[#2f6d92] bg-white/80 px-3 py-0.5 text-[0.8rem] text-[#2f6d92]">
        {cityOf(g.s.city).name}
        {g.s.stars > 0 && <><Icon n="i_star" className="size-4" /><span className="font-display">{g.s.stars}</span></>}
      </div>

      <div className="absolute left-1/2 w-[23rem] -translate-x-1/2" style={{ top: 'max(5.7rem, calc((100vh - 20.5rem - 19rem) / 2 + 2.4rem))', height: u(610) }}>
        <div className="animate-[bob_6s_ease-in-out_infinite]">
          <Island />
          {(Object.entries(SPOT) as [HomeId, [number, number, number]][]).sort((a, b) => a[1][1] - b[1][1]).map(([id, [x, y, w]]) => {
            const d = HOME.find((h) => h.id === id)!;
            const lvl = g.s.home[id];
            return (
              <button
                key={id}
                type="button"
                aria-label={`${d.name}, уровень ${lvl}`}
                onClick={() => choose(id)}
                className="absolute -translate-x-1/2 -translate-y-full transition-transform active:scale-95"
                style={{ left: u(x), top: u(y), width: u(w) }}
              >
                <Icon key={lvl} n={d.icon(lvl)} className={cn('w-full', lvl > 0 ? 'animate-pop drop-shadow-[0_0.2rem_0_rgba(60,80,0,.25)]' : 'opacity-25 brightness-0')} />
                {pick === id && <span className="animate-pulse2 absolute -top-3 left-1/2 -ml-3 grid size-6 place-items-center rounded-full border-[0.1rem] border-ink bg-white font-display text-[0.8rem]">{lvl || '+'}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="panel absolute bottom-[-0.8rem] left-1/2 flex h-[20.5rem] max-h-[50vh] w-[24.4rem] -translate-x-1/2 flex-col rounded-b-none px-2.5 pb-3 pt-2">
        <div className="flex h-11 shrink-0 items-center justify-between px-1">
          <Btn tone="blue" className="py-1.5" onClick={() => ui.home(false)}><span className="ol text-[0.92rem]">НА УЛИЦУ</span></Btn>
          <Gold className="text-[1.5rem] leading-none">УСАДЬБА</Gold>
          <Btn tone="orange" className="py-1.5" onClick={() => ui.open('travel')}><Icon n="i_travel" className="size-6" /><span className="ol text-[0.92rem]">ГОРОД</span></Btn>
        </div>
        <div className="sheet mt-1 flex min-h-0 flex-1 flex-col overflow-hidden">
          <Tabs names={['УЛУЧШЕНИЯ', 'КНИГА РЕЦЕПТОВ']} at={tab} onChange={setTab} />
          <div key={tab} className="scroll flex min-h-0 flex-1 flex-col gap-2 p-2.5">
          {tab === 1 && <RecipeBook />}
          {tab === 0 && HOME.map((d) => {
            const lvl = g.s.home[d.id];
            const max = lvl >= d.max;
            const cost = g.homeCost(d.id);
            return (
              <div key={d.id} ref={(el) => { rows.current[d.id] = el; }} className={cn('card flex items-center gap-2.5 p-2 pb-3', pick === d.id && 'hot')}>
                <Icon n={d.icon(Math.max(1, lvl))} className="size-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-[0.88rem] uppercase leading-none text-[#7c2412]">{d.name}</span>
                    <span className="tag text-[0.62rem]">УР {lvl}</span>
                  </div>
                  <p className="mt-0.5 text-[0.78rem] leading-tight text-ink-soft">{d.text}: {d.value(lvl)}{!max && <> <b className="text-[#4d8a1f]">→ {d.value(lvl + 1)}</b></>}</p>
                  <Bar p={lvl / d.max} tone="gold2" className="mt-1 h-[0.5rem]" />
                </div>
                {max ? <span className="tag text-[0.72rem]">МАКС</span> : (
                  <Btn
                    tone={g.s.hearts >= cost ? 'green' : 'grey'}
                    className="min-w-[4.4rem]"
                    onClick={() => {
                      setPick(d.id);
                      if (!g.buyHome(d.id)) return;
                      sfx('build');
                      fx.confetti(40);
                    }}
                  >
                    <Price icon="i_heart" n={cost} className="text-[1rem]" />
                  </Btn>
                )}
              </div>
            );
          })}
          {tab === 0 && <p className="py-1 text-center text-[0.76rem] leading-tight text-ink-soft">Сердечки оставляют довольные гости. Улучшения усадьбы остаются с вами навсегда.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
