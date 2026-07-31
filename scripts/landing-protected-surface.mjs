const EXPECTED_COPY = new Map(Object.entries({
  "hero-proof-score": "3,000+",
  "hero-proof": "큐레이터가 엄선한 장소",
  "hero-title": "내 취향에 꼭 맞는 외출 코스를 짜주는 AI",
  "hero-sub": "분위기와 상황만 알려주세요. 취향·예산·동선에 맞춰 코스를 짜드려요.",
  "hero-chip-ad": "취향 맞춤",
  "hero-chip-swap": "큐레이터 엄선",
  "hero-chip-route": "예산과 동선 반영",
  "discover-kicker": "취향 발견",
  "discover-title": "내 취향에 맞는 장소, 왜 찾기 어려울까요?",
  "discover-text": "끌리는 사진을 고르면, Doripe가 당신의 취향을 정확히 읽고 정말 가고 싶은 장소만 보여드려요.",
  "verify-kicker": "큐레이터 엄선",
  "verify-title": "광고에서 보던 뻔한 장소는 그만.",
  "verify-text": "큐레이터가 엄선한 다양한 장소 안에서, Doripe가 당신의 취향에 맞게 새롭게 조합해요.",
  "route-kicker": "코스 완성",
  "route-title": "예산도, 이동거리도 한 번에 맞춰서.",
  "route-text": "가격과 동선을 함께 고려해, 부담 없이 자연스럽게 이어지는 하루를 만들어드려요.",
  "swap-kicker": "한 곳만 변경",
  "swap-title": "별로인 곳만 쏙 바꾸세요.",
  "swap-text": "코스는 그대로 두고, 마음에 들지 않는 장소만 다시 추천받을 수 있어요.",
  "final-title": "약속만 잡으세요.",
  "final-sub": "어디부터 갈지는 Doripe가 완성해드릴게요.",
}));

const EXPECTED_NOTIFY_CTAS = [
  { href: "/notify", text: "알림 신청" },
  { href: "/notify", text: "알림 신청" },
  { href: "/notify", text: "알림 신청" },
  { href: "/notify", text: "알림 신청" },
];

function decodeEntities(value) {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

function normalizeText(markup) {
  return decodeEntities(
    markup
      .replace(/<script\b[\s\S]*?<\/script>/gi, "")
      .replace(/<style\b[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, ""),
  ).replace(/\s+/g, " ").trim();
}

function attribute(attributes, name) {
  return attributes.match(new RegExp(`\\b${name}="([^"]*)"`, "i"))?.[1] ?? null;
}

export function extractProtectedLandingSurface(html) {
  const copyBlocks = [];
  const copyPattern = /<([a-z][a-z0-9-]*)\b([^>]*\bdata-protected-copy="([^"]+)"[^>]*)>([\s\S]*?)<\/\1>/gi;
  for (const match of html.matchAll(copyPattern)) {
    copyBlocks.push({ id: match[3], text: normalizeText(match[4]) });
  }

  const notifyCtas = [];
  const ctaPattern = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(ctaPattern)) {
    const href = attribute(match[1], "href");
    if (href !== "/notify") continue;
    notifyCtas.push({
      href,
      text: normalizeText(match[2]),
    });
  }

  return { copyBlocks, notifyCtas };
}

export function assertProtectedLandingSurface(html) {
  const surface = extractProtectedLandingSurface(html);
  const actualCopy = new Map();
  for (const block of surface.copyBlocks) {
    if (actualCopy.has(block.id)) {
      throw new Error(`Protected landing copy has duplicate id: ${block.id}`);
    }
    actualCopy.set(block.id, block.text);
  }

  if (actualCopy.size !== EXPECTED_COPY.size) {
    throw new Error(`Protected landing copy count changed: expected ${EXPECTED_COPY.size}, received ${actualCopy.size}`);
  }
  for (const [id, expected] of EXPECTED_COPY) {
    const actual = actualCopy.get(id);
    if (actual !== expected) {
      throw new Error(`Protected landing copy changed at ${id}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
    }
  }

  if (surface.notifyCtas.length !== EXPECTED_NOTIFY_CTAS.length) {
    throw new Error(`Notify CTA count changed: expected ${EXPECTED_NOTIFY_CTAS.length}, received ${surface.notifyCtas.length}`);
  }
  for (let index = 0; index < EXPECTED_NOTIFY_CTAS.length; index += 1) {
    const expected = EXPECTED_NOTIFY_CTAS[index];
    const actual = surface.notifyCtas[index];
    if (actual.href !== expected.href || actual.text !== expected.text) {
      throw new Error(`Notify CTA changed at index ${index}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
    }
  }

  return surface;
}
