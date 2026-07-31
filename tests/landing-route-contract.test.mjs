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

test("hero demonstrates one coherent outing AI request and completed route", () => {
  const hero = scene("landingMotionHero", 'id="discoverySection"');
  assert.equal(count(hero, /class="outing-app outing-app--hero"/g), 1);
  assert.equal(count(hero, /data-product-screen-role="outing-ai"/g), 1);
  assert.equal(count(hero, /data-product-screen-role="completed-route"/g), 1);
  for (const copy of ["성수", "데이트", "3시간 코스 짜줘", "좋아! 코스를 만들었어", "38,000원", "도보 18분"]) {
    assert.match(hero, new RegExp(copy));
  }
  assert.match(hero, /data-motion-terminal="heroCourseCardEnter"/);
});

test("discovery selects one masonry photo and expands one place card", () => {
  const discovery = scene("motionSceneDiscovery", '<div class="product-copy');
  assert.equal(count(discovery, /class="feed-tile\b/g), 7);
  assert.equal(count(discovery, /class="feed-video"/g), 3);
  assert.equal(count(discovery, /class="discovery-detail-card"/g), 1);
  assert.equal(count(discovery, /class="discovery-flying-photo"/g), 1);
  assert.equal(count(discovery, /class="feed-tile feed-tile--selected"/g), 1);
  assert.match(discovery, /data-motion-terminal="discoveryDetailExpand"/);
  assert.match(discovery, /<div[^>]*><strong>르니드 파티세리<\/strong><\/div>/);
  assert.doesNotMatch(discovery, /성수 · 디저트/);
  assert.doesNotMatch(discovery, /media-card--secondary/);
});

test("verification shows one official curator and three liked places", () => {
  const verification = scene("motionSceneVerification", '<div class="product-copy');
  assert.match(verification, /data-verification="human"/);
  assert.match(verification, /data-ui-example="true"/);
  assert.match(verification, /data-curator-profile="seoyeon"/);
  assert.match(verification, /curator-seoyeon\.avif/);
  assert.equal(count(verification, /data-curated-place=/g), 3);
  assert.equal(count(verification, /data-curated-course=/g), 1);
  assert.match(verification, /서연 큐레이터/);
  assert.doesNotMatch(verification, /FOUNDING CURATOR/);
  assert.equal(count(verification, /class="curator-polaroid\b/g), 3);
  assert.equal(count(verification, /class="polaroid-tape\b/g), 3);
  assert.equal(count(verification, /class="polaroid-like"/g), 3);
  assert.match(css, /@keyframes curatorGlassExpand/);
  assert.match(css, /\.curator-glass\s*{[^}]*border-radius:\s*999px/);
  assert.match(css, /animation:\s*curatorGlassExpand\s+var\(--motion-cycle\)[^;]*\binfinite\b/);
});

test("route workbench visibly balances budget and walking distance", () => {
  const route = scene("motionSceneRoute", '<div class="product-copy');
  assert.equal(count(route, /class="route-calc-card\b/g), 2);
  assert.equal(count(route, /class="route-place-card\b/g), 3);
  assert.equal(count(route, /class="route-point\b/g), 3);
  assert.equal(count(route, /class="route-complete\b/g), 1);
  for (const copy of ["현재 예상 비용", "38,000원", "장소 간 이동", "도보 18분", "조건에 맞는 코스 완성"]) {
    assert.match(route, new RegExp(copy));
  }
  assert.match(route, /route-calc-card--walk[^>]*>[\s\S]*?<span[^>]*>\s*<svg\b[\s\S]*?<\/svg>\s*<\/span>/);
  for (const name of [
    "routeCalcBudget",
    "routeCalcWalk",
    "routePlaceMeal",
    "routePlaceWalk",
    "routePlaceCafe",
    "routeConnectionDraw",
    "routeCompleteReveal",
  ]) {
    assert.match(css, new RegExp(`animation:\\s*${name}\\s+var\\(--motion-cycle\\)[^;]*\\binfinite\\b`));
  }
});

test("replacement changes one place while keeping the rest of the route", () => {
  const replacement = scene("motionSceneReplacement", '<div class="product-copy');
  assert.equal(count(replacement, /class="hero-request\b/g), 2);
  assert.equal(count(replacement, /class="hero-ai-message\b/g), 2);
  assert.equal(count(replacement, /class="hero-course\b/g), 2);
  assert.equal(count(replacement, /data-route-item=/g), 3);
  assert.equal(count(replacement, /data-replace-target="true"/g), 1);
  assert.match(replacement, /data-chat-turn="initial-request"/);
  assert.match(replacement, /data-chat-turn="initial-response"/);
  assert.match(replacement, /data-chat-turn="change-request"/);
  assert.match(replacement, /data-chat-turn="change-response"/);
  assert.match(replacement, /마지막은 조금 더 따뜻한<br \/>분위기였으면 좋겠어/);
  assert.match(replacement, /좋아! 마지막 장소만 바꿨어/);
  assert.match(replacement, /class="replace-media"/);
  assert.match(replacement, /class="replace-complete"/);
  assert.doesNotMatch(replacement, /replacement-phone-fragment|replacement-route-line|replacement-kept/);
  assert.match(css, /\.landing-motion--replacement\s*{[^}]*--motion-cycle:\s*8\.4s/);
  assert.match(css, /animation:\s*replacementChatScroll\s+var\(--motion-cycle\)[^;]*\binfinite\b/);
  assert.match(css, /animation:\s*replacementFollowupEnter\s+var\(--motion-cycle\)[^;]*\binfinite\b/);
  assert.match(css, /animation:\s*replacementReplyEnter\s+var\(--motion-cycle\)[^;]*\binfinite\b/);
  assert.match(css, /animation:\s*replaceOnePlace\s+var\(--motion-cycle\)[^;]*\binfinite\b/);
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
  assert.match(css, /\binfinite\b/i);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});
