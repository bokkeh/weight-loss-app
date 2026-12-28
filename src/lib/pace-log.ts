import { createHash } from "node:crypto";
import type sql from "./db";
import type { paceLogSchema } from "./validation";

export async function ensurePaceReceipts(query: typeof sql) {
  await query`
    CREATE TABLE IF NOT EXISTS pace_log_receipts (
      request_id UUID PRIMARY KEY, fingerprint TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
}

export async function appendPaceLog(query: typeof sql, input: ReturnType<typeof paceLogSchema.parse>) {
  const fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  // Claim and insert in one statement. A failed log also rolls back its claim.
  // Keep receipts after deletion so a delayed retry cannot resurrect an entry.
  const [result] = await query`
    WITH entry AS (SELECT ${JSON.stringify(input)}::jsonb AS x),
    owner AS (
      SELECT p.id FROM user_profiles p
      LEFT JOIN user_data_preferences s ON s.user_id=p.id
      WHERE p.id=1 AND lower(p.email)='alexterry12@gmail.com'
        AND EXISTS (SELECT 1 FROM auth_accounts a WHERE a.user_id=p.id)
        AND coalesce(CASE ${input.kind}::text WHEN 'food' THEN s.share_food
          WHEN 'water' THEN s.share_water WHEN 'weight' THEN s.share_weight END, true)
    ), claim AS (
      INSERT INTO pace_log_receipts(request_id, fingerprint)
      SELECT ${input.requestId}::uuid, ${fingerprint} FROM owner
      ON CONFLICT DO NOTHING RETURNING request_id
    ), authorized AS (
      SELECT owner.id AS uid, x, (x->>'logged_at')::date AS day FROM entry, owner, claim
    ), food AS (
      INSERT INTO food_log_entries(user_id, logged_at, meal_type, display_order, food_name,
        serving_size, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, source, meal_time, meal_photo)
      SELECT uid, day, x->>'meal_type',
        (SELECT coalesce(max(display_order),0)+10 FROM food_log_entries
          WHERE user_id=uid AND logged_at=day AND coalesce(meal_type,'snack')=x->>'meal_type'),
        x->>'food_name', x->>'serving_size', (x->>'calories')::numeric,
        (x->>'protein_g')::numeric, (x->>'carbs_g')::numeric, (x->>'fat_g')::numeric,
        (x->>'fiber_g')::numeric, (x->>'sugar_g')::numeric, (x->>'sodium_mg')::numeric, 'manual',
        (x->>'meal_time')::time, x->>'photo'
      FROM authorized WHERE x->>'kind'='food' RETURNING id
    ), water AS (
      INSERT INTO water_log_entries(user_id, logged_at, ounces, source)
      SELECT uid, day, (x->>'ounces')::numeric, 'pace' FROM authorized WHERE x->>'kind'='water' RETURNING id
    ), weigh AS (
      INSERT INTO weight_entries(user_id, logged_at, weight_lbs, time_of_day, note)
      SELECT uid, day, (x->>'weight_lbs')::numeric, x->>'time_of_day', x->>'note'
      FROM authorized WHERE x->>'kind'='weight' RETURNING id
    )
    SELECT EXISTS(SELECT FROM owner) AS allowed,
      EXISTS(SELECT FROM food UNION ALL SELECT FROM water UNION ALL SELECT FROM weigh) AS added
  `;
  if (!result.allowed) return "disabled";
  if (result.added) return "created";
  const [previous] = await query`
    SELECT fingerprint FROM pace_log_receipts WHERE request_id=${input.requestId}::uuid
  `;
  return previous?.fingerprint === fingerprint ? "duplicate" : "conflict";
}
