import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(`${root}/${path}`, "utf8");
const notify = read("public/home/notify.html");
const notifyScript = read("public/home/notify-interview.js");
const productionNotify = read("public/notify/index.html");
const vercelConfig = JSON.parse(read("vercel.json"));

test("notify is the thirteen-question deep interview in a Doripe chat", () => {
  assert.match(notify, /data-notify-experience="interview"/);
  assert.match(notify, /id="question-progress-text">1 \/ 13/);
  assert.match(notify, /class="message message--doripe"/);
  assert.match(notify, /data-chat-thread/);
  assert.match(notify, /class="composer"/);

  for (const screen of ["consent", "profile", "question", "contact", "complete"]) {
    assert.match(notify, new RegExp(`data-screen="${screen}"`));
  }
  for (const control of [
    "interview-consent",
    "age-confirmation-14-plus",
    "consent-submit",
    "answer-form",
    "answer-input",
    "answer-send",
    "phone-input",
    "launch-consent",
    "followup-consent",
    "contact-submit",
  ]) {
    assert.match(notify, new RegExp(`id="${control}"`));
  }

  assert.doesNotMatch(notify, /notifyRounds|notify-taste|장소 취향 궁합/);
});

test("notify requires a separate fourteen-or-older confirmation", () => {
  assert.match(notify, /만 14세 이상입니다/);
  assert.match(notifyScript, /ageConfirmed14Plus: true/);
  assert.match(notifyScript, /!ageConfirmationCheckbox\.checked/);
});

test("notify uses its dedicated chat assets and keeps a deployable mirror", () => {
  const assets = [
    "public/home/notify-interview.css",
    "public/home/notify-interview.js",
    "public/home/notify-interview-api.js",
    "public/home/notify-interview-analytics.js",
  ];
  for (const asset of assets) assert.ok(existsSync(`${root}/${asset}`), `missing ${asset}`);
  assert.match(notify, /href="\/home\/notify-interview\.css"/);
  assert.match(notify, /src="\/home\/notify-interview\.js"/);
  assert.equal(productionNotify, notify);
});

test("notify requests launch consent without offering lifetime-free access", () => {
  assert.match(notify, /Doripe 출시 알림 수신에 동의합니다/);
  assert.match(notify, /출시되면 가장 먼저 알려드릴게요/);
  assert.doesNotMatch(notify, /평생 무료/);
});

test("notify keeps free-text drafts only in the current browser tab", () => {
  assert.match(notifyScript, /sessionStorage\.getItem\(DRAFT_KEY\)/);
  assert.match(notifyScript, /sessionStorage\.setItem\(DRAFT_KEY/);
  assert.match(notifyScript, /sessionStorage\.removeItem\(DRAFT_KEY\)/);
  assert.doesNotMatch(notifyScript, /localStorage\.(?:getItem|setItem|removeItem)\(DRAFT_KEY/);
});

test("interview requests stay on doripe.kr and proxy to the existing interview service", () => {
  const rewrites = new Map(vercelConfig.rewrites.map((route) => [route.source, route.destination]));
  for (const action of ["start", "consent", "profile", "answer", "complete", "events"]) {
    assert.equal(
      rewrites.get(`/api/interview/${action}`),
      `https://doripe-outing-pretotype.vercel.app/api/interview/${action}`,
    );
  }
});

test("landing headers keep only Doripe and the notify call to action", () => {
  const pages = [
    "public/home/index.html",
    "public/business/index.html",
    "public/company/index.html",
  ];

  for (const page of pages) {
    const html = read(page);
    const header = html.match(/<header[\s\S]*?<\/header>/)?.[0] ?? "";
    assert.match(header, />Doripe/);
    assert.match(header, />\s*알림\s*신청\s*</);
    assert.doesNotMatch(header, /<nav class="nav-links"/);
    assert.doesNotMatch(header, />Home</);
    assert.doesNotMatch(header, />Business</);
    assert.doesNotMatch(header, />Company</);
  }
});

test("notify clean URL resolves through the clean destination and always revalidates", () => {
  const rewrite = vercelConfig.rewrites.find(({ source }) => source === "/notify");
  assert.deepEqual(rewrite, { source: "/notify", destination: "/home/notify" });

  const cacheRule = vercelConfig.headers.find(({ source }) => source === "/notify");
  assert.ok(cacheRule, "notify must have an explicit cache rule");
  assert.deepEqual(cacheRule.headers, [
    { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
  ]);
});
