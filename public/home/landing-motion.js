export function resolveSceneState({ visible, reducedMotion, completed = false }) {
  if (reducedMotion || completed) return "final";
  return visible ? "playing" : "paused";
}

export function applySceneState(element, state) {
  element.dataset.motionState = state;
}

export function syncDiscoveryExpansion(scene) {
  const source = scene?.querySelector?.(".feed-tile--selected");
  const target = scene?.querySelector?.(".discovery-detail-card");
  const movingPhoto = scene?.querySelector?.(".discovery-flying-photo");
  const stage = scene?.querySelector?.(".discovery-stage");
  if (!source || !target || !movingPhoto || !stage) return false;

  const sourceRect = source.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const stageRect = stage.getBoundingClientRect();
  if (!targetRect.width || !targetRect.height) return false;

  movingPhoto.style.setProperty("--discovery-start-left", `${sourceRect.left - stageRect.left}px`);
  movingPhoto.style.setProperty("--discovery-start-top", `${sourceRect.top - stageRect.top}px`);
  movingPhoto.style.setProperty("--discovery-start-width", `${sourceRect.width}px`);
  movingPhoto.style.setProperty("--discovery-start-height", `${sourceRect.height}px`);
  movingPhoto.style.setProperty("--discovery-end-left", `${targetRect.left - stageRect.left}px`);
  movingPhoto.style.setProperty("--discovery-end-top", `${targetRect.top - stageRect.top}px`);
  movingPhoto.style.setProperty("--discovery-end-width", `${targetRect.width}px`);
  movingPhoto.style.setProperty("--discovery-end-height", `${targetRect.height}px`);
  return true;
}

function markImageMissing(image) {
  image.closest("figure, article, div")?.classList.add("is-media-missing");
  image.classList.add("is-media-missing__image");
}

export function initLandingMotion(documentRef = document, windowRef = window) {
  const scenes = [...documentRef.querySelectorAll("[data-motion-scene]")];
  const images = [...documentRef.querySelectorAll("[data-motion-scene] img")];
  const discoveryScene = documentRef.getElementById?.("motionSceneDiscovery");
  const visibility = new Map(scenes.map((scene) => [scene, false]));
  const completed = new Map(scenes.map((scene) => [scene, false]));
  const media = windowRef.matchMedia("(prefers-reduced-motion: reduce)");
  const imageErrorHandlers = new Map();
  const animationEndHandlers = new Map();
  const supportsIntersectionObserver = typeof windowRef.IntersectionObserver === "function";
  let resizeFrame = null;

  syncDiscoveryExpansion(discoveryScene);

  const handleResize = () => {
    if (!discoveryScene) return;
    windowRef.cancelAnimationFrame?.(resizeFrame);
    const update = () => {
      const previousState = discoveryScene.dataset.motionState;
      applySceneState(discoveryScene, "final");
      syncDiscoveryExpansion(discoveryScene);
      applySceneState(discoveryScene, previousState);
      resizeFrame = null;
    };
    resizeFrame = windowRef.requestAnimationFrame?.(update) ?? null;
    if (resizeFrame === null) update();
  };

  const updateAll = () => {
    scenes.forEach((scene) => {
      if (!supportsIntersectionObserver) {
        applySceneState(scene, "final");
        return;
      }
      applySceneState(scene, resolveSceneState({
        visible: visibility.get(scene),
        reducedMotion: media.matches,
        completed: completed.get(scene),
      }));
    });
  };

  const observer = supportsIntersectionObserver
    ? new windowRef.IntersectionObserver((entries) => {
        for (const entry of entries) {
          visibility.set(entry.target, entry.isIntersecting);
          applySceneState(entry.target, resolveSceneState({
            visible: entry.isIntersecting,
            reducedMotion: media.matches,
            completed: completed.get(entry.target),
          }));
        }
      }, { threshold: 0.2 })
    : null;

  scenes.forEach((scene) => {
    if (!observer) {
      applySceneState(scene, "final");
      return;
    }
    applySceneState(scene, resolveSceneState({
      visible: visibility.get(scene),
      reducedMotion: media.matches,
      completed: completed.get(scene),
    }));
    observer.observe(scene);
  });
  scenes.forEach((scene) => {
    const terminal = scene.querySelector?.("[data-motion-terminal]");
    const handleAnimationEnd = (event) => {
      if (event.target !== terminal || event.animationName !== terminal.dataset.motionTerminal) return;
      if (completed.get(scene)) return;
      completed.set(scene, true);
      applySceneState(scene, "final");
    };
    animationEndHandlers.set(scene, handleAnimationEnd);
    scene.addEventListener?.("animationend", handleAnimationEnd);
  });
  images.forEach((image) => {
    const handleError = () => markImageMissing(image);
    imageErrorHandlers.set(image, handleError);
    image.addEventListener("error", handleError);
    if (image.complete && image.naturalWidth === 0) handleError();
  });
  media.addEventListener?.("change", updateAll);
  windowRef.addEventListener?.("resize", handleResize);

  return {
    destroy() {
      observer?.disconnect();
      media.removeEventListener?.("change", updateAll);
      windowRef.removeEventListener?.("resize", handleResize);
      if (resizeFrame !== null) windowRef.cancelAnimationFrame?.(resizeFrame);
      imageErrorHandlers.forEach((handleError, image) => {
        image.removeEventListener("error", handleError);
      });
      animationEndHandlers.forEach((handleAnimationEnd, scene) => {
        scene.removeEventListener?.("animationend", handleAnimationEnd);
      });
    },
  };
}

if (typeof document !== "undefined" && typeof window !== "undefined") {
  initLandingMotion();
}
