// Génère les photos d'ambiance manquantes avec Cloudflare Workers AI (FLUX.1 schnell)
// et les enregistre dans public/photos/. Lancé par .github/workflows/photos.yml.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";

const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, REFAIRE } = process.env;
const cfg = JSON.parse(readFileSync("scripts/photos.json", "utf8"));
mkdirSync("public/photos", { recursive: true });
let made = 0;
for (const p of cfg.photos) {
  const out = `public/photos/${p.file}`;
  if (existsSync(out) && REFAIRE !== "oui") { console.log(`${p.file} : existe déjà`); continue; }
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ prompt: `${p.prompt}, ${cfg.style}`, steps: 8 }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.result?.image) {
    console.error(`${p.file} : échec`, r.status, JSON.stringify(j.errors || j).slice(0, 300));
    process.exitCode = 1;
    continue;
  }
  writeFileSync(out, Buffer.from(j.result.image, "base64"));
  console.log(`${p.file} : créée`);
  made++;
}
console.log(`${made} photo(s) créée(s)`);
