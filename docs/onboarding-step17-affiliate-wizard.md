# Onboarding Step 17A - Wizard Afiliat Extins

## Obiectiv
Extinderea fluxului de inrolare afiliat pentru colectare completa de date juridice, fiscale, sportive si operationale, astfel incat platforma sa poata sustine validarea administrativa si fluxurile de decont ulterioare.

## Modificari DB
- Migratie: `infra/db/007_step17_affiliate_wizard.sql`
  - extinde `affiliates.affiliate` cu:
    - forma juridica, adresa sediu, banca, CIS
    - reprezentant legal (cu hash CNP)
    - operator platforma
    - campuri profil public
    - declaratii obligatorii
    - lock campuri critice
  - adauga `affiliates.bank_directory`
  - adauga `affiliates.affiliate_platform_contract`
  - adauga `affiliates.affiliate_platform_obligation`
  - extinde `audit.document_type` cu `FISCAL_CERTIFICATE`, `AFFILIATE_LOGO`
- Seed banci: `infra/db/008_seed_step17_affiliate_wizard.sql`

## API public onboarding
- `GET /api/onboarding/public/affiliate-legal-forms`
- `GET /api/onboarding/public/affiliate-banks?search=&limit=`
- `POST /api/onboarding/public/affiliate-self-register`
  - include sporturi multiple
  - include declaratii obligatorii
  - include accept contract platforma
  - include document fiscal + sigla (metadata)

## API protejat afiliat
- `GET /api/onboarding/affiliate/profile?affiliateId=...`
- `POST /api/onboarding/affiliate/update-public-profile`

## Reguli implementate
- cod banca valid si activ in catalog
- minim un document fiscal + minim o sigla
- coduri sport unice per cerere
- contract platforma generat/acceptat la inrolare (`SC Footpool SRL`, comision `5%`)
- rolul `ROLE_AFFILIATE_MANAGER` si `affiliate_member` raman inactive pana la aprobarea administrativa

## Frontend minimal
- Formularul public de afiliat din `apps/web/index.html` si `apps/web/app.js` a fost extins pentru noile campuri:
  - date juridice/fiscale complete
  - selectie banca cu search
  - ramuri sportive multiple (format `COD|Nume`)
  - 2 seturi de documente metadata (fiscal + sigla)
  - declaratii legale obligatorii

## Verificare
- Build API: `npm.cmd run build` (OK)
- Validare sintaxa frontend: `node --check apps/web/app.js` (OK)

## Cerinte UX agreate pentru Step 17B (de implementat)
- La intrarea afiliatului in cont, pentru obligatii neachitate se afiseaza popup cu 2 optiuni:
  - `Confirma`
  - `Contest`
- Daca afiliatul apasa `Contest`, se deschide obligatoriu un camp de motiv (textarea) si actiunea nu se poate trimite fara motiv.
- In dashboard afiliat se afiseaza permanent:
  - statusul ultimelor 3 facturi de comision
  - venitul net estimat al afiliatului (diferenta de `95%` dupa comisionul de 5%)
