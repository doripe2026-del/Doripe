import assert from "node:assert/strict";
import test from "node:test";
import { LandingEventSchema } from "../src/analytics/landingEvent.ts";

test("landing analytics accepts only the documented event shapes", () => {
  assert.equal(LandingEventSchema.safeParse({ type: "page_view", route: "/" }).success, true);
  assert.equal(LandingEventSchema.safeParse({ type: "cta_click", route: "/", ctaLocation: "hero" }).success, true);
  assert.equal(LandingEventSchema.safeParse({ type: "section_view", route: "/", section: "route", step: 3 }).success, true);
});

test("landing analytics rejects arbitrary metadata and personal data", () => {
  assert.equal(LandingEventSchema.safeParse({ type: "page_view", route: "/", phone: "01012345678" }).success, false);
  assert.equal(LandingEventSchema.safeParse({ type: "anything", route: "/", metadata: { freeform: "value" } }).success, false);
  assert.equal(LandingEventSchema.safeParse({ type: "page_view", route: "https://attacker.example" }).success, false);
});
