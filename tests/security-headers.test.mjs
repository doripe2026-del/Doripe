import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
const globalRule = config.headers.find(({ source }) => source === "/(.*)");
const headers = new Map((globalRule?.headers ?? []).map(({ key, value }) => [key.toLowerCase(), value]));

test("all public routes receive the baseline browser security headers", () => {
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.match(headers.get("permissions-policy") ?? "", /camera=\(\)/);
  assert.match(headers.get("strict-transport-security") ?? "", /max-age=31536000/);
});

test("the CSP prevents framing, plugins, and injected base URLs", () => {
  const policy = headers.get("content-security-policy") ?? "";
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /base-uri 'self'/);
});
