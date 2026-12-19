#!/usr/bin/env python3
# Taktelio · Scouting-Modul (t_59936b81)
# Erzeugt die fünf Mockup-Boards (HTML) für Erfassung, Liste, Detail und Zustände.
# Statische Entwürfe, keine Implementierung. Daten sind fiktiv.

import html
import re
from datetime import date
from pathlib import Path

OUT = Path(__file__).resolve().parent
TODAY = date(2026, 12, 18)

# ---------------------------------------------------------------- Daten
OBS = [
    {"key": "o1", "date": date(2026, 12, 18), "gegner": "SV Musterbach",
     "text": "Erste Halbzeit: Die Mannschaft hat hoch gepresst und den Gegner zu langen Bällen gezwungen. Nach dem 1:2-Rückstand wurde sofort umgeschaltet und flach durch das Zentrum aufgebaut. Nach eigenem Ballverlust fehlte acht Sekunden lang die Zuordnung im Mittelfeld, zweimal kam der Gegner dadurch frei zum Abschluss. In der Schlussminute blieb das Team ruhig und hat den Siegtreffer vorbereitet."},
    {"key": "o2", "date": date(2026, 12, 18), "gegner": "SV Musterbach",
     "text": "Standards: Sieben Ecken, alle lang und halbhoch, keine auf den kurzen Pfosten. Die Zuordnung am zweiten Pfosten ging zweimal verloren. Der Gegner war über die Außenbahn immer einen Schritt schneller."},
    {"key": "o3", "date": date(2026, 12, 14), "gegner": "TuS Grünfeld",
     "text": "Auf nassem Rasen hat die Mannschaft das Pressing zu spät angesetzt, der Gegner kam mit langen Bällen hinter die Abwehr. Ab der 30. Minute wurde die Kette tiefer gezogen, danach gab es kaum noch Chancen gegen uns. Das Umschaltspiel nach Ballgewinn war gut, der letzte Pass kam zu ungenau."},
    {"key": "o4", "date": date(2026, 12, 7), "gegner": "FC Lindenhof",
     "text": "Gegen eine Dreierkette im Aufbau hatten wir im ersten Durchgang Probleme, in die Halbräume zu kommen. Die Mannschaft hat sich dann auf die rechte Seite verlagert und mit dem Achter im Rücken der Kette gedoppelt. Das hat gut funktioniert."},
    {"key": "o5", "date": date(2026, 11, 29), "gegner": "SSV Altenbrück",
     "text": "Körperlich unterlegen, aber spielerisch klar überlegen. Die Mannschaft hat den Ball laufen lassen und geduldig auf die Lücke gewartet. Beim Gegenstoß fehlte zweimal die Absicherung, weil beide Außen zu früh aufgerückt sind. Die Ruhe am Ball war auffällig gut."},
    {"key": "o6", "date": date(2026, 11, 22), "gegner": "",
     "text": "Abschlusstraining vor dem Heimspiel: Im 11 gegen 11 wurde das Aufbauspiel über den Torwart geübt, bewusst als vierter Mannschaftsteil. Die Abläufe sitzen noch nicht, vor allem bei Ballverlust im Aufbau. Die Zuordnung nach eigenem Abschluss hat dafür gut funktioniert."},
    {"key": "o7", "date": date(2026, 11, 15), "gegner": "SC Nordhain",
     "text": "Turnier, drei Spiele à 20 Minuten. Die erste Partie wurde verschlafen, danach stark gesteigert. Die Mannschaft hat die undankbare Rolle angenommen und aus einer tiefen Fünferkette gekontert. Drei Tore nach Ballgewinn im Mittelfeld. Die Belastung über das Turnier wurde gut weggesteckt."},
]
O = {o["key"]: o for o in OBS}

MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August",
          "September", "Oktober", "November", "Dezember"]
WOCHENTAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]

PRIV_B = "Keine sensiblen personenbezogenen Angaben eintragen."
PRIV_S = "Beschreibe das Verhalten der Mannschaft, nicht einzelne Personen."
LEAD_NEW = "Datum ist mit heute vorbelegt. Gegner und Freitext sind optional."
LEAD_EDIT = "Datum ist Pflicht. Gegner und Freitext kannst du leer lassen."
MAX_TEXT = 2000
MAX_OPP = 80
PH_TEXT = "Was ist dir aufgefallen? z. B. Aufbau, Pressing, Standards, Reaktion nach Rückstand."


def de_date(d):
    return f"{d.day}. {MONATE[d.month - 1]} {d.year}"


def long_date(d):
    return f"{WOCHENTAGE[d.weekday()]}, {de_date(d)}"


def day_label(d):
    if d == TODAY:
        return f"Heute · {long_date(d)}"
    return long_date(d)


def nfmt(n):
    return f"{n:,}".replace(",", ".")


def esc(s):
    return html.escape(s, quote=True)


# ---------------------------------------------------------------- Icons
_P = {
    "clipboard": '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
    "calendar": '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    "megaphone": '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    "search": '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    "pen": '<path d="M15.707 21.293a1 1 0 0 1-1.414 0l-1.586-1.586a1 1 0 0 1 0-1.414l5.586-5.586a1 1 0 0 1 1.414 0l1.586 1.586a1 1 0 0 1 0 1.414z"/><path d="m18 13-1.375-6.874a1 1 0 0 0-.746-.776L3.235 2.028a1 1 0 0 0-1.207 1.207L5.35 15.879a1 1 0 0 0 .776.746L13 18"/><path d="m2.3 2.3 7.286 7.286"/><circle cx="11" cy="11" r="2"/>',
    "plus": '<path d="M5 12h14M12 5v14"/>',
    "chevr": '<path d="m9 18 6-6-6-6"/>',
    "chevd": '<path d="m6 9 6 6 6-6"/>',
    "chevl": '<path d="m15 18-6-6 6-6"/>',
    "x": '<path d="M18 6 6 18M6 6l12 12"/>',
    "shield": '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    "alert": '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    "warn": '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
    "check": '<path d="M20 6 9 17l-5-5"/>',
    "trash": '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>',
    "pencil": '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    "book": '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    "refresh": '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    "loader": '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
}


def ic(name, size=20, sw=2, cls=""):
    return (f'<svg class="{cls}" viewBox="0 0 24 24" width="{size}" height="{size}" fill="none" '
            f'stroke="currentColor" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" '
            f'aria-hidden="true">{_P[name]}</svg>')


# ---------------------------------------------------------------- Bausteine
def board(kicker, title, lede, tags, body):
    tag_html = "".join(f'<span class="tag">{t}</span>' for t in tags)
    return f'''<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} · Taktelio Scouting</title>
<link rel="stylesheet" href="scouting.css">
</head>
<body>
<div class="bd">
  <header class="bd-head">
    <p class="bd-kicker">{kicker}</p>
    <h1 class="bd-title">{title}</h1>
    <p class="bd-lede">{lede}</p>
    <div class="bd-meta">{tag_html}</div>
  </header>
{body}
</div>
</body>
</html>
'''


def col(kicker, title, desc, inner, cap_min=None, wide=False):
    style = f' style="min-height:{cap_min}px"' if cap_min else ""
    cls = "bd-col bd-col--wide" if wide else "bd-col"
    return f'''<div class="{cls}">
  <div class="frame-cap"{style}><h2><em>{kicker}</em>{title}</h2><p>{desc}</p></div>
  <div class="phone">{inner}</div>
</div>'''


def nav(active="scouting"):
    items = [("training", "Training", "clipboard"), ("events", "Termine", "calendar"),
             ("social", "Social", "megaphone"), ("scouting", "Scouting", "search"),
             ("taktik", "Taktik", "pen")]
    out = []
    for key, label, icon in items:
        on = " on" if key == active else ""
        cur = ' aria-current="page"' if key == active else ""
        out.append(f'<button type="button" class="mnav__item{on}"{cur}>{ic(icon)}{label}</button>')
    return f'<nav class="mnav" aria-label="Hauptnavigation">{"".join(out)}</nav>'


CONTROLS_RESET_RULE = "UND-Verknüpfung"


# ---------------------------------------------------------------- Liste
def excerpt(o, q):
    t = o["text"]
    i = t.lower().find(q.lower())
    if i < 0 or i <= 100:
        return t
    start = max(0, i - 58)
    sp = t.find(" ", start)
    if sp != -1 and sp < i:
        start = sp + 1
    return "… " + t[start:]


def card(o, q=None, new=False):
    text = excerpt(o, q) if q else o["text"]
    t = esc(text)
    if q:
        t = re.sub("(" + re.escape(esc(q)) + ")", r"<mark>\1</mark>", t, flags=re.I)
    opp = f'<span class="obs-opp">{esc(o["gegner"])}</span>' if o["gegner"] else ""
    cls = "obscard obscard--new" if new else "obscard"
    return (f'<button type="button" class="{cls}"><span class="obscard__main">{opp}'
            f'<span class="obs-text">{t}</span></span>{ic("chevr", cls="obs-chev")}</button>')


def groups_html(obs_list, q=None, new_key=None):
    out, seen, order = [], {}, []
    for o in obs_list:
        if o["date"] not in seen:
            seen[o["date"]] = []
            order.append(o["date"])
        seen[o["date"]].append(o)
    for d in order:
        items = seen[d]
        cards = "".join(card(o, q=q, new=(o["key"] == new_key)) for o in items)
        out.append(f'<div class="daygroup"><div class="dayhead"><span class="dayhead__date">{day_label(d)}</span>'
                   f'<span class="dayhead__n">{len(items)}</span></div>{cards}</div>')
    return "".join(out)


def search_box(value="", focus=False):
    cls = "search search--focus" if focus else "search"
    clear = f'<button type="button" class="search__clear" aria-label="Suche leeren">{ic("x")}</button>' if value else ""
    return (f'<div class="{cls}">{ic("search")}'
            f'<input type="search" value="{esc(value)}" placeholder="Freitext durchsuchen" aria-label="Freitext durchsuchen" '
            f'autocomplete="off" enterkeyhint="search">{clear}</div>')


def select_box(value="Alle Gegner", options=None):
    options = options or ["Alle Gegner", "FC Lindenhof", "SC Nordhain", "SSV Altenbrück", "SV Musterbach", "TuS Grünfeld"]
    on = " is-set" if value != "Alle Gegner" else ""
    opts = "".join(f'<option{" selected" if o == value else ""}>{esc(o)}</option>' for o in options)
    return (f'<div class="select"><select aria-label="Nach Gegner filtern" class="{on}">{opts}</select>'
            f'{ic("chevd")}</div>')


def m_head(lead="Halte fest, was dir am Mannschaftsverhalten aufgefallen ist."):
    return ('<header class="m-head"><div class="m-eyebrow">Scouting</div>'
            '<h1 class="m-title">Beobachtungen</h1>'
            f'<p class="m-lead">{lead}</p></header>')


def btn_add(label="Beobachtung erfassen", block=True):
    return f'<button type="button" class="btn btn--primary{" btn--block" if block else ""}">{ic("plus")}{label}</button>'


def list_screen(state="default"):
    """state: default | filtered | empty | nohits | loading | error | saved | onechar"""
    return f'<div class="phone__in cap">{_list_screen_inner(state)}</div>'


def _list_screen_inner(state):
    parts = [m_head()]
    body = []

    if state == "empty":
        body.append('<div class="empty"><span class="empty__icon">' + ic("book", 24) + '</span>'
                    '<h2>Noch keine Beobachtungen</h2>'
                    '<p>Halte fest, was dir am Mannschaftsverhalten aufgefallen ist. Datum genügt, Gegner und Freitext sind optional.</p>'
                    + btn_add("Erste Beobachtung erfassen") + '</div>')
        parts.append(f'<div class="m-body">{"".join(body)}</div>')
        parts.append(nav())
        return "".join(parts)

    # Kopf-Button nur, wenn die Liste grundsätzlich nutzbar ist
    parts.append(f'<div class="m-body" style="padding-bottom:8px;flex:0 0 auto">{btn_add()}</div>')
    body2 = []

    if state == "error":
        body2.append('<div class="errbox" role="alert">' + ic("warn") + '<div><b>Die Beobachtungen konnten nicht geladen werden.</b>'
                     '<span>Prüfe die Verbindung und versuche es erneut. Deine gespeicherten Einträge bleiben erhalten.</span></div></div>')
        body2.append(f'<button type="button" class="btn btn--outline btn--block">{ic("refresh")}Erneut versuchen</button>')
        parts.append(f'<div class="m-body" style="padding-top:0;gap:10px;flex:1">{"".join(body2)}</div>')
        parts.append(nav())
        return "".join(parts)

    if state == "loading":
        sk = ('<div class="skcard"><span class="sk sk--title"></span><span class="sk sk--l1"></span><span class="sk sk--l2"></span></div>'
              '<div class="skcard"><span class="sk sk--title"></span><span class="sk sk--l1"></span><span class="sk sk--l3"></span></div>'
              '<div class="skcard"><span class="sk sk--title"></span><span class="sk sk--l1"></span><span class="sk sk--l2"></span></div>')
        body2.append('<p class="f-note" role="status" style="margin:0 0 2px">Beobachtungen werden geladen …</p>')
        body2.append(sk)
        parts.append(f'<div class="m-body" style="padding-top:0;gap:10px;flex:1">{"".join(body2)}</div>')
        parts.append(nav())
        return "".join(parts)

    if state == "saved":
        body2.append('<div class="okbar" role="status">' + ic("check") + 'Beobachtung gespeichert.</div>')
        body2.append('<div class="resultline"><span class="resultline__count">7 Beobachtungen</span></div>')
        body2.append(groups_html(OBS, new_key="o1"))
    elif state == "filtered":
        body2.append(search_box("gegner", focus=True))
        body2.append(select_box("SV Musterbach"))
        body2.append('<div class="resultline"><span class="resultline__count">2 von 7 Beobachtungen</span>'
                     '<button type="button" class="linkbtn">Filter zurücksetzen</button></div>')
        body2.append(groups_html([O["o1"], O["o2"]], q="gegner"))
    elif state == "nohits":
        body2.append(search_box("pressing"))
        body2.append(select_box("SC Nordhain"))
        body2.append('<div class="resultline"><span class="resultline__count">0 von 7 Beobachtungen</span>'
                     '<button type="button" class="linkbtn">Filter zurücksetzen</button></div>')
        body2.append('<div class="empty empty--plain"><span class="empty__icon">' + ic("search", 24) + '</span>'
                     '<h2>Keine Treffer</h2><p>Für „pressing“ und den Gegner „SC Nordhain“ gibt es keine Beobachtung.</p>'
                     '<button type="button" class="btn btn--outline btn--block">Suche und Filter zurücksetzen</button></div>')
    elif state == "onechar":
        body2.append(search_box("p", focus=True))
        body2.append(f'<p class="f-note" id="suche-hinweis" style="margin:-6px 0 0;font-size:13px">Suche beginnt ab 2 Zeichen. Noch 1 Zeichen.</p>')
        body2.append(select_box())
        body2.append('<div class="resultline"><span class="resultline__count">7 Beobachtungen</span></div>')
        body2.append(groups_html(OBS))
    else:  # default
        body2.append(search_box())
        body2.append(select_box())
        body2.append('<div class="resultline"><span class="resultline__count">7 Beobachtungen</span></div>')
        body2.append(groups_html(OBS))

    parts.append(f'<div class="m-body" style="padding-top:0;gap:10px;flex:1">{"".join(body2)}</div>')
    parts.append(nav())
    return "".join(parts)


# ---------------------------------------------------------------- Formular
def date_field(value, error=False, focus=False):
    cls = "ctl ctl--icon"
    if error:
        cls += " ctl--err ctl--focus"
    elif focus:
        cls += " ctl--focus"
    val = f' value="{esc(value)}"' if value else ""
    inv = ' aria-invalid="true"' if error else ""
    desc = ' aria-describedby="datum-fehler"' if error else ' aria-describedby="datum-note"'
    out = ['<div class="field">',
           f'<label class="f-label" for="datum">Datum <span class="req" aria-hidden="true">*</span></label>',
           f'<div class="{cls}"><input id="datum" type="text" inputmode="numeric" autocomplete="off"{val} placeholder="TT.MM.JJJJ"{desc} aria-required="true"{inv}>{ic("calendar")}</div>']
    if error:
        out.append('<p class="f-err" id="datum-fehler" role="alert">' + ic("alert", 16) + 'Bitte ein Datum wählen.</p>')
    elif focus:
        out.append('<p class="f-note" id="datum-note">Pflichtfeld, vorbelegt mit heute.</p>')
    else:
        out.append('<p class="f-note" id="datum-note">Pflichtfeld, vorbelegt mit heute.</p>')
    out.append('</div>')
    return "".join(out)


def opp_field(value=""):
    opts = "".join(f'<option value="{esc(o)}"></option>' for o in
                   ["SV Musterbach", "TuS Grünfeld", "FC Lindenhof", "SSV Altenbrück", "SC Nordhain"])
    return ('<div class="field">'
            '<label class="f-label" for="gegner">Gegner <span class="opt">(optional)</span></label>'
            f'<div class="ctl"><input id="gegner" type="text" list="gegner-vorschlaege" maxlength="{MAX_OPP}" '
            f'value="{esc(value)}" placeholder="z. B. SV Musterbach" autocomplete="off" enterkeyhint="next" '
            f'aria-describedby="gegner-note"><datalist id="gegner-vorschlaege">{opts}</datalist></div>'
            '<p class="f-note" id="gegner-note">Höchstens 80 Zeichen. Vorschläge kommen aus früheren Beobachtungen.</p>'
            '</div>')


def text_field(value="", error=None, focus=False):
    n = len(value)
    if error == "long":
        cls = "ctl ctl--err"
        counter = f'<span class="counter counter--err">{nfmt(n)} / 2.000 Zeichen</span>'
        err = (f'<p class="f-err" id="freitext-fehler" role="alert">{ic("alert", 16)}'
               f'Bitte kürze den Freitext um {nfmt(n - MAX_TEXT)} Zeichen (höchstens 2.000 Zeichen).</p>')
        desc = 'freitext-schutz freitext-zaehler freitext-fehler'
        inv = ' aria-invalid="true"'
    elif error == "warn":
        cls = "ctl"
        counter = f'<span class="counter counter--warn">{nfmt(n)} / 2.000 Zeichen</span>'
        err = '<p class="f-note" id="freitext-fehler" style="color:#8a5200">Noch 200 Zeichen frei.</p>'
        desc = 'freitext-schutz freitext-zaehler freitext-fehler'
        inv = ''
    else:
        cls = "ctl ctl--focus" if focus else "ctl"
        counter = f'<span class="counter">{nfmt(n)} / 2.000 Zeichen</span>'
        err = ''
        desc = 'freitext-schutz freitext-zaehler'
        inv = ''
    return ('<div class="field">'
            '<label class="f-label" for="freitext">Freitext <span class="opt">(optional)</span></label>'
            '<div class="hint" id="freitext-schutz">' + ic("shield") + f'<div><b>{PRIV_B}</b><span>{PRIV_S}</span></div></div>'
            f'<div class="{cls}"><textarea id="freitext" rows="5" placeholder="{PH_TEXT}" '
            f'aria-describedby="{desc}"{inv}>{esc(value)}</textarea></div>'
            f'<p class="f-note f-note--row" id="freitext-zaehler"><span><span class="sr">Zeichen: </span>{counter}</span></p>'
            + err + '</div>')


def form_body(datum, gegner="", freitext="", date_error=False, date_focus=False,
              text_error=None, text_focus=False, banner=None, banner_text=None, saving=False,
              save_label="Speichern", save_icon=True):
    parts = []
    if banner == "server":
        parts.append('<div class="errbox" role="alert">' + ic("warn") + '<div><b>Speichern hat nicht geklappt.</b>'
                     '<span>Die Verbindung zum Server wurde unterbrochen. Deine Angaben bleiben erhalten – versuche es gleich noch einmal.</span></div></div>')
    if banner == "limit":
        parts.append('<div class="errbox" role="alert">' + ic("warn") + '<div><b>Der Eintrag wurde nicht gespeichert.</b>'
                     '<span>Der Freitext ist länger als 2.000 Zeichen. Kürze ihn und speichere erneut.</span></div></div>')
    parts.append('<div class="form">' + date_field(datum, error=date_error, focus=date_focus) + opp_field(gegner) +
                 text_field(freitext, error=text_error, focus=text_focus) + '</div>')
    if saving:
        save = ('<div class="savebar"><button type="button" class="btn btn--ghost" disabled>Abbrechen</button>'
                f'<button type="button" class="btn btn--primary" disabled>{ic("loader", cls="spin")}Speichert …</button></div>')
    else:
        save = ('<div class="savebar"><button type="button" class="btn btn--ghost">Abbrechen</button>'
                f'<button type="button" class="btn btn--primary">{ic("check") if save_icon else ""}{save_label}</button></div>')
    parts.append(f'<div class="savewrap">{save}</div>')
    return "".join(parts)


def form_screen(datum, gegner="", freitext="", title="Beobachtung erfassen", lead=LEAD_NEW,
                back="Beobachtungen", date_error=False, date_focus=False, text_error=None,
                text_focus=False, banner=None, saving=False, body_class="cap", save_label="Speichern", save_icon=True):
    return (f'<div class="phone__in {body_class}">'
            f'<div class="cap-head"><button type="button" class="back">{ic("chevl")}{back}</button>'
            f'<h1 class="cap-title">{title}</h1><p class="cap-lead">{lead}</p></div>'
            + form_body(datum, gegner, freitext, date_error, date_focus, text_error, text_focus, banner=banner, saving=saving, save_label=save_label, save_icon=save_icon)
            + '</div>')


def overlay(inner, center=False):
    cls = "ovl ovl--center" if center else "ovl"
    return f'<div class="{cls}">{inner}</div>'


# ---------------------------------------------------------------- Detail
def detail_screen(o=None, meta=("18.12.2026, 21:20 Uhr", "19.12.2026, 08:05 Uhr")):
    if o is None:
        o = O["o1"]
    gegner = (f'<p class="detail-v">{esc(o["gegner"])}</p>' if o["gegner"]
              else '<p class="detail-v detail-v--none">Kein Gegner angegeben</p>')
    text = (f'<p class="detail-text">{esc(o["text"])}</p>' if o["text"]
            else '<p class="detail-text detail-v--none">Kein Freitext erfasst.</p>')
    metas = "".join(f'<span>{m}</span>' for m in meta)
    return ('<div class="phone__in">'
            '<div class="detail-head"><button type="button" class="back">' + ic("chevl") + 'Beobachtungen</button></div>'
            '<div class="detail-body">'
            f'<div><div class="m-eyebrow">Beobachtung</div><h1 class="detail-date">{long_date(o["date"])}</h1></div>'
            f'<div class="detail-block"><span class="detail-k">Gegner</span>{gegner}</div>'
            f'<div class="detail-block"><span class="detail-k">Freitext</span>{text}</div>'
            f'<p class="detail-meta">{metas}</p>'
            '</div>'
            f'<div class="detail-foot"><button type="button" class="btn btn--primary">{ic("pencil")}Bearbeiten</button>'
            f'<button type="button" class="iconbtn" aria-label="Beobachtung löschen">{ic("trash")}</button></div>'
            + nav() + '</div>')


def delete_sheet():
    return overlay(
        '<div class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="del-t">'
        '<div class="sheet__grip"></div>'
        '<h2 id="del-t">Beobachtung löschen?</h2>'
        '<p>Die Beobachtung vom <span class="sheet__quote">Freitag, 18. Dezember 2026</span> (Gegner: SV Musterbach) '
        'wird endgültig gelöscht. Das lässt sich nicht rückgängig machen.</p>'
        '<button type="button" class="btn btn--danger">Beobachtung löschen</button>'
        '<button type="button" class="btn btn--ghost">Behalten</button>'
        '</div>')


def discard_sheet():
    return overlay(
        '<div class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="dis-t">'
        '<div class="sheet__grip"></div>'
        '<h2 id="dis-t">Eingaben verwerfen?</h2>'
        '<p>Diese Beobachtung ist noch nicht gespeichert. Wenn du jetzt zurückgehst, sind deine Angaben weg.</p>'
        '<button type="button" class="btn btn--primary">Weiter bearbeiten</button>'
        '<button type="button" class="btn btn--dangerghost">Eingaben verwerfen</button>'
        '</div>')


# ---------------------------------------------------------------- Desktop
def desk_sidebar():
    items = [("Training", "clipboard", False), ("Termine", "calendar", False), ("Social Media", "megaphone", False),
             ("Scouting", "search", True), ("Taktik", "pen", False)]
    nav_html = "".join(
        f'<div class="desk__item{" on" if on else ""}"{" aria-current=\"page\"" if on else ""}>{ic(i)}'
        f'<span>{label}</span></div>' for label, i, on in items)
    pitch = ('<svg class="desk__pitch" viewBox="0 0 260 260" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">'
             '<rect x="12" y="12" width="236" height="236" rx="4"/><line x1="12" y1="130" x2="248" y2="130"/>'
             '<circle cx="130" cy="130" r="44"/><circle cx="130" cy="130" r="2.5" fill="currentColor"/>'
             '<rect x="88" y="12" width="84" height="34"/><rect x="88" y="214" width="84" height="34"/></svg>')
    return ('<aside class="desk__side">'
            '<div class="desk__brand"><img class="ic" src="brand-icon.webp" alt="" width="40" height="40">'
            '<span><img class="wm" src="brand-wordmark.webp" alt="Taktelio" width="113" height="24">'
            '<span class="sl">Raum für dein Team.</span></span></div>'
            '<div class="desk__club"><span class="av">SC</span><span><small>Verein</small><b>SC 27</b></span></div>'
            f'<nav class="desk__nav" aria-label="Hauptnavigation">{nav_html}</nav>'
            '<div class="desk__me"><span class="av">T</span><span><b>Trainer SC 27</b><small>trainer@sc27.example</small></span></div>'
            + pitch + '</aside>')


def desk_main(overlay_html="", dialog=False):
    grid = groups_html(OBS)
    main = ('<div class="desk__main">'
            '<div class="desk__head"><div><div class="m-eyebrow">Scouting</div>'
            '<h1>Beobachtungen</h1>'
            '<p class="lead">Halte fest, was dir am Mannschaftsverhalten aufgefallen ist. Datum genügt, Gegner und Freitext sind optional.</p></div>'
            f'<button type="button" class="btn btn--primary btn--lg">{ic("plus")}Beobachtung erfassen</button></div>'
            '<div class="desk__bar">' + search_box() + select_box() +
            '<div class="resultline"><span class="resultline__count">7 Beobachtungen</span></div></div>'
            f'<div class="desk__grid">{grid}</div></div>')
    main += overlay_html
    return main


def dialog_form():
    body = ('<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-t">'
            '<div class="dlg__head"><button type="button" class="dlg__x" aria-label="Dialog schließen">' + ic("x") + '</button>'
            '<h1 class="cap-title" id="dlg-t">Beobachtung erfassen</h1>'
            f'<p class="cap-lead">{LEAD_NEW}</p></div>'
            + form_body("18.12.2026", "", "", text_focus=False))
    body += '</div>'
    return f'<div class="desk-ovl">{body}</div>'


# ---------------------------------------------------------------- Boards
def board_a():
    a1 = col("Zustand 1 · leer", "Start mit heutigem Datum",
             "Datum ist gesetzt, Gegner und Freitext sind leer und als optional markiert. Der Datenschutz-Hinweis steht direkt über dem Freitextfeld und ist immer sichtbar. „Speichern“ ist aktiv, weil das Datum gültig ist.",
             form_screen("18.12.2026"), cap_min=132)
    a2 = col("Zustand 2 · gefüllt", "Gegner und Freitext erfasst",
             "Freitextfeld im Fokus: Rahmen 1 px dunkelgrün, Ring 3 px. Gegner mit Vorschlagsliste (datalist) aus früheren Einträgen. Das Feld wächst mit dem Inhalt bis 320 px, darüber scrollt es. Zähler unten rechts „389 / 2.000 Zeichen“.",
             form_screen("18.12.2026", "SV Musterbach", O["o1"]["text"], text_focus=True), cap_min=132)
    a3 = col("Zustand 3 · Fehler", "Datum fehlt",
             "Datum geleert, „Speichern“ gedrückt: roter Rahmen, Meldung direkt unter dem Feld, Fokus springt auf „Datum“. Gegner und Freitext bleiben erhalten. Nur das Datum zeigt einen Fehler, weil nur es Pflicht ist.",
             form_screen("", "TuS Grünfeld", "Pressing zu spät angesetzt, Gegner kam mit langen Bällen hinter die Abwehr.",
                         date_error=True, date_focus=True), cap_min=132)
    body = f'<div class="bd-row">{a1}{a2}{a3}</div>'
    return board("Taktelio · Scouting · Mockup A",
                 "Beobachtung erfassen in einem Bildschirm – mobil ab 360 px",
                 "Die Erfassung ist eine eigene Ebene über der Liste: Zurück-Link, Titel, drei Felder, Speichern-Leiste. Das Datum ist mit heute vorbelegt, Pflicht ist nur das Datum. Der Datenschutz-Hinweis steht direkt über dem Freitextfeld und ist immer sichtbar.",
                 ["Viewport 360 × 740", "Barlow / Barlow Condensed", "Tokens: src/index.css", "Stand 18.12.2026"], body)


def board_b():
    b1 = col("Zustand 1 · gefüllt", "Standardliste mit sieben Einträgen",
             "Kopf mit Titel und „Beobachtung erfassen“. Suche und Gegner-Auswahl stehen über der Liste, darunter der Zähler. Tageskopf mit Anzahl. Karte: Gegner (falls vorhanden), Freitext-Auszug auf drei Zeilen gekürzt, Chevron.",
             list_screen("default"), cap_min=132)
    b2 = col("Zustand 2 · gefiltert", "Suche „gegner“ + Gegner „SV Musterbach“",
             "Aktive Filter sind sichtbar: Suchfeld gefüllt mit Löschen-Button, Auswahl fett umrandet. Treffer im Auszug gelbgrün markiert. Der Auszug beginnt beim ersten Treffer, wenn er sonst abgeschnitten wäre. Zähler „2 von 7“, „Filter zurücksetzen“ erscheint.",
             list_screen("filtered"), cap_min=132)
    b3 = col("Zustand 3 · leer", "Noch keine Beobachtung",
             "Ohne Einträge fehlen Suche, Filter und der Kopf-Button. Der einzige Startpunkt ist der Button im leeren Zustand. Der Text nennt, was Pflicht ist und was nicht.",
             list_screen("empty"), cap_min=132)
    body = f'<div class="bd-row">{b1}{b2}{b3}</div>'
    return board("Taktelio · Scouting · Mockup B",
                 "Beobachtungen finden – Liste mobil ab 360 px",
                 "Die Liste ist die Startansicht des Moduls: sortiert nach Datum absteigend, nach Tagen gruppiert. Suche im Freitext und Gegner-Auswahl wirken zusammen als UND-Verknüpfung. Der Zähler zeigt „x von y“, ein Link setzt beides zurück.",
                 ["Viewport 360 × 740", "7 fiktive Beobachtungen", "Tokens: src/index.css", "Stand 18.12.2026"], body)


def board_c():
    c1 = col("Detail", "Vollständiger Eintrag",
             "Datum als Barlow-Condensed-Überschrift, Gegner und Freitext als Blöcke mit Kleinlabel. Fußleiste: „Bearbeiten“ primär, Papierkorb als Icon-Button mit aria-label. Zeitzeilen aus erstellt_am und geaendert_am.",
             detail_screen(), cap_min=132)
    c2 = col("Bearbeiten", "Gleiches Formular, vorbefüllt",
             "Titel „Beobachtung bearbeiten“, Zurück führt zum Detail, Speichern heißt „Änderungen speichern“. Datum, Gegner, Freitext und Datenschutz-Hinweis wie beim Anlegen. Abbrechen und Zurück fragen nach, wenn sich etwas geändert hat.",
             form_screen("18.12.2026", "SV Musterbach", O["o1"]["text"], title="Beobachtung bearbeiten",
                         lead=LEAD_EDIT, back="Beobachtung", save_label="Änderungen speichern", save_icon=False), cap_min=132)
    detail_with_sheet = f'<div class="phone">{detail_screen()}{delete_sheet()}</div>'
    c3 = (f'<div class="bd-col"><div class="frame-cap" style="min-height:132px"><h2><em>Löschen bestätigen</em>Bottom-Sheet über dem Detail</h2>'
          '<p>Erst der Papierkorb öffnet das Sheet. Der Text nennt Datum und Gegner des Eintrags. „Beobachtung löschen“ ist rot und steht oben, „Behalten“ darunter. Tipp auf den dunklen Rand oder „Behalten“ schließt ohne Löschung.</p></div>'
          + detail_with_sheet + '</div>')
    body = f'<div class="bd-row">{c1}{c2}{c3}</div>'
    return board("Taktelio · Scouting · Mockup C",
                 "Detail, Bearbeiten und Löschen – mobil ab 360 px",
                 "Detail, Bearbeiten und Löschen sind Ebenen über der Liste. Die Detailansicht zeigt das Datum als Überschrift, Gegner und den vollständigen Freitext. Löschen ist ein eigener, bestätigter Schritt; die destruktive Aktion steht in der Bestätigung an zweiter Stelle.",
                 ["Viewport 360 × 740", "Tokens: src/index.css", "Stand 18.12.2026"], body)


def board_d():
    # D9: Speichert … (Felder gesperrt)
    long_text = (O["o1"]["text"] + " " + O["o2"]["text"] + " " + O["o3"]["text"] + " " + O["o4"]["text"] + " " +
                 O["o5"]["text"] + " " + O["o7"]["text"])
    long_text = (long_text + " " + long_text)[:2042]
    saving_inner = form_screen("18.12.2026", "SV Musterbach", O["o1"]["text"], saving=True)
    saving_inner = saving_inner.replace('<div class="phone__in cap">', '<div class="phone__in cap cap--busy">')

    frames = [
        ("Nach dem Speichern", "Zurück in der Liste, neuer Eintrag oben in der Gruppe „Heute“, grün umrandet. Statuszeile „Beobachtung gespeichert.“ (role=status), verschwindet nach 4 s.", list_screen("saved")),
        ("Keine Treffer", "Suche und Filter aktiv, kein Eintrag passt. Die Meldung nennt beide Kriterien und bietet das Zurücksetzen an.", list_screen("nohits")),
        ("Suche zu kurz", "Bei einem Zeichen wird nicht gefiltert; ein Hinweis unter dem Feld erklärt die Zwei-Zeichen-Regel („Noch 1 Zeichen.“).", list_screen("onechar")),
        ("Speichern fehlgeschlagen", "Fehlerkasten über der Speichern-Leiste. Eingaben bleiben stehen, „Speichern“ bleibt aktiv und ist die Wiederholung. Kein Datenverlust.", form_screen("18.12.2026", "SV Musterbach", O["o1"]["text"], banner="server")),
        ("Freitext über dem Limit", "Zähler rot, Meldung nennt die Zahl der zu viel eingegebenen Zeichen. „Speichern“ bleibt aktiv; der Klick springt zum Feld mit der Meldung.", form_screen("18.12.2026", "SV Musterbach", long_text, text_error="long")),
        ("Liste nicht ladbar", "Statt der Liste ein Fehlerkasten mit „Erneut versuchen“. Kopf und „Beobachtung erfassen“ bleiben nutzbar.", list_screen("error")),
        ("Ungespeicherte Eingaben", "Abbrechen, Zurück oder Navigation bei geänderten Feldern öffnet das Sheet. „Weiter bearbeiten“ ist primär, „Eingaben verwerfen“ destruktiv und an zweiter Stelle.", None),
        ("Liste lädt", "Kopf und Erfassen-Button stehen sofort, darunter drei Skelettkarten. Kein Spinner in der Mitte, kein Layoutsprung.", list_screen("loading")),
        ("Speichert", "Felder und beide Buttons gesperrt, Spinner im Primary-Button, Text „Speichert …“. Doppeltippen ist damit ausgeschlossen.", saving_inner),
    ]
    cols = []
    for i, (title, desc, inner) in enumerate(frames):
        if inner is None:
            inner = form_screen("18.12.2026", "SV Musterbach", O["o1"]["text"], text_focus=True)
            phone = f'<div class="phone">{inner}{discard_sheet()}</div>'
            cols.append(f'<div class="bd-col"><div class="frame-cap" style="min-height:132px"><h2><em>Zustand {i + 1}</em>{title}</h2><p>{desc}</p></div>{phone}</div>')
        else:
            cols.append(col(f"Zustand {i + 1}", title, desc, inner, cap_min=132))
    # Drei Themenblöcke, damit die Zustände lesbar bleiben
    body = ('<div class="bd-sec" style="margin-top:26px">Speichern, Filter, Suche<small>Zustände 1 bis 3: was nach dem Speichern passiert und wie Suche und Filter antworten.</small></div>'
            f'<div class="bd-row" style="margin-top:14px">{"".join(cols[0:3])}</div>'
            '<div class="bd-sec">Fehler beim Speichern und Laden<small>Zustände 4 bis 6: Eingaben gehen nie verloren; jede Meldung sagt, was zu tun ist.</small></div>'
            f'<div class="bd-row" style="margin-top:14px">{"".join(cols[3:6])}</div>'
            '<div class="bd-sec">Warten und ungespeicherte Eingaben<small>Zustände 7 bis 9: Verwerfen nur nach Rückfrage, Laden mit Skelett, Speichern mit gesperrten Feldern.</small></div>'
            f'<div class="bd-row" style="margin-top:14px">{"".join(cols[6:9])}</div>')
    return board("Taktelio · Scouting · Mockup D",
                 "Zustände und Sonderfälle – mobil ab 360 px",
                 "Ergänzend zu A bis C: Rückmeldung nach dem Speichern, keine Treffer, zu kurze Suche, Fehler beim Speichern und Laden, Längenlimit, ungespeicherte Eingaben, Laden und Speichern. Jede Meldung nennt die Ursache und den nächsten Schritt.",
                 ["Viewport 360 × 740", "9 Zustände", "Tokens: src/index.css", "Stand 18.12.2026"], body)


def board_e():
    desk_list = f'<div class="desk">{desk_sidebar()}{desk_main()}</div>'
    desk_dialog = f'<div class="desk">{desk_sidebar()}{desk_main(overlay_html=dialog_form())}</div>'
    e1 = (f'<div class="bd-col bd-col--wide"><div class="frame-cap"><h2><em>Ansicht 1 · Liste</em>Beobachtungen mit Filter und Suche</h2>'
          '<p>Karten in zwei Spalten, Tageskopf über beide Spalten. Kopf: Titel links, „Beobachtung erfassen“ rechts. Steuerleiste in einer Zeile: Suche, Gegner-Auswahl, Zähler rechts. Sidebar 264 px wie in der AppShell, „Scouting“ aktiv.</p></div>'
          + desk_list + '</div>')
    e2 = (f'<div class="bd-col bd-col--wide"><div class="frame-cap"><h2><em>Ansicht 2 · Dialog</em>Beobachtung erfassen</h2>'
          '<p>Overlay über der Liste, Dialog 560 px mit Schließen-Button oben rechts. Gleiche Felder, Texte und Reihenfolge wie mobil (Mockup A), Datenschutz-Hinweis über dem Freitext. Escape oder X schließt; bei Änderungen mit Rückfrage. „Abbrechen“ links, „Speichern“ rechts.</p></div>'
          + desk_dialog + '</div>')
    body = f'<div class="bd-row">{e1}</div><div class="bd-row">{e2}</div>'
    return board("Taktelio · Scouting · Mockup E",
                 "Liste und Dialog – Desktop ab 1024 px",
                 "Im vorhandenen Rahmen: Sidebar 264 px unverändert, Inhalt rechts. Die Liste nutzt zwei Spalten für Karten, sobald der Platz reicht. Erfassen und Bearbeiten öffnen denselben Formular-Inhalt als zentrierten Dialog (560 px), Detail als Dialog (640 px).",
                 ["Frame 1248 × 820+", "AppShell: Sidebar 264 px", "Tokens: src/index.css", "Stand 18.12.2026"], body)


def main():
    files = {
        "mockup-a-erfassen.html": board_a(),
        "mockup-b-liste.html": board_b(),
        "mockup-c-detail.html": board_c(),
        "mockup-d-zustaende.html": board_d(),
        "mockup-e-desktop.html": board_e(),
    }
    for name, content in files.items():
        (OUT / name).write_text(content, encoding="utf-8")
        print(f"{name}: {len(content):,} Zeichen")

    # Selbstprüfung: geforderte Texte müssen im Entwurf vorkommen
    a = files["mockup-a-erfassen.html"]
    for needle in ["Keine sensiblen personenbezogenen Angaben eintragen.", "Datum", "Gegner", "Freitext",
                   "Abbrechen", "Speichern", "Bitte ein Datum wählen."]:
        assert needle in a, needle
    for o in OBS:
        print(f'{o["key"]}: {len(o["text"])} Zeichen, {de_date(o["date"])}')
    print("Prüfung A: Pflichttexte vorhanden")


if __name__ == "__main__":
    main()
