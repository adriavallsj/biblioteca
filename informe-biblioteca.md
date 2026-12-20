# Informe d'anàlisi del projecte Biblioteca

Anàlisi del codi font del repositori (`https://github.com/adriavallsj/biblioteca`), de la web desplegada a producció (`https://adriavallsj.github.io/biblioteca/`) i de la seva API d'edició a Cloudflare Workers.

El diagnòstic es divideix en **errors i seguretat**, **codi mort**, **optimitzacions de rendiment** i **propostes de millora**.

---

## 1. Errors i problemes de seguretat / privadesa

### Crítics / Alts

1. **Enllaç trencat (404) al logotip `"Biblioteca."` de la capçalera** (`layouts/index.html:103`)
   - A la plantilla hi apareix `href="{{ "/" | relURL }}"`. A Hugo, passar `"/"` amb barra inicial genera `href="/"` a l'HTML publicat en lloc de `"/biblioteca/"`.
   - A producció, fer clic a **«Biblioteca.»** porta a `https://adriavallsj.github.io/`, que retorna **HTTP 404**.
   - **Solució:** fer servir `href="{{ site.Home.RelPermalink }}"` (o `{{ "" | relURL }}`).

2. **Falsos positius massius al cercador** (`static/js/shelf.js:221-225`)
   - `matchesSearch()` concatena `Object.values(book.fields)`, incloent-hi camps interns que no s'haurien d'indexar (`publicar`, `mida`, `portada`, `tags`):
     - `publicar: true` es converteix mitjançant `valueText()` en `"Sí"`: cercar **`si`** o **`sí`** retorna **tots els 107 llibres** del catàleg.
     - Cercar **`gran`** o **`petit`** (p. ex. buscant una paraula d'un títol) retorna tots els llibres amb mida física `gran`/`extragran` (14) o `petit` (23).
     - Cercar **`png`**, **`jpg`** o **`portades`** retorna llibres pel camí del fitxer al camp `portada`.
   - **Solució:** limitar la cerca a una llista explícita de camps visibles (`titol`, `autor`, `editorial`, `categoria`, `genere`, `idioma`, `estat`).

3. **Rutes fantasma a Hugo, `sitemap.xml` ple de 404 i possible filtració de llibres privats** (`hugo.toml` + `layouts/index.html:3`)
   - La web és d'una sola pàgina (`layouts/index.html`), però `hugo.toml` no defineix `disableKinds`.
   - A producció ara mateix:
     - `/biblioteca/sitemap.xml` i `/biblioteca/index.xml` publiquen **107 URL** (`/biblioteca/llibres/<slug>/`) que retornen totes **HTTP 404** (i amb `<title/>` buit a l'RSS perquè el front matter fa servir `titol` i no `title`).
     - `/biblioteca/llibres/`, `/biblioteca/tags/` i `/biblioteca/categories/` serveixen XML cru al navegador.
     - **Risc de privadesa:** el filtre `if .Params.publicar` només és a `layouts/index.html`. Quan afegeixis llibres amb `publicar: false` o `prova.md`, Hugo **els continuarà publicant a `sitemap.xml`, `index.xml` i `/tags/*/index.xml`**.
   - **Solució:** afegir a `hugo.toml`:
     ```toml
     disableKinds = ["page", "section", "taxonomy", "term", "RSS", "sitemap"]
     ```

4. **Exposició de dades del compte de Cloudflare i `.gitignore` incomplet amb sincronització automàtica d'Obsidian** (`worker/.wrangler/cache/wrangler-account.json`, `.gitignore`)
   - S'ha pujat al repositori `worker/.wrangler/cache/wrangler-account.json`, cosa que exposa públicament l'**Account ID** de Cloudflare i el correu privat associat al compte.
   - `.gitignore` no ignora `.wrangler/`, `node_modules/` ni **`.dev.vars`** (fitxer on Wrangler desa secrets en local). Com que **Obsidian Git fa commit-and-sync automàtic** sobre l'arrel del projecte, qualsevol prova local dins de `worker/` corre el risc de pujar secrets o dependències automàticament a GitHub.

### Mitjans / Interacció i UX

5. **L'esdeveniment `window.resize` reinicia el zoom i la posició de l'usuari** (`static/js/shelf.js:762-767`)
   - El listener de `resize` executa sempre `requestAnimationFrame(setInitialView)` ignorant `userHasMovedView`.
   - En **mòbil**, quan apareix o s'amaga la barra d'adreces del navegador o s'obre el teclat virtual en tocar el cercador, es dispara `resize` i la prestatgeria perd de cop el zoom i l'enquadrament on es trobava l'usuari.

6. **Edició amb el teclat a les estrelles i als estats bloquejada o errònia** (`static/js/shelf.js:423-443`, `491-505`)
   - Si un llibre té `valoracio: 0` i un usuari autenticat prem **`ArrowLeft`**, `Math.max(1, Math.min(5, 0 - 1))` calcula `1`: prémer la fletxa esquerra puja la nota de 0 a 1 estrella i envia un `POST` a GitHub. Tampoc no es pot tornar a `0` amb les fletxes.
   - Tant a `ratingEditor` com a `statusEditor`, moure's amb les fletxes dispara `saveBookField()` a **cada pas intermedi** i activa `editorSavePending = true`, de manera que bloqueja les pulsacions següents fins que GitHub respon (passar d'1 a 5 estrelles amb les fletxes obliga a esperar 4 commits separats).

7. **El cercador distingeix accents i diacrítics** (`static/js/shelf.js:77-79`)
   - `normalized()` només aplica `.toLocaleLowerCase("ca")`. Cercar `ciencia`, `musica`, `seneca`, `bunuel`, `bovedas` o `cartarescu` sense accent ni diacrític **no troba** `Ciència-ficció`, `Música`, `Séneca`, `Buñuel`, `Bóvedas` ni `Cărtărescu`.

8. **Arrossegar la prestatgeria des de sobre d'un llibre el manté aixecat en 3D i pot deixar punters penjats** (`static/js/shelf.js:663-664`, `706-728`)
   - `captureTarget` captura el punter sobre `.book-card` en lloc de `viewport`, cosa que manté l'efecte `:hover` (`translateY(-40px) scale(105%)`) en aquell llibre mentre s'arrossega tota la balda.
   - Cal buidar `pointers.clear()` a `window.blur` / `lostpointercapture`: si s'obre el menú contextual o es canvia de pestanya a mig gest, el mapa `pointers` pot quedar desincronitzat.

9. **Inconsistències menors de comportament i accessibilitat**
   - **`aria-label` a `<details>`** (`shelf.js:126`): `state.panel.setAttribute("aria-label", ...)` s'aplica a `<details>` en comptes de `<summary>`. A més, quan es filtra p. ex. per `Català`, la pastilla mostra només `"Català"` i perd visualment a quin filtre correspon.
   - **Botó `#zoom-fit` a mòbil** (`shelf.js:638-641`): crida sempre `fitShelfWidth()`, mentre que la vista inicial mòbil (`setInitialView`) fa servir `fitShelfHeight()`.
   - **Ordenació per autor** (`shelf.js:90-95`): `authorSurname()` agafa sempre l'última paraula separada per espais (`parts[parts.length - 1]`). En coautories com `"Adrià Pujol Cruells | Rubén Martín Giráldez"` ordena per `"Giráldez"`, i amb cognoms dobles catalans/hispànics ordenarà sempre pel segon cognom en lloc del primer.
   - **Fragilitat de `split . "---"` a `layouts/index.html:36`**: si algun fitxer Markdown a Obsidian comença amb un espai o línia en blanc o no té un front matter estàndard, `index (split . "---") 1` trencarà la compilació d'Hugo.
   - **Quota de KV a `/auth/login`** (`worker/src/index.js:56-59`): cada `GET /auth/login` escriu a Cloudflare KV sense límit de peticions (rate limit); el pla gratuït de KV permet només 1.000 escriptures/dia, de manera que un bot podria esgotar l'inici de sessió diari fàcilment.
   - **Origen compartit a GitHub Pages** (`worker/src/index.js:293-299`): CORS valida `origin === "https://adriavallsj.github.io"`. Cal tenir present que *qualsevol altre repositori* que es publiqui sota `adriavallsj.github.io/<altre-repo>/` comparteix exactament aquest mateix `origin`.

---

## 2. Codi mort i fitxers innecessaris

1. **Codi mort a `static/js/shelf.js`**
   - `labelsEl: null` (`shelf.js:156`): propietat creada a cada estat de filtre que no es llegeix ni es modifica mai.
   - `userHasMovedView` (`shelf.js:68`): s'actualitza a `true` en 7 listeners diferents, no es reinicia mai a `resetLibrary()`, i a la pràctica només es consulta dins de l'`onerror` de càrrega d'imatge (`shelf.js:247`).
   - `fieldLabels` (`shelf.js:35-48`): defineix etiquetes per a `titol`, `portada`, `mida`, `tags` i `publicar`, que estan exclosos permanentment per `hiddenFields` (`shelf.js:620`).

2. **Dades duplicades i innecessàries al JSON incrustat `#book-data`** (`layouts/index.html:17-50`)
   - Per a cadascun dels 107 llibres se serialitzen dins de l'HTML camps que la interfície amaga o ja coneix: `publicar` (sempre `true`), `portada` (duplicat de `cover`), `tags` (ocult a `hiddenFields`) i les claus ocultes dins de `fieldOrder`. Això infla `index.html` fins als **58 KB**.

3. **Configuració sense ús a `hugo.toml`** (`hugo.toml:8-27`)
   - `[build] writeStats = true`: genera `hugo_stats.json` (pensat per a Tailwind/PostCSS), que no s'utilitza al projecte.
   - `[[module.mounts]]` per a `data`, `i18n`, `archetypes` i `assets`: cap d'aquestes 4 carpetes no existeix al repositori.

4. **Fitxers prescindibles al repositori**
   - `worker/.wrangler/cache/wrangler-account.json` (s'ha d'esborrar i ignorar a `.gitignore`).
   - Metadades `<metadata><x:xmpmeta ...>` d'Adobe Illustrator dins de `static/favicon.svg` (~900 bytes d'XML innecessari en una icona d'1,9 KB).
   - `.opencode/skills/impeccable/` afegeix ~2 MB al repositori (incloent-hi `font-index.json` d'1,1 MB i `live-browser.js` de 570 KB); tot i que no passa a `public/`, penalitza els clons i les sincronitzacions.

---

## 3. Optimitzacions de rendiment

### 1. Precalcular l'índex de cerca i evitar recrear tot el DOM a cada tecla (`static/js/shelf.js:269-299`)
- En inicialitzar `books`, precalcular una cadena `searchText` normalitzada (sense accents i només amb els camps cercables).
- Afegir un petit `debounce` (~120 ms) a l'esdeveniment `input` de `#search`, o reutilitzar els nodes `.book-card` existents (`Map<id, HTMLElement>`) en comptes de crear de zero 107 botons i 105 `<img>` a cada pulsació.

### 2. Desar a la memòria cau l'Installation Token de la GitHub App al Worker (`worker/src/index.js:217-232`)
- Ara mateix cada clic en editar un llibre importa la clau privada RSA, signa un JWT i demana un token nou a `POST /app/installations/:id/access_tokens`.
- Els tokens d'instal·lació de GitHub duren **1 hora**: desar-lo temporalment a KV (amb `expirationTtl: 3000`) o a la memòria global del Worker estalvia una anada i tornada criptogràfica + HTTP a GitHub (~300–500 ms menys de latència en desar).

### 3. Accelerar el flux de treball de GitHub Actions (`.github/workflows/hugo.yaml`)
- Canviar `fetch-depth: 0` (línia 22) a `fetch-depth: 1`: Hugo no fa servir `.GitInfo` i així s'evita descarregar tot l'historial de binaris de `portades/` a cada desplegament.
- A `concurrency` (línia 15), valorar `cancel-in-progress: true` en la fase de compilació (o agrupar les edicions) perquè 4 edicions seguides des del web no encuin 4 desplegaments complets consecutius.

---

## 4. Millores i propostes

1. **Agrupar les edicions a la modal + memòria cau optimista local mentre es desplega GitHub Pages**
   - Actualment, canviar la valoració i l'estat d'un mateix llibre genera **2 commits seguits** a `main` (cosa que també multiplica possibles conflictes amb Obsidian Git). Agrupar els canvis amb un petit debounce (~800 ms) o enviar `{ estat, valoracio }` en un sol commit deixaria un historial de Git molt més net.
   - Desar a `sessionStorage`/`localStorage` l'últim canvi editat durant ~2 minuts permet que, si es recarrega la web abans que acabi el desplegament de GitHub Pages (~30–45 s), no es mostri temporalment la dada antiga.

2. **Alinear els filtres i el disseny amb `DESIGN.md`**
   - **Filtres amb selecció múltiple:** `DESIGN.md` especifica *«opcions amb casella»* (checkboxes), però `shelf.js` fa servir `input[type="radio"]`. Passar a caselles de selecció permetria combinacions molt útils dins d'un mateix filtre (p. ex. veure llibres amb valoració **4 o 5**, o estat **Llegint o Pendent**).
   - Revisar divergències visuals entre `DESIGN.md` i `shelf.css`: el `border-radius: 30%` a `.dialog-close` (`shelf.css:499`, cal canviar-ho al `DESIGN.md` on indica circular `50%`) i el comentari/càlcul de `min-width: 3330px` pensat per a separacions de `30px` quan el CSS actual fa servir `40px`, cal actualitzar el `min-width` en base als `40px` actuals.

3. **Estat a l'URL (enllaços compartibles i botó «Enrere» al mòbil)**
   - Reflectir els filtres, l'ordenació, la cerca i el llibre obert a `URLSearchParams` (`?estat=llegit&valoracio=5&llibre=alpha-beretta`) amb `history.replaceState` / `pushState`. Permet compartir la fitxa d'un llibre concret i que el gest «Enrere» en Android/iOS tanqui la modal en comptes de sortir del web.

4. **Comptador discret de resultats visibles**
   - Ja es calcula `#result-count` (`"107 llibres"`), però està ocult amb `.visually-hidden`. Mostrar un indicador subtil en `PT Mono` (p. ex. `22 / 107` al costat dels controls o en una cantonada) ajuda molt a entendre quants llibres queden en pantalla després d'aplicar un filtre o una cerca.