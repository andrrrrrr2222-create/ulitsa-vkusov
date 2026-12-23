import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { sfx } from '../game/audio';
import { TV_MIN, WHEEL, WHEEL_COST } from '../game/config';
import { game, useGame } from '../game/engine';
import { clock } from '../game/format';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { URLS } from '../world/sprites';
import { Bar, Btn, Icon, Modal, Price, Rewards } from './kit';
import { ui } from './store';

const SEG = 360 / WHEEL.length;
const INK = '#5a2a16';

/* ---------------- Колесо удачи ---------------- */
export function WheelModal() {
  const g = useGame();
  const wheel = useRef<SVGGElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  const pending = useRef(-1);
  const raf = useRef(0);
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState(-1);

  // если окно закроют посреди вращения, приз всё равно достанется игроку
  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    if (pending.current >= 0) game.gain(WHEEL[pending.current].reward);
    pending.current = -1;
  }, []);

  const spin = () => {
    if (busy) return;
    const k = game.spin();
    if (k < 0) return;
    pending.current = k;
    setBusy(true);
    setWon(-1);
    sfx('whoosh');
    const from = angle.current;
    const goal = from - (from % 360) + 360 * 6 - (k * SEG + SEG / 2) + (Math.random() - 0.5) * SEG * 0.62;
    const t0 = performance.now();
    let last = Math.floor(from / SEG);
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 4300);
      const a = from + (goal - from) * (1 - (1 - p) ** 3.4);
      angle.current = a;
      if (wheel.current) wheel.current.style.transform = `rotate(${a}deg)`;
      const tick = Math.floor(a / SEG);
      if (tick !== last) {
        last = tick;
        sfx('tick');
        pin.current?.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-16deg)' }, { transform: 'rotate(0)' }], { duration: 110 });
      }
      if (p < 1) {
        raf.current = requestAnimationFrame(step);
        return;
      }
      pending.current = -1;
      const r = game.gain(WHEEL[k].reward);
      fx.reward(r);
      if (WHEEL[k].weight <= 10) fx.confetti();
      sfx('win');
      setWon(k);
      setBusy(false);
    };
    raf.current = requestAnimationFrame(step);
  };

  const free = g.wheelFree();
  const arc = (r: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return [150 + Math.sin(a) * r, 150 - Math.cos(a) * r];
  };
  return (
    <Modal title="Колесо удачи" onClose={ui.close} lock={busy}>
      <div className="flex flex-col items-center gap-3 overflow-hidden p-3 pt-4">
        <div className="relative size-[19rem]">
          <span className="rays animate-rays absolute -inset-10" />
          <svg viewBox="0 0 300 300" className="relative size-full drop-shadow-[0_0.3rem_0_rgba(120,60,20,.3)]">
            <circle cx="150" cy="150" r="146" fill="#2f97dc" stroke={INK} strokeWidth="6" />
            <circle cx="150" cy="148" r="138" fill="#58c2f6" />
            <g ref={wheel} style={{ transformOrigin: '150px 150px' }}>
              {WHEEL.map((w, i) => {
                const [x0, y0] = arc(120, i * SEG);
                const [x1, y1] = arc(120, (i + 1) * SEG);
                return (
                  <g key={i}>
                    <path d={`M150 150L${x0} ${y0}A120 120 0 0 1 ${x1} ${y1}Z`} fill={w.color} stroke="#b85a14" strokeWidth="3" strokeLinejoin="round" />
                    <g transform={`rotate(${i * SEG + SEG / 2} 150 150)`}>
                      <image href={URLS[w.icon]} x="130" y="58" width="40" height="40" />
                      <text x="150" y="51" textAnchor="middle" fontFamily="Rubik" fontWeight="900" fontSize="17" fill="#fff" stroke={INK} strokeWidth="5" strokeLinejoin="round" paintOrder="stroke">{w.label}</text>
                    </g>
                  </g>
                );
              })}
            </g>
            {Array.from({ length: 16 }, (_, i) => {
              const [x, y] = arc(130, i * 22.5 + 11);
              return <circle key={i} cx={x} cy={y} r="5.5" fill={i % 2 ? '#fff6bd' : '#ffd93d'} stroke="#1f77b5" strokeWidth="2" />;
            })}
            <circle cx="150" cy="150" r="26" fill="#ff9d2e" stroke={INK} strokeWidth="5" />
            <path d="M150 134l5 10.4 11.4 1.6-8.3 8 2 11.4-10.1-5.4-10.1 5.4 2-11.4-8.3-8 11.4-1.6z" fill="#fff" />
          </svg>
          <div ref={pin} className="absolute left-1/2 top-[-0.7rem] -ml-[1.3rem] w-[2.6rem] origin-top">
            <svg viewBox="0 0 60 76"><path d="M30 72C6 42 6 4 30 4s24 38 0 68z" fill="#ec4350" stroke={INK} strokeWidth="5" strokeLinejoin="round" /><circle cx="30" cy="24" r="9" fill="#fff" /></svg>
          </div>
        </div>
        <div className="flex h-9 items-center">
          {won >= 0 ? <span className="animate-pop flex items-center gap-2"><span className="font-display text-[1.05rem] text-[#7c2412]">Ваш приз:</span><Rewards r={WHEEL[won].reward} /></span>
            : <span className="text-[0.9rem] text-ink-soft">{busy ? 'Крутится, вертится…' : free ? 'Первая попытка бесплатно!' : `Бесплатно через ${clock(g.left(g.s.wheelAt))}`}</span>}
        </div>
        <Btn disabled={busy} tone={free ? 'green' : 'orange'} className="glint px-9 py-2.5" onClick={spin}>
          <span className="ol text-[1.25rem]">КРУТИТЬ</span>
          {!free && <Price icon="i_gem" n={WHEEL_COST} className="text-[1.15rem]" />}
        </Btn>
      </div>
    </Modal>
  );
}

/* ---------------- Телевизор ---------------- */
interface Ad { bg: string; head: string; sub: string; scene: 'pop' | 'rain' | 'cat' | 'duo'; img: string }
const ADS: Ad[] = [
  { bg: '#ffc93c', head: 'ОН СМОТРИТ НА ТЕБЯ', sub: 'Онигири. Вкусно. Немного тревожно.', scene: 'pop', img: 'k_onigiri' },
  { bg: '#ff6b57', head: 'ПШ-Ш-Ш!', sub: 'Газировка «Пшшш». Сто процентов пузырьков, ноль процентов смысла.', scene: 'rain', img: 'i_soda' },
  { bg: '#62c4f5', head: 'КОТ МАНДАРИН', sub: 'Соберёт ваши банки. Дорого. Профессионально. Мяу.', scene: 'cat', img: 'h_cat' },
  { bg: '#8fd14f', head: 'САМИ СЕБЯ НЕ СЪЕДЯТ', sub: 'Пельмени Алёны. Сметана уже в пути.', scene: 'duo', img: 'k_pelmeni' },
  { bg: '#c48bf0', head: 'ШЕСТОЙ СТАКАН?', sub: 'Бабл-ти Мэй. Мы не осуждаем.', scene: 'rain', img: 'k_boba' },
];
const AD_SEC = 6;

function AdScene({ ad }: { ad: Ad }) {
  const at = (s: number): CSSProperties => ({ animationDelay: `${s}s`, animationFillMode: 'both' });
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: ad.bg }}>
      <span className="rays animate-rays absolute left-1/2 top-[38%] size-[34rem] -translate-x-1/2 -translate-y-1/2 opacity-80" />
      {ad.scene === 'rain' && Array.from({ length: 11 }, (_, i) => (
        <Icon key={i} n={ad.img} className="absolute top-0 size-12" style={{ left: `${(i * 37) % 92}%`, animation: `ad-fall ${1.5 + (i % 4) * 0.35}s linear ${i * 0.24}s infinite both` }} />
      ))}
      {ad.scene === 'pop' && <div className="absolute inset-x-0 top-3 flex justify-center" style={{ animation: 'ad-in .6s cubic-bezier(.2,1.5,.45,1) .5s both' }}><div className="relative animate-bob"><Icon n={ad.img} className="size-[8.6rem]" /><span className="absolute left-[3rem] top-[2.4rem] h-[1.5rem] w-[0.7rem] rounded-full bg-[#4a2018]" /><span className="absolute left-[4.9rem] top-[2.4rem] h-[1.5rem] w-[0.7rem] rounded-full bg-[#4a2018]" /></div></div>}
      {ad.scene === 'cat' && <div className="absolute inset-x-0 top-4 flex justify-center" style={{ animation: 'ad-walk 5.4s linear .3s both' }}><Icon n={ad.img} className="animate-bob size-[8rem]" /></div>}
      {ad.scene === 'duo' && <><Icon n={ad.img} className="absolute left-5 top-9 size-[7.2rem]" style={{ animation: 'ad-in .6s cubic-bezier(.2,1.5,.45,1) .5s both' }} /><Icon n="chef_pelmeni" className="absolute right-6 top-3 h-[9.4rem]" style={{ animation: 'ad-in .6s cubic-bezier(.2,1.5,.45,1) .9s both' }} /></>}
      <div className="absolute inset-x-2 bottom-3 text-center">
        <div className="ol ol-fat font-display text-[1.45rem] leading-none" style={{ animation: 'ad-in .5s cubic-bezier(.2,1.5,.45,1)', ...at(1.6) }}>{ad.head}</div>
        <div className="ol mt-2 text-[0.92rem] leading-tight" style={{ animation: 'fade-in .5s ease', ...at(3) }}>{ad.sub}</div>
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,#222_0_3px,#ddd_3px_5px,#666_5px_9px),repeating-linear-gradient(#111_0_2px,#eee_2px_4px)] bg-blend-difference" style={{ animation: 'noise .45s steps(6) both' }} />
    </div>
  );
}

export function TvModal() {
  const g = useGame();
  const [ad, setAd] = useState(-1);
  const [t, setT] = useState(0);
  const left = g.left(g.s.tvUntil);
  const wait = g.left(g.s.tvAt);
  const full = wait > 0;
  useEffect(() => {
    if (ad < 0) return;
    const t0 = performance.now();
    const id = setInterval(() => {
      const v = (performance.now() - t0) / 1000;
      setT(v);
      if (v < AD_SEC) return;
      clearInterval(id);
      game.watchTv();
      sfx('win');
      fx.confetti(60);
      setAd(-1);
      setT(0);
    }, 100);
    return () => clearInterval(id);
  }, [ad]);
  const playing = ad >= 0;
  return (
    <Modal title="Рекламная пауза" onClose={ui.close}>
      <div className="flex flex-col items-center gap-3 p-3 pt-8">
        <div className="relative w-full rounded-[1.6rem] border-[0.15rem] border-ink bg-gradient-to-b from-[#f4604f] to-[#cf3429] p-3 pb-4 shadow-[inset_0_0.2rem_0_#ffa695,inset_0_-0.5rem_0_#a5241d]">
          <span className="absolute -top-8 left-[38%] h-9 w-1.5 -rotate-[28deg] rounded-full border-[0.1rem] border-ink bg-[#b9c0c9]" />
          <span className="absolute -top-8 right-[38%] h-9 w-1.5 rotate-[28deg] rounded-full border-[0.1rem] border-ink bg-[#b9c0c9]" />
          <div className="relative h-[14.6rem] overflow-hidden rounded-[1.1rem] border-[0.15rem] border-[#3b1712] bg-[#2d3a44] shadow-[inset_0_0_1.4rem_rgba(0,0,0,.6)]">
            {playing ? <AdScene key={ad} ad={ADS[ad]} /> : (
              <div className="grid h-full place-items-center">
                <div className="flex flex-col items-center gap-2">
                  <svg viewBox="0 0 60 60" className="animate-pulse2 size-20"><path d="M16 9l34 21-34 21z" fill="#fff" stroke="#fff" strokeWidth="6" strokeLinejoin="round" /></svg>
                  {left > 0 && <span className="ol font-display text-[1.05rem]">×2 ещё {clock(left)}</span>}
                </div>
              </div>
            )}
          </div>
        </div>
        {playing ? <Bar p={t / AD_SEC} className="h-[1.2rem] w-full"><span className="ol font-display text-[0.76rem]">Награда через {Math.max(1, Math.ceil(AD_SEC - t))}</span></Bar> : (
          <>
            <p className="text-center text-[0.92rem] leading-snug">Посмотри ролик улицы, и весь доход <b className="font-display">удвоится на {TV_MIN} минуты</b>. Потом телевизору нужно остыть.</p>
            <Btn disabled={full} className={cn('px-8 py-2.5', !full && 'glint')} onClick={() => setAd(Math.floor(Math.random() * ADS.length))}><span className="ol text-[1.2rem]">{full ? `ОСТЫВАЕТ ${clock(wait)}` : 'СМОТРЕТЬ'}</span></Btn>
          </>
        )}
      </div>
    </Modal>
  );
}
