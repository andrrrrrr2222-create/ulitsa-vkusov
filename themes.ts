/** [спрайт, ширина в мире, вес] */
export type Prop = [string, number, number];

export interface Theme {
  grass: string;
  patch: string;
  rim: string;
  blade: string;
  road: string;
  stone: string;
  edge: string;
  plot: string;
  /** Лес по краям улицы. */
  forest: Prop[];
  /** Высокое растение за киоском и куст у угла. */
  tall: Prop;
  bush: Prop;
  ambient: 'butterfly' | 'petal' | 'leaf' | 'snow' | 'firefly';
  night?: boolean;
}

export const THEMES: Record<string, Theme> = {
  meadow: {
    grass: '#bfe04d', patch: '#abd23b', rim: '#94be26', blade: '#e9f463',
    road: '#cbc1b8', stone: '#b9b0a4', edge: '#7b7666', plot: '#d9b77c',
    forest: [['p_tree', 200, 4], ['p_cypress', 108, 3], ['p_bush', 138, 4], ['p_flowers', 66, 2]],
    tall: ['p_cypress', 112, 1], bush: ['p_bush', 128, 1], ambient: 'butterfly',
  },
  sakura: {
    grass: '#cfe48c', patch: '#bcd873', rim: '#9cc054', blade: '#f3f9bd',
    road: '#dccfcb', stone: '#c9b9b6', edge: '#8c7977', plot: '#e3c3a4',
    forest: [['p_sakura', 205, 5], ['p_bush_pink', 134, 4], ['p_bush', 128, 1], ['p_flowers', 64, 2]],
    tall: ['p_sakura', 150, 1], bush: ['p_bush_pink', 124, 1], ambient: 'petal',
  },
  beach: {
    grass: '#f7e0a4', patch: '#eecf89', rim: '#dbb566', blade: '#fff4cb',
    road: '#ddd3c5', stone: '#cabda9', edge: '#95876d', plot: '#e8c488',
    forest: [['p_palm', 215, 5], ['p_tropic', 132, 4], ['p_flowers', 62, 1]],
    tall: ['p_palm', 170, 1], bush: ['p_tropic', 122, 1], ambient: 'butterfly',
  },
  autumn: {
    grass: '#e3cf66', patch: '#d3bb50', rim: '#b79d38', blade: '#f9ee9f',
    road: '#cbbeb2', stone: '#b8aa9c', edge: '#7c6e5f', plot: '#cfa56b',
    forest: [['p_autumn', 205, 5], ['p_tree', 185, 1], ['p_bush', 124, 2], ['p_bench', 120, 1]],
    tall: ['p_autumn', 150, 1], bush: ['p_bush', 118, 1], ambient: 'leaf',
  },
  winter: {
    grass: '#e9f2f9', patch: '#d7e6f2', rim: '#b3cce1', blade: '#ffffff',
    road: '#c5ccd6', stone: '#b0b9c6', edge: '#7e899a', plot: '#d7c9b4',
    forest: [['p_pine', 175, 5], ['p_bush_snow', 130, 3], ['p_snowman', 104, 1]],
    tall: ['p_pine', 132, 1], bush: ['p_bush_snow', 120, 1], ambient: 'snow',
  },
  night: {
    grass: '#a9d06a', patch: '#97c158', rim: '#7ba541', blade: '#d6ef92',
    road: '#c4bcc2', stone: '#b0a7af', edge: '#6b6470', plot: '#cdb08b',
    forest: [['p_tree', 200, 3], ['p_cypress', 108, 3], ['p_bush', 134, 3], ['p_lamp', 92, 0.45]],
    tall: ['p_cypress', 112, 1], bush: ['p_bush', 124, 1], ambient: 'firefly', night: true,
  },
};

const mix = (a: string, b: string, t: number) => {
  const n = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const [x, y] = [n(a), n(b)];
  return `#${x.map((v, k) => Math.round(v + (y[k] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};
/** Заброшенная улица: трава жухлая, мостовая грязная. Уходит с первой звездой рейтинга. */
export const neglected = (t: Theme): Theme => ({
  ...t, grass: mix(t.grass, '#a39a5e', 0.4), patch: mix(t.patch, '#8f8652', 0.4), rim: mix(t.rim, '#7d7440', 0.4), blade: mix(t.blade, '#c4b870', 0.55),
  road: mix(t.road, '#a79c90', 0.4), stone: mix(t.stone, '#8f857a', 0.35),
});
