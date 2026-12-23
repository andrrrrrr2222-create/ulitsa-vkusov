/*
 * Спрайты лежат в нескольких JSON-пакетах (имя -> webp в base64).
 * Пакеты собирает .ref/tools/slice.cjs из исходных листов.
 */
const packs = import.meta.glob<Record<string, string>>('../assets/packs/*.json', { eager: true, import: 'default' });

const XP_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#8fe3ff"/><stop offset=".5" stop-color="#4a8df5"/><stop offset="1" stop-color="#6a45d8"/></linearGradient></defs><path d="M50 5l39 22v46L50 95 11 73V27z" fill="url(#a)" stroke="#2b1a5e" stroke-width="7" stroke-linejoin="round"/><path d="M50 13l31 18v9L50 24 19 40v-9z" fill="#fff" opacity=".45"/><path d="M27 37l19 28M46 37L27 65" stroke="#2b1a5e" stroke-width="15" stroke-linecap="round"/><path d="M59 66V38h7a9 9 0 0 1 0 18h-6" fill="none" stroke="#2b1a5e" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><path d="M27 37l19 28M46 37L27 65" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M59 66V38h7a9 9 0 0 1 0 18h-6" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** Имя спрайта -> встроенный URL (используется и в React, и на канвасе). */
export const URLS: Record<string, string> = { xp: `data:image/svg+xml,${encodeURIComponent(XP_ICON)}` };
for (const pack of Object.values(packs)) for (const [k, v] of Object.entries(pack)) URLS[k] = `data:image/webp;base64,${v}`;

export const IMG: Record<string, HTMLImageElement> = {};

export async function loadSprites(onProgress: (p: number) => void) {
  const names = Object.keys(URLS);
  let done = 0;
  await Promise.all(
    names.map(async (n) => {
      const im = new Image();
      im.src = URLS[n];
      try {
        await im.decode();
      } catch {
        await new Promise<void>((ok) => {
          if (im.complete) ok();
          else im.onload = im.onerror = () => ok();
        });
      }
      IMG[n] = im;
      onProgress(++done / names.length);
    }),
  );
}

/** Гости: split — граница между ногами по X, cut — линия «пояса» по Y (для анимации шага). */
export const GUESTS: { k: string; split: number; cut: number }[] = [
  { k: 'c_boy', split: 0.493, cut: 0.8 },
  { k: 'c_office', split: 0.528, cut: 0.8 },
  { k: 'c_granny', split: 0.523, cut: 0.89 },
  { k: 'c_girl', split: 0.585, cut: 0.857 },
  { k: 'c_hipster', split: 0.534, cut: 0.795 },
  { k: 'c_afro', split: 0.519, cut: 0.8 },
  { k: 'c_tourist', split: 0.508, cut: 0.83 },
  { k: 'c_sport', split: 0.525, cut: 0.8 },
  { k: 'c_grandpa', split: 0.505, cut: 0.8 },
];
export const VIPS: { k: string; split: number; cut: number; name: string }[] = [
  { k: 'v_lady', split: 0.495, cut: 0.842, name: 'Кинозвезда Скарлет' },
  { k: 'v_star', split: 0.524, cut: 0.85, name: 'Рэпер Голд Лев' },
  { k: 'v_critic', split: 0.526, cut: 0.827, name: 'Барон фон Вилка' },
];

/**
 * Рисует идущего человечка: ноги двумя половинами поочерёдно приподнимаются, корпус покачивается.
 * Начало координат — точка между ступнями.
 */
export function drawWalker(
  ctx: CanvasRenderingContext2D, im: CanvasImageSource, iw: number, ih: number, w: number, h: number,
  o: { split: number; cut: number; ph: number; walk: boolean; breath?: number; lift?: number },
) {
  const s = Math.sin(o.ph);
  const k = o.walk ? 1 : 0;
  const up = (o.lift ?? 0.068) * h;
  const y0 = o.cut - 0.05;
  const dh = h * (1 - y0);
  ctx.drawImage(im, 0, y0 * ih, o.split * iw, (1 - y0) * ih, -w / 2, -dh - Math.max(0, s) * up * k, o.split * w, dh);
  ctx.drawImage(im, o.split * iw, y0 * ih, (1 - o.split) * iw, (1 - y0) * ih, -w / 2 + o.split * w, -dh - Math.max(0, -s) * up * k, (1 - o.split) * w, dh);
  ctx.save();
  ctx.translate(0, -h * (1 - o.cut) - Math.abs(s) * h * 0.03 * k);
  ctx.rotate(s * 0.045 * k);
  ctx.scale(1, o.walk ? 1 : 1 + (o.breath ?? 0));
  ctx.drawImage(im, 0, 0, iw, o.cut * ih, -w / 2, -o.cut * h, w, o.cut * h);
  ctx.restore();
}
