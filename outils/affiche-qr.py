"""Affiche A5 « scannez-moi » pour Two Bees Free.
QR code (correction H) vers le site, abeille du logo au centre, décor miel / abeilles / fleurs.
Sortie : affiche.svg (1480 x 2100 = A5 à 10 px/mm), puis rendu PNG/PDF par Chrome.
Usage : python3 affiche.py [URL] [noel]
"""
import sys, re, math, cv2, numpy as np

URL = sys.argv[1] if len(sys.argv) > 1 else "https://two-bees-free.pages.dev"
NOEL = len(sys.argv) > 2 and sys.argv[2] == "noel"
INK, HONEY, AMBER, CREAM, RED, PINE = "#1d1a17", "#f0b92a", "#e39a2d", "#fffaf0", "#c8352d", "#2e5e4a"
W, H = 1480, 2100

# --- QR code ---
p = cv2.QRCodeEncoder.Params(); p.correction_level = cv2.QRCodeEncoder_CORRECT_LEVEL_H
m = cv2.QRCodeEncoder.create(p).encode(URL)
q = (m < 128).astype(np.uint8)
ys, xs = np.nonzero(q); q = q[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
N = q.shape[0]

def inner_svg(path):
    s = open(path).read()
    vb = re.search(r'viewBox="([^"]+)"', s).group(1)
    body = re.sub(r"^.*?<svg[^>]*>", "", s, flags=re.S).rsplit("</svg>", 1)[0]
    return vb, body

LOGO_VB, LOGO = inner_svg("/home/claude/two-bees-free/public/logo-abeille.svg")
ICON_VB, ICON = inner_svg("/home/claude/two-bees-free/public/logo-abeille-icone.svg")
TW, TH = map(float, open("/home/claude/qr/titre_dims.txt").read().split())
TITRE = open("/home/claude/qr/titre_path.txt").read()

def hexpts(cx, cy, r, rot=0):
    return " ".join(f"{cx + r * math.sin(math.radians(a + rot)):.1f},{cy - r * math.cos(math.radians(a + rot)):.1f}" for a in range(0, 360, 60))

def qr_svg(x0, y0, size):
    quiet = 3
    mod = size / (N + 2 * quiet)
    ox, oy = x0 + quiet * mod, y0 + quiet * mod
    c = N // 2
    hole = 3  # modules libres autour du centre : 7 x 7, soit ~4,5 % du code (la correction H tolère 30 %)
    out = []
    finders = [(0, 0), (N - 7, 0), (0, N - 7)]
    def in_finder(r, k):
        return any(fr <= r < fr + 7 and fk <= k < fk + 7 for fk, fr in finders)
    for r in range(N):
        for k in range(N):
            if not q[r, k] or in_finder(r, k): continue
            if abs(r - c) <= hole and abs(k - c) <= hole: continue
            out.append(f'<rect x="{ox + k * mod + mod * .03:.1f}" y="{oy + r * mod + mod * .03:.1f}" width="{mod * .94:.1f}" height="{mod * .94:.1f}" rx="{mod * .22:.1f}"/>')
    for fk, fr in finders:
        X, Y = ox + fk * mod, oy + fr * mod
        out.append(f'<rect x="{X + mod * .5:.1f}" y="{Y + mod * .5:.1f}" width="{mod * 6:.1f}" height="{mod * 6:.1f}" rx="{mod * 1.1:.1f}" fill="none" stroke="{INK}" stroke-width="{mod:.1f}"/>')
        out.append(f'<rect x="{X + mod * 2:.1f}" y="{Y + mod * 2:.1f}" width="{mod * 3:.1f}" height="{mod * 3:.1f}" rx="{mod * .5:.1f}" fill="{INK}"/>')
    cx, cy = ox + (c + .5) * mod, oy + (c + .5) * mod
    lw = mod * 6.6
    vbw, vbh = map(float, ICON_VB.split()[2:])
    lh = lw * vbh / vbw
    out.append(f'<svg x="{cx - lw / 2:.1f}" y="{cy - lh / 2:.1f}" width="{lw:.1f}" height="{lh:.1f}" viewBox="{ICON_VB}">{ICON}</svg>')
    return f'<g fill="{INK}">' + "".join(out) + "</g>"

def bee(x, y, s, rot=0, flip=False):
    sx = -1 if flip else 1
    return f'''<g transform="translate({x} {y}) rotate({rot}) scale({sx * s} {s})" stroke="{INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <ellipse cx="-4" cy="-16" rx="9" ry="15" transform="rotate(-20 -4 -16)" fill="#fff"/><ellipse cx="9" cy="-14" rx="8" ry="13" transform="rotate(22 9 -14)" fill="#fff"/>
      <ellipse cx="0" cy="0" rx="22" ry="15" fill="{HONEY}"/>
      <path d="M-6 -14c-4 9-4 19 0 28M5 -14.5c-3.5 9-3.5 20 0 29" fill="none" stroke-width="6"/>
      <circle cx="25" cy="-4" r="10" fill="{INK}"/><circle cx="28" cy="-7" r="2.6" fill="#fff" stroke="none"/>
      <path d="M30 -12c4-9 10-11 13-8M24 -13c1-9 6-13 10-11" fill="none" stroke-width="2"/>
      <path d="M-22 0l-9 4 9 4z" fill="{INK}"/></g>'''

def flower(x, y, s, col):
    pet = "".join(f'<ellipse cx="0" cy="-14" rx="8" ry="14" transform="rotate({a})" fill="{col}"/>' for a in range(0, 360, 72))
    return f'<g transform="translate({x} {y}) scale({s})" stroke="{INK}" stroke-width="2.2">{pet}<circle r="8" fill="{HONEY}"/></g>'

def sprig(x, y, s, rot):  # branche de sapin (version Noël)
    needles = "".join(f'<path d="M{i * 14} 0l-10 {-12 if j else 12}" />' for i in range(1, 9) for j in (0, 1))
    return f'<g transform="translate({x} {y}) rotate({rot}) scale({s})" stroke="{PINE}" stroke-width="4" stroke-linecap="round" fill="none"><path d="M0 0h126" stroke="#6e4a2a" stroke-width="5"/>{needles}</g>'

def snow(x, y, s):
    return f'<g transform="translate({x} {y}) scale({s})" stroke="#9fb6c9" stroke-width="3" stroke-linecap="round"><path d="M0 -14v28M-12 -7l24 14M-12 7l24-14"/></g>'

# --- décor de fond : alvéoles ---
cells = []
for r in range(-1, 19):
    for k in range(-1, 12):
        cx = k * 140 + (70 if r % 2 else 0); cy = r * 121
        cells.append(f'<polygon points="{hexpts(cx, cy, 78, 30)}"/>')
fond = f'<g fill="none" stroke="#f3e5c6" stroke-width="3">{"".join(cells)}</g>'

# --- titre ---
tw = 760; ts = tw / TW; th = TH * ts
lvw, lvh = map(float, LOGO_VB.split()[2:])
logo_h = 185; logo_w = logo_h * lvw / lvh
top = 85
E = 50 if NOEL else 0   # à Noël, le traîneau prend le haut : on descend un peu le reste
LX = W - 120 - logo_w if NOEL else W / 2 - logo_w / 2
head = f'''
<svg x="{LX:.1f}" y="{top}" width="{logo_w:.1f}" height="{logo_h}" viewBox="{LOGO_VB}">{LOGO}</svg>
<g transform="translate({W / 2 - tw / 2:.1f} {top + logo_h + 30 + E}) scale({ts:.4f})"><path d="{TITRE}" fill="{INK}" fill-rule="evenodd"/></g>
<text x="{W / 2}" y="{top + logo_h + 30 + E + th + 62:.0f}" text-anchor="middle" font-family="DM Sans" font-weight="600" font-size="38" fill="#5f574e" letter-spacing="1">Apiculteurs récoltants · Sainte-Euphémie (01)</text>'''

hy = top + logo_h + 30 + E + th + 140
accroche = ("Nos douceurs de Noël", "à portée de téléphone !") if NOEL else ("Le miel de nos ruches", "à portée de téléphone !")
titre = f'''<text x="{W / 2}" y="{hy:.0f}" text-anchor="middle" font-family="DM Sans" font-weight="800" font-size="74" fill="{INK}">{accroche[0]}</text>
<text x="{W / 2}" y="{hy + 84:.0f}" text-anchor="middle" font-family="DM Sans" font-weight="800" font-size="74" fill="{RED if NOEL else AMBER}">{accroche[1]}</text>'''

# --- carte du QR ---
qs = 680 - E; qx = W / 2 - qs / 2; qy = hy + 170
card = f'''
<rect x="{qx - 34}" y="{qy - 34}" width="{qs + 68}" height="{qs + 68}" rx="56" fill="{INK}" transform="translate(16 18)"/>
<rect x="{qx - 34}" y="{qy - 34}" width="{qs + 68}" height="{qs + 68}" rx="56" fill="#fff" stroke="{INK}" stroke-width="7"/>
<rect x="{qx - 14}" y="{qy - 14}" width="{qs + 28}" height="{qs + 28}" rx="40" fill="none" stroke="{HONEY}" stroke-width="10"/>
<path d="M{qx + 60} {qy - 37}c0 34 14 60 26 60s20-26 20-60M{qx + 160} {qy - 37}c0 20 8 36 16 36s14-16 14-36M{qx + qs - 150} {qy - 37}c0 46 16 80 30 80s22-34 22-80" fill="{HONEY}" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>
{qr_svg(qx, qy, qs)}'''

# --- abeilles autour + trajet en pointillés ---
vol = f'''<path d="M{qx - 120} {qy + 120}c-90 120 40 210-30 330M{qx + qs + 150} {qy + qs - 160}c90-90-20-180 50-300" fill="none" stroke="{INK}" stroke-width="4" stroke-dasharray="4 16" stroke-linecap="round"/>
{bee(qx - 115, qy + 95, 2.0, -20)}{bee(qx + qs + 125, qy + qs - 120, 1.7, 15, True)}{bee(qx + qs + 110, qy + 70, 1.3, 25)}'''

# --- 3 étapes ---
sy = qy + qs + 138
def step(cx, n, label1, label2, icon):
    return f'''<g><circle cx="{cx}" cy="{sy}" r="62" fill="{HONEY}" stroke="{INK}" stroke-width="5"/>{icon}
<circle cx="{cx - 48}" cy="{sy - 48}" r="22" fill="{INK}"/><text x="{cx - 48}" y="{sy - 39}" text-anchor="middle" font-family="DM Sans" font-weight="800" font-size="26" fill="#fff">{n}</text>
<text x="{cx}" y="{sy + 112}" text-anchor="middle" font-family="DM Sans" font-weight="800" font-size="34" fill="{INK}">{label1}</text>
<text x="{cx}" y="{sy + 152}" text-anchor="middle" font-family="DM Sans" font-weight="600" font-size="30" fill="#5f574e">{label2}</text></g>'''
cam = lambda cx: f'<g transform="translate({cx} {sy})" fill="#fff" stroke="{INK}" stroke-width="5" stroke-linejoin="round"><rect x="-34" y="-20" width="68" height="46" rx="9"/><path d="M-14 -20l6-10h16l6 10" /><circle cy="3" r="13"/></g>'
phone = lambda cx: f'<g transform="translate({cx} {sy})" stroke="{INK}" stroke-width="5" stroke-linejoin="round"><rect x="-22" y="-38" width="44" height="76" rx="9" fill="#fff"/><g fill="{INK}" stroke="none"><rect x="-12" y="-20" width="10" height="10"/><rect x="2" y="-20" width="10" height="10"/><rect x="-12" y="-6" width="10" height="10"/><rect x="6" y="0" width="6" height="6"/></g><path d="M-6 26h12" stroke-linecap="round"/></g>'
tap = lambda cx: f'<g transform="translate({cx} {sy + 4})" fill="#fff" stroke="{INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M-6 26v-46a7 7 0 0 1 14 0v26l14 3c7 2 10 7 9 13l-4 18h-27l-12-16c-4-5 2-11 7-7z"/><path d="M-22 -30l-8-6M20 -30l8-6M1 -44v-10" fill="none"/></g>'
steps = step(W / 2 - 430, 1, "Ouvrez", "l’appareil photo", cam(W / 2 - 430)) + step(W / 2, 2, "Visez", "le code", phone(W / 2)) + step(W / 2 + 430, 3, "Touchez", "le lien", tap(W / 2 + 430))

# --- bas ---
by = H - 270
bas = f'''<path d="M0 {by}c120-36 240 30 370 0s250-34 370 0 250 30 370 0 250-34 370 0V{H}H0z" fill="{HONEY}" stroke="{INK}" stroke-width="6"/>
<text x="{W / 2}" y="{by + 112}" text-anchor="middle" font-family="DM Sans" font-weight="800" font-size="42" fill="{INK}">Miel · Pains d’épices · Nougats · Bonbons · Bougies</text>
<text x="{W / 2}" y="{by + 172}" text-anchor="middle" font-family="DM Sans" font-weight="600" font-size="33" fill="{INK}">Commandez en ligne · retrait à Sainte-Euphémie ou livraison proche</text>'''

deco = ("" if NOEL else flower(150, 470, 2.0, "#fff")) + flower(1340, 560, 1.6, "#f6b8c8") + flower(110, by - 60, 1.5, "#f6b8c8") + flower(1380, by - 90, 1.9, "#fff")
def traineau():
    js = open("/home/claude/two-bees-free/public/fetes-fx.js").read()
    a = js.index("crosser(() => svg(250, 96, `") + len("crosser(() => svg(250, 96, `")
    b = js.index("`)", a)
    body = js[a:b]
    body = body.replace('class="trail"', '')
    # abeilles de trait (dans le site : symbole #i-linebee) -> abeilles de l'affiche, tournées vers la gauche
    body = body.replace("${BEE(0, 30, 34, true)}", bee(17, 45, 0.46, 0, True)).replace("${BEE(26, 14, 30, true)}", bee(41, 28, 0.4, 0, True))
    return body

if NOEL:
    deco += f'<g transform="translate(70 26) scale(3.7)">{traineau()}</g>'
    deco += sprig(1500, 330, 1.6, 160) + sprig(1500, 60, 2.2, 160) + "".join(snow(x, y, s) for x, y, s in [(1040, 330, 1.4), (300, 700, 1.2), (1240, 760, 1.4), (140, 1150, 1.5), (1360, 1250, 1.2), (220, 1800, 1.1), (1290, 1730, 1.6)])

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">
<rect width="{W}" height="{H}" fill="{CREAM}"/>{fond}{deco}{head}{titre}{vol}{card}{steps}{bas}
<rect x="22" y="22" width="{W - 44}" height="{H - 44}" rx="40" fill="none" stroke="{INK}" stroke-width="8"/>
</svg>'''
open(f"/home/claude/qr/affiche{'-noel' if NOEL else ''}.svg", "w").write(svg)
# QR seul (sans décor) pour d'autres usages : étiquettes, cartes de visite
qsvg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800"><rect width="800" height="800" rx="60" fill="#fff"/>{qr_svg(0, 0, 800)}</svg>'
open("/home/claude/qr/qr-two-bees-free.svg", "w").write(qsvg)
print("ok", N, "modules")
