# STATO

**Lavoro in corso:** giro di verifica regolatoria di dicembre 2026 (`verifica_fonti_2026-12.md`). Branch `verifica-regolatoria-2026-12`.
- **Fatto (05/12/2026):** blocco 1 NSCLC, commit `1ae11d1`:
  - card 447 (MET) e 452 (ERBB2) corrette, con `last_review` 2026-12;
  - `GENE_DESC.MET` e `GENE_DESC.ERBB2` allineati alle card;
  - pralsetinib: il ritiro dell'AIC EU è già dichiarato ovunque, nessuna discordanza;
  - `/verify-agent` arrivato a convergenza in 3 round.
- **Non pushato:** il push lo decide Filippo. `STATO.md` non è committato.
- **Da fare:**
  - blocco 2 CRC (KRAS G12C nel CRC, card 440 POLE);
  - poi gastrico, mammella (inavolisib), melanoma, pancreas/vie biliari, GIST, tiroide, SNC, agnostiche;
  - nella card agnostica RET (506) c'è solo FDA, ma l'EPAR Retsevmo ha un'indicazione agnostica EU: da verificare nel blocco agnostiche.
- **Decisioni prese:**
  - PD-L1 escluso dal giro;
  - il gruppo B è controllato solo nel testo;
  - ESMO e AIOM «non reperito», con un passaggio unico più avanti sui PDF forniti da Filippo;
  - NCCN «non consultato (accesso riservato)»;
  - contraddizione lazertinib C(nn)/H lasciata aperta di proposito.
- **Test:** `node test/consultazione.test.js` → 207 passati, 0 falliti (05/12/2026).
