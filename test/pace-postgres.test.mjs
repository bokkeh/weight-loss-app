import test from "node:test";
import assert from "node:assert/strict";
import { neon } from "@neondatabase/serverless";
import { appendPaceLog } from "../src/lib/pace-log.ts";
import { paceLogSchema } from "../src/lib/validation.ts";

// No writes to permanent tables, even on success. Use the app's actual table
// constraints, but private temporary sequences, fixtures and receipts.
test("Postgres appends each entry once and honors disabled categories", {
  skip: !process.env.PACE_TEST_POSTGRES,
}, async () => {
  const db = neon(process.env.DATABASE_URL);
  const batch = [];
  for (const table of ["food_log_entries", "water_log_entries", "weight_entries"]) {
    batch.push(db.query(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING CONSTRAINTS) ON COMMIT DROP`));
    batch.push(db.query(`ALTER TABLE pg_temp.${table} ALTER id ADD GENERATED ALWAYS AS IDENTITY, ALTER created_at SET DEFAULT now()`));
  }
  batch.push(db`CREATE TEMP TABLE pace_log_receipts (request_id uuid PRIMARY KEY, fingerprint text) ON COMMIT DROP`,
    db`CREATE TEMP TABLE user_profiles ON COMMIT DROP AS SELECT 1 id, 'alexterry12@gmail.com' email`,
    db`CREATE TEMP TABLE auth_accounts ON COMMIT DROP AS SELECT 1 user_id`,
    db`CREATE TEMP TABLE user_data_preferences ON COMMIT DROP AS SELECT 1 user_id, true share_weight, true share_food, true share_water`);
  const add = async entry => {
    await appendPaceLog(async (strings, ...values) => {
      batch.push(db(strings, ...values));
      return [{ allowed: true, added: true }];
    }, paceLogSchema.parse({ requestId: crypto.randomUUID(), logged_at: "2026-03-08", ...entry }));
  };
  for (const entry of [{ kind: "water", ounces: 12.5 }, { kind: "weight", weight_lbs: 175.1 },
    { kind: "food", food_name: "Test bowl", calories: 350, meal_type: "lunch", protein_g: 25, meal_time: "12:34", photo: "fixture" }]) {
    await add(entry);
    batch.push(batch.at(-1));
  }
  batch.push(db`UPDATE pg_temp.user_data_preferences SET share_water=false`);
  await add({ kind: "water", ounces: 10 });
  batch.push(db`SELECT (SELECT sum(ounces)::float FROM pg_temp.water_log_entries) water,
    (SELECT to_char(meal_time, 'HH24:MI') FROM pg_temp.food_log_entries WHERE meal_photo='fixture') meal_time,
    (SELECT sum(weight_lbs)::float FROM pg_temp.weight_entries) weight,
    (SELECT sum(calories)::float FROM pg_temp.food_log_entries) calories,
    (SELECT count(*)::int FROM pg_temp.pace_log_receipts) receipts`);
  const results = await db.transaction(batch);
  assert.equal(results.at(-2)[0].allowed, false);
  assert.deepEqual(results.at(-1)[0], { water: 12.5, weight: 175.1, calories: 350, receipts: 3, meal_time: "12:34" });
});
