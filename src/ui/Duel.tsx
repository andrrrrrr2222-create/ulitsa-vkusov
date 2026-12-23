import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type PointerEvent as RPointer } from 'react';
import { DuelStage, type Shot } from '../duel/stage';
import { sfx, sound } from '../game/audio';
import { STALLS, type Reward } from '../game/config';
import { BOSS_BY, type BossId, type Move } from '../game/content';
import { game } from '../game/engine';
import { RANK_COLOR, titleOf, xpNeed, type Rank } from '../game/player';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { URLS } from '../world/sprites';
import { AvatarFrame, Bar, Btn, Icon, LevelBadge, Price, Rewards } from './kit';
import { continueStory } from './Story';
import { ui } from './store';

const TIME = 80;
const MOVES: Record<Move, { name: string; hint: string; icon: string }> = {
  volley: { name: 'ЗАЛП', hint: 'Сбивай снаряды нажатием', icon: 'i_mega' },
  slam: { name: 'УДАР', hint: 'Жми на босса, когда кольца сойдутся', icon: 'k_hammer' },
  shuffle: { name: 'ВИХРЬ', hint: 'Блюда поменяются местами', icon: 'i_star' },
  fog: { name: 'ТЬМА', hint: 'Запоминай заказ, он скоро скроется', icon: 'p_lamp' },
  steal: { name: 'КРАЖА', hint: 'Отбей тарелку быстрыми нажатиями', icon: 'k_hand' },
  freeze: { name: 'ЗАМОРОЗКА', hint: 'Разбей лёд на тарелках', icon: 'p_bush_snow' },
  grey: { name: 'СЕРОСТЬ', hint: 'Блюда станут кубиками: помни, где что', icon: 'k_lock' },
  devour: { name: 'ПОЖИРАТЕЛЬ', hint: 'Жми изо всех сил!', icon: 'i_bolt' },
};
const ULT = ['Рисовый метеор', 'Цунами из бульона', 'Круассан возмездия', 'Бургер-небоскрёб', 'Тако-вулкан', 'Пицца-ураган', 'Тапиоковый шторм', 'Пельменная лавина'];
const PHASES = [['ЗАКУСКА', ''], ['ГЛАВНОЕ БЛЮДО', 'Гость входит во вкус'], ['ЯРОСТЬ!', 'Последний рывок']];

type TileState = { k: 'ok' | 'dirty' | 'ice' | 'gone'; n: number; t: number };
interface Fight {
  phase: 'ready' | 'count' | 'fight' | 'shift' | 'ult' | 'win' | 'lose';
  stage: 0 | 1 | 2;
  fed: number; time: number;
  /** Выдержка кухни, 0–100. */
  kitchen: number;
  /** Заказ: номера блюд по порядку. */
  seq: number[]; pos: number; wish: number; wishMax: number;
  /** Сколько секунд видно текущий заказ и сколько прошло с прошлой подачи. */
  age: number; quick: number;
  combo: number; best: number; miss: number; parry: number;
  tiles: TileState[];
  /** cell[блюдо] — клетка на столе. */
  cell: number[];
  hot: number; grey: number; fog: number; ult: number;
  move: { k: Move; t: number; d: number; used: boolean } | null;
  mash: { need: number; have: number } | null;
  atk: number; last: Move | null;
  sauce: number; tea: number;
  wait: number; count: number; panel: boolean;
  say: string; sayT: number;
}
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

function rankOf(s: Fight): Rank {
  const p = (s.kitchen >= 80 ? 2 : s.kitchen >= 45 ? 1 : 0) + (s.miss <= 1 ? 2 : s.miss <= 5 ? 1 : 0) + (s.best >= 40 ? 2 : s.best >= 20 ? 1 : 0) + (s.time >= 24 ? 2 : s.time >= 10 ? 1 : 0);
  return p >= 7 ? 'S' : p >= 5 ? 'A' : p >= 3 ? 'B' : 'C';
}

const Cube = () => (
  <svg viewBox="0 0 60 60" className="size-full"><g stroke="#3a3a3f" strokeWidth="3" strokeLinejoin="round"><path d="M30 6l22 11v25L30 54 8 42V17z" fill="#9a9a9e" /><path d="M8 17l22 11 22-11L30 6z" fill="#cfd2d4" /><path d="M30 28v26" /></g></svg>
);

export function Duel({ id, story }: { id: BossId; story: boolean }) {
  const d = BOSS_BY[id];
  const [round, again] = useState(0);
  const spec = useMemo(() => ({ ...game.foe(id, story), power: game.power() }), [id, story, round]);
  /** Блюда для подачи: самые прокачанные киоски, но не меньше трёх. */
  const dishes = useMemo(() => {
    const open = STALLS.map((_, i) => i).filter((i) => game.s.stalls[i].level > 0).sort((a, b) => game.s.stalls[b].level - game.s.stalls[a].level).slice(0, 6);
    for (let i = 0; open.length < 3; i++) if (!open.includes(i)) open.push(i);
    return open.sort((a, b) => a - b);
  }, [round]);
  const star = useMemo(() => dishes.reduce((a, b) => (game.s.stalls[b].level > game.s.stalls[a].level ? b : a), dishes[0]), [dishes]);
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const stage = useRef<DuelStage | null>(null);
  const uid = useRef(0);
  const prize = useRef<Reward | null>(null);
  const rank = useRef<Rank>('C');
  const seen = useRef(new Set<Move>());
  const blank = (): Fight => ({
    phase: 'ready', stage: 0, fed: 0, time: TIME, kitchen: 100, seq: [], pos: 0, wish: 0, wishMax: 1, age: 0, quick: 0, combo: 0, best: 0, miss: 0, parry: 0,
    tiles: dishes.map(() => ({ k: 'ok', n: 0, t: 0 })), cell: dishes.map((_, i) => i), hot: 0, grey: 0, fog: 0, ult: 0, move: null, mash: null, atk: 5, last: null, sauce: 0, tea: 0,
    wait: 0, count: 3, panel: false, say: '', sayT: 0,
  });
  const f = useRef<Fight>(blank());

  const speak = (text: string, t = 1.2) => {
    f.current.say = text;
    f.current.sayT = t;
  };
  const center = (k: number): [number, number] => {
    const r = cells.current[k]?.getBoundingClientRect();
    return r ? [r.x + r.width / 2, r.y + r.height / 2] : [innerWidth / 2, innerHeight * 0.8];
  };
  const newWish = () => {
    const s = f.current;
    const len = s.stage === 0 ? (Math.random() < 0.25 ? 2 : 1) : s.stage === 1 ? 1 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 3);
    const last = s.seq[s.seq.length - 1];
    s.seq = [];
    for (let k = 0; k < len; k++) s.seq.push(pick(dishes.map((_, n) => n).filter((n) => n !== (k ? s.seq[k - 1] : last))));
    s.pos = 0;
    s.age = 0;
    s.quick = 0;
    s.wishMax = s.wish = spec.wish * (1 + (len - 1) * 0.55);
  };

  const finish = (win: boolean) => {
    const s = f.current;
    const g = stage.current!;
    s.phase = win ? 'win' : 'lose';
    s.move = null;
    s.mash = null;
    g.ring = null;
    g.shots = [];
    g.suck = 0;
    g.stun = 0;
    g.danger = 0;
    s.wait = win ? 2.5 : 1.7;
    rank.current = rankOf(s);
    prize.current = game.endDuel(id, story, { win, combo: s.best, parry: s.parry, clean: s.miss === 0 && s.kitchen >= 100, rank: rank.current });
    sound.finish(win);
    if (win) {
      s.fed = spec.hp;
      sfx('win');
      g.party();
      g.say('ГОСТЬ СЫТ!', pick(d.yum), '#a6f26a', 2.4);
      fx.confetti(180);
    } else {
      g.play('lose', 6);
      g.dark = 1;
      g.say('КУХНЯ НЕ ВЫДЕРЖАЛА', '', '#ff8a6b', 1.6);
      sfx('roar');
    }
  };
  const hurt = (n: number) => {
    const s = f.current;
    s.kitchen = Math.max(0, s.kitchen - n);
    s.combo = Math.floor(s.combo / 2);
    sfx('hurt');
    if (s.kitchen <= 0) finish(false);
  };
  const feed = (n: number) => {
    const s = f.current;
    if (s.phase === 'win' || s.phase === 'lose') return;
    s.fed += n;
    if (s.fed >= spec.hp) return finish(true);
    if (s.stage < 2 && s.fed >= (spec.hp * (s.stage + 1)) / 3 && s.phase !== 'ult') shift();
  };
  const shift = () => {
    const s = f.current;
    const g = stage.current!;
    s.stage = (s.stage + 1) as 1 | 2;
    s.phase = 'shift';
    s.wait = 1.7;
    s.move = null;
    s.mash = null;
    s.fog = s.grey = 0;
    s.time = Math.min(TIME, s.time + 8);
    s.tiles.forEach((t) => Object.assign(t, { k: 'ok', n: 0 }));
    g.ring = null;
    g.shots = [];
    g.suck = 0;
    g.dark = 0;
    g.play('roar', 1.6);
    g.stomp(true);
    g.rage = s.stage === 2 ? 1 : 0;
    g.hype = 1;
    const [name, sub] = PHASES[s.stage];
    g.say(name, s.stage === 2 ? d.rage : sub, s.stage === 2 ? '#ff7a4d' : '#ffe14d', 1.65);
    sound.boss(s.stage + 1);
    sfx('roar');
  };

  /* ---------- приёмы босса ---------- */
  const dirty = (k: number, kind: 'dirty' | 'ice' | 'gone', n: number, t: number) => {
    f.current.tiles[k] = { k: kind, n, t };
  };
  const free = () => dishes.map((_, k) => k).filter((k) => f.current.tiles[k].k === 'ok').sort(() => Math.random() - 0.5);
  const attack = () => {
    const s = f.current;
    const g = stage.current!;
    const list = d.moves[s.stage].filter((m) => m !== s.last || d.moves[s.stage].length === 1);
    const k = pick(list);
    s.last = k;
    const first = !seen.current.has(k);
    seen.current.add(k);
    g.say(MOVES[k].name + '!', first ? MOVES[k].hint : '', '#ff9d7a', first ? 1.7 : 0.95, first);
    s.atk = [6.6, 5.2, 4][s.stage] + Math.random() * 1.8;
    if (k === 'volley') {
      const n = Math.min(dishes.length, 2 + s.stage);
      const [x0, y0] = g.mouth;
      const fly = 1.75 - s.stage * 0.18;
      dishes.map((_, q) => q).sort(() => Math.random() - 0.5).slice(0, n).forEach((q, i) => {
        const [x1, y1] = center(q);
        g.shots.push({ id: ++uid.current, tile: q, x0, y0, x1, y1, t: -0.25 - i * 0.36, d: fly, x: x0, y: y0, r: 23 });
      });
      g.play('volley', 0.55);
      sfx('whoosh');
    } else if (k === 'slam') {
      s.move = { k, t: 0, d: 1.35 - s.stage * 0.11, used: false };
      g.play('slam', s.move.d);
      sfx('charge');
    } else if (k === 'shuffle') {
      s.move = { k, t: 0, d: 0.75, used: false };
      g.play('shuffle', 0.9);
      sfx('whoosh');
    } else if (k === 'fog') {
      s.fog = 9;
      g.play('fog', 0.9);
      sfx('whoosh');
    } else if (k === 'steal') {
      for (const q of free().slice(0, s.stage > 1 ? 2 : 1)) dirty(q, 'gone', 5, 7);
      g.play('steal', 0.6);
      sfx('splat');
    } else if (k === 'freeze') {
      for (const q of free().slice(0, 2 + (s.stage > 1 ? 1 : 0))) dirty(q, 'ice', 3, 8);
      g.play('freeze', 0.7);
      g.blink(0.4, '#bff0ff');
      sfx('ice');
    } else if (k === 'grey') {
      s.grey = 5.5;
      g.play('grey', 0.7);
      g.blink(0.35, '#b9b9bd');
      sfx('splat');
    } else {
      s.move = { k, t: 0, d: 3.6, used: false };
      s.mash = { need: 15 + s.stage * 2, have: 0 };
      g.suck = 1;
      g.play('devour', 3.6);
      sfx('roar');
    }
  };
  const parry = () => {
    const s = f.current;
    const g = stage.current!;
    const m = s.move;
    if (!m || m.k !== 'slam' || m.used) return false;
    const left = m.d - m.t;
    m.used = true;
    if (left > 0.27) {
      sfx('poor');
      return true;
    }
    s.move = null;
    g.ring = null;
    if (left <= 0.17) {
      s.parry++;
      s.combo += 2;
      s.best = Math.max(s.best, s.combo);
      s.ult = Math.min(100, s.ult + 16);
      g.stun = 3.4;
      g.parried();
      g.say('ПАРИРОВАНО!', 'Гость оглушён: подавай!', '#8fe8ff', 1.3);
      sfx('parry');
    } else {
      s.ult = Math.min(100, s.ult + 5);
      g.stomp(false);
      g.say('БЛОК', '', '#fff', 0.8, false);
      sfx('slam');
    }
    return true;
  };
  const mashTap = () => {
    const s = f.current;
    const g = stage.current!;
    if (!s.mash) return;
    s.mash.have++;
    sfx('tap');
    g.shake(0.8);
    if (s.mash.have < s.mash.need) return;
    s.mash = null;
    s.move = null;
    g.suck = 0;
    g.play('roar', 0.7);
    g.stun = 3;
    s.ult = Math.min(100, s.ult + 12);
    g.say('ПОДАВИЛСЯ!', '', '#a6f26a', 1.1);
    const [x, y] = g.mouth;
    g.burst(x, y, 40, ['#fff', '#ffe14d', '#ffb14a'], 44);
    sfx('crit');
    feed(spec.hp * 0.025);
  };

  /* ---------- ход боя ---------- */
  const step = (dt: number) => {
    const s = f.current;
    const g = stage.current!;
    s.time -= dt;
    s.hot = Math.max(0, s.hot - dt);
    s.grey = Math.max(0, s.grey - dt);
    s.fog = Math.max(0, s.fog - dt);
    g.dark += ((s.fog > 0 ? 1 : 0) - g.dark) * Math.min(1, dt * 5);
    g.stun = Math.max(0, g.stun - dt);
    g.danger = Math.max(0, (34 - s.kitchen) / 34);
    sound.hurry = s.time < 12;
    for (const t of s.tiles) if ((t.k === 'ice' || t.k === 'gone') && (t.t -= dt) <= 0) Object.assign(t, { k: 'ok', n: 0 });

    if (!s.mash) {
      s.wish -= dt * (g.stun > 0 ? 0.3 : 1);
      s.age += dt;
      s.quick += dt;
      if (s.wish <= 0) {
        s.miss++;
        s.combo = 0;
        speak(d.slow);
        newWish();
        hurt(9);
        if (f.current.phase !== 'fight') return;
      }
    }
    for (const q of g.shots) {
      q.t += dt;
      const p = Math.max(0, q.t) / q.d;
      q.x = q.x0 + (q.x1 - q.x0) * p;
      q.y = q.y0 + (q.y1 - q.y0) * p - Math.sin(p * Math.PI) * innerHeight * 0.13;
    }
    const landed = g.shots.filter((q) => q.t >= q.d);
    if (landed.length) {
      g.shots = g.shots.filter((q) => q.t < q.d);
      for (const q of landed) {
        dirty(q.tile, 'dirty', 3, 0);
        g.splash(q.x1, q.y1);
        sfx('splat');
        hurt(8);
        if (f.current.phase !== 'fight') return;
      }
    }
    const m = s.move;
    if (m) {
      m.t += dt;
      if (m.k === 'slam') {
        const left = m.d - m.t;
        g.ring = { q: 1 + Math.max(-0.06, left / m.d) * 1.7, ok: left <= 0.27 && !m.used, dead: m.used };
        if (left < -0.09) {
          s.move = null;
          g.ring = null;
          g.stomp(true);
          sfx('slam');
          for (const q of free().slice(0, 2)) dirty(q, 'dirty', 2, 0);
          s.miss++;
          hurt(20);
          if (f.current.phase !== 'fight') return;
        }
      } else if (m.k === 'shuffle' && m.t > 0.45 && !m.used) {
        m.used = true;
        const old = s.cell.join();
        do s.cell = [...s.cell].sort(() => Math.random() - 0.5);
        while (s.cell.join() === old);
      } else if (m.k === 'devour' && m.t >= m.d) {
        s.mash = null;
        g.suck = 0;
        g.stomp(true);
        g.say('НЕ УСПЕЛИ', '', '#ff8a6b', 1, false);
        s.miss++;
        hurt(24);
        if (f.current.phase !== 'fight') return;
      }
      if (s.move && m.k !== 'slam' && m.t >= m.d) s.move = null;
    }
    if (!s.move && !g.shots.length && g.stun <= 0 && (s.atk -= dt) <= 0) attack();
    if (s.time <= 0) finish(false);
  };

  useLayoutEffect(() => {
    const g = new DuelStage(back.current!, front.current!, id);
    stage.current = g;
    if (import.meta.env.DEV) Object.assign(window, { __stage: g });
    const fit = () => g.resize((strip.current?.getBoundingClientRect().top ?? innerHeight * 0.66) - 8, top.current?.getBoundingClientRect().bottom ?? 70);
    fit();
    window.addEventListener('resize', fit);
    sound.warm('boss');
    sound.boss(0);
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const real = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = f.current;
      g.update(real);
      s.sayT -= real;
      if (s.phase === 'count') {
        s.wait -= real;
        if (s.wait <= 0) {
          s.count--;
          s.wait = 0.62;
          if (s.count > 0) {
            g.say(String(s.count), '', '#fff', 0.55);
            sfx('count');
          } else {
            s.phase = 'fight';
            newWish();
            g.say('К ПЛИТЕ!', '', '#ffe14d', 0.9);
            g.hype = 0.8;
            sound.boss(1);
            sfx('go');
          }
        }
      } else if (s.phase === 'fight') step(real * g.speed);
      else if (s.phase === 'shift') {
        s.wait -= real;
        if (s.wait <= 0) {
          s.phase = 'fight';
          s.atk = 2.2;
          newWish();
        }
      } else if ((s.phase === 'win' || s.phase === 'lose') && !s.panel) {
        s.wait -= real;
        if (s.wait <= 0) {
          s.panel = true;
          if (s.phase === 'win') sfx('star');
        }
      }
      g.draw();
      draw();
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      sound.hurry = false;
    };
  }, [round]);
  useEffect(() => () => {
    if (f.current.phase !== 'win' && f.current.phase !== 'lose') sound.theme();
  }, []);

  /* ---------- действия игрока ---------- */
  const start = () => {
    if (!game.startDuel(story)) return ui.toast('Нет сил на дуэль: подождите или загляните в лавку', 'i_bolt');
    f.current = { ...blank(), phase: 'count', count: 4, wait: 1.05 };
    stage.current!.enter();
    sfx('roar');
    draw();
  };
  const serve = (k: number) => {
    const s = f.current;
    const g = stage.current!;
    if (s.phase !== 'fight' || s.mash) return;
    const t = s.tiles[k];
    const [x, y] = center(k);
    if (t.k !== 'ok') {
      t.n--;
      sfx(t.k === 'ice' ? 'ice' : t.k === 'gone' ? 'tap' : 'broom');
      g.burst(x, y, 7, t.k === 'ice' ? ['#dff8ff', '#8fe2ff'] : ['#fff', d.shot], 13);
      if (t.n <= 0) t.k = 'ok';
      return;
    }
    if (s.seq[s.pos] !== k) {
      s.miss++;
      s.combo = 0;
      speak(d.bad);
      sfx('poor');
      g.shake(1.4);
      hurt(6);
      return;
    }
    const fast = s.quick < 0.52;
    s.combo++;
    s.best = Math.max(s.best, s.combo);
    s.pos++;
    s.quick = 0;
    const crit = fast || s.combo % 10 === 0;
    s.ult = Math.min(100, s.ult + (crit ? 4 : 3));
    const food = `k_${STALLS[dishes[k]].id}`;
    const dmg = spec.power * (1 + 0.035 * Math.min(30, s.combo)) * (s.hot > 0 ? 2 : 1) * (g.stun > 0 ? 1.7 : 1) * (crit ? 1.3 : 1);
    const combo = s.combo;
    g.throwFood(food, x, y, crit, () => {
      g.bite(`${Math.round((dmg / spec.hp) * 1000) / 10}%`, crit, combo, food);
      sfx(crit ? 'crit' : 'hit', combo);
      feed(dmg);
    });
    if ([10, 20, 30, 50, 75, 100].includes(combo)) g.say(`СЕРИЯ ×${combo}!`, '', '#ffe14d', 0.9, false);
    if (s.pos >= s.seq.length) {
      if (s.seq.length > 2) {
        s.time = Math.min(TIME, s.time + 1);
        speak(pick(d.yum));
      } else if (Math.random() < 0.18) speak(pick(d.yum), 0.9);
      newWish();
    }
  };
  const ultimate = () => {
    const s = f.current;
    const g = stage.current!;
    if (s.phase !== 'fight' || s.ult < 100 || s.mash) return;
    s.ult = 0;
    s.phase = 'ult';
    s.move = null;
    g.ring = null;
    g.shots = [];
    const food = `k_${STALLS[star].id}`;
    g.cutin(`chef_${STALLS[star].id}`, food, ULT[star], 1.35);
    sfx('charge');
    setTimeout(() => {
      if (stage.current !== g) return;
      sfx('whoosh');
      g.drop(food, () => {
        sfx('ultra');
        const cur = f.current;
        cur.combo += 3;
        cur.best = Math.max(cur.best, cur.combo);
        cur.phase = 'fight';
        cur.atk = Math.max(cur.atk, 3);
        g.stun = 1.6;
        g.say('−9% ГОЛОДА!', '', '#ffe14d', 0.9);
        feed(spec.hp * 0.09);
      });
    }, 1300);
  };
  const sauceCost = 12 + f.current.sauce * 12;
  const teaCost = 15 + f.current.tea * 15;
  const sauce = () => {
    if (f.current.phase !== 'fight' || !game.pay('soda', sauceCost)) return;
    f.current.sauce++;
    f.current.hot = 7;
    stage.current!.blink(0.4, '#ff7a3c');
    stage.current!.say('ОСТРО! УРОН ×2', '', '#ffb14a', 0.9, false);
    sfx('charge');
  };
  const tea = () => {
    if (f.current.phase !== 'fight' || !game.pay('soda', teaCost)) return;
    f.current.tea++;
    f.current.kitchen = Math.min(100, f.current.kitchen + 25);
    f.current.time = Math.min(TIME, f.current.time + 5);
    stage.current!.blink(0.3, '#a6f26a');
    sfx('level');
  };
  /** Снаряды и удар босса перехватываем раньше кнопок: они летят поверх стола. */
  const touch = (e: RPointer) => {
    const s = f.current;
    const g = stage.current;
    if (!g || s.phase !== 'fight') return;
    const hit = g.shots.filter((q) => q.t > 0).map((q): [Shot, number] => [q, Math.hypot(q.x - e.clientX, q.y - e.clientY)]).sort((a, b) => a[1] - b[1])[0];
    if (hit && hit[1] < hit[0].r + 26) {
      e.stopPropagation();
      g.shots = g.shots.filter((q) => q !== hit[0]);
      g.swat(hit[0]);
      s.combo++;
      s.best = Math.max(s.best, s.combo);
      s.ult = Math.min(100, s.ult + 4);
      sfx('pop');
      return;
    }
    const [x, y, r] = g.core;
    if (s.move?.k === 'slam' && Math.hypot(e.clientX - x, e.clientY - y) < r * 1.7 && parry()) e.stopPropagation();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const s = f.current;
      if (s.phase !== 'fight') return;
      if (s.mash) return mashTap();
      const n = Number(e.key) - 1;
      const k = s.cell.indexOf(n);
      if (k >= 0) serve(k);
      else if (e.key === ' ') {
        e.preventDefault();
        if (!parry()) ultimate();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const s = f.current;
  const full = Math.min(1, s.fed / spec.hp);
  const weak = spec.power < spec.rec * 0.85;
  const rows = Math.ceil(dishes.length / 3);
  const p = game.s.player;
  const hidden = s.fog > 0 && s.age > 0.7 + s.seq.length * 0.45;
  const moves = [...new Set(d.moves.flat())];
  const leave = () => {
    ui.endDuel();
    if (story && s.phase === 'win') continueStory();
    else if (!story) ui.open('quests', 2);
  };
  const live = s.phase === 'fight';
  return (
    <div className="animate-fade fixed inset-0 z-[46] touch-none select-none overflow-hidden bg-black" onPointerDownCapture={touch}>
      <canvas ref={back} className="absolute inset-0 size-full" />

      <div className={cn('absolute left-1/2 top-0 flex h-full w-[25rem] -translate-x-1/2 flex-col px-2 pb-2.5 pt-2 transition-opacity duration-300', s.phase === 'ready' && 'opacity-0')}>
        {/* сытость, выдержка кухни и время */}
        <div ref={top} className="flex flex-col gap-1">
          <div className="flex items-end justify-between px-1">
            <span className="ol ol-fat font-display text-[1.15rem] uppercase leading-none">{d.name}</span>
            <span className={cn('ol ol-fat font-display text-[1.7rem] leading-none tabular-nums', s.time < 12 && live && 'animate-pulse2 !text-[#ff9d8a]')}>{Math.max(0, Math.ceil(s.time))}</span>
          </div>
          <div className="relative h-[1.75rem] overflow-hidden rounded-[0.7rem] border-[0.16rem] border-[#2a120d] bg-[#3b1a12] shadow-[0_0.2rem_0_rgba(0,0,0,.35)]">
            <div className="h-full" style={{ width: `${full * 100}%`, transition: 'width .18s ease-out', background: s.stage === 2 ? 'linear-gradient(#ffc04a 45%,#ff7a2c 47%,#e2431c)' : 'linear-gradient(#c9f77a 45%,#86d33a 47%,#5fae22)' }} />
            {[1, 2].map((k) => <span key={k} className="absolute inset-y-0 w-[0.16rem] bg-[#2a120d]" style={{ left: `${(k * 100) / 3}%` }} />)}
            <span className="ol absolute inset-0 grid place-items-center font-display text-[0.95rem]">СЫТОСТЬ {Math.floor(full * 100)}%</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Icon n="k_hat" className="size-[1.5rem]" />
            <div className="relative h-[1rem] flex-1 overflow-hidden rounded-full border-[0.12rem] border-[#2a120d] bg-[#3b1a12]">
              <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${s.kitchen}%`, background: s.kitchen < 34 ? 'linear-gradient(#ff9a86 45%,#f0453a 47%)' : 'linear-gradient(#ffb3c0 45%,#ff5c74 47%)' }} />
              <span className="ol absolute inset-0 grid place-items-center font-display text-[0.66rem] leading-none">КУХНЯ {Math.ceil(s.kitchen)}</span>
            </div>
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          {s.sayT > 0 && <div key={s.say} className="animate-pop absolute left-0 top-2 max-w-[11rem] rounded-[1rem] border-[0.12rem] border-ink bg-white px-3 py-1.5 text-[0.95rem] leading-tight">{s.say}</div>}
          {s.combo > 1 && live && (
            <div key={s.combo} className="animate-pop absolute bottom-1 left-0 text-left">
              <span className="ol block font-display text-[0.76rem] leading-none">СЕРИЯ</span>
              <span className="ol ol-fat font-display leading-none" style={{ fontSize: `${Math.min(3.4, 2 + s.combo * 0.03)}rem`, color: s.combo >= 30 ? '#ff9d3c' : s.combo >= 10 ? '#ffd23c' : '#fff' }}>×{s.combo}</span>
            </div>
          )}
          {s.hot > 0 && <span className="ol absolute bottom-2 right-0 font-display text-[1rem] text-[#ffb14a]">ОСТРО ×2 {Math.ceil(s.hot)}</span>}
        </div>

        {/* заказ */}
        <div ref={strip} className={cn('relative mx-auto mb-1.5 flex h-[4.1rem] min-w-[9rem] items-center justify-center gap-1.5 rounded-[1.2rem] border-[0.15rem] border-ink bg-[#fffaf0] px-2 pb-[0.75rem] pt-1.5 shadow-[0_0.25rem_0_rgba(0,0,0,.35)] transition-opacity', !live && 'opacity-0')}>
          <span className="absolute -top-[0.62rem] left-1/2 -ml-2 size-4 rotate-45 border-l-[0.15rem] border-t-[0.15rem] border-ink bg-[#fffaf0]" />
          {s.seq.map((k, q) => (
            <span key={q} className={cn('relative grid size-[2.75rem] place-items-center rounded-[0.8rem] transition-transform duration-100', q === s.pos ? 'scale-110 bg-[#ffe08a] ring-[0.17rem] ring-[#f8923f]' : 'bg-[#f3e6cc]', q < s.pos && 'scale-90 opacity-30')} data-want={q === s.pos ? k : undefined}>
              {hidden && q >= s.pos ? <span className="font-display text-[1.7rem] text-[#6b4a8a]">?</span> : <Icon n={`k_${STALLS[dishes[k]].id}`} className="size-[2.2rem]" />}
            </span>
          ))}
          <span className="absolute inset-x-3 bottom-[0.28rem] h-[0.38rem] overflow-hidden rounded-full bg-[#e6d6b8]"><span className={cn('block h-full rounded-full', s.wish / s.wishMax < 0.35 ? 'bg-[#ee4a30]' : 'bg-[#74c630]')} style={{ width: `${Math.max(0, s.wish / s.wishMax) * 100}%` }} /></span>
        </div>

        {/* стол с блюдами: клетки меняются местами, поэтому расставлены абсолютно */}
        <div className="relative shrink-0" style={{ height: `${rows * 4.75}rem` }}>
          {dishes.map((i, k) => {
            const t = s.tiles[k];
            const c = s.cell[k];
            return (
              <button
                key={i}
                ref={(el) => { cells.current[k] = el; }}
                type="button"
                aria-label={STALLS[i].name}
                data-dish={k}
                onPointerDown={() => serve(k)}
                className="absolute h-[4.75rem] w-1/3 p-[0.2rem] transition-[left,top] duration-300"
                style={{ left: `${(c % 3) * 33.333}%`, top: `${Math.floor(c / 3) * 4.75}rem` }}
              >
                <span className="tile relative block size-full overflow-hidden">
                  <span className={cn('absolute left-1/2 top-[0.28rem] size-[3.35rem] -translate-x-1/2 transition-opacity', t.k === 'gone' && 'opacity-0')}>{s.grey > 0 ? <Cube /> : <Icon n={`k_${STALLS[i].id}`} className="size-full" />}</span>
                  {t.k === 'dirty' && <span className="absolute inset-0 grid place-items-center" style={{ background: `${d.shot}e8` }}><span className="ol text-center font-display text-[0.76rem] leading-tight">ОТМОЙ<br /><span className="text-[1.25rem]">{t.n}</span></span></span>}
                  {t.k === 'ice' && <span className="absolute inset-0 grid place-items-center bg-[linear-gradient(135deg,rgba(220,248,255,.92),rgba(110,200,245,.82)_55%,rgba(220,248,255,.9))]"><span className="ol text-center font-display text-[0.76rem] leading-tight">ЛЁД<br /><span className="text-[1.25rem]">{t.n}</span></span></span>}
                  {t.k === 'gone' && <span className="absolute inset-0 grid place-items-center bg-[#4b3a4f]/85"><Icon n="b_raccoon" className="absolute -bottom-3 size-[3.6rem] opacity-90" /><span className="ol relative -mt-3 text-center font-display text-[0.76rem] leading-tight">ОТДАЙ!<br /><span className="text-[1.25rem]">{t.n}</span></span></span>}
                  <span className="absolute left-1.5 top-0.5 hidden font-display text-[0.7rem] text-[#b1602f]/60 [@media(hover:hover)]:block">{c + 1}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* усиления и коронное блюдо */}
        <div className="mt-1 flex h-[3.1rem] shrink-0 items-stretch gap-1.5">
          <Btn tone={game.s.soda >= sauceCost ? 'red' : 'grey'} disabled={!live} onClick={sauce} className="w-[5.1rem] flex-col gap-0 p-0 pb-[0.25rem]" label="Острый соус: двойной урон на 7 секунд">
            <span className="ol text-[0.68rem] leading-none">СОУС ×2</span><Price icon="i_soda" n={sauceCost} className="text-[0.86rem]" />
          </Btn>
          <button type="button" aria-label="Коронное блюдо" onClick={ultimate} disabled={!live} className={cn('relative flex-1 overflow-hidden rounded-[0.95rem] border-[0.16rem] border-[#2a120d] bg-[#3b1a4a] shadow-[0_0.2rem_0_rgba(0,0,0,.35)]', s.ult >= 100 && 'glint animate-pulse2 border-[#fff2a6]')}>
            <span className="absolute inset-y-0 left-0" style={{ width: `${s.ult}%`, transition: 'width .2s', background: s.ult >= 100 ? 'linear-gradient(#fff3a0,#ffb52e 60%,#ff7a2c)' : 'linear-gradient(#c89bff 45%,#8a4fe0 47%)' }} />
            <span className="relative flex h-full items-center justify-center gap-1.5">
              <Icon n={`k_${STALLS[star].id}`} className="size-[2rem]" />
              <span className="ol font-display text-[0.92rem] leading-none">{s.ult >= 100 ? 'КОРОННОЕ!' : `${Math.floor(s.ult)}%`}</span>
            </span>
          </button>
          <Btn tone={game.s.soda >= teaCost ? 'blue' : 'grey'} disabled={!live} onClick={tea} className="w-[5.1rem] flex-col gap-0 p-0 pb-[0.25rem]" label="Чай: кухня +25 и 5 секунд">
            <span className="ol text-[0.68rem] leading-none">ЧАЙ +25</span><Price icon="i_soda" n={teaCost} className="text-[0.86rem]" />
          </Btn>
        </div>
      </div>

      <canvas ref={front} className="pointer-events-none absolute inset-0 size-full" />

      {s.mash && (
        <button type="button" onPointerDown={mashTap} className="absolute inset-0 flex flex-col items-center justify-end pb-[9vh]">
          <span className="btn red animate-[mash_.18s_linear_infinite] h-[7.5rem] w-[17rem] flex-col rounded-[2rem]"><span className="ol ol-fat text-[2.6rem] leading-none">ЖМИ!</span><span className="ol text-[1.05rem] leading-none">{s.mash.need - s.mash.have}</span></span>
          <span className="mt-3 h-[1.3rem] w-[17rem] overflow-hidden rounded-full border-[0.15rem] border-[#2a120d] bg-[#3b1a12]"><span className="block h-full bg-[linear-gradient(#fff3a0,#ff9a2e)]" style={{ width: `${(s.mash.have / s.mash.need) * 100}%` }} /></span>
        </button>
      )}

      {s.phase === 'ready' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[radial-gradient(circle,rgba(20,8,30,.35),rgba(20,8,30,.86))] px-2">
          <div className="relative h-[13.5rem] w-full max-w-[34rem]">
            <span className="rays animate-rays absolute left-1/2 top-1/2 size-[34rem] -translate-x-1/2 -translate-y-1/2 opacity-40" />
            <div className="absolute bottom-6 left-0 flex w-[48%] flex-col items-center" style={{ animation: 'vs-l .5s cubic-bezier(.2,1.3,.4,1) both' }}>
              <span className="relative"><AvatarFrame k={p.avatar} lvl={p.lvl} className="size-[7.4rem]" /><LevelBadge lvl={p.lvl} className="absolute -bottom-3 -right-3 size-[3.2rem] text-[1.3rem]" /></span>
              <span className="ol ol-fat mt-3 max-w-full truncate font-display text-[1.15rem] leading-none">{p.name || 'Шеф'}</span>
              <span className="mt-1.5 text-[0.8rem] text-[#ffe9b5]">{titleOf(p.lvl)}</span>
            </div>
            <div className="absolute bottom-6 right-0 flex w-[48%] flex-col items-center" style={{ animation: 'vs-r .5s cubic-bezier(.2,1.3,.4,1) .12s both' }}>
              <img src={URLS[d.k]} alt="" className="h-[8.4rem] object-contain drop-shadow-[0_0_1.2rem_rgba(255,120,50,.75)]" />
              <span className="ol ol-fat mt-2 text-center font-display text-[1.15rem] leading-none">{d.name}</span>
              <span className="mt-1.5 text-center text-[0.8rem] text-[#ffe9b5]">{d.epithet}</span>
            </div>
            <span className="ol ol-fat absolute left-1/2 top-[3.6rem] -ml-[2.9rem] w-[5.8rem] text-center font-display text-[4rem] leading-none text-[#ffe14d]" style={{ animation: 'stamp .4s cubic-bezier(.2,1.4,.4,1) .45s both' }}>VS</span>
          </div>
          <div className="panel animate-pop w-[23.5rem] px-2 pb-3.5 pt-2" style={{ animationDelay: '.55s' }}>
            <div className="sheet flex flex-col gap-2 p-2.5">
              <div className="flex items-center justify-around text-center">
                <span className="text-[0.78rem] leading-tight text-ink-soft">Сила кухни<br /><b className={cn('font-display text-[1.35rem]', weak ? 'text-[#c9432b]' : 'text-[#4d8a1f]')}>{spec.power}</b></span>
                <span className="font-display text-[1.1rem] text-ink-soft">против</span>
                <span className="text-[0.78rem] leading-tight text-ink-soft">Аппетит гостя<br /><b className="font-display text-[1.35rem] text-ink">{spec.rec}</b></span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {moves.map((m) => (
                  <div key={m} className="card flex items-center gap-1.5 px-1.5 pb-2 pt-1">
                    <Icon n={MOVES[m].icon} className="size-7 shrink-0" />
                    <span className="min-w-0"><b className="block font-display text-[0.72rem] leading-tight text-[#c9432b]">{MOVES[m].name}</b><span className="block text-[0.68rem] leading-[1.05]">{MOVES[m].hint}</span></span>
                  </div>
                ))}
              </div>
              <p className="text-center text-[0.78rem] leading-tight text-ink-soft">{weak ? 'Гость очень голоден. Рискните или сначала прокачайте киоски.' : 'Подавай блюда из заказа по порядку. Быстрая подача бьёт сильнее, а серия копит коронное блюдо.'}</p>
              <div className="flex justify-center gap-2">
                <Btn tone="beige" onClick={leave}><span className="text-[1rem]">УЙТИ</span></Btn>
                <Btn tone="red" className="glint px-8 py-2" onClick={start}><span className="ol text-[1.35rem]">В БОЙ!</span>{!story && <Price icon="i_bolt" n={1} className="text-[1rem]" />}</Btn>
              </div>
            </div>
          </div>
        </div>
      )}

      {s.panel && (
        <div className="animate-fade absolute inset-0 grid place-items-center bg-[#160814]/55">
          <div className="panel animate-pop relative w-[22.5rem] px-2.5 pb-4 pt-3">
            <h2 className="ol pb-2 text-center font-display text-[1.45rem] uppercase leading-none">{s.phase === 'win' ? 'Победа!' : 'Не сегодня'}</h2>
            <div className="sheet flex flex-col items-center gap-2.5 p-3.5 text-center">
              {s.phase === 'win' ? (
                <>
                  <div className="flex w-full items-center gap-3">
                    <span className="ol ol-fat grid size-[6.4rem] shrink-0 place-items-center rounded-full border-[0.2rem] border-ink bg-gradient-to-b from-[#fff8dc] to-[#ffd9a0] font-display text-[4.6rem] leading-none" style={{ color: RANK_COLOR[rank.current], animation: 'stamp .5s cubic-bezier(.2,1.4,.4,1) .25s both' }}>{rank.current}</span>
                    <dl className="grid flex-1 grid-cols-[1fr_auto] gap-x-2 gap-y-0.5 text-left text-[0.88rem]">
                      {([['Кухня', `${Math.ceil(s.kitchen)}%`], ['Лучшая серия', `×${s.best}`], ['Ошибок', s.miss], ['Отбито ударов', s.parry], ['Осталось', `${Math.ceil(s.time)} с`]] as [string, string | number][]).map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-soft">{k}</dt><dd className="text-right font-display">{v}</dd></div>)}
                    </dl>
                  </div>
                  {prize.current && <Rewards r={prize.current} big />}
                  <div className="flex w-full items-center gap-2">
                    <LevelBadge lvl={p.lvl} className="size-[2.4rem] text-[0.95rem]" />
                    <Bar p={p.xp / xpNeed(p.lvl)} tone="xp" className="h-[1.15rem] flex-1"><span className="ol font-display text-[0.7rem] leading-none">{p.xp} / {xpNeed(p.lvl)}</span></Bar>
                  </div>
                </>
              ) : (
                <p className="text-[0.95rem] leading-snug">Гость наелся на {Math.floor(full * 100)}%. {weak ? 'Прокачайте киоски и поваров, чтобы каждая порция была сытнее.' : s.kitchen <= 0 ? 'Кухню разнесли: сбивайте снаряды, ловите момент для удара и держите чай наготове.' : 'Не хватило времени: длинная серия и коронное блюдо кормят быстрее всего.'}</p>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                {s.phase === 'win' ? <Btn className="glint px-9 py-2" onClick={leave}><span className="ol text-[1.2rem]">ДАЛЬШЕ</span></Btn> : (
                  <>
                    <Btn tone="beige" onClick={leave}><span className="text-[1rem]">УЙТИ</span></Btn>
                    <Btn className="px-6" onClick={() => { f.current = blank(); again(round + 1); }}><span className="ol text-[1.1rem]">ЕЩЁ РАЗ</span></Btn>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
