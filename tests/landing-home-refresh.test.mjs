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
  assert.match(home, /큐레이터가 엄선한 장소 중에서 취향, 예산과 동선에 맞는 외출 코스/);
});

test("home removes fabricated signup counts while preserving the approved human-checked proof", () => {
  assert.match(home, />\s*3,000\+\s*</);
  assert.doesNotMatch(home, /signupCount|fallback-count|\/api\/count|명이 Doripe를 먼저 확인했어요/);
});

test("home tells the product-first story in four clear moments", () => {
  for (const label of ["취향 발견", "큐레이터 엄선", "코스 완성", "한 곳만 변경"]) {
    assert.match(home, new RegExp(`>${label}<`));
  }
  assert.match(home, /내 취향에 맞는 장소,[\s\S]{0,20}왜 찾기 어려울까요/);
  assert.match(home, /광고에서 보던[\s\S]{0,20}뻔한 장소는 그만/);
  assert.match(home, /예산도, 이동거리도[\s\S]{0,20}한 번에 맞춰서/);
  assert.match(home, /별로인 곳만[\s\S]{0,20}쏙 바꾸세요/);
});

test("home uses local compiled styles and optimized loading priorities", () => {
  assert.doesNotMatch(home, /cdn\.tailwindcss\.com|tailwind\.config/);
  assert.match(home, /<link rel="stylesheet" href="\/home\/home\.css"/);
  assert.match(home, /campaign-restaurant\.avif[^>]*loading="eager"[^>]*fetchpriority="high"/);
  assert.match(home, /campaign-restaurant\.avif[^>]*loading="lazy"/);
  assert.doesNotMatch(home, /campaign-cafe\.avif[^>]*loading="lazy"[^>]*fetchpriority="high"/);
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

test("green is primary while product motion repeats for visible visitors", () => {
  assert.match(productCss, /--accent:\s*#0cc66c/i);
  assert.doesNotMatch(productCss, /--primary:\s*#0084ff/i);
  assert.match(motionCss, /\binfinite\b/);
  assert.match(motionCss, /prefers-reduced-motion/);
});

test("home preserves the existing Doripe logo and removes generic AI styling", () => {
  assert.match(home, /<img src="\/favicon\.svg"[^>]*class="[^"]*h-7 w-7/);
  assert.match(home, /<span>Doripe<span class="text-doripe">\.<\/span><\/span>/);
  assert.match(home, /\/home\/product-landing\.css/);
  assert.doesNotMatch(home, /backdrop-filter|glow-field|liquid-nav|liquid-button/);
  assert.match(motionCss, /\binfinite\b/);
  assert.doesNotMatch(home, /class="app-bar"/);
});
