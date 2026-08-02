import type { VercelRequest, VercelResponse } from "@vercel/node";
import { sql } from "@vercel/postgres";
import { ensureHomepageEventTables, jsonBody, sendJson } from "./_legacy.js";
import { LandingEventSchema } from "../src/analytics/landingEvent.js";

const MAX_BODY_BYTES = 4096;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 120;
const buckets = new Map<string, { count: number; resetAt: number }>();

function clientKey(request: VercelRequest): string {
  const realIp = request.headers["x-real-ip"];
  const forwarded = request.headers["x-forwarded-for"];
  const value = Array.isArray(realIp) ? realIp[0] : realIp
    || (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(",")[0])
    || request.socket.remoteAddress
    || "unknown";
  return value.trim().slice(0, 120);
}

function isRateLimited(request: VercelRequest): boolean {
  const now = Date.now();
  const key = clientKey(request);
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  current.count += 1;
  return current.count > RATE_MAX;
}

export default async function handler(request: VercelRequest, response: VercelResponse) {
  response.setHeader("Cache-Control", "no-store, max-age=0");
  if (request.method !== "POST") {
    response.setHeader("allow", "POST");
    sendJson(response, 405, { ok: false, error: "Method not allowed" });
    return;
  }

  const contentLength = Number(request.headers["content-length"] ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    sendJson(response, 413, { ok: false, error: "Payload too large" });
    return;
  }

  if (isRateLimited(request)) {
    sendJson(response, 429, { ok: false, error: "Too many requests" });
    return;
  }

  try {
    const parsed = LandingEventSchema.safeParse(jsonBody(request));
    if (!parsed.success) {
      sendJson(response, 400, { ok: false, error: "Invalid analytics event" });
      return;
    }

    const event = parsed.data;
    const step = event.type === "section_view" ? event.step : null;
    const campaignCode = event.campaignCode ?? null;

    await ensureHomepageEventTables();
    await sql`
      insert into events (type, route, step, campaign_code, metadata)
      values (${event.type}, ${event.route}, ${step}, ${campaignCode}, ${JSON.stringify(event)}::jsonb)
    `;
    sendJson(response, 200, { ok: true });
  } catch (error) {
    console.error("landing analytics error", error);
    sendJson(response, 500, { ok: false, error: "Internal server error" });
  }
}
