import { useSyncExternalStore } from 'react';
import type { BossId } from '../game/content';
import type { Line } from '../game/story';
import type { Edit } from '../world/world';

export type ModalName =
  | 'settings' | 'wheel' | 'tv' | 'mail' | 'quests' | 'shop' | 'stall' | 'vip' | 'guest' | 'day' | 'offline' | 'travel'
  | 'orders' | 'chest' | 'chapter' | 'profile' | 'levelup' | 'competition';

interface Toast { id: number; text: string; icon: string }
interface UiState {
  modal: { name: ModalName; arg: number } | null;
  home: boolean;
  /** Режим благоустройства и вещь, которую сейчас ставят. */
  decor: boolean;
  edit: Edit | null;
  /** Анкета с именем и портретом в начале игры. */
  naming: boolean;
  duel: { id: BossId; story: boolean } | null;
  talk: { lines: Line[]; then?: () => void } | null;
  toasts: Toast[];
}

let state: UiState = { modal: null, home: false, decor: false, edit: null, naming: false, duel: null, talk: null, toasts: [] };
const subs = new Set<() => void>();
const set = (p: Partial<UiState>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
let uid = 0;

export const ui = {
  get: () => state,
  open: (name: ModalName, arg = 0) => set({ modal: { name, arg } }),
  close: () => set({ modal: null }),
  home: (home: boolean) => set({ home, modal: null, decor: false, edit: null }),
  decor: (decor: boolean) => set({ decor, edit: null, modal: null, home: false }),
  edit: (edit: Edit | null) => set({ edit }),
  naming: (naming: boolean) => set({ naming }),
  duel: (id: BossId, story: boolean) => set({ duel: { id, story }, modal: null, home: false, decor: false, edit: null }),
  endDuel: () => set({ duel: null }),
  talk(lines: Line[], then?: () => void) {
    if (lines.length) set({ talk: { lines, then }, modal: null });
    else then?.();
  },
  endTalk() {
    const then = state.talk?.then;
    set({ talk: null });
    then?.();
  },
  toast(text: string, icon: string) {
    if (state.toasts.some((t) => t.text === text)) return;
    const id = ++uid;
    set({ toasts: [...state.toasts, { id, text, icon }].slice(-3) });
    setTimeout(() => set({ toasts: state.toasts.filter((t) => t.id !== id) }), 2700);
  },
};

export const useUi = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => state,
  );
