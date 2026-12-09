// « Notre histoire » : qui fait le miel, où, et comment (portraits, rucher, vidéo, galerie).
// Saisi par la gérante dans l'onglet « Notre histoire » de la gestion, affiché dans « Qui sommes-nous ».
//
// Pourquoi : un visiteur qui achète du miel local veut voir les vraies personnes, le vrai lieu et le travail fait main.
// Sans ça, le site ressemble à du dropshipping (retour d'une cliente type, décembre 2026).
// Les médias passent tous par l'espace gérant (KV) : ce sont ses photos et ses vidéos, jamais des images générées.
import { clean } from "./_util.js";

const MEDIA = /^img\/[a-z0-9-]+\.(jpg|png|webp|mp4|webm|mov)$/;
const media = v => (typeof v === "string" && MEDIA.test(v) ? v : "");
// identifiant YouTube à partir d'un lien (watch?v=, youtu.be/, shorts/) ou de l'identifiant seul
export function youtubeId(v) {
  const s = String(v || "").trim();
  const m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/) || s.match(/^([\w-]{11})$/);
  return m ? m[1] : "";
}

export function nettoyerHistoire(h) {
  h = h && typeof h === "object" ? h : {};
  const personnes = (Array.isArray(h.personnes) ? h.personnes : []).slice(0, 3)
    .map(p => ({ prenom: clean(p?.prenom, 40), role: clean(p?.role, 60), photo: media(p?.photo), mot: clean(p?.mot, 300) }))
    .filter(p => p.prenom);
  const galerie = (Array.isArray(h.galerie) ? h.galerie : []).slice(0, 16)
    .map(g => ({ img: media(g?.img), leg: clean(g?.leg, 120) }))
    .filter(g => g.img && !/\.(mp4|webm|mov)$/.test(g.img));
  // plusieurs vidéos : la 1re est mise en avant, les suivantes en dessous. (Ancien format : une seule « video » + « videoLeg ».)
  const brutes = Array.isArray(h.videos) ? h.videos : h.video ? [{ ...h.video, leg: h.videoLeg }] : [];
  const videos = brutes.slice(0, 8).map(v => {
    const leg = clean(v?.leg, 160);
    if (media(v?.src) && /\.(mp4|webm|mov)$/.test(v.src)) return { src: v.src, leg };
    const yt = youtubeId(v?.yt);
    return yt ? { yt, leg } : null;
  }).filter(Boolean);
  return {
    personnes, galerie, videos,
    lieu: clean(h.lieu, 120), ruches: clean(h.ruches, 20), depuis: clean(h.depuis, 20),
    fleurs: clean(h.fleurs, 160), napi: clean(h.napi, 30),
    // « Notre promesse » n'apparaît que si la gérante l'a cochée : c'est un engagement, à elle de le confirmer
    promesse: !!h.promesse,
  };
}

export async function getHistoire(env) {
  const r = await env.DB.prepare("SELECT v FROM settings WHERE k='histoire'").first().catch(() => null);
  try { return nettoyerHistoire(r ? JSON.parse(r.v) : {}); } catch { return nettoyerHistoire({}); }
}

// textes saisis à traduire pour les visiteurs étrangers
export const textesHistoire = h => [
  ...h.personnes.flatMap(p => [p.role, p.mot]), ...h.galerie.map(g => g.leg), ...h.videos.map(v => v.leg), h.fleurs,
].filter(Boolean);
