import sql from "@/lib/db";
import { isPaceRequest } from "@/lib/pace-auth";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
export async function GET(request: Request) {
  if (process.env.VERCEL_ENV !== "production" || !await isPaceRequest(request.headers.get("authorization"), undefined, "photo")) {
    return new Response(null, { status: 401, headers });
  }
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) return new Response(null, { status: 400, headers });
  const [row] = await sql`SELECT f.meal_photo FROM food_log_entries f JOIN user_profiles p ON p.id=f.user_id
    LEFT JOIN user_data_preferences s ON s.user_id=p.id
    WHERE f.id=${id} AND p.id=1 AND lower(p.email)='alexterry12@gmail.com' AND coalesce(s.share_food,true)
      AND EXISTS (SELECT 1 FROM auth_accounts a WHERE a.user_id=p.id)`;
  if (!row?.meal_photo) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(Buffer.from(row.meal_photo, "base64")), { headers: { ...headers, "Content-Type": "image/jpeg" } });
}
