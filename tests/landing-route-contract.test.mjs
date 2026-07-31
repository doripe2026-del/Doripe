import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const home = await readFile(new URL("../public/home/index.html", import.meta.url), "utf8");
const css = await readFile(new URL("../public/home/landing-motion.css", import.meta.url), "utf8");

function scene(id, nextMarker) {
  const start = home.indexOf(`id="${id}"`);
  const next = home.indexOf(nextMarker, start);
  const end = next > start ? next : home.indexOf("</main>", start);
  assert.ok(start >= 0 && end > start, `could not isolate ${id}`);
  return home.slice(start, end);
}

function count(source, pattern) {
  return [...source.matchAll(pattern)].length;
}

test("hero demonstrates discovery, anchor selection, and route completion", () => {
  const hero = scene("landingMotionHero", "</section>");
  assert.equal(count(hero, /class="hero-device/g), 3);
  assert.match(hero, /hero-discover-feed\.avif/);
  assert.match(hero, /c5-route-view\.avif/);
  for (const role of ["feed", "selected-place", "completed-route"]) {
    assert.equal(count(hero, new RegExp(`data-product-screen-role="${role}"`, "g")), 1);
  }
  const selectedPlace = hero.slice(
    hero.indexOf('data-product-screen-role="selected-place"'),
    hero.indexOf('data-product-screen-role="completed-route"'),
  );
  assert.match(selectedPlace, /campaign-activity\.avif/);
  assert.match(selectedPlace, /selected-place-screen/);
  assert.match(selectedPlace, /이 장소에서 시작하기/);
});

test("verification shows human review evidence without curator route mode", () => {
  const verification = scene("motionSceneVerification", '<div class="product-copy');
  assert.match(verification, /data-verification="human"/);
  assert.match(verification, /data-ui-example="true"/);
  assert.equal(count(verification, /data-review-neighborhood=/g), 3);
  assert.equal(count(verification, /data-reviewed-at=/g), 3);
  assert.equal(count(verification, /<time[^>]*datetime="2026-07-\d{2}"[^>]*>2026\.07\.\d{2} 검토<\/time>/g), 3);
  assert.doesNotMatch(verification, /큐레이터 코스 그대로|원본 코스/);
});

test("replacement changes one place while keeping the rest of the route", () => {
  const replacement = scene("motionSceneReplacement", '<div class="product-copy');
  assert.equal(count(replacement, /data-route-item=/g), 3);
  assert.equal(count(replacement, /data-replace-target="true"/g), 1);
  assert.match(replacement, /data-replacement-reason="분위기가 안 맞아요"/);
});

test("all motion photos are optimized and responsive rules are present", () => {
  const motion = home.slice(home.indexOf('id="landingMotionHero"'), home.indexOf("</main>"));
  for (const tag of motion.matchAll(/<img\b[^>]*>/g)) {
    assert.match(tag[0], /src="\/img\/landing-motion\/[^\"]+\.avif"/);
    assert.match(tag[0], /decoding="async"/);
  }
  assert.match(css, /@media \(max-width: 480px\)/);
  assert.match(css, /@media \(max-width: 390px\)/);
  assert.doesNotMatch(css, /font-size\s*:[^;}]*(?:vw|vh|vmin|vmax|cqw|cqh)/i);
});

test("every product scene has a useful no-script final state", () => {
  for (const sceneId of ["landingMotionHero", "motionSceneDiscovery", "motionSceneVerification", "motionSceneRoute", "motionSceneReplacement"]) {
    assert.match(home, new RegExp(`id="${sceneId}"[\\s\\S]{0,220}?data-motion-state="final"`));
  }
  assert.doesNotMatch(css, /\binfinite\b/i);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});
