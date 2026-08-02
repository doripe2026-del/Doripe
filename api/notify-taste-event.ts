import type { VercelRequest, VercelResponse } from "@vercel/node";
import { retiredEndpoint } from "./_retired.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return retiredEndpoint(req, res);
}
