import type { VercelRequest, VercelResponse } from "@vercel/node";

const RETIRED_ENDPOINT_RESPONSE = JSON.stringify({
  ok: false,
  error: "This endpoint is no longer available",
});

export function retiredEndpoint(_request: VercelRequest, response: VercelResponse) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.status(410).send(RETIRED_ENDPOINT_RESPONSE);
}
