// Remet sur le site une photo améliorée par l'IA (Musclor / ComfyUI) pour une demande « Photo IA » de la gestion.
//   node scripts/remettre-photo.mjs <n° de la demande> <image améliorée>
// - convertit l'image en JPEG 1600 px max (ImageMagick, s'il est installé) ;
// - l'envoie dans le stockage des photos (KV « PHOTOS ») ;
// - la met comme photo du produit de la demande, garde l'ancienne dans la demande ;
// - passe la demande à « Fait » (la gestion montre alors l'avant / après).
// Utilise wrangler avec les variables CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID de la machine.
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [id, src] = process.argv.slice(2);
if (!/^\d+$/.test(id || "") || !src || !existsSync(src)) {
  console.error("Usage : node scripts/remettre-photo.mjs <n° de la demande> <image améliorée>");
  process.exit(2);
}
const wrangler = (...args) =>
  execFileSync("npx", ["wrangler@4", ...args], { cwd: root, encoding: "utf8", shell: process.platform === "win32" });
const sql = (q) => JSON.parse(wrangler("d1", "execute", "two-bees-free", "--remote", "--json", "--command", JSON.stringify(q)))[0].results;

const note = sql(`SELECT id, produit, img FROM notes WHERE id=${Number(id)} AND type='photo_ia'`)[0];
if (!note) { console.error(`Pas de demande « Photo IA » n° ${id}.`); process.exit(1); }
if (!note.produit) { console.error("Cette demande n'a pas de produit."); process.exit(1); }

const tmp = mkdtempSync(join(tmpdir(), "tbf-"));
try {
  let file = src, type = src.toLowerCase().endsWith(".png") ? "image/png" : src.toLowerCase().endsWith(".webp") ? "image/webp" : "image/jpeg";
  try {
    file = join(tmp, "photo.jpg");
    execFileSync("magick", [src, "-resize", "1600x1600>", "-quality", "85", file]);
    type = "image/jpeg";
  } catch { file = src; }
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[type];
  const name = `ia-${Date.now().toString(36)}.${ext}`;
  const kvId = readFileSync(join(root, "wrangler.toml"), "utf8").match(/binding\s*=\s*"PHOTOS"\s*\n\s*id\s*=\s*"([0-9a-f]+)"/)[1];
  wrangler("kv", "key", "put", name, "--path", file, "--namespace-id", kvId, "--metadata", JSON.stringify(JSON.stringify({ contentType: type })), "--remote");
  const img = "img/" + name;
  sql(`UPDATE products SET img='${img}' WHERE id='${note.produit.replace(/'/g, "")}'`);
  sql(`UPDATE notes SET statut='fait', reponse='${img}' WHERE id=${Number(id)}`);
  console.log(`Photo en ligne : ${img} (produit ${note.produit}, demande ${id} passée à « Fait »).`);
} finally { rmSync(tmp, { recursive: true, force: true }); }
