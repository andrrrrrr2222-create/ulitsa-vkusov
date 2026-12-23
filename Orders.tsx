import { sfx } from '../game/audio';
import { goalIcon, goalText } from '../game/config';
import { CONTRACTS } from '../game/content';
import { useGame } from '../game/engine';
import { clock } from '../game/format';
import { cn } from '../utils/cn';
import { fx } from '../world/fx';
import { Bar, Btn, Face, Icon, Modal, Rewards, flyFrom } from './kit';
import { ui } from './store';

const LEVEL = [
  { name: 'Спокойный', color: '#7fae3c', note: 'Кухня справится сама' },
  { name: 'Бодрый', color: '#3a93d8', note: 'Помогайте нажатиями' },
  { name: 'Горячий', color: '#dd4a2f', note: 'Без турбо и рук не успеть' },
];

/** Доска заказов: выбираем один, дальше гонка со временем. */
export function OrdersModal() {
  const g = useGame();
  const active = g.activeContract();
  return (
    <Modal title="Доска заказов" icon="p_sign" onClose={ui.close}>
      <div className="scroll flex flex-col gap-2.5 p-3">
        <p className="text-center text-[0.86rem] leading-tight text-ink-soft">Берите один заказ за раз. Время идёт с той секунды, как вы согласились, а нажатия на киоск ускоряют готовку.</p>
        {!g.s.contracts.length && <p className="py-6 text-center text-[0.95rem]">Доска пока пустая. Пройдите обучение, и заказы посыплются.</p>}
        {g.s.contracts.map((c) => {
          const t = CONTRACTS[c.tpl];
          const lv = LEVEL[c.tier - 1];
          const on = c.until > 0;
          const done = on && g.contractDone(c);
          return (
            <div key={c.id} className={cn('card animate-pop p-2.5 pb-3.5', done && 'hot', active && !on && 'opacity-60')}>
              <div className="flex items-start gap-2.5">
                <Face k={t.k} className="size-[3.6rem]" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-[0.92rem] uppercase leading-tight text-[#7c2412]">{t.title}</span>
                    <span className="shrink-0 font-display text-[0.68rem] uppercase" style={{ color: lv.color }}>{lv.name}</span>
                  </div>
                  <p className="text-[0.82rem] leading-tight text-ink-soft">{t.text}</p>
                </div>
              </div>
              <div className="mt-2 flex flex-col gap-1">
                {c.items.map((q) => (
                  <div key={q.i} className="flex items-center gap-2">
                    <Icon n={goalIcon(q)} className="size-7 shrink-0" />
                    {on ? (
                      <Bar p={q.have / q.need} className="h-[1.1rem] flex-1"><span className="ol font-display text-[0.7rem] leading-none">{q.have} / {q.need}</span></Bar>
                    ) : <span className="text-[0.88rem] leading-tight">{goalText(q)}</span>}
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <div>
                  <span className="flex items-center gap-1 font-display text-[0.95rem]">
                    <Icon n="i_clock" className="size-5" />
                    <span className={cn('tabular-nums', on && !done && g.left(c.until) < 30 && 'text-[#c9432b]')}>{done ? 'Готово!' : clock(on ? g.left(c.until) : c.limit)}</span>
                  </span>
                  <Rewards r={c.reward} className="mt-1" />
                </div>
                <div className="flex flex-col items-end gap-1">
                  {done ? (
                    <Btn className="glint px-5" onClick={(e) => { flyFrom(e, g.claimContract(c.id)); fx.confetti(50); }}><span className="ol text-[1rem]">ЗАБРАТЬ</span></Btn>
                  ) : on ? (
                    <button type="button" className="text-[0.8rem] text-ink-soft underline underline-offset-2" onClick={() => { sfx('click'); g.dropContract(c.id); }}>Отказаться</button>
                  ) : (
                    <>
                      <Btn disabled={!!active} className="px-4" onClick={() => { if (g.acceptContract(c.id)) { sfx('mail'); ui.close(); ui.toast(lv.note, 'i_clock'); } }}><span className="ol text-[0.95rem]">ПРИНЯТЬ</span></Btn>
                      <button type="button" className="flex items-center gap-0.5 text-[0.76rem] text-ink-soft" onClick={() => { if (g.dropContract(c.id)) sfx('whoosh'); }}>Другой за <Icon n="i_soda" className="size-3.5" />5</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
