import type { ProgressState } from '@/core/progression';
import { loadProgress, saveProgress } from '@/core/progression';
import { t } from '@/i18n';

export type DailyTaskId = 'win_battle' | 'paint_cells' | 'equip_potion';

export interface DailyTaskDef {
  id: DailyTaskId;
  label: string;
  target: number;
  reward: number;
}

export function getDailyTasks(): DailyTaskDef[] {
  return [
    { id: 'win_battle', label: t('taskWinBattle') as string, target: 1, reward: 15 },
    { id: 'paint_cells', label: t('taskPaintCells') as string, target: 10, reward: 12 },
    { id: 'equip_potion', label: t('taskEquipPotion') as string, target: 1, reward: 10 },
  ];
}

export interface DailyTaskView {
  def: DailyTaskDef;
  progress: number;
  claimed: boolean;
  complete: boolean;
}

function todayKey(): string {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/** Reset task progress when the calendar day changes. */
export function ensureDailyTasksFresh(state: ProgressState): void {
  const today = todayKey();
  if (state.dailyTaskDate === today) {
    return;
  }
  state.dailyTaskDate = today;
  state.dailyTaskProgress = {};
  state.dailyTaskClaimed = [];
}

export function bumpDailyTask(state: ProgressState, id: DailyTaskId, amount = 1): void {
  ensureDailyTasksFresh(state);
  const claimed = state.dailyTaskClaimed ?? [];
  if (claimed.includes(id)) {
    return;
  }
  const def = getDailyTasks().find((task) => task.id === id);
  if (!def) {
    return;
  }
  const progress = state.dailyTaskProgress ?? {};
  const current = progress[id] ?? 0;
  state.dailyTaskProgress = { ...progress, [id]: Math.min(def.target, current + amount) };
}

export function getDailyTaskViews(state: ProgressState): DailyTaskView[] {
  ensureDailyTasksFresh(state);
  const progress = state.dailyTaskProgress ?? {};
  const claimed = state.dailyTaskClaimed ?? [];
  return getDailyTasks().map((def) => {
    const taskProgress = progress[def.id] ?? 0;
    const taskClaimed = claimed.includes(def.id);
    return {
      def,
      progress: taskProgress,
      claimed: taskClaimed,
      complete: taskProgress >= def.target,
    };
  });
}

export function claimDailyTask(id: DailyTaskId): ProgressState | null {
  const state = loadProgress();
  ensureDailyTasksFresh(state);
  const claimed = state.dailyTaskClaimed ?? [];
  if (claimed.includes(id)) {
    return null;
  }
  const def = getDailyTasks().find((task) => task.id === id);
  if (!def) {
    return null;
  }
  const progress = state.dailyTaskProgress ?? {};
  const taskProgress = progress[id] ?? 0;
  if (taskProgress < def.target) {
    return null;
  }
  state.dailyTaskClaimed = [...claimed, id];
  state.coins += def.reward;
  saveProgress(state);
  return state;
}

export function countClaimableDailyTasks(state: ProgressState): number {
  return getDailyTaskViews(state).filter((task) => task.complete && !task.claimed).length;
}
