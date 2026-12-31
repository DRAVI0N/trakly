import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import worker, { verifyIdToken, validateClaims, parseBearer,
  isAllowedOrigin } from "../worker/reset-worker.js";

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa",
  { modulusLength: 2048 });
const jwk = publicKey.export({ format: "jwk" });
jwk.kid = "test-key"; jwk.alg = "RS256"; jwk.use = "sig";
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function makeToken(payload, kid = "test-key") {
  const input = `${b64u({ alg: "RS256", kid, typ: "JWT" })}.${b64u(payload)}`;
  const sig = crypto.sign("sha256", Buffer.from(input), privateKey)
    .toString("base64url");
  return `${input}.${sig}`;
}
const now = Math.floor(Date.now() / 1000);
const good = { iss: "https://securetoken.google.com/trakly-drav",
  aud: "trakly-drav", sub: "admin-uid", iat: now - 10, exp: now + 3600 };

test("valid ID token verifies", async () => {
  const claims = await verifyIdToken(makeToken(good), { jwks: [jwk] });
  assert.equal(claims.sub, "admin-uid");
});
test("expired / wrong aud / wrong kid rejected", async () => {
  assert.equal(await verifyIdToken(
    makeToken({ ...good, exp: now - 1 }), { jwks: [jwk] }), null);
  assert.equal(await verifyIdToken(
    makeToken({ ...good, aud: "other" }), { jwks: [jwk] }), null);
  assert.equal(await verifyIdToken(
    makeToken(good, "nope"), { jwks: [jwk] }), null);
  assert.equal(validateClaims({ ...good, sub: "" }), false);
});
test("tampered payload rejected", async () => {
  const t = makeToken(good).split(".");
  t[1] = b64u({ ...good, sub: "attacker" });
  assert.equal(await verifyIdToken(t.join("."), { jwks: [jwk] }), null);
});
test("origin + bearer parsing", () => {
  assert.equal(isAllowedOrigin("https://trakly-drav.web.app"), true);
  assert.equal(isAllowedOrigin("http://localhost:5000"), false);
  assert.equal(isAllowedOrigin("https://evil.example"), false);
  assert.equal(isAllowedOrigin(""), false);
  assert.equal(parseBearer("Bearer abc.def-1_2"), "abc.def-1_2");
  assert.equal(parseBearer("abc"), null);
});
test("worker rejects bad origin/method/no-token", async () => {
  const env = {};
  let res = await worker.fetch(new Request("https://x.dev",
    { method: "POST", headers: { Origin: "https://evil.example" } }), env);
  assert.equal(res.status, 403);
  res = await worker.fetch(new Request("https://x.dev",
    { method: "GET", headers: { Origin: "https://trakly-drav.web.app" } }), env);
  assert.equal(res.status, 405);
  res = await worker.fetch(new Request("https://x.dev",
    { method: "POST", headers: { Origin: "https://trakly-drav.web.app" },
      body: "{}" }), env);
  assert.equal(res.status, 401);
});
