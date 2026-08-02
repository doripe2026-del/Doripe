import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("../supabase/functions/tally-photo-ingest/index.ts", import.meta.url),
  "utf8",
);

test("Tally webhook fails closed when its signing secret is missing", () => {
  assert.match(source, /if \(!signingSecret\) \{[\s\S]*?status: 500|if \(!signingSecret\)[\s\S]*?, 500\)/);
  assert.match(source, /Invalid Tally signature/);
});

test("Tally webhook secrets are accepted from headers only", () => {
  assert.match(source, /x-doripe-webhook-secret/);
  assert.match(source, /x-tally-secret/);
  assert.doesNotMatch(source, /searchParams\.get\(["']secret["']\)/);
});

test("Tally photo downloads allow only direct HTTPS Tally storage responses", () => {
  assert.match(source, /parsed\.protocol === "https:"/);
  assert.match(source, /parsed\.hostname === "storage\.tally\.so"/);
  assert.match(source, /fetch\(url, \{ redirect: "manual" \}\)/);
  assert.match(source, /redirected to an untrusted location/);
});

test("Tally webhook rejects oversized request bodies", () => {
  assert.match(source, /maxWebhookBodyBytes = 1024 \* 1024/);
  assert.match(source, /Payload too large/);
});

test("Tally webhook does not persist the full form payload", () => {
  assert.match(source, /raw_payload: \{\}/);
  assert.doesNotMatch(source, /raw_payload: payload/);
});
