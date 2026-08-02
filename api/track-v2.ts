import type { VercelRequest, VercelResponse } from "@vercel/node";
import { retiredEndpoint } from "./_retired.js";

export default async function handler(request: VercelRequest, response: VercelResponse) {
  return retiredEndpoint(request, response);
}
