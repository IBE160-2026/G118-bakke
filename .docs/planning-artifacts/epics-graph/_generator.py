"""Draws epics-dependencies.svg: every story, grouped in one lane per epic, placed left to right
by dependency depth, with arrows from each prerequisite. Status comes from sprint-status.yaml.

Run: python .docs/planning-artifacts/epics-graph/_generator.py
"""

import re
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
STATUS_FILE = ROOT / ".docs" / "implementation-artifacts" / "sprint-status.yaml"
OUT = HERE / "epics-dependencies.svg"

EPICS = {
    1: ("Innlogging, demo og barneprofil", "#ebe6f7", "#1f2a6b"),
    2: ("Søvn", "#cfd8ff", "#1f2a6b"),
    3: ("Måltider og matkatalog", "#ffe1b6", "#6b3c08"),
    4: ("KI-utkast", "#cdeedc", "#14532d"),
    5: ("Oversikt og dagvisning", "#ffd6e1", "#6e1d3b"),
    6: ("Railway og overlevering", "#e6e1f3", "#221d3a"),
}

# id: (title, prerequisites). Derived from the acceptance criteria in epics.md.
STORIES = {
    "1.1": ("Skjelett: kjør med én kommando", []),
    "1.2": ("Dagsrytme-utseende og kontroller", ["1.1"]),
    "1.3": ("Innlogging og demo", ["1.1", "1.2"]),
    "1.4": ("Legg til første barn", ["1.3"]),
    "1.5": ("Se og endre profil", ["1.4"]),
    "1.6": ("Opprett konto i appen", ["1.3"]),
    "2.1": ("Søvn som aldri overlapper (API)", ["1.4"]),
    "2.2": ("Felles lesing av dag og uke", ["2.1"]),
    "2.3": ("Start søvn og oppvåkning", ["2.2"]),
    "2.4": ("Kvalitet og sletting", ["2.3"]),
    "2.5": ("Søvn i ettertid og overlapp", ["2.3"]),
    "2.6": ("Demosøvn for fire uker", ["2.1"]),
    "3.1": ("Måltider med én kontrakt (API)", ["2.2"]),
    "3.2": ("Logg et måltid manuelt", ["3.1"]),
    "3.3": ("Mat-fanen og matkatalogen", ["3.2"]),
    "3.4": ("Demomåltider for fire uker", ["3.1", "2.6"]),
    "4.1": ("Guard: bare det setningen sier", ["1.1"]),
    "4.2": ("Utkast-endepunkt i Mock Mode", ["4.1", "1.4"]),
    "4.3": ("Ekte modell med fallback", ["4.2"]),
    "4.4": ("Fra setning til lagret måltid", ["4.2", "3.2"]),
    "4.5": ("Når utkast eller lagring feiler", ["4.4"]),
    "5.1": ("Dagens tavle", ["2.3", "3.2"]),
    "5.2": ("Uka på klokkeaksen", ["5.1"]),
    "5.3": ("Åpne en dag og slett", ["5.1", "2.5"]),
    "6.1": ("Tre brukerreiser ende til ende", ["4.4", "5.3"]),
    "6.2": ("README og retteveien", ["6.1"]),
    "6.3": ("Railway med backup", ["1.4"]),
    "6.4": ("Bekreft KI-modellen", ["4.3"]),
}

STATUS_LABEL = {
    "done": "ferdig",
    "review": "til review",
    "in-progress": "pågår",
    "ready-for-dev": "klar",
    "backlog": "ikke startet",
}

INK, SUB, BG, NAVY, LINE = "#221d3a", "#5d5778", "#f4f1fb", "#1f2a6b", "#7d7699"
COL_W, NODE_W, NODE_H, ROW_H = 178, 156, 54, 66
LEFT, TOP, LANE_PAD = 190, 118, 14


def read_status() -> dict[str, str]:
    out: dict[str, str] = {}
    if not STATUS_FILE.exists():
        return out
    for m in re.finditer(r"^\s+(\d+)-(\d+)-[\w-]+:\s*([\w-]+)", STATUS_FILE.read_text(encoding="utf-8"), re.M):
        out[f"{m.group(1)}.{m.group(2)}"] = m.group(3)
    return out


def levels() -> dict[str, int]:
    lv: dict[str, int] = {}

    def depth(s: str) -> int:
        if s not in lv:
            deps = STORIES[s][1]
            lv[s] = 0 if not deps else 1 + max(depth(d) for d in deps)
        return lv[s]

    for s in STORIES:
        depth(s)
    return lv


def critical_path(lv: dict[str, int]) -> set[tuple[str, str]]:
    """Edges on the longest dependency chain ending at the deepest story."""
    end = max(STORIES, key=lambda s: (lv[s], s))
    edges, cur = set(), end
    while STORIES[cur][1]:
        prev = max(STORIES[cur][1], key=lambda d: (lv[d], d))
        edges.add((prev, cur))
        cur = prev
    return edges


def wrap(text: str, width: int = 22) -> list[str]:
    words, lines, line = text.split(), [], ""
    for w in words:
        if line and len(line) + 1 + len(w) > width:
            lines.append(line)
            line = w
        else:
            line = f"{line} {w}".strip()
    lines.append(line)
    return lines[:2]


def main() -> None:
    status = read_status()
    lv = levels()
    crit = critical_path(lv)
    n_cols = max(lv.values()) + 1

    # Rows inside each lane: stack stories that share a column.
    slot: dict[str, int] = {}
    lane_rows: dict[int, int] = {}
    for e in EPICS:
        used: dict[int, int] = {}
        for s in sorted((s for s in STORIES if int(s.split(".")[0]) == e), key=lambda s: (lv[s], s)):
            slot[s] = used.get(lv[s], 0)
            used[lv[s]] = slot[s] + 1
        lane_rows[e] = max(used.values())

    lane_y: dict[int, float] = {}
    y = TOP
    for e in EPICS:
        lane_y[e] = y
        y += lane_rows[e] * ROW_H + 2 * LANE_PAD + 10
    height = y + 70
    width = LEFT + n_cols * COL_W + 30

    pos = {}
    for s in STORIES:
        e = int(s.split(".")[0])
        pos[s] = (LEFT + lv[s] * COL_W, lane_y[e] + LANE_PAD + slot[s] * ROW_H)

    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height:.0f}" viewBox="0 0 {width} {height:.0f}" '
        'font-family="Lexend, Segoe UI, sans-serif">',
        "<defs>"
        f'<marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{LINE}"/></marker>'
        f'<marker id="ac" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{NAVY}"/></marker>'
        "</defs>",
        f'<rect width="100%" height="100%" fill="{BG}"/>',
        f'<text x="24" y="44" font-size="26" font-weight="600" fill="{INK}">Barneloggen: epics, stories og avhengigheter</text>',
        f'<text x="24" y="70" font-size="14" fill="{SUB}">En pil går fra det som må være ferdig først. Kolonnene viser hvor dypt en story ligger i kjeden; '
        "stories i samme kolonne kan bygges samtidig. Den tykke navy-linja er den lengste kjeden (kritisk sti).</text>",
    ]

    # Column guides.
    for c in range(n_cols):
        x = LEFT + c * COL_W
        out.append(f'<text x="{x + NODE_W / 2}" y="{TOP - 12}" font-size="11" fill="{SUB}" text-anchor="middle">trinn {c + 1}</text>')

    # Lanes.
    for e, (name, fill, ink) in EPICS.items():
        h = lane_rows[e] * ROW_H + 2 * LANE_PAD - (ROW_H - NODE_H)
        yy = lane_y[e]
        out.append(f'<rect x="16" y="{yy}" width="{width - 32}" height="{h}" rx="16" fill="#ffffff"/>')
        out.append(f'<rect x="16" y="{yy}" width="8" height="{h}" rx="4" fill="{ink}"/>')
        out.append(f'<text x="36" y="{yy + 28}" font-size="15" font-weight="600" fill="{INK}">Epic {e}</text>')
        for i, line in enumerate(wrap(name, 18)):
            out.append(f'<text x="36" y="{yy + 48 + i * 17}" font-size="13" fill="{SUB}">{escape(line)}</text>')

    # Edges (behind nodes); critical ones last so they sit on top.
    def edge(a: str, b: str, critical: bool) -> str:
        x1, y1 = pos[a][0] + NODE_W, pos[a][1] + NODE_H / 2
        x2, y2 = pos[b][0] - 2, pos[b][1] + NODE_H / 2
        dx = max(30, (x2 - x1) / 2)
        color, sw, mk = (NAVY, 3, "ac") if critical else (LINE, 1.4, "a")
        if abs(y1 - y2) < 1 and lv[b] - lv[a] > 1:
            # Same row, skipping columns: dip under the nodes in between instead of crossing them.
            low = y1 + NODE_H / 2 + 6
            d = f"M{x1} {y1} C{x1 + 24} {y1} {x1 + 10} {low} {x1 + 40} {low} L{x2 - 40} {low} C{x2 - 10} {low} {x2 - 24} {y2} {x2} {y2}"
        else:
            d = f"M{x1} {y1} C{x1 + dx} {y1} {x2 - dx} {y2} {x2} {y2}"
        return (
            f'<path d="{d}" fill="none" stroke="{color}" '
            f'stroke-width="{sw}" stroke-opacity="{1 if critical else 0.75}" marker-end="url(#{mk})"/>'
        )

    all_edges = [(d, s) for s, (_, deps) in STORIES.items() for d in deps]
    out += [edge(a, b, False) for a, b in all_edges if (a, b) not in crit]
    out += [edge(a, b, True) for a, b in all_edges if (a, b) in crit]

    # Nodes.
    for s, (title, _) in STORIES.items():
        e = int(s.split(".")[0])
        _, fill, ink = EPICS[e]
        x, yy = pos[s]
        st = status.get(s, "backlog")
        dash = ' stroke-dasharray="6 4"' if st in ("in-progress", "review", "ready-for-dev") else ""
        stroke = f' stroke="{ink}" stroke-width="2"{dash}' if st != "backlog" else f' stroke="{LINE}" stroke-width="1"'
        out.append(f'<rect x="{x}" y="{yy}" width="{NODE_W}" height="{NODE_H}" rx="12" fill="{fill}"{stroke}/>')
        out.append(f'<text x="{x + 10}" y="{yy + 18}" font-size="13" font-weight="700" fill="{ink}">{s}</text>')
        label = STATUS_LABEL.get(st, st)
        if st == "done":
            out.append(f'<circle cx="{x + NODE_W - 14}" cy="{yy + 14}" r="8" fill="{ink}"/>'
                       f'<path d="M{x + NODE_W - 18} {yy + 14}l3 3l5-6" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>')
        else:
            out.append(f'<text x="{x + NODE_W - 8}" y="{yy + 18}" font-size="10" fill="{ink}" text-anchor="end">{label}</text>')
        for i, line in enumerate(wrap(title)):
            out.append(f'<text x="{x + 10}" y="{yy + 34 + i * 14}" font-size="11.5" fill="{ink}">{escape(line)}</text>')

    # Legend.
    ly = height - 40
    items = [("ferdig", "solid kant og hake"), ("pågår / til review", "stiplet kant"), ("ikke startet", "tynn grå kant")]
    lx = 24
    for i, (name, desc) in enumerate(items):
        dash = ' stroke-dasharray="6 4"' if i == 1 else ""
        sw = "1" if i == 2 else "2"
        col = LINE if i == 2 else NAVY
        out.append(f'<rect x="{lx}" y="{ly - 14}" width="34" height="20" rx="6" fill="#ffffff" stroke="{col}" stroke-width="{sw}"{dash}/>')
        out.append(f'<text x="{lx + 44}" y="{ly}" font-size="13" fill="{INK}">{name}: <tspan fill="{SUB}">{desc}</tspan></text>')
        lx += 300
    out.append(f'<path d="M{lx} {ly - 4} h40" stroke="{NAVY}" stroke-width="3" marker-end="url(#ac)"/>'
               f'<text x="{lx + 52}" y="{ly}" font-size="13" fill="{INK}">kritisk sti</text>')

    out.append("</svg>")
    OUT.write_text("\n".join(out), encoding="utf-8")
    print(f"Wrote {OUT} ({len(STORIES)} stories, {n_cols} trinn)")


if __name__ == "__main__":
    main()
