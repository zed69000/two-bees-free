// Traduction de la partie client (boutique, mentions, désinscription).
// Principe : la page reste écrite en français ; si le visiteur a choisi une autre langue, on remplace
// chaque texte affiché par sa traduction (dictionnaire i18n/<langue>.js, fait à la main), y compris ce que
// la boutique ajoute ensuite (panier, messages) grâce à un MutationObserver.
// Les produits et textes saisis dans la gestion sont traduits par le serveur (/api/catalog?lang=…), mis en cache.
// Pourquoi ainsi : aucune page à dupliquer par langue, et la gérante continue d'écrire uniquement en français.
(function () {
  const LANGS = { fr: "Français", en: "English", de: "Deutsch", it: "Italiano", es: "Español" };
  const choisir = () => {
    const q = new URLSearchParams(location.search).get("lang");
    if (q && LANGS[q]) { try { localStorage.setItem("tbf-lang", q) } catch (e) {} return q }
    try { const s = localStorage.getItem("tbf-lang"); if (s && LANGS[s]) return s } catch (e) {}
    for (const l of navigator.languages || [navigator.language || "fr"]) { const c = String(l).slice(0, 2).toLowerCase(); if (LANGS[c]) return c }
    return "fr";
  };
  const LANG = choisir();
  const I18N = window.I18N = {
    lang: LANG, langs: LANGS, extra: {},
    // si l'adresse ne change que par son ancre (#nous, #boutique…), le navigateur ne recharge pas : on force le rechargement
    set(l) { try { localStorage.setItem("tbf-lang", l) } catch (e) {} const u = new URL(location.href); u.searchParams.delete("lang");
      if (u.toString().split("#")[0] === location.href.split("#")[0]) location.reload(); else location.href = u.toString() },
    // en français rien à traduire (et passe() n'existe pas encore : l'appeler plantait la suite du chargement)
    add(map) { Object.assign(I18N.extra, map || {}); if (I18N.pret && LANG !== "fr") passe(document.documentElement) },
    t: s => s,
  };
  document.documentElement.lang = LANG;
  // sélecteurs de langue (<select data-lang>) : remplis et branchés ici
  const selecteurs = () => document.querySelectorAll("select[data-lang]").forEach(sel => {
    if (sel.options.length) return;
    sel.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}"${k === LANG ? " selected" : ""} title="${v}">${k.toUpperCase()}</option>`).join("");
    sel.addEventListener("change", () => I18N.set(sel.value));
  });
  document.addEventListener("DOMContentLoaded", selecteurs);
  if (LANG === "fr") { I18N.pret = true; return }

  document.documentElement.classList.add("i18n-wait"); // évite d'apercevoir le français avant la traduction
  const NUM = /\d+(?:[.,]\d+)?/g, ATT = ["placeholder", "aria-label", "title", "alt"];
  let D = {};
  const fmt = n => LANG === "en" ? n.replace(",", ".") : n;
  // cas où un nom propre (ville…) est au milieu de la phrase
  const MOTIFS = {
    en: [[/^Autour de (.+?) : touchez un point relais dans la liste ou sur la carte$/, "Around $1: tap a pick-up point in the list or on the map"], [/^Plus assez de stock pour « (.+) » \(reste (\d+)\)\.$/, "Not enough stock left for “$1” ($2 left)."]],
    de: [[/^Autour de (.+?) : touchez un point relais dans la liste ou sur la carte$/, "Rund um $1: Tippen Sie auf eine Abholstelle in der Liste oder auf der Karte"], [/^Plus assez de stock pour « (.+) » \(reste (\d+)\)\.$/, "Nicht mehr genug Vorrat für „$1“ (noch $2)."]],
    it: [[/^Autour de (.+?) : touchez un point relais dans la liste ou sur la carte$/, "Intorno a $1: toccate un punto di ritiro nell'elenco o sulla mappa"], [/^Plus assez de stock pour « (.+) » \(reste (\d+)\)\.$/, "Scorte insufficienti per «$1» (ne restano $2)."]],
    es: [[/^Autour de (.+?) : touchez un point relais dans la liste ou sur la carte$/, "Alrededor de $1: toca un punto de recogida en la lista o en el mapa"], [/^Plus assez de stock pour « (.+) » \(reste (\d+)\)\.$/, "No queda suficiente stock de «$1» (quedan $2)."]],
  }[LANG] || [];
  const tr = brut => {
    const s = brut.replace(/\s+/g, " ").trim();
    if (!s || !/[A-Za-zÀ-ÿ]{2}/.test(s)) return null;
    if (I18N.extra[s]) return I18N.extra[s];
    const nums = s.match(NUM) || []; let i = 0;
    const k = s.replace(NUM, () => "{" + i++ + "}");
    if (D[k] != null) return D[k].replace(/\{(\d+)\}/g, (_, j) => fmt(nums[j] ?? ""));
    for (const [re, to] of MOTIFS) if (re.test(s)) return s.replace(re, to);
    return null;
  };
  I18N.t = s => tr(s) ?? s;
  const faits = new WeakSet();
  const texte = n => {
    if (faits.has(n)) { faits.delete(n); return }
    const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) || p.closest("[data-notr]")) return;
    const t = tr(n.nodeValue); if (t == null) return;
    // une <option> sans value prend son texte comme valeur : on garde la valeur française pour le serveur
    if (p.tagName === "OPTION" && !p.hasAttribute("value")) p.setAttribute("value", n.nodeValue.trim());
    const avant = n.nodeValue.match(/^\s*/)[0], apres = n.nodeValue.match(/\s*$/)[0];
    faits.add(n); n.nodeValue = avant + t + apres;
  };
  const attrs = el => {
    if (el.closest && el.closest("[data-notr]")) return;
    for (const a of ATT) { const v = el.getAttribute(a); if (!v) continue; const t = tr(v); if (t != null && t !== v) el.setAttribute(a, t) }
    if (el.tagName === "META" && el.name === "description") { const t = tr(el.content); if (t) el.content = t }
  };
  const passe = racine => {
    if (racine.nodeType === 3) return texte(racine);
    if (racine.nodeType !== 1) return;
    attrs(racine);
    const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? texte(n) : attrs(n);
  };
  const go = () => {
    D = window.I18N_DICO || {};
    const t = tr(document.title); if (t) document.title = t;
    passe(document.documentElement);
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === "characterData") texte(m.target);
        else if (m.type === "attributes") attrs(m.target);
        else m.addedNodes.forEach(passe);
      }
    }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATT });
    I18N.pret = true;
    document.documentElement.classList.remove("i18n-wait");
  };
  const s = document.createElement("script");
  s.src = (document.currentScript && document.currentScript.src ? new URL("i18n/" + LANG + ".js", document.currentScript.src) : "i18n/" + LANG + ".js").toString();
  const demarre = () => document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", go) : go();
  s.onload = demarre; s.onerror = () => document.documentElement.classList.remove("i18n-wait");
  document.head.appendChild(s);
  setTimeout(() => document.documentElement.classList.remove("i18n-wait"), 2500); // filet de sécurité
})();
