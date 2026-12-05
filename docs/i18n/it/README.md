# Git Revision Graph

[Documentazione in inglese](../../../README.md) · [Note della versione 1.8.0](1.8.0.md)

Git Revision Graph mostra rami, tag e cronologia delle unioni in un grafo interattivo. Puoi confrontare le revisioni e aprire le differenze nell’editor integrato di VS Code.

## Per iniziare

1. Installa [Git Revision Graph](https://marketplace.visualstudio.com/items?itemName=rodriguesvali.git-revision-graph). Servono VS Code 1.100.0 o successivo, Git e l’estensione Git integrata attiva.
2. Apri una cartella che contiene un repository Git e seleziona **Mostra il grafo delle revisioni Git** dalla barra degli strumenti del controllo del codice sorgente.
3. Seleziona una revisione per accedere alle azioni contestuali o fai clic su due revisioni tenendo premuto Ctrl o Cmd per confrontarle.

## Confronto e cronologia

- **Confronta con l’albero di lavoro** confronta la revisione selezionata con l’albero di lavoro corrente. Dai risultati puoi aprire le differenze di ogni file. L’esportazione di una patch comprende l’intero confronto, a prescindere da filtri e selezione.
- **Mostra cronologia**, nel menu di scelta rapida del grafo, mostra la cronologia dell’intervallo selezionato e i file modificati in ogni commit. Il grafo carica una porzione limitata della cronologia recente.

## Lingua e gestione del flusso di lavoro

Per cambiare lingua, esegui **Configure Display Language** dalla tavolozza dei comandi. L’inglese è la lingua predefinita e viene usato per i messaggi in attesa di traduzione.

Puoi attivare **Gestione del flusso di lavoro** per ogni repository dal menu **Visualizza** del grafo. Prima di creare un ramo, controlla il nome e l’anteprima dell’operazione. Su richiesta, un modello GitHub Copilot disponibile può generare un riepilogo del confronto.
