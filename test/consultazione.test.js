/* Harness per lo strumento di consultazione — nessuna dipendenza, nessuna rete.
   Uso:  node test/consultazione.test.js

   Verifica le tre proprietà che tengono in piedi lo strumento:
   1. ogni gene del pannello è consultabile e ha una descrizione utile;
   2. nessuna entry dichiara una classe di alterazione che il saggio non produce;
   3. non esiste nessun modo di copiare una frase di referto da qui. */

const { PANEL, GENE_DESC, SC, buildGeneIndex, makeRef, evClass, SOURCE, DIAGNOSI, cercaDiagnosi, coperturaAlterazione, esitoDiagnosi } = require("./extract.js");

let pass = 0, fail = 0;
const failures = [];
const check = (nome, cond, dettaglio) => {
  if (cond) { pass++; console.log(`  ✓ ${nome}`); }
  else { fail++; failures.push(nome); console.log(`  ✗ ${nome}${dettaglio ? `\n      ${dettaglio}` : ""}`); }
};
const group = t => console.log(`\n── ${t}`);

const GENI_PANNELLO = [...new Set([...PANEL.snv, ...PANEL.fusions, ...PANEL.cnv])];

/* ─────────────────────────────────────────────────────────────── */
group("Ogni gene del pannello è consultabile");

const indice = buildGeneIndex();
const mancanti = GENI_PANNELLO.filter(g => !(g in indice));
check(`tutti i ${GENI_PANNELLO.length} geni del pannello sono nell'indice`,
  mancanti.length === 0, `mancano: ${mancanti.join(", ")}`);

const senzaDesc = [...GENI_PANNELLO, ...Object.keys(indice)].filter(g => !GENE_DESC[g]);
check("nessun gene consultabile è privo di descrizione",
  senzaDesc.length === 0, `senza GENE_DESC: ${[...new Set(senzaDesc)].join(", ")}`);

const generiche = Object.keys(indice).filter(g => /^Gene con rilevanza oncologica/.test(GENE_DESC[g] || ""));
check("nessuna descrizione è il fallback generico",
  generiche.length === 0, `generiche: ${generiche.join(", ")}`);

/* ─────────────────────────────────────────────────────────────── */
group("Copertura: nessuna entry promette in silenzio ciò che il saggio non rileva");

// Un'entry PUÒ parlare di una classe che il pannello non rileva — è spesso
// l'informazione più utile ("il pannello vede BRAF V600E ma non KIAA1549::BRAF").
// Ciò che non può fare è dichiararla SENZA avvertire. Questo è l'invariante.
const CLASSE = { snv: "snv", fusions: "fusions", cnv: "cnv", msi: "msi", ihc: null };
const mute = [], avvisate = [];
for (const sc of SC) {
  for (const e of sc.entries) {
    for (const t of e.type) {
      const col = CLASSE[t];
      if (!col) continue;
      for (const g of e.genes) {
        if (PANEL[col].includes(g)) continue;
        (e.panel_coverage_warning ? avvisate : mute).push(`${sc.id}/${g}: type "${t}" fuori da PANEL.${col}`);
      }
    }
  }
}
check("ogni classe fuori pannello è accompagnata da un panel_coverage_warning",
  mute.length === 0, mute.slice(0, 4).join("\n      "));
console.log(`      (${avvisate.length} dichiarazioni fuori pannello, tutte con avviso: ${avvisate.join("; ") || "nessuna"})`);

check("la CNV resta limitata a EGFR, ERBB2, MET",
  JSON.stringify([...PANEL.cnv].sort()) === JSON.stringify(["EGFR", "ERBB2", "MET"]),
  `PANEL.cnv = ${PANEL.cnv}`);

/* ─────────────────────────────────────────────────────────────── */
group("{GENI}: alternativi con «/», co-mutazioni con «,»");

const ras = SC.find(s => s.id === "tiroide").entries.find(e => e.genes.includes("NRAS"));
check("geni alternativi separati da «/»",
  /NRAS \/ HRAS \/ KRAS/.test(makeRef(ras)),
  makeRef(ras).slice(0, 60));

const stk = SC.find(s => s.id === "nsclc").entries.find(e => e.genes.includes("STK11"));
check("co-mutazione STK11+KEAP1 resta una congiunzione",
  /STK11, KEAP1/.test(makeRef(stk)),
  makeRef(stk).slice(0, 60));

check("con un gene noto, la frase nomina solo quello",
  makeRef(ras, "NRAS").includes("mutazione di NRAS,") && !makeRef(ras, "NRAS").includes("HRAS"));

/* ─────────────────────────────────────────────────────────────── */
group("Nessuna frase di referto è copiabile da questo strumento");

for (const [nome, re] of [
  ["nessun handler di copia", /onclick="(copyRef|copyRefSplit|rrCopy|rvCopy)\(/],
  ["nessun pulsante .btn-copy / .rr-copy", /class="(btn-copy|rr-copy|rv-btn-copy)"/],
  // solo riferimenti eseguibili: il commento che documenta la rimozione può citarli
  ["nessuna modalità Referto Rapido", /state\.refertoRapido|function toggleRR|onclick="toggleRR/],
  ["nessuna funzione safeCopy", /function safeCopy/],
  ["nessun residuo del lettore referti", /parseReferto|renderVariantCard|rvOCR|Tesseract/],
]) check(nome, !re.test(SOURCE));

check("l'intestazione non promette l'interpretazione del referto",
  !/Interpreta Referto/.test(SOURCE));

/* ─────────────────────────────────────────────────────────────── */
group("Indice delle trappole: generato, non scritto");

const trappole = SC.flatMap(s => s.entries.filter(e => e.trappola).map(e => `${s.id}/${e.genes[0]}`));
const warnings = SC.flatMap(s => s.entries.filter(e => e.panel_coverage_warning).map(e => `${s.id}/${e.genes[0]}`));

check("esiste la vista trappole", /function renderTrappole/.test(SOURCE) && /id="trap-view"/.test(SOURCE));
check("il contenuto è raccolto dal database", /function raccogliTrappole/.test(SOURCE));
check("nessuna trappola è scritta a mano nell'HTML della vista",
  /id="trap-view"[^>]*><\/div>/.test(SOURCE),
  "il contenitore #trap-view deve essere vuoto: il contenuto lo genera renderTrappole()");

check("le trappole vivono in un campo dedicato, non dentro `note`",
  !SC.some(s => s.entries.some(e => e.note && /TRAPPOLA/i.test(e.note))),
  "una nota contiene ancora la parola TRAPPOLA: spostala nel campo `trappola`");

check(`${trappole.length} trappole e ${warnings.length} limiti di copertura sono indicizzabili`,
  trappole.length > 0 && warnings.length > 0,
  `trappole=${trappole.join(", ")} · warning=${warnings.join(", ")}`);

check("l'indice dichiara la propria incompletezza",
  /non è completo, e non può esserlo/.test(SOURCE) && /nessuno l'ha ancora scritta/.test(SOURCE));

/* ─────────────────────────────────────────────────────────────── */
group("Note di scenario");

const conNote = SC.filter(s => s.notes).map(s => s.id);
check("gli scenari con limiti noti dichiarano cosa il pannello NON copre",
  conNote.includes("tiroide") && conNote.includes("glioma"),
  `hanno notes: ${conNote.join(", ") || "nessuno"}`);
console.log(`      (${conNote.length}/${SC.length} scenari hanno note — gli altri sono un debito aperto)`);

/* ─────────────────────────────────────────────────────────────── */
group("Stato regolatorio: raccomandazione ≠ indicazione approvata");

const evBadgesTesto = ev => ev.split("·").map(x => x.trim()).filter(Boolean);
const entryDi = (scId, gene) => SC.find(s => s.id === scId).entries.find(e => e.genes.includes(gene));
const testo = e => [e.evidence, e.drug, e.note, e.action, e.referto].join(" ");

// KRAS G12C nel PDAC: sotorasib/adagrasib non hanno indicazione di label nel PDAC
// (FDA: solo NSCLC/CRC); l'unica base è la raccomandazione NCCN.
const krasPdac = entryDi("pancreas", "KRAS");
check("KRAS PDAC: nessuna dicitura FDA/approvazione che attivi il badge di approvazione",
  evClass(krasPdac.evidence) === "ev-NCCN" && !/FDA/i.test(krasPdac.evidence),
  `evidence="${krasPdac.evidence}" → ${evClass(krasPdac.evidence)}`);
const senzaNegazioni = [krasPdac.evidence, krasPdac.drug, krasPdac.note, krasPdac.action, krasPdac.referto]
  .join(" ").replace(/no target approvati/g, "");
check("KRAS PDAC: nessuna affermazione di approvazione (solo «no target approvati» per le altre varianti)",
  !/approvat|con approvazione/i.test(senzaNegazioni), senzaNegazioni.match(/.{30}approvat.{20}/i)?.[0]);
check("KRAS PDAC: il badge NCCN dichiara 2A/2B e «non Cat 1» (la legenda dello stile NCCN è Cat 1)",
  /NCCN cat\. 2A\/2B, non Cat 1/.test(krasPdac.evidence) && evBadgesTesto(krasPdac.evidence).some(t => /non Cat 1/.test(t)));
check("KRAS PDAC: in nota NCCN «non consultate (accesso riservato)»; nessun riferimento all'adattamento polacco né a versione/categorie NCCN (decisione di Filippo 05/12/2026)",
  /linee guida NCCN non consultate \(accesso riservato\)/.test(krasPdac.note) && !/adattamento polacco|v3\.2026|2A|2B/.test(krasPdac.note + krasPdac.drug + krasPdac.action + krasPdac.referto));
check("KRAS PDAC: referto di Filippo con segnaposto [variante] da compilare e blocco opzionale [Per variante G12C: …]; nessun segnaposto {variante} non sostituito; label FDA, EMA e AIFA in nota",
  krasPdac.referto === "Identificata mutazione di {GENI} ([variante]). [Per variante G12C: bersaglio di inibitori specifici (sotorasib, adagrasib), da valutare in sede multidisciplinare.]" && !/\{variante\}/.test(krasPdac.referto)
  && /nelle label FDA consultate \(sotorasib 01\/2025, adagrasib 08\/2026\) il PDAC non è indicato/.test(krasPdac.note) && /indicazione EMA nel PDAC non reperita al 05\/12\/2026/.test(krasPdac.note));
check("KRAS PDAC: la nota separa label FDA, EMA e AIFA",
  /indicazione EMA nel PDAC non reperita al 05\/12\/2026 \(EPAR Lumykras e Krazati: solo NSCLC\); stato AIFA non reperito al 05\/12\/2026/.test(krasPdac.note) && /da valutare in sede multidisciplinare/.test(krasPdac.action));
check("KRAS PDAC: G12D resta in trial (action, note), nessun bersaglio specifico per le altre varianti (note)",
  /G12D → trial F1\/2/.test(krasPdac.action) && /MRTX1133 per G12D è in fase I\/II/.test(krasPdac.note) && /Altre varianti di KRAS: nessun bersaglio terapeutico specifico/.test(krasPdac.note));

// Il documento clinico non deve contraddire la scheda (G12C nel PDAC ≠ approvato).
const DOC = require("fs").readFileSync(require("path").join(__dirname, "..", "pannello_NGS_Diatech_documento_clinico.md"), "utf8");
const rigaDoc = DOC.split("\n").find(r => r.startsWith("**KRAS nel PDAC**")) || "";
check("documento clinico (riga KRAS nel PDAC): G12C = opzione NCCN, non indicazione approvata",
  /sotorasib\/adagrasib sono opzioni NCCN/.test(rigaDoc) && /v3\.2026/.test(rigaDoc) && !/indica sotorasib/.test(rigaDoc)
  && rigaDoc.includes("non un'indicazione di label FDA nel PDAC") && !/(^|[^n]\s)un'indicazione (approvata|di label FDA)/.test(rigaDoc));
check("documento clinico (riga KRAS nel PDAC): la categoria 2A è dichiarata dedotta, la 2B esplicita",
  /2A.*dedotta.*2B.*esplicita/.test(rigaDoc));
check("documento clinico (riga KRAS nel PDAC): limite FDA, EMA/AIFA non verificati, non equivale a rimborsabilità in Italia",
  /label FDA nel PDAC \(stato EMA\/AIFA non verificato/.test(rigaDoc) && /rimborsabilità in Italia/.test(rigaDoc));

// NRG1 (zenocutuzumab): approvazione FDA accelerata, dopo terapia precedente. Guardia di regressione.
for (const [scId, nome] of [["nsclc", "NSCLC"], ["pancreas", "PDAC"]]) {
  const e = entryDi(scId, "NRG1");
  check(`NRG1 ${nome}: approvazione FDA accelerata, dopo terapia precedente`,
    /FDA accel/i.test(e.evidence) && /precedent/i.test(testo(e)), `evidence="${e.evidence}"`);
}

/* ─────────────────────────────────────────────────────────────── */
group("Correzioni verificate su fonti primarie (FDA/EMA, 06/11/2026)");

const tutto = e => [e.evidence, e.drug, e.note, e.action, e.referto, e.referto_diag, e.referto_pred].filter(Boolean).join(" ");
const tag = (e, re) => evBadgesTesto(e.evidence).find(t => re.test(t));
const docRiga = inizio => DOC.split("\n").find(r => r.startsWith(inizio)) || "";

// 1. NRG1 PDAC: approvazione FDA accelerata del 4 dicembre 2024 (non agosto).
const nrgPdac = entryDi("pancreas", "NRG1");
check("NRG1 PDAC: data di approvazione FDA 4 dicembre 2024, nessun «agosto 2024»",
  /4 dicembre 2024/.test(nrgPdac.note) && !/agosto 2024/i.test(tutto(nrgPdac)), nrgPdac.note);

// 2. BRAF CRC: I linea con FOLFOX autorizzata anche da EMA; nessuna dicitura «in valutazione».
const brafCrc = entryDi("crc", "BRAF");
check("BRAF CRC: nessuna dicitura «in valutazione»/CHMP/divergenza FDA-EMA ancora aperta",
  !/in valutazione|CHMP|DIVERGENZA/i.test(tutto(brafCrc)), tutto(brafCrc).match(/.{30}(in valutazione|CHMP|DIVERGENZA).{30}/i)?.[0]);
check("BRAF CRC: badge EMA copre la I linea (non solo «post-prior»)",
  /I\+II linea/.test(tag(brafCrc, /^EMA/) || "") && evClass(tag(brafCrc, /^EMA/) || "") === "ev-EMA", brafCrc.evidence);
check("BRAF CRC: la I linea indica FOLFOX per EMA e mFOLFOX6 per FDA; il backbone resta encorafenib+cetuximab",
  /FDA.*mFOLFOX6/.test(brafCrc.referto_pred) && /EMA.*FOLFOX/.test(brafCrc.referto_pred) && /NON encorafenib\+binimetinib/.test(brafCrc.note));

// 3. iCCA FGFR2: infigratinib ritirato (FDA 16/05/2024), mai autorizzato in EU.
const fgfrIcca = entryDi("pancreas", "FGFR2");
check("iCCA FGFR2: infigratinib non è proposto tra i farmaci né nel referto",
  !/infigratinib/i.test(fgfrIcca.drug) && !/infigratinib/i.test(fgfrIcca.referto) && !/infigratinib/i.test(fgfrIcca.action));
check("iCCA FGFR2: la nota dichiara ritiro FDA 16/05/2024 e, nell'UE, domanda ritirata e indicazione EMA non reperita (verifica 12/2026)",
  /Infigratinib: approvazione FDA ritirata il 16\/05\/2024/.test(fgfrIcca.note) && /nell'UE la domanda di autorizzazione \(Febseltiq\) risulta ritirata l'11\/10\/2022/.test(fgfrIcca.note) && /un'indicazione EMA è non reperita al 05\/12\/2026 — non proporre\./.test(fgfrIcca.note) && !/mai autorizzato/.test(fgfrIcca.note));
check("documento clinico (FGFR2 iCCA): infigratinib non più tra gli approvati, ritiro dichiarato",
  !/pemigatinib, infigratinib/.test(docRiga("**FGFR2 nel CCA")) && /16\/05\/2024/.test(docRiga("**FGFR2 nel CCA")));

// 4. Vorasidenib: FDA 06/08/2024; EU più ristretto.
const idhGlioma = entryDi("glioma", "IDH1");
check("glioma IDH: nessun «2023» associato a vorasidenib; FDA 2024 in evidenza e nota (referto senza stato regolatorio)",
  /vorasidenib 2024/.test(idhGlioma.evidence) && /FDA 06\/08\/2024/.test(idhGlioma.note) && !/2023/.test(tutto(idhGlioma)), idhGlioma.evidence);
check("glioma IDH: indicazione EU (Gr2 prevalentemente non captante, dopo sola chirurgia) in evidenza, nota e action",
  /EMA \(Gr2 non captante\)/.test(idhGlioma.evidence) && /non captante/.test(idhGlioma.note) && /non captante/.test(idhGlioma.action)
  && evClass(tag(idhGlioma, /^EMA/) || "") === "ev-EMA");
check("glioma IDH: il perimetro Gr2 (non Gr3, non Gr4) resta dichiarato",
  /EU: Gr2 non captante/.test(idhGlioma.action) && /NON Gr3, NON Gr4/.test(idhGlioma.note) && /di grado 2\.$/.test(idhGlioma.referto_pred) && !/FDA|EU|EMA/.test(idhGlioma.referto_pred));
for (const [inizio, nome] of [["**Scenario A", "scenario A"], ["**IDH1/IDH2 — ruolo", "ruolo diagnostico"]]) {
  const r = docRiga(inizio);
  check(`documento clinico (vorasidenib, ${nome}): 6 agosto 2024, grado 2, nessun «2023» né «grado 1-2»`,
    /6 agosto 2024/.test(r) && !/vorasidenib[^.]*2023/i.test(r) && !/Gr1-2|grado 1-2/i.test(r), r.slice(0, 160));
}

const rigaBrafDoc = docRiga("**BRAF V600E**: test obbligatorio");
check("documento clinico (BRAF V600E CRC): backbone encorafenib+cetuximab, binimetinib solo come schema del melanoma",
  /encorafenib\+cetuximab dopo terapia sistemica precedente/.test(rigaBrafDoc) && /FOLFOX/.test(rigaBrafDoc)
  && !/sensibilità a encorafenib\+binimetinib/.test(rigaBrafDoc) && /schema del melanoma, non del CRC/.test(rigaBrafDoc), rigaBrafDoc.slice(0, 200));

// GBM IDH-wild type (WHO CNS5): basta UNO tra TERT, EGFR amp, +7/-10 (non servono due o tre).
const tertGbm = entryDi("glioma", "TERT");
check("TERT GBM: l'azione dice che ne basta uno (non «TERT + EGFR + +7/-10» come somma)",
  /basta uno tra TERT mut, EGFR amp, \+7\/-10/.test(tertGbm.action) && !/TERT \+ EGFR amp/.test(tertGbm.action), tertGbm.action);
check("TERT GBM: il referto diagnostico non subordina TERT a «combinazione» con EGFR o +7/-10",
  /ne basta uno solo tra mutazione del promotore TERT, amplificazione EGFR e \+7\/-10/.test(tertGbm.referto_diag) && !/in combinazione/i.test(tertGbm.referto_diag), tertGbm.referto_diag);

for (const [inizio, nome] of [["**TERT nei gliomi IDH-wild type**", "riga TERT gliomi"], ["**TERT promoter — ruolo diagnostico in GBM**", "riga TERT ruolo diagnostico"], ["**Pattern cromosomico +7/-10**", "riga +7/-10"]]) {
  const r = docRiga(inizio);
  check(`documento clinico (GBM, ${nome}): ne basta uno dei tre criteri; nessun «due dei tre» né «insieme ad»`,
    /ne basta uno/.test(r) && !/due dei tre|insieme ad|Gr3 di default/.test(r), r.slice(0, 200));
}

// Tiroide (WHO Endocrine 2022, carcinoma follicolare): TERT+BRAF "doppio hit" solo nel PTC; nel FTC TERT con RAS.
const tertTir = entryDi("tiroide", "TERT");
check("TERT tiroide: il «doppio hit» con BRAF V600E è limitato al carcinoma papillare; nel follicolare TERT con RAS",
  /Nel PTC, con BRAF V600E = doppio hit/.test(tertTir.note) && /PTC: TERT \+ BRAF V600E/.test(tertTir.action) && /FTC: TERT spesso con RAS/.test(tertTir.action)
  && /Nel carcinoma papillare la co-presenza con BRAF V600E/.test(tertTir.referto) && /carcinoma follicolare TERT è spesso associato a mutazioni RAS/.test(tertTir.referto), tertTir.action);
const rigaTertDoc = docRiga("**TERT promoter nel DTC");
check("documento clinico (TERT nel DTC): doppio hit limitato al papillare; nel follicolare RAS, stadio, metastasi, mortalità",
  /Nel carcinoma papillare la co-presenza/.test(rigaTertDoc) && /carcinoma follicolare TERT è spesso associato a mutazioni RAS/.test(rigaTertDoc) && !/La co-presenza di TERT promoter mutato \+ BRAF/.test(rigaTertDoc), rigaTertDoc.slice(0,160));
const rasTir = entryDi("tiroide", "NRAS");
check("RAS tiroide: tra le entità con RAS compare la variante follicolare incapsulata del carcinoma papillare (testo WHO FTC) in trappola e referto",
  /variante follicolare incapsulata del carcinoma papillare/.test(rasTir.trappola) && /variante follicolare incapsulata del carcinoma papillare/.test(rasTir.referto)
  && /NIFTP/.test(rasTir.trappola) && /invasione capsulare e vascolare/.test(rasTir.referto), rasTir.trappola);

// BRAF tiroide: FDA per ATC; EMA solo per DTC refrattario a radioiodio (EPAR Tafinlar/Mekinist); nessun valore prognostico dimostrato del solo BRAF nel PTC (WHO 2022).
const brafTir = entryDi("tiroide", "BRAF");
check("BRAF tiroide: il badge EMA è limitato al DTC refrattario a radioiodio (non all'ATC)",
  /EMA \(DTC refrattario a radioiodio\)/.test(brafTir.evidence) && /FDA \(ATC\)/.test(brafTir.evidence) && evClass(tag(brafTir, /^EMA/) || "") === "ev-EMA", brafTir.evidence);
check("BRAF tiroide: la nota dichiara nessuna indicazione EMA nell'ATC e l'indicazione EU nel DTC; l'azione distingue FDA (ATC) ed EMA (DTC)",
  /EMA: indicazione nell'ATC non reperita al 05\/12\/2026/.test(brafTir.note) && /refrattario o non idoneo a radioiodio/.test(brafTir.note) && /\(FDA\)/.test(brafTir.action) && /\(EMA\)/.test(brafTir.action), brafTir.action);
check("BRAF tiroide: nessun «valore prognostico sfavorevole»/«comportamento aggressivo» attribuito al solo BRAF nel PTC",
  !/valore prognostico sfavorevole|valore diagnostico di comportamento aggressivo/.test(tutto(brafTir)) && /analisi multivariata/.test(brafTir.referto_pred) && /analisi multivariata/.test(brafTir.referto_diag), tutto(brafTir).slice(0, 120));
const rigaAtcDoc = docRiga("**BRAF V600E nel carcinoma anaplastico");
check("documento clinico (ATC): nessuna «sopravvivenza mediana di settimane»; 10–50%, test obbligatorio, EU = DTC non ATC",
  !/mediana di settimane|~40-50%/.test(rigaAtcDoc) && /10–50%/.test(rigaAtcDoc) && /obbligatoria/.test(rigaAtcDoc) && /non l'ATC/.test(rigaAtcDoc) && /inferiore a 2 anni/.test(rigaAtcDoc), rigaAtcDoc.slice(0, 160));

// RET nel carcinoma midollare (WHO Endocrine 2022): test germinale raccomandato (non «obbligatorio»); ~metà degli sporadici; MEN2A codoni cisteinici.
const retTir = entryDi("tiroide", "RET");
check("RET MTC (scheda): test germinale «raccomandato» (WHO/ATA), non «obbligatorio»",
  /test germinale di RET raccomandato in tutti i pazienti con MTC \(WHO 2022, ATA 2015\)/.test(retTir.note) && !/obbligatori/i.test(retTir.note), retTir.note);
const rigaMtcDoc = docRiga("**RET nel carcinoma midollare");
check("documento clinico (RET MTC): raccomandato; circa la metà degli sporadici (M918T fino all'80%); MEN2A codoni cisteinici, non solo C634",
  /raccomandato in tutti i pazienti/.test(rigaMtcDoc) && !/obbligatori/i.test(rigaMtcDoc) && /circa la metà dei MTC sporadici/.test(rigaMtcDoc) && !/~40%/.test(rigaMtcDoc)
  && /M918T fino all'80%/.test(rigaMtcDoc) && /codoni cisteinici di RET, in particolare C634/.test(rigaMtcDoc) && !/MEN2A con RET C634/.test(rigaMtcDoc), rigaMtcDoc.slice(0, 200));

// Omissioni MTC (WHO Endocrine 2022): RAS nei RET-wildtype, prognosi per codone, riarrangiamenti isolati, grading a due livelli.
check("RET MTC (scheda): RAS ~70% nei RET-wildtype (24% degli sporadici), esclusivo con RET; prognosi M918T; riarrangiamenti solo isolati",
  /RAS in circa il 70%/.test(retTir.note) && /24% degli sporadici/.test(retTir.note) && /esclusive con RET/.test(retTir.note)
  && /RET M918T \(esoni 15\/16\) = esito peggiore/.test(retTir.note) && /solo segnalazioni isolate/.test(retTir.note), retTir.note.slice(0, 160));
check("RAS tiroide (scheda 471) e descrizione HRAS: il RAS nel carcinoma midollare non è il fenotipo RAS-like follicolare",
  /driver alternativo a RET/.test(rasTir.note) && /RET-wildtype è la mutazione RAS più frequente/.test(GENE_DESC.HRAS), GENE_DESC.HRAS);
check("documento clinico (MTC): RAS, prognosi per codone, riarrangiamenti isolati e grading a due livelli (mitosi ≥5/2 mm², Ki-67 ≥5%, necrosi)",
  /circa il 70% ha mutazioni RAS/.test(rigaMtcDoc) && /M918T \(esoni 15 e 16\) = esito peggiore/.test(rigaMtcDoc) && /solo segnalazioni isolate/.test(rigaMtcDoc)
  && /mitosi ≥5\/2 mm², Ki-67 ≥5% e necrosi/.test(rigaMtcDoc), rigaMtcDoc.slice(-200));

// IDH1 R132H: frequenza con denominatore esplicito (WHO CNS5, Astrocytoma IDH-mutant); non il «~70%» senza denominatore.
check("glioma IDH: R132H con denominatore esplicito (83–91% dei gliomi IDH-mutati; ~90% delle mutazioni IDH sovratentoriali), nessun «~70%»; caveat infratentoriale",
  /83–91% dei gliomi IDH-mutati/.test(idhGlioma.note) && /circa il 90% delle mutazioni IDH negli astrocitomi sovratentoriali/.test(idhGlioma.note)
  && /infratentoriali circa l'80% è non-R132H/.test(idhGlioma.note) && !/~70%/.test(idhGlioma.note), idhGlioma.note.slice(0, 160));

check("TERT GBM: nessuna frequenza «~80%» non supportata dalla fonte WHO; resta il criterio molecolare",
  !/~80%/.test(tertGbm.note) && /criterio molecolare WHO 2021/.test(tertGbm.note), tertGbm.note);

check("BRAF PTC: ~60% come stima generale dichiarata non-WHO, con frequenze per sottotipo (cellule alte ~80%, sclerosante diffuso ~20%) e pattern follicolare RAS-like",
  /circa il 60% dei PTC complessivamente \(stima da casistiche, variabile tra serie; non è un dato WHO\)/.test(brafTir.note) && /~80% nel sottotipo a cellule alte/.test(brafTir.note)
  && /~20% nello sclerosante diffuso/.test(brafTir.note) && /prevalentemente RAS-like/.test(brafTir.note) && !/98–99%/.test(brafTir.note) && /ATC: terapia urgente/.test(brafTir.note), brafTir.note.slice(0, 200));

check("RET PTC: nessuna percentuale complessiva «~10-20%» non supportata; frequenza variabile per area e radio-indotto, CCDC6/NCOA4 (WHO 2022)",
  !/~10-20%/.test(retTir.note) && /variabile per area geografica e più alta nel PTC radio-indotto/.test(retTir.note)
  && /CCDC6::RET 60–70% e NCOA4::RET 20–30% delle fusioni/.test(retTir.note) && /test germinale di RET raccomandato/.test(retTir.note), retTir.note.slice(0, 200));

// Limiti del pannello nei gliomi: H3 (K27-altered, G34-mutant) e ATRX non coperti (WHO CNS5).
const noteGlioma = SC.find(s => s.id === "glioma").notes;
check("glioma (nota di scenario): H3 K27-altered/G34-mutant non valutabili, accertamenti mirati prima di GBM IDH-wildtype",
  /H3 K27-altered e H3 G34-mutant non valutabili con il pannello/.test(noteGlioma) && /prima della classificazione come glioblastoma IDH-wildtype/.test(noteGlioma), noteGlioma.slice(0, 160));
check("glioma (nota di scenario): ATRX non valutabile; perdita nucleare supporta astrocitoma senza 1p/19q; ATRX conservato → 1p/19q; ATRX = linea, non grado",
  /ATRX non valutabile con il pannello/.test(noteGlioma) && /senza necessità routinaria di 1p\/19q/.test(noteGlioma) && /Se ATRX è conservato, è necessaria la valutazione della codelezione 1p\/19q/.test(noteGlioma)
  && /marcatore di linea, non di grado/.test(noteGlioma), noteGlioma.slice(-200));
check("documento clinico (1p/19q e TERT GBM): ATRX e H3 integrati; nessun «senza fenotipo chiaro»",
  /ATRX non valutabile con il pannello/.test(docRiga("**1p/19q codelezione**")) && !/senza fenotipo chiaro/.test(docRiga("**1p/19q codelezione**"))
  && /H3 K27-altered e H3 G34-mutant non valutabili con il pannello/.test(docRiga("**TERT nei gliomi IDH-wild type**")), docRiga("**1p/19q codelezione**").slice(0, 200));

// Algoritmo di test IDH (WHO CNS5/EANO): l'età ≥55 non basta da sola per evitare il sequenziamento.
const ihcIdh = idhGlioma.ihc.note;
check("glioma IDH (IHC): esenzione dal sequenziamento solo con ≥55 anni + GBM classico + sede non mediana + ATRX conservato + nessun glioma precedente",
  /eccetto nei pazienti ≥55 anni con GBM istologicamente classico, sede non mediana, ATRX conservato e nessun precedente glioma di grado inferiore/.test(ihcIdh)
  && /sequenziare IDH1 \(codone 132\) e IDH2 \(codone 172\)/.test(ihcIdh), ihcIdh.slice(0, 200));
check("glioma IDH (IHC): infratentoriali con denominatore corretto (astrocitomi infratentoriali IDH-mutati, ~80% non-R132H), non «tutti i gliomi infratentoriali»",
  /negli astrocitomi infratentoriali IDH-mutati circa l'80% delle varianti è non-R132H/.test(ihcIdh) && !/NGS necessario per varianti non-R132H e IDH2/.test(ihcIdh), ihcIdh.slice(-160));
check("TERT GBM (scheda e documento): EGFR e +7/−10 negativi non escludono il GBM; nessuna sensibilità 59%/36% nella scheda operativa",
  /la negatività per amplificazione di EGFR e per \+7\/−10 non esclude il glioblastoma/.test(tertGbm.note) && !/59%|36%/.test(tertGbm.note)
  && /non esclude il glioblastoma/.test(docRiga("**TERT nei gliomi IDH-wild type**")), tertGbm.note.slice(-200));
check("documento clinico (IDH, riga ruolo diagnostico): algoritmo di sequenziamento con le cinque condizioni di esenzione",
  /eccetto nei pazienti ≥55 anni con GBM istologicamente classico, sede non mediana, ATRX conservato e nessun precedente glioma di grado inferiore/.test(docRiga("**IDH1/IDH2 — ruolo diagnostico primario**")), docRiga("**IDH1/IDH2 — ruolo diagnostico primario**").slice(0, 200));

check("documento clinico (CDKN2A negli astrocitomi): «necrosi e/o proliferazione microvascolare», nessuna «necrosi di coagulazione»",
  /anche in assenza di necrosi e\/o proliferazione microvascolare/.test(docRiga("**CDKN2A delezione omozigote negli astrocitomi**")) && !/coagulazione/.test(docRiga("**CDKN2A delezione omozigote negli astrocitomi**")));
const r81 = docRiga("**TERT nei gliomi IDH-wild type**");
check("documento clinico (TERT negli IDH-mutati): dato WHO distinto dall'interpretazione; TERT/ATRX «generalmente» esclusivi; 1p/19q non sostituito",
  /rare negli astrocitomi IDH-mutati e frequenti negli oligodendrogliomi IDH-mutati, 1p\/19q-codeleti, e nei glioblastomi IDH-wildtype \(WHO CNS5\)/.test(r81)
  && /generalmente mutualmente esclusive con le alterazioni di ATRX/.test(r81) && /interpretazione, non dato WHO/.test(r81) && /non sostituisce la dimostrazione della codelezione 1p\/19q/.test(r81), r81.slice(-260));
check("scheda 480 non modificata sul punto TERT negli IDH-mutati (resta solo GBM IDH-wildtype)",
  !/oligodendrogliom/i.test(tertGbm.note) && !/oligodendrogliom/i.test(tertGbm.referto_diag));

// Anaplastico (WHO Endocrine 2022): profilo molecolare, prognosi (associazioni), MMR ≠ MSI-H; TERT nella scheda 475.
check("TERT tiroide (scheda 475): istotipo include ATC; nota con TERT nell'ATC (30–75%, progressione, TP53)",
  /PTC \/ FTC \/ ATC/.test(tertTir.histotype) && /nel carcinoma anaplastico tiroideo, la mutazione del promotore TERT è un evento associato alla progressione anaplastica \(30–75%\), frequentemente accompagnato da alterazioni di TP53/i.test(tertTir.note), tertTir.note.slice(-200));
const rigaAtc = docRiga("**BRAF V600E nel carcinoma anaplastico");
check("documento clinico (ATC): frequenze RAS/BRAF/TP53/TERT/PIK3CA/PTEN/EIF1AX e prognosi come associazioni, non fattori indipendenti",
  /RAS \(10–50%\) e BRAF \(10–50%\)/.test(rigaAtc) && /TP53 \(40–80%\) e mutazioni del promotore TERT \(30–75%\)/.test(rigaAtc) && /PIK3CA \(5–25%\), PTEN \(10–25%\) ed EIF1AX \(5–15%\)/.test(rigaAtc)
  && /non di fattori prognostici indipendenti validati/.test(rigaAtc) && /Rilevanza prognostica e predittiva vanno tenute distinte/.test(rigaAtc), rigaAtc.slice(-300));
check("documento clinico (ATC): MMR ≠ MSI-H; nessun PD-L1",
  /non implica necessariamente deficit funzionale del sistema né instabilità microsatellitare/.test(rigaAtc) && /MSI-H è un biomarcatore potenzialmente predittivo/.test(rigaAtc) && !/PD-?L1/i.test(rigaAtc));

// PTC (WHO Endocrine 2022): IHC VE1 come alternativa (cut-off qualificato), fusioni NTRK/ALK, varianti follicolari.
check("BRAF tiroide (scheda 473): riga IHC VE1 «alternativa», ≥90% come criterio da letteratura (non WHO universale), VE1 negativa ≠ wild-type",
  brafTir.ihc && brafTir.ihc.type === "alternative" && /VE1/.test(brafTir.ihc.test) && /≥90% delle cellule tumorali secondo i criteri proposti in letteratura/.test(brafTir.ihc.note)
  && /conferma molecolare/.test(brafTir.ihc.note) && /VE1 negativa non equivale a BRAF wild-type/.test(brafTir.ihc.note), JSON.stringify(brafTir.ihc || {}).slice(0, 160));
check("RAS tiroide (scheda 471): variante follicolare infiltrativa BRAF-like ≠ invasiva incapsulata RAS-like; nessuna IHC RAS/RET/ALK/pan-TRK",
  /PTC follicolare infiltrativo presenta prevalentemente un profilo BRAF-like/.test(rasTir.note) && /invasivo incapsulato, descritto in una voce separata nella WHO 2022, presenta prevalentemente un profilo RAS-like/.test(rasTir.note)
  && !rasTir.ihc, rasTir.note.slice(-260));
const rFus = docRiga("**Fusioni nel PTC (NTRK, ALK, RET)**");
check("documento clinico (fusioni PTC): NTRK 3–5%, ALK senza frequenza WHO, sclerosante diffuso e solido/trabecolare, indicazione RNA-based marcata non-WHO",
  /NTRK1\/3 \(3–5%\)/.test(rFus) && /il WHO 2022 non riporta una frequenza per ALK/.test(rFus) && /sclerosante diffuso/.test(rFus) && /NCOA4::RET, CCDC6::RET ed ETV6::NTRK3/.test(rFus)
  && /non dato WHO\): un pannello DNA/.test(rFus) && /RNA-based/.test(rFus), rFus.slice(0, 200));

// Tracciabilità: last_review 2026-11 solo sulle schede verificate; revisione generale 03/2026 invariata, aggiornamento parziale 11/2026.
// ERBB2 CRC, NRG1 PDAC, BRAF e RET tiroide, IDH glioma passano a 2026-12 con la verifica regolatoria 12/2026: controllate nei gruppi dedicati.
const verificate = [["crc","BRAF"],["nsclc","NRG1"],["mammella","AKT1"],["tiroide","NRAS"],["tiroide","PPARG"],["tiroide","TERT"],["glioma","TERT"],["glioma","EGFR"],["glioma","CDKN2A"]];
const nonVerificate = [["pancreas","FGFR2"],["nsclc","RET"],["agnostico","RET"],["crc","KRAS"],["nsclc","EGFR"],["gist","KIT"]];
check("last_review 2026-11 sulle 9 schede verificate a novembre e non toccate a dicembre",
  verificate.every(([sc,g]) => entryDi(sc,g).last_review === "2026-11"), verificate.filter(([sc,g]) => entryDi(sc,g).last_review !== "2026-11").join(" | "));
check("last_review NON aggiornato sulle schede solo parzialmente o non verificate (FGFR2 iCCA, RET NSCLC, RET agnostico, KRAS/EGFR/KIT)",
  nonVerificate.every(([sc,g]) => entryDi(sc,g).last_review !== "2026-11"), nonVerificate.map(([sc,g]) => `${sc}/${g}=${entryDi(sc,g).last_review}`).join(" "));
check("DATA_REVIEWED resta 2026-03 (revisione generale); DATA_PARTIAL 2026-11; intestazione «rev. … · agg. parziale …»",
  /const DATA_REVIEWED="2026-03";/.test(SOURCE) && /const DATA_PARTIAL="2026-11";/.test(SOURCE) && /rev\. \$\{DATA_REVIEWED\} · agg\. parziale \$\{DATA_PARTIAL\}/.test(SOURCE));
const README = require("fs").readFileSync(require("path").join(__dirname, "..", "README.md"), "utf8");
check("README: changelog v2.0 senza dichiarare revisione completa; stato della revisione con revisione generale 03/2026 e aggiornamento parziale 11/2026",
  /### v2\.0 \(novembre 2026\)/.test(README) && /\*\*non\*\* una revisione completa del database/.test(README)
  && /Revisione generale: 03\/2026/.test(README) && /Aggiornamento parziale: 11\/2026/.test(README) && /versione del software\*\* \(v2\.0\) è distinta dallo stato della revisione scientifica/.test(README));

// Novità terapeutiche (FDA/EMA, 06/11/2026): stati regolatori separati; «non verificato» mai «non approvato»; last_review invariato.
const esr1 = entryDi("mammella", "ESR1"), her2L = SC.find(s => s.id === "nsclc").entries.find(e => e.genes.includes("ERBB2")), ros1 = entryDi("nsclc", "ROS1"), brafL = entryDi("nsclc", "BRAF");
check("ESR1: imlunestrant FDA 25/09/2025 ed EMA 09/01/2026; associazione con abemaciclib solo FDA 18/09/2026, EMA non reperito al 05/12/2026; AIFA (aggiornato con la verifica 12/2026)",
  /imlunestrant/.test(esr1.drug) && /FDA 25\/09\/2025, EMA \(autorizzazione 09\/01\/2026\)/.test(esr1.note) && /imlunestrant \+ abemaciclib: FDA 18\/09\/2026; stato EMA non reperito al 05\/12\/2026/.test(esr1.note)
  && !/non verificat/.test(esr1.note + esr1.referto) && /predittiva di risposta ai SERD orali \(elacestrant, imlunestrant, camizestrant\)/.test(esr1.referto) && !/non approvat/i.test(tutto(esr1)), esr1.note.slice(-260));
check("HER2 polmone: zongertinib (08/08/2025, estesa 26/02/2026) e sevabertinib (19/11/2025, estesa 09/09/2026) come FDA accelerata; EMA non reperito al 05/12/2026; badge FDA accel.",
  /zongertinib/.test(her2L.drug) && /sevabertinib/.test(her2L.drug) && /08\/08\/2025/.test(her2L.note) && /26\/02\/2026/.test(her2L.note) && /19\/11\/2025/.test(her2L.note) && /09\/09\/2026/.test(her2L.note) && !/senza il requisito/.test(her2L.note) && /non solo le inserzioni dell'esone 20/.test(her2L.note) && /non solo le inserzioni dell'esone 20/.test(her2L.note) && !/zongertinib|sevabertinib|FDA/.test(her2L.referto)
  && /Zongertinib e sevabertinib: stato EMA non reperito al 05\/12\/2026/.test(her2L.note) && evClass(tag(her2L, /accel/) || "") === "ev-FDAaccel" && /T-DXd: FDA, approvazione accelerata dell'11\/08\/2022/.test(her2L.note) && !/T-DXd approvato FDA\/EMA/.test(her2L.note), her2L.evidence);
check("ROS1 polmone: repotrectinib FDA 15/11/2023 ed EMA condizionata 13/01/2025; taletrectinib FDA 11/06/2025, EMA non reperito al 05/12/2026; indicazione NTRK EU distinta",
  /repotrectinib \/ taletrectinib/.test(ros1.drug) && /FDA 15\/11\/2023/.test(ros1.note) && /popolazione di efficacia inclusi pazienti già trattati/.test(ros1.note) && /condizionata dal 13\/01\/2025/.test(ros1.note) && /FDA 11\/06\/2025/.test(ros1.note)
  && /stato EMA non reperito al 05\/12\/2026 \(il principio attivo non compare nell'export EMA\)/.test(ros1.note) && /fusione NTRK \(non pertinente a ROS1\)/.test(ros1.note) && /\(crizotinib, entrectinib, repotrectinib, taletrectinib\)\.$/.test(ros1.referto) && !/stato EMA non verificato/.test(ros1.note + ros1.referto), ros1.note.slice(-220));
check("BRAF polmone: encorafenib+binimetinib autorizzato EMA (EPAR Braftovi/Mektovi), FDA non verificato; dabrafenib+trametinib invariato",
  /encorafenib \+ binimetinib \(EMA\)/.test(brafL.drug) && /stato FDA non verificato/.test(brafL.note) && /dabrafenib\+trametinib oppure encorafenib\+binimetinib \(EMA\)/.test(brafL.action) && !/nessuna restrizione di linea/.test(brafL.note) && /Dabrafenib \+ trametinib/.test(brafL.drug));
check("BRAF polmone resta a last_review 2026-03; HER2 polmone, ROS1 ed ESR1 passano a 2026-12 (verifica regolatoria 12/2026)",
  brafL.last_review === "2026-03" && ros1.last_review === "2026-12" && her2L.last_review === "2026-12" && esr1.last_review === "2026-12" && ![esr1, her2L, ros1, brafL].some(e => /non approvat/i.test(tutto(e))), [esr1, her2L, ros1, brafL].map(e => e.last_review).join(" "));

check("descrizioni dei geni (ROS1, ESR1, ERBB2, BRAF) e documento clinico allineati alle novità terapeutiche",
  /repotrectinib, taletrectinib/.test(GENE_DESC.ROS1) && /imlunestrant/.test(GENE_DESC.ESR1) && /zongertinib\/sevabertinib/.test(GENE_DESC.ERBB2) && /encorafenib\+binimetinib \(EMA\)/.test(GENE_DESC.BRAF)
  && /repotrectinib o taletrectinib/.test(docRiga("**ROS1**")) && /elacestrant e a imlunestrant/.test(docRiga("**ESR1**")), GENE_DESC.ROS1);

// Polmone, lotto 1 (EPAR EMA; registro FDA delle approvazioni accelerate in corso, 06/11/2026).
const metL = entryDi("nsclc", "MET"), krasL = entryDi("nsclc", "KRAS");
check("MET polmone: EMA limitata a dopo immunoterapia e/o chemioterapia a base di platino (tepotinib e capmatinib); FDA ordinaria (accelerata poi convertita); badge invariato",
  /EMA: tepotinib e capmatinib indicati nel NSCLC avanzato con MET exon 14 skipping, nei pazienti che necessitano di terapia sistemica dopo precedente immunoterapia e\/o chemioterapia a base di platino/.test(metL.note)
  && !/Indicazione FDA da verificare separatamente/.test(metL.note) && /capmatinib: accelerata 06\/05\/2020, convertita 10\/08\/2022; tepotinib: accelerata 03\/02\/2021, convertita 15\/02\/2024/.test(metL.note) && /FDA · EMA · NCCN Cat 1/.test(metL.evidence) && metL.last_review === "2026-12", metL.note.slice(-260));
check("KRAS G12C polmone: EMA condizionata (06/01/2022, 05/01/2024) dopo ≥1 terapia; FDA accelerata (28/05/2021, 12/12/2022) in corso; badge invariato; last_review invariato",
  /sotorasib \(06\/01\/2022\) e adagrasib \(05\/01\/2024\) autorizzati con procedura condizionata/.test(krasL.note) && /sotorasib \(28\/05\/2021\) e adagrasib \(12\/12\/2022\) con approvazione accelerata/.test(krasL.note)
  && /FDA · EMA/.test(krasL.evidence) && krasL.last_review === "2026-03" && !/non approvat/i.test(tutto(krasL)), krasL.note.slice(-300));
check("T-DXd HER2 polmone: FDA accelerata 11/08/2022 dopo terapia sistemica; EMA condizionata dopo platino ± immunoterapia; badge FDA · EMA conservato",
  /EMA: autorizzazione condizionata nel NSCLC avanzato HER2-mutato dopo chemioterapia a base di platino, con o senza immunoterapia/.test(her2L.note) && /^FDA · EMA/.test(her2L.evidence), her2L.evidence);

// Polmone, chiusura lotto: EGFR (amivantamab+lazertinib, osimertinib+chemio), ALK adiuvante, ROS1 entrectinib.
const egfrL = entryDi("nsclc", "EGFR"), alkL = entryDi("nsclc", "ALK");
check("EGFR polmone: amivantamab+lazertinib e osimertinib+platino/pemetrexed distinti per linea e biomarcatore; FDA separata; badge invariato; last_review invariato",
  /amivantamab \+ lazertinib \(I linea\)/.test(egfrL.drug) && /osimertinib in monoterapia per le mutazioni attivanti di EGFR; osimertinib con pemetrexed e chemioterapia a base di platino per esone 19 del\/L858R \(EPAR Tagrisso\)/.test(egfrL.note) && !/osimertinib in monoterapia o con carboplatino/.test(egfrL.note) && /Rybrevant autorizzato 09\/12\/2021, Lazcluze 20\/01\/2025/.test(egfrL.note)
  && /dopo fallimento di un TKI EGFR: amivantamab \+ carboplatino\/pemetrexed/.test(egfrL.note) && /inserzioni esone 20/.test(egfrL.note) && /approvato il 19\/08\/2024/.test(egfrL.note)
  && /stato FDA di osimertinib \+ chemioterapia e delle indicazioni per esone 20 non verificato/.test(egfrL.note) && /^FDA I linea · EMA · NCCN Cat 1 · AIOM$/.test(egfrL.evidence) && egfrL.last_review === "2026-03", egfrL.note.slice(-300));
check("ALK polmone: alectinib adiuvante EMA (alto rischio, RCP 5.1) e FDA 18/04/2024 con stadio della popolazione ALINA; I linea invariata",
  /Alectinib adiuvante: EMA, dopo resezione completa in pazienti ALK-positivi ad alto rischio di recidiva/.test(alkL.note) && /FDA 18\/04\/2024/.test(alkL.note) && /stadio IB, tumori ≥4 cm, fino a IIIA, AJCC 7ª ed\./.test(alkL.note)
  && /alectinib, brigatinib, lorlatinib/.test(alkL.referto) && alkL.last_review === "2026-03", alkL.note.slice(-260));
check("ROS1 polmone: entrectinib EMA (condizionata) solo se non pretrattato con inibitori ROS1",
  /Entrectinib \(EMA, autorizzazione condizionata\): ROS1-positivo avanzato solo se non precedentemente trattato con inibitori ROS1/.test(ros1.note), ros1.note.slice(0, 260));

check("documento clinico (EGFR, ALK, ROS1, MET): allineato alle schede (amivantamab+lazertinib, esone 20; alectinib adiuvante; entrectinib non pretrattato; MET conversione FDA)",
  /amivantamab \+ lazertinib/.test(docRiga("**EGFR**")) && /esone 20/.test(docRiga("**EGFR**")) && /alectinib adiuvante/i.test(docRiga("**ALK**")) && /non precedentemente trattato con inibitori ROS1/.test(docRiga("**ROS1**"))
  && /convertit/.test(docRiga("**MET exon 14 skipping**")), docRiga("**EGFR**").slice(-220));

// 5. Pralsetinib: autorizzazione EU ritirata il 24/10/2024.
for (const [scId, nome] of [["nsclc", "NSCLC"], ["tiroide", "tiroide"]]) {
  const e = entryDi(scId, "RET");
  // ogni campo che nomina pralsetinib deve riportare anche il ritiro dell'AIC EU
  const campi = ["drug", "note", "action", "referto", "referto_diag", "referto_pred"].filter(k => /pralsetinib/i.test(e[k] || ""));
  const senza = campi.filter(k => !/24\/10\/2024/.test(e[k]));
  check(`RET ${nome}: ogni campo che cita pralsetinib riporta il ritiro dell'AIC EU (24/10/2024)`,
    campi.length > 0 && senza.length === 0, `campi: ${campi.join(", ")}; senza ritiro: ${senza.join(", ") || "nessuno"}`);
}
check("RET: la descrizione sintetica del gene riporta il ritiro EU di pralsetinib",
  /pralsetinib[^.]*24\/10\/2024/.test(GENE_DESC.RET), GENE_DESC.RET);
check("documento clinico (RET MTC): pralsetinib con ritiro EU del 24/10/2024",
  /pralsetinib \(per pralsetinib l'autorizzazione EU è stata ritirata il 24\/10\/2024\)/.test(docRiga("**RET nel carcinoma midollare")));
check("RET agnostico: selpercatinib resta l'unico farmaco (EMA agnostico verificato)",
  entryDi("agnostico", "RET").drug === "Selpercatinib" && /EMA/.test(entryDi("agnostico", "RET").evidence));

// 6. AKT1: capivasertib autorizzato anche in EU.
const akt1 = entryDi("mammella", "AKT1");
check("AKT1: badge FDA e EMA; nota con indicazione EU PIK3CA/AKT1/PTEN",
  evClass(tag(akt1, /^FDA/) || "") === "ev-FDA" && evClass(tag(akt1, /^EMA/) || "") === "ev-EMA" && /PIK3CA\/AKT1\/PTEN/.test(akt1.note) && /EU/.test(akt1.note) && /dopo ricorrenza o progressione su terapia endocrina/.test(akt1.note), akt1.evidence);

/* ─────────────────────────────────────────────────────────────── */
group("Ricerca per diagnosi: la copertura si calcola dal pannello, l'assenza non si confonde con il 'no'");

const ids = q => cercaDiagnosi(q).map(d => d.id);
const esitoDi = id => esitoDiagnosi(DIAGNOSI.find(d => d.id === id)).esito;

// esito "no": DFSP, fusione definente con nessun partner nel pannello
check("'dermatofibrosarcoma' trova il DFSP", ids("dermatofibrosarcoma").includes("dfsp"), ids("dermatofibrosarcoma").join(","));
check("'DFSP' (sigla, maiuscole) trova il DFSP", ids("DFSP").includes("dfsp"));
check("diagnosi scritta per esteso con contesto trova il DFSP", ids("Dermatofibrosarcoma protuberans della cute del dorso").includes("dfsp"));
check("DFSP: COL1A1::PDGFB non coperta, esito 'no'", esitoDi("dfsp") === "no" && coperturaAlterazione(DIAGNOSI.find(d => d.id === "dfsp").alterazioni[0]) === "non_coperta");

// esito "si": GIST convenzionale (KIT/PDGFRA coperti); SDH-deficiente è voce separata (WHO STB6 2026)
const gist = esitoDiagnosi(DIAGNOSI.find(d => d.id === "gist"));
check("GIST: esito 'si', KIT e PDGFRA rilevati, nessuna riga SDH", gist.esito === "si" && gist.coperte === 2 && gist.totale === 2, JSON.stringify(gist));
const gsdh = DIAGNOSI.find(d => d.id === "gist_sdh");
check("GIST SDH-deficiente: voce separata, esito 'no' (geni SDH fuori pannello), fonte STB6", !!gsdh && esitoDiagnosi(gsdh).esito === "no" && /6ª ed\. \(2026\)/.test(gsdh.fonte));
check("'GIST SDH-deficiente' apre solo la voce SDH; 'gist' da solo propone entrambe", ids("GIST SDH-deficiente").join(",") === "gist_sdh" && ids("gist").join(",") === "gist,gist_sdh", ids("gist").join(","));
check("NTRK rinominata in alterazioni di chinasi, NTRK dichiarato esempio non esaustivo", (n => /alterazioni di chinasi/.test(n.label) && /NON esaustivo/.test(n.avviso) && ids("neoplasia a cellule fusate con alterazioni di chinasi").includes("ntrk_spindle"))(DIAGNOSI.find(d => d.id === "ntrk_spindle")));
check("'tumore cartilagineo atipico' apre il condrosarcoma convenzionale centrale; la forma periferica no", ids("tumore cartilagineo atipico").join(",") === "condrosarcoma" && !ids("tumore cartilagineo atipico periferico").includes("condrosarcoma"));
check("verify r5: GIST SDH-deficiente senza link allo scenario GIST (KIT/PDGFRA) e trovata col nome WHO esteso", !DIAGNOSI.find(d => d.id === "gist_sdh").scenario && ids("SDH-deficient gastrointestinal stromal tumor").join(",") === "gist_sdh" && ids("tumore stromale gastrointestinale SDH-deficiente").join(",") === "gist_sdh", ids("tumore stromale gastrointestinale SDH-deficiente").join(","));
check("verify r5: condrosarcoma, avviso distingue tumore cartilagineo atipico (appendicolare) da grado 1 (assiale)", /appendicolare/.test(DIAGNOSI.find(d => d.id === "condrosarcoma").avviso) && /assiale/.test(DIAGNOSI.find(d => d.id === "condrosarcoma").avviso));
check("verify r6: NTRK, l'esito è dichiarato valido solo per le fusioni NTRK elencate", /vale SOLO per le fusioni NTRK elencate/.test(DIAGNOSI.find(d => d.id === "ntrk_spindle").avviso));
check("verify r6: 'tumore stromale gastrointestinale con deficit SDH' → solo GIST SDH-deficiente", ids("tumore stromale gastrointestinale con deficit SDH").join(",") === "gist_sdh", ids("tumore stromale gastrointestinale con deficit SDH").join(","));
for (const q of ["GIST SDH-competente", "GIST SDH-intatto", "GIST SDHB conservato"]) check(`verify r7: '${q}' apre il GIST convenzionale`, ids(q).join(",") === "gist", ids(q).join(","));
for (const q of ["GIST SDH-deficient", "gist sdh carente", "GIST con deficit di SDH", "tumore stromale gastrointestinale con deficit di SDH", "GIST con carenza di SDH"]) check(`verify r7: '${q}' → solo GIST SDH-deficiente`, ids(q).join(",") === "gist_sdh", ids(q).join(","));
check("verify r8: nessuna formula di deficit/carenza/perdita SDH apre il GIST convenzionale", ["GIST con carenza di SDH", "GIST con perdita di SDH", "GIST con deficit SDH"].every(q => !ids(q).includes("gist")));
check("verify r7: forma singolare 'alterazione di chinasi' trovata", ids("neoplasia a cellule fusate con alterazione di chinasi").includes("ntrk_spindle"));
// entità distinte con nome simile ai sarcomi in elenco: non devono aprire la scheda sbagliata
for (const [q, id] of [["sarcoma simil-Ewing", "ewing"], ["Ewing-like sarcoma", "ewing"], ["sarcoma CIC-riarrangiato Ewing-like", "ewing"],
  ["sarcoma a cellule chiare del rene", "cellule_chiare"], ["clear cell sarcoma of kidney", "cellule_chiare"], ["liposarcoma mixoide pleomorfo", "lps_mixoide"]])
  check(`'${q}' NON apre la scheda ${id}`, !ids(q).includes(id), ids(q).join(","));
check("Ewing, sarcoma a cellule chiare e liposarcoma mixoide restano trovabili", ids("sarcoma di Ewing").includes("ewing") && ids("sarcoma a cellule chiare").includes("cellule_chiare") && ids("liposarcoma mixoide").includes("lps_mixoide"));
check("WHO 2026: 'nefroma mesoblastico congenito cellulare' apre il fibrosarcoma infantile; classico e misto no", ids("nefroma mesoblastico congenito cellulare").join(",") === "fibrosarcoma_infantile" && !ids("nefroma mesoblastico congenito classico").length && !ids("nefroma mesoblastico congenito misto").length);
check("fibrosarcoma infantile: avviso che la scheda non vale per il nefroma classico/misto", /NON vale per il tipo classico/.test(DIAGNOSI.find(d => d.id === "fibrosarcoma_infantile").avviso || ""));
check("PEComa e pilocitico: esito sì ma avviso che l'alterazione principale NON è rilevata", ["pecoma", "pilocitico"].every(id => esitoDiagnosi(DIAGNOSI.find(d => d.id === id)).esito === "si" && /alterazione principale.*NON (è rilevata|sono rilevate)/.test(DIAGNOSI.find(d => d.id === id).avviso || "")));
check("Spitz: nessuna nota sul guadagno 11p (tolta da Filippo)", !/11p/.test(JSON.stringify(DIAGNOSI.find(d => d.id === "spitz"))));
check("tutte le voci validate: nessuna voce in bozza", DIAGNOSI.every(d => d.stato === undefined), DIAGNOSI.filter(d => d.stato).map(d => d.id).join(","));

// WD/DD: CDK4 e' nel pannello solo come SNV, ma l'amplificazione NON e' analizzata
const lps = esitoDiagnosi(DIAGNOSI.find(d => d.id === "lps_wd_dd"));
check("liposarcoma WD/DD: esito 'no' con avviso sulla classe CDK4", lps.esito === "no" && lps.copertura.join() === "non_coperta,parziale", JSON.stringify(lps));
check("liposarcoma WD/DD: 'ALT' isolato non riconosciuto (sigla ambigua)", !ids("ALT").includes("lps_wd_dd"));
check("liposarcoma WD/DD: avviso esplicito che nessuna amplificazione e' analizzata", /nessuna amplificazione MDM2 o CDK4/i.test(DIAGNOSI.find(d => d.id === "lps_wd_dd").avviso || ""));

// classi mai coperte
check("classe 'del' (SMARCB1) mai coperta", coperturaAlterazione({ geni: ["SMARCB1"], classe: "del" }) === "non_coperta");
check("MSI coperto come classe", coperturaAlterazione({ geni: ["MSI"], classe: "msi" }) === "coperta");

// accenti e sigle corte
check("accenti ignorati: 'adenoido-cìstico' trova il carcinoma adenoido-cistico", ids("adenoido-cìstico").includes("adenoidocistico"));
check("sigla corta non pesca dentro altre parole ('istmica' non trova il TMI)", !ids("istmica").includes("tmi"));
check("diagnosi non in elenco → lista vuota (non un esito 'no')", ids("carcinoma a cellule di Merkel").length === 0);
check("query troppo corta → nessun risultato", ids("li").length === 0);

// integrità dati: ogni voce ha fonte, alterazioni con classe valida; stato assente (validata) o "bozza"
const CLASSI = ["snv", "fusions", "cnv", "msi", "del", "altro"];
const difettose = DIAGNOSI.filter(d => !d.fonte || (d.stato!==undefined && d.stato!=="bozza") || !d.alterazioni.length || d.alterazioni.some(a => !CLASSI.includes(a.classe) || !a.geni.length || !a.ruolo));
check("ogni diagnosi ha fonte, stato assente o «bozza» e alterazioni con classe/geni/ruolo validi", difettose.length === 0, difettose.map(d => d.id).join(", "));
check("ogni scenario collegato esiste", DIAGNOSI.every(d => !d.scenario || SC.some(s => s.id === d.scenario)));
check("id diagnosi univoci", new Set(DIAGNOSI.map(d => d.id)).size === DIAGNOSI.length);
check("nessun farmaco nella tabella diagnosi (la terapia resta nelle schede revisionate)",
  !/imatinib|larotrectinib|entrectinib|crizotinib|olaparib|erdafitinib|sirolimus|dabrafenib/i.test(JSON.stringify(DIAGNOSI)));
// round 1 verify-agent: entità distinte con nome simile non devono fondersi
for (const [q, id] of [["tumore a cellule della granulosa giovanile", "granulosa_adulto"], ["condrosarcoma periferico", "condrosarcoma"],
  ["condrosarcoma mesenchimale", "condrosarcoma"], ["condrosarcoma mixoide extrascheletrico", "condrosarcoma"]])
  check(`'${q}' NON restituisce la scheda ${id}`, !ids(q).includes(id), ids(q).join(","));
// validazione Filippo (endometrio): istotipi non endometrioidi aprono la scheda, senza confondersi con l'ovaio
for (const q of ["carcinoma sieroso dell'endometrio", "carcinoma sieroso di alto grado dell endometrio", "carcinosarcoma uterino", "carcinoma a cellule chiare dell endometrio"])
  check(`'${q}' → solo endometrio`, ids(q).join(",") === "endometrio", ids(q).join(","));
check("'carcinoma sieroso di alto grado' (senza sede) → HGSC", ids("carcinoma sieroso di alto grado").includes("hgsc"));
for (const q of ["carcinoma sieroso tubarico", "carcinoma sieroso peritoneale"]) check(`'${q}' → HGSC`, ids(q).join(",") === "hgsc", ids(q).join(","));
check("'carcinoma sieroso tubarico di basso grado' non apre HGSC", !ids("carcinoma sieroso tubarico di basso grado").includes("hgsc"));
check("'sarcoma a cellule chiare' non apre l'endometrio", !ids("sarcoma a cellule chiare").includes("endometrio"));
check("endometrio: fonte cita FIGO 2023 per l'ordine dei classificatori", /FIGO 2023/.test(DIAGNOSI.find(d => d.id === "endometrio").fonte));
check("voci validate (senza bozza): GIST, desmoide, endometrio, HGSC, LGSC, uroteliale, prostata, granulosa adulto, mucoepidermoide, adenoidocistico, secretorio, DFSP, GIST SDH-deficiente, 8 sarcomi a esito no, TMI, fibrosarcoma infantile, alterazioni di chinasi, LPS WD/DD, PEComa, condrosarcoma, pilocitico, Spitz", ["gist", "desmoide", "endometrio", "hgsc", "lgsc", "uroteliale", "prostata", "granulosa_adulto", "mucoepidermoide", "adenoidocistico", "secretorio", "dfsp", "gist_sdh", "sinoviale", "ewing", "rms_alveolare", "lps_mixoide", "cellule_chiare", "asps", "sft", "epitelioide", "tmi", "fibrosarcoma_infantile", "ntrk_spindle", "lps_wd_dd", "pecoma", "condrosarcoma", "pilocitico", "spitz"].every(id => DIAGNOSI.find(d => d.id === id).stato === undefined));
check("prostata: solo BRCA1/BRCA2 (no ATM, no AR), esito no, nessuna fonte regolatoria segnaposto", (p => p.alterazioni.length === 1 && p.alterazioni[0].geni.join() === "BRCA1,BRCA2" && esitoDiagnosi(p).esito === "no" && !/REG|regolatoria|PARP/i.test(JSON.stringify(p)))(DIAGNOSI.find(d => d.id === "prostata")));
check("uroteliale: solo FGFR3 (mutazione e fusione), nessun FGFR2, nessuna fonte regolatoria segnaposto", (u => u.alterazioni.every(a => a.geni.join() === "FGFR3") && !/REG|regolatoria|inibitori/i.test(JSON.stringify(u)))(DIAGNOSI.find(d => d.id === "uroteliale")));
check("'carcinoma vescicale' non apre l'uroteliale (la vescica include istotipi non uroteliali)", !ids("carcinoma vescicale").includes("uroteliale"));
check("HGSC: nessuna fonte regolatoria segnaposto né menzione PARP", !/REG|regolatoria|PARP/i.test(JSON.stringify(DIAGNOSI.find(d => d.id === "hgsc"))));
check("'carcinoma sieroso di alto grado' senza sede apre HGSC ed endometrio (scelta di Filippo: tenere)", ids("carcinoma sieroso di alto grado").join(",") === "endometrio,hgsc", ids("carcinoma sieroso di alto grado").join(","));
check("'tumore a cellule della granulosa' (generico) trova la scheda adulto, etichettata come tale", ids("tumore a cellule della granulosa").includes("granulosa_adulto"));
check("Spitz: scheda di famiglia, senza attribuzione del grado", /Scheda di famiglia.*NON distinguono nevo, melanocitoma e melanoma/.test(DIAGNOSI.find(d => d.id === "spitz").avviso || ""));
check("TMI: le tre fusioni sono presentate come esempi", /non è esaustiva/.test(DIAGNOSI.find(d => d.id === "tmi").avviso || ""));
check("WHO 2026: NTRK nel gruppo più ampio delle neoplasie con alterazioni di chinasi", /WHO 2026/.test(DIAGNOSI.find(d => d.id === "ntrk_spindle").avviso || "") && /42839882/.test(DIAGNOSI.find(d => d.id === "ntrk_spindle").fonte));
check("WHO 2026: la scheda NTRK non esclude più RAF/RET dal gruppo", !/RAF1, BRAF o RET.*NON rientrano/.test(DIAGNOSI.find(d => d.id === "ntrk_spindle").avviso || ""));
check("condrosarcoma generico: avviso che serve definire il sottotipo", /definirne il sottotipo/.test(DIAGNOSI.find(d => d.id === "condrosarcoma").avviso || ""));
check("glioma: KIAA1549-BRAF è frequente ma non esclusiva, e fuori pannello", /frequente ma non esclusiva/.test(SOURCE) && !/patognomonica dell'astrocitoma pilocitico/.test(SOURCE));
check("neoplasia NTRK: nessuna riga RAF1/BRAF tra le alterazioni dell'entità",
  !DIAGNOSI.find(d => d.id === "ntrk_spindle").alterazioni.some(a => a.geni.includes("RAF1") || a.geni.includes("BRAF")));
// alternative nella stessa riga: fuori dalle fusioni (dove i partner sono per forza misti)
// tutti i geni di una riga devono avere la stessa copertura, altrimenti la riga va divisa
const miste = [];
DIAGNOSI.forEach(d => d.alterazioni.forEach(a => {
  if (a.classe === "fusions") return;
  const c = new Set(a.geni.map(g => coperturaAlterazione({ geni: [g], classe: a.classe })));
  if (c.size > 1) miste.push(`${d.id}: ${a.alt}`);
}));
check("nessuna riga non-fusione mescola geni coperti e non coperti", miste.length === 0, miste.join("; "));
check("UI: le fusioni coperte dichiarano la dipendenza dal disegno del kit nella riga", /coperta_fus:"◐ gene nel pannello fusioni/.test(SOURCE));
check("UI: i geni cliccabili sono <button> con data-gene (niente stringhe JS interpolate)", /data-gene="\$\{esc\(g\)\}" onclick="openGenePanel\(this\.dataset\.gene\)"/.test(SOURCE));
// round 2 verify-agent
check("solo fusioni coperte (TMI) → esito 'fusione', non 'si'", esitoDi("tmi") === "fusione" && esitoDi("fibrosarcoma_infantile") === "fusione");
const sec = esitoDiagnosi(DIAGNOSI.find(d => d.id === "secretorio"));
check("le fusioni non entrano nel conteggio delle alterazioni analizzate", sec.coperte === 0 && sec.fusioni === 4, JSON.stringify(sec));
check("granulosa: avviso che la scheda vale solo per il tipo adulto", /solo per il tipo ADULTO/.test(DIAGNOSI.find(d => d.id === "granulosa_adulto").avviso || ""));
check("endometrio: avviso sulla gerarchia POLE → dMMR → p53", /POLE patogenetico → dMMR\/MSI → p53/.test(DIAGNOSI.find(d => d.id === "endometrio").avviso || ""));
check("frammento interno di parola non trova diagnosi ('arcoma')", ids("arcoma").length === 0, ids("arcoma").join(","));
check("inizio di parola sì ('sarcoma sinov')", ids("sarcoma sinov").includes("sinoviale"));
check("UI: nessuna riga dichiara 'rilevata' per la sola presenza del gene", !/coperta:"✓ rilevata/.test(SOURCE));
// round 3 verify-agent
check("'condrosarcoma dedifferenziato' (entità distinta) NON restituisce la scheda del convenzionale centrale", !ids("condrosarcoma dedifferenziato").includes("condrosarcoma"));
check("'condrosarcoma periostale' NON restituisce la scheda del convenzionale centrale", !ids("condrosarcoma periostale").includes("condrosarcoma"));
check("'carcinoma secretorio della tiroide' NON restituisce la scheda mammella/salivari", !ids("carcinoma secretorio della tiroide").includes("secretorio"));
check("GIST: fonte WHO Digestive System", /Digestive System/.test(DIAGNOSI.find(d => d.id === "gist").fonte));
check("UI: con più corrispondenze si chiede di scegliere l'entità", /diagnosi in elenco corrispondono al testo: scegliere quella corretta/.test(SOURCE));
check("UI: la ricerca per diagnosi è collegata a render() e il messaggio di assenza è esplicito",
  /cercaDiagnosi\(_q\)/.test(SOURCE) && /L\\'assenza dall\\'elenco non significa/.test(SOURCE));


/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, blocco NSCLC (verifica_fonti_2026-12.md)");

// Spec: istruzioni di Filippo del 05/12/2026 + EPAR EMA ed export EMA letti il 05/12/2026.
// MET: per l'amplificazione nessuna indicazione EMA reperita; tepotinib/capmatinib solo METex14; l'istotipo resta un'etichetta pulita.
const met12 = entryDi("nsclc", "MET"), her12 = entryDi("nsclc", "ERBB2");
const NEG = /non approvat|non autorizzat|\bassente\b/i;
check("MET polmone: istotipo pulito «NSCLC (amplificazione)», senza stato regolatorio nell'etichetta",
  met12.histotype === "Adenocarcinoma polmonare (ex14 skip) / NSCLC (amplificazione)" && !/EMA|FDA|reperit/.test(met12.histotype), met12.histotype);
check("MET polmone: amplificazione senza indicazione EMA reperita (note, action; il referto non contiene stato regolatorio, regola del 05/12/2026); TKI MET solo per METex14",
  /Amplificazione di MET: farmaco con indicazione EMA non reperito al 05\/12\/2026; tepotinib e capmatinib sono indicati solo per METex14/.test(met12.note)
  && /MET amplificazione → indicazione EMA non reperita al 05\/12\/2026, valutare in MDT\/trial/.test(met12.action) && /MET ex14 skip → TKI MET \(EMA: dopo immunoterapia e\/o platino\)/.test(met12.action)
  && met12.referto === "Identificata alterazione di {GENI}. MET exon 14 skipping: predittiva di risposta a tepotinib/capmatinib. Amplificazione di MET: significato predittivo da valutare in sede multidisciplinare."
  && met12.drug === "Tepotinib / capmatinib" && !NEG.test(tutto(met12)) && !/nessun[ao]? (farmaco|indicazione)[^.;]*reperit/.test(tutto(met12)), met12.action);
check("ERBB2 polmone: istotipo «mutazioni attivanti HER2/ERBB2», non più limitato alle inserzioni dell'esone 20",
  her12.histotype === "Adenocarcinoma polmonare (mutazioni attivanti HER2/ERBB2, in prevalenza inserzioni dell'esone 20)" && !/exon 20 insertion/.test(her12.histotype), her12.histotype);
check("ERBB2 polmone: T-DXd per mutazione attivante dopo platino ± IO (EMA); TKI HER2 solo FDA; EMA e AIFA «non reperito», mai stato negativo",
  /HER2 mutazione attivante → T-DXd \(EMA: dopo chemioterapia a base di platino ± immunoterapia\)/.test(her12.action) && /zongertinib\/sevabertinib \(solo FDA\)/.test(her12.action)
  && /\(es\. inserzione dell'esone 20\)/.test(her12.referto) && /È predittiva di risposta a trastuzumab deruxtecan \(T-DXd\)\.$/.test(her12.referto)
  && /T-DXd nel NSCLC: rimborsabilità AIFA non reperita al 05\/12\/2026/.test(her12.note) && !/non verificat/.test(her12.note + her12.referto) && !NEG.test(tutto(her12)), her12.action);
check("MET ed ERBB2 polmone: classificazione invariata (tipo, ruolo, priorità, farmaci, badge)",
  JSON.stringify(met12.type) === '["snv","cnv"]' && met12.prio === "T" && met12.role === "predittivo" && /^FDA · EMA · NCCN Cat 1$/.test(met12.evidence)
  && JSON.stringify(her12.type) === '["snv","cnv"]' && her12.prio === "T" && her12.role === "predittivo" && her12.evidence === "FDA · EMA · FDA accel. (TKI HER2 TKD)"
  && /^T-DXd \(trastuzumab deruxtecan\) \/ zongertinib \/ sevabertinib/.test(her12.drug), `${met12.evidence} | ${her12.evidence}`);
check("GENE_DESC.MET allineato alla card: amplificazione high-level con indicazione EMA non reperita al 05/12/2026, valutare in MDT/trial; non più «targetabile»",
  /Amplificazione high-level: indicazione EMA non reperita al 05\/12\/2026; valutare in MDT\/trial/.test(GENE_DESC.MET) && !/targetabile/.test(GENE_DESC.MET) && /Exon 14 skipping = target approvato \(tepotinib, capmatinib\)/.test(GENE_DESC.MET) && !NEG.test(GENE_DESC.MET), GENE_DESC.MET);
check("GENE_DESC.ERBB2 allineato alla card: mutazioni attivanti (in prevalenza inserzioni dell'esone 20) → T-DXd; TKI HER2 invariati",
  /Mutazioni attivanti \(in prevalenza inserzioni dell'esone 20\) → T-DXd/.test(GENE_DESC.ERBB2) && !/Mutazioni attivanti esone 20 → T-DXd/.test(GENE_DESC.ERBB2) && /zongertinib\/sevabertinib \(FDA\)/.test(GENE_DESC.ERBB2), GENE_DESC.ERBB2);
const nsclcAltre = ["EGFR", "ALK", "ROS1", "KRAS", "BRAF", "RET", "NRG1"].map(g => entryDi("nsclc", g));
const lrAttesi = { EGFR: "2026-03", ALK: "2026-03", ROS1: "2026-12", KRAS: "2026-03", BRAF: "2026-03", RET: "2026-03", NRG1: "2026-11" }; // valori prima del giro 12/2026
check("last_review 2026-12 su MET, ERBB2 e ROS1 polmone (ROS1: formulazione taletrectinib, OK di Filippo 05/12/2026); le altre schede NSCLC mantengono il last_review precedente",
  met12.last_review === "2026-12" && her12.last_review === "2026-12" && nsclcAltre.every(e => e.last_review === lrAttesi[e.genes[0]]), nsclcAltre.map(e => `${e.genes[0]}:${e.last_review}`).join(" "));

/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, blocco CRC (verifica_fonti_2026-12.md)");

// Spec: istruzioni di Filippo del 05/12/2026 (P1, P2, card 441) + export EMA del 05/12/2026, determine in GU, CSV registri e L. 648/96.
const poleC = entryDi("crc", "POLE"), her2C = entryDi("crc", "ERBB2"), msiC = entryDi("crc", "BAT25");
const poleAg = SC.find(s => s.id === "agnostico").entries.find(e => e.genes.includes("POLE"));
check("POLE CRC (P1): indicazione EMA basata su POLE/TMB «non reperita al 05/12/2026» in note e action; IO da discutere in MDT; mai stato negativo",
  /Pembrolizumab\/nivolumab: indicazione EMA basata su POLE o TMB non reperita al 05\/12\/2026 \(nel CRC le indicazioni EMA sono per MSI-H\/dMMR\)\./.test(poleC.note)
  && poleC.action === "POLE mut patogenetica (dominio esonucleasico) → TMB-ultra-high → discutere IO in MDT (indicazione EMA non reperita al 05/12/2026)"
  && /Le VUS non devono essere refertate come ultramutatore/.test(poleC.note) && !NEG.test(tutto(poleC)), poleC.action);
check("ERBB2 CRC (P2): tucatinib nel CRC con indicazione EMA non reperita al 05/12/2026 (EPAR Tukysa solo mammella); resto della nota invariato",
  /IHC prima \(FISH se 2\+\)\. Tucatinib nel CRC: indicazione EMA non reperita al 05\/12\/2026 \(EPAR Tukysa: solo carcinoma mammario\)\.$/.test(her2C.note)
  && /^Tucatinib\+trastuzumab: opzione preferenziale FDA\./.test(her2C.note) && !NEG.test(tutto(her2C)), her2C.note);
check("MSI CRC (441): nivolumab + ipilimumab con linea, stato EMA e AIFA e fonti (EPAR, determine, GU)",
  /nivolumab \+ ipilimumab \(I linea del CRC non resecabile o metastatico; mCRC dopo chemioterapia di associazione a base di fluoropirimidina\)/.test(msiC.drug) && /^Pembrolizumab \(I linea MSI-H\)/.test(msiC.drug)
  && /EMA, I linea del CRC non resecabile o metastatico e mCRC dopo chemioterapia di associazione a base di fluoropirimidina \(EPAR Opdivo: https:\/\/www\.ema\.europa\.eu\/en\/medicines\/human\/EPAR\/opdivo · EPAR Yervoy: https:\/\/www\.ema\.europa\.eu\/en\/medicines\/human\/EPAR\/yervoy\)/.test(msiC.note)
  && /AIFA, dopo fluoropirimidina: classe H, Det\. 772\/2022 e 774\/2022 \(GU SG n\. 256 del 02\/11\/2022: https:/.test(msiC.note)
  && /AIFA, I linea: classe H per entrambi, Det\. Pres\. 521\/2026 \(Opdivo: https:\/\/www\.aifa\.gov\.it\/documents\/20142\/847786\/Determina_Pres-521-2026_OPDIVO\.pdf\) e 530\/2026 \(Yervoy: https:\/\/www\.aifa\.gov\.it\/documents\/20142\/847786\/Determina_Pres-530-2026_YERVOY\.pdf\), avviso in GU SG n\. 97 del 28\/04\/2026 \(https:\/\/www\.gazzettaufficiale\.it\/eli\/gu\/2026\/04\/28\/97\/sg\/pdf\), registri attivi dal 29\/04\/2026 \(elenco registri al 19\/11\/2026: https:\/\/www\.aifa\.gov\.it\/documents\/20142\/3258518\/Elenco_Registri_PT_attivi_19\.11\.2026\.csv\), verificato il 08\/12\/2026/.test(msiC.note)
  && /^MSI-H\/dMMR metastatico → pembrolizumab I linea; MSI-H\/dMMR non resecabile o metastatico → nivolumab \+ ipilimumab in I linea \(EMA\); mCRC MSI-H\/dMMR dopo chemioterapia di associazione a base di fluoropirimidina → nivolumab \+ ipilimumab \(EMA\);/.test(msiC.action)
  && !/nivolumab \+ ipilimumab \((?!I linea del CRC non resecabile o metastatico; mCRC dopo chemioterapia di associazione)/.test(msiC.drug), msiC.action);
check("MSI CRC (441): dostarlimab nel retto localmente avanzato MSI-H presentato come L. 648/96, non come indicazione EMA, con il link all'elenco 648",
  /Dostarlimab nell'adenocarcinoma del retto localmente avanzato \(stadio II-III\) con MSI-H: erogabile a carico del SSN ai sensi della L\. 648\/96/.test(msiC.note)
  && /Uso ai sensi della L\. 648\/96, non come indicazione EMA: un'indicazione EMA di Jemperli nel retto è non reperita al 05\/12\/2026\./.test(msiC.note)
  && msiC.note.includes("https://www.aifa.gov.it/documents/20142/4308001/elenco-farmaci-MR-l648_25.11.2026.csv")
  && /retto localmente avanzato MSI-H → dostarlimab solo ai sensi della L\. 648\/96/.test(msiC.action)
  && !/dostarlimab[^.;]*\(EMA\)/i.test(msiC.action) && !/[Dd]ostarlimab/.test(msiC.drug), msiC.action);
check("MSI CRC (441): link diretti a EPAR Opdivo/Yervoy e alle GU delle determine AIFA (decisione A1 «ognuna con link EMA»)",
  ["https://www.ema.europa.eu/en/medicines/human/EPAR/opdivo", "https://www.ema.europa.eu/en/medicines/human/EPAR/yervoy", "https://www.gazzettaufficiale.it/eli/gu/2022/11/02/256/sg/pdf", "https://www.gazzettaufficiale.it/eli/gu/2026/04/28/97/sg/pdf"].every(u => msiC.note.includes(u)));
check("MSI CRC (441): screening Lynch, referto, IHC e classificazione invariati; nessuno stato negativo",
  /dMMR → test germinale Lynch$/.test(msiC.action) && /^Pannello Bethesda esteso 126 marcatori\. MSI-H → IO in I linea\. dMMR → screening Lynch\./.test(msiC.note)
  && /predittivo di risposta a pembrolizumab e impone approfondimento per sindrome di Lynch/.test(msiC.referto) && /pembrolizumab I linea/.test(msiC.action)
  && msiC.ihc && msiC.ihc.type === "primary" && msiC.prio === "D" && msiC.role === "misto" && msiC.evidence === "FDA I linea · EMA · NCCN Cat 1 · AIOM"
  && JSON.stringify(msiC.type) === '["msi"]' && !NEG.test(tutto(msiC)), msiC.evidence);
check("POLE CRC e ERBB2 CRC: classificazione invariata (tipo, ruolo, priorità, farmaci, badge)",
  poleC.evidence === "FDA · Trial F3" && poleC.drug === "Pembrolizumab / nivolumab" && poleC.prio === "T" && poleC.role === "predittivo"
  && her2C.evidence === "FDA accel. · Off-label storico" && /^Tucatinib \+ trastuzumab \(FDA 2023/.test(her2C.drug) && her2C.prio === "R" && her2C.role === "predittivo",
  `${poleC.evidence} | ${her2C.evidence}`);
const crcAltre = ["KRAS", "BRAF", "SMAD4"].map(g => entryDi("crc", g));
const lrCrc = { KRAS: "2026-03", BRAF: "2026-11", SMAD4: "2026-03" }; // valori prima del giro 12/2026
check("last_review 2026-12 su POLE, ERBB2 e MSI CRC; KRAS, BRAF e SMAD4 CRC (verificate senza modifiche) invariati; POLE agnostico aggiornato nel blocco agnostiche",
  [poleC, her2C, msiC].every(e => e.last_review === "2026-12") && crcAltre.every(e => e.last_review === lrCrc[e.genes[0]]) && poleAg.last_review === "2026-12",
  [poleC, her2C, msiC, ...crcAltre].map(e => `${e.genes[0]}:${e.last_review}`).join(" "));

/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, blocco gastrico (verifica_fonti_2026-12.md)");

// Spec: EPAR Keytruda (export EMA del 05/12/2026): MSI-H/dMMR gastrico in monoterapia dopo almeno una terapia precedente;
// Det. AIFA 476/2023 (GU SG n. 166 del 18/07/2023), classe H. Correzione di un dato contraddetto dall'EMA, con link nel campo.
const msiG = SC.find(s => s.id === "gastrico").entries.find(e => e.genes.includes("BAT25"));
const KEY = "https://www.ema.europa.eu/en/medicines/human/EPAR/keytruda";
check("MSI gastrico: pembrolizumab non più presentato come I linea; indicazione EMA dopo almeno una terapia precedente, con link all'EPAR",
  !/I linea MSI-H|in prima linea\.|± chemio I linea/.test(msiG.drug + msiG.action + msiG.referto)
  && msiG.drug === "Pembrolizumab (MSI-H/dMMR: monoterapia dopo almeno una terapia precedente, EMA)"
  && msiG.action.startsWith("MSI-H/dMMR, carcinoma gastrico non resecabile o metastatico con progressione durante o dopo almeno una terapia precedente → pembrolizumab in monoterapia (EMA: " + KEY + ")")
  && msiG.note.includes(KEY) && /progressione durante o dopo almeno una terapia precedente/.test(msiG.note)
  && msiG.referto === "Stato MSI-H/dMMR: biomarcatore predittivo di risposta agli inibitori dei checkpoint immunitari.", msiG.action);
check("MSI gastrico: I linea MSI-specifica e GEJ «non reperita al 05/12/2026»; AIFA classe H con determina e GU; nessuno stato negativo",
  /un'indicazione EMA specifica per MSI-H in I linea è non reperita al 05\/12\/2026/.test(msiG.note) && /in I linea e nella GEJ un'indicazione EMA specifica per MSI-H è non reperita al 05\/12\/2026;/.test(msiG.action)
  && /per l'adenocarcinoma della GEJ MSI-H un'indicazione EMA è non reperita al 05\/12\/2026/.test(msiG.note)
  && msiG.note.includes("AIFA: classe H per la stessa indicazione (Det. 476/2023, GU SG n. 166 del 18/07/2023: https://www.gazzettaufficiale.it/eli/gu/2023/07/18/166/sg/pdf)") && !NEG.test(tutto(msiG)), msiG.note);
check("MSI gastrico: classificazione, IHC e badge invariati; last_review 2026-12; CLDN18 non toccata",
  msiG.prio === "T" && msiG.role === "predittivo" && msiG.evidence === "FDA I linea · EMA · NCCN Cat 1" && msiG.ihc.type === "primary" && msiG.last_review === "2026-12"
  && entryDi("gastrico", "CLDN18").last_review === undefined, msiG.last_review);

/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, blocco mammella (verifica_fonti_2026-12.md)");

// Spec: export EMA del 05/12/2026 (Enhertu, Inluriyo, Orserdu) e GU SG n. 293 del 16/12/2023 (Det. 143/2023, Orserdu in C(nn)).
const her2B = entryDi("mammella", "ERBB2"), esr1B = entryDi("mammella", "ESR1");
const ENH = "https://www.ema.europa.eu/en/medicines/human/EPAR/enhertu";
check("ERBB2 mammella (decisione di Filippo 05/12/2026): nessuna predittività di T-DXd per la mutazione; «indicazione EMA per la mutazione HER2 non reperita al 05/12/2026; dati di attività solo da studi non registrativi», con link EPAR Enhertu",
  her2B.note.includes("Mutazioni attivanti (L755S, V777L): indicazione EMA per la mutazione HER2 non reperita al 05/12/2026 (le indicazioni mammarie dell'EPAR Enhertu sono per HER2-positivo e HER2-low/ultralow: " + ENH + "); dati di attività solo da studi non registrativi.")
  && her2B.action === "HER2 amp → standard; HER2 mut attivante → indicazione EMA per la mutazione HER2 non reperita al 05/12/2026; dati di attività solo da studi non registrativi"
  && her2B.referto === "Identificata alterazione di {GENI}. Lo stato HER2 ai fini terapeutici va definito con immunoistochimica e ISH secondo le raccomandazioni ASCO/CAP. Il significato terapeutico delle mutazioni attivanti di ERBB2 non è definito al di fuori degli studi clinici."
  && !/predittiva di risposta a T-DXd|T-DXd specifico/.test(tutto(her2B)) && !NEG.test(tutto(her2B)), her2B.action);
check("ESR1: action con i requisiti EMA di elacestrant (dopo CDK4/6) e imlunestrant, con link; AIFA elacestrant C(nn) 2023, classificazione successiva e imlunestrant «non reperito al 05/12/2026»",
  esr1B.note.includes("AIFA: elacestrant classificato in C(nn) dalla Det. 143/2023 (GU SG n. 293 del 16/12/2023: https://www.gazzettaufficiale.it/eli/id/2023/12/16/23A06800/sg); classificazione successiva non reperita al 05/12/2026. Imlunestrant: stato AIFA non reperito al 05/12/2026.")
  && esr1B.action.startsWith("ESR1 mut → elacestrant (EMA: dopo almeno una linea endocrina comprendente un inibitore CDK4/6, https://www.ema.europa.eu/en/medicines/human/EPAR/orserdu) o imlunestrant (EMA: dopo un regime endocrino, https://www.ema.europa.eu/en/medicines/human/EPAR/inluriyo);") && esr1B.action.endsWith("; imlunestrant + abemaciclib (FDA)")
  && !/sotto AI/.test(esr1B.action)
  && /\(l'EPAR Inluriyo indica solo la monoterapia\)/.test(esr1B.note) && esr1B.referto === "Identificata mutazione di {GENI}. È associata a resistenza agli inibitori dell'aromatasi ed è predittiva di risposta ai SERD orali (elacestrant, imlunestrant, camizestrant)." && /imlunestrant \+ abemaciclib: FDA 18\/09\/2026/.test(esr1B.note) && !NEG.test(tutto(esr1B)), esr1B.note.slice(-300));
check("mammella: badge e classificazione invariati; farmaci come approvati da Filippo; last_review 2026-12 su ERBB2, ESR1, PIK3CA",
  her2B.drug === "T-DXd / trastuzumab / pertuzumab" && her2B.evidence === "FDA I linea · EMA · NCCN Cat 1 · AIOM" && esr1B.drug === "Elacestrant / imlunestrant / camizestrant + inibitore CDK4/6 (imlunestrant + abemaciclib: solo FDA)" && esr1B.evidence === "FDA · EMA"
  && [her2B, esr1B, entryDi("mammella", "PIK3CA")].every(e => e.last_review === "2026-12") && ["AKT1", "NTRK1"].every(g => entryDi("mammella", g).last_review !== "2026-12"),
  SC.find(s => s.id === "mammella").entries.map(e => `${e.genes[0]}:${e.last_review}`).join(" "));

/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, blocco melanoma (verifica_fonti_2026-12.md)");

// Spec: export EMA del 05/12/2026 (Kimmtrak autorizzato 01/04/2022; Balimek «Application withdrawn» 04/01/2018, melanoma NRAS Q61)
// e GU SG n. 57 del 08/03/2023 (Det. 121/2023, Kimmtrak classe H).
const nrasM = entryDi("melanoma", "NRAS"), gnaM = entryDi("melanoma", "GNAQ");
check("NRAS melanoma (decisione di Filippo 05/12/2026): nessun orientamento a binimetinib; «nessuna terapia target con indicazione EMA reperita al 05/12/2026; valutare trial/MDT»; ritiro Balimek in nota con link",
  nrasM.note.includes("risulta ritirata il 04/01/2018 (export EMA, «Application withdrawn»: https://www.ema.europa.eu/en/medicines/human/EPAR/balimek)")
  && /Indicazione EMA per NRAS non reperita al 05\/12\/2026; stato FDA non riverificato in questo giro\./.test(nrasM.note)
  && nrasM.action === "NRAS Q61 → nessuna terapia target con indicazione EMA reperita al 05/12/2026; valutare trial/MDT"
  && nrasM.referto === "Identificata mutazione {GENI} Q61. Indicazione a valutazione terapeutica in sede multidisciplinare."
  && nrasM.drug === "Nessuna terapia target con indicazione EMA reperita al 05/12/2026" && !/binimetinib/i.test(nrasM.drug + nrasM.action + nrasM.referto)
  && !/nessuna approvazione|Non esistono approvazioni|EMA ha ritirato/.test(tutto(nrasM) + GENE_DESC.NRAS) && /nessuna terapia target con indicazione EMA reperita al 05\/12\/2026; valutare trial\/MDT/.test(GENE_DESC.NRAS) && !/binimetinib/.test(GENE_DESC.NRAS), nrasM.action);
check("GNAQ/GNA11: tebentafusp autorizzato EMA (link EPAR Kimmtrak) e AIFA classe H (Det. 121/2023, link GU); FDA solo in nota, non nel referto",
  gnaM.note.includes("EMA: tebentafusp in monoterapia nel melanoma uveale non resecabile o metastatico HLA-A*02:01-positivo (EPAR Kimmtrak, autorizzato 01/04/2022: https://www.ema.europa.eu/en/medicines/human/EPAR/kimmtrak).")
  && gnaM.note.includes("AIFA: classe H (Det. 121/2023, GU SG n. 57 del 08/03/2023: https://www.gazzettaufficiale.it/eli/gu/2023/03/08/57/sg/pdf).")
  && gnaM.referto_pred === "[RUOLO PREDITTIVO] Nel melanoma uveale non resecabile o metastatico, tebentafusp è un'opzione terapeutica per i pazienti HLA-A*02:01-positivi: valutare tipizzazione HLA." && !/FDA/.test(gnaM.referto_pred) && /Tebentafusp approvato FDA 2022\./.test(gnaM.note) && !NEG.test(tutto(gnaM)), gnaM.note.slice(-260));
const kitM = entryDi("melanoma", "KIT");
check("KIT melanoma: imatinib in L. 648/96 (c-KIT esone 11 o 13, GU 161/2017, link all'elenco), limiti della voce espliciti; nilotinib e indicazione EMA «non reperita al 05/12/2026»",
  kitM.note.includes("AIFA: imatinib erogabile ai sensi della L. 648/96 nel melanoma con mutazione di c-KIT (esone 11 o 13), metastatico inoperabile, non trattabile o in progressione con immunoterapia (GU n. 161 del 12/07/2017; elenco L. 648/96 al 25/11/2026: https://www.aifa.gov.it/documents/20142/4308001/elenco-farmaci-MR-l648_25.11.2026.csv)")
  && /la voce non comprende l'amplificazione né altri esoni\. Nilotinib: voce L\. 648\/96 non reperita al 05\/12\/2026\. Indicazione EMA nel melanoma non reperita al 05\/12\/2026 per entrambi\./.test(kitM.note) && !NEG.test(tutto(kitM)), kitM.note.slice(-200));
check("NRAS melanoma: parere provvisorio del CHMP al ritiro (benefici non superiori ai rischi) riportato con la fonte EMA",
  /Al momento del ritiro il CHMP era del parere provvisorio che i benefici di Balimek non superassero i rischi/.test(nrasM.note) && nrasM.note.split("https://www.ema.europa.eu/en/medicines/human/EPAR/balimek").length === 3);
check("melanoma: badge e classificazione invariati; last_review 2026-12 su tutte e quattro le card",
  nrasM.evidence === "Dati clinici · MDT" && gnaM.drug === "Tebentafusp (solo HLA-A*02:01+)" && gnaM.evidence === "FDA (tebentafusp) · Trial F3"
  && [nrasM, gnaM, entryDi("melanoma", "KIT")].every(e => e.last_review === "2026-12") && entryDi("melanoma", "BRAF").last_review === "2026-12",
  SC.find(s => s.id === "melanoma").entries.map(e => `${e.genes[0]}:${e.last_review}`).join(" "));

/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, blocco pancreas/vie biliari (verifica_fonti_2026-12.md)");

// Spec: export EMA del 05/12/2026 (Lumykras/Krazati solo NSCLC; Tibsovo CCA IDH1 R132; Keytruda MSI-H vie biliari dopo ≥1 terapia;
// Febseltiq «Application withdrawn» 11/10/2022; zenocutuzumab assente dall'export), CSV registri AIFA, Det. 476/2023.
const idhP = entryDi("pancreas", "IDH1"), msiP = entryDi("pancreas", "BAT25"), nrgP = entryDi("pancreas", "NRG1");
check("IDH1 iCCA: ivosidenib autorizzato EMA (link EPAR Tibsovo), registro AIFA dal 31/01/2025; referto senza FDA; IDH2 investigational invariato",
  idhP.drug === "Ivosidenib (IDH1, EMA) / enasidenib (IDH2, investigational)" && idhP.action === "iCCA IDH1 R132, localmente avanzato o metastatico, dopo almeno una linea sistemica → ivosidenib (EMA); IDH2: investigational" && idhP.note.includes("(EPAR Tibsovo: https://www.ema.europa.eu/en/medicines/human/EPAR/tibsovo)")
  && idhP.note.includes("AIFA: registro attivo dal 31/01/2025 per la stessa indicazione (elenco registri AIFA attivi al 19/11/2026: https://www.aifa.gov.it/documents/20142/3258518/Elenco_Registri_PT_attivi_19.11.2026.csv); determina e classe non reperite al 05/12/2026.")
  && idhP.referto === "Identificata mutazione di {GENI}. IDH1 R132: predittiva di risposta a ivosidenib nel colangiocarcinoma localmente avanzato o metastatico già trattato. IDH2: significato predittivo non definito." && !/FDA/.test(idhP.referto) && !NEG.test(tutto(idhP)), idhP.referto);
check("MSI PDAC/CCA: EMA solo vie biliari dopo almeno una terapia precedente (link), PDAC «non reperita al 05/12/2026»; AIFA classe H vie biliari; FDA solo in nota",
  msiP.note.includes("https://www.ema.europa.eu/en/medicines/human/EPAR/keytruda") && /nel PDAC un'indicazione EMA per MSI-H è non reperita al 05\/12\/2026/.test(msiP.note)
  && msiP.note.includes("AIFA: classe H per le vie biliari (Det. 476/2023, GU SG n. 166 del 18/07/2023: https://www.gazzettaufficiale.it/eli/gu/2023/07/18/166/sg/pdf); registro specifico non reperito al 05/12/2026.")
  && msiP.action === "MSI-H, vie biliari non resecabili o metastatiche con progressione durante o dopo almeno una terapia precedente → pembrolizumab (EMA); MSI-H nel PDAC → indicazione EMA non reperita al 05/12/2026"
  && msiP.referto === "L'analisi dei marcatori microsatellitari ({GENI}) documenta profilo MSI-H. Stato MSI-H/dMMR: biomarcatore predittivo di risposta agli inibitori dei checkpoint immunitari."
  && !/FDA/.test(msiP.action + msiP.referto) && /FDA: indicazione tumor-agnostica \(stato non riverificato in questo giro\)/.test(msiP.note) && !NEG.test(tutto(msiP)), msiP.action);
check("NRG1 PDAC e iCCA FGFR2: stato EMA/AIFA di zenocutuzumab «non reperito al 05/12/2026»; ritiro della domanda EU di infigratinib con link EMA",
  /Stato EMA non reperito al 05\/12\/2026 \(zenocutuzumab non compare nell'export EMA\); stato AIFA non reperito al 05\/12\/2026\./.test(nrgP.note)
  && fgfrIcca.note.includes("(export EMA: https://www.ema.europa.eu/en/medicines/human/EPAR/febseltiq)"), nrgP.note);
check("pancreas/vie biliari: farmaci e badge invariati; last_review 2026-12 su tutte e cinque le card",
  idhP.evidence === "FDA (IDH1) · Trial (IDH2)" && msiP.evidence === "FDA (agnostico)" && msiP.drug === "Pembrolizumab" && nrgP.evidence === "FDA accel. 2024" && fgfrIcca.drug === "Pemigatinib / futibatinib"
  && SC.find(s => s.id === "pancreas").entries.every(e => e.last_review === "2026-12"), SC.find(s => s.id === "pancreas").entries.map(e => `${e.genes[0]}:${e.last_review}`).join(" "));

/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, blocco GIST (verifica_fonti_2026-12.md)");

// Spec: export EMA del 05/12/2026 (Ayvakyt, condizionata, GIST PDGFRA D842V) e GU SG n. 3 del 05/01/2022 (Det. DG/1510/2021, classe C).
const pdgfraG = entryDi("gist", "PDGFRA"), kitG = entryDi("gist", "KIT");
check("PDGFRA GIST: avapritinib EMA (link EPAR Ayvakyt) e AIFA classe C (Det. DG/1510/2021, link GU); successivi «non reperiti»; referto senza FDA",
  pdgfraG.note.includes("EMA: avapritinib in monoterapia nel GIST non resecabile o metastatico con mutazione PDGFRA D842V (EPAR Ayvakyt, autorizzazione condizionata: https://www.ema.europa.eu/en/medicines/human/EPAR/ayvakyt).")
  && pdgfraG.note.includes("AIFA: classe C (Det. DG/1510/2021, GU SG n. 3 del 05/01/2022: https://www.gazzettaufficiale.it/eli/gu/2022/01/05/3/sg/pdf); determine successive e registro non reperiti al 05/12/2026.")
  && /La variante D842V è resistente a imatinib e predittiva di risposta ad avapritinib\./.test(pdgfraG.referto) && pdgfraG.action === "PDGFRA D842V, GIST non resecabile o metastatico → avapritinib (EMA); altri esoni → imatinib" && !/FDA/.test(pdgfraG.referto) && !NEG.test(tutto(pdgfraG)), pdgfraG.note.slice(-260));
check("GIST: farmaci e badge invariati; last_review 2026-12 su PDGFRA, KIT invariato",
  pdgfraG.drug === "Avapritinib (D842V) / imatinib (altri esoni)" && pdgfraG.evidence === "FDA · EMA" && pdgfraG.last_review === "2026-12" && kitG.last_review === "2026-03", `${pdgfraG.last_review} ${kitG.last_review}`);

/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, blocco tiroide (verifica_fonti_2026-12.md)");

// Spec: export EMA del 05/12/2026 (Tafinlar/Mekinist DTC; Retsevmo tiroide e MTC); Det. AIFA 568/2022 (GU SG 185/2022) e 781/2024 (GU SG 304/2024), classe H.
const brafT12 = entryDi("tiroide", "BRAF"), retT12 = entryDi("tiroide", "RET");
check("BRAF tiroide: ATC «indicazione EMA non reperita al 05/12/2026» (non più «nessuna indicazione»); DTC con link EPAR Tafinlar; AIFA DTC non reperito",
  !/nessuna indicazione/.test(brafT12.note) && brafT12.note.includes("(EPAR Tafinlar: https://www.ema.europa.eu/en/medicines/human/EPAR/tafinlar). AIFA per il DTC: determina e registro non reperiti al 05/12/2026.") && !NEG.test(tutto(brafT12)), brafT12.note.slice(-260));
check("RET tiroide: selpercatinib EMA (fusione RET refrattario a radioiodio; MTC con mutazione RET; link) e AIFA classe H per fusioni dopo sorafenib/lenvatinib (568/2022) e MTC (781/2024), con link; rimborsabilità più ristretta dichiarata",
  retT12.note.includes("(EPAR Retsevmo: https://www.ema.europa.eu/en/medicines/human/EPAR/retsevmo)") && /dopo sorafenib e\/o lenvatinib \(Det\. 568\/2022, GU SG n\. 185 del 09\/08\/2022: https:\/\/www\.gazzettaufficiale\.it\//.test(retT12.note)
  && retT12.note.includes("(Det. 781/2024, GU SG n. 304 del 30/12/2024: https://www.gazzettaufficiale.it/eli/gu/2024/12/30/304/sg/pdf)") && /La rimborsabilità AIFA per le fusioni è più ristretta dell'indicazione EMA\./.test(retT12.note)
  && /pralsetinib: autorizzazione EU ritirata il 24\/10\/2024/.test(retT12.drug) && !NEG.test(tutto(retT12))
  && retT12.referto_pred === "[RUOLO PREDITTIVO] Nel PTC: le fusioni RET predicono risposta agli inibitori selettivi di RET (es. selpercatinib). Nel MTC: le mutazioni somatiche RET predicono risposta a selpercatinib. Nel MTC una mutazione di RET richiede la verifica dello stato germinale (consulenza genetica)." && !/stessi TKI/.test(retT12.referto_pred), retT12.note.slice(-300));
check("BRAF tiroide: action con la popolazione EMA completa; referto senza stato regolatorio EMA (localmente avanzato o metastatico, refrattario o non idoneo a radioiodio, progressione durante o dopo terapia sistemica)",
  /DTC\/PTC BRAF V600E localmente avanzato o metastatico, refrattario o non idoneo a radioiodio, con progressione durante o dopo terapia sistemica → dabrafenib\+trametinib \(EMA\)/.test(brafT12.action)
  && brafT12.referto_pred === "[RUOLO PREDITTIVO] Nel carcinoma anaplastico e nel carcinoma differenziato refrattario al radioiodio, BRAF V600E è predittiva di risposta a dabrafenib + trametinib. Nel PTC il solo BRAF V600E non ha un valore prognostico dimostrato in analisi multivariata.", brafT12.action);
check("tiroide: farmaci e badge invariati; last_review 2026-12 su BRAF e RET, 2026-11 sulle altre",
  brafT12.drug === "Dabrafenib + trametinib" && retT12.evidence === "FDA · EMA · NCCN Cat 1" && [brafT12, retT12].every(e => e.last_review === "2026-12")
  && ["NRAS", "PPARG", "TERT"].every(g => entryDi("tiroide", g).last_review === "2026-11"), SC.find(s => s.id === "tiroide").entries.map(e => `${e.genes[0]}:${e.last_review}`).join(" "));

/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, blocco SNC (verifica_fonti_2026-12.md)");

// Spec: export EMA del 05/12/2026 (Finlee/Spexotras: solo pediatrici da 1 anno, LGG che richiede terapia sistemica, HGG dopo RT e/o chemioterapia;
// Voranigo), CSV registri AIFA attivi al 19/11/2026 (Finlee/Spexotras dal 01/01/2025; Voranigo dal 06/11/2026).
const brafSnc = entryDi("glioma", "BRAF"), idhSnc = entryDi("glioma", "IDH1");
check("BRAF glioma: indicazione EMA solo pediatrica (da 1 anno; LGG con terapia sistemica; HGG dopo RT/chemioterapia), con link; adulti/PXA dell'adulto «non reperita al 05/12/2026»; referto senza FDA",
  brafSnc.action === "BRAF V600E, glioma pediatrico (da 1 anno): basso grado che richiede terapia sistemica, o alto grado dopo radioterapia e/o chemioterapia → dabrafenib+trametinib (EMA); adulti, compreso il PXA dell'adulto: indicazione EMA non reperita al 05/12/2026"
  && brafSnc.note.includes("https://www.ema.europa.eu/en/medicines/human/EPAR/finlee") && brafSnc.note.includes("https://www.ema.europa.eu/en/medicines/human/EPAR/spexotras")
  && /AIFA: registri Finlee e Spexotras attivi dal 01\/01\/2025/.test(brafSnc.note) && brafSnc.referto_pred === "[RUOLO PREDITTIVO] BRAF V600E nel glioma pediatrico: alterazione predittiva di risposta a dabrafenib + trametinib."
  && !/FDA/.test(brafSnc.action + brafSnc.referto_pred) && !/WHO Gr1-2: indicazione approvata/.test(brafSnc.referto_pred) && !NEG.test(tutto(brafSnc)), brafSnc.action);
check("IDH glioma: link EPAR Voranigo e registro AIFA dal 06/11/2026; note e action con età, peso e assenza di necessità immediata di RT/chemioterapia (EMA); referto invariato in attesa della regola FDA",
  idhSnc.note.includes("(EPAR Voranigo: https://www.ema.europa.eu/en/medicines/human/EPAR/voranigo). AIFA: registro attivo dal 06/11/2026 per la stessa indicazione") && /determina e classe non reperite al 05\/12\/2026\.$/.test(idhSnc.note)
  && /NON Gr3, NON Gr4/.test(idhSnc.note) && !NEG.test(tutto(idhSnc))
  && /EU: Gr2 non captante, IDH1 R132 \/ IDH2 R172, da 12 anni e ≥40 kg, dopo sola chirurgia e senza necessità immediata di RT o chemioterapia\)/.test(idhSnc.action)
  , idhSnc.action);
check("SNC: farmaci, badge e avvisi di copertura invariati; last_review 2026-12 su BRAF e IDH, 2026-11 su TERT, EGFR, CDKN2A",
  brafSnc.drug === "Dabrafenib + trametinib" && brafSnc.evidence === "FDA (V600E glioma Gr1-2) · EMA" && /KIAA1549-BRAF/.test(brafSnc.panel_coverage_warning)
  && [brafSnc, idhSnc].every(e => e.last_review === "2026-12") && ["TERT", "EGFR", "CDKN2A"].every(g => entryDi("glioma", g).last_review === "2026-11"),
  SC.find(s => s.id === "glioma").entries.map(e => `${e.genes[0]}:${e.last_review}`).join(" "));

/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, blocco agnostiche (verifica_fonti_2026-12.md)");

// Spec: export EMA del 05/12/2026 (Vitrakvi, Rozlytrek, Retsevmo; nessuna indicazione con POLE o TMB) e CSV registri AIFA attivi al 19/11/2026.
// Istruzioni di Filippo: NTRK verificato come agnostico; RET: indicazione agnostica EU di selpercatinib; MSI agnostico: solo stato FDA; POLE/TMB «non reperita».
const ntrkA = entryDi("agnostico", "NTRK1"), retA = entryDi("agnostico", "RET"), msiA = entryDi("agnostico", "BAT25");
check("NTRK agnostico: condizioni EMA (localmente avanzato/metastatico o resezione a rischio, senza opzioni soddisfacenti) in note, action e referto; età minima di entrectinib dall'RCP (par. 4.1, superiore a 1 mese); link EPAR, registri AIFA; FDA solo in nota",
  ntrkA.note.includes("(EPAR Vitrakvi: https://www.ema.europa.eu/en/medicines/human/EPAR/vitrakvi · EPAR Rozlytrek: https://www.ema.europa.eu/en/medicines/human/EPAR/rozlytrek)")
  && ntrkA.note.includes("e entrectinib, adulti e pediatrici di età superiore a 1 mese, senza precedente inibitore NTRK (RCP, par. 4.1: https://www.ema.europa.eu/en/documents/product-information/rozlytrek-epar-product-information_en.pdf;") && !/fonti discordanti/.test(ntrkA.note) && /AIFA: registri attivi Vitrakvi \(dal 08\/09\/2021\) e Rozlytrek \(dal 22\/11\/2025\)/.test(ntrkA.note)
  && ntrkA.action.startsWith("NTRK fusione, qualsiasi sede, malattia localmente avanzata, metastatica o con resezione a rischio di morbilità grave, senza opzioni terapeutiche soddisfacenti → larotrectinib (EMA); entrectinib (EMA) solo senza precedente inibitore NTRK;")
  && ntrkA.referto === "Identificata fusione di {GENI}. È predittiva di risposta agli inibitori di TRK (larotrectinib, entrectinib, repotrectinib), indipendentemente dalla sede del tumore."
  && !/FDA/.test(ntrkA.action + ntrkA.referto) && !/OVUNQUE/.test(ntrkA.action) && !NEG.test(tutto(ntrkA)), ntrkA.action);
check("RET agnostico: indicazione agnostica EMA di selpercatinib (opzioni non dirette a RET con beneficio limitato o esaurite; link) in note, action e referto; AIFA agnostico «non reperito»; FDA solo in nota",
  retA.note.includes("(EPAR Retsevmo: https://www.ema.europa.eu/en/medicines/human/EPAR/retsevmo)") && /AIFA per l'indicazione agnostica: determina e registro non reperiti al 05\/12\/2026/.test(retA.note)
  && retA.action === "RET fusione, tumore solido avanzato, adulti e pazienti da 2 anni, opzioni non dirette a RET con beneficio limitato o esaurite → selpercatinib (EMA)"
  && retA.referto === "Identificata fusione di {GENI}. È predittiva di risposta a selpercatinib, indipendentemente dalla sede del tumore." && !/FDA/.test(retA.action + retA.referto) && !NEG.test(tutto(retA)), retA.action);
check("POLE agnostico: indicazione EMA basata su POLE/TMB «non reperita al 05/12/2026» in note e action; nessuno stato negativo",
  /Pembrolizumab: indicazione EMA basata su POLE o TMB non reperita al 05\/12\/2026/.test(poleAg.note) && poleAg.action === "POLE mut patogenetica → TMB-ultra-high → discutere IO in MDT (indicazione EMA non reperita al 05/12/2026)" && !NEG.test(tutto(poleAg)), poleAg.action);
check("agnostiche: badge invariati; farmaci come approvati da Filippo; MSI agnostico invariato (solo stato FDA, per istruzione); last_review 2026-12 su NTRK, RET, POLE",
  ntrkA.drug === "Larotrectinib / entrectinib / repotrectinib" && retA.drug === "Selpercatinib" && retA.evidence === "FDA agnostico 2022 · EMA" && poleAg.drug === "Pembrolizumab (TMB-ultra-high)"
  && [ntrkA, retA, poleAg].every(e => e.last_review === "2026-12") && msiA.last_review === "2026-03" && /In Europa: approvazione sede-specifica/.test(msiA.note),
  SC.find(s => s.id === "agnostico").entries.map(e => `${e.genes[0]}:${e.last_review}`).join(" "));

/* ─────────────────────────────────────────────────────────────── */
group("Verifica regolatoria 12/2026, decisioni di Filippo del 05/12/2026 sull'elenco «In attesa di OK»");

// Spec: istruzioni di Filippo (aggiunte A1-A6 con link EMA, AIFA «non reperito» se non letta; C9-C13; D14; F 446).
// Fonti: export EMA 05/12/2026; RCP Etcamah par. 4.1-4.2 e 5.1 (SERENA-6, ctDNA); RCP Rozlytrek par. 4.1; comunicato Amgen 03/02/2026; elenco L. 648/96 al 25/11/2026.
const erbG = entryDi("gastrico", "ERBB2"), fgfrG = entryDi("gastrico", "FGFR2"), pik = entryDi("mammella", "PIK3CA"), aktB = entryDi("mammella", "AKT1"), brafMel = entryDi("melanoma", "BRAF");
const EP = "https://www.ema.europa.eu/en/medicines/human/EPAR/";
check("A2 ERBB2 gastrico: trastuzumab deruxtecan dopo un regime con trastuzumab (EMA, link EPAR Enhertu); AIFA registro dal 21/12/2023, determina e classe «non reperite»",
  /trastuzumab deruxtecan \(dopo un regime con trastuzumab\)/.test(erbG.drug) && erbG.note.includes("(EPAR Enhertu: " + EP + "enhertu)") && /AIFA: registro attivo dal 21\/12\/2023 per la stessa indicazione/.test(erbG.note)
  && /dopo un regime con trastuzumab, malattia avanzata → trastuzumab deruxtecan \(EMA\)$/.test(erbG.action) && erbG.referto === "Identificata alterazione di {GENI}. Ai fini terapeutici lo stato HER2 va definito con immunoistochimica (e ISH nei casi 2+)." && erbG.last_review === "2026-12" && !NEG.test(tutto(erbG)), erbG.action);
check("A3 PIK3CA: inavolisib e capivasertib con popolazione EMA esatta (capivasertib: PIK3CA/AKT1/PTEN, coerente con la scheda AKT1), link EPAR, AIFA C(nn) con link GU",
  pik.drug === "Alpelisib + fulvestrant / inavolisib + palbociclib + fulvestrant / capivasertib + fulvestrant"
  && ["piqray", "itovebi", "truqap"].every(n => pik.note.includes(EP + n)) && /recidiva durante o entro 12 mesi dal completamento della terapia endocrina adiuvante/.test(pik.note)
  && /capivasertib \+ fulvestrant, ER\+\/HER2− con una o più alterazioni di PIK3CA\/AKT1\/PTEN, dopo recidiva o progressione durante o dopo un regime endocrino/.test(pik.note) && /PIK3CA\/AKT1\/PTEN/.test(aktB.note)
  && /inavolisib in C\(nn\) \(Det\. 1364\/2025/.test(pik.note) && /capivasertib in C\(nn\) \(Det\. 598\/2024/.test(pik.note) && /alterazioni PIK3CA\/AKT1\/PTEN, dopo un regime endocrino\) \(EMA\)$/.test(pik.action) && !NEG.test(tutto(pik)), pik.action);
check("A4 + C10 ESR1: camizestrant con il campione esplicito (plasma o tessuto ogni 3 mesi durante la I linea; registrativo solo ctDNA; NGS su tessuto alla diagnosi ≠ setting), link EPAR e RCP; istotipo senza «post AI»",
  !/post progressione a AI/.test(esr1B.histotype) && /elacestrant: dopo almeno una linea endocrina comprendente un CDK4\/6/.test(esr1B.histotype)
  && esr1B.note.includes("(Etcamah, EMA dal 20/07/2026: " + EP + "etcamah)") && esr1B.note.includes("https://www.ema.europa.eu/en/documents/product-information/etcamah-epar-product-information_en.pdf")
  && /ricercata su plasma o su campione tumorale prelevato ogni 3 mesi durante la I linea, fino alla rilevazione; nello studio registrativo SERENA-6 la mutazione era rilevata solo su ctDNA plasmatico/.test(esr1B.note)
  && /Un NGS su tessuto eseguito alla diagnosi non corrisponde a questo setting\./.test(esr1B.note) && /Camizestrant: stato AIFA non reperito al 05\/12\/2026/.test(esr1B.note)
  && /camizestrant \+ inibitore CDK4\/6 \(EMA: mutazione ESR1 rilevata durante la I linea endocrina con CDK4\/6, senza progressione; monitoraggio su plasma o campione tumorale ogni 3 mesi, nello studio registrativo solo ctDNA/.test(esr1B.action)
  && !/acquisita/.test(esr1B.referto) && /nello studio registrativo SERENA-6 la mutazione era rilevata solo su ctDNA plasmatico/.test(esr1B.note), esr1B.histotype);
check("A5 BRAF melanoma: encorafenib + binimetinib (EMA, link EPAR Braftovi e Mektovi); AIFA registro dal 10/04/2020, determina e classe «non reperite»",
  /encorafenib \+ binimetinib/.test(brafMel.drug) && brafMel.note.includes(EP + "braftovi") && brafMel.note.includes(EP + "mektovi") && /AIFA: registro attivo dal 10\/04\/2020/.test(brafMel.note) && !NEG.test(tutto(brafMel)), brafMel.drug);
check("A6 + D14 NTRK: repotrectinib (EMA condizionata, link EPAR Augtyro; AIFA C(nn)); entrectinib da RCP par. 4.1 (età superiore a 1 mese)",
  ntrkA.note.includes("Repotrectinib (EMA, autorizzazione condizionata; EPAR Augtyro: " + EP + "augtyro)") && /AIFA: repotrectinib in C\(nn\)/.test(ntrkA.note)
  && /repotrectinib \(EMA, da 12 anni, malattia avanzata\): dopo un inibitore NTRK, o senza precedente inibitore se le opzioni non dirette a NTRK offrono beneficio limitato o sono esaurite$/.test(ntrkA.action)
  , ntrkA.action);
check("C12 KIT melanoma: referto (testo di Filippo) con mutazione/amplificazione da specificare, esoni 11/13 predittivi di imatinib; L. 648/96 e nilotinib in note e action",
  kitM.drug === "Imatinib (L. 648/96, mutazioni degli esoni 11 o 13) / nilotinib (uso non coperto)"
  && kitM.referto === "Identificata alterazione di {GENI} ([mutazione esone __ / amplificazione]). Le mutazioni degli esoni 11 e 13 sono predittive di risposta a imatinib."
  && /L\. 648\/96/.test(kitM.note + kitM.action) && /nilotinib: uso non coperto/.test(kitM.action) && !/predittiva di risposta a imatinib\/nilotinib/.test(kitM.referto) && /amplificazione isolata: non è un bersaglio$/.test(kitM.action), kitM.referto);
check("C13 FGFR2 gastrico: «sviluppo interrotto» sostituito dalla formulazione della fonte primaria (comunicato Amgen 03/02/2026, link); interruzione completa «non verificata»; EMA/AIFA non reperito",
  !/sviluppo interrotto|SVILUPPO INTERROTTO|sviluppo regolatorio interrotto/i.test(tutto(fgfrG) + GENE_DESC.FGFR2)
  && fgfrG.note.includes("https://www.amgen.com/newsroom/press-releases/2026/02/amgen-reports-fourth-quarter-and-full-year-2025-financial-results")
  && /non intende chiedere l'autorizzazione di bemarituzumab nel carcinoma gastrico di I linea/.test(fgfrG.note) && /Un'interruzione completa dello sviluppo non è verificata al 05\/12\/2026/.test(fgfrG.note)
  && fgfrG.referto === "Identificata alterazione di {GENI}. L'espressione di FGFR2b, rilevante ai fini terapeutici, si valuta con immunoistochimica e non è determinata dall'analisi NGS."
  && /NON proporre/.test(fgfrG.drug) && fgfrG.last_review === "2026-12" && evClass(fgfrG.evidence) !== "ev-Discont" && !/interrott/i.test(fgfrG.evidence), fgfrG.evidence);

/* ─────────────────────────────────────────────────────────────── */
group("Regola del 05/12/2026: i campi referto non contengono link, date di verifica né «non reperito al» (CLAUDE.md)");

const TOCCATE_12 = [["crc","ERBB2"],["crc","POLE"],["crc","BAT25"],["nsclc","ROS1"],["nsclc","MET"],["nsclc","ERBB2"],["gastrico","ERBB2"],["gastrico","FGFR2"],["gastrico","BAT25"],
  ["mammella","ERBB2"],["mammella","ESR1"],["mammella","PIK3CA"],["melanoma","BRAF"],["melanoma","NRAS"],["melanoma","KIT"],["melanoma","GNAQ"],["pancreas","KRAS"],["pancreas","FGFR2"],["pancreas","IDH1"],
  ["pancreas","BAT25"],["pancreas","NRG1"],["gist","PDGFRA"],["tiroide","BRAF"],["tiroide","RET"],["glioma","IDH1"],["glioma","BRAF"],["agnostico","NTRK1"],["agnostico","RET"],["agnostico","POLE"]];
const refCampi = e => [e.referto, e.referto_diag, e.referto_pred].filter(Boolean).join(" ");
const violazioni = TOCCATE_12.map(([sc, g]) => [sc, g, refCampi(entryDi(sc, g))]).filter(([, , t]) => /https?:|\d{2}\/\d{2}\/\d{4}|non reperit|prima linea|\bI linea\b|\bFDA\b|\bEMA\b|\bEU\b|\bAIFA\b|NCCN|ESMO|AIOM|L\. 648|approvat|autorizzat|indicazione (EMA|EU|FDA)/i.test(t));
check("nessun campo referto delle card toccate nel giro 12/2026 contiene link, date gg/mm/aaaa, «non reperito» o stato regolatorio/linee guida (EMA, AIFA, FDA, NCCN, ESMO, AIOM, L. 648/96) o linea di terapia", violazioni.length === 0, violazioni.map(v => v[0] + "/" + v[1]).join(" "));
check("tutte le card toccate esistono (lista di controllo valida)", TOCCATE_12.every(([sc, g]) => entryDi(sc, g)), TOCCATE_12.filter(([sc, g]) => !entryDi(sc, g)).join(" "));
check("MSI gastrico: in note e action le indicazioni EMA di I linea basate su PD-L1 (pembrolizumab CPS ≥1, gastrico e GEJ; nivolumab CPS ≥5, HER2-negativo, gastrico/GEJ/esofageo), con link EPAR",
  msiG.note.includes("pembrolizumab + chemioterapia a base di fluoropirimidina e platino, adenocarcinoma gastrico o della GEJ HER2-negativo, PD-L1 CPS ≥1 (con trastuzumab se HER2-positivo, CPS ≥1) (https://www.ema.europa.eu/en/medicines/human/EPAR/keytruda)")
  && msiG.note.includes("nivolumab + chemioterapia a base di fluoropirimidina e platino, adenocarcinoma gastrico, della GEJ o esofageo HER2-negativo, PD-L1 CPS ≥5 (https://www.ema.europa.eu/en/medicines/human/EPAR/opdivo)")
  && /dipendono da PD-L1, non dallo stato MSI"?$/.test(msiG.action), msiG.action.slice(-200));
check("referti: nessun segnaposto tra graffe diverso da {GENI} (makeRef sostituisce solo {GENI})",
  SC.every(sc => sc.entries.every(e => !/\{(?!GENI\})[^}]*\}/.test([e.referto, e.referto_diag, e.referto_pred].filter(Boolean).join(" ")))));
check("CLAUDE.md e AGENTS.md riportano la regola sui campi referto",
  ["CLAUDE.md", "AGENTS.md"].every(f => require("fs").readFileSync(require("path").join(__dirname, "..", f), "utf8").includes("no regulatory or guideline status of any kind (EMA, AIFA, FDA, NCCN, ESMO, AIOM included)")));

check("EGFR polmone: AIFA per amivantamab + lazertinib in I linea (amivantamab Det. 385/2026, lazertinib Det. 386/2026, classe H), con link e data; testo della 386 non reperito",
  (() => { const n = entryDi("nsclc", "EGFR").note;
    return n.includes("AIFA, amivantamab + lazertinib in I linea negli adulti con NSCLC avanzato (esone 19 del/L858R), verificato il 08/12/2026")
      && n.includes("https://www.aifa.gov.it/documents/20142/961234/Determina_Pres-385-2026_RYBREVANT-amivantamab.pdf")
      && n.includes("Det. Pres. 386/2026 del 26/03/2026") && n.includes("https://www.gazzettaufficiale.it/eli/gu/2026/04/03/78/sg/pdf")
      && n.includes("https://www.aifa.gov.it/documents/20142/3815901/Classe-H_per_principio-attivo_31-07-2026.csv")
      && n.includes("testo della Det. 386/2026 non reperito al 08/12/2026") && !/C\(nn\)/.test(n); })());

check("anti-EGFR CRC (436): stato AIFA di cetuximab (Det. 1195/2016) e panitumumab (Det. 374/2022), classe H, indicazioni, link e data",
  (() => { const n = entryDi("crc", "KRAS").note;
    return n.includes("cetuximab, classe H (Det. 1195/2016, GU n. 230 del 01/10/2016: https://www.aifa.gov.it/sites/default/files/DETERMINA_ERBITUX.pdf; letta il 08/12/2026)")
      && n.includes("mCRC RAS wild-type con espressione di EGFR, con chemioterapia a base di irinotecan, in I linea con FOLFOX, o in monoterapia dopo fallimento di oxaliplatino e irinotecan se intolleranti a irinotecan; registro di monitoraggio chiuso")
      && n.includes("panitumumab, classe H (Det. 374/2022, GU SG n. 125 del 30/05/2022: https://www.gazzettaufficiale.it/eli/gu/2022/05/30/125/sg/pdf; letta il 05/12/2026)")
      && n.startsWith("Mutazione esoni 2,3,4 = resistenza a anti-EGFR."); })());

/* ─────────────────────────────────────────────────────────────── */
group("Disponibilità degli esami in sede");
const D = require("../disponibilita.js");
const tutteLeEntry = SC.flatMap(s => s.entries);
const nonMappati = (valori, mappa) => [...new Set(valori)].filter(x => !mappa[x]);
const ihcTests = tutteLeEntry.filter(e => e.ihc).map(e => e.ihc.test);
const alternative = DIAGNOSI.flatMap(d => d.alterazioni.map(a => a.alternativa).filter(Boolean));
const warnGeni = tutteLeEntry.filter(e => e.panel_coverage_warning).map(e => e.genes[0]);
const complSrc = require("fs").readFileSync(require("path").join(__dirname, "..", "test-complementari.html"), "utf8");
const complNomi = JSON.parse(complSrc.match(/const TESTS = (\[.*\]);/)[1]).map(x => x.test);
check("ogni test IHC delle card ha una disponibilità", nonMappati(ihcTests, D.IHC).length === 0, nonMappati(ihcTests, D.IHC).join(" | "));
check("ogni test alternativo delle diagnosi ha una disponibilità", nonMappati(alternative, D.ALTERNATIVE).length === 0, nonMappati(alternative, D.ALTERNATIVE).join(" | "));
check("ogni card con avviso di copertura ha una disponibilità", nonMappati(warnGeni, D.COPERTURA).length === 0, nonMappati(warnGeni, D.COPERTURA).join(" "));
check("ogni test complementare ha una disponibilità", complNomi.length === 13 && nonMappati(complNomi, D.COMPLEMENTARI).length === 0, nonMappati(complNomi, D.COMPLEMENTARI).join(" | "));
check("ogni codice usato nelle mappe esiste nell'elenco esami",
  [D.IHC, D.ALTERNATIVE, D.COPERTURA, D.COMPLEMENTARI].every(m => Object.values(m).flat().every(id => D.ESAMI[id])));
const stati = (ids, atteso) => ids.every(id => D.ESAMI[id] && D.ESAMI[id].stato === atteso);
check("in sede quanto confermato: NGS, HER2 e FISH HER2, MMR, PD-L1 SP263/SP142, ALK, BRAF, IDH1, Claudina 18, CD117, DOG1, CD34, p53, INI1, STAT6, MDM2/CDK4 IHC",
  stati(["ngs","her2","fishHer2","mmr","sp263","sp142","alk","alkAlk1","braf","idh1","cldn","cd117","dog1","cd34","p53","ini1","stat6","mdm2ihc","cdk4ihc"], "sede"));
check("da inviare quanto confermato: PD-L1 22C3/28-8, FISH sarcomi, 1p/19q, CDKN2A/B, RNA, BRCA/HRD, germinali, TMB, metilazioni, FOXL2, SDHB, SS18-SSX, TFE3, MYB",
  stati(["l22c3","l288","fishMdm2","fishEwsr1","fishSs18","fishDdit3","fishFoxo1","fishPdgfb","fishTfe3","fishMaml2","fishMyb","c1p19q","cdkn2a","rna","brca","hrd","germ","tmb","mlh1met","mgmt","foxl2","sdhb","ss18ssx","tfe3ihc","mybihc"], "invio"));
check("linfomi (confermati l'08/12/2026): MYC, BCL2, BCL6 in IHC e FISH, clonalità IgH e TCR in PCR in sede",
  stati(["mycIhc","bcl2Ihc","bcl6Ihc","fishLinf","igh","tcr"], "sede"));
check("non disponibili in sede (08/12/2026): FISH KIAA1549::BRAF, +7/−10, USP6, FOS, FGFR2b, DPYD da inviare",
  stati(["fishKiaa","p710","fishUsp6","fos","fgfr2b","dpyd"], "invio"));
check("BRAF nei casi MMR dubbi: prima immuno, se equivoca NGS",
  D.etichetta("brafMmr") === "IHC BRAF V600E nei casi MMR dubbi: in sede (solo colon-retto; se l'immuno è equivoca: NGS)");
check("ALK: D5F3 e ALK-1 al Sacco, con indicazione di reparto (D5F3 riservato a polmone e casi dubbi; ALK-1 per ALCL e IMT); Claudina 18 in sede come companion diagnostic (43-14A)",
  D.etichetta("alk") === "IHC ALK D5F3: in sede (Sacco; clone companion, da riservare a polmone e casi dubbi)" &&
  D.etichetta("alkAlk1") === "IHC ALK-1: in sede (Sacco; clone di scelta per ALCL e IMT)" &&
  D.IHC["IHC anti-ALK (clone D5F3 Ventana — Benchmark)"].join() === "alk" &&
  D.ALTERNATIVE["IHC ALK"].join() === "alk,alkAlk1" && D.etichetta("cldn") === "IHC Claudina 18: in sede (companion diagnostic, clone 43-14A)");
check("card PD-L1: solo i cloni che la card nomina (SP263 in sede, 22C3 e 28-8 da inviare); SP142 non proposto come sostituto",
  D.IHC["IHC PD-L1 (22C3 / 28-8 / SP263 — platform-specific)"].join() === "sp263,l22c3,l288");
check("astrocitoma pilocitico: stessa etichetta nella ricerca per diagnosi e nella card (FISH KIAA1549::BRAF da inviare)",
  D.riga(D.ALTERNATIVE["Pannello RNA esteso / FISH"]) === D.riga(D.COPERTURA.BRAF));
check("card BRAF glioma: RNA e FISH KIAA1549::BRAF da inviare",
  D.riga(D.COPERTURA.BRAF) === "Pannello RNA esteso: da inviare · FISH KIAA1549::BRAF: da inviare");
check("card MMR: IHC in sede, metilazione MLH1 e test germinale da inviare",
  D.IHC["IHC MMR: MLH1 · MSH2 · MSH6 · PMS2"].join() === "mmr,brafMmr,mlh1met,germ"
  && D.ESAMI.brafMmr.stato === "sede");
check("PD-L1: formulazione dello strumento PD-L1 (SP263 su indicazione dell'oncologo o invio; SP263 solo polmone, il resto a Niguarda; limiti; referto; SP142 non intercambiabile)",
  ["l22c3","l288"].every(id => D.ESAMI[id].stato === "invio" && D.ESAMI[id].nota === "solo polmone: SP263 in sede; altre sedi: Niguarda") && !/>90%/.test(D.PDL1_AVVISO)
  && ["quando il clone companion diagnostic richiesto è 22C3 o 28-8", "Solo nel polmone: alternativa in sede SP263 (Ventana), su indicazione dell'oncologo curante, oppure invio del clone companion a Niguarda",
      "In tutte le altre sedi: il clone companion si invia a Niguarda",
      "non equivale a intercambiabilità regolatoria formale, né a equivalenza clinico-decisionale vicino ai cutoff",
      "va documentato nel referto", "SP142 non è intercambiabile"].every(x => D.PDL1_AVVISO.includes(x))
  && D.PDL1_FONTI.length === 2);
const renderDispSrc = SOURCE.match(/function renderDisp\(ids\)\{[\s\S]*?\n\}/)[0];
const renderDisp = new Function("DISPONIBILITA", "esc", renderDispSrc + "\nreturn renderDisp;")(D, x => x);
const cardPdl1 = tutteLeEntry.find(e => e.genes.includes("PD-L1"));
const htmlPdl1 = renderDisp(D.IHC[cardPdl1.ihc.test]);
check("card PD-L1: il markup mostra avviso SP263, strumento PD-L1 e le due fonti Blueprint",
  htmlPdl1.includes(D.PDL1_AVVISO) && htmlPdl1.includes(D.PDL1_LINK) && D.PDL1_FONTI.every(u => htmlPdl1.includes(`href="${u}"`)));
check("home: pulsante che porta allo strumento PD-L1",
  /<a id="home-pdl1" href="https:\/\/infingardo\.github\.io\/PDL1\/"/.test(SOURCE));
const { cercaDisponibilita } = require("./extract.js");
const cerca = q => cercaDisponibilita(q, D);
check("«brca», «brca1», «brca2»: non nel pannello, test tumorale e germinale da inviare",
  ["brca","brca1","brca2"].every(q => { const r = cerca(q); return r.geni.length === 0 && r.fuori.length >= 1 && r.fuori.every(g => /^BRCA/.test(g)) && r.esami.includes("brca") && r.esami.includes("germ"); }), JSON.stringify(cerca("brca2")));
const brca = cerca("brca");
check("«brca»: elenco diagnosi dichiarato parziale e ogni pulsante porta alla sua diagnosi",
  brca.diagnosi.length >= 2 && SOURCE.includes("Diagnosi in elenco che lo richiedono (elenco parziale):") && brca.diagnosi.every(l => cercaDiagnosi(l).some(d => d.label === l)));
check("«kras»: sì nel pannello per SNV, dichiara cosa non legge",
  (() => { const r = cerca("kras"); return r.geni.length === 1 && r.geni[0].legge.includes("SNV/InsDel") && r.geni[0].nonLegge.includes("amplificazioni (CNV)") && r.fuori.length === 0; })());
check("«her2» trova ERBB2 nel pannello e gli esami HER2 in sede",
  (() => { const r = cerca("her2"); return r.geni.some(x => x.g === "ERBB2") && r.esami.includes("her2") && r.esami.includes("fishHer2"); })());
check("richiesta a più parole («mutazione KRAS», «fusione ROS1») trova il gene",
  cerca("mutazione KRAS").geni.some(x => x.g === "KRAS") && cerca("fusione ROS1").geni.some(x => x.g === "ROS1"));
check("«fgfr2b», «cldn18», «msi», «mgmt», «hrd», «tmb»: risposta con lo stato giusto",
  cerca("fgfr2b").esami.join() === "fgfr2b" && cerca("cldn18").esami.includes("cldn") && cerca("msi").geni.some(x => x.g === "MSI")
  && cerca("mgmt").esami.join() === "mgmt" && cerca("hrd").esami.includes("hrd") && cerca("tmb").esami.join() === "tmb");
check("testo sconosciuto o sotto 3 lettere: nessun «sì»; senza disponibilita.js restano gli avvisi sul pannello",
  ["zzzz","br"].every(q => { const r = cerca(q); return !r.geni.length && !r.fuori.length && !r.esami.length; })
  && cercaDisponibilita("brca", null).fuori.join() === "BRCA1,BRCA2"
  && SOURCE.includes("se è un gene, il pannello Diatech v3 non lo analizza; per un invio, da verificare"));
check("classe richiesta: «fusione BRAF», «amplificazione KRAS», «delezione CDKN2A», «espressione FGFR2» → non letta",
  [["fusione BRAF","BRAF"],["amplificazione KRAS","KRAS"],["delezione CDKN2A","CDKN2A"],["espressione FGFR2","FGFR2"]].every(([q,g]) => { const x = cerca(q).geni.find(y => y.g === g); return x && x.letta === false; }));
check("classe richiesta letta: «amplificazione MET», «fusione NTRK», «mutazione IDH» → sì",
  cerca("amplificazione MET").geni.some(x => x.g === "MET" && x.letta) && cerca("fusione NTRK").geni.length >= 2 && cerca("fusione NTRK").geni.every(x => x.letta) && cerca("mutazione IDH").geni.map(x => x.g).join() === "IDH1,IDH2");
check("«BAT25», «PDL1», «NGS», «delezione CDKN2A», «mgmt metilazione» hanno risposta",
  cerca("BAT25").geni.some(x => x.g === "BAT25") && cerca("PDL1").esami.join() === cerca("PD-L1").esami.join() && cerca("PDL1").esami.length === 4
  && cerca("NGS").esami.includes("ngs") && cerca("delezione CDKN2A").esami.includes("cdkn2a") && cerca("mgmt metilazione").esami.join() === "mgmt");
check("ricerca per gene: anche un gene assente ha una risposta esplicita",
  SOURCE.includes("Nessun gene trovato${q.length>=3?': se è un gene, il pannello Diatech v3 non lo analizza; per un invio, da verificare'"));
check("delezione/inserzione di esone = InsDel letta: «delezione esone 19 EGFR», «EGFR ex19del», «inserzione esone 20 ERBB2»",
  [["delezione esone 19 EGFR","EGFR"],["EGFR ex19del","EGFR"],["inserzione esone 20 ERBB2","ERBB2"],["KRAS G12C","KRAS"]].every(([q,g]) => cerca(q).geni.some(x => x.g === g && x.letta)),
  JSON.stringify(cerca("EGFR ex19del")));
check("metodo chiesto: «ROS1 FISH», «RET germinale», «metilazione MLH1» rispondono sull'esame, mai «sì nel pannello»",
  ["ROS1 FISH","RET germinale","metilazione MLH1"].every(q => cerca(q).geni.length === 0)
  && cerca("ROS1 FISH").esami.length === 0 && cerca("ROS1 FISH").metodo.soggetto === "ROS1"
  && cerca("RET germinale").esami.join() === "germ" && cerca("metilazione MLH1").esami.join() === "mlh1met");
check("metodo chiesto in elenco: «HER2 FISH», «BRAF immuno», «ihc ALK», «fish MDM2»",
  cerca("HER2 FISH").esami.join() === "fishHer2" && cerca("BRAF immuno").esami.includes("braf")
  && cerca("ihc ALK").esami.join() === "alk,alkAlk1" && cerca("fish MDM2").esami.join() === "fishMdm2");
check("germinale: solo i soggetti nominati nell'elenco; «EGFR/BRAF/KRAS germinale» restano non in elenco",
  ["EGFR germinale","BRAF germinale","KRAS germinale"].every(q => cerca(q).esami.length === 0 && cerca(q).metodo.soggetto)
  && ["BRCA germinale","RET germinale","Lynch germinale","test germinale"].every(q => cerca(q).esami.join() === "germ"));
check("«fusione MSI», «amplificazione MSI» non rispondono sì",
  ["fusione MSI","amplificazione MSI"].every(q => cerca(q).geni.every(x => x.letta === false)));
check("linfomi: «myc immuno», «fish bcl6», «IgH», «TCR» trovano l'esame in sede",
  cerca("myc immuno").esami.join() === "mycIhc" && cerca("fish bcl6").esami.join() === "fishLinf" && cerca("IgH").esami.includes("igh") && cerca("TCR").esami.join() === "tcr",
  JSON.stringify([cerca("myc immuno").esami, cerca("IgH").esami]));
check("gene del pannello (KRAS): elenca anche le diagnosi in cui compare; con una classe chiesta non le elenca",
  cerca("KRAS").diagnosi.length > 0 && cerca("fusione KRAS").diagnosi.length === 0,
  JSON.stringify(cerca("KRAS").diagnosi));
check("verdetto sulle fusioni: porta il limite su partner e breakpoint",
  /rilevata solo se partner e breakpoint rientrano nel disegno del kit \(verificare sul manuale Diatech\)<\/span>`:""}`\)/.test(require("fs").readFileSync(require("path").join(__dirname,"..","index.html"),"utf8")));
// Ghiandole salivari (WHO Head and Neck 5ª ed., capitolo 4, letto l'08/12/2026)
const SALIVARI = ["secretorio","mucoepidermoide","adenoidocistico","duttale_salivare","intraduttale_salivare","ex_pleomorfo","mioepiteliale_salivare","epimioepiteliale","mucinoso_salivare","adenoma_pleomorfo","basali_salivare","acinose_salivare","cellule_chiare_salivare","polimorfo_salivare","microsecretorio"];
const sal = q => cercaDiagnosi(q).map(d => d.id).sort().join();
check("«parotide», «ghiandole salivari», «salivari» elencano tutte le 15 voci salivari",
  ["parotide","ghiandole salivari","salivari","ghiandola sottomandibolare"].every(q => sal(q) === [...SALIVARI].sort().join()), sal("parotide"));
const diag = id => DIAGNOSI.find(d => d.id === id);
const cop = id => diag(id).alterazioni.map(coperturaAlterazione).join();
check("duttale salivare: copertura per classe (CNV/SNV coperte, PTEN delezione e AR no)",
  cop("duttale_salivare") === "coperta,coperta,coperta,coperta,parziale,coperta,coperta,coperta,non_coperta,parziale,parziale", cop("duttale_salivare"));
check("intraduttale con TUT1::ETV5; fusioni e amplificazioni PLAG1/HMGA2 su righe distinte",
  diag("intraduttale_salivare").alterazioni.some(a => a.alt.startsWith("TUT1::ETV5"))
  && ["ex_pleomorfo","adenoma_pleomorfo"].every(id => diag(id).alterazioni.some(a => a.classe === "cnv" && /Amplificazione.*HMGA2/.test(a.alt)) && diag(id).alterazioni.every(a => a.classe !== "fusions" || !/mplificazion/.test(a.alt))));
check("secretorio: MAML3 non coperta, MET e VIM::RET nel pannello fusioni", cop("secretorio") === "coperta,coperta,coperta,non_coperta,coperta", cop("secretorio"));
check("entità senza nulla nel pannello hanno esito 'no'",
  ["adenoma_pleomorfo","mioepiteliale_salivare","acinose_salivare","cellule_chiare_salivare","polimorfo_salivare","microsecretorio","adenoidocistico","mucoepidermoide"].every(id => esitoDi(id) === "no"));
check("mucinoso ed epiteliale-mioepiteliale: AKT1 e HRAS letti", esitoDi("mucinoso_salivare") === "si" && esitoDi("epimioepiteliale") === "si");
check("avvisi WHO: MAML2 da confermare, RET falsamente negativa, NFIB non specifico, ex adenoma pleomorfo",
  /confermata con PCR per MAML2 o NGS/.test(diag("mucoepidermoide").avviso) && /falsamente negativa con NCOA4::RET/.test(diag("intraduttale_salivare").avviso)
  && /NFIB da solo non è specifico/.test(diag("adenoidocistico").avviso) && /da soli non provano la malignità/.test(diag("ex_pleomorfo").avviso));
check("AR e S100 in sede, PLAG1 da inviare per NGS, NR4A3 e mammaglobina non in sede (da inviare)",
  stati(["arIhc","s100"], "sede") && stati(["plag1","nr4a3","mammaglobina"], "invio"));
check("ricerca «plag1»: fuori pannello, NGS esterno, diagnosi salivari",
  cerca("plag1").fuori.includes("PLAG1") && cerca("plag1").esami.includes("plag1") && cerca("plag1").diagnosi.includes("Carcinoma ex adenoma pleomorfo"), JSON.stringify(cerca("plag1")));
check("le voci salivari non compaiono per sedi diverse",
  sal("carcinoma duttale della mammella") === "" && sal("carcinoma a cellule acinose del pancreas") === "" && sal("adenocarcinoma mucinoso del colon") === "" && sal("carcinoma a cellule chiare del rene") === "");
check("le due pagine caricano disponibilita.js con percorso relativo",
  [SOURCE, complSrc].every(h => h.includes('<script src="./disponibilita.js"></script>')));
check("index.html mostra la disponibilità in home, nelle card e nella ricerca per diagnosi",
  SOURCE.includes('id="home-disp"') && SOURCE.includes('dispDi("IHC",e.ihc.test)') && SOURCE.includes('dispDi("COPERTURA",e.genes[0])') && SOURCE.includes('dispDi("ALTERNATIVE",a.alternativa)'));
check("se disponibilita.js non si carica le pagine non si bloccano",
  (SOURCE.match(/typeof DISPONIBILITA==="undefined"/g) || []).length === 4 && complSrc.includes('if(typeof DISPONIBILITA!=="undefined")'));
check("nessun referto parla di disponibilità in sede o invio",
  tutteLeEntry.every(e => !/in sede\b.*invi|da inviare|in house/i.test([e.referto, e.referto_diag, e.referto_pred].filter(Boolean).join(" "))));

/* ─────────────────────────────────────────────────────────────── */
console.log(`\n${"─".repeat(60)}\n  ${pass} passati, ${fail} falliti`);
if (fail) { console.log("\n  Difetti:"); failures.forEach(f => console.log(`    · ${f}`)); }
process.exitCode = fail ? 1 : 0;
