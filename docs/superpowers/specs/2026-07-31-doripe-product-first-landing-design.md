# Doripe Product-first Landing Design

## 1. Objective

Replace the current glassmorphism-heavy home landing page with the approved **B. Playful Product** direction. The new page must feel like a real consumer mobile-app launch page, not a generic AI/SaaS template.

The page validates this product promise:

> 인스타 감성의 사진과 영상에서 가고 싶은 장소를 고르면, 사람이 검증한 주변 장소를 AI가 취향과 동선에 맞게 연결한다.

The home page keeps its single conversion goal: move visitors to `/notify`.

## 2. Sources and Adaptation Rule

- Use Shippage's conversion narrative: one problem, one clear outcome, visible proof, repeated CTA.
- Use Landfall's section-by-section specification approach instead of one vague generation prompt.
- Use Partiful's consumer-app presentation pattern: short human copy, large real product screens, playful but simple color blocks.
- Use Launch UI only as a reference for responsive component boundaries. Do not migrate the site to React or copy its full template.
- Keep the existing static HTML/CSS/JavaScript stack, routes, SEO metadata, and analytics behavior.

## 3. Visual System

### Colors

- Page background: warm butter `#FFF8DB`
- Light surface: `#FFFCF0`
- Primary ink: `#172118`
- Doripe action green: `#0CC66C`
- Supporting green: `#BDF7D1`
- Borders: `rgba(23, 33, 24, 0.16)`

### Typography

- Korean: existing Pretendard Variable
- Latin labels and numbers: existing Fustat or Manrope-compatible treatment
- Hero: bold, compact, high contrast; approximately 84px desktop and 48px mobile
- Body: 16–18px with short line lengths and direct language

### Explicitly remove

- Radial gradient glows and colored background blobs
- Glassmorphism, backdrop blur, translucent floating cards
- Decorative connector lines with no product meaning
- Generic AI sparkles, 3D objects, and abstract illustrations
- Repeated two-column sections with identical composition
- Excessive rounded cards and pill-shaped text containers

### Keep

- The current Doripe logo exactly as-is: `/favicon.svg` plus the existing `Doripe.` wordmark, preserving its shape, proportions, color, and spacing relationship
- Doripe green accent
- Existing Doripe app screens and real place photography
- Restrained rounded mobile-device frames
- Small, purposeful motion that demonstrates discovery → selection → route creation

## 4. Page Structure and Final Copy Direction

### 4.1 Header

- Left: the existing `/favicon.svg` icon and `Doripe.` wordmark without redesigning or replacing either asset
- Right: `알림신청`
- Header is simple and opaque, with no glass effect.

### 4.2 Hero

- Proof label: `3,000+ 사람이 직접 확인한 장소`
- Headline: `매번 식당 가고, 카페만 가시나요?`
- Supporting copy: `인스타 감성의 사진과 영상에서 가고 싶은 곳을 고르세요. Doripe가 전시, 산책, 체험까지 주변의 검증된 장소를 연결해 오늘의 코스를 완성해요.`
- CTA: `알림신청`
- Visual: three actual app screens showing the photo feed, selected place, and completed route.
- Supporting proof chips: `광고성 장소 제외`, `마음에 안 드는 곳만 교체`, `동선까지 자동 연결`.

### 4.3 Discovery

- Headline: `검색어보다, 끌리는 장면부터.`
- Copy: `사진과 영상을 넘겨보며 분위기로 장소를 발견하세요.`
- Visual: large, edge-to-edge place photography next to the real discovery screen.

### 4.4 Human verification

- Headline: `AI가 아무 곳이나 고르지 않아요.`
- Copy: `사람이 직접 검토한 장소 안에서만 취향에 맞는 후보를 찾습니다.`
- Visual proof: verified-place labels, last-reviewed marker, place type, and neighborhood. Do not present a curator's original route as a user choice.

### 4.5 Automatic nearby route

- Headline: `한 곳을 고르면, 하루가 이어져요.`
- Copy: `선택한 장소를 기준으로 식당, 전시, 산책, 체험을 이동 동선에 맞게 연결합니다.`
- Visual: selected anchor place, nearby candidates, and one completed route.

### 4.6 Controlled replacement

- Headline: `마음에 안 드는 곳만 바꾸세요.`
- Copy: `코스 전체를 다시 만들 필요 없이 한 장소만 바꾸고, Doripe가 그 이유를 기억합니다.`
- Visual: one route item swaps while the rest remain fixed.

### 4.7 Final CTA

- Headline: `끌리는 장소 하나만 고르세요.`
- Supporting copy: `나머지 하루는 Doripe가 이어드릴게요.`
- CTA: `알림신청`

## 5. Interaction and Motion

- Motion exists only to explain product behavior.
- Hero phones enter once on first view; no perpetual looping.
- Discovery media may use a slow horizontal slide or one controlled card transition.
- Route formation connects real place cards in sequence.
- Replacement demonstrates one card changing without resetting the route.
- Respect `prefers-reduced-motion` and show the final state immediately when reduced motion is enabled.

## 6. Responsive Behavior

- Desktop hero: copy above or left, three-screen product stage below or right.
- Mobile hero: copy first, CTA fully visible, one primary screen with two supporting screens partially visible.
- Avoid horizontal page overflow.
- Body content must remain readable at 360px width.
- Sticky mobile CTA remains, but it hides when the hero or final CTA is visible.

## 7. Existing Behavior to Preserve

- All CTAs continue to point to `/notify`.
- Preserve `data-cta-location` values and CTA click tracking.
- Preserve landing page view and section-view tracking.
- Preserve canonical URL, Open Graph, Twitter metadata, favicon, legal links, and footer.
- Update metadata copy to match the new product promise.
- Do not alter `/notify`, admin pages, Supabase, or public API behavior.

## 8. Acceptance Criteria

1. No glassmorphism, decorative glows, or generic AI iconography remains.
2. The hero explains photo/video discovery, human verification, and automatic route creation without scrolling.
3. The page uses real Doripe app screens and place photographs.
4. The single-place replacement behavior is visible in copy and product demonstration.
5. Desktop and 360px mobile layouts have no clipped text or horizontal overflow.
6. Existing CTA URLs and tracking attributes remain intact.
7. Reduced-motion mode shows stable final product states.
8. Automated checks and a local browser review pass before a PR is created.

## 9. Out of Scope

- Changing the `/notify` journey
- Building the real recommendation algorithm
- Creating a curator-original-route mode
- Migrating to React, Next.js, Framer, or another framework
- Production deployment outside the required GitHub PR flow
