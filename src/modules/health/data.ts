import "server-only";
import { addDays, amsterdamYmd } from "@/modules/habits/streak";
import { getWorkouts, hasHevy, type HevyState } from "./hevy";
import { sampleWorkouts } from "./sample";

export interface TrainingData extends HevyState {
  today: string;
  isSample: boolean;
}

/** Half a year of workouts: enough for the week view, the recent list and the weeks-on-plan streak. */
export async function getTraining(now = new Date()): Promise<TrainingData> {
  const today = amsterdamYmd(now);
  if (!hasHevy() && process.env.NODE_ENV !== "production") {
    return { connected: true, workouts: sampleWorkouts(today), syncedAt: null, lastError: null, today, isSample: true };
  }
  const state = await getWorkouts(addDays(today, -182));
  return { ...state, today, isSample: false };
}
