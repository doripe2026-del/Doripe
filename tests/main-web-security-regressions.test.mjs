import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import test from "node:test";
import { build } from "esbuild";

async function importBundled(entryPoint) {
  const absoluteEntryPoint = resolve(entryPoint);
  const result = await build({
    bundle: true,
    entryPoints: [absoluteEntryPoint],
    format: "cjs",
    platform: "node",
    target: "node22",
    write: false,
  });
  const source = result.outputFiles[0].text;
  const loadedModule = { exports: {} };
  const requireFromEntryPoint = createRequire(absoluteEntryPoint);
  const evaluate = new Function("exports", "require", "module", "__filename", "__dirname", source);
  evaluate(
    loadedModule.exports,
    requireFromEntryPoint,
    loadedModule,
    absoluteEntryPoint,
    resolve(absoluteEntryPoint, ".."),
  );
  return loadedModule.exports;
}

function vercelResponse() {
  const headers = new Map();
  return {
    body: undefined,
    headers,
    statusCode: 200,
    json(body) {
      this.body = body;
      return this;
    },
    send(body) {
      this.body = body;
      return this;
    },
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
      return this;
    },
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
  };
}

function legacyRequest(method) {
  return {
    body: {},
    headers: {},
    method,
    query: {},
    socket: { remoteAddress: "127.0.0.1" },
    url: "/",
  };
}

test("retired phone-collection endpoints reject every method with 410 Gone", async () => {
  for (const endpoint of [
    "api/business-lead.ts",
    "api/notify-v2.ts",
    "api/notify-taste-event.ts",
    "api/track-v2.ts",
  ]) {
    const { default: handler } = await importBundled(endpoint);
    for (const method of ["GET", "POST"]) {
      const response = vercelResponse();
      await handler(legacyRequest(method), response);
      assert.equal(response.statusCode, 410, `${endpoint} ${method}`);
      assert.deepEqual(JSON.parse(String(response.body)), {
        ok: false,
        error: "This endpoint is no longer available",
      });
      assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
    }
  }
});

test("legacy taste endpoint keeps old shares readable but rejects new email collection", async () => {
  const { default: handler } = await importBundled("api/notify-taste.ts");
  const response = vercelResponse();
  await handler(legacyRequest("POST"), response);
  assert.equal(response.statusCode, 410);
  assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
});

test("admin adapter makes successful responses private and non-cacheable", async () => {
  const { runRoute } = await importBundled("src/admin-server/vercelAdapter.ts");
  const response = vercelResponse();

  await runRoute(legacyRequest("GET"), response, {
    GET: () => Response.json({ ok: true }, {
      headers: { "Cache-Control": "public, max-age=3600" },
    }),
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
  assert.deepEqual(JSON.parse(String(response.body)), { ok: true });
});

test("admin adapter hides exception details and still disables caching", async () => {
  const { runRoute } = await importBundled("src/admin-server/vercelAdapter.ts");
  const response = vercelResponse();

  await runRoute(legacyRequest("GET"), response, {
    GET: () => {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY leaked detail");
    },
  });

  assert.equal(response.statusCode, 500);
  assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
  assert.deepEqual(response.body, { message: "Internal server error" });
});

test("unknown admin API routes are private and non-cacheable", async () => {
  const { default: handler } = await importBundled("api/admin/[...path].ts");
  const request = {
    ...legacyRequest("GET"),
    query: { path: "unknown-route" },
    url: "/api/admin/unknown-route",
  };
  const response = vercelResponse();

  await handler(request, response);

  assert.equal(response.statusCode, 404);
  assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
});

test("old-admin session cookie is Strict and expires after eight hours", async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousPassword = process.env.DORIPE_ADMIN_PASSWORD;
  const previousCookieSecret = process.env.DORIPE_ADMIN_COOKIE_SECRET;
  process.env.NODE_ENV = "production";
  process.env.DORIPE_ADMIN_PASSWORD = "test-only-password";
  process.env.DORIPE_ADMIN_COOKIE_SECRET = "test-only-cookie-secret";

  try {
    const { createAdminSessionResponse } = await importBundled("src/admin-server/adminAuth.ts");
    const response = createAdminSessionResponse();
    const cookie = response.headers.get("set-cookie") ?? "";

    assert.match(cookie, /Max-Age=28800(?:;|$)/);
    assert.match(cookie, /SameSite=Strict/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousPassword === undefined) delete process.env.DORIPE_ADMIN_PASSWORD;
    else process.env.DORIPE_ADMIN_PASSWORD = previousPassword;
    if (previousCookieSecret === undefined) delete process.env.DORIPE_ADMIN_COOKIE_SECRET;
    else process.env.DORIPE_ADMIN_COOKIE_SECRET = previousCookieSecret;
  }
});
