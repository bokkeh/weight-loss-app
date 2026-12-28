import type sql from "./db";

export async function ensureMealDetails(query: typeof sql) {
  await query`ALTER TABLE food_log_entries
    ADD COLUMN IF NOT EXISTS meal_time TIME,
    ADD COLUMN IF NOT EXISTS meal_photo TEXT`;
}

export async function ensurePaceDevices(query: typeof sql) {
  await query`
    CREATE TABLE IF NOT EXISTS pace_devices (
      user_id INTEGER NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
      device UUID NOT NULL, activity JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, device)
    )
  `;
}

// One Postgres statement gives all collections the same snapshot. Explicit
// projections keep new private columns out until the contract is reviewed.
export async function readPaceData(query: typeof sql) {
  const [row] = await query`
    SELECT jsonb_build_object(
      'version', 1,
      'profile', CASE WHEN coalesce(s.share_profile, true) THEN (
        SELECT to_jsonb(profile) FROM (
          SELECT p.first_name, p.last_name, p.email, p.phone, p.profile_image_url,
            p.dietary_restrictions, p.height_in, p.goal_weight_lbs, p.calorie_goal,
            p.protein_goal_g, p.carbs_goal_g, p.fat_goal_g, p.fiber_goal_g,
            p.sugar_goal_g, p.sodium_goal_mg, p.created_at, p.updated_at
        ) profile
      ) END,
      'food', ARRAY(SELECT to_jsonb(f) FROM (
        SELECT id, logged_at, meal_type, display_order, food_name, serving_size,
          calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg,
          source, recipe_id, created_at, to_char(meal_time, 'HH24:MI') AS meal_time,
          meal_photo IS NOT NULL AS has_photo FROM food_log_entries
        WHERE user_id=p.id AND coalesce(s.share_food, true) ORDER BY id
      ) f),
      'weight', ARRAY(SELECT to_jsonb(w) FROM (
        SELECT id, logged_at, weight_lbs, time_of_day, note, created_at FROM weight_entries
        WHERE user_id=p.id AND coalesce(s.share_weight, true) ORDER BY id
      ) w),
      'water', ARRAY(SELECT to_jsonb(w) FROM (
        SELECT id, logged_at, ounces, source, created_at FROM water_log_entries
        WHERE user_id=p.id AND coalesce(s.share_water, true) ORDER BY id
      ) w),
      'recipes', ARRAY(SELECT to_jsonb(r) FROM (
        SELECT id, name, description, servings, calories, protein_g, carbs_g, fat_g,
          fiber_g, sugar_g, ingredients, instructions, image_url, tags, created_at, updated_at
        FROM recipes WHERE user_id=p.id AND coalesce(created_by,user_id)=p.id
          AND coalesce(s.share_recipes, true) ORDER BY id
      ) r),
      'groceries', ARRAY(SELECT to_jsonb(g) FROM (
        SELECT id, name, quantity, checked, liked, category, sort_order, source,
          recipe_id, image_url, created_at FROM grocery_items
        WHERE user_id=p.id AND coalesce(s.share_food, true) ORDER BY id
      ) g),
      'purchases', ARRAY(SELECT to_jsonb(g) FROM (
        SELECT i.id, i.trip_id, i.name, i.quantity, i.liked, i.category, i.source,
          i.recipe_id, i.image_url, i.purchased_at, t.completed_on
        FROM grocery_trip_items i LEFT JOIN grocery_trips t ON t.id=i.trip_id
        WHERE i.user_id=p.id AND coalesce(s.share_food, true) ORDER BY i.id
      ) g),
      'chats', ARRAY(SELECT to_jsonb(c) FROM (
        SELECT id, role, content, food_log_id, created_at FROM chat_messages
        WHERE user_id=p.id AND coalesce(s.share_chat, true) ORDER BY id
      ) c),
      'requests', ARRAY(SELECT to_jsonb(r) FROM (
        SELECT id, title, description, status, created_at FROM feature_requests
        WHERE user_id=p.id AND coalesce(s.share_profile, true) ORDER BY id
      ) r),
      'devices', ARRAY(SELECT jsonb_build_object(
        'days', d.activity->'days', 'workout', d.activity->'workout', 'checked', d.activity->'checked',
        'weeks', CASE WHEN coalesce(s.share_chat, true) THEN d.activity->'weeks' END,
        'updated_at', d.updated_at)
        FROM pace_devices d WHERE d.user_id=p.id AND coalesce(s.share_profile, true) ORDER BY d.device),
      'memberships', ARRAY(SELECT to_jsonb(m) FROM (
        SELECT id, family_id, circle, role, created_at FROM family_memberships
        WHERE user_id=p.id AND coalesce(s.share_family, true) ORDER BY id
      ) m),
      'sharedGroceries', ARRAY(SELECT to_jsonb(g) FROM (
        SELECT id, name, quantity, checked, created_at FROM family_shared_grocery_items
        WHERE created_by=p.id AND coalesce(s.share_family, true) AND coalesce(s.share_food, true) ORDER BY id
      ) g),
      'logins', ARRAY(SELECT to_jsonb(l) FROM (
        SELECT id, provider, logged_in_at FROM auth_login_events
        WHERE user_id=p.id AND coalesce(s.share_profile, true) ORDER BY id
      ) l)
    ) AS snapshot
    FROM user_profiles p LEFT JOIN user_data_preferences s ON s.user_id=p.id
    WHERE p.id=1 AND lower(p.email)='alexterry12@gmail.com'
      AND EXISTS (SELECT 1 FROM auth_accounts a WHERE a.user_id=p.id)
  `;
  if (!row?.snapshot) throw new Error("PACE account unavailable");
  return row.snapshot;
}
