# Sport2Edu Execution Protocol

## Permanent pre-step rule

Inainte de fiecare pas de implementare, agentul trebuie sa execute automat un `pre-step check` tehnic, fara a cere aprobare separata.

## Pre-step check minimum scope

1. Verifica starea curenta a codului si a documentelor de pas.
2. Verifica dependentele dintre pasul urmator si ce este deja implementat.
3. Identifica ce trebuie facut in interesul aplicatiei inainte de pasul urmator:
   - blocaje tehnice;
   - lipsuri de consistenta;
   - riscuri de date, securitate sau flux.
4. Daca exista prerechizite critice, le implementeaza mai intai.
5. Abia dupa aceea continua cu pasul principal.

## Expected output in each step

La inceputul fiecarui pas, agentul va mentiona pe scurt ca pre-step check-ul a fost executat si ce decizii prerechizit au fost luate.
