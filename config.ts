import { plural, short } from './format';
import type { GameState } from './engine';

export type Cur = 'coins' | 'soda' | 'gems' | 'hearts';

export interface Reward {
  coins?: number;
  /** Монеты, выраженные в минутах текущего дохода. */
  min?: number;
  soda?: number;
  gems?: number;
  hearts?: number;
  /** Минуты удвоенного дохода. */
  tv?: number;
  /** Опыт игрока. Его дают только сюжет и дуэли с боссами. */
  xp?: number;
  chest?: ChestKind;
  /** Украшение, которое сразу попадает на склад. */
  decor?: string;
  /** Силы на дуэль с боссом. */
  energy?: number;
}

export type ChestKind = 'gift' | 'chest' | 'royal';

/* ------------------------------------------------------------------ */
/* Киоски                                                              */
/* ------------------------------------------------------------------ */

export interface StallDef {
  id: string;
  name: string;
  country: string;
  chef: string;
  about: string;
  unlock: number;
  cost: number;
  growth: number;
  income: number;
  time: number;
  hire: number;
  accent: string;
}

export const STALLS: StallDef[] = [
  {
    id: 'onigiri', name: 'Онигирия', country: 'Япония', chef: 'Кендзи',
    about: 'Рис, нори и немного магии. Лепит быстрее, чем вы успеете сказать «аригато».',
    unlock: 0, cost: 5, growth: 1.19, income: 2, time: 2, hire: 5, accent: '#3d8fe0',
  },
  {
    id: 'pho', name: 'Суп Фо', country: 'Вьетнам', chef: 'Линь',
    about: 'Бульон варится двенадцать часов. Линь научилась укладываться в три секунды.',
    unlock: 800, cost: 160, growth: 1.185, income: 4, time: 3, hire: 15, accent: '#e2553d',
  },
  {
    id: 'croissant', name: 'Булочная', country: 'Франция', chef: 'Жан-Пьер',
    about: 'Двадцать семь слоёв масла и один слой гордости. О-ля-ля!',
    unlock: 20e3, cost: 1800, growth: 1.18, income: 16, time: 4, hire: 30, accent: '#e8769a',
  },
  {
    id: 'burger', name: 'Бургерная', country: 'США', chef: 'Джо',
    about: 'Котлета размером с тарелку, тарелка размером с колесо.',
    unlock: 260e3, cost: 16e3, growth: 1.18, income: 75, time: 5.5, hire: 50, accent: '#d9372f',
  },
  {
    id: 'taco', name: 'Такерия', country: 'Мексика', chef: 'Диего',
    about: 'Соус трёх видов: острый, очень острый и «Диего, вызывай пожарных».',
    unlock: 2.2e6, cost: 110e3, growth: 1.175, income: 360, time: 7, hire: 80, accent: '#1fa7a0',
  },
  {
    id: 'pizza', name: 'Пиццерия', country: 'Италия', chef: 'Лука',
    about: 'Дровяная печь, моцарелла и ни единого ананаса. Лука проверяет лично.',
    unlock: 15e6, cost: 650e3, growth: 1.175, income: 1600, time: 9, hire: 120, accent: '#3f9e4b',
  },
  {
    id: 'boba', name: 'Бабл-ти', country: 'Тайвань', chef: 'Мэй',
    about: 'Молочный чай с шариками тапиоки. Главное вовремя остановиться на шестом стакане.',
    unlock: 100e6, cost: 4e6, growth: 1.17, income: 7500, time: 12, hire: 170, accent: '#9a6fd1',
  },
  {
    id: 'pelmeni', name: 'Пельменная', country: 'Россия', chef: 'Алёна',
    about: 'Лепит всей семьёй по бабушкиному рецепту. Сметаны не жалеет.',
    unlock: 600e6, cost: 22e6, growth: 1.17, income: 32e3, time: 15, hire: 230, accent: '#2f6fc4',
  },
];

export interface Milestone { level: number; kind: 'inc' | 'spd'; mult: number }

const FIXED: Milestone[] = [
  { level: 10, kind: 'inc', mult: 1.5 },
  { level: 25, kind: 'spd', mult: 1.3 },
  { level: 50, kind: 'inc', mult: 2 },
  { level: 75, kind: 'inc', mult: 1.5 },
  { level: 100, kind: 'spd', mult: 1.5 },
  { level: 150, kind: 'inc', mult: 2 },
  { level: 200, kind: 'inc', mult: 2 },
  { level: 250, kind: 'spd', mult: 1.3 },
  { level: 300, kind: 'inc', mult: 2.5 },
];

export const MILESTONES: Milestone[] = [
  ...FIXED,
  ...Array.from({ length: 45 }, (_, k) => ({ level: 400 + k * 100, kind: 'inc' as const, mult: 2.5 })),
];

/** Название блюда после числа: 1 / 2 / 5. */
export const DISHES: [string, string, string][] = [
  ['онигири', 'онигири', 'онигири'], ['порцию Фо', 'порции Фо', 'порций Фо'], ['круассан', 'круассана', 'круассанов'],
  ['бургер', 'бургера', 'бургеров'], ['тако', 'тако', 'тако'], ['пиццу', 'пиццы', 'пицц'],
  ['бабл-ти', 'бабл-ти', 'бабл-ти'], ['порцию пельменей', 'порции пельменей', 'порций пельменей'],
];

/** Звёзды киоска: видны на его табличке, это заметный след прокачки. */
export const STAR_LEVELS = [25, 50, 100, 200, 300];
export const stallStars = (level: number) => STAR_LEVELS.filter((x) => level >= x).length;

export const CHEF_TITLES: [number, string][] = [
  [1, 'Стажёр'], [3, 'Повар'], [6, 'Су-шеф'], [10, 'Шеф'], [15, 'Бренд-шеф'], [20, 'Легенда кухни'],
];

export const chefTitle = (lvl: number) =>
  CHEF_TITLES.reduce((acc, [need, name]) => (lvl >= need ? name : acc), 'Не нанят');

/* ------------------------------------------------------------------ */
/* Дом: постоянные улучшения за сердечки                                */
/* ------------------------------------------------------------------ */

export type HomeId = 'house' | 'cat' | 'garden' | 'fountain' | 'sakura' | 'barn' | 'statue';

export interface HomeDef {
  id: HomeId;
  name: string;
  icon: (lvl: number) => string;
  cost: number;
  growth: number;
  max: number;
  text: string;
  value: (lvl: number) => string;
}

export const HOME: HomeDef[] = [
  {
    id: 'house', name: 'Дом', cost: 10, growth: 1.36, max: 30,
    icon: (l) => (l >= 10 ? 'h_house3' : l >= 4 ? 'h_house2' : 'h_house1'),
    text: 'Доход всех киосков', value: (l) => `+${l * 8}%`,
  },
  {
    id: 'cat', name: 'Кот Мандарин', cost: 12, growth: 1.7, max: 8, icon: () => 'h_cat',
    text: 'Сам приносит банки', value: (l) => (l ? `раз в ${catPeriod(l)} с` : 'спит'),
  },
  {
    id: 'garden', name: 'Огород', cost: 15, growth: 1.6, max: 10, icon: () => 'h_garden',
    text: 'Газировки в каждой банке', value: (l) => `+${l}`,
  },
  {
    id: 'fountain', name: 'Фонтан', cost: 20, growth: 1.65, max: 10, icon: () => 'h_fountain',
    text: 'Поток гостей', value: (l) => `+${l * 10}%`,
  },
  {
    id: 'sakura', name: 'Сакура', cost: 25, growth: 1.65, max: 10, icon: () => 'h_sakura',
    text: 'Шанс получить сердечко', value: (l) => `+${l * 5}%`,
  },
  {
    id: 'barn', name: 'Амбар', cost: 30, growth: 1.7, max: 10, icon: () => 'h_barn',
    text: 'Доход, пока вас нет', value: (l) => `${2 + l} ч, ${30 + l * 5}%`,
  },
  {
    id: 'statue', name: 'Золотой шеф', cost: 45, growth: 1.8, max: 8, icon: () => 'h_statue',
    text: 'Щедрость и частота VIP', value: (l) => `+${l * 15}%`,
  },
];

export const catPeriod = (lvl: number) => Math.max(3, 15 - lvl * 1.5);

/* ------------------------------------------------------------------ */
/* Цели: общий язык для дней, дел, заказов и сюжета                      */
/* ------------------------------------------------------------------ */

/** Счётчики: растут, когда игрок что-то делает. */
export type Counter =
  | 'gemsSpent' | 'cans' | 'served' | 'upgrades' | 'earned' | 'taps' | 'vip' | 'spins' | 'tv' | 'balloons' | 'chef'
  | 'unlock' | 'hearts' | 'orders' | 'contracts' | 'clean' | 'boss' | 'deals' | 'chests' | 'decor' | 'dish'
  | 'hot' | 'rankA' | 'parry';
/** Плюс цели, которые смотрят на текущее состояние улицы. */
export type GoalType = Counter | 'level' | 'open' | 'rating' | 'placed' | 'cards' | 'home' | 'pay' | 'power' | 'cozy' | 'combo';

/** i — номер киоска для целей про конкретную кухню. */
export interface Goal { t: GoalType; need: number; have: number; i?: number; ok?: boolean }

const times = (n: number) => plural(n, 'раз', 'раза', 'раз');

export const GOAL_INFO: Record<GoalType, { icon: string; text: (n: number, i: number) => string; tip: string }> = {
  gemsSpent: { icon: 'i_gem', text: (n) => `Потрать ${n} ${plural(n, 'алмаз', 'алмаза', 'алмазов')}`, tip: 'Лавка, колесо удачи, банкеты для VIP' },
  cans: { icon: 'i_soda', text: (n) => `Собери ${n} ${plural(n, 'банку', 'банки', 'банок')}`, tip: 'Гости роняют их на дорогу' },
  served: { icon: 'i_bag', text: (n) => `Обслужи ${n} ${plural(n, 'гостя', 'гостей', 'гостей')}`, tip: 'Чем уютнее улица, тем больше гостей' },
  upgrades: { icon: 'k_hammer', text: (n) => `Улучши киоски ${n} ${times(n)}`, tip: 'Кнопка с ценой под киоском' },
  earned: { icon: 'i_coin', text: (n) => `Заработай ${short(n)} монет`, tip: 'Считается любой доход' },
  taps: { icon: 'k_hat', text: (n) => `Помоги на кухне ${n} ${times(n)}`, tip: 'Нажимай на киоски' },
  vip: { icon: 'k_crown', text: (n) => `Обслужи ${n} VIP-${plural(n, 'гостя', 'гостей', 'гостей')}`, tip: 'Звёзды гуляют по улице с золотой надписью' },
  spins: { icon: 'i_star', text: (n) => `Крутани колесо ${n} ${times(n)}`, tip: 'Кнопка «Удача» справа' },
  tv: { icon: 'i_tv', text: () => 'Посмотри рекламу по ТВ', tip: 'Телевизор внизу слева' },
  balloons: { icon: 'p_balloon', text: (n) => `Поймай ${n} ${plural(n, 'шар', 'шара', 'шаров')} с подарком`, tip: 'Шары пролетают над улицей' },
  chef: { icon: 'k_hat', text: (n) => `Найми или обучи поваров: ${n}`, tip: 'Нажми на повара у киоска' },
  unlock: { icon: 'p_sign', text: () => 'Выкупи новый участок', tip: 'Следующий свободный участок на улице' },
  orders: { icon: 'i_clock', text: (n) => `Выполни ${n} ${plural(n, 'срочный заказ', 'срочных заказа', 'срочных заказов')}`, tip: 'Когда над киоском горит «Срочно!», жми быстрее' },
  hearts: { icon: 'i_heart', text: (n) => `Получи ${n} ${plural(n, 'сердечко', 'сердечка', 'сердечек')}`, tip: 'Их оставляют довольные гости' },
  contracts: { icon: 'p_sign', text: (n) => `Выполни ${n} ${plural(n, 'заказ', 'заказа', 'заказов')} с доски`, tip: 'Кнопка «Заказы» внизу слева' },
  clean: { icon: 'd_trash', text: (n) => `Расчисти ${n} ${plural(n, 'завал', 'завала', 'завалов')}`, tip: 'Жми на мусор и сорняки у дороги' },
  boss: { icon: 'b_raccoon', text: (n) => `Выиграй ${n} ${plural(n, 'дуэль', 'дуэли', 'дуэлей')}`, tip: 'Задания, вкладка «Боссы»' },
  deals: { icon: 'i_notes', text: (n) => `Заверши ${n} ${plural(n, 'дело', 'дела', 'дел')}`, tip: 'Задания, вкладка «Дела»' },
  chests: { icon: 'd_chest', text: (n) => `Открой ${n} ${plural(n, 'сундук', 'сундука', 'сундуков')}`, tip: 'Сундуки дают за дела, заказы и дуэли' },
  decor: { icon: 'p_flowers', text: (n) => `Купи ${n} ${plural(n, 'украшение', 'украшения', 'украшений')}`, tip: 'Кнопка «Декор» внизу слева' },
  dish: { icon: '', text: (n, i) => `Приготовь ${n} ${plural(n, ...DISHES[i])}`, tip: 'Нажатия на киоск ускоряют готовку' },
  level: { icon: '', text: (n, i) => `Подними киоск «${STALLS[i].name}» до ${n} уровня`, tip: 'Кнопка с ценой под киоском' },
  open: { icon: '', text: (_, i) => `Открой киоск «${STALLS[i].name}»`, tip: 'Накопи монеты и выкупи участок' },
  rating: { icon: 'i_star', text: (n) => `Подними рейтинг улицы до ${n} ${plural(n, 'звезды', 'звёзд', 'звёзд')}`, tip: 'Рейтинг растёт от украшений' },
  placed: { icon: 'p_lamp', text: (n) => `Укрась улицу: ${n} ${plural(n, 'украшение', 'украшения', 'украшений')}`, tip: 'Кнопка «Декор» внизу слева' },
  cards: { icon: 'k_hat', text: (n) => `Собери ${n} ${plural(n, 'рецепт', 'рецепта', 'рецептов')} из книги деда`, tip: 'Страницы лежат в сундуках' },
  home: { icon: 'h_house1', text: (n) => `Улучши усадьбу ${n} ${times(n)}`, tip: 'Кнопка «Дом»' },
  hot: { icon: 'k_pizza', text: (n) => `Выполни ${n} ${plural(n, 'горячий заказ', 'горячих заказа', 'горячих заказов')}`, tip: 'Самый трудный заказ на доске' },
  rankA: { icon: 'k_crown', text: (n) => `Победи босса с рангом A или S: ${n} ${times(n)}`, tip: 'Береги кухню, держи серию и не тяни время' },
  parry: { icon: 'i_bolt', text: (n) => `Отбей ${n} ${plural(n, 'удар', 'удара', 'ударов')} боссов`, tip: 'Жми на босса, когда кольца сойдутся' },
  power: { icon: 'k_hat', text: (n) => `Подними силу кухни до ${n}`, tip: 'Киоски, повара, рецепты и рейтинг улицы' },
  cozy: { icon: 'd_carousel', text: (n) => `Доведи уют улицы до ${n}`, tip: 'Каждое украшение добавляет уют' },
  combo: { icon: 'i_bolt', text: (n) => `Собери в дуэли серию ×${n}`, tip: 'Подавай блюда без ошибок и не зевай' },
  pay: { icon: 'k_sack', text: (n) => `Внеси ${short(n)} монет в фонд улицы`, tip: 'Кнопка «Внести» в окне сюжета' },
};
export const goalIcon = (g: Goal) => GOAL_INFO[g.t].icon || `k_${STALLS[g.i ?? 0].id}`;
export const goalText = (g: Goal) => GOAL_INFO[g.t].text(g.need, g.i ?? 0);

/* ------------------------------------------------------------------ */
/* Почта                                                               */
/* ------------------------------------------------------------------ */

export interface MailDef {
  id: string;
  from: string;
  sprite: string;
  title: string;
  text: string;
  reward: Reward;
  when: (s: GameState) => boolean;
}

const has = (i: number) => (s: GameState) => s.stalls[i].level > 0 || s.city > 0;

export const MAILS: MailDef[] = [
  {
    id: 'veteran', from: 'Дед Тимофей', sprite: 'c_grandpa', title: 'Ветерану улицы',
    text: 'Помню, помню, как ты уже наводил здесь порядок! С тех пор многое изменилось: и цены другие, и соседи новые. Начинаем сначала, но не с пустыми руками. Держи сундук из моих запасов.',
    reward: { gems: 25, soda: 30, chest: 'royal' }, when: (s) => s.veteran,
  },
  {
    id: 'raccoon', from: 'Енот Гоша', sprite: 'b_raccoon', title: 'Больше не ворую',
    text: 'Привет! Я теперь хожу через прилавок, как все. Нашёл на свалке ещё кое-что. Мыл лапами, честно. Если что, я гуляю по улице, махни мне!',
    reward: { soda: 25, chest: 'gift' }, when: (s) => (s.boss.wins.raccoon ?? 0) > 0,
  },
  {
    id: 'press', from: 'Э. Пресный', sprite: 'b_tycoon', title: 'Официальное уведомление',
    text: 'Уважаемый владелец улицы. Ваши цветы раздражают моих акционеров. Прилагаю кубик. Он питательный. Он серый. Больше о нём сказать нечего.',
    reward: { gems: 6 }, when: (s) => s.stats.chapters >= 3,
  },
  {
    id: 'robot', from: 'Подавала-1', sprite: 'b_robot', title: 'Отчёт №1',
    text: 'Вымыто тарелок: 4 012. Разбито: 11. Обнаружено новое хобби: нюхать суп. Носа нет, но процесс приятный. Конец отчёта. Бип.',
    reward: { soda: 40, energy: 1 }, when: (s) => (s.boss.wins.robot ?? 0) > 0,
  },
  {
    id: 'panda', from: 'Бобо', sprite: 'b_panda', title: 'Бобо пишет письмо',
    text: 'Бобо скучает. Бобо поправился на девять килограммов. Доктор сказал: наконец-то. Бобо посылает подарок и поклон.',
    reward: { hearts: 25, chest: 'chest' }, when: (s) => (s.boss.wins.panda ?? 0) > 0,
  },
  {
    id: 'yeti', from: 'Йети Федя', sprite: 'b_yeti', title: 'Связал вам шарф',
    text: 'Здрасте. Он вышел длиной сорок метров, на почте отказались принимать. Поэтому шлю алмазы. А за шарфом заходите сами.',
    reward: { gems: 25, hearts: 30 }, when: (s) => (s.boss.wins.yeti ?? 0) > 0,
  },
  {
    id: 'finale', from: 'Эдик', sprite: 'b_tycoon', title: 'Про укроп',
    text: 'Мою посуду третью неделю. Вчера попробовал клубнику и сидел на ступеньках минут двадцать. Спасибо, что не сдались тогда. И деду привет.',
    reward: { gems: 60, chest: 'royal' }, when: (s) => s.stats.chapters >= 21,
  },
  {
    id: 'welcome', from: 'Кендзи', sprite: 'chef_onigiri', title: 'Добро пожаловать!',
    text: 'Конничива! Дед Тимофей оставил тебе не просто ключи, а целую историю. Держи газировку и алмазы на первое время. Построим самую вкусную улицу в мире!',
    reward: { gems: 10, soda: 10 }, when: (s) => s.tut >= 3,
  },
  {
    id: 'pho', from: 'Линь', sprite: 'chef_pho', title: 'Бульон любит терпение',
    text: 'Привет, это Линь! Спасибо за тележку: колёса скрипят, зато суп не расплёскивается. Если гости долго ждут, стукни по киоску, и я потороплюсь.',
    reward: { soda: 15 }, when: has(1),
  },
  {
    id: 'croissant', from: 'Жан-Пьер', sprite: 'chef_croissant', title: 'О-ля-ля!',
    text: 'Круассан не булка, круассан — это архитектура! Мерси за чудесный домик с розовой вывеской. Усы и я в полном восторге.',
    reward: { gems: 5, soda: 10 }, when: has(2),
  },
  {
    id: 'granny', from: 'Баба Зина', sprite: 'c_granny', title: 'Ты сам-то кушаешь?',
    text: 'Всем готовишь, а своя тарелка небось пустая. Вот тебе на газировочку. И шапку надень, вечером прохладно.',
    reward: { soda: 30 }, when: (s) => s.day.n >= 3,
  },
  {
    id: 'burger', from: 'Джо', sprite: 'chef_burger', title: 'Йоу, босс!',
    text: 'Гриль горячий, кепка на месте, котлеты шкворчат. Кстати, бургер на крыше настоящий? Спрашиваю для друга.',
    reward: { gems: 5, soda: 20 }, when: has(3),
  },
  {
    id: 'critic', from: 'Барон фон Вилка', sprite: 'v_critic', title: 'Рецензия',
    text: 'Я посетил вашу улицу инкогнито: цилиндр и монокль, разумеется, никто не заметил. Вердикт: съедобно. Очень. Заверните две порции с собой.',
    reward: { gems: 10 }, when: (s) => s.stats.vip >= 2,
  },
  {
    id: 'taco', from: 'Диего', sprite: 'chef_taco', title: 'Осторожно, остро!',
    text: 'Амиго! Мой соус официально признан жидким огнём. Если гость покраснел и машет руками, это комплимент. Держи монет на огнетушитель.',
    reward: { min: 1, soda: 20 }, when: has(4),
  },
  {
    id: 'cat', from: 'Кот Мандарин', sprite: 'h_cat', title: 'Мяу',
    text: 'Мяу. Мяу-мяу, мр-р. (Перевод: банки на улице теперь мои. Так и быть, делюсь.)',
    reward: { gems: 5, hearts: 5 }, when: (s) => s.home.cat > 0,
  },
  {
    id: 'pizza', from: 'Лука', sprite: 'chef_pizza', title: 'Мамма миа!',
    text: 'Печь растоплена, тесто летает под потолком. Вчера кто-то попросил ананас. Я поплакал и отказал. Обнимаю, твой Лука.',
    reward: { gems: 8, soda: 30 }, when: has(5),
  },
  {
    id: 'star', from: 'Голд Лев', sprite: 'v_star', title: 'Я у вас пел!',
    text: 'Бро, твоя улица качает! Вставлю в новый клип: я, шуба и гигантская пицца. Лови алмазы на хайп.',
    reward: { gems: 12 }, when: (s) => s.stats.vip >= 6,
  },
  {
    id: 'boba', from: 'Мэй', sprite: 'chef_boba', title: 'Шарики!',
    text: 'Приветик! Сегодня гость спросил, из чего сделаны шарики. Я сказала, что из счастья. Технически из тапиоки, но это почти одно и то же.',
    reward: { gems: 10, soda: 40 }, when: has(6),
  },
  {
    id: 'pelmeni', from: 'Алёна', sprite: 'chef_pelmeni', title: 'Пельмени стынут!',
    text: 'Самовар кипит, сметана в холодильнике, бабушка передаёт привет. Теперь на улице кухни восьми стран. Может, пора и новый город покорить?',
    reward: { gems: 15, hearts: 20 }, when: has(7),
  },
  {
    id: 'city', from: 'Мэр', sprite: 'c_office', title: 'Ключи от города',
    text: 'Наш город наслышан о вашей улице! Повара приехали вместе с вами, дом тоже перевезли. Не спрашивайте как, но грузчики были впечатлены.',
    reward: { gems: 20, soda: 50 }, when: (s) => s.city >= 1,
  },
];

/* ------------------------------------------------------------------ */
/* Колесо удачи, VIP-клуб, магазин                                      */
/* ------------------------------------------------------------------ */

export interface WheelSlot { icon: string; label: string; color: string; weight: number; reward: Reward }

export const WHEEL: WheelSlot[] = [
  { icon: 'i_coin', label: '1 мин', color: '#ffd24a', weight: 22, reward: { min: 1 } },
  { icon: 'i_soda', label: '12', color: '#ff8a3c', weight: 19, reward: { soda: 12 } },
  { icon: 'i_gem', label: '3', color: '#fff0b8', weight: 15, reward: { gems: 3 } },
  { icon: 'i_gift', label: '', color: '#ff6f61', weight: 12, reward: { chest: 'gift' } },
  { icon: 'i_heart', label: '8', color: '#ffd24a', weight: 14, reward: { hearts: 8 } },
  { icon: 'k_sack', label: '4 мин', color: '#ff8a3c', weight: 9, reward: { min: 4 } },
  { icon: 'k_gems', label: '20', color: '#fff0b8', weight: 4, reward: { gems: 20 } },
  { icon: 'd_chest', label: '', color: '#6fd3ff', weight: 5, reward: { chest: 'chest' } },
];
export const WHEEL_FREE_SEC = 20 * 60;
export const WHEEL_COST = 5;

export const VIP_STEPS = [1, 3, 6, 10, 15, 22, 30, 40, 55, 75];
export const vipGift = (lvl: number): Reward => ({ gems: 4 + lvl * 2, soda: 15 + lvl * 15 });

export interface ShopItem {
  id: string;
  icon: string;
  title: string;
  text: string;
  gems: number;
  reward?: Reward;
  boost?: 'turbo' | 'rush';
}

export const SHOP: ShopItem[] = [
  { id: 'chest', icon: 'd_chest', title: 'Сундук', text: '3 страницы из книги рецептов', gems: 25, reward: { chest: 'chest' } },
  { id: 'royal', icon: 'd_chest2', title: 'Королевский сундук', text: '5 страниц, одна точно эпическая', gems: 70, reward: { chest: 'royal' } },
  { id: 'rush', icon: 'i_mega', title: 'Толпа гостей', text: 'Гостей втрое больше на 90 секунд', gems: 6, boost: 'rush' },
  { id: 'turbo', icon: 'i_bolt', title: 'Турбо-кухня', text: 'Все готовят вдвое быстрее, 5 минут', gems: 10, boost: 'turbo' },
  { id: 'soda1', icon: 'i_soda', title: 'Упаковка газировки', text: '+40 банок', gems: 12, reward: { soda: 40 } },
  { id: 'energy', icon: 'i_bolt', title: 'Второе дыхание', text: '+1 попытка в дуэлях с боссами', gems: 10, reward: { energy: 1 } },
  { id: 'soda2', icon: 'k_crate', title: 'Ящик газировки', text: '+250 банок', gems: 60, reward: { soda: 250 } },
  { id: 'time1', icon: 'i_clock', title: 'Полчаса работы', text: 'Доход за 30 минут прямо сейчас', gems: 60, reward: { min: 30 } },
];
export const GIFT_SEC = 45 * 60;
export const GIFT: Reward = { gems: 3, soda: 10, chest: 'gift' };
/** Реклама удваивает доход на 4 минуты, потом телевизор остывает. */
export const TV_MIN = 4;
export const TV_WAIT_SEC = 9 * 60;

/* ------------------------------------------------------------------ */
/* Города                                                              */
/* ------------------------------------------------------------------ */

export interface CityDef { name: string; theme: string; blurb: string }

export const CITIES: CityDef[] = [
  { name: 'Зелёный квартал', theme: 'meadow', blurb: 'Уютная улица, с которой всё началось' },
  { name: 'Сакура-парк', theme: 'sakura', blurb: 'Лепестки падают прямо в суп' },
  { name: 'Тропический берег', theme: 'beach', blurb: 'Песок, пальмы и очередь за бабл-ти' },
  { name: 'Осенний бульвар', theme: 'autumn', blurb: 'Самое время для горячего' },
  { name: 'Снежногорск', theme: 'winter', blurb: 'Пельмени здесь лепят из снега. Шутка' },
  { name: 'Ночной рынок', theme: 'night', blurb: 'Фонари, светлячки и аппетит до утра' },
];
export const cityOf = (n: number) => CITIES[n % CITIES.length];
/** Во сколько раз цены в городе выше стартовых. Подобрано симуляцией, чтобы каждый город занимал сопоставимое время. */
const PRICES = [1, 6, 14, 27, 44, 62];
export const cityPrices = (city: number) => PRICES[city] ?? 62 * 1.4 ** (city - 5);
export const STAR_BONUS = 0.05;
