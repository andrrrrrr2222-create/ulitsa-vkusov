import { useEffect, useRef, useState } from 'react';
import { sfx, sound } from './game/audio';
import { goalIcon, goalText, type Cur, type Goal } from './game/config';
import { RATING_NAMES } from './game/content';
import { TUT_DONE, game, useGame } from './game/engine';
import { ChestModal } from './ui/Chests';
import { DecorMode, EditTool } from './ui/DecorMode';
import { Duel } from './ui/Duel';
import { TvModal, WheelModal } from './ui/Fun';
import { CompetitionModal } from './ui/Competition';
import { HomeScreen } from './ui/HomeScreen';
import { BottomBar, Boosts, CompetitionEntry, DayPanel, Hint, QuickRow, SideButtons, StoryStrip, Toasts, TopBar } from './ui/Hud';
import {
  DayModal, GuestModal, MailModal, OfflineModal, SettingsModal, ShopModal, StallModal, TravelModal, VipModal,
} from './ui/modals';
import { OrdersModal } from './ui/Orders';
import { LevelUpModal, NameForm, ProfileModal } from './ui/Profile';
import { QuestsModal } from './ui/Quests';
import { StallLayer } from './ui/StallLayer';
import { ChapterModal, Talk, playIntro } from './ui/Story';
import { Title } from './ui/Title';
import { ui, useUi, type ModalName } from './ui/store';
import { fx } from './world/fx';
import { URLS, loadSprites } from './world/sprites';
import { world } from './world/world';

if (import.meta.env.DEV) Object.assign(window, { game, world, ui, sound });

const POOR: Record<Cur, [string, string]> = {
  coins: ['Не хватает монет', 'i_coin'],
  soda: ['Не хватает газировки: собирай банки на улице', 'i_soda'],
  gems: ['Не хватает алмазов: их дают задания, медали и уровни', 'i_gem'],
  hearts: ['Не хватает сердечек: порадуй гостей', 'i_heart'],
};
const lower = (g: Goal) => {
  const t = goalText(g);
  return t[0].toLowerCase() + t.slice(1);
};

function Modals() {
  const { modal } = useUi();
  if (!modal) return null;
  switch (modal.name) {
    case 'settings': return <SettingsModal />;
    case 'wheel': return <WheelModal />;
    case 'tv': return <TvModal />;
    case 'mail': return <MailModal />;
    case 'quests': return <QuestsModal tab={modal.arg} />;
    case 'shop': return <ShopModal />;
    case 'stall': return <StallModal i={modal.arg} />;
    case 'vip': return <VipModal />;
    case 'guest': return <GuestModal k={modal.arg} />;
    case 'day': return <DayModal day={modal.arg} />;
    case 'offline': return <OfflineModal />;
    case 'travel': return <TravelModal />;
    case 'orders': return <OrdersModal />;
    case 'chest': return <ChestModal />;
    case 'chapter': return <ChapterModal n={modal.arg} />;
    case 'profile': return <ProfileModal />;
    case 'levelup': return <LevelUpModal />;
    case 'competition': return <CompetitionModal />;
  }
}

/** Поздравляет с новым уровнем, как только игрок освободился. */
function LevelWatcher() {
  const g = useGame();
  const u = useUi();
  const want = !u.modal && !u.duel && !u.talk && !u.home && !u.decor && !u.naming && g.levelReady() && g.s.tut >= TUT_DONE;
  useEffect(() => {
    if (!want) return;
    const id = setTimeout(() => ui.open('levelup'), 1000);
    return () => clearTimeout(id);
  }, [want]);
  return null;
}

/** Что показать сразу после титульного экрана. */
function welcome() {
  if (game.offline) ui.open('offline');
  else if (game.s.day.pick) ui.open('day', game.s.day.n - 1);
  else playIntro();
}

export default function App() {
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [titleGone, setTitleGone] = useState(false);
  const { home, modal, decor, duel, talk, naming } = useUi();
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const tool = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let alive = true;
    world.resize();
    const fonts = Promise.all([document.fonts.load('900 20px Rubik', 'Ая1×'), document.fonts.load('900 20px Nunito', 'Ая1×')]).catch(() => null);
    void Promise.all([loadSprites((p) => alive && setProgress(p)), fonts]).then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || !canvas.current || !stage.current) return;
    game.startOffline();
    sound.sfxOn = game.s.set.sfx;
    sound.musicOn = game.s.set.music;
    world.ui = { open: (name, arg) => ui.open(name as ModalName, arg), toast: ui.toast };
    world.layer = layer.current;
    world.hand = hand.current;
    world.tool = tool.current;
    world.onEdit = ui.edit;
    fx.attach(overlay.current);
    world.start(canvas.current);
    const unbind = world.bind(stage.current);
    const onResize = () => world.resize();
    const onHide = () => document.hidden && game.save();
    const onLeave = () => game.save();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('pagehide', onLeave);
    document.addEventListener('visibilitychange', onHide);
    const off = game.on((e) => {
      switch (e.t) {
        case 'goal':
          ui.toast(`${e.story ? 'Сюжет' : 'Цель дня'}: ${lower(e.goal)}. Есть!`, goalIcon(e.goal));
          sfx('level');
          break;
        case 'xp':
          if (!ui.get().duel) setTimeout(() => fx.send('xp', innerWidth / 2, innerHeight * 0.42, 'hud-level', Math.min(9, 2 + Math.ceil(e.n / 60))), 120);
          break;
        case 'level':
          sfx('star');
          break;
        case 'deal':
          ui.toast('Дело закрыто, награда ждёт в заданиях', 'i_notes');
          break;
        case 'contract':
          ui.toast(e.ok ? 'Заказ готов! Заберите награду на доске' : 'Заказ сорвался. Ничего, на доске есть другие', 'p_sign');
          sfx(e.ok ? 'win' : 'poor');
          break;
        case 'rating':
          ui.toast(`Теперь улица ${RATING_NAMES[e.n].toLowerCase()}!`, 'i_star');
          break;
        case 'mail':
          ui.toast('Новое письмо!', 'i_mail');
          sfx('mail');
          break;
        case 'poor':
          ui.toast(...POOR[e.cur]);
          sfx('poor');
          document.getElementById(`hud-${e.cur}`)?.animate(
            [{ transform: 'translateX(0)' }, { transform: 'translateX(-0.3rem)' }, { transform: 'translateX(0.3rem)' }, { transform: 'translateX(0)' }],
            { duration: 240 },
          );
          break;
        case 'toast':
          ui.toast(e.text, e.icon);
          break;
        case 'travel':
          sound.setCity(game.s.city);
          setTimeout(playIntro, 1300);
          break;
      }
    });
    return () => {
      off();
      unbind();
      world.stop();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('pagehide', onLeave);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [ready]);

  useEffect(() => {
    world.quiet = home || !!modal || !!duel || !!talk || naming || !playing;
    sound.calm = home || decor;
  }, [home, modal, duel, talk, naming, playing, decor]);
  useEffect(() => world.setDecor(decor), [decor]);

  const play = () => {
    sound.init();
    sound.setCity(game.s.city);
    world.live = true;
    setPlaying(true);
    setTimeout(() => setTitleGone(true), 620);
    setTimeout(() => (game.s.player.name ? welcome() : ui.naming(true)), 800);
  };

  return (
    <>
      <div ref={stage} id="stage" className="fixed inset-0 touch-none overflow-hidden">
        <canvas ref={canvas} className="absolute inset-0 size-full" />
        {ready && <StallLayer layer={layer} />}
        <div ref={hand} className="pointer-events-none absolute left-0 top-0 z-10 opacity-0 transition-opacity">
          {ready && <img src={URLS.k_hand} alt="" className="animate-hand size-[3.4rem] object-contain drop-shadow-[0_0.2rem_0.15rem_rgba(40,20,0,.4)]" />}
        </div>
        <div ref={tool} className="absolute left-0 top-0 z-10">{ready && <EditTool />}</div>
      </div>
      {ready && playing && (
        <>
          {home ? <HomeScreen /> : decor ? <DecorMode /> : (
            <>
              <DayPanel />
              <StoryStrip />
              <Boosts />
              <SideButtons />
              <QuickRow />
              <Hint />
            </>
          )}
          <TopBar />
          <CompetitionEntry />
          <BottomBar />
          {duel && <Duel key={duel.id} id={duel.id} story={duel.story} />}
          <Toasts />
          <Modals />
          <Talk />
          <LevelWatcher />
          {naming && <NameForm onDone={() => { ui.naming(false); setTimeout(welcome, 450); }} />}
        </>
      )}
      <canvas ref={overlay} className="pointer-events-none fixed inset-0 z-[60] size-full" />
      {!titleGone && <Title progress={progress} ready={ready} onPlay={play} />}
    </>
  );
}
