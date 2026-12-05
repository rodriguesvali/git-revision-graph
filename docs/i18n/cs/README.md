# Git Revision Graph

[Dokumentace v angličtině](../../../README.md) · [Poznámky k verzi 1.8.0](1.8.0.md)

Git Revision Graph zobrazuje větve, značky a historii sloučení v interaktivním grafu. Revize můžete porovnávat a z grafu přecházet do vestavěného zobrazení rozdílů v editoru.

## Začínáme

1. Nainstalujte rozšíření [Git Revision Graph](https://marketplace.visualstudio.com/items?itemName=rodriguesvali.git-revision-graph). Potřebujete VS Code 1.100.0 nebo novější, Git a aktivní vestavěné rozšíření Git.
2. Otevřete složku s repozitářem Git a na panelu Správa zdrojového kódu zvolte **Zobrazit graf revizí Gitu**.
3. Vyberte jednu revizi pro kontextové akce nebo klikněte na dvě revize s klávesou Ctrl či Cmd pro porovnání.

## Porovnání a historie

- Příkaz **Porovnat s pracovním stromem** porovná vybranou revizi s aktuálním pracovním stromem. Ve výsledcích otevřete rozdíl konkrétního souboru. Export patche zahrnuje celé porovnání bez ohledu na filtr a výběr.
- Příkaz **Zobrazit historii** v kontextové nabídce grafu zobrazí historii vybraného rozsahu a soubory změněné v jednotlivých commitech. Graf načítá omezené okno nedávné historie.

## Jazyk a správa pracovního toku

Jazyk rozšíření nastavíte v paletě příkazů pomocí **Configure Display Language**. Výchozím jazykem je angličtina, která se používá i pro dosud nepřeložené zprávy.

Volitelnou funkci **Správa pracovního toku** zapnete v nabídce **Zobrazení** grafu pro konkrétní repozitář. Před vytvořením větve můžete zkontrolovat její název a náhled operace. Shrnutí porovnání pomocí AI se vytváří na vyžádání s dostupným modelem GitHub Copilot.
