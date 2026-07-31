import test from "node:test";
import assert from "node:assert/strict";
import {
  applySceneState,
  initLandingMotion,
  resolveSceneState,
  syncDiscoveryExpansion,
} from "../public/home/landing-motion.js";

test("applySceneState updates only the scene state attribute", () => {
  const element = { dataset: { motionState: "paused" } };
  applySceneState(element, "playing");
  assert.equal(element.dataset.motionState, "playing");
});

test("discovery expansion uses the selected photo as its exact origin", () => {
  const values = new Map();
  const source = { getBoundingClientRect: () => ({ left: 120, top: 180, width: 140, height: 160 }) };
  const detail = { getBoundingClientRect: () => ({ left: 320, top: 80, width: 350, height: 400 }) };
  const movingPhoto = {
    style: { setProperty: (name, value) => values.set(name, value) },
  };
  const scene = {
    dataset: { motionState: "final" },
    getBoundingClientRect: () => ({ left: 10, top: 20, width: 700, height: 500 }),
    querySelector(selector) {
      if (selector === ".feed-tile--selected") return source;
      if (selector === ".discovery-detail-card") return detail;
      if (selector === ".discovery-flying-photo") return movingPhoto;
      if (selector === ".discovery-stage") return scene;
      return null;
    },
  };

  assert.equal(syncDiscoveryExpansion(scene), true);
  assert.equal(values.get("--discovery-start-left"), "110px");
  assert.equal(values.get("--discovery-start-top"), "160px");
  assert.equal(values.get("--discovery-start-width"), "140px");
  assert.equal(values.get("--discovery-start-height"), "160px");
  assert.equal(values.get("--discovery-end-left"), "310px");
  assert.equal(values.get("--discovery-end-top"), "60px");
  assert.equal(values.get("--discovery-end-width"), "350px");
  assert.equal(values.get("--discovery-end-height"), "400px");
});

test("reduced motion always resolves to the final state", () => {
  assert.equal(resolveSceneState({ visible: true, reducedMotion: true, completed: false }), "final");
  assert.equal(resolveSceneState({ visible: false, reducedMotion: true, completed: false }), "final");
});

test("visible scenes play and offscreen scenes pause", () => {
  assert.equal(resolveSceneState({ visible: true, reducedMotion: false, completed: false }), "playing");
  assert.equal(resolveSceneState({ visible: false, reducedMotion: false, completed: false }), "paused");
});

test("a completed visible scene remains in its final state", () => {
  assert.equal(resolveSceneState({ visible: true, reducedMotion: false, completed: true }), "final");
});

test("only the designated terminal animation completes a visible scene", () => {
  const animationListeners = new Set();
  const terminal = { dataset: { motionTerminal: "replaceOnePlace" } };
  const earlierChild = {};
  let observer;
  const scene = {
    dataset: {},
    querySelector(selector) {
      assert.equal(selector, "[data-motion-terminal]");
      return terminal;
    },
    addEventListener(type, listener) {
      if (type === "animationend") animationListeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "animationend") animationListeners.delete(listener);
    },
  };
  const media = { matches: false, addEventListener() {}, removeEventListener() {} };
  const documentRef = {
    querySelectorAll(selector) {
      if (selector === "[data-motion-scene]") return [scene];
      if (selector === "[data-motion-scene] img") return [];
      return [];
    },
  };
  const windowRef = {
    matchMedia: () => media,
    IntersectionObserver: class {
      constructor(callback) {
        observer = { callback, observe() {}, disconnect() {} };
        return observer;
      }
    },
  };

  const controller = initLandingMotion(documentRef, windowRef);
  observer.callback([{ target: scene, isIntersecting: true }]);
  const handleAnimationEnd = [...animationListeners][0];
  handleAnimationEnd({ target: earlierChild, animationName: "reasonEnter" });
  assert.equal(scene.dataset.motionState, "playing");
  handleAnimationEnd({ target: terminal, animationName: "replaceOnePlace" });
  assert.equal(scene.dataset.motionState, "final");
  controller.destroy();
});

test("missing IntersectionObserver keeps every scene in its useful final state", () => {
  const firstScene = { dataset: { motionState: "paused" } };
  const secondScene = { dataset: { motionState: "paused" } };
  const mediaListeners = new Set();
  const documentRef = {
    querySelectorAll(selector) {
      if (selector === "[data-motion-scene]") return [firstScene, secondScene];
      if (selector === "[data-motion-scene] img") return [];
      assert.fail(`unexpected selector ${selector}`);
    },
  };
  const media = {
    matches: false,
    addEventListener(type, listener) {
      if (type === "change") mediaListeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "change") mediaListeners.delete(listener);
    },
  };
  const windowRef = { matchMedia: () => media };

  let controller;
  assert.doesNotThrow(() => {
    controller = initLandingMotion(documentRef, windowRef);
  });
  assert.equal(firstScene.dataset.motionState, "final");
  assert.equal(secondScene.dataset.motionState, "final");

  assert.doesNotThrow(() => controller.destroy());
  assert.equal(mediaListeners.size, 0);
});

test("ending reduced motion restores each observed scene state", () => {
  const visibleScene = { dataset: {} };
  const offscreenScene = { dataset: {} };
  const listeners = new Set();
  let observer;
  const media = {
    matches: true,
    addEventListener(type, listener) {
      if (type === "change") listeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "change") listeners.delete(listener);
    },
  };
  const documentRef = {
    querySelectorAll(selector) {
      if (selector === "[data-motion-scene]") return [visibleScene, offscreenScene];
      if (selector === "[data-motion-scene] img") return [];
      assert.fail(`unexpected selector ${selector}`);
    },
  };
  const windowRef = {
    matchMedia() {
      return media;
    },
    IntersectionObserver: class {
      constructor(callback) {
        observer = { callback, disconnect() {}, observe() {} };
        return observer;
      }
    },
  };

  initLandingMotion(documentRef, windowRef);
  observer.callback([
    { target: visibleScene, isIntersecting: true },
    { target: offscreenScene, isIntersecting: false },
  ]);

  media.matches = false;
  listeners.forEach((listener) => listener());

  assert.equal(visibleScene.dataset.motionState, "playing");
  assert.equal(offscreenScene.dataset.motionState, "paused");
});

test("a failed image marks only its nearest media shell as missing", () => {
  const scene = { dataset: {} };
  const missingClasses = new Set();
  const failedImageClasses = new Set();
  const healthyImageClasses = new Set();
  const listeners = new Map();
  const mediaShell = { classList: { add: (name) => missingClasses.add(name) } };
  const failedImage = {
    classList: { add: (name) => failedImageClasses.add(name) },
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    closest() {
      return mediaShell;
    },
  };
  const healthyImage = {
    classList: { add: (name) => healthyImageClasses.add(name) },
    addEventListener() {},
    closest() {
      return mediaShell;
    },
  };
  const documentRef = {
    querySelectorAll(selector) {
      if (selector === "[data-motion-scene]") return [scene];
      if (selector === "[data-motion-scene] img") return [failedImage, healthyImage];
      return [];
    },
  };
  const media = { matches: false, addEventListener() {}, removeEventListener() {} };
  const windowRef = {
    matchMedia: () => media,
    IntersectionObserver: class {
      observe() {}
      disconnect() {}
    },
  };

  initLandingMotion(documentRef, windowRef);
  const handleError = listeners.get("error");
  assert.equal(typeof handleError, "function");
  handleError();

  assert(missingClasses.has("is-media-missing"));
  assert(failedImageClasses.has("is-media-missing__image"));
  assert.equal(healthyImageClasses.size, 0);
});

test("an already-complete broken image is marked missing during initialization", () => {
  const scene = { dataset: {} };
  const shellClasses = new Set();
  const imageClasses = new Set();
  const mediaShell = { classList: { add: (name) => shellClasses.add(name) } };
  const brokenImage = {
    complete: true,
    naturalWidth: 0,
    classList: { add: (name) => imageClasses.add(name) },
    addEventListener() {},
    closest() {
      return mediaShell;
    },
  };
  const documentRef = {
    querySelectorAll(selector) {
      if (selector === "[data-motion-scene]") return [scene];
      if (selector === "[data-motion-scene] img") return [brokenImage];
      return [];
    },
  };
  const media = { matches: false, addEventListener() {}, removeEventListener() {} };
  const windowRef = {
    matchMedia: () => media,
    IntersectionObserver: class {
      observe() {}
      disconnect() {}
    },
  };

  initLandingMotion(documentRef, windowRef);

  assert(shellClasses.has("is-media-missing"));
  assert(imageClasses.has("is-media-missing__image"));
});

test("destroy removes controller listeners and disconnects observation", () => {
  const scene = { dataset: {} };
  const imageListeners = new Set();
  const mediaListeners = new Set();
  let disconnected = false;
  const image = {
    addEventListener(type, listener) {
      if (type === "error") imageListeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "error") imageListeners.delete(listener);
    },
  };
  const documentRef = {
    querySelectorAll(selector) {
      if (selector === "[data-motion-scene]") return [scene];
      if (selector === "[data-motion-scene] img") return [image];
      return [];
    },
  };
  const media = {
    matches: false,
    addEventListener(type, listener) {
      if (type === "change") mediaListeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "change") mediaListeners.delete(listener);
    },
  };
  const windowRef = {
    matchMedia: () => media,
    IntersectionObserver: class {
      observe() {}
      disconnect() {
        disconnected = true;
      }
    },
  };

  const controller = initLandingMotion(documentRef, windowRef);
  assert.equal(imageListeners.size, 1);
  assert.equal(mediaListeners.size, 1);

  controller.destroy();

  assert.equal(imageListeners.size, 0);
  assert.equal(mediaListeners.size, 0);
  assert.equal(disconnected, true);
});
