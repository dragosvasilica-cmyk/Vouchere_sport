# Database Infrastructure

Acest folder va contine materialele tehnice legate de persistenta:
- decizii pentru scheme;
- migrari;
- seed-uri;
- configurari de conectare;
- note operationale pentru PostgreSQL.

Structura actuala:
- `001_init.sql` - schema initiala PostgreSQL pentru PASUL 2 (users, affiliates, schools, municipality, audit).
- `002_seed_step3_auth.sql` - seed minimal pentru testarea PASULUI 3 (auth/RBAC/onboarding scope).
- `003_step14_self_enrollment.sql` - extindere schema pentru selectie elev->afiliat la inrolare publica.
- `004_seed_step14_demo_data.sql` - seed extins demo (afiliati 1..5, scoli 1..5, elevi 1..5, utilizatori/roluri asociate).
- `005_step15_beneficiary_wizard.sql` - extindere schema pentru wizard inscriere beneficiar (strazi S2, dosar beneficiar, hash CNP elev).
- `006_seed_step15_beneficiary_wizard.sql` - seed lookup pentru strazi S2, clase scoala si ramura sport implicita BASCHET.
- `007_step17_affiliate_wizard.sql` - extindere schema pentru wizard afiliat (forma juridica, banca, CIS, declaratii, contract platforma, obligatii platforma).
- `008_seed_step17_affiliate_wizard.sql` - seed catalog banci pentru selectie afiliat.
- `009_step17b_commission_flow.sql` - extindere schema pentru fluxul de comision afiliat (contestare, confirmare, overdue, referinta factura).

Note:
- Modelul foloseste foreign keys in interiorul aceluiasi domeniu (schema).
- Intre domenii diferite se folosesc referinte logice (`*_ref`) pentru a pastra decuplarea si a facilita extragerea ulterioara in servicii separate.
