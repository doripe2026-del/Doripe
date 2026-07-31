import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const home = await readFile(new URL("../public/home/index.html", import.meta.url), "utf8");
const motionCss = await readFile(new URL("../public/home/landing-motion.css", import.meta.url), "utf8");
const productCss = await readFile(new URL("../public/home/product-landing.css", import.meta.url), "utf8");

function count(pattern) {
  return [...home.matchAll(pattern)].length;
}

test("home SEO uses the production domain and current product promise", () => {
  assert.doesNotMatch(home, /doripe\.vercel\.app/);
  assert.match(home, /<link rel="canonical" href="https:\/\/doripe\.kr\/"/);
  assert.match(home, /사진과 영상에서 가고 싶은 장소를 고르면/);
});

test("home removes fabricated signup counts while preserving the approved human-checked proof", () => {
  assert.match(home, />\s*3,000\+\s*</);
  assert.doesNotMatch(home, /signupCount|fallback-count|\/api\/count|명이 Doripe를 먼저 확인했어요/);
});

test("home tells the product-first story in four clear moments", () => {
  for (const label of ["DISCOVER", "HUMAN CHECKED", "BUILD YOUR DAY", "CHANGE ONE"]) {
    assert.match(home, new RegExp(`>${label}<`));
  }
  assert.match(home, /검색어보다, 끌리는 장면부터/);
  assert.match(home, /AI가 아무 곳이나 고르지 않아요/);
  assert.match(home, /한 곳을 고르면, 하루가 이어져요/);
  assert.match(home, /마음에 안 드는 곳만 바꾸세요/);
});

test("home uses local compiled styles and optimized loading priorities", () => {
  assert.doesNotMatch(home, /cdn\.tailwindcss\.com|tailwind\.config/);
  assert.match(home, /<link rel="stylesheet" href="\/home\/home\.css"/);
  assert.match(home, /hero-discover-feed\.avif[^>]*loading="eager"[^>]*fetchpriority="high"/);
  assert.match(home, /c5-route-view\.avif[^>]*loading="lazy"/);
  assert.doesNotMatch(home, /c5-route-view\.avif[^>]*fetchpriority="high"/);
});

test("every home notify CTA has a distinct analytics location", () => {
  assert.equal(count(/data-cta-location="(?:header|hero|final|mobile)"/g), 4);
  assert.match(home, /type:\s*'cta_click'/);
  assert.match(home, /ctaLocation/);
});

test("mobile CTA visibility is driven by hero and final CTA visibility", () => {
  assert.match(home, /id="heroSection"/);
  assert.match(home, /id="finalCtaSection"/);
  assert.doesNotMatch(home, /getElementById\('business'\)/);
  assert.match(home, /mobileNotifyBar\.classList\.toggle\('is-hidden'/);
});

test("green is primary while motion completion holds for a readable beat", () => {
  assert.match(productCss, /--accent:\s*#0cc66c/i);
  assert.doesNotMatch(productCss, /--primary:\s*#0084ff/i);
  assert.doesNotMatch(motionCss, /animation-iteration-count:\s*infinite|\binfinite\b/);
});

test("home preserves the existing Doripe logo and removes generic AI styling", () => {
  assert.match(home, /<img src="\/favicon\.svg"[^>]*class="[^"]*h-7 w-7/);
  assert.match(home, /<span>Doripe<span class="text-doripe">\.<\/span><\/span>/);
  assert.match(home, /\/home\/product-landing\.css/);
  assert.doesNotMatch(home, /backdrop-filter|glow-field|liquid-nav|liquid-button/);
  assert.doesNotMatch(motionCss, /animation-iteration-count:\s*infinite|\binfinite\b/);
});
