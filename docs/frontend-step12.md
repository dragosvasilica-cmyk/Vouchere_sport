# Step 12 - Frontend minimal cu detectare automata de rol

## Obiectiv
Activare rulare din browser pentru MVP, fara selectie manuala de rol la login. Portalul se alege automat din contractul `navigation` livrat de backend.

## Implementare
- API-ul NestJS serveste static `apps/web` pe acelasi host/port.
- Frontendul (`index.html`, `styles.css`, `app.js`) realizeaza:
  - login (`POST /api/auth/login`);
  - restaurare sesiune (`GET /api/auth/me`, `GET /api/auth/navigation`);
  - refresh token automat la `401` (`POST /api/auth/refresh`);
  - logout (`POST /api/auth/logout`);
  - deschidere automata in portalul/ruta implicita;
  - randare meniu pe baza `navigation.portals[].menu`.

## Comportament de rol
- Utilizatorul nu selecteaza rolul in formularul de login.
- Dupa autentificare:
  - se foloseste `defaultPortalKey` + `defaultLandingPath`;
  - daca userul are mai multe roluri/portaluri, poate comuta ulterior intre ele din selector.

## Limite curente
- Ecranul este intentionat minimal (nu implementeaza inca pagini functionale pentru fiecare item de meniu).
- Rutarea este hash-based pentru a evita dependente suplimentare si configurari SPA complexe.
