# Doripe Product-first Landing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current glassmorphism-heavy home page with the approved bright, product-first B direction while preserving the current Doripe logo, `/notify` conversion path, analytics, SEO, and responsive behavior.

**Architecture:** Keep the existing static HTML/CSS/JavaScript landing architecture. Rewrite the protected copy contract and semantic home markup, move page-specific visual rules into a focused product landing stylesheet, and replace the current looping social-folder scenes with product demonstrations for discovery, human verification, route generation, and single-place replacement. Reuse the existing optimized Doripe AVIF assets and motion controller rather than adding a framework or backend dependency.

**Tech Stack:** Static HTML, Tailwind-generated `public/home/home.css`, custom CSS, vanilla ES modules, Node test runner, Playwright geometry checks, Vercel static hosting.

## Global Constraints

- Keep the current Doripe logo exactly as-is: `/favicon.svg` plus the existing `Doripe.` wordmark, preserving its shape, proportions, color, and spacing relationship.
- Use warm butter `#FFF8DB`, light surface `#FFFCF0`, ink `#172118`, action green `#0CC66C`, and supporting green `#BDF7D1`.
- Remove radial gradient glows, glassmorphism, backdrop blur, decorative connector lines, generic AI sparkles, and abstract 3D illustration.
- Use real Doripe app screens and existing place photographs.
- All four CTAs must continue to point to `/notify` and preserve `header`, `hero`, `final`, and `mobile` analytics locations.
- Preserve campaign code propagation, page-view tracking, CTA tracking, canonical URL, metadata, legal links, and sticky mobile CTA behavior.
- Respect `prefers-reduced-motion`; reduced-motion and no-JavaScript states must show useful final product states.
- Do not change `/notify`, admin pages, Supabase, public APIs, or the GitHub PR → checks → main → Vercel deployment flow.

---

## File Structure

- Modify `public/home/index.html`: semantic page structure, approved copy, existing logo markup, metadata, product scenes, CTA and analytics wiring.
- Create `public/home/product-landing.css`: non-motion visual system, layout, typography, buttons, product sections, responsive rules.
- Rewrite `public/home/landing-motion.css`: only the five product demonstration scenes, including the hero, and their reduced-motion states.
- Modify `public/home/landing-motion.js`: retain visibility/media handling and make scene playback settle in a stable final state.
- Modify `scripts/landing-protected-surface.mjs`: exact approved copy and CTA contract.
- Modify `scripts/check-landing-motion.mjs`: new required stylesheet, assets, scene IDs, and product-scene invariants.
- Modify `tests/landing-home-refresh.test.mjs`: new copy, palette, logo, no-glass, metadata, CTA, and responsive contracts.
- Modify `tests/landing-route-contract.test.mjs`: new discovery, verification, route, and replacement scene contracts.
- Modify `tests/landing-motion-controller.test.mjs`: one-shot/final-state motion behavior.
- Modify `tests/landing-protected-surface.test.mjs`: protected-copy mutation examples for the new hero.
- Modify `tests/landing-preview.test.mjs`: stylesheet serving contract.
- Modify `tests/landing-route-geometry.browser.mjs`: scene selectors and overflow geometry.
- Generate `public/home/home.css`: run the existing Tailwind build after markup changes.
- Generate `public/index.html`: run `npm run sync:home`; never edit this mirror manually.

---

### Task 1: Lock the Approved Copy, Logo, and Conversion Contract

**Files:**
- Modify: `scripts/landing-protected-surface.mjs`
- Modify: `tests/landing-protected-surface.test.mjs`
- Modify: `tests/landing-home-refresh.test.mjs`

**Interfaces:**
- Consumes: `extractProtectedLandingSurface(html)` and the existing four `/notify` links.
- Produces: `assertProtectedLandingSurface(html)` enforcing the approved B-direction copy and unchanged logo/CTA contract.

- [ ] **Step 1: Replace the protected-copy fixture with the approved copy**

Use these exact keys and normalized values in `EXPECTED_COPY`:

```js
const EXPECTED_COPY = new Map(Object.entries({
  "hero-proof-score": "3,000+",
  "hero-proof": "사람이 직접 확인한 장소",
  "hero-title": "매번 식당 가고, 카페만 가시나요?",
  "hero-sub": "인스타 감성의 사진과 영상에서 가고 싶은 곳을 고르세요. Doripe가 전시, 산책, 체험까지 주변의 검증된 장소를 연결해 오늘의 코스를 완성해요.",
  "hero-chip-ad": "광고성 장소 제외",
  "hero-chip-swap": "마음에 안 드는 곳만 교체",
  "hero-chip-route": "동선까지 자동 연결",
  "discover-kicker": "DISCOVER",
  "discover-title": "검색어보다, 끌리는 장면부터.",
  "discover-text": "사진과 영상을 넘겨보며 분위기로 장소를 발견하세요.",
  "verify-kicker": "HUMAN CHECKED",
  "verify-title": "AI가 아무 곳이나 고르지 않아요.",
  "verify-text": "사람이 직접 검토한 장소 안에서만 취향에 맞는 후보를 찾습니다.",
  "route-kicker": "BUILD YOUR DAY",
  "route-title": "한 곳을 고르면, 하루가 이어져요.",
  "route-text": "선택한 장소를 기준으로 식당, 전시, 산책, 체험을 이동 동선에 맞게 연결합니다.",
  "swap-kicker": "CHANGE ONE",
  "swap-title": "마음에 안 드는 곳만 바꾸세요.",
  "swap-text": "코스 전체를 다시 만들 필요 없이 한 장소만 바꾸고, Doripe가 그 이유를 기억합니다.",
  "final-title": "끌리는 장소 하나만 고르세요.",
  "final-sub": "나머지 하루는 Doripe가 이어드릴게요.",
}));
```

- [ ] **Step 2: Update mutation tests to target the new hero**

```js
const changed = home.replace(
  "매번 식당 가고, 카페만 가시나요?",
  "오늘 뭐 하지 고민되시나요?",
);
assert.throws(
  () => assertProtectedLandingSurface(changed),
  /protected landing copy/i,
);
```

Keep the four-CTA href/text mutation tests unchanged.

- [ ] **Step 3: Add failing home contracts for the logo and anti-AI visual rules**

Add assertions to `tests/landing-home-refresh.test.mjs`:

```js
test("home preserves the existing Doripe logo and removes generic AI styling", () => {
  assert.match(home, /<img src="\/favicon\.svg"[^>]*class="[^"]*h-7 w-7/);
  assert.match(home, /<span>Doripe<span class="text-doripe">\.<\/span><\/span>/);
  assert.match(home, /\/home\/product-landing\.css/);
  assert.doesNotMatch(home, /backdrop-filter|glow-field|liquid-nav|liquid-button/);
  assert.doesNotMatch(motionCss, /animation-iteration-count:\s*infinite|\binfinite\b/);
});
```

Update the SEO promise assertion to match `사진과 영상에서 가고 싶은 장소를 고르면`.

- [ ] **Step 4: Run the focused tests and verify they fail against the old page**

Run:

```bash
node --test tests/landing-protected-surface.test.mjs tests/landing-home-refresh.test.mjs
```

Expected: FAIL because the current page still contains the old copy, glass styles, and no `product-landing.css`.

- [ ] **Step 5: Continue directly to the page implementation**

Do not commit a deliberately red branch. Keep the failing contract changes in the worktree and complete Task 1B below so this task finishes with passing focused tests.

#### Task 1B: Build the Product-first Page Structure and Visual System

**Files:**
- Modify: `public/home/index.html`
- Create: `public/home/product-landing.css`
- Modify: `tests/landing-preview.test.mjs`
- Generate: `public/home/home.css`

**Interfaces:**
- Consumes: exact protected-copy IDs from Task 1, current `/favicon.svg`, existing AVIF assets, existing tracking script.
- Produces: four `[data-product-scene]`/`[data-motion-scene]` sections with stable IDs and the complete page layout.

- [ ] **Step 1: Add a failing preview contract for the new stylesheet**

In `tests/landing-preview.test.mjs`, fetch the stylesheet and assert CSS content:

```js
const productStyles = await fetch(`http://127.0.0.1:${address.port}/home/product-landing.css`);
assert.equal(productStyles.status, 200);
assert.match(productStyles.headers.get("content-type"), /^text\/css/);
assert.match(await productStyles.text(), /--page-bg:\s*#fff8db/i);
```

- [ ] **Step 2: Run the preview test and verify it fails**

Run:

```bash
node --test tests/landing-preview.test.mjs
```

Expected: FAIL with `404` for `/home/product-landing.css`.

- [ ] **Step 3: Replace the head metadata and stylesheet list**

Set the metadata to:

```html
<title>Doripe - 끌리는 장소 하나로 완성되는 오늘의 코스</title>
<meta name="description" content="사진과 영상에서 가고 싶은 장소를 고르면, 사람이 검증한 주변 장소를 AI가 취향과 동선에 맞게 연결합니다." />
<meta property="og:title" content="Doripe - 끌리는 장소 하나로 완성되는 오늘의 코스" />
<meta property="og:description" content="끌리는 장소 하나만 고르세요. 나머지 하루는 Doripe가 이어드릴게요." />
<link rel="stylesheet" href="/home/home.css" />
<link rel="stylesheet" href="/home/product-landing.css" />
<link rel="stylesheet" href="/home/landing-motion.css" />
```

Remove the large inline visual style block. Keep only critical `noscript` behavior if still needed.

- [ ] **Step 4: Preserve the current logo markup exactly**

Use the current header identity without redesign:

```html
<a href="/" class="brand-lockup" aria-label="Doripe 홈">
  <img src="/favicon.svg" alt="" class="h-7 w-7 rounded-[8px]" />
  <span>Doripe<span class="text-doripe">.</span></span>
</a>
```

Do not edit `public/favicon.svg` or replace the wordmark with a new image/font treatment.

- [ ] **Step 5: Replace the main content with the approved sections**

The top-level structure must be:

```html
<main id="home">
  <section id="heroSection" class="product-hero">...</section>
  <section id="discoverySection" class="product-section">...</section>
  <section id="verificationSection" class="product-section">...</section>
  <section id="routeSection" class="product-section">...</section>
  <section id="replacementSection" class="product-section">...</section>
</main>
<section id="finalCtaSection" class="final-cta">...</section>
```

Apply every `data-protected-copy` key from Task 1 exactly once. Keep four CTA anchors with `data-cta-location="header|hero|final|mobile"` and text `알림신청`.

- [ ] **Step 6: Implement the non-AI visual system**

Start `public/home/product-landing.css` with:

```css
:root {
  --page-bg: #fff8db;
  --surface: #fffcf0;
  --ink: #172118;
  --accent: #0cc66c;
  --accent-soft: #bdf7d1;
  --border: rgba(23, 33, 24, 0.16);
  --font-ko: "Pretendard Variable", Pretendard, sans-serif;
  --font-latin: Fustat, "Pretendard Variable", sans-serif;
}

body.home-page {
  margin: 0;
  color: var(--ink);
  background: var(--page-bg);
  font-family: var(--font-ko);
  overflow-x: clip;
}
```

Use opaque surfaces, 1px borders, short shadows, and at most `24px` section corner radii. Do not use `backdrop-filter`, radial gradients, floating glass cards, or decorative blobs.

- [ ] **Step 7: Add responsive rules and retain sticky CTA behavior**

Implement `@media (max-width: 760px)` and `@media (max-width: 390px)` with:

- hero copy before imagery;
- one central device and two partially visible supporting devices;
- full-width CTA;
- minimum 16px body copy;
- no horizontal overflow;
- unchanged `heroSection`, `finalCtaSection`, and `mobileNotifyBar` IDs.

- [ ] **Step 8: Rebuild generated Tailwind CSS and run focused tests**

Run:

```bash
npm run build:home-css
node --test tests/landing-protected-surface.test.mjs tests/landing-home-refresh.test.mjs tests/landing-preview.test.mjs
```

Expected: PASS for copy, logo, CTA, metadata, stylesheet serving, and static layout contracts. Motion scene tests may still fail until Task 3.

- [ ] **Step 9: Commit the contract, page shell, and visual system together**

```bash
git add public/home/index.html public/home/product-landing.css public/home/home.css scripts/landing-protected-surface.mjs tests/landing-protected-surface.test.mjs tests/landing-home-refresh.test.mjs tests/landing-preview.test.mjs
git commit -m "feat: rebuild Doripe landing visual system"
```

---

### Task 2: Replace Social-folder Motion with Product Demonstrations

**Files:**
- Modify: `public/home/index.html`
- Rewrite: `public/home/landing-motion.css`
- Modify: `public/home/landing-motion.js`
- Modify: `tests/landing-route-contract.test.mjs`
- Modify: `tests/landing-motion-controller.test.mjs`
- Modify: `scripts/check-landing-motion.mjs`

**Interfaces:**
- Consumes: `resolveSceneState`, `applySceneState`, and `initLandingMotion` exports; existing optimized AVIF assets.
- Produces: scene IDs `landingMotionHero`, `motionSceneDiscovery`, `motionSceneVerification`, `motionSceneRoute`, and `motionSceneReplacement`.

- [ ] **Step 1: Rewrite route-contract tests for the new scenes**

Replace the old social-folder assertions with these contracts:

```js
test("hero demonstrates discovery, anchor selection, and route completion", () => {
  const hero = scene("landingMotionHero", "</section>");
  assert.equal(count(hero, /class="hero-device/g), 3);
  assert.match(hero, /hero-discover-feed\.avif/);
  assert.match(hero, /c5-route-view\.avif/);
  assert.match(hero, /data-product-step="discover"/);
  assert.match(hero, /data-product-step="route"/);
});

test("verification shows human review evidence without curator route mode", () => {
  const verification = scene("motionSceneVerification", '<div class="product-copy');
  assert.match(verification, /data-verification="human"/);
  assert.match(verification, /최근 검토/);
  assert.doesNotMatch(verification, /큐레이터 코스 그대로|원본 코스/);
});

test("replacement changes one place while keeping the rest of the route", () => {
  const replacement = scene("motionSceneReplacement", '<div class="product-copy');
  assert.equal(count(replacement, /data-route-item=/g), 3);
  assert.equal(count(replacement, /data-replace-target="true"/g), 1);
  assert.match(replacement, /data-replacement-reason="분위기가 안 맞아요"/);
});
```

Keep optimized-image, async decoding, mobile breakpoint, and no-viewport-font assertions.

- [ ] **Step 2: Add a failing motion-controller test for stable completion**

Add a pure state test:

```js
test("a completed visible scene remains in its final state", () => {
  assert.equal(resolveSceneState({ visible: true, reducedMotion: false, completed: true }), "final");
});
```

Update existing calls to pass `completed: false`.

- [ ] **Step 3: Run motion tests and verify they fail**

Run:

```bash
node --test tests/landing-route-contract.test.mjs tests/landing-motion-controller.test.mjs
```

Expected: FAIL because the old social folder and infinite scenes still exist.

- [ ] **Step 4: Build the five product scenes using existing assets**

Use only assets already under `public/img/landing-motion/`:

- Hero: `hero-discover-feed.avif`, `campaign-activity.avif`, `c5-route-view.avif`
- Discovery: `hero-discover-feed.avif`, `campaign-alley.avif`
- Verification: `campaign-restaurant.avif`, `campaign-cafe.avif`, `campaign-activity.avif`
- Route: `c5-route-view.avif` plus three place photographs
- Replacement: three route cards, with `campaign-cafe.avif` swapping to `campaign-alley.avif`

Every scene root must include:

```html
<div id="motionSceneReplacement"
     class="landing-motion landing-motion--replacement"
     data-motion-scene
     data-motion-state="final"
     role="img"
     aria-label="코스의 한 장소만 교체하고 나머지 동선을 유지하는 화면">
```

- [ ] **Step 5: Rewrite motion CSS as one-shot explanatory motion**

Each animation must have a finite iteration count:

```css
.landing-motion[data-motion-state="playing"] .replacement-target {
  animation: replaceOnePlace 1.8s cubic-bezier(.2, .8, .2, 1) 1 both;
}

@keyframes replaceOnePlace {
  0%, 35% { opacity: 1; transform: translateY(0); }
  50% { opacity: 0; transform: translateY(12px); }
  65% { opacity: 0; transform: translateY(-12px); }
  100% { opacity: 1; transform: translateY(0); }
}
```

Define explicit `[data-motion-state="final"]` states and `@media (prefers-reduced-motion: reduce)`. Never use `infinite`.

- [ ] **Step 6: Add completed-state support to the motion controller**

Update the resolver and visibility map:

```js
export function resolveSceneState({ visible, reducedMotion, completed = false }) {
  if (reducedMotion || completed) return "final";
  return visible ? "playing" : "paused";
}
```

On each scene's `animationend`, mark it completed once and apply `final`. Cleanup every listener in `destroy()`.

- [ ] **Step 7: Rewrite `check-landing-motion.mjs` invariants**

Require `product-landing.css`, the five scene IDs, AVIF optimization, lazy lower images, finite animation, mobile breakpoints, reduced-motion rules, unchanged workflow commands, and no backend calls. Remove checks for profile chips, social reactions, folders, and `course-map-background.jpg` if no longer used.

- [ ] **Step 8: Run the complete motion test suite**

Run:

```bash
npm run test:landing-motion
npm run check:landing-motion
```

Expected: PASS with no social-folder assertions and no infinite animation.

- [ ] **Step 9: Commit product demonstrations**

```bash
git add public/home/index.html public/home/landing-motion.css public/home/landing-motion.js scripts/check-landing-motion.mjs tests/landing-route-contract.test.mjs tests/landing-motion-controller.test.mjs
git commit -m "feat: demonstrate Doripe discovery and route flow"
```

---

### Task 3: Validate Mobile Geometry, Accessibility, and Production Mirror

**Files:**
- Modify: `tests/landing-route-geometry.browser.mjs`
- Generate: `public/index.html`
- Test: all landing tests and project build

**Interfaces:**
- Consumes: final page and scene selectors from Tasks 1–2.
- Produces: production mirror identical to `public/home/index.html` and evidence that desktop/mobile layouts satisfy the design contract.

- [ ] **Step 1: Update geometry selectors and add overflow checks**

For desktop `1440×1000`, mobile `390×844`, and narrow mobile `360×800`, assert:

```js
const overflow = await page.evaluate(() => ({
  viewport: document.documentElement.clientWidth,
  scroll: document.documentElement.scrollWidth,
}));
assert.ok(overflow.scroll <= overflow.viewport + 1, `${name} has horizontal overflow`);
```

Check that `.brand-lockup`, the hero CTA, primary hero device, each `.product-section`, and `#finalCtaSection` have non-zero boxes.

- [ ] **Step 2: Run the geometry test and fix only layout defects**

Run:

```bash
npm run test:landing-motion:geometry
```

Expected: PASS at all three viewports. If it fails, adjust `product-landing.css` or `landing-motion.css`; do not hide overflowing product content with broad clipping beyond the existing page shell.

- [ ] **Step 3: Sync the production mirror and build**

Run:

```bash
npm run sync:home
npm run build
```

Expected: `public/index.html` becomes byte-identical to `public/home/index.html`; TypeScript and CSS build pass.

- [ ] **Step 4: Run the full landing verification**

Run:

```bash
npm run test:landing-motion
npm run check:landing-motion
npm run test:landing-motion:geometry
git diff --check
```

Expected: all commands PASS.

- [ ] **Step 5: Perform a local browser review**

Run `npm run dev:landing`, then review `/` at desktop and mobile widths. Confirm:

- unchanged Doripe logo asset and wordmark;
- hero communicates the product before scrolling;
- real product screens dominate decoration;
- no glass or glowing background artifacts;
- four CTAs open `/notify` and campaign `?c=` propagation remains;
- motion runs once and settles;
- reduced-motion shows final states immediately.

- [ ] **Step 6: Commit final mirror and geometry checks**

```bash
git add public/index.html tests/landing-route-geometry.browser.mjs public/home/product-landing.css public/home/landing-motion.css
git commit -m "test: verify product-first landing across devices"
```

- [ ] **Step 7: Prepare the PR without direct production deployment**

Run:

```bash
git status --short
git log --oneline origin/main..HEAD
```

Expected: only planned landing/spec/plan files are committed; unrelated untracked workspace files remain untouched. Push the `codex/landing-product-first` branch and create a PR. Do not run any direct Vercel production command.
