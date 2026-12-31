import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { decryptPassword, runResets } from "../reset-passwords.mjs";

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const privPem = privateKey.export({ type: "pkcs8", format: "pem" });
const encrypt = (pw) => crypto.publicEncrypt(
  { key: publicKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
  Buffer.from(pw)).toString("base64");
const sa = { client_email: "sa@example.com",
  private_key: crypto.generateKeyPairSync("rsa", { modulusLength: 2048 })
    .privateKey.export({ type: "pkcs8", format: "pem" }) };

function mockFetch(docs, role = "staff") {
  const calls = [];
  const fetchFn = async (url, opts = {}) => {
    calls.push({ url: String(url), method: opts.method || "GET", body: opts.body || "" });
    const ok = (json) => ({ ok: true, status: 200, json: async () => json });
    if (String(url).includes("oauth2")) return ok({ access_token: "tok" });
    if (String(url).includes("/passwordResets?") || String(url).endsWith("/passwordResets"))
      return ok({ documents: docs });
    if (String(url).includes("/users/"))
      return ok({ name: "x/users/u1", fields: { role: { stringValue: role } } });
    return ok({});
  };
  return { fetchFn, calls };
}
const doc = (createdAt, pw = "newpass1") => ({
  name: "x/passwordResets/r1",
  fields: { targetUid: { stringValue: "u1" }, targetName: { stringValue: "Aisyah" },
    ciphertext: { stringValue: encrypt(pw) }, status: { stringValue: "pending" },
    createdAt: { timestampValue: createdAt } },
});

test("decrypt roundtrip", () => {
  assert.equal(decryptPassword(encrypt("hello123"), privPem), "hello123");
  assert.equal(decryptPassword(encrypt("hello123"), privPem.replace(/\n/g, "\\n")), "hello123");
});

test("fresh staff request applies, writes done result, deletes request", async () => {
  const { fetchFn, calls } = mockFetch([doc(new Date().toISOString())]);
  const r = await runResets({ serviceAccount: sa, privateKeyPem: privPem, fetchFn });
  assert.deepEqual(r, { pending: 1, done: 1, failed: 0 });
  assert.ok(calls.some(c => c.url.includes("accounts:update") && c.body.includes("newpass1")));
  assert.ok(calls.some(c => c.url.includes("passwordResetResults") && c.body.includes('"done"')));
  assert.ok(calls.some(c => c.method === "DELETE" && c.url.includes("passwordResets/r1")));
});

test("expired request errors, still writes result and deletes", async () => {
  const old = new Date(Date.now() - 25 * 3600e3).toISOString();
  const { fetchFn, calls } = mockFetch([doc(old)]);
  const r = await runResets({ serviceAccount: sa, privateKeyPem: privPem, fetchFn });
  assert.deepEqual(r, { pending: 1, done: 0, failed: 1 });
  assert.ok(!calls.some(c => c.url.includes("accounts:update")));
  assert.ok(calls.some(c => c.url.includes("passwordResetResults") && c.body.includes('"error"')));
  assert.ok(calls.some(c => c.method === "DELETE"));
});

test("admin target is refused", async () => {
  const { fetchFn, calls } = mockFetch([doc(new Date().toISOString())], "admin");
  const r = await runResets({ serviceAccount: sa, privateKeyPem: privPem, fetchFn });
  assert.equal(r.failed, 1);
  assert.ok(!calls.some(c => c.url.includes("accounts:update")));
});
