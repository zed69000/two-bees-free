import { PRODUCTS } from "./_catalog.js";

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

export const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);

export function safeEqual(a, b) {
  const x = new TextEncoder().encode(String(a)), y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Mot de passe gérant : choisi par la gérante sur gestion.html avec le code d’activation (secret SETUP_CODE),
// stocké haché (PBKDF2) dans D1. La clé des sessions (session_key) change à chaque nouveau mot de passe.
const setting = async (env, k) => (await env.DB.prepare("SELECT v FROM settings WHERE k=?").bind(k).first())?.v ?? null;
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
async function pbkdf2(pw, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256));
}
export const hasPassword = async (env) => !!(await setting(env, "admin_hash"));
export async function checkPassword(env, pw) {
  const h = await setting(env, "admin_hash");
  if (!h) return false;
  const [, salt, hash] = h.split("$");
  return safeEqual(hash, await pbkdf2(String(pw), Uint8Array.from(atob(salt), (c) => c.charCodeAt(0))));
}
// first = true : premier mot de passe (échoue s’il existe déjà, même si deux personnes valident en même temps)
export async function setPassword(env, pw, first = false) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = "pbkdf2$" + b64(salt) + "$" + (await pbkdf2(pw, salt));
  const put = (k, v) => env.DB.prepare("INSERT INTO settings (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v);
  await env.DB.batch([
    first ? env.DB.prepare("INSERT INTO settings (k,v) VALUES ('admin_hash',?)").bind(hash) : put("admin_hash", hash),
    put("session_key", b64(crypto.getRandomValues(new Uint8Array(32)))),
  ]);
}
export const validPassword = (pw) => typeof pw === "string" && pw.length >= 10 && pw.length <= 200;

// Trop d’essais ratés (mot de passe ou code d’activation) : 8 par heure max par adresse IP
export const clientIp = (request) => request.headers.get("cf-connecting-ip") || "?";
export async function tooManyFails(env, ip) {
  const f = await env.DB.prepare("SELECT COUNT(*) n FROM login_fails WHERE ip=? AND at > datetime('now','-1 hour')").bind(ip).first();
  return f && f.n >= 8;
}
export const addFail = (env, ip) => env.DB.prepare("INSERT INTO login_fails (ip) VALUES (?)").bind(ip).run();
export const clearFails = (env, ip) => env.DB.prepare("DELETE FROM login_fails WHERE ip=? OR at < datetime('now','-1 day')").bind(ip).run();

// Session gérant : cookie signé, HttpOnly (inaccessible au JavaScript), valable 7 jours
const COOKIE = "tbf_admin";
export async function sessionCookie(env) {
  const exp = Math.floor(Date.now() / 1000) + 7 * 86400;
  // Connexion Google sans mot de passe choisi : pas encore de clé de session, on la crée
  await env.DB.prepare("INSERT OR IGNORE INTO settings (k,v) VALUES ('session_key',?)").bind(b64(crypto.getRandomValues(new Uint8Array(32)))).run();
  const sig = await hmac(await setting(env, "session_key"), String(exp));
  return `${COOKIE}=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${7 * 86400}`;
}
export const logoutCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export async function isAdmin(request, env) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)tbf_admin=(\d+)\.([0-9a-f]{64})/);
  if (!m || Number(m[1]) < Date.now() / 1000) return false;
  const key = await setting(env, "session_key");
  return !!key && safeEqual(m[2], await hmac(key, m[1]));
}

// Remplit la table produits au premier lancement à partir de _catalog.js
export async function ensureProducts(env) {
  const r = await env.DB.prepare("SELECT COUNT(*) n FROM products").first();
  if (r && r.n > 0) return;
  const st = env.DB.prepare("INSERT OR IGNORE INTO products (id,g,c,n,d,w,p,img,actif,ordre) VALUES (?,?,?,?,?,?,?,?,?,?)");
  await env.DB.batch(PRODUCTS.map((p, i) => st.bind(p.id, p.g || null, p.c, p.n, p.d, p.w, p.p, p.img || null, p.actif ? 1 : 0, i)));
}
