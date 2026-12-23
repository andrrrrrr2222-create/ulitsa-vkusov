import type { ReactNode } from 'react';
import { sfx } from '../game/audio';
import { VIP_STEPS, goalIcon, goalText, type Goal } from '../game/config';
import { BOSS_BY, CHESTS, DECOR } from '../game/content';
import { MODES, TUT_DONE, useGame } from '../game/engine';
import { clock, fmt } from '../game/format';
import { LEVEL_MAX, xpNeed } from '../game/player';
import { CAST } from '../game/story';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { AvatarFrame, Bar, Face, Gold, Icon, LevelBadge, useWide } from './kit';
import { continueStory } from './Story';
import { ui, useUi } from './store';

const INK = '#5a2a16';

/* ---------------- шапка ---------------- */

/** Портрет, уровень, имя и опыт: всегда в левом верхнем углу. */
export function LevelBlock() {
  const g = useGame();
  const p = g.s.player;
  const max = p.lvl >= LEVEL_MAX;
  const need = xpNeed(p.lvl);
  const gift = g.levelReady();
  const wide = useWide();
  const name = p.name || 'Шеф';
  const room = wide ? 7.4 : 4.9;
  return (
    <button
      type="button"
      aria-label={`Профиль: ${p.name || 'Шеф'}, уровень ${p.lvl}`}
      onClick={() => { sfx('click'); ui.open(gift ? 'levelup' : 'profile'); }}
      className="fixed left-[0.35rem] top-[0.25rem] z-[31] flex items-center text-left transition-transform active:scale-95"
    >
      <AvatarFrame k={p.avatar} lvl={p.lvl} className="size-[3.3rem]" />
      <span id="hud-level" className={cn('relative z-10 -ml-[1.05rem] mt-[1.35rem] block', gift && 'animate-wiggle')}>
        <LevelBadge lvl={p.lvl} className="size-[2.05rem] text-[0.86rem]" />
        {gift && <span className="badge absolute -right-1 -top-1 size-[0.95rem] text-[0.6rem]">!</span>}
      </span>
      <span className="ml-[0.12rem] block" style={{ width: `${room}rem` }}>
        <span className="ol flex h-[1.05rem] items-center whitespace-nowrap pl-[0.15rem] font-display leading-none" style={{ fontSize: `${Math.min(wide ? 0.92 : 0.78, (room - 0.2) / (name.length * 0.66))}rem` }}>{name}</span>
        <Bar p={max ? 1 : p.xp / need} tone="xp" className="h-[0.95rem]">
          <span className="ol font-display text-[0.58rem] leading-none tabular-nums">{max ? 'МАКСИМУМ' : `${p.xp} / ${need}`}</span>
        </Bar>
      </span>
    </button>
  );
}

function Slot({ id, icon, n, label, onClick, children, className }: {
  id: string; icon: string; n: number; label: string; onClick: () => void; children?: ReactNode; className?: string;
}) {
  return (
    <button type="button" aria-label={`${label}: ${fmt(n)}`} onClick={onClick} className={cn('pointer-events-auto relative h-[1.5rem]', className)}>
      {children ?? (
        <>
          <span className="slot absolute inset-0" />
          <span className="ol absolute inset-y-0 right-[0.42rem] flex items-center font-display text-[0.95rem] leading-none">{n < 1e5 ? Math.floor(n) : fmt(n)}</span>
        </>
      )}
      <span id={id} className="absolute -left-[0.8rem] -top-[0.2rem] block size-[1.9rem]"><Icon n={icon} className="size-full" /></span>
    </button>
  );
}

export function TopBar() {
  const g = useGame();
  const wide = useWide();
  const s = g.s;
  const shop = () => {
    sfx('click');
    ui.open('shop');
  };
  return (
    <>
      <div className={cn('hud-bar pointer-events-none fixed inset-x-0 top-0 z-30', wide ? 'h-[2.55rem]' : 'h-[3.95rem]')}>
        <div className={wide ? 'absolute left-1/2 top-[0.42rem] flex -translate-x-1/2 gap-[1.5rem]' : 'absolute right-[3.35rem] top-[0.36rem] grid grid-cols-[6.1rem_3.9rem] gap-x-[1.35rem] gap-y-[0.4rem]'}>
          <Slot id="hud-coins" icon="i_coin" n={s.coins} label="Монеты" onClick={shop} className={wide ? 'w-[6.6rem]' : 'w-full'}>
            <span className="coin-plate absolute -inset-y-[0.08rem] inset-x-0" />
            <span className="absolute inset-y-0 right-[0.5rem] flex flex-col items-end justify-center gap-[0.06rem] pb-[0.1rem] font-display text-[#54260f]">
              <span className="text-[0.94rem] leading-[0.85]">{fmt(s.coins)}</span>
              <span className="text-[0.46rem] leading-none text-[#a4683f]">+{fmt(g.autoRate())}/с</span>
            </span>
          </Slot>
          <Slot id="hud-gems" icon="i_gem" n={s.gems} label="Алмазы" onClick={shop} className={wide ? 'w-[4rem]' : 'w-full'} />
          <Slot id="hud-soda" icon="i_soda" n={s.soda} label="Газировка" onClick={shop} className={wide ? 'w-[4.2rem]' : 'w-full'} />
          <Slot id="hud-hearts" icon="i_heart" n={s.hearts} label="Сердечки" onClick={() => { sfx('click'); ui.home(true); }} className={wide ? 'w-[4rem]' : 'w-full'} />
        </div>
      </div>
      <button type="button" aria-label="Настройки" onClick={() => { sfx('click'); ui.open('settings'); }} className="btn blue fixed right-[0.35rem] top-[0.35rem] z-[31] size-[2.6rem] rounded-[0.8rem] p-0 pb-[0.2rem]">
        <svg viewBox="0 0 48 48" className="size-[1.9rem]">
          <g fill="none" stroke="#1f6fb4"><circle cx="24" cy="24" r="15.5" strokeWidth="13" strokeDasharray="7.1 5.07" /><circle cx="24" cy="24" r="12.5" strokeWidth="11" /></g>
          <g fill="none" stroke="#fff"><circle cx="24" cy="24" r="15.5" strokeWidth="8.4" strokeDasharray="6 6.17" strokeDashoffset="-0.55" /><circle cx="24" cy="24" r="11.6" strokeWidth="8" /></g>
        </svg>
      </button>
      <LevelBlock />
    </>
  );
}

/** Быстрый вход в локальные лиги, сезон и мини-игры. */
export function CompetitionEntry() {
  const wide = useWide();
  const g = useGame();
  if (g.s.tut < TUT_DONE) return null;
  return (
    <button
      type="button"
      aria-label="Открыть кубки, рейтинг и мини-игры"
      onClick={() => { sfx('click'); ui.open('competition'); }}
      className={cn('fixed left-[0.4rem] z-30 flex h-[2.35rem] items-center gap-1 rounded-xl border-[0.12rem] border-[#5a2a16] bg-gradient-to-b from-[#ffe88a] to-[#f39b32] px-2 shadow-[0_0.18rem_0_rgba(80,30,0,.35)] transition-transform active:scale-95', wide ? 'top-[2.75rem]' : 'top-[4.15rem]')}
    >
      <Icon n="i_star" className="size-[1.7rem]" />
      <span className="ol font-display text-[0.75rem] leading-none text-[#5a2a16]">КУБОК</span>
    </button>
  );
}

/* ---------------- цели дня ---------------- */

function GoalCard({ goal }: { goal: Goal }) {
  const done = goal.have >= goal.need;
  const p = goal.have / goal.need;
  return (
    <div className={cn('goal-card relative h-[2.42rem] min-w-0 flex-1', done && 'done')}>
      <Icon n={goalIcon(goal)} className="absolute -left-[0.3rem] top-[0.1rem] size-[1.85rem]" />
      <p className="absolute left-[1.68rem] right-[0.2rem] top-[0.14rem] flex h-[1.26rem] items-center text-[0.58rem] leading-[1.06] text-[#7c2412]">{goalText(goal)}</p>
      <Bar p={p} tone="blue" className="absolute bottom-[0.34rem] left-[1.68rem] right-[0.4rem] h-[0.56rem]">
        <span className="ol font-display text-[0.44rem] leading-none">{done ? 'ГОТОВО' : `${Math.floor(p * 100)}%`}</span>
      </Bar>
    </div>
  );
}

export function DayPanel() {
  const g = useGame();
  const wide = useWide();
  const s = g.s;
  const finish = () => {
    const r = g.finishDay();
    if (!r) return;
    sfx('win');
    fx.confetti();
    ui.open('day', s.day.n - 1);
    setTimeout(() => fx.reward(r), 500);
  };
  return (
    <div className={cn('day-panel pointer-events-none fixed left-1/2 z-20 flex h-[3.1rem] w-[24.3rem] -translate-x-1/2 items-center gap-[0.55rem] pb-[0.32rem] pl-[0.65rem] pr-[0.45rem]', wide ? 'top-[3.05rem]' : 'top-[4.3rem]')}>
      <div className="w-[3.9rem] shrink-0">
        <span className="block whitespace-nowrap font-display text-[0.84rem] leading-tight text-[#5e2811] [text-shadow:0_0.06rem_0_#ffe3b0]">ДЕНЬ {s.day.n}</span>
        <Bar p={g.dayProgress()} className="mt-[0.1rem] h-[0.78rem]"><span className="ol font-display text-[0.56rem] leading-none">{Math.floor(g.dayProgress() * 100)}%</span></Bar>
      </div>
      {g.dayReady() ? (
        <button type="button" onClick={finish} className="btn glint animate-pulse2 pointer-events-auto h-[2.2rem] flex-1 rounded-[0.8rem] p-0 pb-[0.2rem] text-[1rem]"><span className="ol">ЗАВЕРШИТЬ ДЕНЬ</span></button>
      ) : s.day.goals.map((goal, i) => <GoalCard key={`${s.day.n}-${i}`} goal={goal} />)}
    </div>
  );
}

/** Активные усиления с таймерами. */
export function Boosts() {
  const g = useGame();
  const wide = useWide();
  const list = [
    { icon: 'i_tv', text: '×2', left: g.left(g.s.tvUntil) },
    { icon: 'i_bolt', text: '', left: g.left(g.s.turboUntil) },
    { icon: 'i_mega', text: '', left: g.left(g.s.rushUntil) },
  ].filter((b) => b.left > 0);
  if (!list.length) return null;
  return (
    <div className={cn('pointer-events-none fixed left-[0.4rem] z-20 flex gap-1', wide ? 'top-[7.9rem]' : 'top-[11.4rem]')}>
      {list.map((b) => (
        <div key={b.icon} className="animate-pop flex items-center gap-1 rounded-full border-[0.1rem] border-[#3f1d14] bg-[#4b2a20]/90 py-0.5 pl-1 pr-2">
          <Icon n={b.icon} className="size-5" />
          {b.text && <span className="font-display text-[0.72rem] leading-none text-[#ffe14d]">{b.text}</span>}
          <span className="font-display text-[0.72rem] leading-none text-white tabular-nums">{clock(b.left)}</span>
        </div>
      ))}
    </div>
  );
}

/** Текущая задача сюжета: всегда на виду, по нажатию открывается глава или следующая сцена. */
export function StoryStrip() {
  const g = useGame();
  const wide = useWide();
  if (g.s.tut < TUT_DONE) return null;
  const c = g.storyHere();
  const travel = !c && g.canTravel();
  if (!c && !travel) return null;
  const goals = g.s.story.goals;
  const ready = travel || g.storyReady();
  const goal = goals.find((q) => !g.met(q));
  const foe = c?.boss && !g.s.story.won ? BOSS_BY[c.boss] : null;
  const text = travel ? 'История зовёт в новый город!' : ready ? (foe ? `${foe.name} ждёт. На дуэль!` : 'Готово! Что было дальше?') : goal ? goalText(goal) : '';
  return (
    <button
      type="button"
      onClick={() => { sfx('click'); if (travel) ui.open('travel'); else continueStory(); }}
      className={cn('strip animate-pop fixed left-[0.4rem] z-20 flex h-[3.5rem] w-[14.4rem] items-center gap-2 pb-[0.2rem] pl-1 pr-2 text-left', wide ? 'top-[4.05rem]' : 'top-[7.65rem]', ready && 'go glint')}
    >
      <Face k={ready && foe ? foe.k : c ? CAST[c.who].k : 'c_grandpa'} className="size-[2.6rem]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-[0.6rem] uppercase leading-none text-[#b1602f]">{c ? c.title : 'Сюжет'}</span>
        <span className="mt-[0.12rem] line-clamp-2 text-[0.78rem] leading-[1.04]">{text}</span>
        {!ready && goal && goal.need > 1 && goal.t !== 'pay' && <Bar p={g.have(goal) / goal.need} className="mt-[0.14rem] h-[0.45rem]" />}
      </span>
      {!travel && <span className="font-display text-[0.8rem] text-[#b1602f]">{goals.filter((q) => g.met(q)).length}/{goals.length}</span>}
    </button>
  );
}

/* ---------------- нижние и боковые кнопки ---------------- */

function Dot({ children, className }: { children: string; className?: string }) {
  return <span className={cn('badge animate-wiggle absolute size-[1.25rem] text-[0.76rem] leading-none', className)}>{children}</span>;
}

const SEG = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  const p = (t: number) => `${60 + Math.sin(t) * 37} ${62 - Math.cos(t) * 37}`;
  return <path key={i} d={`M60 62L${p(a)}A37 37 0 0 1 ${p(a + Math.PI / 4)}Z`} fill={i % 2 ? '#ffe38a' : '#ff9d2e'} />;
});
function MiniWheel({ spin }: { spin: boolean }) {
  return (
    <svg viewBox="0 0 120 124" className="size-full">
      <circle cx="60" cy="62" r="54" fill="#2f97dc" stroke={INK} strokeWidth="5" />
      <circle cx="60" cy="60" r="49" fill="#58c2f6" />
      {Array.from({ length: 12 }, (_, i) => (
        <circle key={i} cx={60 + Math.sin((i * Math.PI) / 6) * 45} cy={62 - Math.cos((i * Math.PI) / 6) * 45} r="4.2" fill="#fff4b0" stroke="#1f77b5" strokeWidth="1.5" />
      ))}
      <g className={spin ? 'animate-[spin_5s_linear_infinite]' : ''} style={{ transformOrigin: '60px 62px' }}>
        {SEG}
        <circle cx="60" cy="62" r="37" fill="none" stroke="#b85a14" strokeWidth="3" />
        <path d="M60 41l6.3 13 14.2 2-10.3 10 2.5 14.2L60 73.4l-12.7 6.8L49.8 66 39.5 56l14.2-2z" fill="#fff" stroke="#e08a1c" strokeWidth="2.5" strokeLinejoin="round" />
      </g>
      <path d="M60 32C46 18 46 2 60 2s14 16 0 30z" fill="#ec4350" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <circle cx="60" cy="13" r="4.5" fill="#fff" />
    </svg>
  );
}

function Pill({ label, icon, text, sub, onClick, dot, hot, className }: {
  label: string; icon: ReactNode; text: string; sub?: ReactNode; onClick: () => void; dot?: boolean; hot?: boolean; className?: string;
}) {
  return (
    <button type="button" aria-label={label} onClick={() => { sfx('click'); onClick(); }} className={cn('strip pointer-events-auto relative flex h-[2.45rem] items-center gap-[0.2rem] pb-[0.2rem] pl-[0.25rem] pr-[0.4rem] transition-transform active:scale-95', hot && 'go', className)}>
      <span className="block size-[1.75rem] shrink-0">{icon}</span>
      {sub ?? <span className="font-display text-[0.66rem] leading-none">{text}</span>}
      {dot && <Dot className="-right-1 -top-2 size-[1.1rem] text-[0.7rem]">!</Dot>}
    </button>
  );
}

const cycle = (g: ReturnType<typeof useGame>) => {
  sfx('pop');
  g.s.mode = (g.s.mode + 1) % MODES.length;
  g.notify();
};

/** Заказы и декор, а на телефоне ещё удача, VIP и режим покупки: киоски остаются открытыми для пальцев. */
export function QuickRow() {
  const g = useGame();
  const wide = useWide();
  const s = g.s;
  const c = g.activeContract();
  const done = !!c && g.contractDone(c);
  const all = c ? c.items.reduce((a, q) => a + q.have / q.need, 0) / c.items.length : 0;
  const stock = DECOR.some((d) => g.decorFree(d.id) > 0);
  const free = g.wheelFree();
  const open = s.tut >= TUT_DONE;
  return (
    <>
      <div className={cn('pointer-events-none fixed z-20 flex', wide ? 'bottom-[0.6rem] left-[0.5rem] gap-2' : 'bottom-[4.95rem] left-1/2 w-[24.6rem] -translate-x-1/2 justify-between')}>
        {open && (
          <Pill
            label="Доска заказов" icon={<Icon n={c ? 'i_clock' : 'p_sign'} className="size-full" />} text={done ? 'ГОТОВО!' : 'ЗАКАЗЫ'} hot={done} onClick={() => ui.open('orders')}
            sub={c && !done ? (
              <span className="w-[2.9rem]">
                <span className={cn('block font-display text-[0.76rem] leading-none tabular-nums', g.left(c.until) < 30 && 'text-[#c9432b]')}>{clock(g.left(c.until))}</span>
                <Bar p={all} className="mt-0.5 h-[0.42rem]" />
              </span>
            ) : undefined}
          />
        )}
        {open && <Pill label="Украсить улицу" icon={<Icon n="d_carousel" className="size-full" />} text="ДЕКОР" dot={stock} onClick={() => ui.decor(true)} />}
        {!wide && s.tut >= 2 && (
          <>
            <Pill label="Колесо удачи" icon={<MiniWheel spin={free} />} text={free ? 'УДАЧА' : clock(g.left(s.wheelAt))} dot={free && s.stats.spins === 0} onClick={() => ui.open('wheel')} />
            <Pill label="VIP-клуб" icon={<Icon n="i_gift" className="size-full" />} text={`VIP${s.vipLvl ? ` ${s.vipLvl}` : ''}`} dot={g.vipReady()} onClick={() => ui.open('vip')} />
            <button type="button" aria-label={`Режим покупки: ${MODES[s.mode]}`} onClick={() => cycle(g)} className="btn orange pointer-events-auto h-[2.45rem] w-[3.7rem] rounded-[1rem] p-0 pb-[0.2rem]">
              <span className={cn('ol font-display', MODES[s.mode].length > 3 ? 'text-[0.76rem]' : 'text-[1.02rem]', 'leading-none')}>{MODES[s.mode]}</span>
            </button>
          </>
        )}
      </div>
      {s.chests.length > 0 && (
        <button type="button" aria-label={`Открыть сундук, всего ${s.chests.length}`} onClick={() => { sfx('click'); ui.open('chest'); }} className={cn('animate-pop fixed z-20 h-[3.8rem] w-[3.9rem] transition-transform active:scale-95', wide ? 'right-[max(0.15rem,calc(50vw-17.4rem))] top-[14rem]' : 'bottom-[7.7rem] right-[0.4rem]')}>
          <span className="rays animate-rays absolute -inset-4" />
          <Icon id="hud-chest" n={CHESTS[s.chests[0]].icon} className="animate-wiggle absolute inset-x-0 top-0 mx-auto size-[3.1rem]" />
          <span className="ol ol-fat absolute inset-x-0 bottom-0 text-center font-display text-[0.68rem] leading-none">ОТКРЫТЬ</span>
          {s.chests.length > 1 && <Dot className="right-0 top-0">{String(Math.min(99, s.chests.length))}</Dot>}
        </button>
      )}
    </>
  );
}

/** Крупные кнопки справа, как в референсе. Только там, где они не закрывают киоски. */
export function SideButtons() {
  const g = useGame();
  const wide = useWide();
  const s = g.s;
  if (s.tut < 2 || !wide) return null;
  const side = 'fixed z-20 right-[max(0.15rem,calc(50vw-17.6rem))]';
  const free = g.wheelFree();
  return (
    <>
      <button type="button" aria-label="Колесо удачи" onClick={() => { sfx('click'); ui.open('wheel'); }} className={cn(side, 'top-[7.6rem] h-[4.7rem] w-[4.2rem] transition-transform active:scale-95')}>
        {free && <span className="rays animate-rays absolute -inset-5" />}
        <span className="absolute inset-x-[0.35rem] top-0 h-[3.8rem]"><MiniWheel spin={free} /></span>
        <span className="ol ol-fat absolute inset-x-0 bottom-0 font-display text-[1.02rem] leading-none">{free ? 'УДАЧА' : clock(g.left(s.wheelAt))}</span>
        {free && s.stats.spins === 0 && <Dot className="-left-0.5 top-0">!</Dot>}
      </button>
      <button type="button" aria-label="VIP-клуб" onClick={() => { sfx('click'); ui.open('vip'); }} className={cn(side, 'bottom-[10.1rem] h-[3.8rem] w-[4.2rem] transition-transform active:scale-95')}>
        {g.vipReady() && <span className="rays animate-rays absolute -inset-5" />}
        <Icon n="i_gift" className={cn('absolute left-1/2 top-0 size-[2.7rem] -translate-x-1/2', g.vipReady() && 'animate-wiggle')} />
        <svg viewBox="0 0 160 62" className="absolute inset-x-0 bottom-0">
          <path d="M4 14h34v34H4l11-17zM156 14h-34v34h34l-11-17z" fill="#a81f33" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
          <path d="M22 8q58 14 116 0v38q-58 14-116 0z" fill="#dc3247" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
        </svg>
        <span className="ol ol-fat absolute inset-x-0 bottom-[0.42rem] font-display text-[1.05rem] leading-none">VIP {s.vipLvl > 0 ? Math.min(s.vipLvl, VIP_STEPS.length) : ''}</span>
        {g.vipReady() && <Dot className="right-0 top-0">!</Dot>}
      </button>
      <button type="button" aria-label={`Режим покупки: ${MODES[s.mode]}`} onClick={() => cycle(g)} className={cn(side, 'bottom-[5.6rem] h-[3.6rem] w-[4.2rem] transition-transform active:scale-90')}>
        <svg viewBox="0 0 140 120" className="absolute inset-0 size-full drop-shadow-[0_0.12rem_0_rgba(60,60,0,.25)]">
          <defs><linearGradient id="mx" x2="0" y2="1"><stop stopColor="#ff8a4c" /><stop offset="1" stopColor="#e6482a" /></linearGradient></defs>
          <path d="M70 5l63 50q5 5 3 11l-2 6q-2 5-8 5h-19l-7 32q-2 7-9 7H49q-7 0-9-7l-7-32H14q-6 0-8-5l-2-6q-2-6 3-11z" fill="url(#mx)" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
          <path d="M70 21L34 50q-5 5 1 5h8l6 34h42l6-34h8q6 0 1-5z" fill="#cf3a22" opacity=".55" />
        </svg>
        <span className={cn('ol ol-fat absolute inset-x-0 top-[1.5rem] font-display', MODES[s.mode].length > 3 ? 'text-[0.95rem]' : 'text-[1.2rem]', 'leading-none')}>{MODES[s.mode]}</span>
      </button>
    </>
  );
}

function NavBtn({ icon, label, badge, onClick }: { icon: string; label: string; badge?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={() => { sfx('click'); onClick(); }} className="pointer-events-auto relative h-[4.1rem] w-[4.15rem] transition-transform active:scale-95">
      <span className="nav-plate absolute inset-x-0 bottom-0 h-[3rem]" />
      <Icon n={icon} className="absolute left-1/2 top-0 size-[3.15rem] -translate-x-1/2 drop-shadow-[0_0.14rem_0_rgba(150,80,30,.35)]" />
      <span className="ol ol-fat absolute inset-x-0 bottom-[0.32rem] font-display text-[0.62rem] uppercase leading-none tracking-wide">{label}</span>
      {badge && <Dot className="right-0 top-[0.35rem]">!</Dot>}
    </button>
  );
}

export function BottomBar() {
  const g = useGame();
  const { home, decor } = useUi();
  if (home || decor) return null;
  const canHome = g.s.tut >= TUT_DONE && g.s.hearts >= Math.min(...(['house', 'cat', 'garden', 'fountain', 'sakura', 'barn', 'statue'] as const).map((id) => g.homeCost(id)));
  return (
    <nav className="pointer-events-none fixed bottom-[0.4rem] left-1/2 z-20 flex w-[25rem] -translate-x-1/2 items-end justify-center gap-[0.32rem]">
      <NavBtn icon="i_tv" label="Реклама" onClick={() => ui.open('tv')} />
      <NavBtn icon="i_mail" label="Почта" badge={g.mailNew() > 0} onClick={() => ui.open('mail')} />
      <button type="button" onClick={() => { sfx('click'); ui.home(true); }} className="pointer-events-auto relative h-[4.25rem] w-[6.5rem] transition-transform active:scale-95">
        <span className="home-plate absolute inset-0" />
        <svg viewBox="0 0 200 140" className="absolute inset-x-[0.5rem] top-[-0.4rem]">
          <path d="M16 52L100 98v38L22 92q-6-4-6-10z" fill="#7a5440" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
          <path d="M184 52L100 98v38l78-44q6-4 6-10z" fill="#94694f" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
          <path d="M100 6q5-6 10 1 6-5 10 3 7-4 11 4 7-3 10 4 8-2 11 5 8-2 11 5 8 0 9 7 9 0 9 8 8 3 3 10 5 8-4 11 0 9-9 8-1 9-10 8-2 8-10 6-3 9-11 6-3 8-11 5-4 9-12 5-5 8-13 4-6 6-14 5-8 4-12-3-9 2-13-5-9 1-12-6-8 1-12-6-9 1-11-7-9 0-9-7-9-2-9-9-8-4-3-11-6-7 3-11-1-8 8-8 1-8 9-8 2-8 11-6 3-8 11-5 3-8 11-5 4-7 11-4 4-7 11-3 4-7 12-3z" transform="translate(5 2) scale(.95 .93)" fill="#a5d53a" stroke="#4d7a10" strokeWidth="5" strokeLinejoin="round" />
        </svg>
        <Gold className="absolute inset-x-0 top-[1.02rem] text-center text-[1.8rem] leading-none tracking-wide">ДОМ</Gold>
        {canHome && <Dot className="-right-1 -top-1">!</Dot>}
      </button>
      <NavBtn icon="i_notes" label="Задания" badge={g.dealsReady() + g.medalsReady() > 0} onClick={() => ui.open('quests', -1)} />
      <NavBtn icon="i_bag" label="Лавка" badge={g.giftReady() && g.s.tut >= TUT_DONE} onClick={() => ui.open('shop')} />
    </nav>
  );
}

const HINTS = [
  'Нажимай на киоск, будем лепить онигири! Гости уже ждут.',
  'Есть монеты! Жми на кнопку с ценой, чтобы улучшить киоск.',
  'Найми меня за газировку, и я буду готовить сам, без остановки!',
  'Гости роняют банки. Собирай их: это зарплата поваров!',
  '',
];

export function Hint() {
  const g = useGame();
  const wide = useWide();
  const { tut } = g.s;
  if (tut >= TUT_DONE) return null;
  const text = tut === 1 && !g.plan(0).ok ? 'Отлично! Приготовь ещё немного, копим на улучшение.' : tut === 4 ? `Улучшай киоск, накопи ${fmt(g.unlockCost(1))} монет и выкупи участок напротив!` : HINTS[tut];
  return (
    <div key={tut} className={cn('animate-pop pointer-events-none fixed left-1/2 z-20 -ml-[10rem] flex w-[20rem] items-center', wide ? 'top-[6.6rem]' : 'top-[7.7rem]')}>
      <Icon n="chef_onigiri" className="z-10 -mr-3 h-[4.6rem] drop-shadow-[0_0.12rem_0_rgba(60,60,0,.3)]" />
      <div className="relative flex-1 rounded-[1rem] border-[0.12rem] border-ink bg-[#fffaf0] py-2 pl-5 pr-3 shadow-[inset_0_-0.24rem_0_#f3d3a2,0_0.2rem_0_rgba(60,60,0,.2)]">
        <p className="text-[0.92rem] leading-[1.15]">{text}</p>
      </div>
    </div>
  );
}

export function Toasts() {
  const { toasts, modal, duel, talk, decor } = useUi();
  const wide = useWide();
  // в диалоге и дуэли ничего не отвлекает, а поверх окон уведомления уходят к верхнему краю
  if (duel || talk) return null;
  return (
    <div className={cn('pointer-events-none fixed inset-x-0 z-[55] flex flex-col items-center gap-1', modal ? 'top-[0.4rem]' : decor ? 'top-[9.4rem]' : wide ? 'top-[6.6rem]' : 'top-[11.5rem]')} aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="animate-toast flex max-w-[22rem] items-center gap-2 rounded-full border-[0.12rem] border-[#3f1d14] bg-[#4b2a20]/95 py-1 pl-1.5 pr-4 shadow-lg">
          <Icon n={t.icon} className="size-7" />
          <span className="text-[0.88rem] leading-tight text-[#fff4d9]">{t.text}</span>
        </div>
      ))}
    </div>
  );
}
