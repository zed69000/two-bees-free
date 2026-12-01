// Mode modification des textes, chargé par index.html?edition (bouton « Modifier les textes du site » de la gestion).
// La gérante clique sur un texte de la page, le change sur place et enregistre. Seuls les textes différents de
// l'original (public/textes.js et les data-txt de index.html) sont gardés dans D1 (settings « textes ») ;
// un texte vidé reprend l'original.
(async () => {
  const $ = (s) => document.querySelector(s);
  const login = await fetch("/api/admin/login", { credentials: "same-origin" }).then((r) => r.json()).catch(() => ({}));
  if (!login.ok) { location.href = "gestion.html"; return; }

  const T = TBF.T;
  const line = (s) => s.replace(/\s+/g, " ").trim();
  const h1Txt = (h) => line(h.replace(/<em>(.*?)<\/em>/g, "*$1*").replace(/<[^>]+>/g, ""));

  // Textes d'origine de la page : ceux du fichier index.html (la page affichée a déjà les textes changés)
  const DEF = {};
  const src = new DOMParser().parseFromString(await (await fetch("/", { cache: "no-store" })).text(), "text/html");
  src.querySelectorAll("[data-txt]").forEach((e) => (DEF[e.dataset.txt] = line(e.textContent)));

  // Zones modifiables : clé du texte, texte d'origine, texte affiché
  const zones = [];
  document.querySelectorAll("[data-txt]").forEach((el) =>
    zones.push({ el, key: () => el.dataset.txt, def: () => DEF[el.dataset.txt] ?? "", get: () => line(el.textContent) }));
  const FIELDS = { navFete: "nav", fKick: "kick", fH1: "h1", fLead: "lead", fCta: "cta", fTitle: "title", fText: "text", fTipT: "tipT", fTip: "tip" };
  for (const [id, f] of Object.entries(FIELDS)) {
    const el = document.getElementById(id);
    zones.push({
      el, key: () => TBF.fete + "." + f,
      def: () => (f === "h1" ? h1Txt(FETES[TBF.fete].h1) : FETES[TBF.fete][f]),
      // grand titre : le mot en couleur (<em>) est gardé sous la forme *mot*
      get: () => {
        if (f !== "h1") return line(el.textContent);
        const c = el.cloneNode(true);
        c.querySelectorAll("em").forEach((e) => e.replaceWith("*" + e.textContent + "*"));
        return line(c.textContent);
      },
    });
  }
  const list = $("#fList");
  zones.push({ el: list, key: () => "coffret", def: () => TBF.coffretListe().join("\n"), get: () => list.innerText.split("\n").map(line).filter(Boolean).join("\n") });
  // Bandeau : arrêté et mis sur une seule ligne, éléments séparés par « · »
  const mq = $("#mq");
  mq.innerHTML = `<span id="edMq"></span>`;
  const edMq = $("#edMq");
  edMq.textContent = (T.bandeau ? T.bandeau.split("\n") : BANDEAU).join(" · ");
  zones.push({ el: edMq, key: () => "bandeau", def: () => BANDEAU.join("\n"), get: () => edMq.textContent.split("·").map(line).filter(Boolean).join("\n") });

  const multi = (el) => el === list || el === $("#fH1");
  for (const z of zones) {
    try { z.el.contentEditable = multi(z.el) ? "true" : "plaintext-only"; } catch { z.el.contentEditable = "true"; }
    z.el.spellcheck = true;
  }

  const collect = () => {
    for (const z of zones) {
      const v = z.get(), k = z.key();
      if (v && v !== z.def()) T[k] = v; else delete T[k];
    }
  };
  const mark = () => zones.forEach((z) => { const v = z.get(); z.el.classList.toggle("ed-mod", !!v && v !== z.def()); });
  let saved = JSON.stringify(T);
  const dirty = () => { collect(); return JSON.stringify(T) !== saved; };

  // Barre du mode modification
  document.documentElement.classList.add("edition");
  const css = document.createElement("style");
  css.textContent = `.edition [contenteditable]{outline:2px dashed #c06a00;outline-offset:3px;border-radius:4px;cursor:text}
.edition [contenteditable]:hover{background:rgba(240,164,34,.14)}
.edition [contenteditable]:focus{outline-style:solid;background:#fff8e6;color:#1d1a17}
.edition [contenteditable].ed-mod{outline-color:#2f9e5b}
.edition .mq{animation:none!important;transform:none!important;width:auto;padding:0 20px}
.edition body{padding-bottom:110px}
#edBar{position:fixed;left:12px;right:12px;bottom:12px;z-index:1000;background:#1d1a17;color:#fff;border-radius:18px;padding:10px 14px;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;box-shadow:0 8px 30px rgba(0,0,0,.3);font:15px "DM Sans",sans-serif}
#edBar b{color:#f0a422}#edBar .sp{flex:1}#edBar small{color:#cfc6b8}
#edBar select,#edBar button{font:inherit;border-radius:999px;min-height:40px;padding:0 14px;border:0}
#edBar select{background:#fff;color:#1d1a17}
#edBar .ok{background:#f0a422;color:#1d1a17;font-weight:800}#edBar .gh{background:transparent;color:#fff;border:2px solid #5a524a}
#edMsg{min-width:0}`;
  document.head.append(css);
  const bar = document.createElement("div");
  bar.id = "edBar";
  bar.innerHTML = `<div><b>Mode modification</b><br><small>Cliquez sur un texte encadré pour le changer. Un texte vidé reprend l’original.</small></div>
<label><small>Voir les textes de </small><select id="edFete">${Object.entries(FETES).map(([k, f]) => `<option value="${k}"${k === TBF.fete ? " selected" : ""}>${f.nav}</option>`).join("")}</select></label>
<span class="sp"></span><small id="edMsg" role="status"></small>
<button type="button" class="gh" id="edQuit">Quitter</button><button type="button" class="ok" id="edSave">Enregistrer</button>`;
  document.body.append(bar);
  mark();

  // Les liens et boutons de la page ne réagissent pas pendant la modification (on clique pour écrire)
  document.addEventListener("click", (e) => {
    if (e.target.closest("#edBar")) return;
    if (e.target.closest("a,button")) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  document.addEventListener("paste", (e) => {
    if (!e.target.closest || !e.target.closest("[contenteditable]")) return;
    e.preventDefault();
    document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
  });
  document.addEventListener("keydown", (e) => {
    const el = e.target.closest && e.target.closest("[contenteditable]");
    if (el && e.key === "Enter" && el !== list) { e.preventDefault(); el.blur(); }
  });
  document.addEventListener("input", () => { mark(); $("#edMsg").textContent = ""; });

  $("#edFete").addEventListener("change", (e) => { collect(); TBF.applyFete(e.target.value); mark(); });
  $("#edSave").addEventListener("click", async () => {
    collect();
    $("#edMsg").textContent = "Enregistrement…";
    try {
      const r = await fetch("/api/admin/settings", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ textes: T }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Erreur");
      saved = JSON.stringify(T);
      $("#edMsg").textContent = "C’est en ligne ✓";
    } catch (err) { $("#edMsg").textContent = err.message; }
  });
  $("#edQuit").addEventListener("click", () => {
    if (dirty() && !confirm("Vos changements ne sont pas enregistrés. Quitter quand même ?")) return;
    saved = JSON.stringify(T);
    location.href = "gestion.html";
  });
  addEventListener("beforeunload", (e) => { if (dirty()) e.preventDefault(); });
})();
