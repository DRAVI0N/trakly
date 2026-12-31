/**
 * Trakly instant admin password reset — Cloudflare Worker (free tier).
 *
 * POST { targetUid, newPassword } with Authorization: Bearer <Firebase ID token>
 * - Verifies the ID token (RS256, Google securetoken JWKS, iss/aud/exp/sub).
 * - Confirms caller is an active Admin and target is Staff/Manager
 *   (Firestore users/{uid}, read with the service account).
 * - Applies the password via Identity Toolkit accounts:update.
 * Secret: FIREBASE_SERVICE_ACCOUNT_JSON (wrangler secret put).
 * Passwords and tokens are never logged.
 */
const PROJECT_ID = "trakly-drav";
const ISSUER = `https://securetoken.google.com/${PROJECT_ID}`;
const JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPES = [
  "https://www.googleapis.com/auth/datastore",
  "https://www.googleapis.com/auth/identitytoolkit",
].join(" ");
const ALLOWED_ORIGINS = new Set(["https://trakly-drav.web.app"]);
const MAX_BODY_BYTES = 4096;
const RATE_LIMIT = 10; // requests per minute per caller+IP (per isolate)
const rateBuckets = new Map();
let jwksCache = { keys: null, expiresAt: 0 };
let oauthCache = { token: null, expiresAt: 0 };

export function isAllowedOrigin(origin) {
  if (!origin) return false;
return ALLOWED_ORIGINS.has(origin);
}

export function parseBearer(header) {
  const m = /^Bearer ([A-Za-z0-9._-]+)$/.exec(String(header || ""));
  return m ? m[1] : null;
}

export function base64urlDecode(text) {
  const b64 = String(text).replace(/-/g, "+").replace(/_/g, "/")
    .padEnd(Math.ceil(String(text).length / 4) * 4, "=");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
const base64urlEncode = (bytes) => {
  let bin = "";
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const jsonPart = (text) => JSON.parse(new TextDecoder().decode(base64urlDecode(text)));

export function validateClaims(payload, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!payload || typeof payload !== "object") return false;
  if (payload.iss !== ISSUER || payload.aud !== PROJECT_ID) return false;
  if (typeof payload.sub !== "string" || !payload.sub) return false;
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) return false;
  if (typeof payload.iat !== "number" || payload.iat > nowSeconds + 300) return false;
  return true;
}

async function fetchJwks(fetchFn = fetch) {
  if (jwksCache.keys && Date.now() < jwksCache.expiresAt) return jwksCache.keys;
  const res = await fetchFn(JWKS_URL);
  if (!res.ok) throw new Error("jwks");
  const data = await res.json();
  const maxAge = /max-age=(\d+)/.exec(res.headers.get("cache-control") || "");
  jwksCache = { keys: data.keys || [],
    expiresAt: Date.now() + (maxAge ? Number(maxAge[1]) * 1000 : 3600_000) };
  return jwksCache.keys;
}

export async function verifyIdToken(token, { jwks = null, fetchFn = fetch,
  nowSeconds = Math.floor(Date.now() / 1000) } = {}) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  let header, payload;
  try { header = jsonPart(parts[0]); payload = jsonPart(parts[1]); }
  catch { return null; }
  if (header.alg !== "RS256" || !header.kid) return null;
  if (!validateClaims(payload, nowSeconds)) return null;
  const keys = jwks || await fetchJwks(fetchFn);
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;
  try {
    const key = await crypto.subtle.importKey("jwk", jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key,
      base64urlDecode(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    return ok ? payload : null;
  } catch { return null; }
}

export function pemToArrayBuffer(pem) {
  const b64 = String(pem).replace(/\\n/g, "\n")
    .replace(/-----BEGIN [^-]+-----/, "").replace(/-----END [^-]+-----/, "")
    .replace(/\s+/g, "");
  return base64urlDecode(b64.replace(/\+/g, "-").replace(/\//g, "_")).buffer;
}

async function serviceAccountToken(env, fetchFn = fetch) {
  if (oauthCache.token && Date.now() < oauthCache.expiresAt - 60_000)
    return oauthCache.token;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}");
  if (!sa.client_email || !sa.private_key) throw new Error("config");
  const now = Math.floor(Date.now() / 1000);
  const enc = (obj) => base64urlEncode(new TextEncoder().encode(JSON.stringify(obj)));
  const signingInput = `${enc({ alg: "RS256", typ: "JWT" })}.` +
    enc({ iss: sa.client_email, scope: SCOPES, aud: TOKEN_URL, iat: now, exp: now + 3600 });
  const key = await crypto.subtle.importKey("pkcs8", pemToArrayBuffer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key,
    new TextEncoder().encode(signingInput));
  const res = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${signingInput}.${base64urlEncode(signature)}`,
    }).toString(),
  });
  if (!res.ok) throw new Error("oauth");
  const data = await res.json();
  if (!data.access_token) throw new Error("oauth");
  oauthCache = { token: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in || 3600) * 1000) };
  return oauthCache.token;
}

const fsDoc = (uid) =>
  `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;

async function readUser(uid, accessToken, fetchFn = fetch) {
  const res = await fetchFn(fsDoc(uid),
    { headers: { Authorization: `Bearer ${accessToken}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("firestore");
  const fields = (await res.json()).fields || {};
  return {
    role: fields.role?.stringValue || null,
    active: fields.active?.booleanValue === true,
    name: fields.name?.stringValue || "",
  };
}

function rateLimited(key) {
  const now = Date.now();
  const bucket = (rateBuckets.get(key) || []).filter((t) => now - t < 60_000);
  bucket.push(now);
  rateBuckets.set(key, bucket);
  if (rateBuckets.size > 1000) rateBuckets.clear();
  return bucket.length > RATE_LIMIT;
}

function reply(origin, status, body) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
      "Cache-Control": "no-store",
      Vary: "Origin",
    },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (!isAllowedOrigin(origin))
      return new Response(JSON.stringify({ ok: false, error: "forbidden" }),
        { status: 403, headers: { "Content-Type": "application/json" } });
    if (request.method === "OPTIONS") return reply(origin, 204, {});
    if (request.method !== "POST") return reply(origin, 405, { ok: false, error: "method" });

    const token = parseBearer(request.headers.get("Authorization"));
    if (!token) return reply(origin, 401, { ok: false, error: "unauthorized" });

    let body;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) throw new Error("large");
      body = JSON.parse(text);
    } catch { return reply(origin, 400, { ok: false, error: "bad_request" }); }
    const targetUid = typeof body?.targetUid === "string" ? body.targetUid : "";
    const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";
    if (!targetUid || targetUid.length > 128 ||
        newPassword.length < 6 || newPassword.length > 100)
      return reply(origin, 400, { ok: false, error: "bad_request" });

    try {
      const claims = await verifyIdToken(token);
      if (!claims) return reply(origin, 401, { ok: false, error: "unauthorized" });
      const ip = request.headers.get("CF-Connecting-IP") || "";
      if (rateLimited(`${claims.sub}:${ip}`))
        return reply(origin, 429, { ok: false, error: "rate_limited" });
      if (targetUid === claims.sub)
        return reply(origin, 403, { ok: false, error: "forbidden" });

      const accessToken = await serviceAccountToken(env);
      const [admin, target] = await Promise.all([
        readUser(claims.sub, accessToken),
        readUser(targetUid, accessToken),
      ]);
      if (!admin || admin.role !== "admin" || !admin.active)
        return reply(origin, 403, { ok: false, error: "forbidden" });
      if (!target || (target.role !== "staff" && target.role !== "manager"))
        return reply(origin, 403, { ok: false, error: "forbidden" });

      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:update`,
        { method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json" },
          body: JSON.stringify({ localId: targetUid, password: newPassword }) });
      if (!res.ok) return reply(origin, 502, { ok: false, error: "reset_failed" });
      return reply(origin, 200, { ok: true });
    } catch {
      return reply(origin, 502, { ok: false, error: "reset_failed" });
    }
  },
};
