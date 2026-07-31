import { existsSync, readFileSync, statSync } from "node:fs";
import { assertProtectedLandingSurface } from "./landing-protected-surface.mjs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const requiredFiles = [
  "public/home/index.html",
  "public/index.html",
  "public/home/product-landing.css",
  "public/home/landing-motion.css",
  "public/home/landing-motion.js",
  "scripts/serve-landing.mjs",
  "tests/landing-route-contract.test.mjs",
  "tests/landing-route-geometry.browser.mjs",
];

const requiredAssets = [
  "public/img/landing-motion/campaign-restaurant.avif",
  "public/img/landing-motion/campaign-cafe.avif",
  "public/img/landing-motion/campaign-activity.avif",
  "public/img/landing-motion/campaign-alley.avif",
  "public/img/landing-motion/curator-seoyeon.avif",
  "public/img/landing-motion/place-le-nid.avif",
  "public/img/landing-motion/place-warm-cafe.avif",
  "public/img/landing-motion/place-wood-cafe.avif",
];

for (const file of [...requiredFiles, ...requiredAssets]) {
  assert(existsSync(file), `missing ${file}`);
}

const assetBytes = requiredAssets.reduce((total, file) => total + statSync(file).size, 0);
assert(assetBytes < 1_500_000, `motion assets exceed 1.5MB (${assetBytes} bytes)`);

const home = readFileSync("public/home/index.html", "utf8");
const mirror = readFileSync("public/index.html", "utf8");
const css = readFileSync("public/home/landing-motion.css", "utf8");
const motionJs = readFileSync("public/home/landing-motion.js", "utf8");
const workflow = readFileSync(".github/workflows/build.yml", "utf8");
const packageJson = JSON.parse(readFileSync("package.json", "utf8"));

assert(home === mirror, "public/index.html must mirror public/home/index.html");
assertProtectedLandingSurface(home);
assert(home.includes('/home/product-landing.css'), "missing product landing stylesheet");
assert(home.includes('/home/landing-motion.css'), "missing motion stylesheet");
assert(home.includes('/home/landing-motion.js'), "missing motion controller");

assert(packageJson.scripts["dev:landing"] === "node scripts/serve-landing.mjs", "landing preview script changed");
assert(packageJson.scripts["test:landing-motion"] === "node --test tests/landing-*.test.mjs", "landing test script changed");
for (const command of ["npm run test:landing-motion", "npm run check:landing-motion"]) {
  assert(workflow.includes(command), `build workflow missing ${command}`);
}

const motionMarkup = home.slice(home.indexOf('id="landingMotionHero"'), home.indexOf("</main>"));
const lowerMotionMarkup = home.slice(home.indexOf('id="motionSceneDiscovery"'), home.indexOf("</main>"));
const discoveryFeedStart = lowerMotionMarkup.indexOf('<div class="discovery-masonry"');
const discoveryFeedEnd = lowerMotionMarkup.indexOf("</div>", discoveryFeedStart) + "</div>".length;
const discoveryFeedMarkup = lowerMotionMarkup.slice(discoveryFeedStart, discoveryFeedEnd);
const deferredLowerMotionMarkup = lowerMotionMarkup.replace(discoveryFeedMarkup, "");
const imageTags = [...motionMarkup.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]);
assert(imageTags.length >= 15, "product demonstrations need the complete photo set");
for (const tag of imageTags) {
  assert(/src="\/img\/landing-motion\/[^\"]+\.avif"/.test(tag), `motion image is not optimized: ${tag}`);
  assert(/decoding="async"/.test(tag), `motion image must decode asynchronously: ${tag}`);
}
const discoveryFeedImageTags = [...discoveryFeedMarkup.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]);
assert(discoveryFeedImageTags.length === 7, "discovery feed must contain seven ready photos");
for (const tag of discoveryFeedImageTags) {
  assert(/loading="eager"/.test(tag), `discovery feed image must load before animation: ${tag}`);
}
for (const tag of deferredLowerMotionMarkup.matchAll(/<img\b[^>]*>/g)) {
  assert(/loading="lazy"/.test(tag[0]), `lower motion image must load lazily: ${tag[0]}`);
}
assert(
  /campaign-restaurant\.avif"[^>]*loading="eager"[^>]*fetchpriority="high"/.test(motionMarkup),
  "primary hero screen must be prioritized",
);

for (const sceneId of ["landingMotionHero", "motionSceneDiscovery", "motionSceneVerification", "motionSceneRoute", "motionSceneReplacement"]) {
  assert(
    new RegExp(`id="${sceneId}"[\\s\\S]{0,220}?data-motion-state="final"`).test(home),
    `${sceneId} must expose a no-JavaScript final state`,
  );
}

assert((motionMarkup.match(/class="outing-app outing-app--hero"/g) ?? []).length === 1, "hero needs one coherent outing AI screen");
assert(motionMarkup.includes('data-product-screen-role="completed-route"'), "hero completed route is missing");
assert((motionMarkup.match(/data-route-item=/g) ?? []).length === 6, "route and replacement need three places each");
assert((motionMarkup.match(/data-replace-target="true"/g) ?? []).length === 1, "replacement needs one targeted place");
assert(motionMarkup.includes('data-verification="human"'), "human review evidence is missing");
assert(motionMarkup.includes('data-curator-profile="seoyeon"'), "curator profile evidence is missing");
assert(motionMarkup.includes('data-curated-course="quiet-seongsu"'), "curated course evidence is missing");
assert(motionMarkup.includes('data-chat-turn="change-request"'), "replacement request is missing");
assert(motionMarkup.includes('data-chat-turn="change-response"'), "replacement response is missing");

for (const obsoleteMarker of ["profile-chip", "photo-engagement", "folder-route", "course-map-background.jpg", "course-reaction"]) {
  assert(!motionMarkup.includes(obsoleteMarker), `obsolete social-folder motion remains: ${obsoleteMarker}`);
}

assert(css.includes("@media (max-width: 480px)"), "missing mobile motion rules");
assert(css.includes("@media (max-width: 390px)"), "missing narrow-mobile motion rules");
assert(css.includes("@media (prefers-reduced-motion: reduce)"), "missing reduced-motion rules");
assert(!/font-size\s*:[^;}]*(?:vw|vh|vmin|vmax|cqw|cqh)/i.test(css), "motion font sizes must not scale with viewport width");
assert(/\binfinite\b/i.test(css), "visible product animations must repeat");
assert(!/gradient/i.test(css), "motion must not introduce gradients");
assert(/\.landing-motion--replacement\s*{[^}]*--motion-cycle:\s*8\.4s/.test(css), "replacement motion cycle is missing");
assert(/animation:\s*replaceOnePlace\s+var\(--motion-cycle\)[^;]*\binfinite\b[^;]*\bboth/.test(css), "repeating one-place replacement animation is missing");
assert(css.includes(".replace-media"), "fixed replacement media layer is missing");
assert(!motionMarkup.includes('class="app-bar"'), "product visuals must not repeat the Doripe app bar");

assert(motionJs.includes("IntersectionObserver"), "offscreen pause observer missing");
assert(motionJs.includes("completed"), "completed scene state is missing");
assert(motionJs.includes('applySceneState(scene, "final")'), "motion controller final-state fallback missing");
assert(motionJs.includes("is-media-missing"), "media error fallback missing");
assert(!motionJs.includes("fetch("), "landing motion must not call backend APIs");
assert(!motionJs.includes("/notify"), "landing motion must not control notify navigation");

console.log(`Landing motion checks passed (${requiredAssets.length} assets, ${assetBytes} bytes).`);
