# Frontend Step 18 - Login Simplificat + Popup Comision

## Obiectiv
Finalizarea UX-ului cerut pentru:
- pagina de login simpla;
- separarea clara a fluxurilor de inrolare publica;
- popup afiliat pentru sold comision (`Confirm` / `Contest`);
- vizualizare dashboard comision in portal afiliat.

## Login simplificat
In `apps/web/index.html`:
- formular minimal:
  - `User`
  - `Parola`
  - buton `Login`
- doua butoane CTA sub login:
  - `Esti parinte/elev si vrei voucher sportiv? Apasa aici`
  - `Esti unitate sportiva si vrei sa accepti vouchere sportive? Apasa aici`
- formularele extinse de inrolare raman disponibile, dar sunt ascunse implicit si deschise la CTA.

## Popup comision afiliat
In `apps/web/index.html` + `apps/web/app.js`:
- popup modal afisat pentru obligatii active in status:
  - `PENDING_CONFIRMATION`
  - `OVERDUE`
- popup are exact 2 actiuni:
  - `Confirm`
  - `Contest`
- la `Contest` se deschide camp textarea pentru motiv.
- trimiterea contestatiei fara motiv este blocata in UI.

## Dashboard comision afiliat
In `apps/web/app.js`, ruta `/app/affiliate/dashboard`:
- widget dedicat cu:
  - obligatia activa (status, sume, scadenta),
  - ultimele 3 facturi de comision (status),
  - total brut/comision/net,
  - net calculat la `95%`.

## Endpoint-uri folosite
- `GET /api/settlement/affiliate/commission-dashboard`
- `POST /api/settlement/affiliate/confirm-obligation`
- `POST /api/settlement/affiliate/contest-obligation`

## Verificare
- `node --check apps/web/app.js` -> OK

