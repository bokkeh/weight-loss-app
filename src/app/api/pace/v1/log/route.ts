import sql from "@/lib/db";
import { foodPhoto } from "@/lib/food-photo";
import { isPaceRequest } from "@/lib/pace-auth";
import { appendPaceLog } from "@/lib/pace-log";
import { paceLogSchema } from "@/lib/validation";

const headers = { "Cache-Control": "private, no-store" };
const reply = (status: number, result: string) => Response.json({ result }, { status, headers });
const authorized = (request: Request) => process.env.VERCEL_ENV === "production" &&
  isPaceRequest(request.headers.get("authorization"), undefined, "log");

export async function GET(request: Request) {
  if (!await authorized(request)) return reply(401, "unauthorized");
  try {
    const foods = await sql`
      SELECT food_name, serving_size, calories::float, protein_g::float, carbs_g::float,
        fat_g::float, fiber_g::float, sugar_g::float, sodium_mg::float, meal_type
      FROM (
        SELECT DISTINCT ON (lower(f.food_name), f.serving_size) f.*
        FROM food_log_entries f JOIN user_profiles p ON p.id=f.user_id
        LEFT JOIN user_data_preferences s ON s.user_id=p.id
        WHERE p.id=1 AND lower(p.email)='alexterry12@gmail.com' AND coalesce(s.share_food,true)
          AND EXISTS (SELECT 1 FROM auth_accounts a WHERE a.user_id=p.id)
        ORDER BY lower(f.food_name), f.serving_size, f.logged_at DESC, f.id DESC
      ) recent ORDER BY logged_at DESC, id DESC LIMIT 30
    `;
    return Response.json({ foods }, { headers });
  } catch {
    return reply(503, "unavailable");
  }
}

export async function POST(request: Request) {
  if (!await authorized(request)) return reply(401, "unauthorized");
  if (request.headers.get("content-type") !== "application/json") return reply(415, "invalid");
  const raw = await request.text();
  if (raw.length > 920000) return reply(413, "invalid");
  try {
    const parsed = paceLogSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return reply(400, "invalid");
    if (parsed.data.kind === "food" && parsed.data.photo) {
      const photo = await foodPhoto(parsed.data.photo).catch(() => null);
      if (!photo) return reply(400, "invalid-photo");
      parsed.data.photo = photo;
    }
    const result = await appendPaceLog(sql, parsed.data);
    return reply({ disabled: 403, created: 201, duplicate: 200, conflict: 409 }[result], result);
  } catch (error) {
    return error instanceof SyntaxError ? reply(400, "invalid") : reply(503, "unavailable");
  }
}
