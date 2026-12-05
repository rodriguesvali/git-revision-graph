# Git Revision Graph

[Dokumentacja po angielsku](../../../README.md) · [Informacje o wersji 1.8.0](1.8.0.md)

Git Revision Graph pokazuje gałęzie, znaczniki i historię scaleń na interaktywnym grafie. Możesz porównywać rewizje i przeglądać zmiany we wbudowanym edytorze różnic VS Code.

## Pierwsze kroki

1. Zainstaluj [Git Revision Graph](https://marketplace.visualstudio.com/items?itemName=rodriguesvali.git-revision-graph). Wymagane są VS Code w wersji 1.100.0 lub nowszej, Git i aktywne wbudowane rozszerzenie Git.
2. Otwórz folder zawierający repozytorium Git i wybierz **Pokaż graf rewizji Git** na pasku narzędzi widoku Kontrola źródła.
3. Zaznacz jedną rewizję, aby wyświetlić dostępne działania, lub kliknij dwie rewizje z wciśniętym klawiszem Ctrl albo Cmd, aby je porównać.

## Porównanie i historia

- **Porównaj z drzewem roboczym** porównuje wybraną rewizję z bieżącym drzewem roboczym. W wynikach możesz otworzyć różnice dla poszczególnych plików. Eksport łatki obejmuje całe porównanie bez względu na filtry i zaznaczenie.
- **Pokaż historię** w menu kontekstowym grafu pokazuje historię wybranego zakresu i pliki zmienione w poszczególnych commitach. Graf wczytuje ograniczony fragment najnowszej historii.

## Język i zarządzanie przepływem pracy

Zmień język wyświetlania poleceniem **Configure Display Language** z palety poleceń. Domyślnym językiem jest angielski. Komunikaty czekające na tłumaczenie także są wyświetlane po angielsku.

Opcjonalne **Zarządzanie przepływem pracy** można włączyć dla poszczególnych repozytoriów w menu **Widok** grafu. Przed utworzeniem gałęzi możesz sprawdzić jej nazwę i podgląd operacji. Na żądanie podsumowanie porównania może przygotować dostępny model GitHub Copilot.
