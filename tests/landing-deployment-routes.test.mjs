import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(`${root}/${path}`, "utf8");
const vercel = JSON.parse(read("vercel.json"));

test("notify keeps the existing production experience", () => {
  assert.equal(read("public/notify/index.html"), read("public/home/notify.html"));
  assert.deepEqual(
    vercel.rewrites.find(({ source }) => source === "/notify"),
    { source: "/notify", destination: "/home/notify" },
  );
});

test("admin opens the existing Vercel interview admin", () => {
  const redirects = new Map((vercel.redirects ?? []).map((route) => [route.source, route]));
  assert.deepEqual(redirects.get("/admin"), {
    source: "/admin",
    destination: "https://doripe-outing-pretotype.vercel.app/admin",
    permanent: false,
  });
  assert.deepEqual(redirects.get("/admin/:path*"), {
    source: "/admin/:path*",
    destination: "https://doripe-outing-pretotype.vercel.app/admin/:path*",
    permanent: false,
  });
});

test("the current product admin remains available under old-admin", () => {
  const rewrites = new Map(vercel.rewrites.map((route) => [route.source, route.destination]));
  assert.equal(rewrites.get("/old-admin"), "/old-admin/index.html");
  assert.equal(rewrites.get("/old-admin/:path*"), "/old-admin/index.html");
  assert.ok(existsSync(`${root}/public/old-admin/index.html`));
  assert.ok(existsSync(`${root}/public/old-admin/admin.css`));
  assert.ok(existsSync(`${root}/public/old-admin/admin.js`));
  assert.match(read("public/old-admin/index.html"), /href="\/old-admin\/admin\.css"/);
  assert.match(read("public/old-admin/index.html"), /src="\/old-admin\/admin\.js"/);
  assert.match(read("src/admin-ui/AdminShell.tsx"), /const adminRouteBasePath = "\/old-admin"/);
  assert.match(read("scripts/build-admin.mjs"), /public\/old-admin/);
  assert.equal(existsSync(`${root}/public/admin`), false);
});
