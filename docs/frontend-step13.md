# Step 13 - Ecrane functionale pe roluri si rute

## Obiectiv
Extindere frontend de la shell minim (Step 12) la pagini functionale pe fiecare ruta de meniu, cu apeluri reale catre endpoint-urile existente.

## Implementare
- `apps/web/app.js` a fost extins cu un router hash-based care:
  - identifica ruta activa (`pathname + query`);
  - mapeaza ruta la un set de actiuni API;
  - genereaza formulare dinamice (query/body) pentru endpoint-uri;
  - executa cererile si afiseaza raspunsul JSON in pagina.
- `apps/web/index.html` include container dedicat de continut pe ruta (`#route-view`).
- `apps/web/styles.css` include stiluri pentru carduri de actiuni, formulare si output tehnic.

## Acoperire pe roluri
- Administrator: dashboard, import CSV, setup program cycle.
- Primarie/Subordonata: dashboard, eligibilitate, propuneri decont, batch-uri plata, export XML.
- Club/Afiliat: dashboard, grila pontaj, schimbari status pontaj, upload metadata document medical, inchidere luna, confirmare propuneri.
- Scoala: dashboard, validare elev.
- Elev/Parinte: dashboard informativ + fluxuri onboarding (endpoint-urile dedicate wallet/notificari nu exista in MVP backend curent).

## Testare
- Test UI automat cu Playwright pentru toate rolurile demo:
  - login;
  - navigare in meniu;
  - verificare aparitie carduri functionale pe rute cheie.
- Scriptul de capturi pe roluri ramane disponibil:
  - `python apps/web/scripts/capture_role_views.py`
