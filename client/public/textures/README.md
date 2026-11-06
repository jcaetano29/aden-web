# Materiales de Aden

## Terrenos y acabado — 6 de noviembre de 2026

`aden-terrain-atlas-v2.png` es arte original generado con ImageGen: 1254 × 1254,
cuadrícula 2 × 2 de pasto con trébol, suelo de bosque, grava y basalto. Cada celda
dispone de 627 × 627 píxeles de origen; el cliente prepara mapas de 512 × 512.
La iluminación se mantiene difusa y el detalle pequeño para una superficie de
aproximadamente tres unidades de mundo por repetición. El terreno también añade
una variación suave de color en coordenadas de mundo para romper la uniformidad.

Ambos atlas se descargan en paralelo. El nuevo reemplaza solamente los cuatro
terrenos; si falla, se conserva el atlas original, y si tampoco está disponible,
se utilizan las texturas procedurales. Las celdas del atlas original pueden tener
dimensiones fraccionarias: su tamaño de imagen no necesita ser múltiplo de cuatro.
Los mapas de rugosidad modulan suavemente la rugosidad nominal del material para
evitar que piedra, madera y metal parezcan excesivamente pulidos. El relieve es
moderado y sigue siendo una aproximación artística derivada del color.

La luz de entorno prefiltrada se genera una vez al iniciar; añade reflejos suaves
a los materiales existentes. No requiere descargar un HDRI ni agregar luces con
sombras por fotograma.

Prompt del nuevo atlas: cuadrícula regular 2 × 2 sin separadores ni texto;
pasto corto natural con trébol pequeño y musgo, tierra de bosque con hojarasca
fina y raíces pequeñas, grava de piedra gris cálida, roca volcánica oscura sin
grietas luminosas. Vista cenital ortográfica, iluminación difusa uniforme sin
sombras horneadas, variación orgánica y detalle coherente con un RPG medieval.

## Atlas original

`aden-material-atlas.png` es un atlas original generado con la herramienta integrada
de imágenes de Codex el 20 de septiembre de 2026. No contiene recursos extraídos
de Lineage II ni MU Online. Los modelos KayKit conservan sus licencias originales
en `../models/LICENSES.md`.

La cuadrícula 4 × 4 se lee de izquierda a derecha, de arriba abajo:

1. Sillería, madera, pizarra, paja.
2. Revoque, adoquín, tela ornamental, piedra con musgo.
3. Pasto, tierra de bosque, escombros, basalto volcánico.
4. Acero grabado, cuero, hojas, hueso.

El cliente descarga el atlas una sola vez y prepara mapas de color, relieve y
rugosidad de 512 × 512 por material. El relieve es una aproximación derivada de la
luminancia, no una reconstrucción física de la superficie. Los bordes opuestos
se mezclan en una franja estrecha para permitir repetición. Los colores usan sRGB;
los datos de relieve/rugosidad permanecen lineales. Si la carga falla o supera
15 segundos se utilizan materiales procedurales.

Los personajes conservan su textura de colores y sus UV originales. Un shader
añade detalle triplanar en coordenadas del modelo y distingue metal, tela, cuero
y hueso según el color base. Es una aproximación artística: las proporciones y
las siluetas de los modelos siguen siendo las originales.

## Prompt utilizado (herramienta integrada, sin CLI)

Create a production game texture atlas, exactly square image, a perfectly regular
4 by 4 grid of 16 square material tiles, edge-to-edge with absolutely NO gaps,
borders, labels, text, objects or perspective. Each tile occupies exactly 25
percent of width and height. High fidelity realistic medieval dark fantasy MMORPG
surface textures inspired by Lineage II. All surfaces orthographic straight on,
uniform diffuse lighting, no cast shadows, no vignettes. Each individual square
is a repeatable material texture. Row 1 left to right: weathered gray limestone
ashlar masonry with narrow mortar; dark aged oak vertical planks with grain;
overlapping blue gray slate roof shingles; warm dry bundled thatch. Row 2: aged
ivory lime plaster; irregular pale gray medieval flagstone pavement tightly
fitted; burgundy woven fabric subtle gold filigree; cracked ancient stone with
moss in crevices. Row 3: natural desaturated green grass mixed with earth and fine
dry leaves viewed directly overhead; dark forest earth with scattered leaves
roots moss viewed overhead; gray ruined gravel ground with small rubble viewed
overhead; black volcanic basalt with very subtle deep ember fissures viewed
overhead. Row 4: aged brushed silver steel with small engraved fantasy scrollwork;
dark brown worn leather with fine grain; dense natural olive green leaf surface;
aged ivory bone with fine cracks. Fine rich microdetail, natural organic variation,
restrained medieval palette. This is ONE functional texture atlas asset for a 3D
game, precise equal tile grid is essential. Save the generated image for use in
the project.
