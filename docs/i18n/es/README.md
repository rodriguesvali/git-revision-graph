# Git Revision Graph

[Documentación en inglés](../../../README.md) · [Notas de la versión 1.8.0](1.8.0.md)

Git Revision Graph muestra las ramas, las etiquetas y el historial de fusiones en un gráfico interactivo. Desde ahí puedes comparar revisiones y abrir los cambios en el editor de diferencias de VS Code.

## Primeros pasos

1. Instala [Git Revision Graph](https://marketplace.visualstudio.com/items?itemName=rodriguesvali.git-revision-graph). Necesitas VS Code 1.100.0 o posterior, Git y la extensión de Git integrada activa.
2. Abre una carpeta con un repositorio Git y selecciona **Ver gráfico de revisiones de Git** en la barra de herramientas de Control de código fuente.
3. Selecciona una revisión para ver sus acciones o haz clic en dos revisiones con Ctrl o Cmd para compararlas.

## Comparación e historial

- **Comparar con el árbol de trabajo** compara la revisión seleccionada con el árbol de trabajo actual. En los resultados puedes abrir las diferencias de cada archivo. Al exportar un parche se incluye toda la comparación, con independencia de los filtros y la selección.
- **Mostrar historial**, en el menú contextual del gráfico, muestra el historial del intervalo elegido y los archivos modificados en cada commit. El gráfico carga un tramo limitado del historial reciente.

## Idioma y gestión del flujo de trabajo

Cambia el idioma de la interfaz desde la paleta de comandos con **Configure Display Language**. El inglés se usa como idioma predeterminado y para los mensajes que aún no se han traducido.

Activa la opción **Gestión del flujo de trabajo** para cada repositorio desde el menú **Vista** del gráfico. Puedes revisar el nombre y la vista previa de la operación antes de crear una rama. El resumen de la comparación con IA se genera bajo petición con un modelo disponible de GitHub Copilot.
