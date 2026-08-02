import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  createNotifySupabaseClient,
  toPublicResult,
  type NotifyTasteResultRow,
} from "../src/notify/notify-taste.js";
import { retiredEndpoint } from "./_retired.js";

const SHARE_SLUG_RE = /^nt_[a-zA-Z0-9_-]{8,32}$/;
const RESULT_COLUMNS_BASE = "id,email,choices,character_key,character_name,share_slug,referrer_share_slug,compatibility_score,compatibility_summary,created_at";
const RESULT_COLUMNS_WITH_EMAIL_KEY = `id,email,email_key,choices,character_key,character_name,share_slug,referrer_share_slug,compatibility_score,compatibility_summary,created_at`;

function getSingleQueryValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function isEmailKeySchemaNotReady(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "PGRST204" ||
    error.code === "42P10" ||
    message.includes("email_key") ||
    message.includes("on conflict") ||
    message.includes("schema cache") ||
    message.includes("unique or exclusion constraint")
  );
}

async function readResultBySlug(shareSlug: string) {
  const supabase = createNotifySupabaseClient();
  const { data, error } = await supabase
    .from("notify_taste_results")
    .select(RESULT_COLUMNS_WITH_EMAIL_KEY)
    .eq("share_slug", shareSlug)
    .maybeSingle();

  if (!error) return data as NotifyTasteResultRow | null;
  if (!isEmailKeySchemaNotReady(error)) throw error;

  const fallback = await supabase
    .from("notify_taste_results")
    .select(RESULT_COLUMNS_BASE)
    .eq("share_slug", shareSlug)
    .maybeSingle();

  if (fallback.error) throw fallback.error;
  return fallback.data as NotifyTasteResultRow | null;
}

async function handleGet(req: VercelRequest, res: VercelResponse) {
  const shareSlug = getSingleQueryValue(req.query.shareSlug);
  if (!shareSlug || !SHARE_SLUG_RE.test(shareSlug)) {
    return res.status(400).json({ ok: false, error: "invalid shareSlug" });
  }

  const row = await readResultBySlug(shareSlug);
  if (!row) return res.status(404).json({ ok: false, error: "not found" });

  return res.status(200).json({ ok: true, result: toPublicResult(row) });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");

  try {
    if (req.method === "GET") return await handleGet(req, res);
    if (req.method === "POST") return retiredEndpoint(req, res);
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "method not allowed" });
  } catch (error) {
    console.error("notify-taste API error", error);
    return res.status(500).json({ ok: false, error: "internal server error" });
  }
}
