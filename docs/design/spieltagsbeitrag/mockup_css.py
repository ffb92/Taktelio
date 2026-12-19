#!/usr/bin/env python3
"""Baut die Mockups für den Spieltagsbeitrag (t_6ca35280).

Tokens 1:1 aus src/index.css (Taktelio). Schriften (Barlow, SIL OFL) und
Markenbilder werden als Data-URI eingebettet, damit jede HTML-Datei allein läuft.
"""
import base64
import pathlib
import re

HERE = pathlib.Path(__file__).parent
FONTS = HERE / "fonts"
REPO = pathlib.Path("/opt/data/workspace/Taktelio")


def b64(path, mime):
    return "data:%s;base64,%s" % (mime, base64.b64encode(path.read_bytes()).decode())


def font_faces():
    faces = [
        ("Barlow", 400, "barlow-latin-400-normal.woff2"),
        ("Barlow", 500, "barlow-latin-500-normal.woff2"),
        ("Barlow", 600, "barlow-latin-600-normal.woff2"),
        ("Barlow", 700, "barlow-latin-700-normal.woff2"),
        ("Barlow Condensed", 600, "barlow-condensed-latin-600-normal.woff2"),
        ("Barlow Condensed", 700, "barlow-condensed-latin-700-normal.woff2"),
    ]
    out = []
    for family, weight, name in faces:
        uri = b64(FONTS / name, "font/woff2")
        out.append(
            '@font-face{font-family:"%s";font-weight:%d;font-style:normal;font-display:swap;src:url("%s") format("woff2")}'
            % (family, weight, uri)
        )
    return "\n".join(out)


CSS = r"""
/* Taktelio · Spieltagsbeitrag-Mockup (t_6ca35280)
   Tokens aus src/index.css. Rahmen/Board sind Präsentationsfläche, keine App-Farbe. */
:root{
  --background:#f1f3ee; --foreground:#14251b;
  --card:#ffffff; --card-foreground:#14251b;
  --primary:#0f3b26; --primary-foreground:#ffffff;
  --secondary:#e4ebe1; --secondary-foreground:#1b3526;
  --muted:#e9eee6; --muted-foreground:#58685e;
  --accent:#e7f4c4; --accent-foreground:#1f3810;
  --destructive:#b42318; --destructive-ink:#9a2216; --destructive-soft:#fbece9; --destructive-line:#e0b3ac;
  --warn:#8a5200; --warn-soft:#fdf3e1;
  --border:#d6ded3; --border-strong:#b9c5b8; --input:#7a8b75; --ring:#0f3b26;
  --sidebar:#0b2a1c; --sidebar-foreground:#eff4ec; --brand-lime:#c6f24e; --brand-deep:#08261a;
  --board:#e3e8df;
  --sans:"Barlow",ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
  --display:"Barlow Condensed","Barlow",ui-sans-serif,system-ui,sans-serif;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--board);color:var(--foreground);font-family:var(--sans);font-size:15px;line-height:1.5;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
img{display:block}
button{font-family:inherit}
:focus-visible{outline:2px solid var(--primary);outline-offset:2px}

/* ---------- Board-Rahmen (Präsentation) ---------- */
.bd{max-width:1360px;margin:0 auto;padding:34px 32px 56px}
.bd-head{max-width:900px;margin:0 0 26px}
.bd-kicker{font-family:var(--mono);font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#2f5a45;margin:0 0 8px;font-weight:600}
.bd-title{font-family:var(--display);font-weight:600;font-size:clamp(32px,4vw,46px);line-height:1;letter-spacing:.006em;margin:0 0 10px;text-wrap:balance}
.bd-lede{margin:0;color:#3f5247;font-size:16px;line-height:1.5;max-width:70ch}
.bd-meta{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.tag{font-family:var(--mono);font-size:11px;padding:4px 8px;border:1px solid #b9c5b8;border-radius:6px;color:#2f4738;background:#f1f3ee}
.bd-row{display:flex;flex-wrap:wrap;gap:26px 28px;align-items:flex-start;margin-top:8px}
.bd-row + .bd-row{margin-top:30px}
.bd-col{flex:0 1 360px;max-width:360px;min-width:0;display:flex;flex-direction:column;gap:10px}
.bd-col--wide{flex:1 1 100%;max-width:1280px}
.bd-sec{font-family:var(--display);font-weight:600;font-size:24px;line-height:1.1;margin:34px 0 2px;letter-spacing:.01em}
.bd-sec small{display:block;font-family:var(--sans);font-size:13.5px;font-weight:400;color:#465a4d;line-height:1.45;margin-top:4px;letter-spacing:0}
.frame-cap h2{font-family:var(--display);font-weight:600;font-size:21px;line-height:1.1;margin:0 0 3px;letter-spacing:.01em}
.frame-cap h2 em{font-style:normal;font-family:var(--mono);font-size:11px;font-weight:500;letter-spacing:.1em;text-transform:uppercase;color:#2f5a45;display:block;margin-bottom:3px}
.frame-cap p{margin:0;font-size:13px;line-height:1.45;color:#465a4d}
.bd-col .frame-cap{min-height:108px}
.bd-col--wide .frame-cap{min-height:0}
@media (max-width:700px){.bd{padding:24px 14px 44px}}

/* ---------- Telefonrahmen = 360-px-Viewport ---------- */
.phone{width:100%;background:var(--background);border:1px solid var(--border-strong);border-radius:30px;overflow:hidden;display:flex;flex-direction:column;min-height:720px;box-shadow:0 24px 48px -34px rgba(8,38,26,.5)}
.phone__in{display:flex;flex-direction:column;flex:1;min-height:720px}

/* ---------- App-Kopf (mobil) ---------- */
.m-head{display:flex;flex-direction:column;gap:1px;padding:13px 16px 9px}
.m-head__top{display:flex;align-items:center;justify-content:space-between;min-height:32px}
.m-eyebrow{font-size:11px;font-weight:600;letter-spacing:.13em;text-transform:uppercase;color:#2f5a45}
.m-stepno{font-size:11.5px;font-weight:600;color:var(--muted-foreground)}
.m-title{font-family:var(--display);font-weight:600;font-size:27px;line-height:1.04;letter-spacing:.008em;margin:0}
.m-back{display:inline-flex;align-items:center;gap:1px;height:36px;margin-left:-7px;padding:0 8px 0 2px;border:0;background:transparent;color:var(--primary);font-size:13.5px;font-weight:600;border-radius:8px}
.m-back svg{width:18px;height:18px}

.m-body{display:flex;flex-direction:column;gap:14px;padding:6px 16px 14px;flex:1}
.m-body--pv{gap:12px}

/* ---------- Formular ---------- */
.f-label{display:block;font-size:14px;font-weight:600;line-height:1.3;color:var(--foreground);margin:0 0 6px}
.req{color:var(--destructive);font-weight:600;margin-left:1px}
.field{display:flex;flex-direction:column}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ctl{position:relative}
.ctl input{display:block;width:100%;height:48px;border:1px solid var(--input);border-radius:10px;background:#fff;padding:0 12px;font-family:var(--sans);font-size:16px;font-weight:500;line-height:1.2;color:var(--foreground)}
.ctl input::placeholder{color:#647568;font-weight:400}
.ctl--icon input{padding-right:40px}
.ctl > svg{position:absolute;right:12px;top:50%;width:18px;height:18px;margin-top:-9px;color:var(--muted-foreground);pointer-events:none}
.field--focus .ctl input{border-color:var(--primary);box-shadow:0 0 0 3px rgba(15,59,38,.18)}
.f-note{font-size:12px;line-height:1.4;color:var(--muted-foreground);margin:-4px 0 0}

.chips{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.chip{height:48px;padding:0 10px;border:1px solid var(--input);border-radius:10px;background:#fff;color:var(--foreground);font-size:14px;font-weight:600;line-height:1.15;display:flex;align-items:center;justify-content:center;text-align:center}
.chip--wide{grid-column:1/-1}
.chip.on{background:var(--primary);border-color:var(--primary);color:#fff}

.more{display:flex;align-items:center;gap:8px;width:100%;height:48px;padding:0 12px;border:1px dashed var(--input);border-radius:10px;background:rgba(255,255,255,.55);color:var(--primary);font-size:14.5px;font-weight:600;text-align:left}
.more__n{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:var(--secondary);color:#3f5247;font-size:11.5px;font-weight:700}
.more__x{margin-left:auto;width:18px;height:18px;flex:none}
.more--open .more__x{transform:rotate(180deg)}
.morefields{display:flex;flex-direction:column;gap:14px}

/* ---------- Vorschau ---------- */
.pv-intro{display:flex;flex-direction:column;gap:5px}
.pv-head{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px}
.pv-anlass{font-size:11.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#2f5a45;line-height:1.25}
.pv-hint{margin:0;font-size:13px;line-height:1.4;color:var(--muted-foreground)}
.seg{display:inline-flex;gap:2px;padding:3px;border-radius:9px;background:var(--secondary);flex:none}
.seg button{height:38px;min-width:44px;padding:0 12px;border:0;border-radius:7px;background:transparent;font-size:13px;font-weight:600;color:#3f5247}
.seg button[aria-pressed="true"]{background:#fff;color:var(--foreground);box-shadow:0 1px 2px rgba(8,38,26,.16)}

.pv-card{border:1px solid var(--border);border-radius:14px;background:var(--card);overflow:hidden;box-shadow:0 1px 0 rgba(8,38,26,.03)}
.pv-text{padding:14px 14px 12px;font-size:16px;line-height:1.55;color:var(--foreground);white-space:pre-wrap;overflow-wrap:anywhere}
.pv-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:48px;border-top:1px solid #e8ede5;background:#fafbf8;padding:2px 4px 2px 14px}
.cnt{display:inline-flex;flex-wrap:wrap;align-items:center;gap:1px 5px;font-size:12px;line-height:1.35;color:var(--muted-foreground);font-variant-numeric:tabular-nums}
.cnt b{font-weight:600;color:#3f5247}
.cnt--warn{color:var(--warn)}
.cnt--warn b{color:var(--warn)}
.cnt svg{width:13px;height:13px;flex:none}
.regen{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--primary);font-size:12.5px;font-weight:600;white-space:nowrap}
.regen svg{width:14px;height:14px;flex:none}

mark.mk{background:var(--destructive-soft);color:var(--destructive-ink);border-bottom:1px dashed #c9483a;border-radius:3px;padding:1px 4px;font-weight:600;font-size:15px;white-space:nowrap}

.pv-pruef{display:flex;gap:7px;align-items:flex-start;margin:0;font-size:13px;line-height:1.4;color:#4a5d50}
.pv-pruef svg{width:16px;height:16px;flex:none;margin-top:1px}

.notice{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;padding:5px 9px;border-radius:7px;background:var(--accent);color:var(--accent-foreground);font-size:12.5px;font-weight:600;line-height:1.2}
.notice svg{width:13px;height:13px;flex:none}

/* Ladezustand (Fallback) */
.skel{display:flex;flex-direction:column;gap:10px;padding:15px 14px 16px}
.skel__row{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:500;color:var(--muted-foreground);margin-bottom:2px}
.skel__row svg{width:16px;height:16px;flex:none;color:var(--primary);animation:spin 1s linear infinite}
.skel i{display:block;height:12px;border-radius:6px;background:#dce3d9;animation:pulse 1.5s ease-in-out infinite}
.skel__foot{display:flex;align-items:center;min-height:48px;border-top:1px solid #e8ede5;background:#fafbf8;padding:0 14px}
.skel__foot i{width:72px;height:10px}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.45}}
@media (prefers-reduced-motion:reduce){
  .skel__row svg{animation:none}
  .skel i{animation:none;opacity:.8}
}

/* ---------- Untere Aktionszone (Daumenreichweite) ---------- */
.m-bottom{margin-top:auto}
.m-bar{display:flex;flex-direction:column;gap:8px;background:var(--card);border-top:1px solid var(--border);padding:10px 16px;box-shadow:0 -10px 18px -16px rgba(8,38,26,.45)}
.fixhint{display:flex;gap:6px;align-items:flex-start;margin:0;font-size:13px;line-height:1.35;font-weight:600;color:var(--destructive-ink)}
.fixhint svg{width:15px;height:15px;flex:none;margin-top:1px}
.btn{display:flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:10px;font-family:var(--sans);font-size:16px;font-weight:600;letter-spacing:.004em;line-height:1.2}
.btn svg{width:18px;height:18px;flex:none}
.btn-primary{width:100%;height:52px;background:var(--primary);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.14)}
.btn-primary--ok{background:var(--brand-lime);color:var(--brand-deep);box-shadow:none}
.btn-primary--off{background:var(--secondary);color:#4f5f54;border:1px solid #cfd9cc;box-shadow:none}

.m-nav{display:grid;grid-template-columns:repeat(5,1fr);gap:0;background:var(--sidebar);color:#fff;padding:6px 6px 9px}
.m-nav a{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0 4px;color:rgba(255,255,255,.66);font-size:11px;font-weight:500;line-height:1.1;text-decoration:none}
.m-nav a svg{width:20px;height:20px}
.m-nav a.on{color:var(--brand-lime)}
.m-nav a.on::before{content:"";position:absolute;top:-6px;left:50%;width:24px;height:2px;margin-left:-12px;border-radius:2px;background:var(--brand-lime)}

/* ---------- Bildvorlagen-Skizze ---------- */
.sketch{border:1.5px dashed #8fa38b;border-radius:12px;padding:11px 12px 12px;background:rgba(255,255,255,.55)}
.sketch__tag{font-family:var(--mono);font-size:10px;font-weight:500;letter-spacing:.12em;text-transform:uppercase;color:#3f5a4a;margin:0 0 8px}
.sketch__row{display:flex;align-items:center;gap:10px}
.sketch__ic{display:grid;place-items:center;width:36px;height:36px;flex:none;border:1px dashed #8fa38b;border-radius:9px;color:#3f5a4a}
.sketch__ic svg{width:18px;height:18px}
.sketch__tx{min-width:0}
.sketch__t{font-size:14px;font-weight:600;line-height:1.25;color:#1b3526}
.sketch__s{font-size:12px;line-height:1.35;color:#4a5d50}
.toggle{position:relative;flex:none;width:44px;height:26px;border:1px solid #9bae97;border-radius:999px;background:#dfe5dc}
.toggle i{position:absolute;top:2px;left:2px;width:20px;height:20px;border:1px solid #9bae97;border-radius:50%;background:#fff}

/* ---------- Detailkarten (Sonderfälle) ---------- */
.detail{flex:0 1 360px;max-width:360px;min-width:0;display:flex;flex-direction:column;gap:10px;background:var(--background);border:1px solid var(--border-strong);border-radius:16px;padding:14px}
.detail h3{font-family:var(--display);font-weight:600;font-size:19px;line-height:1.1;margin:0;letter-spacing:.01em}
.detail h3 em{font-style:normal;font-family:var(--mono);font-size:10px;font-weight:500;letter-spacing:.1em;text-transform:uppercase;color:#2f5a45;display:block;margin-bottom:3px}
.detail p{margin:0;font-size:12.5px;line-height:1.45;color:#465a4d}
.detail .pv-card{border-radius:12px}
.detail .m-bar{border:1px solid var(--border);border-radius:12px;box-shadow:none;padding:12px}

/* ---------- Desktop 1280 ---------- */
.desk-wrap{overflow-x:auto;max-width:100%;padding-bottom:6px}
.desk{width:1280px;min-height:820px;display:flex;background:var(--background);border:1px solid var(--border-strong);border-radius:18px;overflow:hidden;box-shadow:0 30px 60px -44px rgba(8,38,26,.55)}
.d-side{flex:0 0 264px;width:264px;display:flex;flex-direction:column;gap:12px;padding:22px 12px 14px;background:var(--sidebar);color:var(--sidebar-foreground)}
.d-brand{display:flex;align-items:center;gap:10px;padding:0 8px 2px}
.d-brand img.k{width:38px;height:38px}
.d-brand img.w{height:22px;width:auto;filter:brightness(0) invert(1)}
.d-brand__s{display:block;font-size:11px;line-height:1.3;color:rgba(255,255,255,.58);margin-top:1px}
.d-club{display:flex;align-items:center;gap:10px;margin:0 4px;padding:8px 10px;border:1px solid rgba(255,255,255,.10);border-radius:10px;background:rgba(255,255,255,.04)}
.d-club__ic{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:8px;background:rgba(255,255,255,.10);color:var(--brand-lime)}
.d-club__ic svg{width:16px;height:16px}
.d-club small{display:block;font-size:10.5px;font-weight:500;line-height:1.2;color:rgba(255,255,255,.5)}
.d-club strong{display:block;font-size:13px;font-weight:600;line-height:1.3;color:#fff}
.d-nav{display:flex;flex-direction:column;gap:2px;margin-top:4px;padding:0 4px}
.d-nav a{position:relative;display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:8px;color:rgba(255,255,255,.74);font-size:13.5px;font-weight:500;line-height:1.2;text-decoration:none}
.d-nav a svg{width:18px;height:18px;flex:none}
.d-nav a.on{background:rgba(255,255,255,.08);color:#fff}
.d-nav a.on svg{color:var(--brand-lime)}
.d-nav a.on::before{content:"";position:absolute;left:0;top:50%;width:3px;height:18px;margin-top:-9px;border-radius:0 3px 3px 0;background:var(--brand-lime)}
.d-user{display:flex;align-items:center;gap:10px;margin-top:auto;padding:12px 8px 2px;border-top:1px solid rgba(255,255,255,.09)}
.d-user__av{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:50%;background:var(--brand-lime);color:var(--brand-deep);font-size:11.5px;font-weight:700;letter-spacing:.02em}
.d-user strong{display:block;font-size:12.5px;font-weight:600;line-height:1.25;color:#fff}
.d-user small{display:block;font-size:11px;line-height:1.25;color:rgba(255,255,255,.5)}

.d-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:18px;padding:26px 32px 30px}
.d-head{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;padding-bottom:14px;border-bottom:1px solid var(--border)}
.d-title{font-family:var(--display);font-weight:600;font-size:32px;line-height:1.02;letter-spacing:.008em;margin:2px 0 4px}
.d-sub{margin:0;font-size:14px;line-height:1.45;color:#465a4d}
.d-steps{display:flex;align-items:center;gap:8px;list-style:none;margin:0 0 4px;padding:0}
.d-steps li{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;color:#2f4738;white-space:nowrap}
.d-steps li span{display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--primary);color:#fff;font-size:11px;font-weight:700}
.d-steps li + li::before{content:"";width:14px;height:1px;background:#9bae97;margin-right:2px}
.d-grid{display:grid;grid-template-columns:400px minmax(0,1fr);gap:24px;align-items:start;flex:1}
.d-card{display:flex;flex-direction:column;gap:14px;background:var(--card);border:1px solid var(--border);border-radius:14px;padding:18px 18px 20px;box-shadow:0 1px 0 rgba(8,38,26,.03)}
.d-pv{position:sticky;top:18px;display:flex;flex-direction:column;gap:12px;min-width:0}
.d-actions{display:flex;align-items:center;justify-content:space-between;gap:16px}
.d-copy{width:auto;min-width:220px;height:48px;padding:0 20px}
.desk .pv-text{padding:18px 18px 16px;line-height:1.6}
.desk .pv-foot{padding:2px 6px 2px 18px}
"""


def icon(name, extra=""):
    p = {
        "copy": '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
        "check": '<path d="M20 6 9 17l-5-5"/>',
        "info": '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
        "alert": '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
        "left": '<path d="m15 18-6-6 6-6"/>',
        "down": '<path d="m6 9 6 6 6-6"/>',
        "regen": '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
        "image": '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
        "calendar": '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
        "clock": '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
        "spinner": '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
        "users": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
        "training": '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
        "events": '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/>',
        "social": '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
        "scouting": '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
        "taktik": '<path d="M15.707 21.293a1 1 0 0 1-1.414 0l-1.586-1.586a1 1 0 0 1 0-1.414l5.586-5.586a1 1 0 0 1 1.414 0l1.586 1.586a1 1 0 0 1 0 1.414z"/><path d="m18 13-1.375-6.874a1 1 0 0 0-.746-.776L3.235 2.028a1 1 0 0 0-1.207 1.207L5.35 15.879a1 1 0 0 0 .776.746L13 18"/><path d="m2.3 2.3 7.286 7.286"/><circle cx="11" cy="11" r="2"/>',
    }[name]
    return ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"%s>%s</svg>' % (extra, p))


def esc(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def pv_text(text, markers=False):
    t = esc(text)
    if markers:
        t = re.sub(r"(\[[^\]]+ fehlt\])", r'<mark class="mk">\1</mark>', t)
    return t


# ---------- Textbausteine (Beispieldaten aus Spezifikation §5.8) ----------
TXT_ANK = """Kreispokal, Achtelfinale: C-Jugend trifft auf SV Musterbach.
Am Samstag, 20. Dezember 2026 ist es soweit: Um 15:30 Uhr heißt es für unsere C-Jugend gegen SV Musterbach alles rausholen.
Spielstätte: Kunstrasenplatz am Musterweg, Bergisch Gladbach
Das Hinspiel gewannen wir mit 2:1, jetzt wollen wir nachlegen.
Kommt vorbei, unterstützt das Team und macht die Ränge voll. Jede Stimme von außen hilft. Wir freuen uns auf euch.
#SC27 #BergischGladbach #Amateurfussball #Fussball #Spieltag"""

TXT_RUE = """Abpfiff am Samstag, 20. Dezember 2026: C-Jugend – SV Musterbach 3:1.
Kreispokal, Achtelfinale
Spielstätte: Kunstrasenplatz am Musterweg, Bergisch Gladbach
Für uns trafen: Luca M. (14.), Jonas K. (38.), Luca M. (72.).
Das Team bleibt damit im dritten Spiel in Folge unbesiegt.
Sieg für unsere C-Jugend. Danke an alle, die bis zum Schluss mitgefiebert haben. Nächste Woche wollen wir nachlegen.
#SC27 #BergischGladbach #Amateurfussball #Fussball #Spieltag"""

TXT_MARKER = """C-Jugend trifft auf [Gegner fehlt].
Am Samstag, 20. Dezember 2026 ist es soweit: Um [Uhrzeit fehlt] Uhr heißt es für unsere C-Jugend gegen [Gegner fehlt] alles rausholen.
Kommt vorbei, unterstützt das Team und macht die Ränge voll. Jede Stimme von außen hilft. Wir freuen uns auf euch.
#SC27 #BergischGladbach #Amateurfussball #Fussball #Spieltag"""

assert len(TXT_ANK) == 484 and len(TXT_RUE) == 453 and len(TXT_MARKER) == 346, (
    len(TXT_ANK), len(TXT_RUE), len(TXT_MARKER))

ANLAESSE = ["Spielankündigung", "Spielrückblick", "Spielabsage", "Turnier", "Vereinsfest"]
NAV = [("training", "Training"), ("events", "Termine"), ("social", "Social"), ("scouting", "Scouting"), ("taktik", "Taktik")]


def chips(selected):
    out = ['<div class="chips" role="radiogroup" aria-labelledby="lbl-anlass">']
    for name in ANLAESSE:
        on = name == selected
        wide = ' chip--wide' if name == 'Vereinsfest' else ''
        out.append('<button type="button" role="radio" aria-checked="%s" class="chip%s%s">%s</button>'
                   % ("true" if on else "false", " on" if on else "", wide, name))
    out.append('</div>')
    return "".join(out)


def field(label, value="", placeholder="", req=True, name="f", icon_name=None, focus=False):
    star = ' <span class="req" aria-hidden="true">*</span>' if req else ''
    cls = 'field field--focus' if focus else 'field'
    ctl = 'ctl ctl--icon' if icon_name else 'ctl'
    ic = icon(icon_name) if icon_name else ''
    return ('<div class="%s"><label class="f-label" for="%s">%s%s</label>'
            '<div class="%s"><input id="%s" type="text" value="%s" placeholder="%s" autocomplete="off">%s</div></div>'
            % (cls, name, label, star, ctl, name, esc(value), esc(placeholder), ic))


def more_toggle(open_):
    return ('<button type="button" class="more%s" aria-expanded="%s"><span>%s</span>'
            '<span class="more__n">3</span>%s</button>'
            % (' more--open' if open_ else '', 'true' if open_ else 'false',
               'Weniger Angaben' if open_ else 'Mehr Angaben', icon('down', ' class="more__x"')))


def optional_fields(values=None):
    v = values or {}
    return ('<div class="morefields">'
            + field("Wettbewerb / Staffel", v.get("wettbewerb", ""), "z. B. Kreispokal, Achtelfinale", req=False, name="f-wettbewerb")
            + field("Spielstätte", v.get("spielstaette", ""), "z. B. Kunstrasenplatz am Musterweg, Bergisch Gladbach", req=False, name="f-spielstaette")
            + field("Kurze Besonderheit", v.get("besonderheit", ""), "1–2 Sätze, z. B. „Das Hinspiel gewannen wir mit 2:1.“", req=False, name="f-besonderheit")
            + '</div>')


def m_nav():
    parts = []
    for key, label in NAV:
        on = key == "social"
        parts.append('<a href="#"%s>%s<span>%s</span></a>' % (' class="on" aria-current="page"' if on else '', icon(key), label))
    return '<nav class="m-nav" aria-label="Hauptnavigation">%s</nav>' % "".join(parts)


def m_head_step1():
    return ('<header class="m-head"><div class="m-head__top"><span class="m-eyebrow">Social Media</span>'
            '<span class="m-stepno">Schritt 1 von 2</span></div>'
            '<h1 class="m-title">Spieltagsbeitrag</h1></header>')


def m_head_step2():
    return ('<header class="m-head"><div class="m-head__top"><button type="button" class="m-back">%s Angaben</button>'
            '<span class="m-stepno">Schritt 2 von 2</span></div>'
            '<h1 class="m-title">Textvorschau</h1></header>' % icon('left'))


def seg(options, active):
    out = ['<div class="seg" role="group" aria-label="Vorlage">']
    for o in options:
        out.append('<button type="button" aria-pressed="%s">%s</button>' % ("true" if o == active else "false", o))
    out.append('</div>')
    return "".join(out)


def regen_btn():
    return '<button type="button" class="regen">%sVorschlag neu erzeugen</button>' % icon('regen')


def pv_card(text, counter, markers=False, extra_foot="", card_cls=""):
    return ('<section class="pv-card%s" aria-label="Textvorschlag">'
            '<div class="pv-text" role="textbox" aria-multiline="true" aria-label="Textvorschlag" tabindex="0">%s</div>'
            '<div class="pv-foot"><span class="cnt"><b>%s</b> Zeichen</span>%s%s</div>'
            '</section>' % (card_cls, pv_text(text, markers), counter, extra_foot, regen_btn()))


def copy_btn(kind="normal", label="Text kopieren"):
    if kind == "ok":
        return '<button type="button" class="btn btn-primary btn-primary--ok">%sKopiert</button>' % icon('check')
    if kind == "off":
        return '<button type="button" class="btn btn-primary btn-primary--off" disabled>%s%s</button>' % (icon('copy'), label)
    return '<button type="button" class="btn btn-primary">%s%s</button>' % (icon('copy'), label)


def step1_body(vals=None, more_open=False, focus_gegner=False):
    v = vals or {}
    more = ('<div class="chips-wrap" style="display:flex;flex-direction:column;gap:14px">'
            + more_toggle(more_open) + (optional_fields(v) if more_open else '') + '</div>')
    return ('<div class="m-body">'
            '<p class="f-label" id="lbl-anlass" style="margin:0">Anlass</p>'
            + chips(v.get("anlass", "Spielankündigung"))
            + field("Mannschaft", v.get("mannschaft", ""), "z. B. C-Jugend", name="f-mannschaft")
            + field("Gegner", v.get("gegner", ""), "z. B. SV Musterbach", name="f-gegner", focus=focus_gegner)
            + '<div class="row2">'
            + field("Datum", v.get("datum", "20.12.2026"), "TT.MM.JJJJ", name="f-datum", icon_name="calendar")
            + field("Uhrzeit", v.get("uhrzeit", ""), "HH:MM", name="f-uhrzeit", icon_name="clock")
            + '</div>'
            + more
            + '<p class="f-note">Mit <span class="req">*</span> markierte Felder sind Pflicht. Freitextfelder sind optional.</p>'
            '</div>')


def phone(inner, cap_title, cap_text, tag=""):
    cap = '<div class="frame-cap"><h2>%s%s</h2><p>%s</p></div>' % (
        ('<em>%s</em>' % tag) if tag else '', cap_title, cap_text)
    return '<div class="bd-col">%s<div class="phone"><div class="phone__in">%s</div></div></div>' % (cap, inner)


def page(title, head_kicker, head_title, head_lede, tags, body):
    meta = "".join('<span class="tag">%s</span>' % t for t in tags)
    return ('<!doctype html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            '<title>%s</title>\n<style>\n%s\n%s\n</style>\n</head>\n<body>\n<div class="bd">\n'
            '<header class="bd-head"><p class="bd-kicker">%s</p><h1 class="bd-title">%s</h1>'
            '<p class="bd-lede">%s</p><div class="bd-meta">%s</div></header>\n%s\n</div>\n</body>\n</html>\n'
            % (title, font_faces(), CSS, head_kicker, head_title, head_lede, meta, body))


# =====================================================================
# A · Ablauf mobil: Schritt 1 → Schritt 2
# =====================================================================
def build_a():
    # A1 leerer Start
    a1 = (m_head_step1() + step1_body() +
          '<div class="m-bottom"><div class="m-bar">'
          '<button type="button" class="btn btn-primary">Vorschau anzeigen</button></div>' + m_nav() + '</div>')

    # A2 ausgefüllt, "Mehr Angaben" offen
    vals = {"anlass": "Spielankündigung", "mannschaft": "C-Jugend", "gegner": "SV Musterbach",
            "datum": "20.12.2026", "uhrzeit": "15:30", "wettbewerb": "Kreispokal, Achtelfinale",
            "spielstaette": "Kunstrasenplatz am Musterweg, Bergisch Gladbach",
            "besonderheit": "Das Hinspiel gewannen wir mit 2:1, jetzt wollen wir nachlegen."}
    a2 = (m_head_step1() + step1_body(vals, more_open=True) +
          '<div class="m-bottom"><div class="m-bar">'
          '<button type="button" class="btn btn-primary">Vorschau anzeigen</button></div>' + m_nav() + '</div>')

    # A3 Schritt 2, Text vorhanden
    a3 = (m_head_step2() +
          '<div class="m-body m-body--pv">'
          '<div class="pv-intro"><div class="pv-head"><span class="pv-anlass">Spielankündigung</span>'
          + seg(["Standard", "Kurz"], "Standard") + '</div>'
          '<p class="pv-hint">Text direkt im Feld bearbeiten.</p></div>'
          + pv_card(TXT_ANK, 484) +
          '<p class="pv-pruef">%sVor dem Posten durch den Trainer prüfen.</p>' % icon('info') +
          '</div>'
          '<div class="m-bottom"><div class="m-bar">' + copy_btn("normal") + '</div>' + m_nav() + '</div>')

    row = (phone(a1, "Schritt 1 · leerer Start", "Anlass zuerst, darunter nur die Pflichtfelder. Datum ist mit heute vorbelegt, Mannschaft kommt aus der Mannschaftsliste, falls vorhanden. Optionale Felder stecken in „Mehr Angaben“.")
           + phone(a2, "Schritt 1 · ausgefüllt, „Mehr Angaben“ offen", "Drei optionale Felder: Wettbewerb / Staffel, Spielstätte, Kurze Besonderheit. Der Zähler „3“ bleibt auch im offenen Zustand sichtbar; der Button heißt dann „Weniger Angaben“.")
           + phone(a3, "Schritt 2 · Text vorhanden", "Vorlage „Standard“ aktiv, Umschaltung auf „Kurz“ nur bei Spielankündigung und Spielrückblick. Die Vorschau ist das editierbare Feld; Zeichenzähler klein in der Fußzeile, Kopieren fest in Daumenreichweite über der Navigation."))
    return page(
        "Spieltagsbeitrag · Ablauf mobil (360 px)",
        "Taktelio · Social Media · Mockup A",
        "Spieltagsbeitrag in zwei Schritten – mobil ab 360 px",
        "Anlass wählen und Angaben eintragen, dann den Textvorschlag prüfen, anpassen und kopieren. Entworfen mit den Tokens aus src/index.css, Beispieldaten aus der Spezifikation (§5.8).",
        ["Viewport 360 × 740", "Barlow / Barlow Condensed", "Tokens: src/index.css", "Stand 18.12.2026"],
        '<div class="bd-row">' + row + '</div>')


# =====================================================================
# B · Zustände
# =====================================================================
def build_b():
    # B1 Pflichtfelder fehlen
    b1 = (m_head_step2() +
          '<div class="m-body m-body--pv">'
          '<div class="pv-intro"><div class="pv-head"><span class="pv-anlass">Spielankündigung</span>'
          + seg(["Standard", "Kurz"], "Standard") + '</div>'
          '<p class="pv-hint">Text direkt im Feld bearbeiten.</p></div>'
          + pv_card(TXT_MARKER, 346, markers=True) +
          '<p class="pv-pruef">%sVor dem Posten durch den Trainer prüfen.</p>' % icon('info') +
          '</div>'
          '<div class="m-bottom"><div class="m-bar">'
          '<p class="fixhint">%sBitte ergänzen: Gegner, Uhrzeit</p>' % icon('alert') + copy_btn("off") + '</div>' + m_nav() + '</div>')

    # B2 Generierung läuft (Fallback)
    skel = ('<section class="pv-card" aria-busy="true" aria-label="Textvorschlag wird erzeugt">'
            '<div class="skel"><div class="skel__row">%sVorschlag wird erzeugt …</div>'
            '<i style="width:88%%"></i><i style="width:96%%"></i><i style="width:74%%"></i><i style="width:58%%"></i><i style="width:66%%"></i></div>'
            '<div class="skel__foot"><i></i></div></section>' % icon('spinner'))
    b2 = (m_head_step2() +
          '<div class="m-body m-body--pv">'
          '<div class="pv-intro"><div class="pv-head"><span class="pv-anlass">Spielankündigung</span>'
          + seg(["Standard", "Kurz"], "Standard") + '</div>'
          '<p class="pv-hint">Text direkt im Feld bearbeiten.</p></div>'
          + skel +
          '<p class="pv-pruef">%sVor dem Posten durch den Trainer prüfen.</p>' % icon('info') +
          '</div>'
          '<div class="m-bottom"><div class="m-bar">' + copy_btn("off") + '</div>' + m_nav() + '</div>')

    # B3 Kopiert (Rückblick, 2 s Bestätigung)
    b3 = (m_head_step2() +
          '<div class="m-body m-body--pv">'
          '<div class="pv-intro"><div class="pv-head"><span class="pv-anlass">Spielrückblick</span>'
          + seg(["Standard", "Spielbericht"], "Standard") + '</div>'
          '<p class="pv-hint">Text direkt im Feld bearbeiten.</p></div>'
          + pv_card(TXT_RUE, 453) +
          '<p class="pv-pruef">%sVor dem Posten durch den Trainer prüfen.</p>' % icon('info') +
          '</div>'
          '<div class="m-bottom"><div class="m-bar">' + copy_btn("ok") + '</div>' + m_nav() + '</div>')

    # B4 Vorschlag neu erzeugt
    b4 = (m_head_step2() +
          '<div class="m-body m-body--pv">'
          '<div class="pv-intro"><div class="pv-head"><span class="pv-anlass">Spielankündigung</span>'
          + seg(["Standard", "Kurz"], "Standard") + '</div>'
          '<p class="pv-hint">Text direkt im Feld bearbeiten.</p></div>'
          '<span class="notice" role="status">%sVorschlag neu erzeugt</span>' % icon('regen') +
          pv_card(TXT_ANK, 484) +
          '<p class="pv-pruef">%sVor dem Posten durch den Trainer prüfen.</p>' % icon('info') +
          '</div>'
          '<div class="m-bottom"><div class="m-bar">' + copy_btn("normal") + '</div>' + m_nav() + '</div>')

    # B5 Bildvorlagen-Schalter (Skizze)
    sketch = ('<div class="sketch"><p class="sketch__tag">Skizze · spätere Ausbaustufe</p>'
              '<div class="sketch__row"><span class="sketch__ic">%s</span>'
              '<div class="sketch__tx"><div class="sketch__t">Bildvorlage hinzufügen</div>'
              '<div class="sketch__s">Text mit einer einfachen Vereinsgrafik ergänzen</div></div>'
              '<span class="toggle" aria-hidden="true"><i></i></span></div></div>' % icon('image'))
    b5 = (m_head_step2() +
          '<div class="m-body m-body--pv">'
          '<div class="pv-intro"><div class="pv-head"><span class="pv-anlass">Spielankündigung</span>'
          + seg(["Standard", "Kurz"], "Standard") + '</div>'
          '<p class="pv-hint">Text direkt im Feld bearbeiten.</p></div>'
          + pv_card(TXT_ANK, 484) + sketch +
          '<p class="pv-pruef">%sVor dem Posten durch den Trainer prüfen.</p>' % icon('info') +
          '</div>'
          '<div class="m-bottom"><div class="m-bar">' + copy_btn("normal") + '</div>' + m_nav() + '</div>')

    # B4 Text vorhanden, zweiter Anlass (Rückblick)
    b4r = (m_head_step2() +
           '<div class="m-body m-body--pv">'
           '<div class="pv-intro"><div class="pv-head"><span class="pv-anlass">Spielrückblick</span>'
           + seg(["Standard", "Spielbericht"], "Standard") + '</div>'
           '<p class="pv-hint">Text direkt im Feld bearbeiten.</p></div>'
           + pv_card(TXT_RUE, 453) +
           '<p class="pv-pruef">%sVor dem Posten durch den Trainer prüfen.</p>' % icon('info') +
           '</div>'
           '<div class="m-bottom"><div class="m-bar">' + copy_btn("normal") + '</div>' + m_nav() + '</div>')

    row1 = (phone(b1, "Zustand 2 · Pflichtfelder fehlen", "Marker stehen im Text statt der Werte: „[Gegner fehlt]“, „[Uhrzeit fehlt]“ – sichtbar als Lücke, nie Teil des kopierten Textes. Kein roter Rahmen um Felder, keine Fehlermeldung. Der Kopieren-Button ist gesperrt und nennt die fehlenden Felder.", "Anlass: Spielankündigung")
            + phone(b2, "Zustand 3 · Generierung läuft (Fallback)", "Laut Spezifikation §6.1 erscheint die Vorschau in unter 100 ms ohne Ladeanzeige. Dieser Skeleton ist nur Fallback, wenn das Rendern länger als 150 ms dauert – nicht künstlich verzögern. Währenddessen ist Kopieren gesperrt, aria-busy=\"true\".", "Fallback")
            + phone(b4r, "Zustand 4 · Text vorhanden (Rückblick)", "Text vollständig, 453 Zeichen im Zielbereich 400–800. Gleiche Bausteine wie A3, nur anderer Anlass samt Umschaltung „Standard / Spielbericht“ – so sieht der Trainer, dass die Vorschau mit jedem Anlass sofort wechselt.", "Belegt"))
    row2 = (phone(b3, "Zustand 5 · Kopiert", "Nach erfolgreichem Kopieren wechselt der Button für etwa 2 Sekunden auf Limette und zeigt „Kopiert“ mit Haken. aria-live=\"polite\" meldet die Bestätigung; danach zurück auf Dunkelgrün.", "Bestätigung 2 s")
            + phone(b4, "Zustand 6 · Manuell bearbeitet, dann neu erzeugt", "Sobald ein Eingabefeld, der Anlass oder die Vorlage geändert wird, ersetzt der neue Vorschlag die Handänderung. Einmaliger Hinweis „Vorschlag neu erzeugt“ (Limette, aria-live=\"polite\") erklärt das. „Vorschlag neu erzeugen“ stellt den Vorschlag jederzeit wieder her.", "Hinweis")
            + phone(b5, "Zustand 7 · Bildvorlagen-Schalter (Skizze)", "Nur Skizze für die spätere Ausbaustufe: Der Schalter sitzt unter der Vorschaukarte und über dem Prüfhinweis. Gestrichelte Rahmen zeigen, dass nichts davon gebaut wird, bis der Trainer-Test „Text plus Bild“ ergibt.", "Skizze"))

    # Details: Zähler-Varianten und Kopierfehler
    d1 = ('<div class="detail"><h3><em>Zustand 8a</em>Unter 400 Zeichen</h3>'
          '<div class="pv-card"><div class="pv-foot"><span class="cnt"><b>312</b> Zeichen · Kürzer als 400 Zeichen</span>' + regen_btn() + '</div></div>'
          '<p>Neutraler Hinweis in Grau, kein Warnsignal. Kopieren bleibt möglich.</p></div>')
    d2 = ('<div class="detail"><h3><em>Zustand 8b</em>Über 2.200 Zeichen</h3>'
          '<div class="pv-card"><div class="pv-foot"><span class="cnt cnt--warn"><b>2.284</b> Zeichen · Über dem Instagram-Limit (2.200 Zeichen)</span>' + regen_btn() + '</div></div>'
          '<p>Warnung in Ocker (#8a5200 auf #fdf3e1, 5,8:1). Kopieren bleibt möglich, der Text wird nicht blockiert.</p></div>')
    d3 = ('<div class="detail"><h3><em>Zustand 9</em>Kopieren fehlgeschlagen</h3>'
          '<div class="m-bar" role="alert"><p class="fixhint">%sKopieren hat nicht geklappt. Der Text ist markiert – bitte manuell kopieren.</p>%s</div>'
          '<p>Erst wenn Clipboard-API und execCommand-Fallback scheitern. Der Text bleibt im Feld markiert, der Button bleibt aktiv für einen zweiten Versuch.</p></div>'
          % (icon('alert'), copy_btn("normal")))

    body = ('<div class="bd-row">' + row1 + '</div>'
            '<div class="bd-row">' + row2 + '</div>'
            '<h2 class="bd-sec">Sonderfälle in der Fußzeile<small>Zähler und Fehlerhinweis sitzen an derselben Stelle wie der normale Zeichenzähler.</small></h2>'
            '<div class="bd-row">' + d1 + d2 + d3 + '</div>')
    return page(
        "Spieltagsbeitrag · Zustände (360 px)",
        "Taktelio · Social Media · Mockup B",
        "Zustände der Vorschau – mobil ab 360 px",
        "Zustand 1 (leerer Start) und Zustand 4 (Text vorhanden, Ankündigung) stehen im Ablauf-Mockup A. Hier folgen fehlende Pflichtfelder, Laden, Kopiert, Neu erzeugt, Bildvorlagen-Skizze sowie Zähler- und Kopierfehler.",
        ["Tokens: src/index.css", "Beispieldaten §5.8 der Spezifikation", "Keine Server-Anfrage", "Stand 18.12.2026"],
        body)


# =====================================================================
# C · Desktop 1280
# =====================================================================
def build_c():
    brand_icon = b64(REPO / "public/images/brand-icon.webp", "image/webp")
    brand_word = b64(REPO / "public/images/brand-wordmark.webp", "image/webp")
    nav_items = [("training", "Training"), ("events", "Termine"), ("social", "Social Media"),
                 ("scouting", "Scouting"), ("taktik", "Taktik")]
    nav = "".join('<a href="#"%s>%s%s</a>' % (' class="on" aria-current="page"' if k == "social" else '', icon(k), l)
                  for k, l in nav_items)

    vals = {"anlass": "Spielankündigung", "mannschaft": "C-Jugend", "gegner": "SV Musterbach",
            "datum": "20.12.2026", "uhrzeit": "15:30"}
    form = ('<section class="d-card" aria-label="Angaben">'
            '<p class="f-label" id="lbl-anlass-d" style="margin:0">Anlass</p>'
            + chips("Spielankündigung").replace('aria-labelledby="lbl-anlass"', 'aria-labelledby="lbl-anlass-d"')
            + field("Mannschaft", vals["mannschaft"], "z. B. C-Jugend", name="d-mannschaft")
            + field("Gegner", vals["gegner"], "z. B. SV Musterbach", name="d-gegner")
            + '<div class="row2">'
            + field("Datum", vals["datum"], "TT.MM.JJJJ", name="d-datum", icon_name="calendar")
            + field("Uhrzeit", vals["uhrzeit"], "HH:MM", name="d-uhrzeit", icon_name="clock")
            + '</div>'
            + more_toggle(False)
            + '<p class="f-note">Mit <span class="req">*</span> markierte Felder sind Pflicht. Freitextfelder sind optional.</p>'
            '</section>')

    preview = ('<div class="d-pv">'
               '<div class="pv-intro"><div class="pv-head"><span class="pv-anlass">Spielankündigung</span>'
               + seg(["Standard", "Kurz"], "Standard") + '</div>'
               '<p class="pv-hint">Text direkt im Feld bearbeiten.</p></div>'
               + pv_card(TXT_ANK, 484) +
               '<div class="d-actions">'
               '<p class="pv-pruef">%sVor dem Posten durch den Trainer prüfen.</p>' % icon('info') +
               '<button type="button" class="btn btn-primary d-copy">%sText kopieren</button>' % icon('copy') +
               '</div></div>')

    desk = ('<div class="desk-wrap"><div class="desk">'
            '<aside class="d-side">'
            '<div class="d-brand"><img class="k" src="%s" alt="" width="38" height="38">'
            '<span><img class="w" src="%s" alt="Taktelio" width="103" height="22"><span class="d-brand__s">Raum für dein Team.</span></span></div>'
            '<div class="d-club"><span class="d-club__ic">%s</span><div><small>Verein</small><strong>SC 27</strong></div></div>'
            '<nav class="d-nav" aria-label="Hauptnavigation">%s</nav>'
            '<div class="d-user"><span class="d-user__av">BW</span><div><strong>Benjamin Westphal</strong><small>Trainer · SC 27</small></div></div>'
            '</aside>'
            '<main class="d-main">'
            '<header class="d-head"><div><p class="m-eyebrow">Social Media</p><h1 class="d-title">Spieltagsbeitrag</h1>'
            '<p class="d-sub">Anlass wählen, Angaben ergänzen, Text prüfen und kopieren. Der Vorschlag entsteht auf diesem Gerät.</p></div>'
            '<ol class="d-steps" aria-label="Fortschritt"><li><span>1</span>Angaben</li><li><span>2</span>Vorschau</li></ol>'
            '</header>'
            '<div class="d-grid">%s%s</div>'
            '</main></div></div>' % (brand_icon, brand_word, icon('users'), nav, form, preview))

    body = ('<div class="bd-row"><div class="bd-col bd-col--wide">'
            '<div class="frame-cap"><h2>Desktop ab 1024 px · 1280 × 820</h2>'
            '<p>Formular (400 px) und Vorschau (rechts, flexibel) stehen nebeneinander – ein Schrittwechsel entfällt, die Schritte bleiben als Orientierung im Kopf. Die Vorschau bleibt beim Scrollen des Formulars stehen (sticky). Der Kopieren-Button sitzt rechts unten in der Vorschauzeile, 220 px breit und 48 px hoch. Zwischen 640 und 1023 px stehen Formular und Vorschau untereinander, ebenfalls ohne Schrittwechsel.</p></div>'
            + desk + '</div></div>')
    return page(
        "Spieltagsbeitrag · Desktop (1280 px)",
        "Taktelio · Social Media · Mockup C",
        "Spieltagsbeitrag am Desktop – 1280 px",
        "Dieselben Bausteine wie mobil, in zweispaltigem Raster. Zwischen 640 und 1023 px stehen Formular und Vorschau untereinander (eine Spalte, kein Schrittwechsel).",
        ["AppShell: Sidebar 264 px", "Tokens: src/index.css", "Markenbilder aus public/images", "Stand 18.12.2026"],
        body)


if __name__ == "__main__":
    for name, html in [
        ("mockup-a-mobil.html", build_a()),
        ("mockup-b-zustaende.html", build_b()),
        ("mockup-c-desktop.html", build_c()),
    ]:
        (HERE / name).write_text(html, encoding="utf-8")
        print(name, len(html), "bytes")
