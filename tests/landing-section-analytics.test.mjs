import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const home = await readFile(new URL("../public/home/index.html", import.meta.url), "utf8");
const inlineScripts = [...home.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
const landingScript = inlineScripts.find((script) => script.includes("CAMPAIGN_CODES"));

test("each product section sends the existing section-view payload once through its own observer", () => {
  assert.ok(landingScript, "landing tracking script is missing");

  const sectionNames = ["discovery", "verification", "route", "replacement", "final"];
  const sectionElements = sectionNames.map((section, index) => ({
    id: `${section}Section`,
    dataset: { sectionView: section, sectionStep: String(index + 1) },
  }));
  const heroSection = { id: "heroSection" };
  const finalCtaSection = sectionElements.at(-1);
  const mobileNotifyBar = { classList: { toggle() {} } };
  const observers = [];
  const requests = [];

  class IntersectionObserver {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      this.targets = [];
      observers.push(this);
    }

    observe(target) {
      this.targets.push(target);
    }
  }

  const document = {
    querySelectorAll(selector) {
      if (selector === "[data-cta-location]") return [];
      if (selector === "[data-section-view]") return sectionElements;
      if (selector === 'a[href="/notify"]') return [];
      return [];
    },
    getElementById(id) {
      return { mobileNotifyBar, heroSection, finalCtaSection }[id] ?? null;
    },
  };

  vm.runInNewContext(landingScript, {
    Blob,
    URLSearchParams,
    document,
    fetch: (url, options) => {
      requests.push({ url, payload: JSON.parse(options.body) });
      return Promise.resolve({ ok: true });
    },
    localStorage: { setItem() {} },
    location: { hash: "", search: "", replace() {} },
    navigator: {},
    window: { IntersectionObserver },
    IntersectionObserver,
  });

  assert.equal(observers.length, 2);
  const mobileObserver = observers.find((observer) => observer.targets.includes(heroSection));
  const sectionObserver = observers.find((observer) => observer.targets.includes(sectionElements[0]));
  assert.ok(mobileObserver);
  assert.ok(sectionObserver);
  assert.notEqual(sectionObserver, mobileObserver);
  assert.deepEqual(sectionObserver.targets, sectionElements);

  const visibleEntries = sectionElements.map((target) => ({ target, isIntersecting: true }));
  sectionObserver.callback(visibleEntries);
  sectionObserver.callback(visibleEntries);

  const sectionPayloads = requests
    .map((request) => request.payload)
    .filter((payload) => payload.type === "section_view");
  assert.deepEqual(
    sectionPayloads,
    sectionNames.map((section, index) => ({
      route: "/",
      type: "section_view",
      section,
      step: index + 1,
    })),
  );
});
