"""Barneloggen - Dagsrytme world. Generates the Tier 1 screens as SVG (390x844, some also 360x844).

Run: python -I _generator.py   (writes next to this file)
All data is fictional demo data from one source (DAYS below).
Font: Lexend (SIL Open Font License), latin subset embedded as base64 woff2 from lexend-latin-subset.woff2.
"""
import base64
import os

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "lexend-latin-subset.woff2"), "rb") as fh:
    FONT_B64 = base64.b64encode(fh.read()).decode("ascii")

W, H = 390, 844

# ---------------------------------------------------------------- tokens
BG, SURF, INK, SUB = "#f4f1fb", "#ffffff", "#221d3a", "#5d5778"
LINE = "#e6e1f3"          # decorative dividers only
CTRL = "#7d7699"          # control boundaries: inputs, secondary buttons, chips (>=3:1 on white and BG)
QUIET = "#ebe6f7"         # neutral selection / info surfaces
NAVY = "#1f2a6b"          # the one primary action per screen
DANGER = "#b42318"
ERR_BG, ERR_LINE, ERR_INK = "#fdecec", "#e08f8f", "#8a1c1c"
ROLE = {  # fill, ink  (used for the four entry roles only)
    "sleep": ("#cfd8ff", "#1f2a6b"),
    "breast": ("#ffd6e1", "#6e1d3b"),
    "bottle": ("#cdeedc", "#14532d"),
    "solids": ("#ffe1b6", "#6b3c08"),
}
ROLE_ICON = {"sleep": "moon", "breast": "drop", "bottle": "bottle", "solids": "spoon"}
ROLE_NAME = {"sleep": "Søvn", "breast": "Amming", "bottle": "Flaske", "solids": "Fast føde"}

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
    "sun": "M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
    "chev": "M9 6l6 6-6 6",
    "back": "M15 5l-7 7 7 7",
    "trash": "M4.5 7h15 M9.5 7V4.5h5V7 M6.5 7l1 13h9l1-13",
    "alert": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7.5v5.5 M12 16.5v.01",
    "info": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5.5 M12 7.5v.01",
    "mic": "M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3z M6 11a6 6 0 0 0 12 0 M12 17v4",
    "x": "M6 6l12 12 M18 6L6 18",
    "retry": "M4 12a8 8 0 0 1 14-5.3 M18 3v4h-4 M20 12a8 8 0 0 1-14 5.3 M6 21v-4h4",
    "clock": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7.5V12l3 2",
}

# ---------------------------------------------------------------- demo data (single source)
# (start, role, value, detail). sleep: value = end "hh:mm" or None (in progress)
# breast: minutes; bottle: ml; solids: None. detail: quality / side / content / foods
DAYS = {
    ("Søn", 6, "Søndag"): [],
    ("Man", 7, "Mandag"): [
        ("06:35", "breast", 12, "begge"), ("08:20", "solids", None, "havregrøt, banan"),
        ("09:50", "sleep", "10:25", "rolig"), ("11:50", "solids", None, "søtpotet"),
        ("12:50", "bottle", 120, "morsmelk"), ("13:40", "sleep", "14:45", "rolig"),
        ("16:00", "solids", None, "pære, yoghurt"), ("17:50", "breast", 10, "venstre"),
        ("19:30", "sleep", "06:10", "ikke vurdert")],
    ("Tir", 8, "Tirsdag"): [
        ("06:15", "bottle", 210, "erstatning"), ("08:05", "solids", None, "havregrøt"),
        ("09:20", "sleep", "10:30", "rolig"), ("11:40", "breast", 15, "høyre"),
        ("13:10", "sleep", "15:00", "rolig"), ("15:40", "solids", None, "kylling, søtpotet"),
        ("17:20", "bottle", 150, "morsmelk"), ("18:40", "breast", 8, "begge"),
        ("18:50", "sleep", "06:00", "urolig")],
    ("Ons", 9, "Onsdag"): [
        ("06:20", "breast", 14, "begge"), ("07:50", "solids", None, "havregrøt, pære"),
        ("09:05", "sleep", "10:00", "rolig"), ("11:10", "solids", None, "brokkoli, kylling"),
        ("12:40", "breast", 12, "venstre"), ("13:00", "sleep", "14:30", "urolig"),
        ("15:20", "solids", None, "yoghurt"), ("17:30", "bottle", 180, "erstatning"),
        ("18:45", "breast", 10, "begge"), ("19:00", "sleep", "06:05", "rolig")],
    ("Tor", 10, "Torsdag"): [
        ("06:10", "bottle", 200, "erstatning"), ("08:00", "solids", None, "havregrøt"),
        ("09:40", "sleep", "10:20", "rolig"), ("12:10", "solids", None, "søtpotet, brokkoli"),
        ("13:30", "sleep", "14:50", "rolig"), ("15:50", "bottle", 150, "morsmelk"),
        ("17:30", "solids", None, "pære"), ("19:20", "sleep", "05:55", "ikke vurdert")],
    ("Fre", 11, "Fredag"): [
        ("06:30", "bottle", 210, "erstatning"), ("08:10", "solids", None, "havregrøt, pære"),
        ("09:10", "sleep", "10:05", "rolig"), ("11:20", "breast", 15, "venstre"),
        ("12:30", "solids", None, "søtpotet, kylling"), ("13:00", "sleep", "14:40", "urolig"),
        ("15:30", "bottle", 150, "morsmelk"), ("17:40", "solids", None, "blåbær, yoghurt"),
        ("18:50", "breast", 10, "begge"), ("19:05", "sleep", "06:20", "ikke vurdert")],
    ("Lør", 12, "Lørdag"): [
        ("06:40", "bottle", 180, "erstatning"), ("08:00", "solids", None, "havregrøt, ½ banan"),
        ("09:30", "sleep", "10:15", "rolig"), ("11:30", "breast", 12, "begge"),
        ("12:20", "solids", None, "avokado, brokkoli"), ("13:05", "sleep", None, "")],
}
NOW = "14:30"
FIRST_TIME = {"blåbær": (11, "des"), "avokado": (12, "des")}
CATALOG = [  # name, first logged, times logged (derived to match DAYS for this week)
    ("Avokado", "12. des", 1), ("Blåbær", "11. des", 1), ("Brokkoli", "9. des", 3),
    ("Yoghurt", "2. des", 6), ("Søtpotet", "28. nov", 7), ("Kylling", "25. nov", 5),
    ("Pære", "14. nov", 10), ("Havregrøt", "2. okt", 41), ("Banan", "20. sep", 19),
]


def mins(s):
    h, m = map(int, s.split(":"))
    return h * 60 + m


def sleep_minutes(start, end):
    e = mins(end if end else NOW)
    d = e - mins(start)
    return d + 1440 if d <= 0 else d


def fmt_dur(m):
    h, mm = divmod(m, 60)
    if h and mm:
        return f"{h} t {mm} min"
    return f"{h} t" if h else f"{mm} min"


def fmt_short(m):
    h, mm = divmod(m, 60)
    return f"{h} t {mm:02d}"


def day_totals(entries):
    sl = sum(sleep_minutes(s, v) for s, r, v, d in entries if r == "sleep")
    meals = sum(1 for e in entries if e[1] != "sleep")
    return sl, meals


def entry_text(e, long=False):
    s, r, v, d = e
    if r == "sleep":
        if v is None:
            return "Søvn", f"pågår · {fmt_dur(sleep_minutes(s, None))}" if long else "pågår"
        dur = fmt_dur(sleep_minutes(s, v))
        crosses = mins(v) <= mins(s)
        extra = f"til {v} neste dag · {d}" if crosses else d
        return (f"Søvn · {dur}", extra) if long else ("Søvn", dur)
    if r == "breast":
        return (f"Amming · {v} min", f"{d} side" if d != "begge" else "begge sider") if long else ("Amming", f"{v} min")
    if r == "bottle":
        return (f"Flaske · {v} ml", "morsmelkerstatning" if d == "erstatning" else d) if long else ("Flaske", f"{v} ml")
    foods = d
    new = [f for f in FIRST_TIME if f in foods]
    if long:
        return "Fast føde", foods + (f" · ny: {new[0]}" if new else "")
    return "Fast føde", foods.split(",")[0]


# ---------------------------------------------------------------- drawing helpers
def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;")


def icon(name, x, y, size=24, color=INK, sw=2):
    s = size / 24
    return (f'<g transform="translate({x:.1f} {y:.1f}) scale({s:.4f})" fill="none" stroke="{color}" '
            f'stroke-width="{sw / s:.2f}" stroke-linecap="round" stroke-linejoin="round"><path d="{ICONS[name]}"/></g>')


def t(x, y, s, size, color=INK, weight=400, anchor="start", extra=""):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" font-weight="{weight}" '
            f'text-anchor="{anchor}" {extra}>{esc(s)}</text>')


def rect(x, y, w, h, r, fill, stroke=None, sw=1.5, dash=None, extra=""):
    st = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    da = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{r}" fill="{fill}"{st}{da} {extra}/>'


def doc(title, body):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="{esc(title)}" lang="nb">
<title>{esc(title)}</title>
<style><![CDATA[
@font-face {{ font-family: 'Lexend'; font-weight: 300 700; src: url(data:font/woff2;base64,{FONT_B64}) format('woff2'); }}
text {{ font-family: 'Lexend', sans-serif; font-variant-numeric: tabular-nums; }}
]]></style>
<defs>
<clipPath id="band"><rect x="24" y="0" width="{W - 24}" height="{H}"/></clipPath>
</defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{body}
</svg>
'''


def statusbar(clock=NOW):
    y = 30
    return (t(24, y, clock, 15, INK, 600)
            + f'<path d="M{W-81} {y-1}h3v-3h-3z M{W-76} {y-1}h3v-6h-3z M{W-71} {y-1}h3v-9h-3z" fill="{INK}"/>'
            + rect(W - 56, y - 11, 24, 12, 3.5, "none", INK, 1.4) + rect(W - 53.5, y - 8.5, 15, 7, 1.5, INK)
            + rect(W - 30.5, y - 7, 2, 4, 1, INK))


def tabbar(active):
    y = H - 70
    out = rect(0, y, W, 70, 0, SURF) + rect(0, y, W, 1, 0, LINE)
    cw = W / 4
    for i, (lab, ic) in enumerate([("Oversikt", "list"), ("Søvn", "moon"), ("Mat", "spoon"), ("Profil", "user")]):
        cx = cw * i + cw / 2
        on = i == active
        c = NAVY if on else SUB
        if on:
            out += rect(cx - 30, y + 6, 60, 32, 16, QUIET)
        out += icon(ic, cx - 12, y + 10, 24, c, 2)
        out += t(cx, y + 52, lab, 12, c, 600 if on else 400, "middle")
    out += rect(W / 2 - 67, H - 9, 134, 5, 2.5, INK)
    return out


def header(title, sub=None, back=False, right=None, clock=NOW):
    out = statusbar(clock)
    x = 24
    if back:
        out += rect(12, 58, 44, 44, 22, SURF) + icon("back", 22, 68, 24, INK, 2)
        x = 68
    out += t(x, 88, title, 24, INK, 600, extra='letter-spacing="-.02em"')
    if sub:
        out += t(x, 112, sub, 14, SUB, 400)
    return out + (right or "")


def avatar():
    return rect(W - 64, 62, 44, 44, 14, QUIET) + t(W - 42, 90, "E", 18, NAVY, 600, "middle")


def primary(x, y, w, label, ic=None, h=56, disabled=False):
    out = f'<g opacity=".45">' if disabled else "<g>"
    out += rect(x, y, w, h, h / 2, NAVY)
    tw = len(label) * 9.4 + (34 if ic else 0)
    sx = x + w / 2 - tw / 2
    if ic:
        out += icon(ic, sx, y + h / 2 - 12, 24, "#fff", 2)
        sx += 34
    return out + t(sx, y + h / 2 + 6, label, 17, "#fff", 600) + "</g>"


def secondary(x, y, w, label, ic=None, h=52, outline=CTRL):
    out = rect(x, y, w, h, h / 2, SURF, outline, 1.5)
    tw = len(label) * 8.4 + (30 if ic else 0)
    sx = x + w / 2 - tw / 2
    if ic:
        out += icon(ic, sx, y + h / 2 - 11, 22, INK, 2)
        sx += 30
    return out + t(sx, y + h / 2 + 5.5, label, 15, INK, 600)


def field(x, y, w, label, value, placeholder=False, h=52, state=None, note=None, label_color=INK, miss=None):
    out = t(x, y, label, 13, label_color, 500)
    stroke, sw, dash = CTRL, 1.5, None
    if state == "error":
        stroke, sw = DANGER, 2
    if state == "missing":
        stroke, sw, dash = miss or INK, 2, "4 3"
    out += rect(x, y + 10, w, h, 14, SURF, stroke, sw, dash)
    out += t(x + 16, y + 10 + h / 2 + 5.5, value, 16, SUB if placeholder else INK, 400)
    if note:
        out += t(x, y + h + 30, note, 12, ERR_INK if state == "error" else SUB, 500 if state == "error" else 400)
    return out


def chips(x, y, w, labels, selected, role="sleep"):
    """A row of choice chips spanning width w. Selected chip: role fill, role-ink border, check mark."""
    gap = 8
    weights = [max(len(l), 6) + (4 if l == labels[selected] else 0) for l in labels]
    tot = sum(weights)
    avail = w - gap * (len(labels) - 1)
    out, cx = "", x
    fill, ink = ROLE[role]
    for i, l in enumerate(labels):
        cw = avail * weights[i] / tot
        if i == selected:
            out += rect(cx, y, cw, 44, 22, fill, ink, 2) + icon("check", cx + 12, y + 13, 18, ink, 2.4)
            out += t(cx + 34, y + 27, l, 13.5, ink, 600)
        else:
            out += rect(cx, y, cw, 44, 22, SURF, CTRL, 1.5) + t(cx + cw / 2, y + 27, l, 13.5, INK, 500, "middle")
        cx += cw + gap
    return out


def del_btn(x, y, color, bg="#ffffff", opacity=".55"):
    """Delete control: visible 44x44 target."""
    return (f'<circle cx="{x + 22:.1f}" cy="{y + 22:.1f}" r="22" fill="{bg}" fill-opacity="{opacity}"/>'
            + icon("trash", x + 11, y + 11, 22, color, 1.8))


def tile(x, y, e, w=94, h=104):
    s, r, v, d = e
    live = r == "sleep" and v is None
    fill, ink = ROLE[r]
    lab, det = entry_text(e)
    out = rect(x, y, w, h, 16, fill, ink if live else None, 2, "5 4" if live else None)
    out += icon(ROLE_ICON[r], x + 14, y + 12, 26, ink, 2)
    out += t(x + 14, y + 62, s, 16, ink, 700)
    out += t(x + 14, y + 80, lab, 12, ink, 500)
    out += t(x + 14, y + 95, det, 11, ink, 400)
    return out


def banner(x, y, w, title, lines, kind="error"):
    if kind == "error":
        bg, line, ink, ic = ERR_BG, ERR_LINE, ERR_INK, "alert"
    else:
        bg, line, ink, ic = QUIET, CTRL, NAVY, "info"
    h = 46 + 19 * len(lines)
    out = rect(x, y, w, h, 18, bg, line, 1.5) + icon(ic, x + 16, y + 16, 24, ink, 2)
    out += t(x + 50, y + 34, title, 15, ink, 600)
    for i, l in enumerate(lines):
        out += t(x + 50, y + 56 + i * 19, l, 13, ink, 400)
    return out, h


# ---------------------------------------------------------------- week rows on a clock axis (06 -> 06)
def week_legend(y):
    out = ""
    x = 24
    items = [("sleep", "søvn"), ("breast", "amming"), ("bottle", "flaske"), ("solids", "fast føde")]
    for r, lab in items:
        out += mark(r, x + 9, y - 4, legend=True)
        out += t(x + 22, y, lab, 11.5, SUB, 400)
        x += 22 + len(lab) * 6.6 + 16
    return out


def mark(r, cx, cy, legend=False, x2=None):
    fill, ink = ROLE[r]
    if r == "sleep":
        if legend:
            return rect(cx - 9, cy - 5, 18, 10, 3, fill, ink, 1.2)
        return ""
    if r == "breast":
        return f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="5" fill="{fill}" stroke="{ink}" stroke-width="1.5"/>'
    if r == "bottle":
        return rect(cx - 3.5, cy - 7, 7, 14, 3, fill, ink, 1.5)
    return rect(cx - 5, cy - 5, 10, 10, 1.5, fill, ink, 1.5)


def week_row(y, key, entries, h=56):
    short, date, _ = key
    out = rect(16, y, W - 32, h, 16, SURF)
    sl, meals = day_totals(entries)
    out += t(30, y + 20, f"{short} {date}.", 13, INK, 600)
    if entries:
        out += t(W - 50, y + 20, f"{fmt_short(sl)} søvn · {meals} mål", 12, SUB, 400, "end")
    else:
        out += t(W - 50, y + 20, "ingen hendelser", 12, SUB, 400, "end")
    out += icon("chev", W - 44, y + 18, 20, SUB, 2)
    x0, x1 = 30, W - 50
    meal_cy = y + 33          # lane 1: meals
    by = y + 42               # lane 2: sleep
    out += rect(x0, by, x1 - x0, 8, 3, QUIET)

    def X(hm):
        m = mins(hm) - 360
        m = m + 1440 if m < 0 else m
        return x0 + (x1 - x0) * m / 1440

    for s, r, v, d in entries:
        if r == "sleep":
            xs = X(s)
            span = max(sleep_minutes(s, v) * (x1 - x0) / 1440, 20)
            xe = min(xs + span, x1)
            out += rect(xs, by - 1, xe - xs, 10, 3, ROLE["sleep"][0], ROLE["sleep"][1], 1.2)
    last = -99
    for s, r, v, d in entries:
        if r != "sleep":
            cx = max(X(s), last + 13)   # keep close events apart
            out += mark(r, cx, meal_cy)
            last = cx
    return out


# ---------------------------------------------------------------- screens
def today():
    return DAYS[("Lør", 12, "Lørdag")]


def s_login(error=False):
    b = statusbar()
    for i, r in enumerate(["sleep", "breast", "bottle", "solids"]):
        b += rect(24 + i * 34, 104, 28, 28, 8, ROLE[r][0]) + icon(ROLE_ICON[r], 29 + i * 34, 109, 18, ROLE[r][1], 2)
    b += t(24, 182, "Barneloggen", 34, INK, 600, extra='letter-spacing="-.02em"')
    b += t(24, 210, "Søvn og måltider, logget på sekunder.", 15, SUB, 400)
    y = 248
    if error:
        bn, bh = banner(24, y, W - 48, "Feil e-post eller passord", ["Prøv igjen, eller bruk demo-kontoen."])
        b += bn
        y += bh + 22
    else:
        y += 16
    b += field(24, y, W - 48, "E-post", "ola@eksempel.no" if error else "navn@eksempel.no", placeholder=not error)
    b += field(24, y + 88, W - 48, "Passord", "••••••••", state="error" if error else None)
    y += 184
    b += primary(24, y, W - 48, "Logg inn")
    y += 90
    b += rect(24, y, (W - 48) / 2 - 30, 1, 0, CTRL) + t(W / 2, y + 5, "eller", 13, SUB, 400, "middle")
    b += rect(W / 2 + 30, y, (W - 48) / 2 - 30, 1, 0, CTRL)
    b += secondary(24, y + 30, W - 48, "Prøv demo", "sun", 56)
    b += t(W / 2, y + 114, "Fiktive data. Ingen konto eller nøkkel trengs.", 13, SUB, 400, "middle")
    b += rect(W / 2 - 67, H - 9, 134, 5, 2.5, INK)
    return doc("Barneloggen – Logg inn" + (", feil" if error else ""), b)


def add_row(y):
    """Three role tiles (vertical icon + label) and a full-width 'Skriv en setning'."""
    out = ""
    tw = (W - 32 - 16) / 3
    for i, r in enumerate(["breast", "bottle", "solids"]):
        x = 16 + i * (tw + 8)
        fill, ink = ROLE[r]
        out += rect(x, y, tw, 76, 18, fill) + icon("plus", x + tw - 32, y + 12, 18, ink, 2.2)
        out += icon(ROLE_ICON[r], x + 14, y + 12, 26, ink, 2) + t(x + 14, y + 62, ROLE_NAME[r], 14, ink, 600)
    out += secondary(16, y + 86, W - 32, "Skriv en setning", "pen", 48)
    return out


def s_oversikt():
    b = header("Emma sover nå", "Lørdag 12. desember · siden 13:05", right=avatar())
    y = 128
    b += rect(0, y, W, 176, 0, SURF)
    b += t(24, y + 28, "I dag", 15, INK, 600) + t(W - 24, y + 28, "← sveip for tidligere", 12, SUB, 400, "end")
    seq = today()
    x = W - 24 - 94 - (len(seq) - 1) * 104
    tiles = ""
    for e in seq:
        if x > -94:
            tiles += tile(x, y + 46, e)
        x += 104
    b += f'<g clip-path="url(#band)">{tiles}</g>'
    b += primary(16, 316, W - 32, "Emma våknet", "sun")
    b += t(24, 400, "Legg til", 15, INK, 600)
    b += add_row(412)
    b += t(24, 566, "Siste 7 dager", 15, INK, 600) + week_legend(585)
    keys = [k for k in DAYS if k[1] < 12][::-1]
    yy = 594
    for k in keys[:3]:
        b += week_row(yy, k, DAYS[k])
        yy += 60
    b += tabbar(0)
    return doc("Barneloggen – Oversikt", b)


def s_tom():
    b = header("Emma", "Lørdag 12. desember", right=avatar())
    y = 128
    b += rect(0, y, W, 176, 0, SURF)
    b += t(24, y + 28, "I dag", 15, INK, 600)
    for i in range(2):
        b += rect(24 + i * 104, y + 46, 94, 104, 16, "none", CTRL, 1.5, "5 4")
    b += t(236, y + 90, "Første hendelse", 14, INK, 500) + t(236, y + 110, "havner her, i", 13, SUB, 400)
    b += t(236, y + 128, "rekkefølge.", 13, SUB, 400)
    b += primary(16, 316, W - 32, "Start søvn", "moon")
    b += t(24, 400, "Legg til", 15, INK, 600)
    b += add_row(412)
    b += t(24, 572, "Siste 7 dager", 15, INK, 600)
    b += rect(16, 586, W - 32, 120, 18, SURF)
    b += rect(30, 606, W - 80, 12, 4, QUIET)
    b += t(30, 656, "Uka fylles opp etter hvert som du logger.", 14, INK, 500)
    b += t(30, 678, "Hver dag får sin egen rad på en klokkeakse.", 13, SUB, 400)
    b += tabbar(0)
    return doc("Barneloggen – Oversikt, tom", b)


def s_dag(key=("Fre", 11, "Fredag"), confirm_at="15:30"):
    entries = DAYS[key]
    sl, meals = day_totals(entries)
    title = f"{key[2]} {key[1]}. desember"
    sub = f"Søvn {fmt_dur(sl)} · {meals} måltider" if entries else "Ingen hendelser"
    b = header(title, sub, back=True)
    y = 132
    if not entries:
        b += rect(16, y, W - 32, 210, 22, SURF)
        for i in range(3):
            b += rect(36 + i * 36, y + 24, 28, 28, 8, "none", CTRL, 1.5, "4 3")
        b += t(32, y + 92, "Ingen hendelser denne dagen.", 16, INK, 600)
        b += t(32, y + 116, "Du kan legge inn søvn og måltider", 13, SUB, 400)
        b += t(32, y + 135, "i ettertid.", 13, SUB, 400)
        b += secondary(32, y + 150, (W - 80) / 2, "Søvn", "moon", 44)
        b += secondary(48 + (W - 80) / 2, y + 150, (W - 80) / 2, "Måltid", "spoon", 44)
        b += tabbar(0)
        return doc(f"Barneloggen – {title}, tom", b)
    for e in entries:
        s, r, v, d = e
        fill, ink = ROLE[r]
        lab, det = entry_text(e, long=True)
        if s == confirm_at:
            b += rect(16, y, W - 32, 56, 18, SURF, ERR_LINE, 1.5)
            b += t(30, y + 24, f"Slette {ROLE_NAME[r]} kl. {s}?", 14, INK, 600)
            b += t(30, y + 42, "Kan ikke angres.", 12, SUB, 400)
            b += rect(W - 176, y + 6, 78, 44, 22, SURF, CTRL, 1.5) + t(W - 137, y + 33, "Avbryt", 14, INK, 500, "middle")
            b += rect(W - 90, y + 6, 66, 44, 22, DANGER) + t(W - 57, y + 33, "Slett", 14, "#fff", 600, "middle")
        else:
            b += rect(16, y, W - 32, 56, 16, fill)
            b += icon(ROLE_ICON[r], 30, y + 16, 24, ink, 2)
            b += t(66, y + 24, s, 14, ink, 700) + t(116, y + 24, lab, 14, ink, 600)
            b += t(66, y + 43, det, 12, ink, 400)
            b += del_btn(W - 66, y + 6, ink)
        y += 62
    b += tabbar(0)
    return doc(f"Barneloggen – {title}", b)


def s_sovn():
    b = header("Søvn", "Lørdag 12. desember")
    fill, ink = ROLE["sleep"]
    b += rect(16, 132, W - 32, 160, 22, fill, ink, 2, "6 5")
    b += icon("moon", 36, 150, 28, ink, 2.2) + t(74, 171, "Sover nå", 16, ink, 600)
    b += t(36, 232, "1 t 25 min", 44, ink, 600, extra='letter-spacing="-.02em"')
    b += t(36, 266, "Startet kl. 13:05", 14, ink, 400)
    b += field(16, 322, W - 32, "Våknet kl.", "14:30", note="Satt til nå. Trykk for å endre.")
    b += t(16, 444, "Hvordan var søvnen?", 13, INK, 500)
    b += chips(16, 456, W - 32, ["Rolig", "Urolig", "Ikke vurdert"], 2)
    b += primary(16, 520, W - 32, "Lagre oppvåkning", "sun")
    b += t(24, 612, "Tidligere i dag", 15, INK, 600)
    b += rect(16, 626, W - 32, 118, 18, SURF)
    b += rect(30, 640, 44, 44, 12, fill) + icon("moon", 40, 650, 24, ink, 2)
    b += t(88, 658, "09:30 – 10:15", 15, INK, 600) + t(88, 678, "45 min", 13, SUB, 400)
    b += del_btn(W - 66, 640, SUB, QUIET, "1")
    b += chips(30, 690, min(W - 60, 300), ["Rolig", "Urolig", "Ikke vurdert"], 0)
    b += tabbar(1)
    return doc("Barneloggen – Søvn", b)


def s_sovn_vaaken():
    b = header("Søvn", "Emma har vært våken i 1 t 10 min", clock="15:40")
    b += primary(16, 136, W - 32, "Start søvn", "moon")
    b += secondary(16, 204, W - 32, "Legg inn søvn i ettertid", "clock")
    b += t(24, 296, "I dag", 15, INK, 600) + t(W - 24, 296, "2 t 10 min søvn", 13, SUB, 400, "end")
    y = 310
    fill, ink = ROLE["sleep"]
    for (rng, dur, sel) in [("09:30 – 10:15", "45 min", 0), ("13:05 – 14:30", "1 t 25 min", 2)]:
        b += rect(16, y, W - 32, 118, 18, SURF)
        b += rect(30, y + 14, 44, 44, 12, fill) + icon("moon", 40, y + 24, 24, ink, 2)
        b += t(88, y + 32, rng, 15, INK, 600) + t(88, y + 52, dur, 13, SUB, 400)
        b += del_btn(W - 66, y + 14, SUB, QUIET, "1")
        b += chips(30, y + 64, min(W - 60, 300), ["Rolig", "Urolig", "Ikke vurdert"], sel)
        y += 128
    b += t(24, y + 18, "Søvnkvalitet kan endres når som helst.", 12, SUB, 400)
    b += t(24, y + 37, "Tidspunkter rettes ved å slette og legge inn på nytt.", 12, SUB, 400)
    b += tabbar(1)
    return doc("Barneloggen – Søvn, våken", b)


def s_overlapp():
    b = header("Legg inn søvn", "Lørdag 12. desember", back=True)
    bn, bh = banner(16, 132, W - 32, "Overlapper med en annen søvn",
                    ["Emma sov 09:30–10:15. Endre tidene,", "eller slett den andre søvnen først."])
    b += bn
    y = 132 + bh + 30
    half = (W - 32 - 16) / 2
    b += field(16, y, half, "Sovnet", "09:00")
    b += field(32 + half, y, half, "Våknet", "09:50", state="error")
    b += t(32 + half, y + 84, "Må være 09:30 eller tidligere", 12, ERR_INK, 500)
    y += 126
    b += t(16, y, "Hvordan var søvnen?", 13, INK, 500)
    b += chips(16, y + 12, W - 32, ["Rolig", "Urolig", "Ikke vurdert"], 0)
    b += primary(16, y + 84, W - 32, "Lagre søvn", disabled=True)
    b += t(W / 2, y + 170, "Lagres når tidene ikke overlapper.", 13, SUB, 400, "middle")
    b += tabbar(1)
    return doc("Barneloggen – Søvn overlapper", b)


def type_picker(y, selected, h=104):
    out = ""
    tw = (W - 32 - 16) / 3
    for i, r in enumerate(["breast", "bottle", "solids"]):
        x = 16 + i * (tw + 8)
        fill, ink = ROLE[r]
        sel = r == selected
        out += rect(x, y, tw, h, 18, fill, ink if sel else None, 2.5)
        out += icon(ROLE_ICON[r], x + 14, y + 14, 26, ink, 2)
        out += t(x + 14, y + h - 16, ROLE_NAME[r], 14, ink, 600)
        if sel:
            out += f'<circle cx="{x + tw - 20:.1f}" cy="{y + 20}" r="12" fill="{ink}"/>' + icon("check", x + tw - 28, y + 12, 16, "#fff", 2.6)
    return out


def s_mat_ny():
    b = header("Nytt måltid", "Lørdag 12. desember · 14:30", back=True)
    b += t(16, 148, "Hva slags måltid?", 13, INK, 500)
    b += type_picker(160, "solids")
    b += t(16, 302, "Beskriv det med en setning", 13, INK, 500)
    b += rect(16, 314, W - 32, 132, 18, SURF, NAVY, 2)
    for i, line in enumerate(["Emma spiste en halv banan og", "litt havregrøt klokken 10"]):
        b += t(32, 346 + i * 26, line, 17, INK, 400)
    b += rect(246, 351, 2, 22, 1, NAVY)
    b += icon("mic", 32, 406, 20, SUB, 1.8) + t(60, 421, "Du kan også diktere med tastaturet.", 13, SUB, 400)
    b += primary(16, 470, W - 32, "Lag utkast", "pen")
    b += t(W / 2, 560, "Ingenting lagres før du har sjekket utkastet.", 13, SUB, 400, "middle")
    b += secondary(16, 586, W - 32, "Fyll ut selv i stedet")
    b += tabbar(2)
    return doc("Barneloggen – Nytt måltid", b)


def role_fields(role, x, y, w, mode, values):
    """Fields for one meal type. mode: manual | draft | empty. Returns (svg, height)."""
    out, y0 = "", y
    fill, ink = ROLE[role]
    lc = ink if mode == "draft" else INK
    half = (w - 12) / 2

    def fv(key, ph):
        v = values.get(key)
        return (v, False) if v else (ph, True)

    if role == "breast":
        v1, p1 = fv("start", "tt:mm")
        v2, p2 = fv("dur", "min")
        out += field(x, y, half, "Startet kl.", v1, p1, state="missing" if (mode == "draft" and p1) else None, label_color=lc, miss=ink)
        out += field(x + half + 12, y, half, "Varighet", v2, p2, state="missing" if (mode == "draft" and p2) else None, label_color=lc, miss=ink)
        y += 84
        if mode == "draft" and p1:
            out += t(x, y + 4, "Starttid står ikke i setningen. Fyll inn.", 12.5, ink, 500)
            y += 22
        out += t(x, y + 14, "Side", 13, lc, 500)
        out += chips(x, y + 26, w, ["Venstre", "Høyre", "Begge"], values.get("side", 2), "breast")
        y += 80
    elif role == "bottle":
        v1, p1 = fv("time", "tt:mm")
        v2, p2 = fv("ml", "ml")
        out += field(x, y, half, "Tid", v1, p1, label_color=lc)
        out += field(x + half + 12, y, half, "Mengde", v2, p2, label_color=lc)
        y += 98
        out += t(x, y, "Innhold", 13, lc, 500)
        out += chips(x, y + 12, w, ["Morsmelk", "Morsmelkerstatning"], values.get("kind", 1), "bottle")
        y += 66
    else:
        v1, p1 = fv("time", "tt:mm")
        out += field(x, y, 130, "Tid", v1, p1, label_color=lc)
        y += 92
        out += t(x, y, "Matvarer", 13, lc, 500)
        y += 10
        foods = values.get("foods") or [("", "")]
        for name, amt in foods:
            out += rect(x, y, w, 52, 14, SURF, CTRL if mode != "draft" else None, 1.5)
            if name:
                out += t(x + 16, y + 31, name, 16, INK, 500)
            else:
                out += t(x + 16, y + 31, "Hva spiste Emma?", 16, SUB, 400)
            ax = x + w - 112
            if amt == "?":
                out += rect(ax, y + 8, 64, 36, 10, SURF, ink, 2, "4 3") + t(ax + 32, y + 31, "?", 16, ink, 600, "middle")
            elif amt:
                out += rect(ax, y + 8, 64, 36, 10, BG) + t(ax + 32, y + 31, amt, 16, INK, 500, "middle")
            else:
                out += rect(ax, y + 8, 64, 36, 10, SURF, CTRL, 1.5) + t(ax + 32, y + 31, "mengde", 11, SUB, 400, "middle")
            out += icon("x", x + w - 36, y + 14, 20, SUB, 2)
            y += 60
        if any(a == "?" for _, a in foods):
            missing = [n.lower() for n, a in foods if a == "?"][0]
            out += t(x, y + 10, f"Mengden for {missing} står ikke i setningen.", 12.5, ink, 500)
            out += t(x, y + 29, "Fyll inn, eller la den stå tom.", 12.5, ink, 400)
            y += 44
        out += rect(x, y, w, 46, 14, "none", ink if mode == "draft" else CTRL, 1.5)
        out += icon("plus", x + w / 2 - 72, y + 12, 22, ink if mode == "draft" else INK, 2)
        out += t(x + w / 2 - 42, y + 29, "Legg til matvare", 14, ink if mode == "draft" else INK, 600)
        y += 54
    return out, y - y0


def s_manual(role, values, title="Nytt måltid"):
    b = header(title, "Lørdag 12. desember · 14:30", back=True)
    b += t(16, 148, "Hva slags måltid?", 13, INK, 500)
    b += type_picker(160, role, 84)
    f, fh = role_fields(role, 16, 282, W - 32, "manual", values)
    b += f
    y = 282 + fh + 10
    b += primary(16, y, W - 32, "Lagre måltid", "check")
    b += secondary(16, y + 68, W - 32, "Skriv en setning i stedet", "pen", 48)
    b += tabbar(2)
    return doc(f"Barneloggen – {ROLE_NAME[role]}, fyll ut selv", b)


def s_draft(role, sentence, values, save_error=False):
    b = header("Sjekk utkastet", f"{ROLE_NAME[role]} · ikke lagret ennå", back=True)
    top = 128
    if save_error:
        bn, bh = banner(16, top, W - 32, "Fikk ikke lagret", ["Utkastet er tatt vare på. Sjekk nettet."])
        b += bn
        top += bh + 8
    b += rect(16, top, W - 32, 44 + 20 * len(sentence), 18, QUIET)
    b += t(32, top + 24, "Du skrev", 12, SUB, 500)
    for i, line in enumerate(sentence):
        b += t(32, top + 48 + i * 20, line, 15, INK, 400)
    y = top + 44 + 20 * len(sentence) + 12
    fill, ink = ROLE[role]
    f, fh = role_fields(role, 32, y + 62, W - 64, "draft", values)
    card_h = fh + 72
    b += rect(16, y, W - 32, card_h, 22, fill, ink, 2, "6 5")
    b += icon(ROLE_ICON[role], 32, y + 16, 24, ink, 2) + t(64, y + 34, "Utkast", 16, ink, 600)
    b += f
    y += card_h + (10 if save_error else 14)
    if save_error:
        b += primary(16, y, W - 32 - 128, "Prøv igjen", "retry")
    else:
        b += primary(16, y, W - 32 - 128, "Lagre måltid", "check")
    b += rect(W - 136, y, 120, 56, 28, SURF, CTRL, 1.5) + t(W - 76, y + 33.5, "Forkast", 15, INK, 600, "middle")
    b += tabbar(2)
    return doc(f"Barneloggen – KI-utkast, {ROLE_NAME[role]}" + (", lagring feilet" if save_error else ""), b)


def s_draft_failed():
    b = header("Nytt måltid", "Fast føde · fyll ut selv", back=True)
    bn, bh = banner(16, 128, W - 32, "Fikk ikke laget utkast nå",
                    ["Fyll ut feltene selv. Setningen din", "står under, så ingenting er tapt."], kind="info")
    b += bn
    y = 128 + bh + 12
    b += rect(16, y, W - 32, 74, 18, QUIET)
    b += t(32, y + 24, "Du skrev", 12, SUB, 500)
    b += t(32, y + 48, "«Emma spiste en halv banan og litt", 14, INK, 400)
    b += t(32, y + 66, "havregrøt klokken 10»", 14, INK, 400)
    y += 98
    f, fh = role_fields("solids", 16, y, W - 32, "empty", {})
    b += f
    b += primary(16, y + fh + 8, W - 32, "Lagre måltid", "check")
    b += tabbar(2)
    return doc("Barneloggen – Utkast feilet", b)


def s_mat(empty=False):
    b = header("Mat", "Lørdag 12. desember")
    b += primary(16, 132, W - 32, "Nytt måltid", "plus")
    if not empty:
        b += rect(16, 200, W - 32, 64, 18, SURF)
        fill, ink = ROLE["solids"]
        b += rect(30, 210, 44, 44, 12, fill) + icon("spoon", 40, 220, 24, ink, 2)
        b += t(88, 228, "Siste måltid kl. 12:20", 14, INK, 600) + t(88, 248, "Fast føde · 2 t 10 min siden", 12.5, SUB, 400)
    y = 300 if not empty else 228
    b += t(24, y, "Matkatalog", 17, INK, 600)
    if empty:
        b += rect(16, y + 16, W - 32, 168, 22, SURF, CTRL, 1.5, "6 5")
        b += rect(32, y + 36, 44, 44, 12, ROLE["solids"][0]) + icon("spoon", 42, y + 46, 24, ROLE["solids"][1], 2)
        b += t(32, y + 110, "Matkatalogen er tom.", 16, INK, 600)
        b += t(32, y + 134, "Hver ny matvare du logger under fast", 13, SUB, 400)
        b += t(32, y + 153, "føde havner her, med datoen den ble", 13, SUB, 400)
        b += t(32, y + 172, "smakt første gang.", 13, SUB, 400)
        b += tabbar(2)
        return doc("Barneloggen – Mat, tom katalog", b)
    b += t(W - 24, y, f"{len(CATALOG)} matvarer · nyeste først", 12, SUB, 400, "end")
    y += 16
    for name, first, n in CATALOG[:7]:
        b += rect(16, y, W - 32, 56, 14, SURF)
        b += t(30, y + 24, name, 15, INK, 600)
        b += t(30, y + 43, f"Første gang {first}", 12, SUB, 400)
        b += t(W - 30, y + 34, f"{n} {'gang' if n == 1 else 'ganger'}", 13, INK, 500, "end")
        if n == 1:
            b += rect(W - 140, y + 18, 46, 24, 12, ROLE["solids"][0]) + t(W - 117, y + 35, "Ny", 12, ROLE["solids"][1], 600, "middle")
        y += 62
    b += tabbar(2)
    return doc("Barneloggen – Mat", b)


def s_profil():
    b = header("Profil")
    b += rect(16, 128, W - 32, 96, 22, SURF)
    b += rect(32, 144, 64, 64, 18, QUIET) + t(64, 187, "E", 28, NAVY, 600, "middle")
    b += t(112, 170, "Emma", 20, INK, 600) + t(112, 194, "9 måneder", 14, SUB, 400)
    b += rect(W - 122, 156, 90, 32, 16, QUIET, CTRL, 1) + t(W - 77, 177, "Demo", 13, NAVY, 600, "middle")
    b += field(16, 256, W - 32, "Navn", "Emma")
    b += field(16, 340, W - 32, "Fødselsdato", "12.03.2026")
    b += field(16, 424, W - 32, "Kallenavn (valgfritt)", "Legg til kallenavn", True)
    b += field(16, 508, W - 32, "Kommentar (valgfritt)", "For eksempel noe du vil huske", True)
    b += primary(16, 600, W - 32, "Lagre endringer", "check")
    b += t(24, 694, "Du er logget inn i demo-kontoen.", 13, SUB, 400)
    b += t(24, 716, "Alle data her er fiktive.", 13, SUB, 400)
    b += t(W - 24, 705, "Logg ut", 15, NAVY, 600, "end", 'text-decoration="underline"')
    b += tabbar(3)
    return doc("Barneloggen – Profil", b)


def s_barn_ny(state="empty"):
    """First run on a Real Account with no child: create the child (FR-2). No tab bar until a child exists.
    state: empty (arrival) | filled | error (validation on tap of save) | save_error (network/server).
    The primary action is always enabled; validation runs when it is tapped."""
    titles = {"empty": "", "filled": ", utfylt", "error": ", feil i skjemaet", "save_error": ", lagring feilet"}
    b = statusbar()
    b += t(24, 88, "Hvem skal du logge for?", 24, INK, 600, extra='letter-spacing="-.02em"')
    b += t(24, 112, "Navn og fødselsdato er nok for å starte.", 14, SUB, 400)
    top = 136
    if state == "save_error":
        bn, bh = banner(16, 128, W - 32, "Fikk ikke lagret – sjekk nettet", [])
        b += bn
        top = 128 + bh + 12
    filled = state in ("filled", "save_error")
    # live preview of how the child appears in the app (same card as Profil)
    b += rect(16, top, W - 32, 96, 22, SURF)
    if filled:
        b += rect(32, top + 16, 64, 64, 18, QUIET) + t(64, top + 59, "E", 28, NAVY, 600, "middle")
        b += t(112, top + 42, "Emma", 20, INK, 600) + t(112, top + 66, "9 måneder", 14, SUB, 400)
    else:
        b += rect(32, top + 16, 64, 64, 18, "none", CTRL, 1.5, "5 4") + t(64, top + 59, "?", 26, SUB, 500, "middle")
        b += t(112, top + 42, "Barnet", 20, SUB, 600) + t(112, top + 66, "Alder vises her", 14, SUB, 400)
    y = top + 128
    note = "Vises bare i appen. KI-en får aldri navnet."
    if state == "error":
        b += field(16, y, W - 32, "Navn", "For eksempel Emma", True, state="error", note="Skriv inn navnet til barnet.")
    elif filled:
        b += field(16, y, W - 32, "Navn", "Emma", note=note)
    else:
        b += field(16, y, W - 32, "Navn", "For eksempel Emma", True, note=note)
    y += 114
    if state == "error":
        b += field(16, y, W - 32, "Fødselsdato", "12.03.2027", state="error", note="Datoen kan ikke være frem i tid.")
        y += 114
    else:
        b += field(16, y, W - 32, "Fødselsdato", "12.03.2026" if filled else "dd.mm.åååå", not filled)
        y += 84
    b += field(16, y, W - 32, "Kallenavn (valgfritt)", "Legg til kallenavn", True)
    y += 84
    b += field(16, y, W - 32, "Kommentar (valgfritt)", "For eksempel noe du vil huske", True)
    y += 90
    if state == "save_error":
        b += primary(16, y, W - 32, "Prøv igjen", "retry")
    else:
        b += primary(16, y, W - 32, "Lagre og start", "check")
    y += 104
    b += t(24, y, "Feil konto?", 13, SUB, 400)
    b += t(W - 24, y, "Logg ut", 15, NAVY, 600, "end", 'text-decoration="underline"')
    b += rect(W / 2 - 67, H - 9, 134, 5, 2.5, INK)
    return doc("Barneloggen – Legg til barnet" + titles[state], b)


SOLIDS_DRAFT = dict(time="10:00", foods=[("Banan", "½"), ("Havregrøt", "?")])
SCREENS = [
    ("01-logg-inn", lambda: s_login()),
    ("02-oversikt", s_oversikt),
    ("03-oversikt-tom", s_tom),
    ("04-dag", lambda: s_dag()),
    ("05-sovn", s_sovn),
    ("06-sovn-overlapp", s_overlapp),
    ("07-nytt-maltid", s_mat_ny),
    ("08-ki-utkast", lambda: s_draft("solids", ["«Emma spiste en halv banan og litt", "havregrøt klokken 10»"], SOLIDS_DRAFT)),
    ("09-profil", s_profil),
    ("10-mat", lambda: s_mat()),
    ("11-amming", lambda: s_manual("breast", dict(start="11:30", dur="12 min", side=2))),
    ("12-flaske", lambda: s_manual("bottle", dict(time="06:40", ml="180 ml", kind=1))),
    ("13-fast-fode", lambda: s_manual("solids", dict(time="12:20", foods=[("Avokado", ""), ("Brokkoli", "")]))),
    ("14-ki-utkast-amming", lambda: s_draft("breast", ["«Ammet på venstre side i et kvarter»"], dict(dur="15 min", side=0))),
    ("15-ki-utkast-flaske", lambda: s_draft("bottle", ["«Ga 150 ml morsmelk klokka tre»"], dict(time="15:00", ml="150 ml", kind=0))),
    ("16-utkast-feilet", s_draft_failed),
    ("17-lagring-feilet", lambda: s_draft("solids", ["«Emma spiste en halv banan og litt", "havregrøt klokken 10»"], SOLIDS_DRAFT, save_error=True)),
    ("18-logg-inn-feil", lambda: s_login(error=True)),
    ("19-sovn-vaaken", s_sovn_vaaken),
    ("20-dag-tom", lambda: s_dag(("Søn", 6, "Søndag"))),
    ("21-mat-tom", lambda: s_mat(empty=True)),
    ("22-barn-ny", lambda: s_barn_ny("empty")),
    ("23-barn-ny-utfylt", lambda: s_barn_ny("filled")),
    ("24-barn-ny-feil", lambda: s_barn_ny("error")),
    ("25-barn-ny-lagring-feilet", lambda: s_barn_ny("save_error")),
]
NARROW = ["02-oversikt", "05-sovn", "08-ki-utkast", "22-barn-ny"]


def render(name, fn, width, height):
    global W, H
    W, H = width, height
    svg = fn()
    with open(os.path.join(HERE, name + ".svg"), "w", encoding="utf-8") as fh:
        fh.write(svg)


if __name__ == "__main__":
    for old in os.listdir(HERE):
        if old.endswith(".svg"):
            os.remove(os.path.join(HERE, old))
    names = []
    for name, fn in SCREENS:
        render(name, fn, 390, 844)
        names.append((name, 390, 844))
    for name, fn in SCREENS:
        if name in NARROW:
            render(name + "-360", fn, 360, 844)
            names.append((name + "-360", 360, 844))
    cells = "".join(
        f'<figure><object data="{n}.svg" type="image/svg+xml" aria-label="{n}" style="width:{w}px;height:{h}px"></object>'
        f'<figcaption>{n}</figcaption></figure>' for n, w, h in names)
    html = ('<!DOCTYPE html><html lang="nb"><head><meta charset="utf-8"><title>Barneloggen – Dagsrytme</title><style>'
            'body{margin:0;padding:32px;background:#e9e6f2;font-family:system-ui,sans-serif;color:#221d3a}'
            'h1{font-size:20px;margin:0 0 24px}.g{display:grid;grid-template-columns:repeat(4,390px);gap:32px;align-items:start}'
            'figure{margin:0}object{display:block;border-radius:28px;box-shadow:0 8px 24px rgba(34,29,58,.12)}'
            'figcaption{margin-top:10px;font-weight:600}</style></head><body><h1>Barneloggen – Dagsrytme, Tier 1-skjermer</h1>'
            f'<div class="g">{cells}</div></body></html>')
    with open(os.path.join(HERE, "index.html"), "w", encoding="utf-8") as fh:
        fh.write(html)
    print("ok", len(names))
