# Projecte: biblioteca personal

## Objectiu

Crear una web estàtica amb Hugo, publicada amb GitHub Pages, per explorar l'arxiu personal de llibres. Els fitxers Markdown de `content/llibres/` són la font de dades que Hugo utilitza per generar la web.

## Estructura i flux de dades

- `content/llibres/`: una fitxa Markdown per llibre. Les fitxes noves s'han de crear aquí des d'Obsidian.
- `portades/`: imatges de coberta. `hugo.toml` munta aquesta carpeta a `static/portades`, de manera que els camins `portades/...` funcionin al lloc generat sense duplicar les imatges.
- `portades/` també es munta com a recurs d'`assets` perquè Hugo pugui processar les imatges. `layouts/index.html` genera WebP des dels originals: 400 px d'amplada per a pantalles de fins a 700 px i 500 px per a pantalles més amples. No substituir ni esborrar els originals per les variants generades; Hugo les crea durant la compilació.
- Hugo no conserva el perfil ICC als WebP generats. Abans de processar una portada amb un perfil diferent de sRGB, convertir-la a sRGB per evitar variacions de color; conservar les proporcions de la coberta.
- `hugo.toml`: configuració principal d'Hugo. El `baseURL` actual és provisional i s'haurà d'ajustar quan es configuri la publicació a GitHub Pages.
- El repositori Git local es sincronitza amb `https://github.com/adriavallsj/biblioteca.git`, branca `main`.
- Obsidian està obert sobre l'arrel del projecte. Obsidian Git està configurat per fer commit-and-sync periòdicament; no recrear ni mantenir una còpia separada de les fitxes al vault antic.
- Esborrar una fitxa de `content/llibres/` també esborra el llibre de la versió publicada un cop es sincronitzen els canvis. L'historial de Git permet recuperar-la.

## Front matter dels llibres

Conservar els camps existents i els seus noms. Les fitxes poden incloure:

`titol`, `autor`, `editorial`, `categoria`, `genere`, `idioma`, `valoracio`, `estat`, `portada`, `mida`, `tags` i `publicar`.

- `categoria`: `Ficció` per als gèneres Narrativa, Ciència-ficció, Novel·la negra i Poesia; `No-ficció` per a la resta, llevat que l'usuari indiqui una classificació diferent.
- `mida`: `petit`, `mitjà` o `gran`. El valor inicial acordat és `mitjà`; determina l'amplada visual de la coberta.
- `tags`: llista YAML; si no n'hi ha, fer servir `tags: []`.
- `publicar`: `true` vol dir que el llibre es pot mostrar a la web; respectar `false` i no publicar-lo.
- `valoracio` és una puntuació de 0 a 5. Conservar els valors existents i no reinterpretar el 0 sense consultar l'usuari.
- `estat` i `idioma` han de reflectir les dades de cada llibre. No assumir que tots els llibres nous són en castellà.
- `portada` pot estar buida quan no hi ha imatge. Si té valor, comprovar que el fitxer referenciat existeix a `portades/`.

No eliminar, renombrar ni normalitzar camps o valors de les fitxes en bloc sense acord amb l'usuari.

## Comportament i disseny de la web

- La vista principal és una prestatgeria frontal i plana, amb les cobertes completes visibles.
- La vista inicial és propera i centrada: a ordinador, mostrar aproximadament una filera sencera i mitja per sobre i per sota; a mòbil, mostrar aproximadament sis fileres senceres i mitja per sobre i per sota (set en total). Si hi ha menys fileres, enquadrar les disponibles.
- Limitar el desplaçament a les vores de la prestatgeria; no permetre explorar espai buit.
- A mòbil (fins a 700 px), limitar el zoom-out perquè no quedi espai buit per sobre o per sota de la prestatgeria; el mínim de zoom ha de tenir en compte tant l'amplada com l'alçada de la vista.
- En clicar una coberta, obrir una finestra modal amb tots els camps del front matter del llibre excepte mida i tags.
- L'ordre alfabètic per defecte és editorial A–Z, després autor A–Z pel seu últim mot i, en cas d'empat, títol A–Z.
- Oferir també ordenació alfabètica, exclusivament per títol, autor o gènere. En ordenar per autor, fer servir l'últim mot del camp `autor`.
- Oferir filtres combinables d'idioma, estat i valoraci.
- La navegació funciona com un mapa: arrossegar desplaça la prestatgeria; un clic senzill obre la fitxa. En mòbil, permetre arrossegament i zoom amb gestos.
- Oferir controls de zoom accessibles, i una manera de moure's amb el teclat.
- Fer que la prestatgeria, els controls i la modal siguin còmodes també en pantalles petites.

## Edició de llibres des del web

- Permetre editar des del web els camps `estat` i `valoracio` de cada llibre.
- Fer l'edició a la modal existent, després d'autenticar-se amb GitHub. No incloure mai tokens ni credencials secretes al JavaScript públic ni al lloc publicat.
- Limitar els camps editables a `estat` i `valoracio`. Respectar els noms i valors del front matter existents; `valoracio` continua sent de 0 a 5 i no s'ha de reinterpretar el 0.
- Cada desament ha d'actualitzar la fitxa Markdown corresponent a `content/llibres/` i quedar registrat com un canvi/commit al repositori GitHub mitjançant el Worker. Hugo i GitHub Pages han de publicar els canvis segons el flux de desplegament configurat.
- Després d'editar des del web, fer *Commit and Sync* a Obsidian abans de reprendre-hi l'edició. Igualment, evitar editar el mateix contingut des dels dos llocs abans que la sincronització hagi acabat; no resoldre conflictes amb una política automàtica de «guanya l'últim canvi».
- El flux d'edició s'ha de provar amb una fitxa real i comprovar que el canvi es reflecteix al Markdown, al lloc publicat i després de sincronitzar-lo amb Obsidian.

## Desenvolupament i publicació

- Fer servir Hugo i les plantilles/recursos estàndard del projecte quan sigui possible.
- Per provar la compilació, executar `hugo --minify`; per previsualitzar localment, `hugo server`.
- No considerar la web llesta per publicar fins que hi hagi una plantilla visual real i s'hagi configurat el `baseURL` correcte de GitHub Pages.
- El lloc s'allotjarà a GitHub Pages. Encara cal acabar de configurar-ne la publicació automàtica.
- `content/llibres/prova.md` és una fitxa de prova de sincronització, no un llibre real; no incloure-la a la presentació definitiva sense consultar l'usuari.
