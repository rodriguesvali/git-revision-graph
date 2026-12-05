# Git Revision Graph

[Documentation en anglais](../../../README.md) · [Notes de la version 1.8.0](1.8.0.md)

Git Revision Graph affiche les branches, les balises et l’historique des fusions dans un graphe interactif. Vous pouvez comparer les révisions et ouvrir les différences dans l’éditeur intégré à VS Code.

## Premiers pas

1. Installez [Git Revision Graph](https://marketplace.visualstudio.com/items?itemName=rodriguesvali.git-revision-graph). Il faut VS Code 1.100.0 ou une version ultérieure, Git et l’extension Git intégrée activée.
2. Ouvrez un dossier contenant un dépôt Git, puis choisissez **Afficher le graphe des révisions Git** dans la barre d’outils du contrôle du code source.
3. Sélectionnez une révision pour accéder à ses actions. Pour en comparer deux, cliquez sur chacune en maintenant Ctrl ou Cmd enfoncée.

## Comparaison et historique

- **Comparer avec l’arbre de travail** compare la révision sélectionnée avec l’arbre de travail actuel. Dans les résultats, ouvrez les différences fichier par fichier. L’export d’un patch inclut toute la comparaison, quels que soient les filtres et la sélection.
- **Afficher l’historique**, dans le menu contextuel du graphe, présente l’historique de la plage choisie et les fichiers modifiés dans chaque commit. Le graphe charge une portion limitée de l’historique récent.

## Langue et gestion du workflow

Pour changer la langue d’affichage, utilisez **Configure Display Language** dans la palette de commandes. L’anglais sert de langue par défaut et pour les messages en attente de traduction.

Vous pouvez activer la **Gestion du workflow** pour chaque dépôt dans le menu **Affichage** du graphe. Vérifiez le nom de la branche et l’aperçu de l’opération avant la création. Sur demande, un modèle GitHub Copilot disponible peut produire un résumé de la comparaison.
