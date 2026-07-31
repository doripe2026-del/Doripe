# Route Calculation Scene Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current third landing-page scene with a responsive animated composition that visibly balances budget and walking distance while arranging three places into a completed course.

**Architecture:** Keep the scene code-native in the existing `public/home/index.html` and `public/home/landing-motion.css` surfaces. Reuse the existing optimized AVIF place assets and the shared `--motion-cycle` controller contract so all repeating layers remain synchronized without adding JavaScript behavior.

**Tech Stack:** Static HTML, CSS keyframe animation, Node test runner, CDP-based Chromium geometry tests.

## Global Constraints

- Change only the third route scene and its focused tests; preserve the hero, discovery, curator, and replacement scenes.
- Show exactly two calculation cards: `현재 예상 비용 38,000원` and `장소 간 이동 도보 18분`.
- Show exactly three place cards, three route points, and one `조건에 맞는 코스 완성` state.
- Use the existing Doripe green and existing landing-motion AVIF assets.
- Every repeating animation uses `var(--motion-cycle)`, zero delay, and `infinite both`.
- Reduced motion and `data-motion-state="final"` show the completed static composition.
- Run `npm run sync:home` after editing `public/home/index.html`.

---

### Task 1: Lock the route scene contract and replace the markup

**Files:**
- Modify: `tests/landing-route-contract.test.mjs`
- Modify: `public/home/index.html`
- Modify: `public/index.html` through `npm run sync:home`

**Interfaces:**
- Consumes: existing `scene("motionSceneRoute", '<div class="product-copy')` helper call and route scene ID.
- Produces: `.route-calculations`, `.route-calc-card`, `.route-workbench`, `.route-place-card`, `.route-connection`, `.route-complete` markup consumed by CSS and geometry tests.

- [ ] **Step 1: Write the failing contract test**

Add assertions to the existing route test:

```js
const route = scene("motionSceneRoute", '<div class="product-copy');
assert.equal(count(route, /class="route-calc-card\b/g), 2);
assert.equal(count(route, /class="route-place-card\b/g), 3);
assert.equal(count(route, /class="route-point\b/g), 3);
assert.equal(count(route, /class="route-complete\b/g), 1);
assert.match(route, /현재 예상 비용/);
assert.match(route, /38,000원/);
assert.match(route, /장소 간 이동/);
assert.match(route, /도보 18분/);
assert.match(route, /조건에 맞는 코스 완성/);
```

- [ ] **Step 2: Run the test and verify RED**

Run: `node --test tests/landing-route-contract.test.mjs`

Expected: FAIL because the current route scene still contains `.route-metrics` and `.route-timeline` rather than the new calculation-workbench structure.

- [ ] **Step 3: Replace only the third scene markup**

In `public/home/index.html`, keep the section copy unchanged and replace the contents of `#motionSceneRoute .route-result-app` with:

```html
<div class="route-calculations">
  <div class="route-calc-card route-calc-card--budget" data-motion-layer>
    <small>현재 예상 비용</small><strong>38,000원</strong><span aria-hidden="true">₩</span>
  </div>
  <div class="route-calc-card route-calc-card--walk" data-motion-layer>
    <small>장소 간 이동</small><strong>도보 18분</strong><span aria-hidden="true">↟</span>
  </div>
</div>
<div class="route-workbench">
  <article class="route-place-card route-place-card--meal" data-motion-layer>
    <img src="/img/landing-motion/campaign-restaurant.avif" width="800" height="1000" loading="lazy" decoding="async" alt="" />
    <div><i>1</i><strong>홍서방</strong><span>식사 · 약 18,000원</span></div>
  </article>
  <article class="route-place-card route-place-card--walk" data-motion-layer>
    <img src="/img/landing-motion/campaign-alley.avif" width="1000" height="750" loading="lazy" decoding="async" alt="" />
    <div><i>2</i><strong>성수 골목길</strong><span>산책 · 도보 8분</span></div>
  </article>
  <article class="route-place-card route-place-card--cafe" data-motion-layer>
    <img src="/img/landing-motion/campaign-cafe.avif" width="750" height="1000" loading="lazy" decoding="async" alt="" />
    <div><i>3</i><strong>르니드 파티세리</strong><span>디저트 · 약 20,000원</span></div>
  </article>
  <svg class="route-connection" data-motion-layer viewBox="0 0 720 150" preserveAspectRatio="none" aria-hidden="true">
    <path data-motion-layer d="M55 88 C180 128 275 38 365 78 S540 120 665 64" />
    <circle class="route-point" cx="55" cy="88" r="10" />
    <circle class="route-point" cx="365" cy="78" r="10" />
    <circle class="route-point" cx="665" cy="64" r="10" />
  </svg>
</div>
<div class="route-complete" data-motion-layer><i aria-hidden="true">✓</i>조건에 맞는 코스 완성</div>
```

Use the existing restaurant, alley, and cafe AVIF assets. Place compact supporting values in each card: `약 18,000원`, `도보 8분`, and `약 20,000원`.

- [ ] **Step 4: Sync the root landing mirror**

Run: `npm run sync:home`

Expected: `public/index.html` contains the same new route markup.

- [ ] **Step 5: Run the contract test**

Run: `node --test tests/landing-route-contract.test.mjs`

Expected: markup assertions pass; CSS animation assertions may remain pending until Task 2.

### Task 2: Build and synchronize the calculation animation

**Files:**
- Modify: `public/home/landing-motion.css`
- Modify: `tests/landing-route-contract.test.mjs`

**Interfaces:**
- Consumes: Task 1 route class names and existing `--motion-cycle: 6.6s` variable.
- Produces: `routeCalcBudget`, `routeCalcWalk`, `routePlaceMeal`, `routePlaceWalk`, `routePlaceCafe`, `routeConnectionDraw`, and `routeCompleteReveal` keyframes.

- [ ] **Step 1: Add failing animation-contract assertions**

```js
for (const name of [
  "routeCalcBudget", "routeCalcWalk", "routePlaceMeal", "routePlaceWalk",
  "routePlaceCafe", "routeConnectionDraw", "routeCompleteReveal",
]) {
  assert.match(css, new RegExp(`animation:\\s*${name}\\s+var\\(--motion-cycle\\)[^;]*\\binfinite\\b`));
}
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `node --test tests/landing-route-contract.test.mjs`

Expected: FAIL on missing route calculation animation names.

- [ ] **Step 3: Replace the old route scene CSS**

Delete the obsolete `.route-result-heading`, `.route-metrics`, `.route-timeline`, and `.route-phone-fragment` rules and their route-specific keyframes. Add:

```css
.route-calculations { position:absolute; top:7%; left:5%; display:grid; width:48%; grid-template-columns:repeat(2,1fr); gap:12px; }
.route-calc-card { position:relative; display:grid; padding:16px; border:1px solid var(--border); border-radius:16px; background:#fff; box-shadow:5px 6px 0 rgba(23,33,24,.1); }
.route-workbench { position:absolute; inset:35% 4% 8%; }
.route-place-card { position:absolute; z-index:3; overflow:hidden; border:1px solid var(--ink); border-radius:15px; background:#fff; box-shadow:6px 8px 0 rgba(23,33,24,.12); }
.route-connection { position:absolute; z-index:1; inset:auto 4% 0; width:92%; height:44%; overflow:visible; }
.route-complete { position:absolute; right:4%; bottom:5%; z-index:6; display:flex; align-items:center; border-radius:999px; background:var(--accent); }
```

Define one `var(--motion-cycle)` animation per calculation card, place card, route connection, and completion capsule. Stage them within the shared cycle: calculations at 8–28%, places at 20–52%, route drawing at 48–68%, completion at 64–92%, then fade together before 100%.

- [ ] **Step 4: Add final-state and reduced-motion rules**

Ensure the base styles are the completed layout. Existing `data-motion-state="final"` and reduced-motion animation suppression must leave all cards, line, points, and completion capsule visible with final transforms.

- [ ] **Step 5: Run unit and contract checks**

Run: `npm run test:landing-motion && npm run check:landing-motion`

Expected: all tests pass and every repeating animation has the shared 6.6-second duration with zero delay.

### Task 3: Verify responsive geometry and visual completion

**Files:**
- Modify: `tests/landing-route-geometry.browser.mjs`
- Modify: `public/home/landing-motion.css`

**Interfaces:**
- Consumes: Task 1 markup and Task 2 final-state CSS.
- Produces: five-viewport geometry coverage for calculation cards, place cards, route points, and completion capsule.

- [ ] **Step 1: Add a failing geometry audit**

For `#motionSceneRoute` in final state, collect the scene bounds and all new component bounds. Assert:

```js
assert.equal(routeLayout.calculationCount, 2);
assert.equal(routeLayout.placeCount, 3);
assert.equal(routeLayout.pointCount, 3);
assert.equal(routeLayout.completeCount, 1);
assert.ok(routeLayout.everyElementInsideScene);
assert.ok(routeLayout.everyElementVisible);
```

Also assert the completion capsule text equals `조건에 맞는 코스 완성` and each card image has non-zero rendered width and height.

- [ ] **Step 2: Run geometry checks and verify RED if anything clips**

Run: `npm run test:landing-motion:geometry`

Expected: FAIL until mobile dimensions and type sizes are tuned.

- [ ] **Step 3: Add focused mobile rules**

Inside `@media (max-width: 480px)`, reduce padding, gaps, borders, shadows, and type sizes while preserving the same composition and all text. Keep the calculation cards in two columns, all three place images visible, and the completion capsule inside the scene.

- [ ] **Step 4: Run complete verification**

Run:

```bash
npm run test:landing-motion
npm run check:landing-motion
npm run test:landing-motion:geometry
git diff --check
```

Expected: all commands exit 0 across desktop, compact desktop, tablet, mobile, and narrow mobile.

- [ ] **Step 5: Review the rendered scene**

Open `http://127.0.0.1:4173/`, scroll to section 3, and verify the visible order is calculation cards → shuffled place cards → green route line → completion capsule, with no change to sections 1, 2, or 4.
