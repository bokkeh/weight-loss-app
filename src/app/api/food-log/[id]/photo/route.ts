import sql from "@/lib/db";
import { requireUserId } from "@/lib/route-auth";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUserId();
  if ("response" in auth) return auth.response;
  const id = Number((await params).id);
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!Number.isSafeInteger(id) || id <= 0) return new Response(null, { status: 400, headers });
  const [row] = await sql`SELECT meal_photo FROM food_log_entries WHERE id=${id} AND user_id=${auth.userId}`;
  if (!row?.meal_photo) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(Buffer.from(row.meal_photo, "base64")), { headers: { ...headers, "Content-Type": "image/jpeg" } });
}
