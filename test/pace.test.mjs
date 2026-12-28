import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import { isPaceRequest } from "../src/lib/pace-auth.ts";
import { readPaceData } from "../src/lib/pace-data.ts";
import { collectActivity } from "../src/lib/pace-device.ts";

test("browser import only includes approved activity keys", () => {
  const entries = new Map([
    ["activity_steps_v1_2026-12-20", "2456"],
    ["weeklySummary_2026-W12", "summary"],
    ["daily_magnetism_v1_2026-12-20", "[true,false,true,false,false,true]"],
    ["unrelated", "private"],
  ]);
  const storage = { length: entries.size, key: i => [...entries.keys()][i], getItem: k => entries.get(k) };
  const activity = collectActivity(storage, crypto.randomUUID());
  assert.equal(activity.days["2026-12-20"].steps, 2456);
  assert.equal(activity.days["2026-12-20"].magnetism.filter(Boolean).length, 3);
  assert.equal(activity.weeks["2026-W12"], "summary");
  assert.doesNotMatch(JSON.stringify(activity), /private/);
});

test("only a signed, unexpired production OS token for this API is accepted", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const key = async () => publicKey;
  const claims = {
    owner_id: "team_gUXnKcbwId5ErCX2Amglspza",
    project_id: "prj_VPD5AaCDZcx6cAKjauQ1GXI7qEJX",
    environment: "production",
    iss: "https://oidc.vercel.com/alex-terrys-projects-d07f6914",
    sub: "owner:alex-terrys-projects-d07f6914:project:alexterry-co:environment:production",
    aud: "https://weightloss-gamma.vercel.app/api/pace/v1",
    exp: Math.floor(Date.now() / 1000) + 60,
  };
  const signed = async (patch) => "Bearer " + await new SignJWT({ ...claims, ...patch })
    .setProtectedHeader({ alg: "RS256" }).setIssuedAt().sign(privateKey);
  assert.equal(await isPaceRequest(await signed({}), key), true);
  for (const patch of [{ iss: "elsewhere" }, { exp: 1 }, { project_id: "other" },
    { environment: "preview" }, { aud: "other" }, { owner_id: "other" }, { sub: "other" }]) {
    assert.equal(await isPaceRequest(await signed(patch), key), false);
  }
  assert.equal(await isPaceRequest(null, key), false);
  assert.equal(await isPaceRequest("Bearer invalid", key), false);
});

test("missing account does not become an empty history", async () => {
  await assert.rejects(readPaceData(async () => []), /unavailable/);
});
