#!/usr/bin/env python3
# Kontrastprüfung der in den Scouting-Mockups verwendeten Farbpaare (WCAG 2.2, relative Leuchtdichte).

def lum(hexcolor):
    h = hexcolor.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def ratio(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


PAIRS = [
    ("Fließtext auf App-Grund", "#14251b", "#f1f3ee", 4.5),
    ("Fließtext auf Karte", "#14251b", "#ffffff", 4.5),
    ("Kartentext (Auszug) auf Karte", "#23382c", "#ffffff", 4.5),
    ("Detail-Fließtext auf Grund", "#1c2f24", "#f1f3ee", 4.5),
    ("Eyebrow / Tageskopf / Gegner", "#2f5a45", "#ffffff", 4.5),
    ("Eyebrow / Tageskopf auf Grund", "#2f5a45", "#f1f3ee", 4.5),
    ("Lead / Hilfstext auf Grund", "#465a4d", "#f1f3ee", 4.5),
    ("Lead / Hilfstext auf Karte", "#465a4d", "#ffffff", 4.5),
    ("Sekundärtext (muted-foreground) auf Karte", "#58685e", "#ffffff", 4.5),
    ("Sekundärtext auf Grund", "#58685e", "#f1f3ee", 4.5),
    ("Hinweistext auf Datenschutzfläche", "#465a4d", "#e4ebe1", 4.5),
    ("Fetttext Datenschutz auf Fläche", "#1b3526", "#e4ebe1", 4.5),
    ("Platzhaltertext auf Eingabe", "#647568", "#ffffff", 4.5),
    ("Primärbutton: Weiß auf Grün", "#ffffff", "#0f3b26", 4.5),
    ("Aktiver Nav-Eintrag: Weiß auf Sidebar", "#ffffff", "#0b2a1c", 4.5),
    ("Aktiver Nav-Eintrag auf aktivem Feld", "#ffffff", "#143b29", 4.5),
    ("Inaktive Nav-Beschriftung (62 % Weiß über Sidebar gemischt)", "#98a79d", "#0b2a1c", 4.5),
    ("Fehlertext (Datum, Limit) auf Grund", "#9a2216", "#f1f3ee", 4.5),
    ("Fehlertext auf Karte", "#9a2216", "#ffffff", 4.5),
    ("Fehlertext im Fehlerkasten", "#7d1c13", "#fbece9", 4.5),
    ("Fehlertext im Fehlerkasten (Unterzeile)", "#6e2a22", "#fbece9", 4.5),
    ("Destruktiver Button: Weiß auf Rot", "#ffffff", "#b42318", 4.5),
    ("Destruktiver Textlink auf Karte", "#b42318", "#ffffff", 4.5),
    ("Erfolgszeile: Text auf heller Fläche", "#1f3810", "#eef7dd", 4.5),
    ("Zählerwarnung auf Grund", "#8a5200", "#f1f3ee", 4.5),
    ("Zählerwarnung auf Warnfläche", "#8a5200", "#fdf3e1", 4.5),
    ("Fehlertext direkt auf Fehlerfläche", "#9a2216", "#fbece9", 4.5),
    ("Iconfarbe (Eingaben, Hinweis, Huelle) auf Weiß", "#4a5d50", "#ffffff", 4.5),
    ("Erfolgs-Icon auf Erfolgsfläche", "#2f6b1f", "#eef7dd", 3.0),
    ("Markierung: Text auf Markierungsfläche", "#23382c", "#d9f0a3", 4.5),
    ("Beschriftung Tag/Chip auf Sekundärfläche", "#2f5a45", "#e4ebe1", 4.5),
    ("Board: Lede auf Board-Fläche", "#3f5247", "#e3e8df", 4.5),
    ("Board: Caption auf Board-Fläche", "#465a4d", "#e3e8df", 4.5),
    ("Rahmen Eingabefeld (nicht-textlich)", "#7a8b75", "#ffffff", 3.0),
    ("Rahmen Eingabefeld auf Grund (nicht-textlich)", "#7a8b75", "#f1f3ee", 3.0),
    ("Fokusring dunkelgrün auf Grund (nicht-textlich)", "#0f3b26", "#f1f3ee", 3.0),
    ("Iconfarbe Chevron (dekorativ, nicht-textlich)", "#6f8172", "#ffffff", 3.0),
    ("Platzhalter Datum (TT.MM.JJJJ) auf Weiß", "#647568", "#ffffff", 4.5),
]

if __name__ == "__main__":
    bad = 0
    for name, fg, bg, need in PAIRS:
        r = ratio(fg, bg)
        ok = r >= need
        bad += 0 if ok else 1
        print(f"{'OK ' if ok else 'FAIL'} {r:5.2f}:1 (>= {need})  {name}  [{fg} auf {bg}]")
    print(f"\n{len(PAIRS) - bad} von {len(PAIRS)} Paaren erfüllen ihr Kriterium.")
