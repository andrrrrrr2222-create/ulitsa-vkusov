import { useEffect, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { sfx } from '../game/audio';
import type { Reward } from '../game/config';
import { CHESTS, DECOR_BY } from '../game/content';
import { game } from '../game/engine';
import { fmt, short } from '../game/format';
import { frameOf } from '../game/player';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { URLS } from '../world/sprites';

/** Единицы референса (колонка 800) в rem: корневой размер шрифта привязан к ширине колонки. */
export const u = (n: number) => `${n / 32}rem`;
/** Единицы мира: зависят от камеры, поэтому живут в переменной --wu. */
export const wu = (n: number) => `calc(var(--wu) * ${n})`;

/** Есть ли по бокам от улицы место для крупных кнопок. */
export function useWide() {
  const [wide, set] = useState(() => innerWidth > innerHeight * 0.83);
  useEffect(() => {
    const f = () => set(innerWidth > innerHeight * 0.83);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return wide;
}

export function Icon({ n, className, style, id }: { n: string; className?: string; style?: CSSProperties; id?: string }) {
  return <img id={id} src={URLS[n]} alt="" draggable={false} className={cn('pointer-events-none object-contain', className)} style={style} />;
}

/** Золотая надпись с тёмной обводкой (как HOME в референсе). */
export function Gold({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn('relative inline-block font-display', className)}>
      <span aria-hidden className="ol-back absolute inset-0">{children}</span>
      <span className="gold relative">{children}</span>
    </span>
  );
}

type Tone = 'green' | 'orange' | 'blue' | 'red' | 'beige' | 'grey';

export function Btn({ tone = 'green', className, children, onClick, disabled, label }: {
  tone?: Tone; className?: string; children: ReactNode; onClick?: (e: MouseEvent<HTMLButtonElement>) => void; disabled?: boolean; label?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      className={cn('btn', tone !== 'green' && tone, className)}
      onClick={(e) => {
        sfx('click');
        onClick?.(e);
      }}
    >
      {children}
    </button>
  );
}

export function Price({ icon, n, className }: { icon: string; n: string | number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 font-display', className)}>
      <Icon n={icon} className="size-[1.35em]" />
      <span className="ol leading-none">{typeof n === 'number' ? short(n) : n}</span>
    </span>
  );
}

export function Bar({ p, tone, className, children }: { p: number; tone?: 'blue' | 'gold2' | 'xp'; className?: string; children?: ReactNode }) {
  const v = Math.max(0, Math.min(1, p));
  return (
    <div className={cn('bar', tone, className)}>
      <i style={{ width: `${v * 100}%`, opacity: v > 0.005 ? 1 : 0 }} />
      {children && <span className="absolute inset-0 grid place-items-center">{children}</span>}
    </div>
  );
}

interface Item { icon: string; text: string; name?: string; gold?: boolean }

export function rewardItems(raw: Reward): Item[] {
  const r = game.resolve(raw);
  const out: Item[] = [];
  if (r.chest) out.push({ icon: CHESTS[r.chest].icon, text: '', name: CHESTS[r.chest].name });
  if (r.decor) out.push({ icon: DECOR_BY[r.decor].k, text: '', name: DECOR_BY[r.decor].name, gold: DECOR_BY[r.decor].gold });
  if (r.coins) out.push({ icon: 'i_coin', text: fmt(r.coins) });
  if (r.gems) out.push({ icon: 'i_gem', text: fmt(r.gems) });
  if (r.soda) out.push({ icon: 'i_soda', text: fmt(r.soda) });
  if (r.hearts) out.push({ icon: 'i_heart', text: fmt(r.hearts) });
  if (r.energy) out.push({ icon: 'i_bolt', text: fmt(r.energy) });
  if (r.xp) out.push({ icon: 'xp', text: fmt(r.xp) });
  if (r.tv) out.push({ icon: 'i_tv', text: `×2 ${r.tv} мин` });
  return out;
}

export function Rewards({ r, className, big }: { r: Reward; className?: string; big?: boolean }) {
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-2 gap-y-1', big && 'justify-center gap-x-4 gap-y-2', className)}>
      {rewardItems(r).map((x) => (
        <span key={x.icon} className={cn('inline-flex items-center gap-0.5', big && 'flex-col gap-1')}>
          <Icon n={x.icon} className={cn(big ? 'size-12' : x.text ? 'size-5' : 'size-7', x.gold ? 'golden' : big && 'drop-shadow')} />
          {big
            ? <span className={cn('ol font-display leading-none', x.text ? 'text-xl' : 'text-[0.8rem]')}>{x.text ? `+${x.text}` : x.name}</span>
            : x.text && <span className="font-display text-[0.8rem] leading-none">{x.text}</span>}
        </span>
      ))}
    </span>
  );
}

/** Портрет персонажа: крупно голова, остальное обрезано рамкой. */
export function Face({ k, className, dark }: { k: string; className?: string; dark?: boolean }) {
  return (
    <span className={cn('relative block shrink-0 overflow-hidden rounded-[0.75rem] border-[0.1rem] border-[#a35c32] bg-[#ffe3a6]', className)}>
      <img src={URLS[k]} alt="" draggable={false} className={cn('pointer-events-none absolute left-1/2 top-[6%] max-w-none -translate-x-1/2', k.startsWith('b_') ? 'h-[122%]' : 'h-[150%]', dark && 'opacity-35 brightness-0')} />
    </span>
  );
}

/** Значок уровня: розетка из материала текущей рамки. */
export function LevelBadge({ lvl, className }: { lvl: number; className?: string }) {
  const f = frameOf(lvl);
  const id = `lb${f.lvl}`;
  const pts = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 ? 41 : 48;
    return `${50 + Math.sin(a) * r},${50 - Math.cos(a) * r}`;
  }).join(' ');
  return (
    <span className={cn('relative grid place-items-center font-display leading-none', className)}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden>
        <defs><linearGradient id={id} x2="0.4" y2="1"><stop stopColor={f.a} /><stop offset="1" stopColor={f.b} /></linearGradient></defs>
        <polygon points={pts} fill={`url(#${id})`} stroke="#5a2a16" strokeWidth="6" strokeLinejoin="round" />
        <circle cx="50" cy="50" r="31" fill={f.c} opacity=".85" />
        <circle cx="50" cy="50" r="31" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" />
      </svg>
      <span className="ol relative" style={{ fontSize: lvl > 99 ? '0.78em' : undefined }}>{lvl}</span>
    </span>
  );
}

/** Портрет игрока в рамке. */
export function AvatarFrame({ k, lvl, className }: { k: string; lvl: number; className?: string }) {
  const f = frameOf(lvl);
  return (
    <span className={cn('relative block rounded-[24%] border-[0.11rem] border-[#5a2a16] shadow-[0_0.16rem_0_rgba(60,20,0,.3)]', className)} style={{ background: `linear-gradient(140deg, ${f.a}, ${f.b} 55%, ${f.c})` }}>
      <Face k={k} className="!absolute inset-[8%] rounded-[20%]" />
    </span>
  );
}

const METAL = ['#e09a5c', '#c3d0db', '#ffcb3d', '#7fe3d2', '#8ec7ff', '#cfa2ff', '#ff9ec4', '#ffe98a'];
/** Медаль: чем выше ступень, тем ценнее металл. Нулевая ступень — пустой контур. */
export function Medal({ tier, className }: { tier: number; className?: string }) {
  const c = METAL[Math.min(METAL.length, tier) - 1];
  return (
    <svg viewBox="0 0 60 72" className={className} aria-hidden>
      <path d="M16 38L8 68l12-5 8 8 6-26zM44 38l8 30-12-5-8 8-6-26z" fill={c ? '#e0465a' : '#cbbfae'} stroke="#5a2a16" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="30" cy="27" r="23" fill={c ?? '#e6dccb'} stroke="#5a2a16" strokeWidth="3.5" />
      <circle cx="30" cy="27" r="16" fill="none" stroke="#fff" strokeOpacity=".65" strokeWidth="3" />
      {c && <path d="M30 15l3.7 7.6 8.3 1.2-6 5.8 1.4 8.3-7.4-3.9-7.4 3.9 1.4-8.3-6-5.8 8.3-1.2z" fill="#fff" stroke="#5a2a16" strokeOpacity=".35" strokeWidth="1.5" />}
    </svg>
  );
}

export function StarRow({ n, of = 5, className }: { n: number; of?: number; className?: string }) {
  return (
    <span className={cn('inline-flex', className)} aria-label={`${n} из ${of}`}>
      {Array.from({ length: of }, (_, k) => <Icon key={k} n="i_star" className={cn('size-[1em]', k >= n && 'opacity-30 grayscale')} />)}
    </span>
  );
}

export function Tabs({ names, dots, at, onChange }: { names: string[]; dots?: boolean[]; at: number; onChange: (k: number) => void }) {
  return (
    <div role="tablist" className="flex shrink-0 gap-1 px-2.5 pt-2.5">
      {names.map((n, k) => (
        <button key={n} type="button" role="tab" aria-selected={at === k} onClick={() => { sfx('click'); onChange(k); }} className={cn('tab relative flex-1', at === k && 'on')}>
          {n}
          {dots?.[k] && <span className="absolute -right-0.5 -top-1 size-[0.8rem] rounded-full border-[0.1rem] border-[#6e1810] bg-[#ee4a30]" />}
        </button>
      ))}
    </div>
  );
}

/** Центр нажатой кнопки: отсюда полетят монеты и алмазы. */
export function flyFrom(e: MouseEvent, r: Reward | null | undefined) {
  if (!r) return;
  const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
  fx.reward(r, b.x + b.width / 2, b.y + b.height / 2);
  sfx('win');
}

export function Modal({ title, icon, onClose, children, lock, className }: {
  title: string; icon?: string; onClose: () => void; children: ReactNode; lock?: boolean; className?: string;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !lock) onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [lock, onClose]);
  const close = () => {
    if (lock) return;
    sfx('click');
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center">
      <div className="animate-fade absolute inset-0 bg-[#2b1206]/60" onClick={close} />
      <div role="dialog" aria-modal="true" aria-label={title} className={cn('panel animate-pop relative flex max-h-[88vh] w-[23.4rem] flex-col px-2.5 pb-4 pt-2', className)}>
        <header className="relative flex h-11 shrink-0 items-center justify-center">
          {icon && <Icon n={icon} className="absolute -left-1 -top-7 size-[4.4rem] drop-shadow-[0_0.2rem_0_rgba(80,20,0,.25)]" />}
          <h2 className={cn('ol font-display text-[1.45rem] uppercase leading-none tracking-wide', icon && 'pl-10')}>{title}</h2>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={close}
            className={cn('btn red absolute -right-4 -top-4 size-10 rounded-full p-0 pb-1 text-lg', lock && 'opacity-40')}
          >
            <span className="ol text-xl leading-none">✕</span>
          </button>
        </header>
        <div className="sheet flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
      </div>
    </div>
  );
}
