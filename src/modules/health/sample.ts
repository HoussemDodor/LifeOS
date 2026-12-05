import { addDays } from "@/modules/habits/streak";
import type { WorkoutRow } from "./hevy";

/** Made-up workouts so the screens can be previewed locally without a Hevy key. Never shown in production. */
export function sampleWorkouts(today: string): WorkoutRow[] {
  const mk = (back: number, title: string, hour: number, mins: number, volume: number, ex: [string, number, number, number][]): WorkoutRow => {
    const day = addDays(today, -back);
    const start = new Date(`${day}T${String(hour - 1).padStart(2, "0")}:30:00Z`);
    return {
      id: `sample-${back}`,
      title,
      day,
      start_time: start.toISOString(),
      end_time: new Date(start.getTime() + mins * 60_000).toISOString(),
      volume_kg: volume,
      set_count: ex.reduce((s, e) => s + e[1], 0),
      exercises: ex.map(([t, sets, kg, reps]) => ({ title: t, sets, best: { weight_kg: kg, reps } })),
    };
  };
  return [
    mk(1, "Pull", 19, 72, 9840, [["Lat Pulldown (Cable)", 4, 70, 10], ["Seated Row (Cable)", 4, 65, 10], ["Bicep Curl (Dumbbell)", 3, 16, 12]]),
    mk(2, "Push", 19, 68, 8120, [["Bench Press (Barbell)", 4, 80, 8], ["Overhead Press (Dumbbell)", 3, 24, 10], ["Triceps Pushdown", 3, 30, 12]]),
    mk(4, "Legs", 12, 75, 14200, [["Squat (Barbell)", 4, 100, 6], ["Romanian Deadlift (Barbell)", 3, 90, 8], ["Leg Press", 3, 180, 10]]),
    mk(5, "Upper body", 12, 70, 10350, [["Incline Bench Press (Dumbbell)", 4, 30, 10], ["Pull Up", 3, 0, 8]]),
    mk(7, "Legs", 19, 74, 13900, [["Squat (Barbell)", 4, 97.5, 6], ["Leg Curl (Machine)", 3, 50, 12]]),
    mk(8, "Pull", 19, 66, 9500, [["Lat Pulldown (Cable)", 4, 67.5, 10]]),
    mk(9, "Push", 19, 65, 7900, [["Bench Press (Barbell)", 4, 77.5, 8]]),
  ];
}
