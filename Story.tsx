import { useEffect, useState } from 'react';
import { sfx } from '../game/audio';
import { cityOf, type Reward } from '../game/config';
import { BOSS_BY } from '../game/content';
import { game } from '../game/engine';
import { CAST, CHAPTERS, VILLAINS, chapterAt, type Line } from '../game/story';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { URLS } from '../world/sprites';
import { Btn, Face, Modal, Rewards } from './kit';
import { ui, useUi } from './store';

/* ---------- режиссура: какая сцена следует дальше ---------- */

let gift: Reward | null = null;

/** Вступление главы показываем один раз. */
export function playIntro() {
  const c = game.storyHere();
  if (!c || game.s.story.seen) return;
  game.s.story.seen = true;
  game.save();
  ui.talk(c.intro);
}

/** Все задачи главы выполнены: дуэль, развязка, награда, следующая глава. */
export function continueStory() {
  const c = game.storyHere();
  if (!c || !game.storyReady()) {
    ui.open('quests', 0);
    return;
  }
  const { boss } = c;
  if (boss && !game.s.story.won) {
    ui.talk(c.pre ?? [], () => ui.duel(boss, true));
    return;
  }
  ui.talk(c.outro, () => {
    const n = game.s.story.ch;
    gift = game.finishChapter();
    if (!gift) return;
    fx.confetti(130);
    sfx('win');
    ui.open('chapter', n);
  });
}

/* ---------- диалоги ---------- */

function Scene({ lines }: { lines: Line[] }) {
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  const [who, raw] = lines[i];
  const text = raw.split('{name}').join(game.s.player.name || 'шеф');
  const full = n >= text.length;
  useEffect(() => {
    let k = 0;
    const id = setInterval(() => {
      k++;
      setN(k);
      if (k % 3 === 0) sfx('talk');
      if (k >= text.length) clearInterval(id);
    }, 21);
    return () => clearInterval(id);
  }, [text]);
  const next = () => {
    if (!full) return setN(9999);
    sfx('click');
    if (i + 1 >= lines.length) return ui.endTalk();
    setN(0);
    setI(i + 1);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        next();
      } else if (e.key === 'Escape') ui.endTalk();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const foe = VILLAINS.includes(who);
  const { name, k } = CAST[who];
  return (
    <div className="animate-fade fixed inset-0 z-[58] bg-gradient-to-b from-[#2b1206]/35 via-[#2b1206]/55 to-[#2b1206]/90" onClick={next}>
      <div className="absolute bottom-0 left-1/2 h-full w-[25rem] -translate-x-1/2">
        <img
          key={who}
          src={URLS[k]}
          alt=""
          draggable={false}
          className={cn('absolute bottom-[8.6rem] h-[17.5rem] max-w-[21rem] object-contain object-bottom drop-shadow-[0_0.4rem_0.6rem_rgba(0,0,0,.4)]', foe ? 'right-1' : 'left-3')}
          style={{ animation: `${foe ? 'enter-r' : 'enter-l'} .38s cubic-bezier(.2,1.3,.4,1) both` }}
        />
        <div className="absolute inset-x-2.5 bottom-3 min-h-[8.2rem] rounded-[1.4rem] border-[0.14rem] border-[#7a2a12] bg-[#fff8e6] px-4 pb-5 pt-6 shadow-[inset_0_-0.4rem_0_#f3c48c,inset_0_0.15rem_0_#fff,0_0.4rem_1.2rem_rgba(0,0,0,.35)]">
          <span className={cn('absolute -top-[0.95rem] rounded-[0.7rem] border-[0.13rem] border-[#7a2a12] px-3 pb-1 pt-0.5', foe ? 'right-4 bg-[#e2523f]' : 'left-4 bg-[#f8923f]')}>
            <span className="ol font-display text-[1rem]">{name}</span>
          </span>
          <p className="min-h-[4.2rem] text-[1.08rem] leading-[1.32]" aria-live="polite">{text.slice(0, n)}</p>
          {full && <span className="absolute bottom-2 right-5 animate-[blink_.9s_ease-in-out_infinite] font-display text-[1.1rem] text-[#c9432b]">▼</span>}
        </div>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); sfx('click'); ui.endTalk(); }}
          className="absolute right-3 top-3 rounded-full border-[0.12rem] border-[#7a2a12] bg-[#fff8e6] px-3.5 py-1 text-[0.9rem] text-ink shadow-[0_0.2rem_0_rgba(0,0,0,.25)]"
        >
          Пропустить
        </button>
      </div>
    </div>
  );
}

export function Talk() {
  const { talk } = useUi();
  return talk && <Scene key={talk.lines[0][1]} lines={talk.lines} />;
}

/* ---------- итог главы ---------- */

export function ChapterModal({ n }: { n: number }) {
  const c = chapterAt(n);
  const next = chapterAt(n + 1);
  const move = next.city >= 0 && next.city !== c.city;
  const last = n === CHAPTERS.length - 1;
  const [r] = useState(gift);
  const close = () => {
    ui.close();
    if (move) ui.open('travel');
    else setTimeout(playIntro, 250);
  };
  return (
    <Modal title={n < CHAPTERS.length ? `Глава ${n + 1} пройдена` : 'История рассказана'} onClose={close}>
      <div className="flex flex-col items-center gap-3 overflow-hidden p-3.5 pb-4">
        <div className="relative flex h-[9.4rem] w-full items-end justify-center overflow-hidden rounded-[0.9rem] border-[0.1rem] border-[#a35c32] bg-gradient-to-b from-[#ffd873] to-[#ff9d4d]">
          <span className="rays animate-rays absolute left-1/2 top-1/2 size-[26rem] -translate-x-1/2 -translate-y-1/2" />
          <img src={URLS[CAST[c.who].k]} alt="" className="relative h-[8.6rem]" />
          {c.boss && <img src={URLS[BOSS_BY[c.boss].k]} alt="" className="golden relative h-[7.4rem]" />}
          <span className="ol absolute inset-x-0 top-2 text-center font-display text-[1.1rem]">«{c.title}»</span>
        </div>
        {r && <Rewards r={r} big />}
        {last && <p className="text-center text-[0.95rem] leading-snug">Главная история рассказана до конца. Но кухня не закрывается: впереди новые рассказы друзей, города и реванши.</p>}
        <div className="card flex w-full items-center gap-3 p-2.5 pb-3.5">
            <Face k={CAST[next.who].k} className="size-[3.4rem]" />
            <div>
              <p className="text-[0.78rem] leading-tight text-ink-soft">{move ? `Дальше: ${cityOf(next.city).name}` : last ? 'Новые истории' : 'Следующая глава'}</p>
              <p className="font-display text-[1rem] leading-tight text-[#7c2412]">«{next.title}»</p>
            </div>
          </div>
        <Btn className="px-9 py-2.5" onClick={close}><span className="ol text-[1.15rem]">{move ? 'В ДОРОГУ' : 'ДАЛЬШЕ'}</span></Btn>
      </div>
    </Modal>
  );
}
