// Erzeugt docs/PRUEFBERICHT.md aus der Stichprobe, der Regelprüfung und der fachlichen Bewertung.
// Quelle der fachlichen Bewertung: docs/katalog-fachpruefung.json (Sichtprüfung, 18.12.2026).
// Aufruf: node scripts/catalog-fachpruefung.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(repo, p), 'utf8'));

const sample = read('docs/katalog-stichprobe.json');
const audit = read('docs/katalog-regelpruefung.json');
const review = read('docs/katalog-fachpruefung.json');
const catalog = read('data/exercises.json');

const GROUP_ORDER = ['U9', 'U11', 'U13', 'U15', 'U17 / U19', 'Senioren'];
const rawGroups = sample.groups;
const groups = Object.fromEntries(GROUP_ORDER.map((g) => [g, rawGroups[g].map((r) => r.id)]));
const exercises = review.exercises;
const byId = new Map(catalog.map((e) => [e.id, e]));
const catLabel = Object.fromEntries(review.categories.map((c) => [c.code, c.label]));
const catDesc = Object.fromEntries(review.categories.map((c) => [c.code, c.description]));

const sampleIds = [...new Set(Object.values(groups).flat())].sort();
const reworkIds = sampleIds.filter((id) => exercises[id].verdict === 'rework');
const markIds = sampleIds.filter((id) => exercises[id].verdict === 'mark');

// Von der Regelprüfung erfasste Stichproben-Übungen
const auditIds = new Set(audit.violations.map((v) => v.id));
const ruleHitSample = sampleIds.filter((id) => auditIds.has(id));
const onlySight = reworkIds.filter((id) => !auditIds.has(id));

// Textbaustein "1 Ball pro Paar, 8 Hütchen, 4 Leibchen, ..." im gesamten Katalog
const boilerplate = /^1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße/;
const boilerAll = catalog.filter((e) => boilerplate.test(e.materials)).length;
const boilerSample = sampleIds.filter((id) => boilerplate.test(byId.get(id).materials)).length;

const pct = (n, d) => `${((n / d) * 100).toFixed(0).replace('.', ',')} %`;

// Kategorien je Altersgruppe (Prüfplätze) und gesamt (verschiedene Übungen)
const catPerGroup = {};
const catTotal = {};
for (const g of GROUP_ORDER) {
  const counts = {};
  for (const id of groups[g]) {
    for (const c of exercises[id].categories) counts[c] = (counts[c] || 0) + 1;
  }
  catPerGroup[g] = counts;
}
for (const id of sampleIds) {
  for (const c of exercises[id].categories) catTotal[c] = (catTotal[c] || 0) + 1;
}
const topCats = (counts) =>
  Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([c, n]) => `${catLabel[c]} (${n})`)
    .join(', ') || '–';

// Prüfplätze (72) zählen: Mehrfachnennungen über Altersgruppen
let slots = 0;
let slotsRework = 0;
for (const g of GROUP_ORDER) {
  slots += groups[g].length;
  slotsRework += groups[g].filter((id) => exercises[id].verdict === 'rework').length;
}

const multiGroup = sampleIds.filter((id) => exercises[id].groups.length > 1).length;

const esc = (s) => String(s).replaceAll('|', '\\|');

const lines = [];
const p = (s = '') => lines.push(s);

p('# Prüfbericht: Fachliche Stichprobe der Übungen');
p();
p(`Katalogversion \`${review.catalogVersion}\` · Stand ${review.reviewedAt} · Grundlage: [Regelprüfung](katalog-regelpruefung.md) und [Stichprobe](katalog-stichprobe.json) (Seed ${review.sampleSeed}, ${review.samplePerGroup} Übungen je Altersgruppe)`);
p();
p('## 1. Kurzfassung');
p();
p(`- Geprüft wurden **${sampleIds.length} verschiedene Übungen** in **${slots} Prüfplätzen** (je Altersgruppe ${review.samplePerGroup}; ${multiGroup} Übungen liegen in mehr als einer Altersgruppe).`);
p(`- **${markIds.length} Übungen können als „fachlich geprüft“ markiert werden**, **${reworkIds.length} müssen überarbeitet werden** (${pct(slotsRework, slots)} der Prüfplätze).`);
{
  const main = Object.entries(catTotal).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  const minor = Object.entries(catTotal).filter(([, n]) => n < 2);
  let s = `- Häufigste Mängel: ${main.map(([c, n]) => `${catLabel[c]} – ${n}`).join(', ')}`;
  if (minor.length) s += `; je einmal: ${minor.map(([c]) => catLabel[c]).join(', ')}`;
  p(`${s}.`);
}
p(`- Die automatische Regelprüfung hat in der Stichprobe nur ${ruleHitSample.length} Übungen erfasst. Bei ${onlySight.length} der ${reworkIds.length} beanstandeten Übungen schlägt sie nicht an: Ihre Regeln decken die häufigsten Fehler (Spielerzahl, Feldgröße, fehlende Tore) nicht ab.`);
p(`- **Empfehlung:** die ${markIds.length} Übungen aus Abschnitt 4.1 jetzt markieren, die ${reworkIds.length} aus 4.2 überarbeiten und danach erneut prüfen. Die übrigen ${300 - sampleIds.length} Übungen bleiben ungeprüft und unmarkiert; sie sind weiter nutzbar.`);
p();
p('## 2. Was und wie geprüft wurde');
p();
p(`Grundlage ist die Stichprobe der Regelprüfung: je Altersgruppe ${review.samplePerGroup} Übungen, deterministisch gezogen (Seed ${review.sampleSeed}). Jede Übung wurde vollständig gelesen (Aufbau, Ablauf, Coaching, leichtere/schwere Variante, Material, Feldgröße, Spielerzahl, Dauer) und auf fünf Punkte beurteilt:`);
p();
p('1. Feldgröße: passt sie zur Übungsform und zur Spielerzahl?');
p('2. Spielerzahl: lässt sich der beschriebene Aufbau mit der angegebenen Zahl besetzen?');
p('3. Zeit: liegt die Dauer im Korridor der Altersgruppe und Phase?');
p('4. Material: nennt es alles, was Aufbau und Thema verlangen (Bälle, Tore, Leibchen, Hütchen)?');
p('5. Sinnhaftigkeit: ist der Inhalt für die Altersgruppe angemessen und mit einer Gruppe dieser Größe durchführbar?');
p();
p('Ein Mangel wird als „überarbeiten“ gewertet, sobald er einem Trainer am Platz auffallen oder die Übung scheitern lassen würde. Reine Formulierungsfragen zählen nicht dazu (siehe Abschnitt 3.4). Die vollständige Bewertung je Übung steht in `docs/katalog-fachpruefung.json`.');
p();
p('## 3. Ergebnis');
p();
p('### 3.1 Je Altersgruppe');
p();
p('| Altersgruppe | Geprüft | Markierbar | Zu überarbeiten | Häufigste Problemarten |');
p('|---|---:|---:|---:|---|');
for (const g of GROUP_ORDER) {
  const ids = groups[g];
  const rw = ids.filter((id) => exercises[id].verdict === 'rework').length;
  p(`| ${g} | ${ids.length} | ${ids.length - rw} | ${rw} | ${topCats(catPerGroup[g])} |`);
}
p(`| **Summe (Prüfplätze)** | **${slots}** | **${slots - slotsRework}** | **${slotsRework}** |  |`);
p();
p(`Die Summenzeile zählt Prüfplätze, nicht verschiedene Übungen: ${multiGroup} Übungen wurden in mehr als einer Altersgruppe geprüft (dieselbe Übung, dasselbe Ergebnis). Insgesamt: ${sampleIds.length} verschiedene Übungen, davon ${markIds.length} markierbar und ${reworkIds.length} zu überarbeiten. Die Spalten „Markierbar“ und „Zu überarbeiten“ addieren sich deshalb je nach Altersgruppe unterschiedlich auf die ${markIds.length} bzw. ${reworkIds.length} Übungen.`);
p();
p('### 3.2 Problemarten');
p();
p('| Problemart | Übungen | Was gemeint ist |');
p('|---|---:|---|');
for (const c of review.categories) {
  if (!catTotal[c.code]) continue;
  p(`| ${c.label} | ${catTotal[c.code]} | ${catDesc[c.code]} |`);
}
p();
p('Mehrere Merkmale können bei derselben Übung auftreten (z. B. Spielform mit zu wenigen Spielern und fehlendem Tor); die Spalten zählen Übungen, nicht Einzelbefunde.');
p();
p('### 3.3 Regelprüfung und Sichtprüfung im Vergleich');
p();
p(`Die Regelprüfung über alle 300 Übungen meldet ${audit.totals.violations} Verstöße in ${audit.totals.affectedExercises} Übungen. In der Stichprobe trifft sie ${ruleHitSample.length} Übungen. Die Sichtprüfung beanstandet ${reworkIds.length}; ${onlySight.length} davon waren für die Regeln unauffällig, weil diese nur Materialnachweise (Ball, Tor), Dauer und Feldkapazität aus Rechteckangaben prüfen – nicht aber, ob „9 gegen 9“ mit 6–10 Spielern besetzt werden kann oder ob ein 1 gegen 1 auf 60 × 39 m angesetzt ist.`);
p();
p('Die Zahlen der Regelprüfung sind deshalb eine Untergrenze. Ein Lauf über alle 300 Übungen würde nach dem Muster der Stichprobe deutlich mehr beanstandete Übungen zeigen.');
p();
p('### 3.4 Durchgängiger Textbaustein beim Material');
p();
p(`In ${boilerSample} der ${sampleIds.length} Stichproben-Übungen (im ganzen Katalog in ${boilerAll} von 300) steht wörtlich „1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße …“. Bei Gruppenspielen und Rondos mit einem Ball im Spiel ist „1 Ball pro Paar“ ungenau, und vier Leibchen reichen für zwei Mannschaften nicht. Das ist ein Textfehler der Vorlage, kein fachlicher Mangel der Übung: Die Übung bleibt markierbar, wenn sonst nichts fehlt. Nur wo der Baustein dem Aufbau direkt widerspricht („jeder mit Ball“, „eigener Ball“ – ${catTotal.material_widerspruch} Übungen, siehe 4.2), zählt er als Mangel. Empfehlung: den Baustein in einem eigenen Schritt an die Übungsform anpassen (Bälle, Leibchen, Hütchen).`);
p();
p('## 4. Empfehlung');
p();
p(`### 4.1 Jetzt als „fachlich geprüft“ markieren (${markIds.length} Übungen)`);
p();
p('Diese Übungen sind in der Sichtprüfung ohne Mangel durchgegangen und können sofort das Abzeichen erhalten.');
p();
p('| Übungs-ID | Titel | Altersgruppe(n) |');
p('|---|---|---|');
for (const g of GROUP_ORDER) {
  for (const id of groups[g]) {
    const ex = exercises[id];
    if (ex.verdict !== 'mark' || ex.__printed) continue;
    ex.__printed = true;
    p(`| \`${id}\` | ${esc(ex.title)} | ${ex.groups.join(', ')} |`);
  }
}
for (const ex of Object.values(exercises)) delete ex.__printed;
p();
p(`### 4.2 Vor der Markierung überarbeiten (${reworkIds.length} Übungen)`);
p();
p('Diese Übungen haben mindestens einen Mangel, der am Platz auffällt. Sie erhalten keine Markierung, bis der Punkt behoben und die Übung nachgeprüft ist.');
p();
p('| Übungs-ID | Titel | Altersgruppe(n) | Mangel | Was zu tun ist |');
p('|---|---|---|---|---|');
for (const g of GROUP_ORDER) {
  for (const id of groups[g]) {
    const ex = exercises[id];
    if (ex.verdict !== 'rework') continue;
    // Übung nur einmal ausgeben (erste Altersgruppe in der Reihenfolge)
    if (ex.__printed) continue;
    ex.__printed = true;
    p(`| \`${id}\` | ${esc(ex.title)} | ${ex.groups.join(', ')} | ${ex.categories.map((c) => catLabel[c]).join('; ')} | ${esc(ex.notes.join(' '))} |`);
  }
}
for (const ex of Object.values(exercises)) delete ex.__printed;
p();
p('## 5. Markierung ausführen');
p();
p('1. Arbeitsliste öffnen: Abschnitt 4.1 (oder `docs/katalog-fachpruefung.json`, Einträge mit `"verdict": "mark"`).');
p(`2. Für jede der ${markIds.length} Übungs-IDs die Markierung „fachlich geprüft“ setzen; Prüfdatum ${review.reviewedAt}, Quelle „Fachliche Stichprobe, Sichtprüfung“.`);
p(`3. Die ${reworkIds.length} Übungs-IDs aus 4.2 nicht markieren. Nach der Überarbeitung erneut prüfen und erst dann markieren.`);
p(`4. Die übrigen ${300 - sampleIds.length} Übungen des Katalogs bleiben unmarkiert. Sie sind weiterhin nutzbar; die Markierung ist kein Freigabeschloss.`);
p('5. Die Markierung gilt nur für die hier geprüften Übungen. Sie ist keine Aussage über den ganzen Katalog.');
p();
p('## 6. Grenzen');
p();
p(`- Stichprobe, keine Vollprüfung: ${sampleIds.length} von 300 Übungen (${pct(sampleIds.length, 300)}) wurden gelesen. Für die übrigen ${300 - sampleIds.length} Übungen sagt der Bericht nichts aus.`);
p('- Die Bewertung ist eine fachliche Einschätzung (Sichtprüfung), keine Messung. Die Schwellen (z. B. „Feld zu groß ab etwa 300 m² je Spieler“) sind im Bericht offengelegt und können fachlich anders gesetzt werden.');
p('- Die Stichprobe ist deterministisch gezogen und deckt je Altersgruppe alle Phasen ab; sie ist repräsentativ für die Verteilung, ersetzt aber keine Einzelprüfung der markierten Übungen vor Ort.');
p('- Der Bericht ändert keine Übungsdaten. Er nennt nur, was zu markieren und was zu überarbeiten ist.');
p();
p('## Anhang: Prüftabelle je Altersgruppe');
for (const g of GROUP_ORDER) {
  p();
  p(`### ${g} (${groups[g].length} von ${audit.ageGroups.find((a) => a.age === g)?.total ?? '–'} Übungen)`);
  p();
  p('| Übungs-ID | Titel | Ergebnis | Begründung |');
  p('|---|---|---|---|');
  for (const id of groups[g]) {
    const ex = exercises[id];
    const result = ex.verdict === 'mark' ? 'markierbar' : 'zu überarbeiten';
    const reason = ex.verdict === 'mark' ? 'kein Mangel festgestellt' : ex.categories.map((c) => catLabel[c]).join('; ');
    p(`| \`${id}\` | ${esc(ex.title)} | ${result} | ${esc(reason)} |`);
  }
}
p();
p('---');
p();
p('Erzeugt mit `node scripts/catalog-fachpruefung.mjs` aus `docs/katalog-stichprobe.json`, `docs/katalog-regelpruefung.json` und `docs/katalog-fachpruefung.json`.');
p();

fs.writeFileSync(path.join(repo, 'docs/PRUEFBERICHT.md'), lines.join('\n'));
console.log('geschrieben: docs/PRUEFBERICHT.md');
console.log('Zeilen:', lines.length);
console.log('Regelprüfung trifft Stichprobe:', ruleHitSample.length, '| nur Sichtprüfung:', onlySight.length);
console.log('Textbaustein: Stichprobe', boilerSample, 'von', sampleIds.length, '| Katalog', boilerAll, 'von 300');
console.log('Prüfplätze', slots, 'überarbeiten', slotsRework);
