import { useEffect, useState } from 'react';
import { cn } from '../utils/cn';
import { Bar, Gold, Icon } from './kit';

const LINE1 = [...'УЛИЦА'];
const LINE2 = [...'ВКУСОВ'];

function Word({ letters, size, from }: { letters: string[]; size: string; from: number }) {
  const mid = (letters.length - 1) / 2;
  return (
    <span className="flex justify-center" aria-hidden>
      {letters.map((ch, i) => (
        <span key={i} className="animate-pop" style={{ animationDelay: `${from + i * 0.06}s` }}>
          <span className="block" style={{ transform: `translateY(${Math.abs(i - mid) ** 1.7 * 0.22}rem) rotate(${(i - mid) * 3.2}deg)` }}>
            <Gold className={cn('px-[0.03em] leading-none', size)}>{ch}</Gold>
          </span>
        </span>
      ))}
    </span>
  );
}

/** Титульный экран: загрузка спрайтов, логотип и кнопка старта (она же разрешает звук). */
export function Title({ progress, ready, onPlay }: { progress: number; ready: boolean; onPlay: () => void }) {
  const fresh = true;
  const [leaving, setLeaving] = useState(false);
  const play = () => {
    if (!ready || leaving) return;
    setLeaving(true);
    onPlay();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') play();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <div className={cn('premium-title fixed inset-0 z-[70] overflow-hidden bg-gradient-to-b from-[#ffcf5a] via-[#ffb347] to-[#ff8a3d] transition-all duration-500', leaving && 'pointer-events-none scale-125 opacity-0')}>
      <span className="rays animate-rays absolute left-1/2 top-[34%] size-[150vmax] -translate-x-1/2 -translate-y-1/2" />
      <div className="absolute inset-x-0 bottom-0 h-[34%] rounded-[50%_50%_0_0/26%_26%_0_0] border-t-[0.2rem] border-[#5d8c14] bg-gradient-to-b from-[#c4e651] to-[#93c02b]" />

      <div className="absolute left-1/2 top-0 h-full w-[25rem] -translate-x-1/2">
        <h1 className="absolute inset-x-0 top-[9vh]" aria-label="Улица Вкусов">
          <Word letters={LINE1} size="text-[4.6rem]" from={0.05} />
          <Word letters={LINE2} size="text-[4.6rem]" from={0.3} />
          <span className="animate-pop relative mx-auto mt-4 block w-[18rem]" style={{ animationDelay: '.75s' }}>
            <svg viewBox="0 0 480 84" className="w-full"><path d="M6 20h70v50H6l22-25zM474 20h-70v50h70l-22-25z" fill="#a81f33" stroke="#5a2a16" strokeWidth="6" strokeLinejoin="round" /><path d="M44 8h392v58H44z" fill="#dc3247" stroke="#5a2a16" strokeWidth="6" strokeLinejoin="round" /></svg>
            <span className="ol absolute inset-x-0 top-[0.72rem] text-center font-display text-[1.02rem] leading-none tracking-wide">КУЛИНАРНЫЙ ТАЙКУН</span>
          </span>
        </h1>

        {ready && (
          <div className="absolute inset-x-0 bottom-[13.5%] h-[19rem]">
            <Icon n="stall_croissant" className="animate-pop absolute bottom-[3.6rem] left-[-0.4rem] w-[10.4rem]" style={{ animationDelay: '.1s' }} />
            <Icon n="stall_pho" className="animate-pop absolute bottom-[3.6rem] right-[-0.2rem] w-[9.8rem] -scale-x-100" />
            <Icon n="stall_onigiri" className="animate-pop absolute bottom-[2.6rem] left-1/2 -ml-[6.2rem] w-[12.4rem]" style={{ animationDelay: '.25s' }} />
            {['chef_croissant', 'chef_onigiri', 'v_lady', 'chef_pho'].map((n, i) => (
              <span key={n} className="animate-pop absolute bottom-0" style={{ left: `${0.4 + i * 6.1}rem`, animationDelay: `${0.45 + i * 0.09}s` }}>
                <Icon n={n} className="animate-bob h-[7.4rem]" style={{ animationDelay: `${i * -0.55}s` }} />
              </span>
            ))}
          </div>
        )}

        <div className="absolute inset-x-0 bottom-[3.6vh] flex flex-col items-center">
          {ready ? (
            <button type="button" onClick={play} className="btn glint animate-pulse2 rounded-[1.3rem] px-14 pb-4 pt-3">
              <span className="ol text-[1.9rem] leading-none">{fresh ? 'ИГРАТЬ' : 'ПРОДОЛЖИТЬ'}</span>
            </button>
          ) : (
            <div className="w-[17rem] text-center">
              <Bar p={progress} className="h-[1.6rem]"><span className="ol font-display text-[0.95rem]">{Math.round(progress * 100)}%</span></Bar>
              <p className="ol mt-2 text-[1rem]">Растапливаем печи…</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
