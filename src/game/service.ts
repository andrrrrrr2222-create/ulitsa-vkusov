/**
 * Правила репутации ресторанов. Чистые функции без зависимости от игрового движка.
 * Значения специально ограничены, чтобы старые/повреждённые сохранения
 * не могли разогнать экономику или частоту гостей.
 */
export const REPUTATION_START = 50;
export const REPUTATION_MIN = 0;
export const REPUTATION_MAX = 100;

export function clampReputation(value: number): number {
  if (!Number.isFinite(value)) return REPUTATION_START;
  return Math.max(REPUTATION_MIN, Math.min(REPUTATION_MAX, value));
}

/** Изменение репутации за обслуженного гостя, в зависимости от ожидания. */
export function serviceReputationDelta(waitSeconds: number): number {
  const wait = Math.max(0, Number.isFinite(waitSeconds) ? waitSeconds : 0);
  if (wait <= 4) return 1.2;
  if (wait <= 9) return 0.7;
  if (wait <= 15) return 0.2;
  return -0.4;
}

/** Репутация влияет на чаевые умеренно: от -20% до +20%. */
export function reputationTipMultiplier(reputation: number): number {
  return 0.8 + clampReputation(reputation) / 250;
}

/** Репутация влияет на поток гостей в пределах ±10%. */
export function reputationFlowMultiplier(reputation: number): number {
  return 0.9 + clampReputation(reputation) / 500;
}


/** Разовая специализация шеф-повара после достижения 5-го уровня. */
export type ChefFocus = 'none' | 'income' | 'speed' | 'service';

export function normalizeChefFocus(value: unknown): ChefFocus {
  return value === 'income' || value === 'speed' || value === 'service' ? value : 'none';
}

export function canChooseChefFocus(chefLevel: number, currentFocus: ChefFocus): boolean {
  return Number.isFinite(chefLevel) && chefLevel >= 5 && currentFocus === 'none';
}

export function chefIncomeMultiplier(focus: ChefFocus): number {
  return focus === 'income' ? 1.08 : 1;
}

export function chefSpeedMultiplier(focus: ChefFocus): number {
  return focus === 'speed' ? 1.08 : 1;
}

/** Специалист по сервису усиливает только положительный прирост репутации. */
export function chefServiceDelta(delta: number, focus: ChefFocus): number {
  return focus === 'service' && delta > 0 ? delta * 1.25 : delta;
}

export function chefTipMultiplier(focus: ChefFocus): number {
  return focus === 'service' ? 1.05 : 1;
}
