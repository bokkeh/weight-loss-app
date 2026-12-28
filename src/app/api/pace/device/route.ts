import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import sql from "@/lib/db";
import { deviceSchema } from "@/lib/pace-device";
import { ensurePaceDevices } from "@/lib/pace-data";
import { notifyPace } from "@/lib/pace-notify";

export async function POST(request: Request) {
  const user = (await getServerSession(authOptions))?.user;
  if (user?.id !== "1" || user.email?.toLowerCase() !== "alexterry12@gmail.com"
      || request.headers.get("origin") !== new URL(request.url).origin
      || request.headers.get("content-type") !== "application/json") {
    return new Response(null, { status: 403 });
  }
  const raw = await request.text();
  if (raw.length > 1_000_000) return new Response(null, { status: 413 });
  const parsed = deviceSchema.safeParse(await new Response(raw).json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { device, ...data } = parsed.data;
  await ensurePaceDevices(sql);
  const changed = await sql`
    INSERT INTO pace_devices (user_id, device, activity) VALUES (1, ${device}, ${JSON.stringify(data)}::jsonb)
    ON CONFLICT (user_id, device) DO UPDATE SET activity=excluded.activity, updated_at=now()
    WHERE pace_devices.activity IS DISTINCT FROM excluded.activity
    RETURNING user_id
  `;
  if (changed.length) notifyPace(1);
  return new Response(null, { status: 204 });
}
