import { z } from "zod";

// These legacy keys predate account-scoped activity. Only import after the
// owner has confirmed this browser is personal. Never copy unrelated storage.
const activity = z.object({
  steps: z.number().int().min(0).max(1_000_000).optional(),
  magnetism: z.array(z.boolean()).length(6).optional(),
});
export const deviceSchema = z.object({
  device: z.uuid(),
  days: z.record(z.iso.date(), activity),
  weeks: z.record(z.string().regex(/^\d{4}-W\d{1,2}$/), z.string().max(20000)),
  workout: z.object({
    title: z.string().max(500), duration_min: z.number().finite(),
    equipment: z.string().max(100), focus: z.string().max(1000), notes: z.string().max(5000),
    checklist: z.array(z.string().max(1000)).max(100),
  }).nullable(),
  checked: z.record(z.string().regex(/^\d{1,3}$/), z.boolean()),
});

export function collectActivity(storage: Storage, device: string) {
  const days: Record<string, z.infer<typeof activity>> = {};
  const weeks: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i) ?? "";
    const match = /^(activity_steps_v1_|daily_magnetism_v1_)(\d{4}-\d{2}-\d{2})$/.exec(key);
    if (match) {
      const day = days[match[2]] ??= {};
      const value = storage.getItem(key);
      if (match[1] === "activity_steps_v1_") day.steps = Number(value);
      else day.magnetism = JSON.parse(value ?? "[]");
    }
    if (/^weeklySummary_\d{4}-W\d{1,2}$/.test(key)) weeks[key.slice(14)] = storage.getItem(key) ?? "";
  }
  return deviceSchema.parse({ device, days, weeks,
    workout: JSON.parse(storage.getItem("activity_generated_workout_v1") ?? "null"),
    checked: JSON.parse(storage.getItem("activity_generated_workout_checked_v1") ?? "{}"),
  });
}
