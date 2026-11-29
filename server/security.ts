import crypto from 'node:crypto';
import net from 'node:net';
import type http from 'node:http';

/**
 * Server hardening shared by every endpoint (security audit, docs/SECURITY-AUDIT.md):
 *
 *  - The real client address behind a load balancer or reverse proxy (TRUST_PROXY), so rate limits
 *    count players, not the proxy.
 *  - Admin access: a key compared in constant time, sent in a header (or the URL for the dashboard
 *    links); without a key only a direct connection from this machine, never one relayed by a proxy.
 *  - Same-site checks for the admin forms (no cross-site request forgery).
 *  - Security headers on every response, and a Content Security Policy on the game's pages.
 *  - A sliding-window rate limiter and connection limits that cannot grow without bound.
 *
 * Environment:
 *   TRUST_PROXY      Addresses of the load balancers or proxies in front of this server, comma-separated:
 *                    exact addresses, IPv4 CIDR ranges, "loopback" or "private". Unset: trust none.
 *   ADMIN_LOCAL=0    Refuse the keyless "this machine only" admin access even on a direct local connection.
 *   HSTS=1           Send Strict-Transport-Security (only when the public address is HTTPS).
 *   ALLOWED_ORIGINS  Browser origins allowed to open the co-op WebSocket, comma-separated. Unset: any
 *                    (the desktop game and the regional servers connect across origins by design).
 */

const LOOPBACK = ['127.0.0.0/8', '::1'];
const PRIVATE = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10', 'fc00::/7', ...LOOPBACK];

/** Strip an IPv4-mapped IPv6 prefix (::ffff:1.2.3.4 → 1.2.3.4). */
export function normalizeIp(ip: string): string {
  const s = ip.trim();
  return s.toLowerCase().startsWith('::ffff:') && net.isIPv4(s.slice(7)) ? s.slice(7) : s;
}

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((a, o) => (a << 8) + (Number(o) & 255), 0) >>> 0;
}

/** Does `ip` fall in `rule` (an address, an IPv4 CIDR, or an IPv6 address / fc00::/7-style prefix)? */
export function ipMatches(ip: string, rule: string): boolean {
  const a = normalizeIp(ip);
  const [base, bitsS] = rule.split('/');
  if (net.isIPv4(a) && net.isIPv4(base)) {
    const bits = bitsS === undefined ? 32 : Number(bitsS);
    if (!(bits >= 0 && bits <= 32)) return false;
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (ipv4ToInt(a) & mask) === (ipv4ToInt(base) & mask);
  }
  if (net.isIPv6(a) && net.isIPv6(base)) {
    if (bitsS === undefined) return a.toLowerCase() === base.toLowerCase();
    // Only the short prefixes used here (fc00::/7): compare the leading byte.
    const first = (s: string): number => parseInt((s.split(':')[0] || '0').padStart(4, '0').slice(0, 2), 16);
    const bits = Number(bitsS);
    const mask = bits >= 8 ? 0xff : (0xff << (8 - bits)) & 0xff;
    return (first(a) & mask) === (first(base) & mask);
  }
  return false;
}

/** The trusted-proxy rules from TRUST_PROXY. */
export function proxyRules(env = process.env.TRUST_PROXY ?? ''): string[] {
  return env.split(',').map((s) => s.trim()).filter(Boolean).flatMap((r) => (r === 'loopback' ? LOOPBACK : r === 'private' ? PRIVATE : [r]));
}

let rulesCache: { env: string; rules: string[] } | null = null;
function rules(): string[] {
  const env = process.env.TRUST_PROXY ?? '';
  if (!rulesCache || rulesCache.env !== env) rulesCache = { env, rules: proxyRules(env) };
  return rulesCache.rules;
}

/**
 * The client's address. A forwarded address (X-Forwarded-For) is believed only when the connection
 * comes from a trusted proxy, and then the rightmost address that is not itself a trusted proxy is
 * taken: a client cannot spoof its way past the limits by sending the header itself.
 */
export function clientIp(req: Pick<http.IncomingMessage, 'headers' | 'socket'>): string {
  const peer = normalizeIp(req.socket.remoteAddress ?? '?');
  const trusted = rules();
  const isTrusted = (ip: string): boolean => trusted.some((r) => ipMatches(ip, r));
  if (!trusted.length || !isTrusted(peer)) return peer;
  const xff = req.headers['x-forwarded-for'];
  const chain = (Array.isArray(xff) ? xff.join(',') : xff ?? '').split(',').map((s) => normalizeIp(s)).filter((s) => net.isIP(s));
  for (let i = chain.length - 1; i >= 0; i--) if (!isTrusted(chain[i])) return chain[i];
  return chain[0] ?? peer;
}

/** Did this request come through a proxy (any forwarding header)? */
function forwarded(req: Pick<http.IncomingMessage, 'headers'>): boolean {
  const h = req.headers ?? {};
  return !!(h['x-forwarded-for'] || h.forwarded || h['x-real-ip'] || h['x-forwarded-host'] || h['cf-connecting-ip']);
}

/** Constant-time comparison of two secrets (no timing side channel). */
export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb) && a.length === b.length;
}

/**
 * May this request use an admin page? With a key: the key, from the Authorization header
 * ("Bearer <key>"), the X-Admin-Key header or the ?key= of the dashboard links, compared in constant
 * time. Without a key: only a direct connection from this machine; anything relayed by a proxy (a load
 * balancer on the same host would otherwise look local) is refused, and ADMIN_LOCAL=0 refuses it all.
 */
export function adminAllowed(req: Pick<http.IncomingMessage, 'headers' | 'socket'>, url: URL, key: string): boolean {
  const headers = req.headers ?? {};
  if (key) {
    const auth = headers.authorization;
    const given = (typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7) : undefined)
      ?? (typeof headers['x-admin-key'] === 'string' ? (headers['x-admin-key'] as string) : undefined)
      ?? url.searchParams.get('key') ?? '';
    return given.length > 0 && safeEqual(given, key);
  }
  if (process.env.ADMIN_LOCAL === '0' || forwarded(req)) return false;
  const ip = normalizeIp(req.socket.remoteAddress ?? '');
  return LOOPBACK.some((r) => ipMatches(ip, r));
}

/**
 * Is a state-changing request from this server's own page? Browsers send Origin on cross-site POSTs;
 * it must name this host. A request with neither Origin nor Referer (a script, curl) is allowed: the
 * admin key or the local-only rule still applies.
 */
export function sameSite(req: Pick<http.IncomingMessage, 'headers'>): boolean {
  const host = req.headers['x-forwarded-host'] ?? req.headers.host;
  const src = req.headers.origin ?? req.headers.referer;
  if (!src || src === 'null') return !src;
  try {
    return new URL(String(src)).host === String(host);
  } catch {
    return false;
  }
}

/** The game page's Content Security Policy: no inline or foreign script, no plugins, no framing by other sites. */
export const PAGE_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  // Regional co-op servers, the telemetry endpoint and Twitch chat (stream mode) are other origins. blob: and data:
  // are the game's own: the model loader reads each texture packed inside a .glb back through a blob: URL (fetch,
  // so connect-src); without them every model drew white in the desktop build and on the web server.
  "connect-src 'self' blob: data: https: wss: ws:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

/** Headers every response carries; HTML pages also get the CSP. */
export function securityHeaders(html: boolean): Record<string, string> {
  return {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'SAMEORIGIN',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'cross-origin-opener-policy': 'same-origin',
    ...(process.env.HSTS === '1' ? { 'strict-transport-security': 'max-age=31536000; includeSubDomains' } : {}),
    ...(html ? { 'content-security-policy': PAGE_CSP } : {}),
  };
}

/** A sliding-window limiter: at most `limit` hits per `windowMs` per key, with a bounded memory. */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  constructor(readonly limit: number, readonly windowMs = 60_000, private readonly maxKeys = 20_000, private readonly now: () => number = Date.now) {}

  allow(key: string): boolean {
    const t = this.now();
    const list = (this.hits.get(key) ?? []).filter((x) => t - x < this.windowMs);
    if (list.length >= this.limit) {
      this.hits.set(key, list);
      return false;
    }
    list.push(t);
    this.hits.delete(key);
    this.hits.set(key, list);
    // Forget the least recently seen keys first (not everyone at once, which would reset every limit).
    while (this.hits.size > this.maxKeys) this.hits.delete(this.hits.keys().next().value as string);
    return true;
  }
}

/** Is this browser origin allowed to open the co-op socket? */
export function originAllowed(origin: string | undefined, env = process.env.ALLOWED_ORIGINS ?? ''): boolean {
  const list = env.split(',').map((s) => s.trim()).filter(Boolean);
  if (!list.length || !origin) return true;
  return list.includes(origin);
}

/** A random secret, URL-safe. */
export function secret(bytes = 18): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

/** One-way hash of a secret for storage. */
export function hashSecret(s: string): string {
  return crypto.createHash('sha256').update(s).digest('base64url');
}
