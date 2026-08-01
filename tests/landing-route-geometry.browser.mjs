import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdtemp, readdir, rm } from "node:fs/promises";
import { constants } from "node:fs";
import { createServer as createTcpServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { basename, join } from "node:path";
import { createLandingPreviewServer } from "../scripts/serve-landing.mjs";

const VIEWPORTS = [
  { width: 1440, height: 1000, name: "desktop" },
  { width: 1041, height: 900, name: "compact desktop" },
  { width: 900, height: 900, name: "tablet" },
  { width: 390, height: 844, name: "mobile" },
  { width: 360, height: 800, name: "narrow mobile" },
];
const SCENES = ["landingMotionHero", "motionSceneDiscovery", "motionSceneVerification", "motionSceneRoute", "motionSceneReplacement"];
const REQUIRED_VISIBLE_SELECTORS = [
  ".brand-lockup",
  ".product-hero .primary-cta",
  "#landingMotionHero .outing-app--hero",
  ".product-section",
  "#finalCtaSection",
];
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server.address()));
  });
}

function close(server) {
  return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

async function freePort() {
  const server = createTcpServer();
  const address = await listen(server);
  await close(server);
  return address.port;
}

async function isExecutable(path) {
  if (!path) return false;
  try {
    await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function findCachedChromium(root) {
  const queue = [root];
  while (queue.length) {
    const directory = queue.shift();
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) queue.push(path);
      else if (["chrome-headless-shell", "Google Chrome for Testing"].includes(entry.name)
        && await isExecutable(path)) return path;
    }
  }
  return null;
}

async function chromiumExecutable() {
  for (const candidate of [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ]) {
    if (await isExecutable(candidate)) return candidate;
  }
  return findCachedChromium(join(homedir(), "Library", "Caches", "ms-playwright"));
}

async function waitForDebugger(port, browser) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (browser.exitCode !== null) throw new Error(`Chromium exited with ${browser.exitCode}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (response.ok) return response.json();
    } catch {
      // Chrome is still opening the debugger socket.
    }
    await sleep(100);
  }
  throw new Error("Timed out waiting for Chromium remote debugging");
}

class CdpClient {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.socket.addEventListener("open", resolve, { once: true });
      this.socket.addEventListener("error", reject, { once: true });
    });
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(message.error.message));
        else pending.resolve(message.result);
        return;
      }
      for (const listener of this.listeners.get(message.method) ?? []) listener(message.params);
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  waitFor(method, timeout = 15000) {
    return new Promise((resolve, reject) => {
      const listener = (params) => {
        clearTimeout(timer);
        this.listeners.get(method)?.delete(listener);
        resolve(params);
      };
      const timer = setTimeout(() => {
        this.listeners.get(method)?.delete(listener);
        reject(new Error(`Timed out waiting for ${method}`));
      }, timeout);
      if (!this.listeners.has(method)) this.listeners.set(method, new Set());
      this.listeners.get(method).add(listener);
    });
  }

  close() {
    this.socket.close();
  }
}

async function evaluate(client, expression) {
  const result = await client.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}

async function navigate(client, url) {
  const loaded = client.waitFor("Page.loadEventFired");
  await client.send("Page.navigate", { url });
  await loaded;
}

const executable = await chromiumExecutable();
assert.ok(executable, "Set CHROME_PATH or install Chromium to run landing visual geometry checks");
const preview = createLandingPreviewServer();
const previewAddress = await listen(preview);
const debugPort = await freePort();
const userDataDir = await mkdtemp(join(tmpdir(), "doripe-landing-geometry-"));
const browser = spawn(executable, [
  "--headless",
  "--no-sandbox",
  "--disable-gpu",
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${userDataDir}`,
  "about:blank",
], { stdio: "ignore" });

let client;
try {
  const targets = await waitForDebugger(debugPort, browser);
  const page = targets.find((target) => target.type === "page");
  assert.ok(page, "Chromium page target missing");
  client = new CdpClient(page.webSocketDebuggerUrl);
  await Promise.all([client.send("Page.enable"), client.send("Runtime.enable")]);

  const reports = [];
  for (const { width, height, name } of VIEWPORTS) {
    await client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width <= 480 });
    await navigate(client, `http://127.0.0.1:${previewAddress.port}/?visual-geometry=${width}`);
    await evaluate(client, `(async () => {
      for (const id of ${JSON.stringify(SCENES)}) {
        document.getElementById(id).scrollIntoView({ block: 'center', behavior: 'instant' });
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    })()`);
    await sleep(120);
    const loopTimingAudit = await evaluate(client, `(async () => {
      const sceneIds = ${JSON.stringify(SCENES)};
      sceneIds.forEach((id) => { document.getElementById(id).dataset.motionState = 'playing'; });
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return sceneIds.map((id) => {
        const scene = document.getElementById(id);
        const animations = scene.getAnimations({ subtree: true })
          .map((animation) => ({
            name: animation.animationName,
            duration: Number(animation.effect.getTiming().duration),
            delay: Number(animation.effect.getTiming().delay),
            iterations: animation.effect.getTiming().iterations,
          }));
        return {
          id,
          loops: animations.filter((animation) => animation.iterations === Infinity),
          finite: animations.filter((animation) => animation.iterations !== Infinity),
        };
      });
    })()`);
    for (const scene of loopTimingAudit) {
      assert.ok(scene.loops.length > 0, `${name} ${scene.id} must contain a repeating animation`);
      assert.deepEqual(scene.finite, [], `${name} ${scene.id} must not contain one-shot animations`);
      assert.equal(
        new Set(scene.loops.map((animation) => animation.duration)).size,
        1,
        `${name} ${scene.id} repeating animations must share one duration: ${JSON.stringify(scene.loops)}`,
      );
      assert.ok(
        scene.loops.every((animation) => animation.delay === 0),
        `${name} ${scene.id} repeating animations must restart together without delays: ${JSON.stringify(scene.loops)}`,
      );
    }
    const pausedTimingAudit = await evaluate(client, `(async () => {
      const sceneIds = ${JSON.stringify(SCENES)};
      sceneIds.forEach((id) => { document.getElementById(id).dataset.motionState = 'paused'; });
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const before = new Map(sceneIds.map((id) => [
        id,
        document.getElementById(id).getAnimations({ subtree: true })
          .filter((animation) => animation.effect.getTiming().iterations === Infinity)
          .map((animation) => Number(animation.currentTime)),
      ]));
      await new Promise((resolve) => setTimeout(resolve, 160));
      return sceneIds.map((id) => {
        const current = document.getElementById(id).getAnimations({ subtree: true })
          .filter((animation) => animation.effect.getTiming().iterations === Infinity)
          .map((animation) => Number(animation.currentTime));
        const previous = before.get(id);
        return {
          id,
          deltas: current.map((time, index) => Math.abs(time - previous[index])),
        };
      });
    })()`);
    for (const scene of pausedTimingAudit) {
      assert.ok(
        scene.deltas.every((delta) => delta <= 2),
        `${name} ${scene.id} must pause every repeating animation offscreen: ${JSON.stringify(scene)}`,
      );
    }
    const resumeTimingAudit = await evaluate(client, `(async () => {
      const reports = [];
      for (const id of ${JSON.stringify(SCENES)}) {
        const scene = document.getElementById(id);
        scene.dataset.motionState = 'playing';
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        scene.getAnimations({ subtree: true })
          .filter((animation) => animation.effect.getTiming().iterations === Infinity)
          .forEach((animation) => {
            animation.currentTime = Number(animation.effect.getTiming().duration) * 0.63;
          });
        scene.dataset.motionState = 'paused';
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        scene.dataset.motionState = 'playing';
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const phases = scene.getAnimations({ subtree: true })
          .filter((animation) => animation.effect.getTiming().iterations === Infinity)
          .map((animation) => {
            const duration = Number(animation.effect.getTiming().duration);
            return ((Number(animation.currentTime) % duration) + duration) % duration / duration;
          });
        reports.push({
          id,
          phases,
          spread: Math.max(...phases) - Math.min(...phases),
        });
      }
      return reports;
    })()`);
    for (const scene of resumeTimingAudit) {
      assert.ok(
        scene.spread <= 0.03,
        `${name} ${scene.id} repeating animations must resume in phase: ${JSON.stringify(scene)}`,
      );
    }
    const curatorMotion = await evaluate(client, `(async () => {
      const scene = document.getElementById('motionSceneVerification');
      scene.dataset.motionState = 'playing';
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const profile = scene.querySelector('.curator-profile');
      const glass = scene.querySelector('.curator-glass');
      const copy = scene.querySelector('.curator-glass strong span');
      const animationFor = (element) => element.getAnimations().find((animation) => (
        animation.effect?.target === element
      ));
      const profileAnimation = animationFor(profile);
      const glassAnimation = animationFor(glass);
      const copyAnimation = animationFor(copy);
      for (const animation of [profileAnimation, glassAnimation, copyAnimation].filter(Boolean)) animation.pause();

      const profileSamples = [];
      for (const time of [0, 3300, 6500]) {
        if (profileAnimation) profileAnimation.currentTime = time;
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const rect = profile.getBoundingClientRect();
        profileSamples.push({ top: rect.top, left: rect.left, opacity: Number(getComputedStyle(profile).opacity) });
      }

      if (glassAnimation) glassAnimation.currentTime = 1518;
      if (copyAnimation) copyAnimation.currentTime = 1518;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const circleRect = glass.getBoundingClientRect();
      const circleRadius = parseFloat(getComputedStyle(glass).borderTopLeftRadius);

      if (glassAnimation) glassAnimation.currentTime = 1900;
      if (copyAnimation) copyAnimation.currentTime = 1900;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const copyOpacityBeforeExpansion = Number(getComputedStyle(copy).opacity);

      if (glassAnimation) glassAnimation.currentTime = 2310;
      if (copyAnimation) copyAnimation.currentTime = 2310;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const pillRect = glass.getBoundingClientRect();
      const pillRadius = parseFloat(getComputedStyle(glass).borderTopLeftRadius);
      const copyOpacityAfterExpansion = Number(getComputedStyle(copy).opacity);

      return {
        profileSamples,
        circleRatio: circleRect.width / circleRect.height,
        circleIsRound: circleRadius >= circleRect.height / 2 - 1,
        pillRatio: pillRect.width / pillRect.height,
        pillStaysRound: pillRadius >= pillRect.height / 2 - 1,
        copyOpacityBeforeExpansion,
        copyOpacityAfterExpansion,
      };
    })()`);
    const curatorTopSpread = Math.max(...curatorMotion.profileSamples.map((sample) => sample.top))
      - Math.min(...curatorMotion.profileSamples.map((sample) => sample.top));
    assert.ok(curatorTopSpread <= 1, `${name} curator portrait must not jump between loops: ${JSON.stringify(curatorMotion)}`);
    assert.ok(
      curatorMotion.profileSamples.every((sample) => sample.opacity >= 0.99),
      `${name} curator portrait must stay fully visible while its badge and places animate: ${JSON.stringify(curatorMotion)}`,
    );
    assert.ok(curatorMotion.circleRatio <= 1.15 && curatorMotion.circleIsRound, `${name} curator badge must begin as a circle`);
    assert.ok(curatorMotion.pillRatio >= 2.2 && curatorMotion.pillStaysRound, `${name} curator badge must finish as a pill`);
    assert.ok(curatorMotion.copyOpacityBeforeExpansion <= 0.05, `${name} curator name must wait until the badge opens`);
    assert.ok(curatorMotion.copyOpacityAfterExpansion >= 0.95, `${name} curator name must appear after the badge opens`);
    const curatorLayout = await evaluate(client, `(() => {
      const scene = document.getElementById('motionSceneVerification');
      scene.dataset.motionState = 'final';
      const stage = scene.getBoundingClientRect();
      const profile = scene.querySelector('.curator-profile');
      const profileRect = profile?.getBoundingClientRect();
      const glass = scene.querySelector('.curator-glass');
      const glassStyle = glass ? getComputedStyle(glass) : null;
      const polaroids = [...scene.querySelectorAll('.curator-polaroid')];
      const tapes = [...scene.querySelectorAll('.polaroid-tape')];
      const likes = [...scene.querySelectorAll('.polaroid-like')];
      return {
        name: scene.querySelector('.curator-glass strong span')?.textContent.trim() ?? '',
        hasFoundingLabel: /FOUNDING/i.test(scene.textContent),
        profileWidthRatio: profileRect ? profileRect.width / stage.width : 1,
        profileAspect: profileRect ? profileRect.width / profileRect.height : 1,
        profileTilted: profile ? getComputedStyle(profile).transform !== 'none' : false,
        glassIsFloating: Boolean(glassStyle)
          && glassStyle.position === 'absolute'
          && glassStyle.backdropFilter !== 'none',
        polaroidCount: polaroids.length,
        tiltedPolaroids: polaroids.filter((card) => getComputedStyle(card).transform !== 'none').length,
        tapeColors: [...new Set(tapes.map((tape) => getComputedStyle(tape).backgroundColor))],
        likes: likes.map((like) => {
          const card = like.closest('.curator-polaroid').getBoundingClientRect();
          const style = getComputedStyle(like);
          return {
            heartColor: getComputedStyle(like.querySelector('.polaroid-heart')).color,
            fontRatio: parseFloat(style.fontSize) / card.width,
          };
        }),
      };
    })()`);
    assert.match(curatorLayout.name, /^서연 큐레이터/);
    assert.equal(curatorLayout.hasFoundingLabel, false, `${name} curator card must not show a founding label`);
    assert.ok(curatorLayout.profileWidthRatio <= 0.42, `${name} curator portrait must stay inside a phone-like frame`);
    assert.ok(
      curatorLayout.profileAspect >= 0.53 && curatorLayout.profileAspect <= 0.6,
      `${name} curator portrait frame must keep an approximately 9:16 phone ratio`,
    );
    assert.equal(curatorLayout.profileTilted, true, `${name} curator portrait frame must feel casually tilted`);
    assert.equal(curatorLayout.glassIsFloating, true, `${name} curator identity must float on frosted glass`);
    assert.equal(curatorLayout.polaroidCount, 3, `${name} curator scene needs three place Polaroids`);
    assert.equal(curatorLayout.tiltedPolaroids, 3, `${name} every place photo must read as a tilted Polaroid`);
    assert.equal(curatorLayout.tapeColors.length, 3, `${name} every Polaroid needs a different tape color`);
    assert.equal(curatorLayout.likes.length, 3, `${name} every Polaroid needs a like count`);
    assert.ok(
      curatorLayout.likes.every((like) => like.heartColor === 'rgb(11, 157, 88)' && like.fontRatio <= 0.13),
      `${name} Polaroid likes must be compact Doripe green: ${JSON.stringify(curatorLayout.likes)}`,
    );
    const routeLayout = await evaluate(client, `(() => {
      const scene = document.getElementById('motionSceneRoute');
      scene.dataset.motionState = 'final';
      const stage = scene.getBoundingClientRect();
      const calculations = [...scene.querySelectorAll('.route-calc-card')];
      const calculationPanel = scene.querySelector('.route-calculations');
      const places = [...scene.querySelectorAll('.route-place-card')];
      const points = [...scene.querySelectorAll('.route-point')];
      const complete = scene.querySelector('.route-complete');
      const boundedElements = [...calculations, ...places, complete].filter(Boolean);
      const isInside = (element) => {
        const rect = element.getBoundingClientRect();
        return rect.left >= stage.left - 1
          && rect.top >= stage.top - 1
          && rect.right <= stage.right + 1
          && rect.bottom <= stage.bottom + 1;
      };
      const isVisible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 && style.display !== 'none' && Number(style.opacity) > 0;
      };
      return {
        calculationCount: calculations.length,
        placeCount: places.length,
        pointCount: points.length,
        completeCount: complete ? 1 : 0,
        completeText: complete?.textContent.trim() ?? '',
        everyElementInsideScene: boundedElements.every(isInside),
        escapedElements: boundedElements.filter((element) => !isInside(element)).map((element) => ({
          className: element.className,
          rect: element.getBoundingClientRect().toJSON(),
        })),
        everyElementVisible: boundedElements.every(isVisible),
        everyImageVisible: places.every((place) => {
          const rect = place.querySelector('img')?.getBoundingClientRect();
          return Boolean(rect) && rect.width > 0 && rect.height > 0;
        }),
        calculationValueLines: calculations.map((card) => {
          const value = card.querySelector('strong');
          const range = document.createRange();
          range.selectNodeContents(value);
          return range.getClientRects().length;
        }),
        calculationWidthRatio: calculationPanel.getBoundingClientRect().width / stage.width,
        calculationLabelRatios: calculations.map((card) => (
          parseFloat(getComputedStyle(card.querySelector('small')).fontSize)
          / parseFloat(getComputedStyle(card.querySelector('strong')).fontSize)
        )),
        placeNameRatios: places.map((place) => (
          parseFloat(getComputedStyle(place.querySelector('strong')).fontSize)
          / parseFloat(getComputedStyle(calculations[0].querySelector('strong')).fontSize)
        )),
        walkingIconVisible: (() => {
          const icon = scene.querySelector('.route-calc-card--walk svg');
          const rect = icon?.getBoundingClientRect();
          return Boolean(rect) && rect.width > 0 && rect.height > 0;
        })(),
      };
    })()`);
    assert.equal(routeLayout.calculationCount, 2, `${name} route scene needs two calculation cards`);
    assert.equal(routeLayout.placeCount, 3, `${name} route scene needs three place cards`);
    assert.equal(routeLayout.pointCount, 3, `${name} route scene needs three route points`);
    assert.equal(routeLayout.completeCount, 1, `${name} route scene needs one completion state`);
    assert.equal(routeLayout.completeText, '✓조건에 맞는 코스 완성');
    assert.equal(routeLayout.everyElementInsideScene, true, `${name} route elements must stay inside the scene: ${JSON.stringify(routeLayout.escapedElements)}`);
    assert.equal(routeLayout.everyElementVisible, true, `${name} route elements must remain visible`);
    assert.equal(routeLayout.everyImageVisible, true, `${name} every route place needs a visible image`);
    assert.ok(
      routeLayout.calculationValueLines.every((lines) => lines === 1),
      `${name} route calculation values must stay on one line: ${JSON.stringify(routeLayout.calculationValueLines)}`,
    );
    assert.ok(routeLayout.calculationWidthRatio >= 0.88, `${name} calculation cards must span the scene width`);
    assert.ok(
      routeLayout.calculationLabelRatios.every((ratio) => ratio >= 0.62),
      `${name} calculation labels must remain close in size to their values: ${JSON.stringify(routeLayout.calculationLabelRatios)}`,
    );
    assert.ok(
      routeLayout.placeNameRatios.every((ratio) => ratio >= 0.62),
      `${name} place names must remain close in size to the calculation value: ${JSON.stringify(routeLayout.placeNameRatios)}`,
    );
    assert.equal(routeLayout.walkingIconVisible, true, `${name} walking metric needs a visible walking-person icon`);
    const replacementLayout = await evaluate(client, `(() => {
      const scene = document.getElementById('motionSceneReplacement');
      scene.dataset.motionState = 'final';
      const stage = scene.getBoundingClientRect();
      const request = scene.querySelector('[data-chat-turn="change-request"]').getBoundingClientRect();
      const response = scene.querySelector('[data-chat-turn="change-response"]').getBoundingClientRect();
      const input = scene.querySelector('.hero-chat-input').getBoundingClientRect();
      return {
        requestTopRatio: (request.top - stage.top) / stage.height,
        responseBottomGap: input.top - response.bottom,
      };
    })()`);
    assert.ok(
      replacementLayout.requestTopRatio >= 0.075,
      `${name} replacement request must keep clear space above it: ${JSON.stringify(replacementLayout)}`,
    );
    assert.ok(
      replacementLayout.responseBottomGap >= 4,
      `${name} replacement response must not collide with the chat input: ${JSON.stringify(replacementLayout)}`,
    );
    const heroLoopState = await evaluate(client, `(() => {
      const hero = document.getElementById('landingMotionHero');
      const terminal = hero.querySelector('[data-motion-terminal]');
      hero.dataset.motionState = 'playing';
      terminal.dispatchEvent(new AnimationEvent('animationend', {
        animationName: terminal.dataset.motionTerminal,
        bubbles: true,
      }));
      return hero.dataset.motionState;
    })()`);
    assert.equal(heroLoopState, "playing", `${name} terminal animation events must not stop the hero loop`);
    const discoveryStartAlignment = await evaluate(client, `(async () => {
      const scene = document.getElementById('motionSceneDiscovery');
      scene.dataset.motionState = 'playing';
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      scene.getAnimations({ subtree: true }).forEach((animation) => {
        animation.pause();
        animation.currentTime = 2960;
      });
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const source = scene.querySelector('.feed-tile--selected').getBoundingClientRect();
      const movingPhoto = scene.querySelector('.discovery-flying-photo');
      if (!movingPhoto) return { missingMovingPhoto: true };
      const detail = movingPhoto.getBoundingClientRect();
      const startMatrix = new DOMMatrixReadOnly(getComputedStyle(movingPhoto).transform);
      const startScaleDifference = Math.abs(
        Math.hypot(startMatrix.a, startMatrix.b) - Math.hypot(startMatrix.c, startMatrix.d)
      );
      const detailCopyOpacity = Number(getComputedStyle(scene.querySelector('.discovery-detail-card > div')).opacity);
      const feedShell = scene.querySelector('.discovery-feed-shell').getBoundingClientRect();
      const feedImages = [...scene.querySelectorAll('.discovery-masonry img')];
      const placeNameFont = parseFloat(getComputedStyle(scene.querySelector('.discovery-detail-card strong')).fontSize);
      const suitabilityFont = parseFloat(getComputedStyle(scene.querySelector('.discovery-detail-card > em')).fontSize);
      scene.getAnimations({ subtree: true }).forEach((animation) => { animation.currentTime = 3515; });
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const midpointMatrix = new DOMMatrixReadOnly(getComputedStyle(movingPhoto).transform);
      const midpointScaleDifference = Math.abs(
        Math.hypot(midpointMatrix.a, midpointMatrix.b) - Math.hypot(midpointMatrix.c, midpointMatrix.d)
      );
      const round = (value) => Math.round(value * 100) / 100;
      return {
        missingMovingPhoto: false,
        hasTopChrome: Boolean(scene.querySelector('.feed-heading')),
        feedImagesReady: feedImages.length === 7 && feedImages.every((image) => image.loading === 'eager' && image.complete && image.naturalWidth > 0),
        feedAspect: round(feedShell.width / feedShell.height),
        placeNameFont,
        suitabilityFont,
        startScaleDifference: Math.round(startScaleDifference * 10000) / 10000,
        midpointScaleDifference: Math.round(midpointScaleDifference * 10000) / 10000,
        source: { left: round(source.left), top: round(source.top), width: round(source.width), height: round(source.height) },
        detail: { left: round(detail.left), top: round(detail.top), width: round(detail.width), height: round(detail.height) },
        detailCopyOpacity,
        delta: {
          left: round(detail.left - source.left),
          top: round(detail.top - source.top),
          width: round(detail.width - source.width),
          height: round(detail.height - source.height),
        },
      };
    })()`);
    assert.equal(
      discoveryStartAlignment.missingMovingPhoto,
      false,
      `${name} discovery must enlarge only the selected photo`,
    );
    for (const dimension of ["left", "top", "width", "height"]) {
      assert.ok(
        Math.abs(discoveryStartAlignment.delta[dimension]) <= 12,
        `${name} discovery expansion starts away from the selected photo (${dimension}: ${JSON.stringify(discoveryStartAlignment)})`,
      );
    }
    assert.equal(
      discoveryStartAlignment.detailCopyOpacity,
      0,
      `${name} discovery details must wait until the photo finishes expanding`,
    );
    assert.equal(discoveryStartAlignment.hasTopChrome, false, `${name} discovery must devote the top space to photos`);
    assert.equal(discoveryStartAlignment.feedImagesReady, true, `${name} discovery feed photos must be ready before animation`);
    assert.ok(discoveryStartAlignment.feedAspect <= 0.52, `${name} discovery feed must read as a phone frame`);
    assert.ok(
      discoveryStartAlignment.suitabilityFont >= discoveryStartAlignment.placeNameFont * 0.75,
      `${name} suitability badge must be nearly as prominent as the place name`,
    );
    assert.ok(
      discoveryStartAlignment.startScaleDifference <= 0.01
        && discoveryStartAlignment.midpointScaleDifference <= 0.01,
      `${name} discovery photo must not stretch while expanding (${JSON.stringify(discoveryStartAlignment)})`,
    );
    const report = await evaluate(client, `(() => {
      document.querySelectorAll('[data-motion-scene]').forEach((scene) => { scene.dataset.motionState = 'final'; });
      const round = (value) => Math.round(value * 100) / 100;
      const scenes = ${JSON.stringify(SCENES)}.map((id) => {
        const scene = document.getElementById(id);
        const box = scene.getBoundingClientRect();
        const named = [...scene.querySelectorAll('[data-motion-layer]')];
        return {
          id,
          box: { left: round(box.left), right: round(box.right), width: round(box.width) },
          scrollWidth: scene.scrollWidth,
          clientWidth: scene.clientWidth,
          escaped: named.filter((node) => {
            const rect = node.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) return false;
            return rect.left < box.left - 2 || rect.right > box.right + 2;
          }).map((node) => node.className),
          wide: [...scene.querySelectorAll('*')].filter((node) => {
            const rect = node.getBoundingClientRect();
            return rect.width > 0 && (rect.left < box.left - 2 || rect.right > box.right + 2);
          }).slice(0, 8).map((node) => ({ className: node.className?.baseVal ?? node.className, tag: node.tagName })),
          brokenImages: [...scene.querySelectorAll('img')].filter((image) => !image.complete || image.naturalWidth === 0).length,
        };
      });
      const lineCount = (selector) => {
        const element = document.querySelector(selector);
        const range = document.createRange();
        range.selectNodeContents(element);
        return new Set([...range.getClientRects()]
          .filter((rect) => rect.width > 1 && rect.height > 1)
          .map((rect) => Math.round(rect.top)))
          .size;
      };
      const visibleTextOverflow = [...document.querySelectorAll(
        'h1, h2, .hero-sub, .section-copy > p, #finalCtaSection p'
      )]
        .filter((element) => element.scrollWidth > element.clientWidth + 1)
        .map((element) => ({
          className: element.className,
          clientWidth: element.clientWidth,
          scrollWidth: element.scrollWidth,
          text: element.textContent.trim(),
        }));
      const requiredBoxes = ${JSON.stringify(REQUIRED_VISIBLE_SELECTORS)}.flatMap((selector) =>
        [...document.querySelectorAll(selector)].map((element) => {
          const box = element.getBoundingClientRect();
          return { selector, width: round(box.width), height: round(box.height) };
        }),
      );
      const overflow = {
        viewport: document.documentElement.clientWidth,
        scroll: document.documentElement.scrollWidth,
      };
      return {
        width: innerWidth,
        name: ${JSON.stringify(name)},
        overflow,
        requiredBoxes,
        scenes,
        typography: {
          heroTitleLines: lineCount('h1'),
          finalTitleLines: lineCount('#finalCtaSection h2'),
          headings: [...document.querySelectorAll('h1, .product-section h2, #finalCtaSection h2')]
            .map((element) => ({ text: element.textContent.trim(), lines: lineCount(element === document.querySelector('h1') ? 'h1' : '#' + element.closest('section').id + ' h2') })),
          visibleTextOverflow,
        },
      };
    })()`);

    assert.ok(
      report.overflow.scroll <= report.overflow.viewport + 1,
      `${name} has horizontal overflow (${report.overflow.scroll}/${report.overflow.viewport})`,
    );
    for (const selector of REQUIRED_VISIBLE_SELECTORS) {
      const boxes = report.requiredBoxes.filter((box) => box.selector === selector);
      assert.ok(boxes.length > 0, `${selector} is missing at ${name}`);
      for (const box of boxes) {
        assert.ok(box.width > 0 && box.height > 0, `${selector} has a zero-sized box at ${name}`);
      }
    }
    for (const heading of report.typography.headings) {
      assert.ok(
        heading.lines <= 2,
        `${name} heading wraps to ${heading.lines} lines: ${heading.text}`,
      );
    }
    if (width <= 390) {
      assert.ok(
        report.typography.heroTitleLines <= 2,
        `hero title wraps to ${report.typography.heroTitleLines} lines at ${width}px`,
      );
      assert.ok(
        report.typography.finalTitleLines <= 3,
        `final title wraps to ${report.typography.finalTitleLines} lines at ${width}px`,
      );
      assert.deepEqual(
        report.typography.visibleTextOverflow,
        [],
        `visible copy overflows at ${width}px`,
      );
    }
    for (const scene of report.scenes) {
      assert.ok(scene.clientWidth > 0, `${scene.id} collapsed at ${width}px`);
      assert.ok(
        scene.scrollWidth <= scene.clientWidth + 2,
        `${scene.id} overflows internally at ${width}px (${scene.scrollWidth}/${scene.clientWidth}; ${JSON.stringify(scene.wide)})`,
      );
      assert.deepEqual(scene.escaped, [], `${scene.id} has escaped layers at ${width}px`);
      assert.equal(scene.brokenImages, 0, `${scene.id} has broken images at ${width}px`);
    }
    reports.push(report);
  }

  console.log(JSON.stringify({ browser: basename(executable), viewports: reports }, null, 2));
} finally {
  client?.close();
  browser.kill("SIGTERM");
  await close(preview);
  await rm(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
