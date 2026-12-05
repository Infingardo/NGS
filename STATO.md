# STATO

**Lavoro in corso:** giro di verifica regolatoria di dicembre 2026 (`verifica_fonti_2026-12.md`), in autonomia su tutti i blocchi (regole di Filippo del 05/12/2026: applico formulazione regolatoria, last_review e correzioni contraddette da fonte; mi fermo per aggiunte di farmaci/indicazioni, nuove card, rimozioni, stati negativi senza fonte). Niente push.
- **Fatto:** blocco 1 NSCLC (in main, pubblicato). Blocco 2 CRC sul branch `verifica-regolatoria-2026-12-crc`: P1 (card 440 POLE) e P2 (card 438 ERBB2) applicate; /verify-agent convergente al round 3. Blocco 3 gastrico: card 460 MSI corretta (EMA: pembrolizumab dopo almeno una terapia, solo gastrico); /verify-agent convergente con riserve al round 4 (badge «FDA I linea» rimesso a Filippo).
- **In attesa di OK:** P3, card 441 MSI (nivolumab + ipilimumab; dostarlimab L. 648/96). Diff e test in `~/.claude/verify-agent/runs/NGS-20261205-170346/proposta_441_*.diff`, non applicati.
- **Aperti CRC:** aifa.gov.it HTTP 502 il 05/12/2026: non lette Det. Pres. 521/530-2026 (Opdivo/Yervoy I linea) e determina Erbitux 2016.
- **Da fare:** mammella (inavolisib), melanoma, pancreas/vie biliari, GIST, tiroide, SNC, agnostiche (card 506 RET: solo FDA, EPAR Retsevmo con indicazione agnostica EU). Alla fine: elenco unico di ciò che aspetta l'OK.
- **Decisioni prese:** PD-L1 escluso; gruppo B solo testo; ESMO/AIOM «non reperito» (passaggio unico sui PDF di Filippo); NCCN «non consultato (accesso riservato)»; lazertinib C(nn)/H aperta; POLE «non reperita» (non «non autorizzato»); KRAS G12C CRC lacuna senza card.
- **Test:** `node test/consultazione.test.js` → 214/0 (05/12/2026, dopo il blocco gastrico).
