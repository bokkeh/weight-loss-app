"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { collectActivity } from "@/lib/pace-device";

const key = "pace_personal_device_v1";

function activeDevice() {
  try { return localStorage.getItem(key); } catch { return null; }
}

let lastUpload = "";

async function upload(device: string, force = false) {
  const body = JSON.stringify(collectActivity(localStorage, device));
  if (!force && body === lastUpload) return;
  const response = await fetch("/api/pace/device", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body,
  });
  if (!response.ok) throw new Error("Could not import activity.");
  lastUpload = body;
}

export function PaceDeviceSync() {
  const { data } = useSession();
  const path = usePathname();
  useEffect(() => {
    if (data?.user?.id !== "1") return;
    const sync = () => {
      const device = activeDevice();
      if (device) void upload(device).catch(() => { /* Retry on the next visit. */ });
    };
    sync();
    const timer = window.setInterval(sync, 120000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [data?.user?.id, path]);
  return null;
}

export function PaceDeviceCard() {
  const { data } = useSession();
  const [enabled, setEnabled] = useState(() => Boolean(activeDevice()));
  const [status, setStatus] = useState("");
  if (data?.user?.id !== "1") return null;

  async function enable() {
    setStatus("Importing…");
    try {
      const device = localStorage.getItem(key + "_id") || crypto.randomUUID();
      localStorage.setItem(key + "_id", device);
      await upload(device, true);
      localStorage.setItem(key, device);
      setEnabled(true);
      setStatus("Imported. Pace syncs changes automatically.");
    } catch {
      setStatus("Couldn’t import this browser’s activity. Please retry.");
    }
  }

  return <Card>
    <CardHeader><CardTitle>Pace · Personal activity</CardTitle></CardHeader>
    <CardContent className="space-y-3 text-sm">
      <p>Your food, weight and water logs sync automatically to your private admin OS.
        The sharing settings below also control which categories Pace can read.</p>
      <p>This browser stores steps, Magnetism checklists, weekly summaries and the latest workout
        without an account name. Only connect a browser where these records are yours.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={enable} disabled={status === "Importing…"}>
          {enabled ? "Sync now" : "Import and sync this browser"}
        </Button>
        {enabled && <Button variant="outline" onClick={() => {
          localStorage.removeItem(key);
          setEnabled(false);
          setStatus("Future uploads stopped. Previous imports are retained.");
        }}>Stop browser sync</Button>}
      </div>
      <p role="status">{status}</p>
    </CardContent>
  </Card>;
}
