# Sport2Edu Web (Step 14)

Interfata web minima pentru rulare in browser, servita direct de API-ul NestJS.

Functionalitati:
- login cu email/parola;
- layout login simplificat (user/parola/login) + doua CTA-uri separate pentru:
  - inrolare parinte/elev voucher;
  - inrolare unitate sportiva pentru acceptare vouchere;
- detectare automata rol pe baza contractului `navigation` de la backend;
- deschidere automata in portalul si meniul rolului implicit (fara selector manual de rol la login);
- schimbare portal doar daca utilizatorul are mai multe roluri;
- logout si restaurare sesiune (cu refresh token).
- ecrane functionale pe rute de meniu:
  - administrare (import CSV, setup cycle);
  - municipalitate (eligibilitate, propuneri, batch-uri, export XML);
  - afiliat (scan voucher, grila pontaj, update status, upload document medical, inchidere luna, confirmare decont);
  - scoala (validare elev + lista cereri beneficiari + aprobare cerere);
  - parinte (dashboard informativ + wizard inscriere beneficiar + status cereri).
- popup comision afiliat (Confirm/Contest) cu motiv obligatoriu la contestare.
- inrolare publica extinsa:
  - formular self-register parinte/elev;
  - formular self-register afiliat cu metadata documente;
  - selectare scoala si afiliat din liste populate din API, cu search.
