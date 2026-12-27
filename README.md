# Prueba de concepto

1. Descomprima toda la carpeta.
2. En Windows, ejecute `iniciar_servidor.bat`.
3. Edite `plantillas/plantilla_proyectos_cronograma.xlsx`.
4. Mantenga idéntico `id_proyecto` en PROYECTOS, CRONOGRAMA y la geometría.
5. Convierta la planilla con `python herramientas/excel_a_json.py plantillas/plantilla_proyectos_cronograma.xlddsx`.

GeoJSON es el formato recomendado para publicación. KML y KMZ pueden cargarse desde el botón del visor. Las bibliotecas y el mapa base se cargan desde internet.
