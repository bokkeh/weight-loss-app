import { createHash } from "node:crypto";
import sql from "@/lib/db";
import { goalsFromProfile } from "@/lib/goals";
import { isPaceRequest } from "@/lib/pace-auth";
import { readPaceData } from "@/lib/pace-data";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = new Headers({ "Cache-Control": "private, no-store", "Vary": "Authorization" });
  if (!(await isPaceRequest(request.headers.get("authorization")))) {
    return new Response(null, { status: 401, headers });
  }
  try {
    const data = await readPaceData(sql);
    const bytes = Buffer.from(JSON.stringify({
      ...data, goals: data.profile ? goalsFromProfile(data.profile) : null,
    }));
    const etag = '"' + createHash("sha256").update(bytes).digest("hex") + '"';
    headers.set("ETag", etag);
    // Preserve the content digest when an intermediary rewrites the HTTP ETag.
    headers.set("X-Pace-Revision", etag);
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers });
    }
    // Keep long histories below the function response limit. Never join
    // different snapshots if a meal is edited in the middle of a transfer.
    const offset = Number(new URL(request.url).searchParams.get("offset") ?? 0);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset >= bytes.length) {
      return new Response(null, { status: 416, headers });
    }
    if (offset && request.headers.get("if-match") !== etag) {
      return new Response(null, { status: 412, headers });
    }
    const end = Math.min(offset + 3_000_000, bytes.length);
    const partial = offset > 0 || end < bytes.length;
    if (end < bytes.length) headers.set("X-Next-Offset", String(end));
    headers.set("Content-Type", partial ? "application/octet-stream" : "application/json");
    return new Response(new Uint8Array(bytes.subarray(offset, end)), { status: partial ? 206 : 200, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
