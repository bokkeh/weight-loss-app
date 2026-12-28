import { after } from "next/server";
import { getVercelOidcToken } from "@vercel/oidc";

const callback = "https://admin.alexterry.co/journal/api/pace/changed";

// The notification has no data. The OS pulls a verified snapshot from its
// fixed source. A delivery failure never turns a committed log into an error.
export function notifyPace(userId: number) {
  if (userId !== 1 || process.env.VERCEL_ENV !== "production") return;
  after(async () => {
    try {
      const token = await getVercelOidcToken({ audience: callback });
      const response = await fetch(callback, {
        method: "POST", headers: { Authorization: "Bearer " + token },
        redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) console.warn("Pace notification failed", response.status);
    } catch {
      console.warn("Pace unavailable. The daily sync will retry.");
    }
  });
}
