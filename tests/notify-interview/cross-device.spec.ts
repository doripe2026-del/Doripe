import { expect, test, type Page, type Route } from "@playwright/test";

const profileSteps = [{
  key: "gender",
  prompt: "성별을 알려주세요.",
  options: [["woman", "여성"], ["man", "남성"]],
}];
const questions = [
  { key: "q01", prompt: "일주일에 외출 약속을 몇 번 잡나요?", examples: [] },
  { key: "q02", prompt: "장소는 주로 어디에서 찾나요?", examples: ["지도", "인스타그램", "블로그"] },
];

function progress(
  nextStep: Record<string, unknown>,
  answers: Array<Record<string, string>> = [],
  profile: Record<string, string> = {},
  consentedAt: string | null = "2026-08-01T00:00:00.000Z",
) {
  return {
    session: { id: "11111111-1111-4111-8111-111111111111", status: "started", consentedAt },
    nextStep,
    profileSteps,
    questions,
    answers,
    profile,
    interviewVersion: "2026-07-27-v1",
  };
}

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

async function mockInterview(page: Page, gates: { start?: Promise<void>; answer?: Promise<void> } = {}) {
  const savedProfile: Record<string, string> = {};
  const savedAnswers: Array<Record<string, string>> = [];
  await page.route("**/api/interview/**", async (route) => {
    const action = new URL(route.request().url()).pathname.split("/").at(-1);
    if (action === "events") return route.fulfill({ status: 204, body: "" });
    if (action === "start") {
      await gates.start;
      return fulfillJson(route, progress({ kind: "consent" }, [], savedProfile, null));
    }
    if (action === "consent") return fulfillJson(route, progress({ kind: "profile", key: "gender" }, [], savedProfile));
    if (action === "profile") {
      const request = route.request().postDataJSON();
      savedProfile[request.key] = request.value;
      return fulfillJson(route, progress({ kind: "question", key: "q01", index: 0 }, [], savedProfile));
    }
    if (action === "answer") {
      await gates.answer;
      const request = route.request().postDataJSON();
      if (request.questionKey === "q01") {
        savedAnswers.splice(0, savedAnswers.length, { questionKey: "q01", answer: request.answer });
        return fulfillJson(route, progress(
          { kind: "question", key: "q02", index: 1 },
          savedAnswers,
          savedProfile,
        ));
      }
      savedAnswers.splice(0, savedAnswers.length,
        { questionKey: "q01", answer: "주 2회 정도" },
        { questionKey: "q02", answer: request.answer },
      );
      return fulfillJson(route, progress(
        { kind: "contact" },
        savedAnswers,
        savedProfile,
      ));
    }
    if (action === "complete") return fulfillJson(route, progress({ kind: "complete" }, savedAnswers, savedProfile));
    return fulfillJson(route, { error: { message: "unexpected action" } }, 404);
  });
}

function deferred() {
  let release = () => {};
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
}

async function expectNoViewportOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    clientHeight: document.documentElement.clientHeight,
    bodyHeight: document.body.getBoundingClientRect().height,
    wideElements: [...document.querySelectorAll("body *")]
      .map((element) => ({
        name: `${element.tagName.toLowerCase()}.${element.className || ""}`,
        hidden: (element as HTMLElement).hidden,
        rect: element.getBoundingClientRect().toJSON(),
      }))
      .filter(({ hidden, rect }) => !hidden && (rect.width > document.documentElement.clientWidth + 1 || rect.right > document.documentElement.clientWidth + 1))
      .slice(0, 12),
  }));
  expect(dimensions.scrollWidth, JSON.stringify(dimensions.wideElements)).toBeLessThanOrEqual(dimensions.clientWidth + 1);
  expect(dimensions.bodyHeight).toBeLessThanOrEqual(dimensions.clientHeight + 1);
}

test("the deep interview completes inside one responsive Doripe chat", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await mockInterview(page);
  await page.goto("/notify", { waitUntil: "networkidle" });

  const consentScreen = page.locator('[data-screen="consent"]');
  await expect(consentScreen).toBeVisible();
  await expect(page.locator(".conversation-header")).toBeVisible();
  await expect(page.locator(".conversation-status")).toContainText("온라인");
  await expect(consentScreen.locator('.message--intro')).toContainText(/당신의 외출 경험을\s*솔직하게 들려주세요/);
  await expect(consentScreen.locator('.message--intro')).toContainText("👋");
  await expect(consentScreen.locator('.message--intro')).toContainText("🙂");
  await expect(consentScreen.locator(".chat-action-card")).toHaveCount(0);
  await expectNoViewportOverflow(page);

  await page.locator("#interview-consent").check();
  await page.locator("#consent-submit").click();
  await expect(page.locator('[data-screen="profile"]')).toBeVisible();
  await page.locator(".profile-option").first().click();

  const questionScreen = page.locator('[data-screen="question"]');
  await expect(questionScreen).toBeVisible();
  await expect(page.locator("#question-progress-text")).toHaveText("1 / 13");
  await expect(questionScreen.locator(".message--user")).toHaveText([
    "개인정보 수집·이용에 동의했습니다 🙂",
    "여성",
  ]);
  await expect(questionScreen.locator(".message--doripe")).toContainText([
    "안녕하세요! Doripe입니다 👋",
    "성별을 알려주세요.",
    "일주일에 외출 약속을 몇 번 잡나요?",
  ]);
  await page.locator("#answer-input").fill("주 2회 정도");
  await page.locator("#answer-input").press("Enter");
  await expect(page.locator("#question-progress-text")).toHaveText("2 / 13");
  await expect(questionScreen.locator(".message--user")).toHaveText([
    "개인정보 수집·이용에 동의했습니다 🙂",
    "여성",
    "주 2회 정도",
  ]);
  const bubbleAlignment = await page.evaluate(() => {
    const panel = document.querySelector(".interview-panel")!.getBoundingClientRect();
    const activeConversation = document.querySelector('[data-screen="question"]')!;
    const doripe = activeConversation.querySelector(".message--doripe")!.getBoundingClientRect();
    const user = activeConversation.querySelector(".message--user")!.getBoundingClientRect();
    return {
      doripeLeftGap: doripe.left - panel.left,
      doripeRightGap: panel.right - doripe.right,
      userLeftGap: user.left - panel.left,
      userRightGap: panel.right - user.right,
    };
  });
  expect(bubbleAlignment.doripeLeftGap).toBeLessThan(bubbleAlignment.doripeRightGap);
  expect(bubbleAlignment.userRightGap).toBeLessThan(bubbleAlignment.userLeftGap);

  await page.locator("#answer-input").fill("인스타그램이랑 지도");
  await page.locator("#answer-send").click();
  const contactScreen = page.locator('[data-screen="contact"]');
  await expect(contactScreen).toBeVisible();
  await expect(contactScreen.locator(".message--doripe").last()).toContainText("번호를 알려주세요 🙂");
  await expect(contactScreen.locator(".message--user")).toHaveText([
    "개인정보 수집·이용에 동의했습니다 🙂",
    "여성",
    "주 2회 정도",
    "인스타그램이랑 지도",
  ]);
  const contactScroll = await contactScreen.locator(".chat-thread").evaluate((thread) => {
    const screen = thread.closest('[data-screen="contact"]')!.getBoundingClientRect();
    const threadRect = thread.getBoundingClientRect();
    const form = thread.querySelector("#contact-form")!.getBoundingClientRect();
    return {
      top: thread.scrollTop,
      max: thread.scrollHeight - thread.clientHeight,
      screenHeight: screen.height,
      threadHeight: threadRect.height,
      threadBottom: threadRect.bottom,
      formBottom: form.bottom,
    };
  });
  expect(contactScroll.threadHeight).toBeLessThanOrEqual(contactScroll.screenHeight + 1);
  expect(contactScroll.max - contactScroll.top).toBeLessThanOrEqual(2);
  expect(contactScroll.formBottom).toBeLessThanOrEqual(contactScroll.threadBottom + 1);
  await page.locator("#phone-input").fill("01012345678");
  await page.locator("#launch-consent").check();
  await page.locator("#contact-submit").click();
  await expect(page.locator('[data-screen="complete"]')).toBeVisible();
  await expect(page.locator(".message--complete")).toContainText("소중한 답변 고마워요 🙂");
  await expectNoViewportOverflow(page);
  expect(pageErrors).toEqual([]);
});

test("a Doripe typing bubble is visible while the interview is loading", async ({ page }) => {
  const start = deferred();
  await mockInterview(page, { start: start.promise });

  await page.goto("/notify", { waitUntil: "domcontentloaded" });
  const initialLoader = page.locator("[data-loading-screen]");
  await expect(initialLoader).toBeVisible();
  await expect(initialLoader.locator(".typing-dot")).toHaveCount(3);
  await expect(initialLoader.locator(".typing-indicator")).toHaveCSS("animation-name", /typing/);

  start.release();
  await expect(page.locator('[data-screen="consent"]')).toBeVisible();
  await expect(initialLoader).toBeHidden();
});

test("the current conversation stays visible with typing dots while an answer is saved", async ({ page }) => {
  const answer = deferred();
  await mockInterview(page, { answer: answer.promise });
  await page.goto("/notify", { waitUntil: "networkidle" });
  await page.locator("#interview-consent").check();
  await page.locator("#consent-submit").click();
  await page.locator(".profile-option").first().click();

  await page.locator("#answer-input").fill("주 2회 정도");
  await page.locator("#answer-input").press("Enter");
  await expect(page.locator('[data-chat-thread] .message--user').last()).toHaveText("주 2회 정도");
  await expect(page.locator('[data-chat-thread] [data-transition-typing]')).toBeVisible();
  await expect(page.locator('[data-chat-thread] [data-transition-typing] .typing-dot')).toHaveCount(3);

  answer.release();
  await expect(page.locator("#question-progress-text")).toHaveText("2 / 13");
  await expect(page.locator('[data-chat-thread] [data-transition-typing]')).toHaveCount(0);
});
