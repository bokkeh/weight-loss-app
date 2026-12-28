import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import { isPaceRequest } from "../src/lib/pace-auth.ts";
import { readPaceData } from "../src/lib/pace-data.ts";
import { collectActivity } from "../src/lib/pace-device.ts";
import { paceLogSchema } from "../src/lib/validation.ts";
import { appendPaceLog } from "../src/lib/pace-log.ts";
import { foodPhoto } from "../src/lib/food-photo.ts";
import sharp from "sharp";

test("meal photos are bounded JPEGs with no original metadata", async () => {
  const image = await sharp({create: {width: 960, height: 480, channels: 3, background: "blue"}})
    .withMetadata().png().toBuffer();
  const output = await foodPhoto(image.toString("base64"));
  const meta = await sharp(Buffer.from(output, "base64")).metadata();
  assert.deepEqual([meta.width, meta.height, meta.format, meta.exif], [720, 360, "jpeg", undefined]);
  await assert.rejects(foodPhoto("not-an-image"));
});

test("strict log contract forbids missing amounts, invalid dates and selecting an account", async () => {
  const water = { requestId: crypto.randomUUID(), logged_at: "2026-03-08", kind: "water", ounces: 12 };
  for (const patch of [{ ounces: 0 }, { ounces: 260 }, { user_id: 2 }, { logged_at: "2026-02-30" },
    { requestId: "x" }, { kind: "other" }]) {
    assert.equal(paceLogSchema.safeParse({ ...water, ...patch }).success, false);
  }
  const meal = { requestId: water.requestId, logged_at: water.logged_at, kind: "food", food_name: "Toast", meal_type: "breakfast" };
  assert.equal(paceLogSchema.safeParse(meal).success, false);
  assert.equal(paceLogSchema.safeParse({ ...meal, calories: 12, meal_time: "24:10" }).success, false);
  assert.equal(paceLogSchema.safeParse({ ...meal, calories: null }).success, false);
  const entry = paceLogSchema.parse({ ...meal, calories: 0 });
  assert.equal(entry.protein_g, 0);
  assert.equal(await appendPaceLog(async () => [{ allowed: false }], entry), "disabled");
  assert.equal(await appendPaceLog(async () => [{ allowed: true, added: true }], entry), "created");
  assert.equal(await appendPaceLog(async () => [{ allowed: true, fingerprint: "other" }], entry), "conflict");
});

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
  assert.equal(await isPaceRequest(await signed({}), key, "log"), false);
  const writeToken = await signed({ aud: claims.aud + "/log" });
  assert.equal(await isPaceRequest(writeToken, key, "log"), true);
  assert.equal(await isPaceRequest(writeToken, key), false);
  assert.equal(await isPaceRequest(writeToken, key, "photo"), false);
  assert.equal(await isPaceRequest(await signed({ aud: claims.aud + "/photo" }), key, "photo"), true);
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
