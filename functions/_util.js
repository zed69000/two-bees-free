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

// Session gérant : cookie signé, HttpOnly (inaccessible au JavaScript), valable 7 jours
const COOKIE = "tbf_admin";
export async function sessionCookie(env) {
  const exp = Math.floor(Date.now() / 1000) + 7 * 86400;
  const sig = await hmac(env.ADMIN_PASSWORD + "|session", String(exp));
  return `${COOKIE}=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${7 * 86400}`;
}
export const logoutCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 10) return false;
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)tbf_admin=(\d+)\.([0-9a-f]{64})/);
  if (!m || Number(m[1]) < Date.now() / 1000) return false;
  return safeEqual(m[2], await hmac(env.ADMIN_PASSWORD + "|session", m[1]));
}

// Remplit la table produits au premier lancement à partir de _catalog.js
export async function ensureProducts(env) {
  const r = await env.DB.prepare("SELECT COUNT(*) n FROM products").first();
  if (r && r.n > 0) return;
  const st = env.DB.prepare("INSERT OR IGNORE INTO products (id,g,c,n,d,w,p,img,actif,ordre) VALUES (?,?,?,?,?,?,?,?,?,?)");
  await env.DB.batch(PRODUCTS.map((p, i) => st.bind(p.id, p.g || null, p.c, p.n, p.d, p.w, p.p, p.img || null, p.actif ? 1 : 0, i)));
}
