import { STALLS, type ChestKind, type Reward } from './config';
import { plural, short } from './format';
import type { GameState } from './engine';

/* ------------------------------------------------------------------ */
/* Книга рецептов: страницы из сундуков                                  */
/* ------------------------------------------------------------------ */

/** Код карточки: номер киоска + редкость, например «03». */
export const RARITY = [
  { name: 'Обычный', color: '#8b9fb0', soft: '#e6edf2', bonus: 0.05 },
  { name: 'Редкий', color: '#3a9fe6', soft: '#d3edff', bonus: 0.08 },
  { name: 'Эпический', color: '#9c5bd8', soft: '#eadcff', bonus: 0.14 },
  { name: 'Легендарный', color: '#f0981c', soft: '#ffe9b5', bonus: 0.25 },
];
export const RECIPES: [string, string, string, string][] = [
  ['С тунцом', 'С лососем', 'На гриле', 'Императорский'],
  ['С курицей', 'С говядиной', 'Огненный', 'Двенадцать часов'],
  ['Масляный', 'Миндальный', 'С трюфелем', 'Сорок слоёв'],
  ['Классический', 'Двойной сыр', 'Копчёный', 'Небоскрёб'],
  ['С фасолью', 'С креветкой', 'Аль пастор', 'Вулкан'],
  ['Маргарита', 'Пепперони', 'Четыре сыра', 'Рецепт нонны'],
  ['Классический', 'С манго', 'Тигровый сахар', 'Млечный путь'],
  ['Домашние', 'С олениной', 'В горшочке', 'Бабушкин секрет'],
];
export const CARD_TOTAL = STALLS.length * 4;
/** Сколько копий страницы нужно для каждого уровня рецепта. */
export const CARD_STEPS = [1, 3, 7, 14, 26];
export const cardLevel = (copies: number) => CARD_STEPS.filter((x) => copies >= x).length;
export const cardInfo = (id: string) => {
  const i = Number(id[0]);
  const r = Number(id[1]);
  return { i, r, icon: `k_${STALLS[i].id}`, title: RECIPES[i][r], rarity: RARITY[r].name, color: RARITY[r].color, soft: RARITY[r].soft, bonus: RARITY[r].bonus };
};

export const CHESTS: Record<ChestKind, { name: string; icon: string; cards: number; odds: number[]; soda: [number, number]; gems: [number, number]; hearts: number }> = {
  gift: { name: 'Посылка', icon: 'i_gift', cards: 1, odds: [80, 18, 2, 0], soda: [3, 6], gems: [0, 0], hearts: 0 },
  chest: { name: 'Сундук', icon: 'd_chest', cards: 3, odds: [62, 30, 7, 1], soda: [7, 14], gems: [0, 2], hearts: 4 },
  royal: { name: 'Королевский сундук', icon: 'd_chest2', cards: 5, odds: [42, 38, 16, 4], soda: [18, 30], gems: [2, 5], hearts: 12 },
};

/* ------------------------------------------------------------------ */
/* Благоустройство                                                     */
/* ------------------------------------------------------------------ */

export interface DecorDef {
  id: string;
  name: string;
  k: string;
  /** Ширина на улице в условных единицах и отношение высоты к ширине. */
  w: number;
  r: number;
  cozy: number;
  /** Цена в алмазах. У трофеев цены нет: их не продают. */
  cost?: number;
  /** С какого уровня игрока появляется в каталоге. */
  lvl: number;
  /** Светится ночью. */
  glow?: boolean;
  /** Золотая статуя побеждённого босса. */
  gold?: boolean;
  /** Парит над землёй. */
  fly?: boolean;
}

const D = (id: string, name: string, k: string, w: number, r: number, cozy: number, cost: number, lvl: number, x: Partial<DecorDef> = {}): DecorDef =>
  ({ id, name, k, w, r, cozy, cost, lvl, ...x });

export const DECOR: DecorDef[] = [
  D('flowers', 'Клумба', 'p_flowers', 74, 0.83, 2, 8, 1),
  D('bush', 'Цветущий куст', 'p_bush_pink', 100, 0.89, 2, 9, 1),
  D('lamp', 'Фонарь', 'p_lamp', 76, 2.13, 3, 12, 1, { glow: true }),
  D('oak', 'Старый дуб', 'p_tree', 158, 1.1, 3, 15, 2),
  D('bench', 'Скамейка', 'p_bench', 98, 0.96, 4, 21, 2),
  D('tree', 'Сакура', 'p_sakura', 158, 1.1, 5, 26, 3),
  D('table', 'Столик с зонтом', 'd_table', 108, 1.25, 6, 33, 4),
  D('palm', 'Пальма', 'p_palm', 164, 0.99, 5, 26, 5),
  D('topiary', 'Куст-кот', 'd_topiary', 78, 1.67, 7, 39, 6),
  D('snowman', 'Снеговик', 'p_snowman', 96, 1.1, 6, 32, 7),
  D('clock', 'Уличные часы', 'd_clock', 56, 2.86, 9, 55, 8, { glow: true }),
  D('well', 'Колодец желаний', 'd_well', 118, 1.38, 9, 50, 9),
  D('garden', 'Огородик', 'h_garden', 162, 0.68, 9, 50, 10),
  D('booth', 'Телефонная будка', 'd_booth', 74, 1.83, 11, 65, 12),
  D('fountain', 'Фонтан', 'h_fountain', 146, 0.98, 13, 80, 14),
  D('cupcake', 'Памятник кексу', 'd_cupcake', 108, 1.5, 15, 95, 17),
  D('pond', 'Пруд с карпами', 'd_pond', 168, 0.64, 16, 100, 20),
  D('balloon', 'Воздушный шар', 'p_balloon', 118, 1.59, 18, 115, 23, { fly: true }),
  D('gazebo', 'Беседка', 'd_gazebo', 142, 1.32, 21, 140, 26, { glow: true }),
  D('stage', 'Летняя сцена', 'd_stage', 158, 1.01, 24, 160, 30),
  D('windmill', 'Мельница', 'd_windmill', 134, 1.44, 28, 190, 34),
  D('lighthouse', 'Маяк', 'd_lighthouse', 84, 2.33, 32, 225, 40, { glow: true }),
  D('carousel', 'Карусель', 'd_carousel', 160, 1.18, 40, 285, 46, { glow: true }),
  D('statue', 'Золотой шеф', 'h_statue', 92, 2.06, 52, 375, 60),
  D('manor', 'Белый особняк', 'h_house3', 206, 1.11, 75, 570, 80, { glow: true }),
  ...([['raccoon', 0.97], ['robot', 1.19], ['tycoon', 1.47], ['panda', 1.12], ['crab', 0.89], ['pumpkin', 1.03], ['yeti', 0.99], ['dragon', 1.22], ['mech', 1]] as [string, number][])
    .map(([b, r]): DecorDef => ({ id: `gold_${b}`, name: 'Золотая статуя', k: `b_${b}`, w: 100, r, cozy: 14, lvl: 1, gold: true })),
];
export const DECOR_BY: Record<string, DecorDef> = Object.fromEntries(DECOR.map((d) => [d.id, d]));
/** Каждая следующая такая же вещь дороже предыдущей. */
export const DECOR_GROWTH = 1.18;

/** Уют, с которого начинается каждая звезда рейтинга. */
export const RATING = [8, 36, 105, 220, 400];
export const RATING_NAMES = ['Заброшенная', 'Уютная', 'Нарядная', 'Любимая', 'Знаменитая', 'Легендарная'];
export const RATING_PERKS = [
  'трава зазеленеет, гости вернутся', 'вдоль дороги расцветут цветы', 'загорятся гирлянды', 'мостовую украсят сердечки', 'над улицей пойдут салюты',
];

export const SETS = [
  { id: 'park', name: 'Тенистый парк', items: ['bench', 'tree', 'fountain'], text: 'гостей +15%' },
  { id: 'old', name: 'Старый город', items: ['lamp', 'clock', 'well'], text: 'улучшения дешевле на 6%' },
  { id: 'sea', name: 'У моря', items: ['palm', 'pond', 'lighthouse'], text: 'VIP щедрее на 40%' },
  { id: 'fair', name: 'Ярмарка', items: ['table', 'stage', 'carousel'], text: 'доход +15%' },
  { id: 'chef', name: 'Аллея славы', items: ['topiary', 'cupcake', 'statue'], text: 'сила кухни +10%' },
] as const;

/* ------------------------------------------------------------------ */
/* Боссы                                                               */
/* ------------------------------------------------------------------ */

export type BossId = 'raccoon' | 'robot' | 'tycoon' | 'panda' | 'crab' | 'pumpkin' | 'yeti' | 'dragon' | 'mech';

/** Приёмы боссов в дуэли. */
export type Move = 'volley' | 'slam' | 'shuffle' | 'fog' | 'steal' | 'freeze' | 'grey' | 'devour';
export interface BossDef {
  id: BossId;
  name: string;
  epithet: string;
  /** Приёмы по фазам боя: закуска, главное блюдо, ярость. */
  moves: [Move[], Move[], Move[]];
  k: string;
  sky: [string, string];
  ground: string;
  shot: string;
  /** Объём аппетита (в порциях без серии при равной силе) и секунды на одно желание. */
  hits: number;
  wish: number;
  /** Сила кухни, на которую рассчитана сюжетная дуэль. */
  rec: number;
  yum: string[];
  bad: string;
  slow: string;
  rage: string;
}

export const BOSSES: BossDef[] = [
  {
    id: 'raccoon', name: 'Енот Гоша', epithet: 'Гроза мусорных баков', k: 'b_raccoon', sky: ['#ffe08a', '#ffb765'], ground: '#a9cf45', shot: '#b9c2c9', hits: 88, wish: 3.6, rec: 95,
    moves: [['volley'], ['steal', 'volley'], ['slam', 'steal', 'volley']],
    yum: ['Ням!', 'Ещё!', 'Мой живот поёт!'], bad: 'Это я не просил!', slow: 'Ну где же еда?', rage: 'Аппетит проснулся!',
  },
  {
    id: 'robot', name: 'Подавала-1', epithet: 'Официант без вкуса', k: 'b_robot', sky: ['#cfe3ee', '#8fb2c6'], ground: '#9bb0a8', shot: '#8d979e', hits: 102, wish: 3.3, rec: 380,
    moves: [['volley'], ['shuffle', 'volley'], ['slam', 'shuffle', 'volley']],
    yum: ['БИП!', 'Вкус: 9 из 10', 'Ошибка: вкусно'], bad: 'Неверный ввод!', slow: 'Ожидание… ожидание…', rage: 'Режим «Обжора» включён!',
  },
  {
    id: 'tycoon', name: 'Эдуард Пресный', epithet: 'Король серых кубиков', k: 'b_tycoon', sky: ['#e2e0dc', '#a9a49d'], ground: '#a19c90', shot: '#8b8b8b', hits: 112, wish: 3.1, rec: 850,
    moves: [['grey', 'volley'], ['slam', 'grey'], ['devour', 'slam', 'volley']],
    yum: ['Хм.', 'Терпимо.', 'Это… случайность.'], bad: 'Какая гадость.', slow: 'Время — деньги.', rage: 'Почему я хочу ещё?!',
  },
  {
    id: 'panda', name: 'Сумо-панда Бобо', epithet: 'Гора с палочками', k: 'b_panda', sky: ['#ffe3ec', '#ffb3c9'], ground: '#b8d46c', shot: '#7cbf4a', hits: 112, wish: 3.1, rec: 850,
    moves: [['slam'], ['shuffle', 'slam', 'volley'], ['devour', 'slam', 'shuffle']],
    yum: ['Бобо рад!', 'Омм-ном-ном', 'Бобо кланяется'], bad: 'Бобо не это хотел', slow: 'Бобо ждёт…', rage: 'Бобо открыл второй желудок!',
  },
  {
    id: 'crab', name: 'Капитан Клешня', epithet: 'Ужас семи кастрюль', k: 'b_crab', sky: ['#aeeaf5', '#5fc3e4'], ground: '#f0d28e', shot: '#6fd0f2', hits: 114, wish: 3, rec: 920,
    moves: [['volley', 'slam'], ['fog', 'volley'], ['slam', 'fog', 'volley']],
    yum: ['Йо-хо-хо!', 'Полундра, вкусно!', 'В трюм!'], bad: 'За борт это!', slow: 'Шевелитесь, салаги!', rage: 'Свистать всех на добавку!',
  },
  {
    id: 'pumpkin', name: 'Тыквенный король', epithet: 'Его семечковое величество', k: 'b_pumpkin', sky: ['#ffd9a0', '#e98f4a'], ground: '#c9a94a', shot: '#f3e3b0', hits: 116, wish: 3, rec: 1300,
    moves: [['fog', 'volley'], ['slam', 'fog'], ['devour', 'fog', 'slam']],
    yum: ['Мы довольны!', 'По-королевски!', 'Ещё, челядь!'], bad: 'Казнить это блюдо!', slow: 'Король не ждёт!', rage: 'Королевский пир!',
  },
  {
    id: 'yeti', name: 'Йети Федя', epithet: 'Хозяин ледяного погреба', k: 'b_yeti', sky: ['#dff1ff', '#93c4ea'], ground: '#e6f0f8', shot: '#ffffff', hits: 118, wish: 2.9, rec: 1600,
    moves: [['freeze', 'volley'], ['slam', 'freeze'], ['fog', 'freeze', 'slam']],
    yum: ['Тепло-о!', 'Спасибочки!', 'Ой, вкусно'], bad: 'Холодное же…', slow: 'Мёрзну тут…', rage: 'Федя разогрелся!',
  },
  {
    id: 'dragon', name: 'Дракон Уголёк', epithet: 'Тысячелетний огонёк', k: 'b_dragon', sky: ['#5a4a9e', '#d1597a'], ground: '#4f6a5a', shot: '#ff8a2c', hits: 118, wish: 2.9, rec: 1400,
    moves: [['volley', 'slam'], ['fog', 'volley'], ['devour', 'slam', 'volley']],
    yum: ['ПЫХ!', 'Искра растёт!', 'Жарче!'], bad: 'Тьфу, зола!', slow: 'Огонь гаснет…', rage: 'ПЛАМЯ ПРОСНУЛОСЬ!',
  },
  {
    id: 'mech', name: 'Мега-Комбайн', epithet: 'Последний довод серости', k: 'b_mech', sky: ['#3c3f63', '#8a4b57'], ground: '#565a66', shot: '#9aa2ab', hits: 128, wish: 2.8, rec: 1950,
    moves: [['shuffle', 'volley'], ['grey', 'freeze', 'slam'], ['devour', 'volley', 'slam', 'shuffle']],
    yum: ['ПЕРЕГРЕВ ВКУСОМ', 'СЫРЬЁ… ВКУСНОЕ', 'ОШИБКА 404: СЕРОСТЬ'], bad: 'НЕ ТОТ ИНГРЕДИЕНТ', slow: 'ПРОСТОЙ КОНВЕЙЕРА', rage: 'ФИНАЛЬНАЯ ПЕРЕДАЧА!',
  },
];
export const BOSS_BY = Object.fromEntries(BOSSES.map((b) => [b.id, b])) as Record<BossId, BossDef>;
export const ENERGY_MAX = 5;
export const ENERGY_SEC = 8 * 60;

/* ------------------------------------------------------------------ */
/* Доска заказов                                                       */
/* ------------------------------------------------------------------ */

export interface ContractTpl { k: string; title: string; text: string; when?: (s: GameState) => boolean }
export const CONTRACTS: ContractTpl[] = [
  { k: 'c_boy', title: 'Школьный поход', text: 'Нас тридцать человек, и мы уже смотрим на экскурсовода голодными глазами.' },
  { k: 'c_office', title: 'Срочное совещание', text: 'Если не накормить бухгалтерию до обеда, отчёта не будет никогда.' },
  { k: 'c_granny', title: 'Именины бабы Зины', text: 'Гостей будет немного. Человек восемьдесят.' },
  { k: 'c_girl', title: 'Пикник в парке', text: 'Плед есть, погода есть, комары есть. Еды нет!' },
  { k: 'c_hipster', title: 'Открытие барбершопа', text: 'Бороды у всех, закусок ни у кого.' },
  { k: 'c_afro', title: 'Вечеринка диджея', text: 'Басы качают, но животы урчат громче басов.' },
  { k: 'c_tourist', title: 'Автобус туристов', text: 'Фотографируют всё подряд. Едят ещё быстрее.' },
  { k: 'c_sport', title: 'Городской марафон', text: 'После сорока километров съем даже медаль. Спасайте!' },
  { k: 'c_grandpa', title: 'Клуб старых поваров', text: 'Придут друзья молодости. Аппетит у них тоже молодой.' },
  { k: 'v_lady', title: 'Съёмки кино', text: 'По сценарию я плачу над тарелкой. Дублей будет тридцать.', when: (s) => s.stats.vip > 0 },
  { k: 'v_star', title: 'Фуршет на концерте', text: 'Бро, фанаты сказали прямо: нет еды, нет концерта.', when: (s) => s.stats.vip > 1 },
  { k: 'v_critic', title: 'Тайная дегустация', text: 'Двенадцать критиков. Все инкогнито. Все в цилиндрах.', when: (s) => s.stats.vip > 2 },
  { k: 'b_raccoon', title: 'Сходка енотов', text: 'Приду с друзьями. Лапы вымоем, честное енотское!', when: (s) => !!s.boss.wins.raccoon },
  { k: 'b_robot', title: 'Корпоратив роботов', text: 'Есть мы не умеем. Но смотреть на еду очень приятно. Бип.', when: (s) => !!s.boss.wins.robot },
  { k: 'b_panda', title: 'Завтрак Бобо', text: 'Это не банкет. Это только завтрак.', when: (s) => !!s.boss.wins.panda },
];

/* ------------------------------------------------------------------ */
/* Медали                                                              */
/* ------------------------------------------------------------------ */

export interface MedalDef {
  id: string;
  icon: string;
  title: string;
  text: (n: number) => string;
  value: (s: GameState) => number;
  tiers: number[];
  /** Секретная: условие скрыто, пока не выполнено. */
  secret?: string;
}

const times = (n: number) => plural(n, 'раз', 'раза', 'раз');
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
const count = (n: number, a: string, b: string, c: string) => `${short(n)} ${plural(n, a, b, c)}`;

export const MEDALS: MedalDef[] = [
  { id: 'plevel', icon: 'xp', title: 'Имя на афише', text: (n) => `Достигни ${n} уровня игрока`, value: (s) => s.player.lvl, tiers: [10, 25, 50, 75, 100, 150, 200] },
  { id: 'story', icon: 'c_grandpa', title: 'Главный герой', text: (n) => `Пройди ${count(n, 'главу', 'главы', 'глав')} сюжета`, value: (s) => s.stats.chapters, tiers: [3, 6, 10, 15, 21, 30, 50] },
  { id: 'boss', icon: 'b_raccoon', title: 'Укротитель аппетитов', text: (n) => `Выиграй ${count(n, 'дуэль', 'дуэли', 'дуэлей')} с боссами`, value: (s) => s.stats.boss, tiers: [5, 15, 40, 100, 250] },
  { id: 'gold', icon: 'h_statue', title: 'Золотая коллекция', text: (n) => `Получи ${count(n, 'золотую статую', 'золотые статуи', 'золотых статуй')} боссов`, value: (s) => Object.keys(s.boss.wins).length, tiers: [3, 6, 9] },
  { id: 'rankS', icon: 'k_crown', title: 'Высший балл', text: (n) => `Победи босса с рангом S ${n} ${times(n)}`, value: (s) => s.stats.rankS, tiers: [1, 5, 15, 40, 100] },
  { id: 'combo', icon: 'i_bolt', title: 'Горячая серия', text: (n) => `Собери в дуэли серию ×${n}`, value: (s) => s.stats.combo, tiers: [30, 50, 75, 110, 160] },
  { id: 'parry', icon: 'i_bolt', title: 'Стальные нервы', text: (n) => `Отбей ${count(n, 'удар', 'удара', 'ударов')} боссов`, value: (s) => s.stats.parry, tiers: [10, 40, 120, 300] },
  { id: 'power', icon: 'k_hat', title: 'Сила вкуса', text: (n) => `Подними силу кухни до ${short(n)}`, value: (s) => s.stats.maxPower, tiers: [400, 800, 1300, 2000, 3500] },
  { id: 'earned', icon: 'i_coin', title: 'Монетный двор', text: (n) => `Заработай ${short(n)} монет`, value: (s) => s.stats.earned, tiers: [1e6, 1e8, 1e10, 1e12, 1e14, 1e16] },
  { id: 'stalls', icon: 'p_sign', title: 'Ресторатор', text: (n) => `Открой ${count(n, 'киоск', 'киоска', 'киосков')} в одном городе`, value: (s) => s.stats.maxStalls, tiers: [4, 6, 8] },
  { id: 'level', icon: 'i_star', title: 'Высокая кухня', text: (n) => `Подними любой киоск до ${n} уровня`, value: (s) => s.stats.maxLevel, tiers: [50, 75, 100, 150, 200, 300] },
  { id: 'upgrades', icon: 'k_hammer', title: 'Мастер на все руки', text: (n) => `Улучши киоски ${short(n)} ${times(n)}`, value: (s) => s.stats.upgrades, tiers: [200, 800, 2000, 5000, 10000] },
  { id: 'rating', icon: 'i_star', title: 'Пятизвёздочная улица', text: (n) => `Подними рейтинг улицы до ${n} ★`, value: (s) => s.stats.maxRating, tiers: [2, 3, 4, 5] },
  { id: 'decor', icon: 'd_carousel', title: 'Городской дизайнер', text: (n) => `Купи ${count(n, 'украшение', 'украшения', 'украшений')}`, value: (s) => s.stats.decor, tiers: [8, 20, 40, 70, 120] },
  { id: 'clean', icon: 'd_trash', title: 'Генеральная уборка', text: (n) => `Расчисти ${count(n, 'завал', 'завала', 'завалов')}`, value: (s) => s.stats.clean, tiers: [12, 35, 70, 140] },
  { id: 'cards', icon: 'k_hat', title: 'Книга деда', text: (n) => `Найди ${count(n, 'рецепт', 'рецепта', 'рецептов')}`, value: (s) => Object.keys(s.cards).length, tiers: [8, 16, 24, 32] },
  { id: 'cardmax', icon: 'k_croissant', title: 'Рука мастера', text: (n) => `Доведи любой рецепт до ${n} уровня`, value: (s) => s.stats.maxCard, tiers: [3, 4, 5] },
  { id: 'chests', icon: 'd_chest', title: 'Кладоискатель', text: (n) => `Открой ${count(n, 'сундук', 'сундука', 'сундуков')}`, value: (s) => s.stats.chests, tiers: [20, 60, 150, 400, 1000] },
  { id: 'contracts', icon: 'i_bag', title: 'Человек слова', text: (n) => `Выполни ${count(n, 'заказ', 'заказа', 'заказов')} с доски`, value: (s) => s.stats.contracts, tiers: [10, 30, 80, 200, 500] },
  { id: 'hot', icon: 'k_pizza', title: 'С пылу с жару', text: (n) => `Выполни ${count(n, 'горячий заказ', 'горячих заказа', 'горячих заказов')}`, value: (s) => s.stats.hot, tiers: [3, 12, 40, 100] },
  { id: 'deals', icon: 'i_notes', title: 'Деловой подход', text: (n) => `Заверши ${count(n, 'дело', 'дела', 'дел')}`, value: (s) => s.stats.deals, tiers: [20, 80, 200, 500, 1200] },
  { id: 'dish', icon: 'k_onigiri', title: 'Большая кухня', text: (n) => `Приготовь ${short(n)} порций`, value: (s) => s.stats.dish, tiers: [5e3, 25e3, 1e5, 5e5] },
  { id: 'served', icon: 'c_girl', title: 'Гостеприимство', text: (n) => `Обслужи ${count(n, 'гостя', 'гостей', 'гостей')}`, value: (s) => s.stats.served, tiers: [300, 1200, 4000, 12e3, 30e3] },
  { id: 'chefs', icon: 'k_hat', title: 'Кадры решают всё', text: (n) => `Найми и обучи поваров ${n} ${times(n)}`, value: (s) => s.stats.chef, tiers: [20, 45, 80, 130, 200] },
  { id: 'cans', icon: 'i_soda', title: 'Газированный магнат', text: (n) => `Собери ${short(n)} банок`, value: (s) => s.stats.cans, tiers: [400, 1500, 5000, 15e3, 50e3] },
  { id: 'taps', icon: 'k_hand', title: 'Горячие руки', text: (n) => `Помоги на кухне ${short(n)} ${times(n)}`, value: (s) => s.stats.taps, tiers: [600, 2500, 8000, 25e3, 80e3] },
  { id: 'vip', icon: 'k_crown', title: 'Друг знаменитостей', text: (n) => `Обслужи ${n} VIP`, value: (s) => s.stats.vip, tiers: [10, 35, 100, 250, 600] },
  { id: 'orders', icon: 'i_clock', title: 'Быстрее ветра', text: (n) => `Выполни ${count(n, 'срочный заказ', 'срочных заказа', 'срочных заказов')}`, value: (s) => s.stats.orders, tiers: [15, 50, 150, 400] },
  { id: 'balloons', icon: 'p_balloon', title: 'Ловец шаров', text: (n) => `Поймай ${count(n, 'шар', 'шара', 'шаров')} с подарком`, value: (s) => s.stats.balloons, tiers: [10, 40, 120, 300] },
  { id: 'spins', icon: 'i_trophy', title: 'Любимец фортуны', text: (n) => `Крутани колесо удачи ${n} ${times(n)}`, value: (s) => s.stats.spins, tiers: [10, 35, 100, 250] },
  { id: 'days', icon: 'i_clock', title: 'Трудовые будни', text: (n) => `Заверши ${count(n, 'день', 'дня', 'дней')}`, value: (s) => s.stats.days, tiers: [5, 15, 35, 70, 150] },
  { id: 'home', icon: 'h_house2', title: 'Дом, милый дом', text: (n) => `Улучши усадьбу ${n} ${times(n)}`, value: (s) => sum(s.home), tiers: [12, 28, 45, 65, 86] },
  { id: 'city', icon: 'i_travel', title: 'Гражданин мира', text: (n) => `Открой улицу в ${n} ${plural(n, 'городе', 'городах', 'городах')}`, value: (s) => s.city + 1, tiers: [2, 3, 4, 5, 6] },
  { id: 'perfect', icon: 'k_crown', title: 'Безупречная подача', text: (n) => `Победи босса без ошибок и потерь: ${n} ${times(n)}`, value: (s) => s.stats.perfect, tiers: [1, 5, 15], secret: 'Ни одной кляксы на скатерти' },
  { id: 'cat', icon: 'h_cat', title: 'Кошачий шёпот', text: () => 'Погладь кота Мандарина 50 раз', value: (s) => s.stats.cat, tiers: [50], secret: 'Кто-то рыжий любит внимание' },
  { id: 'poke', icon: 'c_tourist', title: 'Душа улицы', text: () => 'Поздоровайся со 100 прохожими', value: (s) => s.stats.poke, tiers: [100], secret: 'Вежливость ничего не стоит' },
  { id: 'lost', icon: 'b_crab', title: 'Упал, встал, пошёл к плите', text: () => 'Проиграй 3 дуэли', value: (s) => s.stats.lost, tiers: [3], secret: 'Иногда полезно и споткнуться' },
  { id: 'night', icon: 'p_lamp', title: 'Ночной перекус', text: () => 'Загляни на улицу после полуночи', value: (s) => s.stats.night, tiers: [1], secret: 'Холодильник светится в темноте' },
  { id: 'broke', icon: 'k_sack', title: 'Всё в дело', text: () => 'Потрать на улучшение все монеты до последней', value: (s) => s.stats.broke, tiers: [1], secret: 'Пустые карманы, полные кастрюли' },
];
export const MEDAL_TOTAL = MEDALS.reduce((a, m) => a + m.tiers.length, 0);
const MEDAL_GEMS = [4, 7, 12, 20, 32, 50, 80];
export const medalReward = (tier: number): Reward => ({
  gems: MEDAL_GEMS[Math.min(tier, MEDAL_GEMS.length - 1)], ...(tier >= 4 ? { chest: 'royal' as const } : tier >= 2 ? { chest: 'chest' as const } : { soda: 10 + tier * 10 }),
});
