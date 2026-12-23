import { useEffect, useState, type ReactNode } from 'react';
import { sfx } from '../game/audio';
import { STALLS, cityOf } from '../game/config';
import { BOSSES, BOSS_BY, DECOR, MEDAL_TOTAL } from '../game/content';
import { game, useGame } from '../game/engine';
import { duration, fmt } from '../game/format';
import { AVATARS, FRAMES, FREE_AVATARS, LEVEL_MAX, NAMES, NAME_MAX, RANK_COLOR, TITLES, cleanName, frameOf, levelGift, titleOf, xpNeed, type AvatarDef } from '../game/player';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { AvatarFrame, Bar, Btn, Face, Icon, LevelBadge, Modal, Rewards, StarRow, Tabs } from './kit';
import { ui } from './store';

const Head = ({ children }: { children: ReactNode }) => <p className="font-display text-[0.86rem] uppercase leading-tight text-[#7c2412]">{children}</p>;

function useAvatarOpen() {
  const g = useGame();
  return (a: AvatarDef) => (a.boss ? !!g.s.boss.wins[a.boss] : a.stall !== undefined ? g.s.stats.maxStalls > a.stall : (a.lvl ?? 1) <= g.s.player.lvl);
}
const avatarHint = (a: AvatarDef) => (a.boss ? `Победите босса: ${BOSS_BY[a.boss].name}` : a.stall !== undefined ? `Откройте киоск «${STALLS[a.stall].name}»` : `Нужен ${a.lvl} уровень`);

/* ---------------- имя ---------------- */

function NameInput({ value, onChange, onEnter }: { value: string; onChange: (v: string) => void; onEnter?: () => void }) {
  return (
    <span className="flex w-full items-stretch gap-1.5">
      <input
        value={value}
        maxLength={NAME_MAX}
        placeholder="Ваше имя"
        aria-label="Ваше имя"
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange(cleanName(e.target.value))}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') onEnter?.();
        }}
        className="min-w-0 flex-1 rounded-[0.8rem] border-[0.13rem] border-[#a35c32] bg-white px-3 py-2 text-center font-display text-[1.15rem] text-[#5e2811] outline-none [user-select:text] placeholder:text-[#d3b79a] focus:border-[#f8923f]"
      />
      <button type="button" aria-label="Случайное имя" onClick={() => { sfx('pop'); onChange(NAMES[Math.floor(Math.random() * NAMES.length)]); }} className="btn blue size-[2.9rem] shrink-0 rounded-[0.8rem] p-0 pb-[0.2rem]">
        <svg viewBox="0 0 24 24" className="size-[1.7rem]"><rect x="3" y="3" width="18" height="18" rx="4.5" fill="#fff" stroke="#17507f" strokeWidth="1.8" />{[[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.9" fill="#17507f" />)}</svg>
      </button>
    </span>
  );
}

/** Анкета шефа: появляется один раз, перед первой сценой сюжета. */
export function NameForm({ onDone }: { onDone: () => void }) {
  const p = game.s.player;
  const [name, setName] = useState(p.name);
  const [avatar, setAvatar] = useState(p.avatar);
  const ok = name.trim().length >= 2;
  const save = () => {
    if (!ok) return;
    p.name = name.trim();
    p.avatar = avatar;
    game.save();
    game.notify();
    sfx('win');
    fx.confetti(90);
    onDone();
  };
  return (
    <div className="animate-fade fixed inset-0 z-[57] grid place-items-center bg-[#2b1206]/60">
      <div role="dialog" aria-modal="true" aria-label="Как вас зовут, шеф?" className="panel animate-pop w-[23rem] px-2.5 pb-4 pt-3">
        <h2 className="ol pb-2.5 text-center font-display text-[1.35rem] uppercase leading-none">Как вас зовут, шеф?</h2>
        <div className="sheet flex flex-col items-center gap-3 p-3.5">
          <div className="relative grid h-[8.4rem] w-full place-items-center overflow-hidden rounded-[0.9rem] border-[0.1rem] border-[#a35c32] bg-gradient-to-b from-[#ffd873] to-[#ff9d4d]">
            <span className="rays animate-rays absolute left-1/2 top-1/2 size-[24rem] -translate-x-1/2 -translate-y-1/2" />
            <AvatarFrame key={avatar} k={avatar} lvl={p.lvl} className="animate-pop size-[6.6rem]" />
          </div>
          <div className="grid w-full grid-cols-9 gap-1">
            {FREE_AVATARS.map((k) => (
              <button key={k} type="button" aria-label="Выбрать портрет" aria-pressed={avatar === k} onClick={() => { sfx('pop'); setAvatar(k); }} className={cn('rounded-[0.75rem] transition-transform', avatar === k ? 'scale-110 ring-[0.18rem] ring-[#74c630]' : 'opacity-80')}>
                <Face k={k} className="aspect-square w-full" />
              </button>
            ))}
          </div>
          <NameInput value={name} onChange={setName} onEnter={save} />
          <p className="text-center text-[0.8rem] leading-tight text-ink-soft">Имя видно рядом с уровнем, и герои истории будут обращаться к вам именно так. Поменять можно в профиле.</p>
          <Btn disabled={!ok} className={cn('px-9 py-2.5', ok && 'glint')} onClick={save}><span className="ol text-[1.25rem]">НА КУХНЮ!</span></Btn>
        </div>
      </div>
    </div>
  );
}

/* ---------------- профиль ---------------- */

function Main() {
  const g = useGame();
  const { player: p, stats, boss } = g.s;
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(p.name);
  const max = p.lvl >= LEVEL_MAX;
  const need = xpNeed(p.lvl);
  const save = () => {
    if (name.trim().length < 2) return;
    p.name = name.trim();
    setEdit(false);
    g.save();
    g.notify();
    sfx('level');
  };
  const rows: [string, string][] = [
    ['Сила кухни', fmt(g.power())], ['Доход в секунду', fmt(g.autoRate())], ['Глав сюжета', String(stats.chapters)], ['Медалей', `${g.medalN} из ${MEDAL_TOTAL}`],
    ['Побед в дуэлях', String(stats.boss)], ['Лучшая серия', `×${stats.combo}`], ['Рангов S', String(stats.rankS)], ['Обслужено гостей', fmt(stats.served)],
    ['Город', cityOf(g.s.city).name], ['Время за плитой', duration(stats.sec)],
  ];
  return (
    <div className="flex flex-col gap-2.5">
      <div className="relative overflow-hidden rounded-[0.9rem] border-[0.1rem] border-[#a35c32] p-3" style={{ background: `linear-gradient(135deg, #fff6d8, ${frameOf(p.lvl).a})` }}>
        <span className="rays animate-rays absolute -left-20 -top-24 size-[22rem] opacity-70" />
        <div className="relative flex items-center gap-3">
          <span className="relative shrink-0">
            <AvatarFrame k={p.avatar} lvl={p.lvl} className="size-[6rem]" />
            <LevelBadge lvl={p.lvl} className="absolute -bottom-2 -right-3 size-[3.1rem] text-[1.25rem]" />
          </span>
          <div className="min-w-0 flex-1 pl-2">
            {edit ? <NameInput value={name} onChange={setName} onEnter={save} /> : (
              <button type="button" onClick={() => { sfx('click'); setName(p.name); setEdit(true); }} className="flex max-w-full items-center gap-1.5" aria-label="Изменить имя">
                <span className="truncate font-display text-[1.25rem] leading-tight text-[#5e2811]">{p.name || 'Шеф'}</span>
                <svg viewBox="0 0 24 24" className="size-[1.1rem] shrink-0"><path d="M4 20l1-5L16 4l4 4L9 19z" fill="#ffb52e" stroke="#5a2a16" strokeWidth="2" strokeLinejoin="round" /></svg>
              </button>
            )}
            {edit ? <Btn className="mt-1.5 w-full py-1.5" disabled={name.trim().length < 2} onClick={save}><span className="ol text-[0.9rem]">СОХРАНИТЬ</span></Btn> : (
              <>
                <p className="text-[0.92rem] leading-tight text-[#8a4a26]">{titleOf(p.lvl)}</p>
                <Bar p={max ? 1 : p.xp / need} tone="xp" className="mt-1.5 h-[1.25rem]"><span className="ol font-display text-[0.76rem] leading-none">{max ? 'МАКСИМУМ' : `${p.xp} / ${need} опыта`}</span></Bar>
                <p className="mt-1 text-[0.74rem] leading-tight text-[#8a4a26]">{max ? 'Выше только звёзды. И они наши.' : `До ${p.lvl + 1} уровня осталось ${need - p.xp}`}</p>
              </>
            )}
          </div>
        </div>
      </div>
      <p className="px-1 text-center text-[0.8rem] leading-tight text-ink-soft">Опыт дают задания и главы сюжета, а ещё дуэли с боссами. Каждый уровень: доход +1% и сила кухни +0,5%.</p>
      <div className="grid grid-cols-2 gap-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="card px-2.5 pb-2.5 pt-1.5">
            <span className="block text-[0.72rem] leading-tight text-ink-soft">{k}</span>
            <span className="block truncate font-display text-[0.95rem] leading-tight">{v}</span>
          </div>
        ))}
      </div>
      <div>
        <Head>Трофеи дуэлей</Head>
        <div className="mt-1.5 grid grid-cols-9 gap-1">
          {BOSSES.map((b) => {
            const r = boss.rank[b.id];
            return (
              <span key={b.id} className="relative" title={boss.wins[b.id] ? b.name : 'Ещё не побеждён'}>
                <Face k={b.k} dark={!boss.wins[b.id]} className="aspect-square w-full" />
                {r && <span className="ol absolute -bottom-1.5 -right-0.5 font-display text-[1rem] leading-none" style={{ color: RANK_COLOR[r] }}>{r}</span>}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Что ждёт впереди: ближайшие уровни и большие рубежи. */
function Road() {
  const g = useGame();
  const { lvl } = g.s.player;
  const near = Array.from({ length: 8 }, (_, k) => lvl + 1 + k);
  const far = [25, 50, 75, 100, 130, 160, 200].filter((l) => l > lvl + 8);
  const list = [...near, ...far].filter((l) => l <= LEVEL_MAX);
  if (!list.length) return <p className="py-10 text-center text-[1rem]">Вы достигли последнего уровня. Легенда!</p>;
  return (
    <div className="flex flex-col gap-1.5">
      {list.map((l) => {
        const title = TITLES.find((t) => t[0] === l);
        const frame = FRAMES.find((f) => f.lvl === l);
        const decor = DECOR.filter((d) => d.lvl === l && d.cost);
        const face = AVATARS.find((a) => a.lvl === l);
        const big = l % 25 === 0 || !!frame;
        return (
          <div key={l} className={cn('card flex items-center gap-2.5 p-2 pb-3', big && 'hot')}>
            <LevelBadge lvl={l} className="size-[2.9rem] shrink-0 text-[1.05rem]" />
            <div className="min-w-0 flex-1">
              <Rewards r={levelGift(l)} />
              {(title || frame || decor.length > 0 || face) && (
                <p className="mt-0.5 text-[0.78rem] leading-tight text-[#4d8a1f]">
                  {[title && `звание «${title[1]}»`, frame && `рамка «${frame.name}»`, ...decor.map((d) => `украшение «${d.name}»`), face && 'новый портрет'].filter(Boolean).join(', ')}
                </p>
              )}
            </div>
            {decor[0] && <Icon n={decor[0].k} className="size-9" />}
            {face && <Face k={face.k} className="size-9" />}
          </div>
        );
      })}
    </div>
  );
}

function Look() {
  const g = useGame();
  const open = useAvatarOpen();
  const p = g.s.player;
  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-center text-[0.84rem] leading-tight text-ink-soft">Портреты открываются за киоски, уровни и победы над боссами. Рамка меняется сама вместе с уровнем.</p>
      <div className="grid grid-cols-5 gap-2">
        {AVATARS.map((a) => {
          const ok = open(a);
          return (
            <button
              key={a.k}
              type="button"
              aria-label={ok ? 'Выбрать портрет' : avatarHint(a)}
              onClick={() => {
                if (!ok) {
                  sfx('poor');
                  ui.toast(avatarHint(a), 'k_lock');
                  return;
                }
                sfx('pop');
                p.avatar = a.k;
                g.save();
                g.notify();
              }}
              className={cn('relative rounded-[0.9rem] transition-transform active:scale-95', p.avatar === a.k && 'ring-[0.2rem] ring-[#74c630]')}
            >
              <Face k={a.k} dark={!ok} className="aspect-square w-full" />
              {!ok && <Icon n="k_lock" className="absolute bottom-0.5 right-0.5 size-6" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ProfileModal() {
  const [at, setAt] = useState(0);
  return (
    <Modal title="Профиль" icon="k_hat" onClose={ui.close} className="h-[min(88vh,41rem)]">
      <Tabs names={['ПРОФИЛЬ', 'УРОВНИ', 'ПОРТРЕТ']} at={at} onChange={setAt} />
      <div key={at} className="scroll min-h-0 flex-1 p-2.5">{[<Main key={0} />, <Road key={1} />, <Look key={2} />][at]}</div>
    </Modal>
  );
}

/* ---------------- новый уровень ---------------- */

export function LevelUpModal() {
  const g = useGame();
  const [got, setGot] = useState<ReturnType<typeof g.claimLevels>>(null);
  const lvl = got?.to ?? g.s.player.lvl;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const r = g.claimLevels();
    if (!r) return;
    setGot(r);
    setShown(r.from - 1);
  }, [g]);
  useEffect(() => {
    if (!got) return;
    sfx('star');
    fx.confetti(140);
    const step = Math.max(1, Math.ceil((got.to - got.from + 1) / 14));
    const id = setInterval(() => setShown((v) => {
      if (v >= got.to) {
        clearInterval(id);
        return v;
      }
      sfx('tick');
      return Math.min(got.to, v + step);
    }), 90);
    return () => clearInterval(id);
  }, [got]);
  if (!got) return null;
  const inRange = (l: number) => l >= got.from && l <= got.to;
  const title = [...TITLES].reverse().find((t) => inRange(t[0]) && t[0] > 1);
  const frame = [...FRAMES].reverse().find((f) => inRange(f.lvl) && f.lvl > 1);
  const decor = DECOR.filter((d) => d.cost && inRange(d.lvl));
  const chests = got.chests.length;
  const close = () => {
    fx.reward(got.total);
    ui.close();
  };
  return (
    <Modal title="Новый уровень!" onClose={close}>
      <div className="scroll relative flex flex-col items-center gap-3 overflow-x-hidden p-3.5">
        <div className="relative grid h-[11rem] w-full shrink-0 place-items-center overflow-hidden rounded-[0.9rem] border-[0.1rem] border-[#2b1a5e] bg-gradient-to-b from-[#4a3bb0] via-[#7a4fd0] to-[#f08ab0]">
          <span className="rays animate-rays absolute left-1/2 top-1/2 size-[30rem] -translate-x-1/2 -translate-y-1/2" />
          <LevelBadge lvl={shown} className="animate-pop relative size-[8.6rem] text-[3.4rem]" />
        </div>
        <p className="text-center text-[1rem] leading-tight">{g.s.player.name ? `${g.s.player.name}, вы растёте!` : 'Вы растёте!'} <span className="text-ink-soft">{titleOf(lvl)}</span></p>
        <Rewards r={got.total} big />
        {chests > 0 && <p className="flex items-center gap-1.5 text-[0.95rem]"><Icon n={got.chests.includes('royal') ? 'd_chest2' : 'd_chest'} className="size-8" />Сундуков: {chests}. Ждут на улице</p>}
        {(title || frame || decor.length > 0) && (
          <div className="card w-full p-2.5 pb-3.5 text-center text-[0.86rem] leading-snug">
            {title && <p>Новое звание: <b className="font-display text-[#7c2412]">{title[1]}</b></p>}
            {frame && <p>Новая рамка: <b className="font-display text-[#7c2412]">{frame.name}</b></p>}
            {decor.length > 0 && (
              <div>
                <p>В каталоге декора появилось:</p>
                <span className="mt-1 flex flex-wrap justify-center gap-1.5">{decor.map((d) => <Icon key={d.id} n={d.k} className="size-11" />)}</span>
              </div>
            )}
          </div>
        )}
        <StarRow n={5} className="text-[1.1rem]" />
        <Btn className="glint px-9 py-2.5" onClick={close}><span className="ol text-[1.2rem]">ЗАБРАТЬ</span></Btn>
      </div>
    </Modal>
  );
}
