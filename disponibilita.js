/* Disponibilità degli esami in ASST (FBF e Sacco). Unico punto da aggiornare.
   Usato da index.html, test-complementari.html e dai test.

   stato: "sede"       = si esegue in ASST;
          "invio"      = si manda fuori;
          "verificare" = disponibilità non confermata: non presumerla.
   Fonte: indicazioni di Filippo dell'08/12/2026 e lista anticorpi FBF/Sacco. */
(function (root) {
  const AGGIORNATO = "08/12/2026";
  const STATO_LBL = { sede: "in sede", invio: "da inviare", verificare: "da verificare" };
  const s = (nome, nota) => ({ nome, stato: "sede", nota });
  const i = (nome, nota) => ({ nome, stato: "invio", nota });
  const v = (nome, nota) => ({ nome, stato: "verificare", nota });

  const ESAMI = {
    ngs: s("NGS Diatech v3 (SNV/InsDel, fusioni, CNV, MSI)"),
    her2: s("IHC HER2"),
    fishHer2: s("FISH HER2"),
    mmr: s("IHC MMR (MLH1, MSH2, MSH6, PMS2)"),
    brafMmr: s("IHC BRAF V600E nei casi MMR dubbi", "solo colon-retto; se l'immuno è equivoca: NGS"),
    sp263: s("IHC PD-L1 SP263"),
    sp142: s("IHC PD-L1 SP142"),
    alk: s("IHC ALK D5F3", "Sacco"),
    braf: s("IHC BRAF V600E (VE1)"),
    idh1: s("IHC IDH1 R132H"),
    cldn: s("IHC Claudina 18", "companion diagnostic, clone 43-14A"),
    cd117: s("IHC CD117"),
    dog1: s("IHC DOG1"),
    cd34: s("IHC CD34"),
    p53: s("IHC p53"),
    ini1: s("IHC INI1"),
    stat6: s("IHC STAT6"),
    arIhc: s("IHC AR (recettore degli androgeni)"),
    s100: s("IHC S100"),
    mycIhc: s("IHC MYC (C-MYC)", "linfomi B: prima l'immuno, poi la FISH"),
    bcl2Ihc: s("IHC BCL2"),
    bcl6Ihc: s("IHC BCL6"),
    fishLinf: s("FISH MYC, BCL2, BCL6"),
    igh: s("Clonalità IgH (PCR)"),
    tcr: s("Clonalità TCR (PCR)"),
    mdm2ihc: s("IHC MDM2"),
    cdk4ihc: s("IHC CDK4"),

    l22c3: i("IHC PD-L1 22C3", "alternativa in sede: SP263, non stabilita in tutte le sedi"),
    l288: i("IHC PD-L1 28-8", "alternativa in sede: SP263, non stabilita in tutte le sedi"),
    sdhb: i("IHC SDHB"),
    ss18ssx: i("IHC SS18-SSX"),
    tfe3ihc: i("IHC TFE3"),
    mybihc: i("IHC MYB"),
    fishMdm2: i("FISH MDM2"),
    fishEwsr1: i("FISH EWSR1"),
    fishSs18: i("FISH SS18"),
    fishDdit3: i("FISH DDIT3"),
    fishFoxo1: i("FISH FOXO1"),
    fishPdgfb: i("FISH PDGFB"),
    fishTfe3: i("FISH TFE3"),
    fishMaml2: i("FISH MAML2"),
    fishMyb: i("FISH MYB"),
    c1p19q: i("Codelezione 1p/19q"),
    cdkn2a: i("Delezione omozigote CDKN2A/B"),
    rna: i("Pannello RNA esteso"),
    brca: i("BRCA1/2 tumorale"),
    hrd: i("Test HRD"),
    germ: i("Test germinali (Lynch, RET, APC, BRCA)"),
    mlh1met: i("Metilazione MLH1"),
    mgmt: i("Metilazione MGMT"),
    tmb: i("TMB formale"),
    foxl2: i("FOXL2 mirato"),
    plag1: i("PLAG1 (NGS)"),

    fishKiaa: i("FISH KIAA1549::BRAF"),
    p710: i("Profilo +7/−10"),
    fishUsp6: i("FISH USP6"),
    fos: i("FOS (IHC o FISH)"),
    fgfr2b: i("IHC FGFR2b"),
    dpyd: i("DPYD germinale"),
    nr4a3: i("IHC NR4A3"),
    mammaglobina: i("IHC mammaglobina"),
  };

  const PDL1_AVVISO = "PD-L1: quando il clone companion diagnostic richiesto è 22C3 o 28-8, non è disponibile in sede. Alternativa in sede: SP263 (Ventana), su indicazione dell'oncologo curante, oppure invio esterno del clone companion. L'intercambiabilità dipende dalla sede: supportata nel polmone (studi Blueprint, solo polmone) e, con studi piccoli, nel testa-collo; limitata a un solo studio in esofago squamoso, uroteliale (22C3) e melanoma (28-8); non stabilita in gastrico, TNBC, cervice (22C3) e uroteliale (28-8). Fuori da polmone e testa-collo: inviare il clone companion, salvo che l'oncologo accetti SP263 conoscendone il limite. SP263 non è il companion diagnostic del trial: la concordanza analitica non equivale a intercambiabilità regolatoria formale, né a equivalenza clinico-decisionale vicino ai cutoff. L'uso del clone alternativo va documentato nel referto. SP142 non è intercambiabile.";
  const PDL1_FONTI = ["https://doi.org/10.1016/j.jtho.2016.11.2228", "https://doi.org/10.1016/j.jtho.2018.05.013"];
  const PDL1_LINK = "https://infingardo.github.io/PDL1/";

  /* Le chiavi sono le stringhe esatte usate nelle pagine: un test controlla che
     ogni test consigliato sia mappato. */
  const IHC = {
    "IHC CD117 (c-KIT) · DOG1 · CD34": ["cd117", "dog1", "cd34"],
    "IHC CLDN18 (Ventana RxDx — clone 43-14A)": ["cldn"],
    "IHC HER2 + FISH (se 2+)": ["her2", "fishHer2"],
    "IHC HER2 + FISH (se 2+) — almeno 5-7 biopsie": ["her2", "fishHer2"],
    "IHC MMR: MLH1 · MSH2 · MSH6 · PMS2": ["mmr", "brafMmr", "mlh1met", "germ"],
    "IHC PD-L1 (22C3 / 28-8 / SP263 — platform-specific)": ["sp263", "l22c3", "l288"],
    "IHC anti-ALK (clone D5F3 Ventana — Benchmark)": ["alk"],
    "IHC anti-BRAF V600E (clone VE1)": ["braf"],
    "IHC anti-IDH1 R132H (clone H09)": ["idh1"],
  };

  const ALTERNATIVE = {
    "FISH DDIT3": ["fishDdit3"],
    "IHC AR": ["arIhc"],
    "IHC HER2; FISH HER2": ["her2", "fishHer2"],
    "IHC NR4A3": ["nr4a3"],
    "PLAG1: NGS esterno": ["plag1"],
    "PLAG1/HMGA2: NGS esterno": ["plag1", "rna"],
    "FISH SS18; pannello RNA esteso": ["fishSs18", "rna"],
    "FISH EWSR1": ["fishEwsr1"],
    "FISH EWSR1 break-apart; pannello RNA esteso": ["fishEwsr1", "rna"],
    "FISH FOXO1": ["fishFoxo1"],
    "FISH MAML2": ["fishMaml2"],
    "FISH MDM2": ["fishMdm2"],
    "FISH MDM2; IHC CDK4 solo come supporto": ["fishMdm2", "cdk4ihc"],
    "FISH MYB; IHC MYB (non specifica)": ["fishMyb", "mybihc"],
    "FISH break-apart PDGFB o pannello RNA esteso": ["fishPdgfb", "rna"],
    "IHC ALK": ["alk"],
    "IHC INI1 (perdita)": ["ini1"],
    "IHC MLH1/PMS2/MSH2/MSH6": ["mmr"],
    "IHC SDHB; consulenza genetica": ["sdhb"],
    "IHC SS18-SSX / SSX C-term; FISH SS18": ["ss18ssx", "fishSs18"],
    "IHC STAT6 nucleare": ["stat6"],
    "IHC TFE3; FISH TFE3": ["tfe3ihc", "fishTfe3"],
    "IHC VE1": ["braf"],
    "IHC p53": ["p53"],
    "IHC/FISH TFE3": ["tfe3ihc", "fishTfe3"],
    "Pannello RNA esteso": ["rna"],
    "Pannello RNA esteso / FISH": ["rna", "fishKiaa"],
    "Test BRCA tumorale/germinale; test HRD": ["brca", "germ", "hrd"],
    "Test BRCA1/BRCA2 tumorale/germinale": ["brca", "germ"],
    "Test germinale APC se sospetto clinico": ["germ"],
    "Test mutazionale mirato FOXL2": ["foxl2"],
  };

  /* Card con avviso di copertura del pannello, per gene. */
  const COPERTURA = {
    FGFR2: ["fgfr2b"],
    BRAF: ["rna", "fishKiaa"],
    CDKN2A: ["cdkn2a"],
  };

  /* test-complementari.html, per nome del test. */
  const COMPLEMENTARI = {
    "Metilazione del promotore MLH1": ["mlh1met"],
    "Metilazione del promotore MGMT": ["mgmt"],
    "Codelezione interi bracci 1p/19q": ["c1p19q"],
    "CDKN2A/B delezione omozigote": ["cdkn2a"],
    "Profilo cromosomico +7/−10": ["p710"],
    "Riarrangiamenti MYC, BCL2 e BCL6": ["mycIhc", "bcl2Ihc", "bcl6Ihc", "fishLinf"],
    "Amplificazione MDM2": ["fishMdm2", "mdm2ihc", "cdk4ihc"],
    "Fusione SS18::SSX": ["ss18ssx", "fishSs18", "rna"],
    "Riarrangiamento DDIT3": ["fishDdit3", "rna"],
    "Fusioni EWSR1::ETS (Ewing)": ["fishEwsr1", "rna"],
    "Fusione KIAA1549::BRAF": ["rna"],
    "Riarrangiamento USP6": ["fishUsp6", "rna"],
    "FOS nella fascite/miosite proliferativa": ["fos", "rna"],
  };

  const etichetta = id => {
    const e = ESAMI[id];
    return `${e.nome}: ${STATO_LBL[e.stato]}${e.nota ? ` (${e.nota})` : ""}`;
  };
  const riga = ids => (ids || []).map(etichetta).join(" · ");
  const perStato = stato => Object.keys(ESAMI).filter(id => ESAMI[id].stato === stato)
    .map(id => ESAMI[id].nome + (ESAMI[id].nota ? ` (${ESAMI[id].nota})` : ""));

  const api = { AGGIORNATO, STATO_LBL, ESAMI, IHC, ALTERNATIVE, COPERTURA, COMPLEMENTARI,
    PDL1_AVVISO, PDL1_FONTI, PDL1_LINK, etichetta, riga, perStato };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DISPONIBILITA = api;
})(this);
