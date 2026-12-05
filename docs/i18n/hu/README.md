# Git Revision Graph

[Angol dokumentáció](../../../README.md) · [Az 1.8.0 kiadás újdonságai](1.8.0.md)

A Git Revision Graph interaktív gráfban jeleníti meg az ágakat, a címkéket és az egyesítések előzményeit. A revíziók összehasonlíthatók, a módosítások pedig megnyithatók a VS Code beépített összehasonlító szerkesztőjében.

## Első lépések

1. Telepítse a [Git Revision Graph](https://marketplace.visualstudio.com/items?itemName=rodriguesvali.git-revision-graph) bővítményt. A használatához legalább VS Code 1.100.0, Git és aktív beépített Git-bővítmény szükséges.
2. Nyisson meg egy Git-tárolót tartalmazó mappát, majd a Forráskezelés eszköztárán válassza a **Git-revíziógráf megjelenítése** parancsot.
3. Jelöljön ki egy revíziót a helyi műveletekhez, vagy kattintson két revízióra a Ctrl vagy a Cmd billentyű nyomva tartásával az összehasonlításhoz.

## Összehasonlítás és előzmények

- Az **Összehasonlítás a munkafával** a kiválasztott revíziót az aktuális munkafával veti össze. Az eredményekből megnyithatók az egyes fájlok eltérései. A patch exportálásakor a teljes összehasonlítás bekerül a fájlba, a szűréstől és a kijelöléstől függetlenül.
- A gráf helyi menüjében az **Előzmények megjelenítése** megmutatja a kiválasztott tartomány előzményeit és a commitokban módosított fájlokat. A gráf a közelmúlt előzményeinek egy korlátozott részét tölti be.

## Nyelv és munkafolyamat-kezelés

A megjelenítés nyelve a parancspalettán a **Configure Display Language** paranccsal váltható. Az angol az alapértelmezett nyelv, és a még le nem fordított üzenetek is angolul jelennek meg.

A **Munkafolyamat-kezelés** tárolónként kapcsolható be a gráf **Nézet** menüjében. Ág létrehozása előtt ellenőrizhető a név és a művelet előnézete. Kérésre egy elérhető GitHub Copilot-modell összefoglalhatja az összehasonlítást.
