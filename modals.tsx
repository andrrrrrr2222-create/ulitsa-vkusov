import { useState, type ReactNode } from 'react';
import { sfx, sound } from '../game/audio';
import {
  CITIES, GIFT, MAILS, MILESTONES, SHOP, STALLS, STAR_BONUS, VIP_STEPS, chefTitle, cityOf, vipGift,
} from '../game/config';
import { titleOf } from '../game/player';
import { TUT_DONE, useGame } from '../game/engine';
import { clock, duration, fmt, plural, seconds } from '../game/format';
import { CHAPTERS } from '../game/story';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { VIPS } from '../world/sprites';
import { THEMES } from '../world/themes';
import { world } from '../world/world';
import { Bar, Btn, Icon, Modal, Price, Rewards, flyFrom } from './kit';
import { RecipeCard } from './Chests';
import { playIntro } from './Story';
import { ui } from './store';

const H = ({ children, className }: { children: ReactNode; className?: string }) => (
  <h3 className={cn('font-display text-[0.95rem] uppercase leading-tight text-[#7c2412]', className)}>{children}</h3>
);

/* ------------------------------------------------------------------ */
export function StallModal({ i }: { i: number }) {
  const g = useGame();
  const d = STALLS[i];
  const st = g.s.stalls[i];
  const income = g.income(i);
  const time = g.time(i);
  const cost = g.hireCost(i);
  const stats = [
    ['Порция', fmt(income), 'i_coin'],
    ['Готовка', seconds(time), 'i_clock'],
    ['В секунду', fmt(income / time), 'i_star'],
  ];
  return (
    <Modal title={d.name} icon={`k_${d.id}`} onClose={ui.close}>
      <div className="scroll flex flex-col gap-2.5 p-3">
        <div className="relative h-[9.4rem] shrink-0 overflow-hidden rounded-[0.8rem] border-[0.1rem] border-[#a35c32]" style={{ background: `radial-gradient(circle at 50% 55%, #fffbe8 10%, ${d.accent}55 95%)` }}>
          <span className="rays absolute -inset-10 opacity-60" />
          <Icon n={`stall_${d.id}`} className="absolute bottom-1 left-2 h-[8.9rem]" />
          <Icon n={`chef_${d.id}`} className={cn('absolute bottom-1.5 right-5 h-[6.9rem]', st.chef <= 0 && 'opacity-30 brightness-0')} />
          <span className="tag absolute right-[7.4rem] top-2.5 text-[0.72rem]">{d.country}</span>
          <span className="ol absolute right-3 top-1.5 font-display text-[1.25rem]">УР {st.level}</span>
        </div>
        <p className="text-[0.86rem] leading-snug text-ink-soft">{d.about}</p>
        <div className="grid grid-cols-3 gap-2">
          {stats.map(([name, value, icon]) => (
            <div key={name} className="card flex flex-col items-center gap-0.5 px-1 pb-2 pt-1.5">
              <span className="text-[0.7rem] text-ink-soft">{name}</span>
              <span className="flex items-center gap-1 font-display text-[1rem] leading-none"><Icon n={icon} className="size-5" />{value}</span>
            </div>
          ))}
        </div>
        <div className="card flex flex-col gap-1.5 p-2.5">
          <div className="flex items-center justify-between">
            <H>Репутация ресторана</H>
            <span className="font-display text-[0.92rem] tabular-nums">{Math.round(st.rep)} / 100</span>
          </div>
          <Bar p={st.rep / 100} tone="gold2" className="h-[0.82rem]" />
          <p className="text-[0.72rem] leading-tight text-ink-soft">
            {st.rep >= 85 ? 'Любимое место гостей: больше чаевых и посетителей.' : st.rep >= 65 ? 'Гости довольны. Продолжайте обслуживать быстро.' : st.rep >= 40 ? 'Репутация стабильная. Скорость обслуживания влияет на отзывы.' : st.rep >= 20 ? 'Гости начинают уходить недовольными. Ускорьте кухню.' : 'Ресторан теряет доверие гостей. Нужен более быстрый сервис.'}
          </p>
        </div>
        <div className="card flex items-center gap-3 p-2.5 pb-3.5">
          <div className="grid size-[4.2rem] shrink-0 place-items-start justify-center overflow-hidden rounded-[0.8rem] border-[0.1rem] border-[#a35c32] bg-[#ffe3a6]">
            <Icon n={`chef_${d.id}`} className={cn('mt-1 h-[6.3rem] max-w-none object-top', st.chef <= 0 && 'opacity-40 brightness-0')} />
          </div>
          <div className="min-w-0 flex-1">
            <H>{d.chef}</H>
            <p className="text-[0.8rem] leading-tight text-ink-soft">
              {st.chef > 0 ? <>{chefTitle(st.chef)}, уровень {st.chef}</> : 'Готовит сам, без ваших нажатий'}
            </p>
            {st.chef > 0 && <p className="mt-0.5 text-[0.78rem] leading-tight text-[#4d8a1f]">Обучение: доход +10%{(st.chef + 1) % 5 === 0 && ', скорость +10%'}</p>}
          </div>
          <Btn tone={g.s.soda >= cost ? 'green' : 'grey'} className="flex-col gap-0.5" onClick={() => g.hire(i)}>
            <span className="ol text-[0.72rem] leading-none">{st.chef > 0 ? 'ОБУЧИТЬ' : 'НАНЯТЬ'}</span>
            <Price icon="i_soda" n={cost} className="text-[1rem]" />
          </Btn>
        </div>
        <div className="card flex flex-col gap-2 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <H>Специализация шефа</H>
            <span className="rounded-full bg-[#f7e7bd] px-2 py-1 text-[0.68rem] font-bold text-[#80501d]">{st.chefFocus === 'none' ? (st.chef >= 5 ? 'ДОСТУПНО' : `УР. ${st.chef}/5`) : 'ВЫБРАНА'}</span>
          </div>
          {st.chefFocus === 'none' ? (
            <>
              <p className="text-[0.72rem] leading-tight text-ink-soft">На 5-м уровне выберите одно постоянное направление развития. Изменить специализацию после выбора нельзя.</p>
              <div className="grid grid-cols-3 gap-1.5">
                <Btn disabled={st.chef < 5} tone="orange" className="min-h-[4.1rem] flex-col gap-1 px-1 py-1.5" onClick={() => g.chooseChefFocus(i, 'income')}>
                  <Icon n="i_coin" className="size-5" />
                  <span className="text-center text-[0.66rem] leading-tight">Мастер прибыли</span>
                  <span className="text-[0.6rem] font-bold">+8% доход</span>
                </Btn>
                <Btn disabled={st.chef < 5} tone="blue" className="min-h-[4.1rem] flex-col gap-1 px-1 py-1.5" onClick={() => g.chooseChefFocus(i, 'speed')}>
                  <Icon n="i_clock" className="size-5" />
                  <span className="text-center text-[0.66rem] leading-tight">Скоростной</span>
                  <span className="text-[0.6rem] font-bold">+8% скорость</span>
                </Btn>
                <Btn disabled={st.chef < 5} tone="green" className="min-h-[4.1rem] flex-col gap-1 px-1 py-1.5" onClick={() => g.chooseChefFocus(i, 'service')}>
                  <Icon n="i_star" className="size-5" />
                  <span className="text-center text-[0.66rem] leading-tight">Мастер сервиса</span>
                  <span className="text-[0.6rem] font-bold">+25% репутация</span>
                </Btn>
              </div>
            </>
          ) : (
            <p className="text-[0.78rem] leading-snug text-ink-soft">{st.chefFocus === 'income' ? 'Шеф специализируется на доходе: ресторан получает +8% к выручке.' : st.chefFocus === 'speed' ? 'Шеф специализируется на скорости: блюда готовятся на 8% быстрее.' : 'Шеф специализируется на сервисе: положительный прирост репутации выше на 25%, чаевые — на 5%.'}</p>
          )}
        </div>
        <div>
          <H className="mb-1.5">Рецепты: доход +{Math.round((g.cardMult(i) - 1) * 100)}%</H>
          <div className="grid grid-cols-4 gap-1.5">{[0, 1, 2, 3].map((r) => <RecipeCard key={r} id={`${i}${r}`} />)}</div>
        </div>
        <div>
          <H className="mb-1.5">Ближайшие цели</H>
          <div className="grid grid-cols-3 gap-2">
            {MILESTONES.filter((m) => m.level > st.level).slice(0, 3).map((m, k) => (
              <div key={m.level} className={cn('card flex flex-col items-center px-1 pb-2 pt-1.5', k === 0 && 'hot')}>
                <span className="font-display text-[0.92rem] leading-none">УР {m.level}</span>
                <span className="mt-1 text-[0.74rem] leading-none text-ink-soft">{m.kind === 'inc' ? 'доход' : 'скорость'} ×{m.mult}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
export function ShopModal() {
  const g = useGame();
  const ready = g.giftReady();
  return (
    <Modal title="Лавка" icon="i_bag" onClose={ui.close}>
      <div className="scroll flex flex-col gap-2.5 p-3">
        <div className={cn('card flex items-center gap-3 p-2.5 pb-3.5', ready && 'hot')}>
          <Icon n="i_gift" className={cn('size-14', ready && 'animate-wiggle')} />
          <div className="flex-1">
            <H>Подарок от заведения</H>
            <Rewards r={GIFT} className="mt-1" />
          </div>
          <Btn disabled={!ready} onClick={(e) => flyFrom(e, g.takeGift())}>
            <span className="ol text-[0.9rem]">{ready ? 'ВЗЯТЬ' : clock(g.left(g.s.giftAt))}</span>
          </Btn>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {SHOP.map((x) => (
            <div key={x.id} className="card flex flex-col items-center px-2 pb-3 pt-2 text-center">
              <Icon n={x.icon} className="size-[3.6rem]" />
              <H className="mt-1 text-[0.82rem]">{x.title}</H>
              <p className="mb-1.5 mt-0.5 flex-1 text-[0.74rem] leading-tight text-ink-soft">{x.text}</p>
              <Btn
                tone={g.s.gems >= x.gems ? 'orange' : 'grey'}
                className="w-full"
                onClick={(e) => {
                  const r = g.shop(x.id);
                  if (!r) return;
                  if (r.chest) return ui.open('chest');
                  flyFrom(e, r);
                  if (x.boost) ui.toast(x.boost === 'rush' ? 'Толпа уже бежит на улицу!' : 'Кухни на турборежиме!', x.icon);
                }}
              >
                <Price icon="i_gem" n={x.gems} className="text-[1rem]" />
              </Btn>
            </div>
          ))}
        </div>
        <p className="text-center text-[0.74rem] leading-tight text-ink-soft">Алмазы дают за задания, дни, письма и подарки. Настоящие деньги здесь не нужны.</p>
      </div>
    </Modal>
  );
}


/* ------------------------------------------------------------------ */
export function MailModal() {
  const g = useGame();
  const [openId, setOpen] = useState<string | null>(null);
  const cur = openId ? MAILS.find((m) => m.id === openId) : null;
  const st = openId ? g.s.mail.find((m) => m.id === openId) : null;
  return (
    <Modal title="Почта" icon="i_mail" onClose={ui.close}>
      {cur && st ? (
        <div className="scroll flex flex-col gap-3 p-3">
          <div className="relative min-h-[13rem] rounded-[0.8rem] border-[0.1rem] border-[#c9a37b] bg-[repeating-linear-gradient(#fffef8_0_1.55rem,#e9d9bf_1.55rem_1.62rem)] px-3 pb-4 pt-2">
            <Icon n={cur.sprite} className="float-right -mr-1 ml-2 mt-1 h-[7.4rem] w-[5.6rem]" />
            <H>{cur.title}</H>
            <p className="mt-1 text-[0.94rem] leading-[1.62rem]">{cur.text}</p>
            <p className="mt-1 text-right text-[0.86rem] text-ink-soft">{cur.from}</p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Btn tone="beige" onClick={() => setOpen(null)}><span className="text-[0.9rem]">НАЗАД</span></Btn>
            {st.got ? <span className="text-[0.86rem] text-ink-soft">Подарок получен</span> : (
              <Btn className="glint" onClick={(e) => flyFrom(e, g.claimMail(cur.id))}>
                <Rewards r={cur.reward} /><span className="ol text-[0.95rem]">ЗАБРАТЬ</span>
              </Btn>
            )}
          </div>
        </div>
      ) : (
        <div className="scroll flex flex-col gap-2 p-3">
          {!g.s.mail.length && (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <Icon n="h_cat" className="size-28" />
              <p className="text-[0.95rem] text-ink-soft">Писем пока нет. Кот сторожит ящик.</p>
            </div>
          )}
          {g.s.mail.map((m) => {
            const d = MAILS.find((x) => x.id === m.id);
            return d && (
              <button key={m.id} type="button" onClick={() => { sfx('whoosh'); m.read = true; setOpen(m.id); }} className={cn('card flex items-center gap-3 p-2 pb-3 text-left', !m.got && 'hot')}>
                <span className="grid size-12 shrink-0 place-items-start justify-center overflow-hidden rounded-[0.7rem] border-[0.1rem] border-[#a35c32] bg-[#ffe3a6]"><Icon n={d.sprite} className="mt-0.5 h-[4.4rem] max-w-none" /></span>
                <span className="min-w-0 flex-1">
                  <H className="text-[0.84rem]">{d.title}</H>
                  <span className="text-[0.8rem] text-ink-soft">{d.from}</span>
                </span>
                {!m.got ? <Icon n="i_gift" className="size-9" /> : <svg viewBox="0 0 24 24" className="mr-1 size-6 shrink-0" aria-label="Прочитано"><path d="M4 13l5 5L20 6" fill="none" stroke="#7fb93a" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
export function VipModal() {
  const g = useGame();
  const { vipLvl, vipPts } = g.s;
  const max = vipLvl >= VIP_STEPS.length;
  const need = VIP_STEPS[Math.min(vipLvl, VIP_STEPS.length - 1)];
  return (
    <Modal title="VIP-клуб" icon="k_crown" onClose={ui.close}>
      <div className="scroll flex flex-col gap-3 p-3">
        <div className="relative flex h-[8.6rem] items-end justify-center gap-1 overflow-hidden rounded-[0.8rem] border-[0.1rem] border-[#a35c32] bg-gradient-to-b from-[#8a2a6a] to-[#d8486a]">
          <span className="rays animate-rays absolute left-1/2 top-1/2 size-[24rem] -translate-x-1/2 -translate-y-1/2 opacity-60" />
          {VIPS.map((v, k) => <Icon key={v.k} n={v.k} className={cn('relative -mb-2', k === 0 ? 'z-10 order-2 h-[8.2rem]' : 'h-[7.2rem]', k === 1 && 'order-1', k === 2 && 'order-3')} />)}
        </div>
        <div className="card p-3 pb-4">
          <div className="flex items-center justify-between">
            <H>Уровень {vipLvl}</H>
            <span className="text-[0.84rem] text-[#4d8a1f]">доход +{vipLvl * 5}%</span>
          </div>
          <Bar p={max ? 1 : vipPts / need} tone="gold2" className="mt-1.5 h-[1.25rem]">
            <span className="ol font-display text-[0.78rem] leading-none">{max ? 'МАКСИМУМ' : `${Math.floor(vipPts * 10) / 10} / ${need}`}</span>
          </Bar>
          <p className="mt-2 text-[0.8rem] leading-tight text-ink-soft">Очки приносят знаменитости с надписью VIP на улице (+1) и потраченные алмазы (+1 за каждые 10).</p>
        </div>
        {!max && (
          <div className={cn('card flex items-center gap-3 p-2.5 pb-3.5', g.vipReady() && 'hot')}>
            <Icon n="i_gift" className="size-14" />
            <div className="flex-1">
              <H className="text-[0.84rem]">Подарок уровня {vipLvl + 1}</H>
              <Rewards r={vipGift(vipLvl + 1)} className="mt-1" />
            </div>
            <Btn disabled={!g.vipReady()} onClick={(e) => { flyFrom(e, g.claimVip()); fx.confetti(70); }}><span className="ol text-[0.9rem]">ЗАБРАТЬ</span></Btn>
          </div>
        )}
      </div>
    </Modal>
  );
}

const VIP_LINES = [
  'Дорогуша, меня узнали уже у трёх киосков! Обслужите по высшему разряду?',
  'Йоу! Беру всё меню и ещё два раза то же самое. Без камер, только хардкор.',
  'Хм-м. Я здесь совершенно инкогнито. Не найдётся ли порции для анонимного барона?',
];

export function GuestModal({ k }: { k: number }) {
  const g = useGame();
  const v = VIPS[k];
  const take = (double: boolean) => (e: React.MouseEvent) => {
    const r = g.vipServed(double);
    if (!r) return;
    flyFrom(e, r);
    if (double) fx.confetti(80);
    world.vipHappy();
    ui.close();
  };
  return (
    <Modal title="Звёздный гость" icon="k_crown" onClose={ui.close}>
      <div className="flex flex-col gap-3 p-3">
        <div className="flex items-center gap-2">
          <Icon n={v.k} className="h-[10.5rem] shrink-0" />
          <div className="relative rounded-[1rem] border-[0.11rem] border-ink bg-white p-3">
            <span className="absolute -left-[0.62rem] top-9 size-4 rotate-45 border-b-[0.11rem] border-l-[0.11rem] border-ink bg-white" />
            <H className="text-[0.86rem]">{v.name}</H>
            <p className="mt-1 text-[0.92rem] leading-snug">{VIP_LINES[k]}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Btn className="flex-col gap-1 py-2" onClick={take(false)}>
            <span className="ol text-[0.86rem] leading-none">ЧАЕВЫЕ</span>
            <Price icon="i_coin" n={g.vipTip()} className="text-[1.15rem]" />
          </Btn>
          <Btn tone="orange" className="glint flex-col gap-1 py-2" onClick={take(true)}>
            <span className="ol flex items-center gap-1 text-[0.86rem] leading-none">БАНКЕТ ×3 <Icon n="i_gem" className="size-4" />5</span>
            <span className="flex items-center gap-1.5"><Price icon="i_coin" n={g.vipTip() * 3} className="text-[1.15rem]" /><Icon n="i_gift" className="size-6" /></span>
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
export function DayModal({ day }: { day: number }) {
  const g = useGame();
  const [boxes] = useState(() => g.s.day.pick ?? []);
  const [got, setGot] = useState(-1);
  return (
    <Modal title={`День ${day} завершён`} onClose={ui.close} lock={got < 0 && boxes.length > 0}>
      <div className="flex flex-col items-center gap-3 p-3 pb-4">
        <div className="relative h-[7.4rem] w-full overflow-hidden rounded-[0.8rem] border-[0.1rem] border-[#a35c32] bg-gradient-to-b from-[#2f3f86] via-[#8a5aa0] to-[#ffae6b]">
          <div className="absolute left-1/2 top-[7.6rem] size-0 animate-[sunset_2.2s_ease-in-out_0.3s_both]">
            <span className="absolute -left-6 -top-[6.8rem] block size-12 rounded-full bg-[#ffe14d] shadow-[0_0_1.6rem_#ffd23c]" />
            <span className="absolute -left-5 top-[5rem] block size-10 rounded-full bg-[#fdf6d8] shadow-[0_0_1.4rem_#fff,inset_-0.5rem_0_0_#e6dcb4]" />
          </div>
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-center">
            {[1, 0, 2].map((k) => <Icon key={k} n={`stall_${STALLS[k].id}`} className="-mx-0.5 h-[4.3rem] brightness-75" />)}
          </div>
        </div>
        {g.lastDay && <Rewards r={g.lastDay} />}
        <p className="text-center text-[0.98rem] leading-snug">{got < 0 ? 'И подарок от соседей. Выберите одну коробку!' : 'Отличный выбор! В остальных лежало вот что.'}</p>
        <div className="grid w-full grid-cols-3 gap-2">
          {boxes.map((b, k) => (
            <button
              key={k}
              type="button"
              aria-label={`Коробка ${k + 1}`}
              disabled={got >= 0}
              onClick={(e) => {
                const r = g.pickBox(k);
                if (!r) return;
                setGot(k);
                flyFrom(e, r);
                fx.confetti(60);
              }}
              className={cn('card grid h-[7rem] place-items-center p-1 pb-2 transition-transform active:scale-95', got === k && 'hot scale-105', got >= 0 && got !== k && 'opacity-55')}
            >
              {got < 0 ? <Icon n="i_gift" className="animate-wiggle size-[4.4rem]" style={{ animationDelay: `${k * 0.25}s` }} /> : <span className="animate-pop"><Rewards r={b} big className="gap-x-2" /></span>}
            </button>
          ))}
        </div>
        {got >= 0 && <Btn className="px-8 py-2.5" onClick={ui.close}><span className="ol text-[1.15rem]">НАЧАТЬ ДЕНЬ {g.s.day.n}</span></Btn>}
      </div>
    </Modal>
  );
}

export function OfflineModal() {
  const g = useGame();
  const o = g.offline;
  if (!o) return null;
  const take = (double: boolean) => (e: React.MouseEvent) => {
    const r = g.claimOffline(double);
    if (!r) return;
    flyFrom(e, r);
    ui.close();
    setTimeout(playIntro, 500);
  };
  return (
    <Modal title="С возвращением!" lock onClose={ui.close}>
      <div className="flex flex-col items-center gap-2.5 p-4">
        <div className="relative">
          <span className="rays animate-rays absolute -inset-10" />
          <Icon n="k_sack" className="relative size-28" />
        </div>
        <p className="text-center text-[0.98rem] leading-snug">Вас не было {duration(o.sec)}. Повара не скучали и заработали:</p>
        <Price icon="i_coin" n={o.coins} className="text-[2rem]" />
        <div className="mt-1 grid w-full grid-cols-2 gap-2.5">
          <Btn onClick={take(false)} className="py-2"><span className="ol text-[1.05rem]">ЗАБРАТЬ</span></Btn>
          <Btn tone="orange" onClick={take(true)} className="glint py-2"><span className="ol flex items-center gap-1 text-[1.05rem]">×2 за <Icon n="i_gem" className="size-5" />8</span></Btn>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
function CityCard({ n, dim }: { n: number; dim?: boolean }) {
  const c = cityOf(n);
  const t = THEMES[c.theme];
  return (
    <div className={cn('relative h-[8rem] flex-1 overflow-hidden rounded-[0.8rem] border-[0.1rem] border-[#a35c32]', dim && 'saturate-50')} style={{ background: `linear-gradient(#a9e4f7 45%, ${t.grass} 46%)` }}>
      <Icon n={t.forest[0][0]} className="absolute bottom-[1.6rem] left-0 h-[4.6rem]" />
      <Icon n={t.forest[1][0]} className="absolute bottom-[1.7rem] right-0 h-[3rem]" />
      <Icon n={`stall_${STALLS[(n * 3 + 2) % 8].id}`} className="absolute bottom-[1.3rem] left-1/2 h-[4.3rem] -translate-x-1/2" />
      {t.night && <span className="absolute inset-0 bg-[#22306e]/45" />}
      <span className="ol absolute inset-x-1 bottom-1.5 text-center font-display text-[0.78rem] leading-none">{c.name}</span>
    </div>
  );
}

export function TravelModal() {
  const g = useGame();
  const { city } = g.s;
  const can = g.canTravel();
  const stars = g.travelStars();
  const here = g.storyHere();
  const left = here ? CHAPTERS.slice(g.s.story.ch).filter((c) => c.city === city).length : 0;
  const [sure, setSure] = useState(false);
  return (
    <Modal title="Новый город" icon="i_travel" onClose={ui.close}>
      <div className="scroll flex flex-col gap-3 p-3">
        <div className="flex items-center gap-1.5">
          <CityCard n={city} dim />
          <svg viewBox="0 0 24 24" className="size-7 shrink-0"><path d="M3 9h9V3l10 9-10 9v-6H3z" fill="#ff9a2e" stroke="#7a2a12" strokeWidth="2" strokeLinejoin="round" /></svg>
          <CityCard n={city + 1} />
        </div>
        <p className="text-center text-[0.86rem] leading-snug text-ink-soft">{cityOf(city + 1).blurb}. С вами поедут повара, рецепты, медали, усадьба и все украшения. Монеты и уровни киосков начнутся заново, а цены вырастут.</p>
        <div className="card p-3 pb-4">
          <div className="flex items-center gap-2.5">
            <Icon n="i_star" className="size-12" />
            <p className="flex-1 text-[0.88rem] leading-tight">
              За переезд дадут <b className="font-display text-[1.1rem]">{stars}</b> {plural(stars, 'звезду', 'звезды', 'звёзд')} шефа: доход +{Math.round(stars * STAR_BONUS * 100)}% навсегда.
              {g.s.stars > 0 && <span className="text-ink-soft"> Сейчас звёзд: {g.s.stars}.</span>}
            </p>
          </div>
          <p className="mt-2 text-[0.78rem] leading-tight text-ink-soft">10 за город, по 3 за каждую звезду рейтинга улицы и по одной за каждый киоск 50 уровня.</p>
        </div>
        {!can && (
          <p className="text-center text-[0.92rem] leading-snug">
            {here && here.city >= 0 ? <>Сначала закончите историю этого города: {left === 1 ? 'осталась' : 'осталось'} {left} {plural(left, 'глава', 'главы', 'глав')}.</> : 'Откройте все восемь киосков и поднимите рейтинг улицы до трёх звёзд.'}
          </p>
        )}
        <Btn
          disabled={!can}
          tone={sure ? 'orange' : 'green'}
          className="self-center px-7 py-2.5"
          onClick={() => {
            if (!sure) return setSure(true);
            if (!g.travel()) return;
            sfx('unlock');
            fx.confetti(160);
            ui.home(false);
            ui.toast(`Добро пожаловать: ${cityOf(g.s.city).name}!`, 'i_travel');
          }}
        >
          <span className="ol text-[1.1rem]">{!can ? 'ПОКА РАНО' : sure ? 'ТОЧНО ЕДЕМ!' : 'ПЕРЕЕХАТЬ'}</span>
        </Btn>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
function Toggle({ on, label, icon, onChange }: { on: boolean; label: string; icon: string; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="card flex items-center gap-3 p-2.5 pb-3.5 text-left">
      {icon ? <Icon n={icon} className="size-9" /> : (
        <svg viewBox="0 0 40 40" className="size-9"><path d="M14 8l19-4v22a5.5 5 0 1 1-4-5V13l-11 2.4V30a5.5 5 0 1 1-4-5z" fill="#45b6f3" stroke="#17507f" strokeWidth="2.6" strokeLinejoin="round" /></svg>
      )}
      <span className="flex-1 font-display text-[0.95rem]">{label}</span>
      <span className={cn('relative h-8 w-14 rounded-full border-[0.12rem] transition-colors', on ? 'border-[#2f5f14] bg-[#7fcb35]' : 'border-[#6a6058] bg-[#c4bab0]')}>
        <span className={cn('absolute top-[0.12rem] size-6 rounded-full border-[0.1rem] border-black/25 bg-white shadow transition-all', on ? 'left-[1.55rem]' : 'left-[0.12rem]')} />
      </span>
    </button>
  );
}

export function SettingsModal() {
  const g = useGame();
  const { set, stats } = g.s;
  const [ask, setAsk] = useState(false);
  const rows: [string, string][] = [
    ['Город', `${cityOf(g.s.city).name}${g.s.city >= CITIES.length ? ` ${Math.floor(g.s.city / CITIES.length) + 1}` : ''}`],
    ['Звание', titleOf(g.s.player.lvl)],
    ['Сила кухни', fmt(g.power())],
    ['Время за плитой', duration(stats.sec)],
    ['Обслужено гостей', fmt(stats.served)],
    ['Всего заработано', fmt(stats.earned)],
  ];
  return (
    <Modal title="Настройки" onClose={ui.close}>
      <div className="scroll flex flex-col gap-2.5 p-3">
        <Toggle on={set.sfx} label="Звуки" icon="i_mega" onChange={(v) => { set.sfx = sound.sfxOn = v; sfx('click'); g.notify(); g.save(); }} />
        <Toggle on={set.music} label="Музыка" icon="" onChange={(v) => { set.music = v; sound.setMusic(v); g.notify(); g.save(); }} />
        <div className="card flex items-center gap-3 p-2.5 pb-3.5">
          <svg viewBox="0 0 40 40" className="size-9"><circle cx="17" cy="17" r="11" fill="#dff3ff" stroke="#17507f" strokeWidth="4" /><path d="M25 25l9 9" stroke="#17507f" strokeWidth="6" strokeLinecap="round" /></svg>
          <span className="flex-1 font-display text-[0.95rem]">Камера</span>
          <span className="flex gap-1">
            {([['Ближе', 1], ['Дальше', 0.86], ['Далеко', 0.74]] as [string, number][]).map(([name, z]) => (
              <button key={z} type="button" aria-pressed={set.zoom === z} onClick={() => { sfx('pop'); set.zoom = z; world.resize(); g.notify(); g.save(); }} className={cn('rounded-[0.6rem] border-[0.1rem] px-2 py-1 text-[0.78rem]', set.zoom === z ? 'border-[#2f5f14] bg-[#a8e34a]' : 'border-[#c9a37b] bg-white')}>{name}</button>
            ))}
          </span>
        </div>
        <dl className="card grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 p-3 pb-4 text-[0.9rem]">
          {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-soft">{k}</dt><dd className="text-right font-display">{v}</dd></div>)}
        </dl>
        <p className="text-center text-[0.76rem] leading-tight text-ink-soft">Прогресс сохраняется сам в этом браузере. Пока вас нет, нанятые повара продолжают готовить.</p>
        {g.s.tut >= TUT_DONE && (ask ? (
          <div className="grid grid-cols-2 gap-2.5">
            <Btn tone="beige" onClick={() => setAsk(false)}><span className="text-[0.9rem]">ОСТАВИТЬ</span></Btn>
            <Btn tone="red" onClick={() => { g.reset(); setAsk(false); ui.close(); }}><span className="ol text-[0.9rem]">ДА, СТЕРЕТЬ</span></Btn>
          </div>
        ) : <Btn tone="beige" onClick={() => setAsk(true)}><span className="text-[0.86rem]">НАЧАТЬ ИГРУ ЗАНОВО</span></Btn>)}
      </div>
    </Modal>
  );
}
