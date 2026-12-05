# Git Revision Graph

[Dokumentation auf Englisch](../../../README.md) · [Versionshinweise zu 1.8.0](1.8.0.md)

Git Revision Graph zeigt Branches, Tags und den Verlauf von Zusammenführungen in einem interaktiven Graphen. Sie können Revisionen vergleichen und direkt zum integrierten Diff-Editor wechseln.

## Erste Schritte

1. Installieren Sie [Git Revision Graph](https://marketplace.visualstudio.com/items?itemName=rodriguesvali.git-revision-graph). Sie benötigen VS Code ab Version 1.100.0, Git und die aktive integrierte Git-Erweiterung.
2. Öffnen Sie einen Ordner mit einem Git-Repository und wählen Sie in der Symbolleiste der Quellcodeverwaltung **Git-Revisionsgraph anzeigen**.
3. Wählen Sie eine Revision für Kontextaktionen aus. Zum Vergleichen klicken Sie mit gedrückter Strg- oder Cmd-Taste auf zwei Revisionen.

## Vergleiche und Verlauf

- **Mit dem Arbeitsbaum vergleichen** vergleicht die gewählte Revision mit dem aktuellen Arbeitsbaum. Öffnen Sie im Vergleichsergebnis den Diff einer Datei. Ein Patch enthält den gesamten Vergleich, unabhängig von Filtern oder Auswahl.
- **Verlauf anzeigen** im Kontextmenü des Graphen zeigt den ausgewählten Verlauf und die in jedem Commit geänderten Dateien. Der Graph lädt einen begrenzten Ausschnitt des jüngeren Verlaufs.

## Anzeigesprache und Workflow-Verwaltung

Wechseln Sie die Anzeigesprache in der Befehlspalette mit **Configure Display Language**. Englisch ist die Standardsprache und dient als Rückfall für noch nicht übersetzte Meldungen.

Die optionale **Workflow-Verwaltung** lässt sich pro Repository im Menü **Ansicht** des Graphen aktivieren. Prüfen Sie den Branchnamen und die Vorschau, bevor Sie einen Branch erstellen. Eine KI-Zusammenfassung des Vergleichs wird auf Anforderung mit einem verfügbaren GitHub-Copilot-Modell erstellt.
