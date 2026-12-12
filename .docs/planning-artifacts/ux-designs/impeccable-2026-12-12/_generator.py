import os, sys

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
W, H = 390, 844

ICONS = {
    "moon": "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z",
    "bottle": "M10 2.5h4v3h-4z M8.5 7.5h7l-.8 2v9.5a2 2 0 0 1-2 2h-1.4a2 2 0 0 1-2-2V9.5z M9.7 13h4.6",
    "spoon": "M12 13.5v8 M12 13.5c-2.6 0-4.2-2.3-4.2-5.2S9.4 3 12 3s4.2 2.4 4.2 5.3-1.6 5.2-4.2 5.2z",
    "drop": "M12 3c3 4 6 7.3 6 11a6 6 0 0 1-12 0c0-3.7 3-7 6-11z",
    "pen": "M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4",
    "list": "M4 6h16 M4 12h16 M4 18h10",
    "user": "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5",
    "plus": "M12 5v14 M5 12h14",
    "check": "M5 12.5l4.5 4.5L19 7.5",
    "clock": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7.5V12l3 2",
    "sun": "M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
    "chev": "M9 6l6 6-6 6",
    "trash": "M4.5 7h15 M9.5 7V4.5h5V7 M6.5 7l1 13h9l1-13",
}

def icon(name, x, y, size=24, color="#000", sw=2):
    s = size / 24
    return (f'<g transform="translate({x} {y}) scale({s})" fill="none" stroke="{color}" '
            f'stroke-width="{sw / s * s:.2f}" stroke-linecap="round" stroke-linejoin="round">'
            f'<path d="{ICONS[name]}"/></g>')

def t(x, y, s, size, color, weight=400, anchor="start", family=None, extra=""):
    fam = f' font-family="{family}"' if family else ""
    return (f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" font-weight="{weight}" '
            f'text-anchor="{anchor}"{fam} {extra}>{s}</text>')

def doc(title, fonts_url, base_font, body, bg):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="{title}">
<title>{title}</title>
<style><![CDATA[
@import url('{fonts_url}');
text {{ font-family: {base_font}; font-variant-numeric: tabular-nums; }}
]]></style>
<rect width="{W}" height="{H}" fill="{bg}"/>
{body}
</svg>
'''

def statusbar(color, y=30):
    return (t(24, y, "14:30", 15, color, 600) +
            f'<rect x="334" y="{y-11}" width="24" height="12" rx="3.5" fill="none" stroke="{color}" stroke-width="1.4"/>'
            f'<rect x="336.5" y="{y-8.5}" width="15" height="7" rx="1.5" fill="{color}"/>'
            f'<rect x="359.5" y="{y-7}" width="2" height="4" rx="1" fill="{color}"/>'
            f'<path d="M309 {y-1}h3v-3h-3z M314 {y-1}h3v-6h-3z M319 {y-1}h3v-9h-3z" fill="{color}"/>')

def tabbar(active, bg, line, on, off, family=None, y=774, labels=("Oversikt", "Søvn", "Mat", "Profil")):
    icons = ["list", "moon", "spoon", "user"]
    out = f'<rect x="0" y="{y}" width="{W}" height="{H-y}" fill="{bg}"/>'
    if line:
        out += f'<rect x="0" y="{y}" width="{W}" height="1" fill="{line}"/>'
    cw = W / 4
    for i, (lab, ic) in enumerate(zip(labels, icons)):
        cx = cw * i + cw / 2
        c = on if i == active else off
        out += icon(ic, cx - 12, y + 12, 24, c, 2)
        out += t(cx, y + 52, lab, 12, c, 700 if i == active else 500, "middle", family)
    out += f'<rect x="{W/2-67}" y="{H-9}" width="134" height="5" rx="2.5" fill="#1a1a1a" opacity=".85"/>'
    return out

# Fictional demo data, Lørdag 12. desember 2026, klokka 14:30
TODAY = [  # (time, type, label, detail)
    ("13:05", "sleep_open", "Søvn", "pågår · 1 t 25 min"),
    ("12:20", "solids", "Fast føde", "avokado, brokkoli"),
    ("11:30", "breast", "Amming", "12 min · begge"),
    ("09:30", "sleep", "Søvn", "45 min · rolig"),
    ("08:00", "solids", "Fast føde", "havregrøt, ½ banan"),
    ("06:40", "bottle", "Flaske", "180 ml · erstatning"),
]
WEEK = [  # day, date, sleep total, meals
    ("Fre", "11.", "13 t 40 min", 7),
    ("Tor", "10.", "12 t 55 min", 6),
    ("Ons", "9.", "13 t 20 min", 7),
    ("Tir", "8.", "14 t 05 min", 6),
    ("Man", "7.", "12 t 30 min", 7),
    ("Søn", "6.", "13 t 15 min", 6),
]
TYPE_ICON = {"sleep": "moon", "sleep_open": "moon", "solids": "spoon", "breast": "drop", "bottle": "bottle"}

# ---------------------------------------------------------------- A: Kartong (assigned)
def design_kartong():
    blue, ink, sub, rule, bg, yellow = "#2456d6", "#0f1f4d", "#4b5b86", "#c8d2ee", "#f8faff", "#ffd84a"
    F = "'Archivo', sans-serif"
    b = f'<rect width="{W}" height="350" fill="{blue}"/>'
    b += statusbar("#ffffff")
    b += t(24, 78, "Barneloggen", 15, "#dbe5ff", 700, extra='letter-spacing=".02em"')
    b += f'<circle cx="350" cy="72" r="18" fill="#ffffff" opacity=".16"/>' + t(350, 78, "E", 16, "#fff", 800, "middle")
    b += t(22, 150, "Emma", 64, "#ffffff", 900, extra='letter-spacing="-.03em" style="font-stretch:112%"')
    b += t(24, 180, "9 måneder · lørdag 12. desember", 15, "#dbe5ff", 500)
    # open sleep panel
    b += f'<rect x="16" y="204" width="358" height="120" rx="18" fill="#ffffff"/>'
    b += icon("moon", 34, 222, 20, blue, 2.2) + t(62, 238, "Sover nå", 15, blue, 800)
    b += t(34, 290, "1 t 25 min", 40, ink, 900, extra='letter-spacing="-.02em"')
    b += t(34, 310, "siden 13:05", 13, sub, 500)
    b += f'<rect x="246" y="262" width="112" height="48" rx="24" fill="{yellow}"/>' + t(302, 291, "Våknet", 17, ink, 800, "middle")
    # quick actions
    b += f'<rect x="16" y="366" width="172" height="52" rx="26" fill="{ink}"/>' + icon("spoon", 40, 380, 22, "#fff", 2.2) + t(70, 398, "Nytt måltid", 16, "#fff", 700)
    b += f'<rect x="200" y="366" width="174" height="52" rx="26" fill="#fff" stroke="{rule}" stroke-width="1.5"/>' + icon("pen", 222, 381, 20, ink, 2) + t(250, 398, "Skriv en setning", 15, ink, 700)
    # signature: per-døgn panel (nutrition table)
    y = 446
    b += f'<rect x="16" y="{y}" width="358" height="176" rx="4" fill="#ffffff" stroke="{ink}" stroke-width="2"/>'
    b += t(30, y + 32, "I dag, per døgn", 22, ink, 900, extra='letter-spacing="-.01em"')
    b += f'<rect x="30" y="{y+44}" width="330" height="8" fill="{ink}"/>'
    rows = [("Søvn", "2 t 10 min", True), ("Måltider", "4", False), ("  herav flaske", "180 ml", False), ("Nye matvarer", "1 · avokado", True)]
    ry = y + 74
    for i, (k, v, bold) in enumerate(rows):
        indent = k.startswith("  ")
        b += t(46 if indent else 30, ry, k.strip(), 15, ink if not indent else sub, 800 if bold else 500)
        b += t(360, ry, v, 15, ink, 800 if bold else 600, "end")
        if i < len(rows) - 1:
            b += f'<rect x="30" y="{ry+12}" width="330" height="{1.5 if not rows[i+1][0].startswith("  ") else .8}" fill="{ink if not rows[i+1][0].startswith("  ") else rule}"/>'
        ry += 30
    # week
    y = 652
    b += t(24, y, "Siste 7 dager", 18, ink, 900)
    b += t(366, y, "Se alt", 14, blue, 700, "end")
    ry = y + 30
    for d, date, sl, m in WEEK[:3]:
        b += t(24, ry, f"{d} {date}", 15, ink, 700) + t(110, ry, sl, 15, ink, 600) + t(366, ry, f"{m} måltider", 14, sub, 500, "end")
        b += f'<rect x="24" y="{ry+11}" width="342" height="1" fill="{rule}"/>'
        ry += 34
    b += tabbar(0, "#ffffff", rule, blue, sub)
    return doc("Barneloggen – Kartong", "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..900&display=swap", F, b, bg)

# ---------------------------------------------------------------- B: Langtidsvarsel (meteogram)
def design_meteogram():
    bg, ink, sub, grid, sky, amber, card = "#eef5fb", "#0e2a45", "#4f6a85", "#d6e4f0", "#2a78d2", "#f39a12", "#ffffff"
    F = "'Figtree', sans-serif"
    b = statusbar(ink)
    b += t(24, 86, "Emma", 30, ink, 800, extra='letter-spacing="-.02em"')
    b += t(24, 110, "Lørdag 12. desember · 9 mnd", 14, sub, 500)
    b += f'<circle cx="348" cy="86" r="20" fill="{card}" stroke="{grid}"/>' + icon("user", 338, 76, 20, ink, 2)
    # now card
    b += f'<rect x="16" y="130" width="358" height="86" rx="16" fill="{card}"/>'
    b += f'<rect x="32" y="150" width="44" height="44" rx="12" fill="#e3effb"/>' + icon("moon", 42, 160, 24, sky, 2.2)
    b += t(90, 168, "Sover nå", 17, ink, 800) + t(90, 190, "1 t 25 min, siden 13:05", 14, sub, 500)
    b += f'<rect x="262" y="149" width="96" height="46" rx="12" fill="{sky}"/>' + t(310, 178, "Våknet", 16, "#fff", 700, "middle")
    # actions
    b += f'<rect x="16" y="228" width="173" height="50" rx="14" fill="{card}"/>' + icon("spoon", 34, 241, 22, ink, 2) + t(64, 259, "Nytt måltid", 15, ink, 700)
    b += f'<rect x="201" y="228" width="173" height="50" rx="14" fill="{card}"/>' + icon("pen", 219, 242, 20, ink, 2) + t(247, 259, "Skriv det", 15, ink, 700)
    # meteogram panel
    py = 296
    b += f'<rect x="16" y="{py}" width="358" height="454" rx="18" fill="{card}"/>'
    b += t(32, py + 34, "Siste 7 døgn", 18, ink, 800)
    b += t(358, py + 34, "kl. 06 til 06", 13, sub, 500, "end")
    x0, x1 = 90, 300  # strip area
    def X(h):  # h hours since 06:00
        return x0 + (x1 - x0) * h / 24
    # axis labels
    for h, lab in [(0, "06"), (6, "12"), (12, "18"), (18, "00"), (24, "06")]:
        b += t(X(h), py + 62, lab, 11, sub, 600, "middle")
    # rows
    def hm(s):
        hh, mm = map(int, s.split(":")); v = hh + mm / 60 - 6
        return v + 24 if v < 0 else v
    days = [
        ("I dag", "12.", [("09:30", "10:15"), ("13:05", None)], ["06:40", "08:00", "11:30", "12:20"], "2 t 10"),
        ("Fre", "11.", [("09:10", "10:05"), ("13:00", "14:40"), ("19:05", "06:20")], ["06:30", "08:10", "11:20", "12:30", "15:30", "17:40", "18:50"], "13 t 40"),
        ("Tor", "10.", [("09:40", "10:20"), ("13:30", "14:50"), ("19:20", "05:55")], ["06:10", "08:00", "12:10", "15:50", "17:30", "19:00"], "12 t 55"),
        ("Ons", "9.", [("09:05", "10:00"), ("12:50", "14:30"), ("19:00", "06:05")], ["06:20", "07:50", "11:10", "12:40", "15:20", "17:30", "18:45"], "13 t 20"),
        ("Tir", "8.", [("09:20", "10:30"), ("13:10", "15:00"), ("18:50", "06:00")], ["06:15", "08:05", "11:40", "15:40", "17:20", "18:40"], "14 t 05"),
        ("Man", "7.", [("09:50", "10:25"), ("13:40", "14:45"), ("19:30", "06:10")], ["06:35", "08:20", "11:50", "12:50", "16:00", "17:50", "19:15"], "12 t 30"),
        ("Søn", "6.", [("09:15", "10:10"), ("13:20", "14:35"), ("19:10", "06:05")], ["06:25", "08:00", "12:00", "15:30", "17:40", "18:55"], "13 t 15"),
    ]
    ry = py + 84
    rh = 48
    for i, (d, date, sleeps, meals, tot) in enumerate(days):
        cy = ry + i * rh
        is_today = i == 0
        if is_today:
            b += f'<rect x="24" y="{cy-6}" width="342" height="{rh-4}" rx="10" fill="#f2f8fe"/>'
        b += t(34, cy + 14, d, 14, ink, 800 if is_today else 600) + t(34, cy + 31, date + (" des" if is_today else ""), 12, sub, 500)
        # base track
        b += f'<rect x="{x0}" y="{cy+8}" width="{x1-x0}" height="18" rx="4" fill="#f4f8fb" stroke="{grid}" stroke-width=".8"/>'
        for h in (6, 12, 18):
            b += f'<rect x="{X(h)-.4}" y="{cy+8}" width=".8" height="18" fill="{grid}"/>'
        for s, e in sleeps:
            hs = hm(s)
            if e is None:
                he = hm("14:30")
                b += f'<rect x="{X(hs)}" y="{cy+8}" width="{X(he)-X(hs)}" height="18" rx="3" fill="{sky}" opacity=".45"/>'
                b += f'<rect x="{X(hs)}" y="{cy+8}" width="{X(he)-X(hs)}" height="18" rx="3" fill="none" stroke="{sky}" stroke-width="1.5" stroke-dasharray="3 2"/>'
            else:
                he = hm(e)
                if he <= hs: he += 24
                he = min(he, 24)
                b += f'<rect x="{X(hs)}" y="{cy+8}" width="{X(he)-X(hs)}" height="18" rx="3" fill="{sky}"/>'
        for m in meals:
            b += f'<circle cx="{X(hm(m))}" cy="{cy+17}" r="4" fill="{amber}" stroke="#fff" stroke-width="1.5"/>'
        if is_today:
            nx = X(hm("14:30"))
            b += f'<rect x="{nx-1}" y="{cy+2}" width="2" height="30" rx="1" fill="{ink}"/>'
            b += t(nx, cy - 1, "nå", 10, ink, 700, "middle")
        b += t(358, cy + 22, tot, 13, ink, 700 if is_today else 600, "end")
    # legend
    ly = ry + 7 * rh + 6
    b += f'<rect x="34" y="{ly}" width="18" height="10" rx="2" fill="{sky}"/>' + t(58, ly + 9, "Søvn", 12, sub, 600)
    b += f'<circle cx="110" cy="{ly+5}" r="4" fill="{amber}"/>' + t(120, ly + 9, "Måltid", 12, sub, 600)
    b += t(358, ly + 9, "timer søvn", 12, sub, 500, "end")
    b += tabbar(0, "#ffffff", grid, sky, sub)
    return doc("Barneloggen – Langtidsvarsel", "https://fonts.googleapis.com/css2?family=Figtree:wght@400..900&display=swap", F, b, bg)

# ---------------------------------------------------------------- C: Helsekort
def design_helsekort():
    bg, card, green, ink, sub, rule, plum = "#edf3ee", "#ffffff", "#2d6a4f", "#16291f", "#4b6356", "#cddbd1", "#7b3f8f"
    F = "'Work Sans', sans-serif"; SERIF = "'Literata', serif"
    b = statusbar(ink)
    # header card
    b += f'<rect x="16" y="54" width="358" height="104" rx="6" fill="{card}" stroke="{rule}"/>'
    b += f'<rect x="16" y="54" width="358" height="30" rx="6" fill="{green}"/><rect x="16" y="76" width="358" height="8" fill="{green}"/>'
    b += t(30, 74, "BARNELOGGEN", 11, "#e3f0e8", 700, extra='letter-spacing=".14em"')
    b += t(360, 74, "Lørdag 12. des.", 12, "#e3f0e8", 500, "end")
    b += t(30, 120, "Emma", 30, ink, 600, family=SERIF)
    b += t(30, 143, "Født 12. mars 2026 · 9 måneder", 13, sub, 500)
    b += f'<circle cx="334" cy="120" r="22" fill="#e2ede5"/>' + icon("user", 322, 108, 24, green, 1.8)
    # open sleep
    b += f'<rect x="16" y="170" width="358" height="76" rx="6" fill="{card}" stroke="{green}" stroke-width="1.5"/>'
    b += icon("moon", 32, 186, 22, green, 2) + t(64, 200, "Sover nå, siden 13:05", 16, ink, 700)
    b += t(64, 222, "1 t 25 min så langt", 13, sub, 500)
    b += f'<rect x="248" y="186" width="112" height="44" rx="6" fill="{green}"/>' + t(304, 213, "Avslutt søvn", 14, "#fff", 700, "middle")
    # entry field + actions
    b += f'<rect x="16" y="258" width="358" height="50" rx="6" fill="{card}" stroke="{rule}"/>'
    b += icon("pen", 30, 273, 20, sub, 1.8) + t(58, 289, "Skriv hva som skjedde …", 15, sub, 400)
    b += f'<rect x="16" y="318" width="173" height="46" rx="6" fill="{card}" stroke="{rule}"/>' + icon("moon", 32, 330, 20, green, 2) + t(60, 346, "Logg søvn", 14, ink, 700)
    b += f'<rect x="201" y="318" width="173" height="46" rx="6" fill="{card}" stroke="{rule}"/>' + icon("spoon", 217, 330, 20, green, 2) + t(245, 346, "Logg måltid", 14, ink, 700)
    # day stamp + entries
    def stamp(x, y, day, mon, active):
        c = green if active else sub
        s = f'<rect x="{x}" y="{y}" width="56" height="60" rx="5" fill="none" stroke="{c}" stroke-width="2"/>'
        s += f'<rect x="{x+4}" y="{y+4}" width="48" height="52" rx="3" fill="none" stroke="{c}" stroke-width=".8"/>'
        s += t(x + 28, y + 34, day, 24, c, 600, "middle", SERIF) + t(x + 28, y + 49, mon, 9, c, 700, "middle", extra='letter-spacing=".12em"')
        return s
    y = 386
    b += t(24, y, "I dag", 20, ink, 600, family=SERIF) + t(366, y, "6 føringer", 13, sub, 500, "end")
    y += 14
    b += f'<rect x="16" y="{y}" width="358" height="248" rx="6" fill="{card}" stroke="{rule}"/>'
    b += stamp(30, y + 16, "12", "DES", True)
    ey = y + 34
    for i, (tm, typ, lab, det) in enumerate(TODAY[1:6]):
        b += t(102, ey, tm, 14, ink, 700) + t(152, ey, lab, 14, ink, 600)
        b += t(152, ey + 18, det, 13, sub, 400)
        if typ == "solids" and "avokado" in det:
            b += f'<rect x="276" y="{ey-14}" width="84" height="22" rx="11" fill="#f3e9f7"/>' + t(318, ey + 1, "Første gang", 11, plum, 700, "middle")
        if i < 4:
            b += f'<rect x="102" y="{ey+30}" width="258" height="1" fill="{rule}"/>'
        ey += 46
    # earlier
    y = 684
    b += t(24, y, "Tidligere denne uka", 16, ink, 600, family=SERIF)
    ry = y + 26
    for d, date, sl, m in WEEK[:2]:
        b += f'<rect x="16" y="{ry-18}" width="358" height="34" rx="6" fill="{card}" stroke="{rule}"/>'
        b += t(30, ry + 3, f"{d} {date} des.", 14, ink, 600) + t(148, ry + 3, f"Søvn {sl}", 13, sub, 500) + t(360, ry + 3, f"{m} måltider", 13, sub, 500, "end")
        ry += 38
    b += tabbar(0, "#ffffff", rule, green, sub, F)
    return doc("Barneloggen – Helsekort", "https://fonts.googleapis.com/css2?family=Literata:opsz,wght@7..72,400..700&family=Work+Sans:wght@400..800&display=swap", F, b, bg)

# ---------------------------------------------------------------- D: Rutetabell
def design_rutetabell():
    red, ink, sub, rule, bg = "#e4472e", "#17181c", "#5c5f69", "#e3e4e8", "#ffffff"
    lines = {"sleep": ("S", "#3949c9"), "sleep_open": ("S", "#3949c9"), "breast": ("A", "#0b8a7b"), "bottle": ("F", "#d63f8a"), "solids": ("M", "#e09a00")}
    F = "'Barlow', sans-serif"; C = "'Barlow Condensed', sans-serif"
    b = f'<rect width="{W}" height="196" fill="{red}"/>'
    b += statusbar("#fff")
    b += t(22, 116, "Emma", 60, "#ffffff", 700, family=C, extra='letter-spacing="-.01em"')
    b += t(24, 146, "LØRDAG 12. DESEMBER", 15, "#ffe3dd", 600, family=C, extra='letter-spacing=".08em"')
    b += t(368, 146, "9 MND", 15, "#ffe3dd", 600, "end", C, 'letter-spacing=".08em"')
    # actions overlapping band
    b += f'<rect x="16" y="168" width="173" height="56" rx="10" fill="#fff" stroke="{rule}"/>' + icon("moon", 32, 184, 24, lines["sleep"][1], 2.2) + t(66, 203, "Våknet", 18, ink, 700)
    b += f'<rect x="201" y="168" width="173" height="56" rx="10" fill="{ink}"/>' + icon("plus", 217, 184, 24, "#fff", 2.4) + t(251, 203, "Nytt måltid", 18, "#fff", 700)
    # board header
    y = 262
    b += t(24, y, "I dag", 24, ink, 700, family=C) + t(366, y, "Skriv en setning", 15, red, 700, "end")
    y += 24
    b += t(24, y, "TID", 12, sub, 700, family=C, extra='letter-spacing=".1em"') + t(92, y, "HVA", 12, sub, 700, family=C, extra='letter-spacing=".1em"') + t(366, y, "VARIGHET / MENGDE", 12, sub, 700, "end", C, 'letter-spacing=".1em"')
    b += f'<rect x="24" y="{y+8}" width="342" height="2" fill="{ink}"/>'
    ry = y + 40
    details = {"sleep_open": ("Søvn", "", "1 t 25"), "solids": ("Fast føde", "", ""), "breast": ("Amming", "begge sider", "12 min"), "sleep": ("Søvn", "rolig", "45 min"), "bottle": ("Flaske", "erstatning", "180 ml")}
    rows = [("13:05", "sleep_open", "Søvn", "pågår", "1 t 25"),
            ("12:20", "solids", "Fast føde", "avokado, brokkoli", ""),
            ("11:30", "breast", "Amming", "begge sider", "12 min"),
            ("09:30", "sleep", "Søvn", "rolig", "45 min"),
            ("08:00", "solids", "Fast føde", "havregrøt, ½ banan", ""),
            ("06:40", "bottle", "Flaske", "erstatning", "180 ml")]
    for tm, typ, lab, det, val in rows:
        letter, col = lines[typ]
        b += t(24, ry, tm, 22, ink, 700, family=C)
        b += f'<rect x="92" y="{ry-20}" width="26" height="26" rx="6" fill="{col}"/>' + t(105, ry - 1, letter, 16, "#fff", 700, "middle", C)
        b += t(128, ry - 4, lab, 17, ink, 600)
        if typ == "sleep_open":
            b += f'<circle cx="{128}" cy="{ry+12}" r="4" fill="#12a150"/>' + t(137, ry + 16, "pågår nå", 13, "#0f7a3d", 600)
        else:
            b += t(128, ry + 16, det, 13, sub, 500)
        if typ == "solids" and "avokado" in det:
            b += t(240, ry + 16, "· ny matvare", 13, "#b07800", 700)
        b += t(366, ry - 1, val, 22 if val else 18, ink if val else sub, 600, "end", C)
        b += f'<rect x="24" y="{ry+28}" width="342" height="1" fill="{rule}"/>'
        ry += 56
    # week as condensed row
    y = ry + 2
    b += t(24, y, "Uka", 18, ink, 700, family=C)
    xs = [24, 92, 160, 228, 296]
    for i, (d, date, sl, m) in enumerate(WEEK[:5]):
        x = 24 + i * 70
        b += t(x, y + 26, f"{d.upper()} {date}", 12, sub, 700, family=C, extra='letter-spacing=".06em"')
        b += t(x, y + 46, sl.replace(" min", "").replace(" t ", ":"), 20, ink, 600, family=C)
    b += tabbar(0, "#ffffff", rule, red, sub, F)
    return doc("Barneloggen – Rutetabell", "https://fonts.googleapis.com/css2?family=Barlow:wght@400..800&family=Barlow+Condensed:wght@500..800&display=swap", F, b, bg)

# ---------------------------------------------------------------- E: Dagsrytme-tavle
def design_tavle():
    bg, ink, sub = "#f4f1fb", "#221d3a", "#5d5778"
    tiles = {"sleep": ("#cfd8ff", "#1f2a6b"), "sleep_open": ("#cfd8ff", "#1f2a6b"), "breast": ("#ffd6e1", "#6e1d3b"),
             "bottle": ("#cdeedc", "#14532d"), "solids": ("#ffe1b6", "#6b3c08")}
    F = "'Lexend', sans-serif"
    b = statusbar(ink)
    b += t(24, 88, "Hei, Emma sover nå", 24, ink, 600, extra='letter-spacing="-.02em"')
    b += t(24, 112, "Lørdag 12. desember · siden 13:05", 14, sub, 400)
    # today's board: horizontal tiles (chronological)
    y = 140
    b += f'<rect x="0" y="{y}" width="{W}" height="176" fill="#ffffff"/>'
    b += t(24, y + 30, "Dagen så langt", 15, ink, 600) + t(366, y + 30, "← tidligere", 13, sub, 400, "end")
    seq = list(reversed(TODAY))
    x = 24
    for tm, typ, lab, det in seq[2:]:  # show last 4 so open tile visible
        pass
    order = seq  # 06:40 .. 13:05
    x = 24 - 3 * 104 + 10  # scrolled so latest tiles visible
    for tm, typ, lab, det in order:
        fill, txt = tiles[typ]
        if x > -100:
            dash = ' stroke="%s" stroke-width="2" stroke-dasharray="5 4"' % txt if typ == "sleep_open" else ""
            b += f'<rect x="{x}" y="{y+46}" width="94" height="112" rx="16" fill="{fill}"{dash}/>'
            b += icon(TYPE_ICON[typ], x + 14, y + 60, 26, txt, 2)
            b += t(x + 14, y + 114, tm, 16, txt, 700)
            b += t(x + 14, y + 134, lab, 12, txt, 500)
            b += t(x + 14, y + 149, "pågår" if typ == "sleep_open" else det.split(" · ")[0].split(",")[0], 11, txt, 400)
        x += 104
    b += f'<rect x="0" y="{y+46}" width="40" height="112" fill="url(#fade)"/>'
    # wake button
    b += f'<rect x="16" y="332" width="358" height="56" rx="28" fill="#1f2a6b"/>' + icon("sun", 116, 348, 24, "#fff", 2) + t(150, 367, "Emma våknet", 17, "#fff", 600)
    # quick-add grid 2x2
    y = 410
    b += t(24, y + 4, "Legg til", 15, ink, 600)
    grid = [("breast", "Amming"), ("bottle", "Flaske"), ("solids", "Fast føde"), ("pen", "Skriv en setning")]
    for i, (typ, lab) in enumerate(grid):
        gx = 16 + (i % 2) * 183; gy = y + 18 + (i // 2) * 72
        if typ == "pen":
            b += f'<rect x="{gx}" y="{gy}" width="175" height="62" rx="18" fill="#ffffff" stroke="#d9d3ec" stroke-width="1.5"/>'
            b += icon("pen", gx + 16, gy + 20, 22, ink, 2) + t(gx + 48, gy + 37, lab, 13, ink, 600)
        else:
            fill, txt = tiles[typ]
            b += f'<rect x="{gx}" y="{gy}" width="175" height="62" rx="18" fill="{fill}"/>'
            b += icon(TYPE_ICON[typ], gx + 16, gy + 19, 24, txt, 2) + t(gx + 50, gy + 37, lab, 15, txt, 600)
    # week: rows of mini magnets
    y = 588
    b += t(24, y, "Siste 7 dager", 15, ink, 600)
    week_seq = {
        "Fre 11.": ["bottle", "sleep", "solids", "breast", "sleep", "solids", "bottle", "breast", "sleep"],
        "Tor 10.": ["bottle", "solids", "sleep", "breast", "sleep", "solids", "bottle", "sleep"],
        "Ons 9.": ["breast", "solids", "sleep", "solids", "breast", "sleep", "solids", "bottle", "sleep"],
        "Tir 8.": ["bottle", "solids", "sleep", "breast", "sleep", "solids", "bottle", "sleep"],
    }
    ry = y + 22
    for (d, seqs), (_, _, sl, _) in zip(week_seq.items(), WEEK):
        b += t(24, ry + 16, d, 13, ink, 500)
        mx = 88
        unit = (300 - 88 - 4 * len(seqs)) / sum(1.3 if q == "sleep" else 1 for q in seqs)
        for typ in seqs:
            fill, txt = tiles[typ]
            w = unit * (1.3 if typ == "sleep" else 1)
            b += f'<rect x="{mx}" y="{ry+2}" width="{w}" height="20" rx="6" fill="{fill}"/>'
            mx += w + 4
        b += t(366, ry + 16, sl.replace(" min", ""), 12, sub, 500, "end")
        ry += 38
    defs = f'<defs><linearGradient id="fade" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>'
    b = defs + b
    b += tabbar(0, "#ffffff", "#e6e1f3", "#1f2a6b", sub, F)
    return doc("Barneloggen – Dagsrytme", "https://fonts.googleapis.com/css2?family=Lexend:wght@300..700&display=swap", F, b, bg)

# ---------------------------------------------------------------- F: Skilt
def design_skilt():
    blue, ink, sub, rule, bg, yellow = "#0a5aa8", "#0c1a2b", "#4c5b6e", "#dbe2ea", "#ffffff", "#ffd200"
    F = "'Overpass', sans-serif"
    b = statusbar(ink)
    b += t(24, 92, "Emma", 34, ink, 800, extra='letter-spacing="-.01em"')
    b += t(24, 116, "Lørdag 12. desember", 15, sub, 600)
    b += f'<rect x="300" y="66" width="66" height="34" rx="6" fill="{bg}" stroke="{ink}" stroke-width="2"/>' + t(333, 89, "9 mnd", 14, ink, 800, "middle")
    # yellow status sign
    y = 140
    b += f'<rect x="16" y="{y}" width="358" height="112" rx="12" fill="{yellow}"/>'
    b += f'<rect x="22" y="{y+6}" width="346" height="100" rx="8" fill="none" stroke="{ink}" stroke-width="2.5"/>'
    b += icon("moon", 38, y + 22, 36, ink, 2.6)
    b += t(88, y + 44, "SOVER NÅ", 15, ink, 800, extra='letter-spacing=".08em"')
    b += t(88, y + 80, "1 t 25 min", 32, ink, 800)
    b += t(352, y + 44, "fra 13:05", 14, ink, 700, "end")
    b += f'<rect x="262" y="{y+58}" width="90" height="38" rx="6" fill="{ink}"/>' + t(307, y + 83, "Våknet", 15, "#fff", 800, "middle")
    # signature: blue service-sign panels
    y = 272
    labels = [("drop", "Amming"), ("bottle", "Flaske"), ("spoon", "Fast føde")]
    for i, (ic, lab) in enumerate(labels):
        x = 16 + i * 122
        b += f'<rect x="{x}" y="{y}" width="114" height="120" rx="12" fill="{blue}"/>'
        b += f'<rect x="{x+5}" y="{y+5}" width="104" height="110" rx="8" fill="none" stroke="#fff" stroke-width="2"/>'
        b += icon(ic, x + 35, y + 22, 44, "#fff", 2.4)
        b += t(x + 57, y + 98, lab, 15, "#fff", 800, "middle")
    b += f'<rect x="16" y="{y+132}" width="358" height="48" rx="10" fill="{bg}" stroke="{ink}" stroke-width="2"/>'
    b += icon("pen", 32, y + 146, 20, ink, 2.2) + t(62, y + 162, "Skriv en setning i stedet", 15, ink, 700)
    # distance-sign style "since last"
    y = 480
    b += t(24, y, "Siden sist", 17, ink, 800)
    since = [("spoon", "Måltid", "2 t 10 min", "kl. 12:20"), ("bottle", "Flaske", "7 t 50 min", "kl. 06:40"), ("moon", "Nattesøvn", "13 t 40 min", "fredag")]
    ry = y + 20
    for ic, lab, ago, when in since:
        b += f'<rect x="16" y="{ry}" width="358" height="52" rx="8" fill="#f2f6fa"/>'
        b += f'<rect x="28" y="{ry+10}" width="32" height="32" rx="6" fill="{blue}"/>' + icon(ic, 34, ry + 16, 20, "#fff", 2.2)
        b += t(72, ry + 23, lab, 15, ink, 700) + t(72, ry + 41, when, 12, sub, 600)
        b += t(358, ry + 32, ago, 18, ink, 800, "end")
        ry += 60
    # week
    y = ry + 22
    b += t(24, y, "Siste 7 dager", 17, ink, 800) + t(366, y, "Søvn · måltider", 12, sub, 600, "end")
    ry = y + 26
    for d, date, sl, m in WEEK[:2]:
        b += t(24, ry, f"{d} {date}", 15, ink, 700) + t(280, ry, sl, 15, ink, 700, "end") + t(366, ry, str(m), 15, ink, 700, "end")
        b += f'<rect x="24" y="{ry+10}" width="342" height="1.5" fill="{rule}"/>'
        ry += 32
    b += tabbar(0, "#ffffff", rule, blue, sub, F)
    return doc("Barneloggen – Skilt", "https://fonts.googleapis.com/css2?family=Overpass:wght@400..900&display=swap", F, b, bg)

designs = [
    ("1-kartong.svg", design_kartong),
    ("2-langtidsvarsel.svg", design_meteogram),
    ("3-helsekort.svg", design_helsekort),
    ("4-rutetabell.svg", design_rutetabell),
    ("5-dagsrytme.svg", design_tavle),
    ("6-skilt.svg", design_skilt),
]
for name, fn in designs:
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        f.write(fn())
    print("wrote", name)

# contact sheet html
cells = "".join(f'<figure><object data="{n}" type="image/svg+xml" aria-label="{n}"></object><figcaption>{n[:-4]}</figcaption></figure>' for n, _ in designs)
html = f'''<!DOCTYPE html><html lang="nb"><head><meta charset="utf-8"><title>Barneloggen – 6 design</title>
<style>body{{margin:0;padding:32px;background:#f1f2f5;font-family:system-ui,sans-serif;color:#1b1d22}}
h1{{font-size:20px;margin:0 0 24px}} .g{{display:grid;grid-template-columns:repeat(3,390px);gap:32px}}
figure{{margin:0}} object{{display:block;width:390px;height:844px;border-radius:28px;box-shadow:0 8px 24px rgba(20,24,40,.12);background:#fff}}
figcaption{{margin-top:10px;font-weight:600}}</style></head><body><h1>Barneloggen – Oversikt, 6 retninger</h1><div class="g">{cells}</div></body></html>'''
with open(os.path.join(OUT, "index.html"), "w", encoding="utf-8") as f:
    f.write(html)
print("wrote index.html")
