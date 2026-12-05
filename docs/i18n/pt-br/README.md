# Git Revision Graph

[Documentação em inglês](../../../README.md) · [Notas da versão 1.8.0](1.8.0.md)

O Git Revision Graph mostra branches, tags e o histórico de mesclagens em um grafo interativo. Compare revisões a partir do grafo e abra as alterações no editor de diferenças do VS Code.

## Primeiros passos

1. Instale o [Git Revision Graph](https://marketplace.visualstudio.com/items?itemName=rodriguesvali.git-revision-graph). Use o VS Code 1.100.0 ou mais recente, com o Git instalado e a extensão Git integrada ativa.
2. Abra uma pasta com um repositório Git e escolha **Abrir grafo de revisões Git** na barra de ferramentas do Controle do Código-Fonte.
3. Selecione uma revisão para ver as ações disponíveis ou clique em duas revisões com Ctrl ou Cmd pressionado para compará-las.

## Comparação e histórico

- **Comparar com a árvore de trabalho** compara a revisão selecionada com a árvore de trabalho atual. Abra as diferenças de cada arquivo nos resultados. O patch exportado inclui toda a comparação, independentemente dos filtros e da seleção.
- **Mostrar histórico**, no menu de contexto do grafo, exibe o histórico do intervalo escolhido e os arquivos alterados em cada commit. O grafo carrega uma parte limitada do histórico recente.

## Idioma e Governança de Fluxo

Para trocar o idioma da interface, execute **Configure Display Language** na Paleta de Comandos. O inglês é o idioma padrão e aparece nas mensagens que ainda aguardam tradução.

Ative a **Governança de fluxo** por repositório no menu **Visualização** do grafo. Confira o nome da branch e a prévia da operação antes de criá-la. O resumo da comparação com IA é gerado sob demanda com um modelo disponível do GitHub Copilot.
