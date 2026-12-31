#!/usr/bin/env node
/**
 * Trakly admin password-reset worker — no external dependencies.
 * Runs in the PUBLIC website repo (free Actions minutes) on a 5-minute
 * cron; secrets live in repo secrets, never in code. The Admin queues an
 * RSA-OAEP(SHA-256)-encrypted new password in Firestore `passwordResets`;
 * this job decrypts with PASSWORD_RESET_PRIVATE_KEY and applies it via
 * the Identity Platform admin API. Plaintext is never logged or stored.
 * Every request ends with a `passwordResetResults` doc (admin-read only)
 * and the request doc is always deleted. Requests older than 24h expire.
 */
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "trakly-drav";
export const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPES = [
  "https://www.googleapis.com/auth/datastore",
  "https://www.googleapis.com/auth/identitytoolkit",
].join(" ");
const base64url = (input) => Buffer.from(input).toString("base64url");

export function createResetJwt(serviceAccount, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!serviceAccount?.client_email || !serviceAccount?.private_key)
    throw new Error("Service account JSON is missing client_email/private_key.");
  const header = { alg: "RS256", typ: "JWT" };
  const claims = { iss: serviceAccount.client_email, scope: SCOPES,
    aud: TOKEN_URL, iat: nowSeconds, exp: nowSeconds + 3600 };
  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput); signer.end();
  return `${signingInput}.${signer.sign(serviceAccount.private_key).toString("base64url")}`;
}

export async function fetchResetAccessToken(serviceAccount, fetchFn = fetch) {
  const res = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: createResetJwt(serviceAccount) }).toString(),
  });
  if (!res.ok) throw new Error(`OAuth token request failed (${res.status}).`);
  const data = await res.json();
  if (!data.access_token) throw new Error("OAuth response had no access_token.");
  return data.access_token;
}

export function decryptPassword(ciphertextB64, privateKeyPem) {
  const pem = String(privateKeyPem).replace(/\\n/g, "\n");
  return crypto.privateDecrypt(
    { key: pem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    Buffer.from(ciphertextB64, "base64")).toString("utf8");
}

function decodeValue(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("timestampValue" in v) return { _millis: Date.parse(v.timestampValue) };
  if ("nullValue" in v) return null;
  return null;
}
export function decodeDocument(doc) {
  const fields = {};
  for (const [k, v] of Object.entries(doc?.fields || {})) fields[k] = decodeValue(v);
  return { id: String(doc?.name || "").split("/").pop() || "", fields };
}
const fsBase = (projectId) =>
  `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

export async function listCollection(collection, accessToken, fetchFn = fetch, projectId = PROJECT_ID) {
  const docs = []; let pageToken = "";
  do {
    const url = new URL(`${fsBase(projectId)}/${collection}`);
    url.searchParams.set("pageSize", "300");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const res = await fetchFn(url.toString(), { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) throw new Error(`Firestore list ${collection} failed (${res.status}).`);
    const data = await res.json();
    for (const d of data.documents || []) docs.push(decodeDocument(d));
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return docs;
}

export async function getUserRole(uid, accessToken, fetchFn = fetch, projectId = PROJECT_ID) {
  const res = await fetchFn(`${fsBase(projectId)}/users/${encodeURIComponent(uid)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Read user failed (${res.status}).`);
  return decodeDocument(await res.json()).fields.role || null;
}

export async function applyPassword(targetUid, password, accessToken, fetchFn = fetch, projectId = PROJECT_ID) {
  const res = await fetchFn(
    `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:update`,
    { method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ localId: targetUid, password }) });
  if (!res.ok) throw new Error(`accounts:update failed (${res.status}).`);
}

export async function writeResult(id, targetName, status, accessToken, fetchFn = fetch, projectId = PROJECT_ID) {
  const url = `${fsBase(projectId)}/passwordResetResults?documentId=${encodeURIComponent(id)}`;
  const res = await fetchFn(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: {
      targetName: { stringValue: String(targetName || "") },
      status: { stringValue: status },
      at: { timestampValue: new Date().toISOString() },
    } }),
  });
  if (!res.ok && res.status !== 409) throw new Error(`Write reset result failed (${res.status}).`);
}

export async function deleteRequest(id, accessToken, fetchFn = fetch, projectId = PROJECT_ID) {
  const res = await fetchFn(`${fsBase(projectId)}/passwordResets/${encodeURIComponent(id)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`Delete reset request failed (${res.status}).`);
}

export async function runResets({ serviceAccount, privateKeyPem, fetchFn = fetch, now = Date.now() } = {}) {
  const accessToken = await fetchResetAccessToken(serviceAccount, fetchFn);
  const docs = await listCollection("passwordResets", accessToken, fetchFn);
  const pending = docs.filter((d) => d.fields.status === "pending");
  let done = 0, failed = 0;
  for (const doc of pending) {
    const { targetUid, targetName, ciphertext, createdAt } = doc.fields;
    let status = "error";
    try {
      const createdMs = createdAt?._millis;
      if (!createdMs || now - createdMs > MAX_AGE_MS) throw new Error("Request expired.");
      if (!targetUid || !ciphertext) throw new Error("Missing fields.");
      const role = await getUserRole(targetUid, accessToken, fetchFn);
      if (role !== "staff" && role !== "manager") throw new Error("Target is not staff/manager.");
      const password = decryptPassword(ciphertext, privateKeyPem);
      if (password.length < 6 || password.length > 100) throw new Error("Password length invalid.");
      await applyPassword(targetUid, password, accessToken, fetchFn);
      status = "done"; done++;
      console.log(`Password reset applied for ${targetName || targetUid}.`);
    } catch (err) {
      failed++;
      console.error(`Password reset failed for ${targetName || targetUid}: ${err.message}`);
    }
    try { await writeResult(doc.id, targetName, status, accessToken, fetchFn); }
    catch { console.error("Could not write reset result."); }
    try { await deleteRequest(doc.id, accessToken, fetchFn); }
    catch { console.error("Could not delete reset request."); }
  }
  return { pending: pending.length, done, failed };
}

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const privateKeyPem = process.env.PASSWORD_RESET_PRIVATE_KEY;
  if (!raw || !privateKeyPem) { console.error("Reset secrets are not set."); process.exit(1); }
  let serviceAccount;
  try { serviceAccount = JSON.parse(raw); }
  catch { console.error("FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON."); process.exit(1); }
  const { pending, done, failed } = await runResets({ serviceAccount, privateKeyPem });
  console.log(`Reset queue: ${pending} pending, ${done} applied, ${failed} failed.`);
  if (failed) process.exit(1);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(err.message || err); process.exit(1); });
}
