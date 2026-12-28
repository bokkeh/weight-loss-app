import { notifyPace } from "@/lib/pace-notify";
import { NextResponse } from "next/server";
import sql from "@/lib/db";
import { handleApiError } from "@/lib/api";
import { requireUserId } from "@/lib/route-auth";
import { requireAdminUser } from "@/lib/route-auth";

export async function GET(req: Request) {
  const adminState = await requireAdminUser();
  if ("response" in adminState) {
    const userState = await requireUserId(req);
    if ("response" in userState) return userState.response;
    const { userId } = userState;
    try {
      const mine = await sql`
        SELECT id, user_id, title, description, status, created_at::text
        FROM feature_requests
        WHERE user_id = ${userId}
        ORDER BY created_at DESC
      `;
      return NextResponse.json(mine);
    } catch (error) {
      return handleApiError(error, "Failed to load feature requests");
    }
  }

  try {
    const all = await sql`
      SELECT
        fr.id,
        fr.user_id,
        fr.title,
        fr.description,
        fr.status,
        fr.created_at::text,
        up.first_name,
        up.last_name,
        up.email
      FROM feature_requests fr
      LEFT JOIN user_profiles up ON up.id = fr.user_id
      ORDER BY fr.created_at DESC
    `;
    return NextResponse.json(all);
  } catch (error) {
    return handleApiError(error, "Failed to load feature requests");
  }
}

export async function POST(req: Request) {
  const authState = await requireUserId(req);
  if ("response" in authState) return authState.response;
  const { userId } = authState;

  try {
    const body = await req.json().catch(() => ({}));
    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();

    if (!title) {
      return NextResponse.json({ error: "Title is required." }, { status: 400 });
    }
    if (!description) {
      return NextResponse.json({ error: "Description is required." }, { status: 400 });
    }

    const [created] = await sql`
      INSERT INTO feature_requests (user_id, title, description)
      VALUES (${userId}, ${title}, ${description})
      RETURNING id, user_id, title, description, status, created_at::text
    `;

    notifyPace(userId);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Failed to create feature request");
  }
}
