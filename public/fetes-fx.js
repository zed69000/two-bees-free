// Animations spéciales de chaque fête, en plus des flocons / cœurs / pétales de index.html.
// Une idée par fête, toujours interactive (on peut toucher) :
//   noel     : le Père Noël passe dans son traîneau tiré par deux abeilles ; on le touche → « Ho ho ho ! » et pluie de cadeaux
//   valentin : on touche le haut de page → gerbe de cœurs ; une abeille passe avec un ballon cœur
//   paques   : chasse aux œufs, 3 œufs cachés dans la page ; chaque œuf trouvé éclot (poussin)
//   meres / saison : des fleurs poussent en bas du visuel ; on en touche une → pluie de pétales
//   peres    : un avion en papier traîne une banderole « Bonne fête papa ! » ; on le touche → looping
//   recolte  : des gouttes de miel coulent du haut ; on en touche une → elle s'écrase en éclaboussure
// Tout s'arrête si le visiteur a demandé moins d'animations (sauf la chasse aux œufs, sans mouvement).
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const R = Math.random;
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  let layer, timers = [], raf = 0, stops = [];

  const css = document.createElement("style");
  css.textContent = `
#fx2{position:absolute;inset:0;z-index:3;pointer-events:none;overflow:hidden}
#fx2 .trail{animation:tw .8s ease-in-out infinite alternate}@keyframes tw{to{opacity:.25}}
#fx2 .bank{position:absolute;left:0;bottom:0;width:100%;height:46px}
#fx2 .tap{pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}
.fxs{position:absolute;left:0;top:0;will-change:transform;overflow:visible;transform-origin:50% 50%;max-width:none}
.bubble{position:absolute;background:#fff;border:2px solid #1d1a17;border-radius:14px;padding:4px 10px;font:700 15px/1.2 "DM Sans",system-ui,sans-serif;color:#b5322b;white-space:nowrap;animation:pop .25s ease-out;pointer-events:none}
@keyframes pop{from{transform:scale(.4);opacity:0}}
.drop1{position:absolute;width:var(--s);height:var(--s);background:var(--img) center/contain no-repeat;pointer-events:none;animation:dropfall var(--d) cubic-bezier(.45,0,.9,.6) forwards}
@keyframes dropfall{to{transform:translate(var(--x),var(--y)) rotate(var(--r));opacity:0}}
.flower{position:absolute;bottom:-4px;width:var(--w);height:calc(var(--w)*2.2);transform-origin:50% 100%;animation:sway 4s ease-in-out infinite alternate}
.flower .stem{stroke-dasharray:120;stroke-dashoffset:120;animation:grow 1.6s ease-out forwards}
.flower .head{transform-origin:50% 22%;transform:scale(0);animation:bloom .7s 1.3s cubic-bezier(.3,1.6,.5,1) forwards}
@keyframes grow{to{stroke-dashoffset:0}}@keyframes bloom{to{transform:scale(1)}}
@keyframes sway{from{transform:rotate(-3deg)}to{transform:rotate(3deg)}}
.egg{position:absolute;width:34px;height:42px;z-index:6;cursor:pointer;filter:drop-shadow(0 3px 3px #0002);animation:wob 3s ease-in-out infinite}
@keyframes wob{0%,80%,100%{transform:rotate(0)}85%{transform:rotate(-10deg)}90%{transform:rotate(9deg)}95%{transform:rotate(-5deg)}}
.egg.found{animation:none;cursor:default}
.drip1{position:absolute;top:-6px;width:26px;height:48px;transform-origin:50% 0;animation:dripgrow var(--d) ease-in forwards}
@keyframes dripgrow{0%{transform:scaleY(.2)}60%{transform:scaleY(1)}100%{transform:translateY(var(--y)) scaleY(1.1)}}
#fxToast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:50;background:#1d1a17;color:#fff;border-radius:999px;padding:10px 18px;font:600 15px/1.3 "DM Sans",system-ui,sans-serif;box-shadow:0 10px 30px #0004;transition:opacity .3s;max-width:92vw;text-align:center}
`;
  document.head.append(css);

  const svg = (w, h, body, cls = "fxs") => {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", `0 0 ${w} ${h}`);
    s.setAttribute("class", cls);
    s.setAttribute("width", w); s.setAttribute("height", h);
    s.innerHTML = body;
    return s;
  };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const W = () => layer.clientWidth, H = () => layer.clientHeight;

  function toast(msg) {
    let t = document.getElementById("fxToast");
    if (!t) { t = document.createElement("div"); t.id = "fxToast"; t.setAttribute("role", "status"); document.body.append(t); }
    t.textContent = msg; t.style.opacity = 1;
    clearTimeout(t._h); t._h = setTimeout(() => (t.style.opacity = 0), 2800);
  }
  function bubble(x, y, text) {
    const b = document.createElement("div");
    b.className = "bubble"; b.textContent = text;
    b.style.left = Math.max(6, Math.min(W() - 140, x)) + "px"; b.style.top = Math.max(6, y) + "px";
    layer.append(b); later(() => b.remove(), 1600);
  }
  // petits objets qui tombent ou jaillissent depuis un point
  function burst(x, y, img, n, { up = false, size = [14, 24] } = {}) {
    for (let i = 0; i < n; i++) {
      const d = document.createElement("i");
      d.className = "drop1";
      const s = size[0] + R() * (size[1] - size[0]);
      d.style.cssText = `left:${x - s / 2}px;top:${y - s / 2}px;--s:${s}px;--img:${img};--d:${1.2 + R()}s;--x:${(R() - .5) * 220}px;--y:${up ? -(80 + R() * 160) : 140 + R() * 200}px;--r:${(R() - .5) * 360}deg`;
      layer.append(d); later(() => d.remove(), 2400);
    }
  }
  const IMG = (b) => "url(\"data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">' + b + "</svg>") + "\")";
  const GIFT = [IMG('<rect x="2" y="7" width="16" height="12" rx="1.5" fill="#b5322b" stroke="#1d1a17"/><rect x="1" y="4" width="18" height="4" fill="#d9483f" stroke="#1d1a17"/><path d="M10 4v15" stroke="#f0a422" stroke-width="2.5"/>'),
    IMG('<rect x="2" y="7" width="16" height="12" rx="1.5" fill="#2e5e4a" stroke="#1d1a17"/><rect x="1" y="4" width="18" height="4" fill="#3d7a60" stroke="#1d1a17"/><path d="M10 4v15" stroke="#f0a422" stroke-width="2.5"/>'),
    IMG('<rect x="2" y="7" width="16" height="12" rx="1.5" fill="#f0a422" stroke="#1d1a17"/><rect x="1" y="4" width="18" height="4" fill="#f6c453" stroke="#1d1a17"/><path d="M10 4v15" stroke="#b5322b" stroke-width="2.5"/>')];
  const HEART = IMG('<path d="M10 18S1 12 1 6.5A4.5 4.5 0 0 1 10 4a4.5 4.5 0 0 1 9 2.5C19 12 10 18 10 18z" fill="#d2456a"/>');
  const PETAL = (c) => IMG(`<ellipse cx="10" cy="10" rx="5" ry="9" fill="${c}" transform="rotate(30 10 10)"/>`);
  const STAR = IMG('<path d="M10 1l2.6 6 6.4.6-4.9 4.2 1.5 6.3L10 14.8 4.4 18.1l1.5-6.3L1 7.6l6.4-.6z" fill="#f0a422" stroke="#1d1a17" stroke-width=".8"/>');
  const BEE = (x, y, w, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1)"><use href="#i-linebee" width="${w}" height="${w * .87}" x="${flip ? -w : 0}"/></g>`;

  // un objet qui traverse le visuel en ondulant ; revient régulièrement
  function crosser(make, { every = 20000, first = 2500, dur = 11000, wave = 18, onTap } = {}) {
    const run = () => {
      const el = make(); el.classList.add("tap"); layer.append(el);
      const w = el.getBoundingClientRect().width || 200, y0 = H() * (.12 + R() * .2), t0 = performance.now();
      let loop = 0;
      el.addEventListener("click", (e) => { e.stopPropagation(); onTap && onTap(el, e); loop = performance.now(); });
      const step = (t) => {
        const k = (t - t0) / dur;
        if (k >= 1 || !el.isConnected) { el.remove(); return; }
        const x = W() + 20 - k * (W() + w + 60);
        let y = y0 + Math.sin(k * Math.PI * 4) * wave, rot = Math.cos(k * Math.PI * 4) * 4;
        if (loop) { const l = (t - loop) / 900; if (l < 1) { y -= Math.sin(l * Math.PI) * 60; rot -= l * 360; } else loop = 0; }
        el.style.transform = `translate(${x}px,${y}px) rotate(${rot}deg)`;
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      later(run, every);
    };
    later(run, first);
  }

  // ---------- les fêtes ----------
  const FETES = {
    noel() {
      const bank = svg(1200, 60, `<path d="M0 34c60-14 110 6 170-6s90-18 150-4 110 14 170 2 100-20 170-8 110 16 170 4 120-14 170-4 90 8 150 0V60H0z" fill="#fff"/><path d="M0 34c60-14 110 6 170-6s90-18 150-4 110 14 170 2 100-20 170-8 110 16 170 4 120-14 170-4 90 8 150 0" fill="none" stroke="#c9d7e3" stroke-width="2" vector-effect="non-scaling-stroke"/>
        <path d="M60 40c20-4 40-2 60 2M420 34c30-6 60-4 80 2M820 36c30-5 50-3 70 2" stroke="#dde7ef" stroke-width="3" fill="none" stroke-linecap="round"/>`, "bank");
      bank.setAttribute("preserveAspectRatio", "none"); layer.append(bank);
      crosser(() => svg(250, 96, `
        <g class="trail" fill="#f0a422" stroke="#1d1a17" stroke-width=".7">
          <path d="M210 50l2 5 5 .5-4 3 1.3 5-4.3-2.8-4.3 2.8 1.3-5-4-3 5-.5z"/>
          <path d="M228 38l1.4 3.4 3.6.4-2.8 2.2 1 3.6-3.2-2-3.2 2 1-3.6-2.8-2.2 3.6-.4z"/>
          <circle cx="222" cy="66" r="2"/><circle cx="240" cy="56" r="1.4"/>
        </g>
        <path d="M83 47 Q52 46 26 44M83 48 Q52 60 26 54" stroke="#7a5a2a" stroke-width="1.4" fill="none"/>
        ${BEE(0, 30, 34, true)}${BEE(26, 14, 30, true)}
        <g transform="translate(70 6)" stroke="#1d1a17" stroke-linejoin="round" stroke-linecap="round">
          <path d="M62 52c-4-16 6-26 16-26s18 10 14 26z" fill="#a8682a" stroke-width="1.6"/>
          <rect x="68" y="16" width="11" height="10" rx="1" fill="#2e5e4a" stroke-width="1.3"/><path d="M73.5 16v10M68 21h11" stroke="#f0a422" stroke-width="2"/>
          <rect x="79" y="20" width="9" height="8" rx="1" fill="#f0a422" stroke-width="1.3"/><path d="M83.5 20v8" stroke="#b5322b" stroke-width="2"/>
          <ellipse cx="44" cy="14" rx="6" ry="11" transform="rotate(25 44 14)" fill="#fff" fill-opacity=".92" stroke-width="1.3"/>
          <ellipse cx="52" cy="17" rx="5" ry="9" transform="rotate(40 52 17)" fill="#fff" fill-opacity=".92" stroke-width="1.3"/>
          <ellipse cx="40" cy="33" rx="15" ry="11" fill="#f6c64c" stroke-width="1.7"/>
          <path d="M38 22.5c-3 6-3 15 0 20.5M46.5 23.8c-2.5 5-2.5 13 0 18" fill="none" stroke-width="3.6"/>
          <path d="M28 34c-4 2-9 4-14 6" fill="none" stroke-width="2.2"/><circle cx="13" cy="40.5" r="2.2" fill="#1d1a17"/>
          <circle cx="24" cy="23" r="8.5" fill="#f6c64c" stroke-width="1.7"/>
          <circle cx="20.5" cy="22" r="1.4" fill="#1d1a17" stroke="none"/>
          <path d="M17.5 26q2.8 2.4 5.6 0" fill="none" stroke-width="1.3"/>
          <circle cx="26.5" cy="26" r="1.8" fill="#f09a8c" stroke="none" opacity=".8"/>
          <path d="M18 16c-4-4-9-2-8 2 1 2.5 4 1.5 3.5-.5" fill="none" stroke-width="1.3"/>
          <path d="M15.5 17c2-9 11-13 19-10 5 2 8 7 10 11l-4 2.3c-2-3-4-5-6-6.3z" fill="#c8352d" stroke-width="1.6"/>
          <circle cx="44.5" cy="19.5" r="3.2" fill="#fff" stroke-width="1.3"/>
          <path d="M15.5 17.5c5.5-3 13-3 18.5-.8" fill="none" stroke="#fff" stroke-width="4.2"/>
          <path d="M15.5 15.2c5.5-3 13-3 18.5-.8M15.5 19.8c5.5-3 13-3 18.5-.8" fill="none" stroke-width=".9"/>
          <g transform="translate(100 0) scale(-1 1)">
            <path d="M8 40h84c7 0 10 7 5 15H20C12 55 8 48 8 40z" fill="#c8352d" stroke-width="1.9"/>
            <path d="M14 46h76" stroke="#f0a422" stroke-width="2.2"/>
            <path d="M3 64h94c9 0 11-9 4-11M22 55v9M78 55v9" fill="none" stroke="#c9a43a" stroke-width="3.2"/>
          </g>
        </g>`), {
        every: 22000, first: 2000, dur: 12000,
        onTap(el) {
          const r = el.getBoundingClientRect(), L = layer.getBoundingClientRect();
          bubble(r.left - L.left + 90, r.top - L.top - 34, "Ho ho ho !");
          for (let i = 0; i < 3; i++) burst(r.left - L.left + 150, r.top - L.top + 50, GIFT[i], 3);
          burst(r.left - L.left + 120, r.top - L.top + 30, STAR, 6, { up: true, size: [10, 16] });
        },
      });
    },

    valentin() {
      layer.parentElement.addEventListener("pointerdown", heartTap);
      stops.push(() => layer.parentElement.removeEventListener("pointerdown", heartTap));
      crosser(() => svg(90, 120, `
        <path d="M45 62 Q40 80 48 96" stroke="#1d1a17" stroke-width="1.2" fill="none"/>
        <path d="M45 62S14 42 14 22A15 15 0 0 1 45 14a15 15 0 0 1 31 8c0 20-31 40-31 40z" fill="#d2456a" stroke="#1d1a17" stroke-width="1.8"/>
        <path d="M26 20c2-5 6-7 10-6" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".7"/>
        ${BEE(28, 90, 36, true)}`), {
        every: 16000, first: 1500, dur: 13000, wave: 26,
        onTap(el) { const r = el.getBoundingClientRect(), L = layer.getBoundingClientRect(); burst(r.left - L.left + 45, r.top - L.top + 40, HEART, 10, { up: true }); },
      });
      function heartTap(e) {
        if (e.target.closest("a,button,input,select,textarea,.tap")) return;
        const L = layer.getBoundingClientRect();
        burst(e.clientX - L.left, e.clientY - L.top, HEART, 8, { up: true });
      }
    },

    paques() {
      const spots = ["#top", "#boutique", "#nous"].map((s) => document.querySelector(s)).filter(Boolean);
      const colors = [["#f6b8c8", "#c2577a"], ["#bfe0c8", "#2e5e4a"], ["#f6d27a", "#d98a12"]];
      let found = 0;
      const eggs = spots.map((sec, i) => {
        const e = svg(34, 42, `<path d="M17 2C8 2 2 18 2 27a15 15 0 0 0 30 0C32 18 26 2 17 2z" fill="${colors[i][0]}" stroke="#1d1a17" stroke-width="1.6"/>
          <path d="M3 24c5-4 9 4 14 0s9 4 14 0" stroke="${colors[i][1]}" stroke-width="2.4" fill="none"/>
          <circle cx="11" cy="14" r="2" fill="${colors[i][1]}"/><circle cx="22" cy="33" r="2" fill="${colors[i][1]}"/><circle cx="24" cy="15" r="1.5" fill="#fff"/>`, "egg");
        e.setAttribute("role", "button"); e.setAttribute("aria-label", "Un œuf de Pâques caché");
        e.style.left = (i % 2 ? 4 + R() * 12 : 80 + R() * 14) + "%";
        e.style.top = (30 + R() * 50) + "%";
        if (getComputedStyle(sec).position === "static") sec.style.position = "relative";
        sec.append(e);
        e.addEventListener("click", () => {
          if (e.classList.contains("found")) return;
          e.classList.add("found"); found++;
          e.innerHTML = `<path d="M2 27a15 15 0 0 0 30 0l-5-4-5 4-5-4-5 4-5-4z" fill="${colors[i][0]}" stroke="#1d1a17" stroke-width="1.6"/>
            <circle cx="17" cy="16" r="9" fill="#f6d27a" stroke="#1d1a17" stroke-width="1.5"/><circle cx="14" cy="14" r="1.4" fill="#1d1a17"/><circle cx="20" cy="14" r="1.4" fill="#1d1a17"/><path d="M15 18l2 2 2-2z" fill="#d98a12"/>`;
          toast(found < eggs.length ? `Œuf trouvé ! ${found} sur ${eggs.length}` : "Bravo, vous avez trouvé tous les œufs ! Joyeuses Pâques");
        });
        return e;
      });
      stops.push(() => eggs.forEach((e) => e.remove()));
      later(() => found || toast("Psst… 3 œufs sont cachés dans la page"), 4000);
    },

    meres() { flowers(["#f6b8c8", "#d2456a", "#fff", "#f0a422"]); },
    saison() { flowers(["#f0a422", "#fff", "#f6d27a", "#c9a7e8"]); },

    peres() {
      crosser(() => svg(250, 64, `
        <path d="M150 32 Q140 30 134 32" stroke="#1d1a17" stroke-width="1" fill="none"/>
        <path d="M4 16h126l-6 16 6 16H4l6-16z" fill="#fff" stroke="#1d1a17" stroke-width="1.6"/>
        <text x="67" y="37" text-anchor="middle" font-family="Kaushan Script,cursive" font-size="15" fill="#9a5a1c">Bonne fête papa !</text>
        <g transform="translate(150 8)"><path d="M0 22L60 0 40 44 28 30z" fill="#fff" stroke="#1d1a17" stroke-width="1.6"/><path d="M28 30L60 0 22 24z" fill="#ebe3d5" stroke="#1d1a17" stroke-width="1.2"/></g>`), {
        every: 18000, first: 2000, dur: 10000, wave: 14,
        onTap(el) { const r = el.getBoundingClientRect(), L = layer.getBoundingClientRect(); burst(r.left - L.left + 180, r.top - L.top + 30, STAR, 8, { up: true, size: [10, 16] }); },
      });
    },

    recolte() {
      const drip = () => {
        const d = svg(16, 30, `<path d="M8 0v12c0 4 6 8 6 12a6 6 0 0 1-12 0c0-4 6-8 6-12z" fill="#f0a422" stroke="#1d1a17" stroke-width="1"/><ellipse cx="6" cy="22" rx="1.5" ry="3" fill="#fff" opacity=".6"/>`, "drip1 tap");
        const x = 5 + R() * 90;
        d.style.left = x + "%";
        d.style.setProperty("--d", 3.5 + R() * 2 + "s");
        d.style.setProperty("--y", H() + 40 + "px");
        d.addEventListener("click", (e) => {
          e.stopPropagation(); const L = layer.getBoundingClientRect(), r = d.getBoundingClientRect();
          burst(r.left - L.left + 8, r.top - L.top + 20, IMG('<circle cx="10" cy="10" r="7" fill="#f0a422" stroke="#1d1a17" stroke-width=".8"/>'), 8, { up: true, size: [6, 12] });
          d.remove();
        });
        layer.append(d); later(() => d.remove(), 6000);
        later(drip, 1200 + R() * 1800);
      };
      later(drip, 800);
    },
  };

  function flowers(cols) {
    const n = Math.max(5, Math.round(W() / 110));
    for (let i = 0; i < n; i++) {
      later(() => {
        const c = cols[i % cols.length], w = 26 + R() * 18;
        const f = svg(30, 66, `<path class="stem" d="M15 66 C13 50 17 36 15 18" stroke="#2e5e4a" stroke-width="2.4" fill="none"/>
          <path class="stem" d="M15 48c-6-2-10-6-10-10 6 0 9 4 10 8" fill="#7fa86a" stroke="#2e5e4a" stroke-width="1"/>
          <g class="head">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="15" cy="8" rx="5" ry="8" fill="${c}" stroke="#1d1a17" stroke-width="1" transform="rotate(${a} 15 15)"/>`).join("")}<circle cx="15" cy="15" r="4" fill="#f0a422" stroke="#1d1a17"/></g>`, "flower tap");
        f.style.left = ((i + .2 + R() * .6) / n) * 100 + "%";
        f.style.setProperty("--w", w + "px");
        f.style.animationDelay = -R() * 4 + "s";
        f.addEventListener("click", (e) => { e.stopPropagation(); const L = layer.getBoundingClientRect(), r = f.getBoundingClientRect(); burst(r.left - L.left + w / 2, r.top - L.top + 10, PETAL(c === "#fff" ? "#f6b8c8" : c), 9, { up: true }); });
        layer.append(f);
      }, 400 + i * 350);
    }
  }

  window.FeteExtras = {
    start(id, hero) {
      this.stop();
      if (!hero) return;
      layer = document.createElement("div"); layer.id = "fx2"; layer.setAttribute("aria-hidden", "true");
      if (getComputedStyle(hero).position === "static") hero.style.position = "relative";
      hero.append(layer);
      if (calm && id !== "paques") return;
      (FETES[id] || (() => {}))();
    },
    // petite fête autour d'un élément (inscription réussie…) : étoiles et alvéoles qui jaillissent
    cheer(el) {
      if (calm || !el) return;
      const r = el.getBoundingClientRect(), box = document.createElement("div");
      box.style.cssText = `position:fixed;left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;width:0;height:0;z-index:40;pointer-events:none`;
      document.body.append(box);
      const HEX = IMG('<path d="M10 1l8 4.5v9L10 19l-8-4.5v-9z" fill="#f0a422" stroke="#1d1a17" stroke-width="1"/>');
      for (let i = 0; i < 16; i++) {
        const d = document.createElement("i"), s = 10 + R() * 12;
        d.className = "drop1";
        d.style.cssText = `left:${-s / 2}px;top:${-s / 2}px;--s:${s}px;--img:${i % 2 ? STAR : HEX};--d:${1 + R() * .8}s;--x:${(R() - .5) * 320}px;--y:${-(60 + R() * 180)}px;--r:${(R() - .5) * 400}deg`;
        box.append(d);
      }
      setTimeout(() => box.remove(), 2200);
    },
    stop() {
      timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf);
      stops.forEach((f) => f()); stops = [];
      layer && layer.remove(); layer = null;
    },
  };
})();
