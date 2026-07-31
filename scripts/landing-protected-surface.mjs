const EXPECTED_COPY = new Map(Object.entries({
  "hero-proof-score": "3,000+",
  "hero-proof": "사람이 직접 확인한 장소",
  "hero-title": "매번 식당 가고, 카페만 가시나요?",
  "hero-sub": "인스타 감성의 사진과 영상에서 가고 싶은 곳을 고르세요. Doripe가 전시, 산책, 체험까지 주변의 검증된 장소를 연결해 오늘의 코스를 완성해요.",
  "hero-chip-ad": "광고성 장소 제외",
  "hero-chip-swap": "마음에 안 드는 곳만 교체",
  "hero-chip-route": "동선까지 자동 연결",
  "discover-kicker": "DISCOVER",
  "discover-title": "검색어보다, 끌리는 장면부터.",
  "discover-text": "사진과 영상을 넘겨보며 분위기로 장소를 발견하세요.",
  "verify-kicker": "HUMAN CHECKED",
  "verify-title": "AI가 아무 곳이나 고르지 않아요.",
  "verify-text": "사람이 직접 검토한 장소 안에서만 취향에 맞는 후보를 찾습니다.",
  "route-kicker": "BUILD YOUR DAY",
  "route-title": "한 곳을 고르면, 하루가 이어져요.",
  "route-text": "선택한 장소를 기준으로 식당, 전시, 산책, 체험을 이동 동선에 맞게 연결합니다.",
  "swap-kicker": "CHANGE ONE",
  "swap-title": "마음에 안 드는 곳만 바꾸세요.",
  "swap-text": "코스 전체를 다시 만들 필요 없이 한 장소만 바꾸고, Doripe가 그 이유를 기억합니다.",
  "final-title": "끌리는 장소 하나만 고르세요.",
  "final-sub": "나머지 하루는 Doripe가 이어드릴게요.",
}));

const EXPECTED_NOTIFY_CTAS = [
  { href: "/notify", text: "알림신청" },
  { href: "/notify", text: "알림신청" },
  { href: "/notify", text: "알림신청" },
  { href: "/notify", text: "알림신청" },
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
