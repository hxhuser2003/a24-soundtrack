// In-memory per-IP limiter. Good enough for a local demo; swap for Vercel KV /
// Upstash before going public, since serverless instances don't share memory.
const hits = new Map<string, { count: number; reset: number }>();
const LIMIT_PER_DAY = 30;

export function rateLimited(req: Request): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.reset < now) {
    hits.set(ip, { count: 1, reset: now + 24 * 60 * 60 * 1000 });
    return false;
  }
  entry.count += 1;
  return entry.count > LIMIT_PER_DAY;
}
