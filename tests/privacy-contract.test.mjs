import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const privacy = await readFile(new URL("../public/home/privacy.html", import.meta.url), "utf8");

test("privacy policy matches the current interview data flow", () => {
  for (const required of [
    "휴대폰 번호",
    "13개 자유답변",
    "주 활동 지역",
    "필수 동의 후 자동 생성",
    "수집일부터 2년",
    "출시 관련 안내 종료 후 30일",
  ]) assert.match(privacy, new RegExp(required));
});

test("privacy policy discloses every active processor", () => {
  for (const processor of ["Vercel Inc.", "Supabase Inc.", "Tally BV"]) {
    assert.match(privacy, new RegExp(processor.replace(".", "\\.")));
  }
});

test("privacy policy runs no third-party JavaScript", () => {
  assert.doesNotMatch(privacy, /<script\b/i);
  assert.doesNotMatch(privacy, /cdn\.tailwindcss\.com/i);
  assert.match(privacy, /https:\/\/doripe\.kr\/privacy/);
});
