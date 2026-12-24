---
name: Biblioteca
description: Prestatgeria personal en línia amb capçalera fosca i cobertes a mida natural.
colors:
  header-bg: "#333333"
  header-text: "#f2f2f2"
  control-bg: "#4d4d4d"
  control-border: "#808080"
  control-hover: "#5c5c5c"
  shelf-bg: "#a8947e"
  modal-bg: "#eeeeee"
  steel: "#9da2a7"
  steel-light: "#c3c7ca"
  steel-dark: "#6b7075"
  ink: "#29251f"
  muted: "#746d61"
  focus: "#555555"
  reset-bg: "#3fa9f5"
  reset-border: "#8ccbf9"
  rating-gold: "#c9962e"
  status-abandonat: "#b0584f"
  status-llegint: "#3f8ea6"
  status-llegit: "#5a8f5a"
  status-pendent: "#b58b3a"
  cover-placeholder: "#d7c8ad"
typography:
  display:
    fontFamily: PT Serif, Georgia, Times New Roman, serif
    fontSize: 2.2rem
    fontWeight: 400
    lineHeight: 1
    letterSpacing: 0.01em
  modal-title:
    fontFamily: PT Serif, Georgia, Times New Roman, serif
    fontSize: clamp(1.35rem, 3.2vw, 1.8rem)
    fontWeight: 400
    lineHeight: 1.15
  body:
    fontFamily: PT Mono, ui-monospace, Menlo, Courier New, monospace
    fontSize: 0.95rem
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: PT Mono, ui-monospace, Menlo, Courier New, monospace
    fontSize: 0.85rem
    fontWeight: 400
    lineHeight: 1.25
rounded:
  sm: 0.35rem
  md: 0.625rem
  mobile: 0.55rem
  lg: 1.1rem
  pill: 999px
  circle: 50%
spacing:
  xs: 0.35rem
  sm: 0.5rem
  md: 0.625rem
  lg: 1rem
  xl: 1.5rem
  shelf-gap: 40px
  shelf-margin: 40px
components:
  header-control:
    backgroundColor: "{colors.control-bg}"
    textColor: "{colors.header-text}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 2.5rem
  reset-button:
    backgroundColor: "{colors.reset-bg}"
    textColor: "{colors.header-text}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 2.5rem
  zoom-button:
    backgroundColor: "{colors.control-bg}"
    textColor: "{colors.header-text}"
    rounded: "{rounded.md}"
    size: 3rem
  filter-popover:
    backgroundColor: "#3f3f3f"
    textColor: "{colors.header-text}"
    rounded: "{rounded.md}"
    padding: 0.875rem
  book-dialog:
    backgroundColor: "{colors.shelf-bg}"
    textColor: "#222222"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
  status-chip:
    backgroundColor: "#fafafa"
    textColor: "#555555"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: 0 0.65rem
  star-button:
    backgroundColor: transparent
    textColor: "{colors.rating-gold}"
    rounded: "{rounded.sm}"
    size: 1.9rem
---

# Design System: Biblioteca

## Overview

**Creative North Star: "La prestatgeria de casa"**

La web és una prestatgeria física i plana: les cobertes dels llibres són les protagonistes i la interfície s'ha de retirar per deixar-les respirar. La capçalera fosca actua com una eina de consulta compacta, mentre que la prestatgeria ocupa tota la finestra amb un fons de fusta càlid i baldes d'acer galvanitzat.

El llenguatge visual combina una tipografia monoespaiada de caràcter tècnic (**PT Mono**) per als controls i les dades amb una serif itàlica (**PT Serif Italic**) per al logotip i el títol de les fitxes. Els accents de color són mínims i funcionals: el blau del botó «Restablir», el daurat de les estrelles de valoració i els colors dels estats.

**Key Characteristics:**
- Prestatgeria a sang amb cobertes sense retallar ni cantonades arrodonides.
- Capçalera fosca de 75px a escriptori i dues files en pantalles estretes.
- Filera de 15 llibres amb separació i marge de 40px.
- Fitxa modal clara (`#eee`) amb propietats en l'ordre del front matter.
- Interacció de mapa: arrossegar, fer zoom i clicar per obrir la fitxa.

## Colors

Paleta continguda: grisos foscos per a la capçalera, un fons de fusta càlid per a la prestatgeria, una modal clara i acer galvanitzat com a únic element material.

### Neutral
- **Capçalera** (`#333333`): fons del header i color del `theme-color`.
- **Text de capçalera** (`#f2f2f2`): text i icones sobre fons fosc.
- **Control** (`#4d4d4d`): fons de buscador, pastilles, controls de zoom i botons.
- **Control hover** (`#5c5c5c`): estat hover dels controls.
- **Contorn de control** (`#808080`): vora dels controls de la capçalera.
- **Fons de prestatgeria** (`#a8947e`): fons del viewport de la prestatgeria.
- **Fons de modal** (`#eeeeee`): fons clar de la fitxa modal.
- **Tinta** (`#29251f`): text general sobre fons clar.
- **Text apagat** (`#746d61`): etiquetes i text secundari.
- **Focus** (`#555555`): contorn de focus en elements sobre fons clar.

### Accents
- **Blau Restablir** (`#3fa9f5`): fons del botó «Restablir», amb contorn `#8ccbf9`. És l'únic accent saturat de la capçalera.
- **Daurat de valoració** (`#c9962e`): estrelles actives i preview.
- **Estats**: Abandonat `#b0584f`, Llegint `#3f8ea6`, Llegit `#5a8f5a`, Pendent `#b58b3a`. S'usen al punt de color de les pastilles d'estat.


**The Warm Shelf Rule.** El fons del viewport de la prestatgeria és sempre `#a8947e`; la fitxa modal conserva el fons clar `#eeeeee`.

**The Single Blue Rule.** El blau només apareix al botó «Restablir»; no s'ha de fer servir com a color decoratiu d'altres controls.

## Typography

**Display Font:** PT Serif (fallback Georgia, Times New Roman, serif), només en itàlica.
**Body / Label Font:** PT Mono (fallback ui-monospace, Menlo, Courier New, monospace).

PT Mono dóna un to precís i de catàleg a tots els controls i propietats. PT Serif Italic apareix només al logotip «Biblioteca.» i al títol de la fitxa modal.

### Hierarchy
- **Display** (PT Serif Italic, 400, `2.2rem`, línia `1`, tracking `0.01em`): logotip de la capçalera.
- **Modal title** (PT Serif Italic, 400, `clamp(1.35rem, 3.2vw, 1.8rem)`, línia `1.15`): títol del llibre a la fitxa.
- **Body** (PT Mono, 400, `0.95rem`): valors de les propietats de la fitxa.
- **Label** (PT Mono, 400, `0.85rem`): noms de propietats, opcions d'estat i texts de suport.
- **Control** (PT Mono, 400): buscador `1.05rem`; pastilles `clamp(0.8rem, 0.9vw, 1.05rem)` a escriptori i `clamp(0.65rem, 2.9vw, 0.95rem)` en pantalles estretes.

## Layout

- **Capçalera d'escriptori**: alçada `75px`, padding horitzontal i gap `1.25rem`. Controls de `2.5rem` d'alçada; buscador flexible fins a `25rem`; pastilles d'ordenació i filtres de `12.5rem`; botó «Restablir» i logotip de `2.2rem` a la dreta.
- **Capçalera estreta (`≤1340px`)**: graella de dues files: buscador + «Restablir» + logotip a dalt, i les quatre pastilles en una fila a baix. Per sota de `370px`, les pastilles passen a 2×2.
- **Prestatgeria**: ocupa tota la resta del viewport, sense marges laterals. Cada filera conté 15 llibres a escriptori i 7 a mòbil (`≤700px`), amb `gap: 40px`, `padding: 60px 40px 50px` i una balda de `50px` a la base.
- **Amplada dels llibres**: `petit` 270px, `mitjà` 300px, `gran` 330px, `extragran` 360px. L'alçada de la coberta surt de la imatge (`height: auto`) i les cobertes s'alineen per baix; l'alçada de cada filera la determina el llibre més alt.
- **Amplada mínima amb llibres**: `3440px` a escriptori (10 llibres de 300px, 9 gaps de 40px i dos marges de 40px) i `2420px` a mòbil (`≤700px`; 7 llibres, 6 gaps i dos marges de 40px). Així les files incompletes o filtrades no s'escurcen.
- **Alçada mínima en mòbil**: amb menys de 35 resultats visibles, reservar espai vertical en blanc perquè la prestatgeria mantingui com a mínim l'alçada de cinc files de 7 llibres; no afegir baldes buides. A escriptori no s'aplica.
- **Vista inicial**: encaixar tota l'amplada de la prestatgeria tant a escriptori com a mòbil.
- **Desplaçament**: el límit horitzontal deixa sempre 40px respecte de la primera i l'última coberta.
- **Modal**: amplada màxima `43rem`, màxima alçada `min(88vh, 52rem)`, graella de dues columnes (coberta + dades). El bloc de dades s'alinea per dalt amb la coberta. Per sota de `480px` passa a una columna.

## Elevation & Depth

La profunditat ve dels llibres i de les baldes, no de capes decoratives. Els elements flotants (popovers, modal, controls de zoom) fan servir ombres suaus i fosques.

**Shadow Vocabulary:**
- **Coberta en repòs** (`5px 5px 10px rgb(0 0 0 / 25%)`): separa el llibre de la balda.
- **Coberta hover/focus** (`10px 15px 20px rgb(0 0 0 / 35%)`): acompanya el moviment de `transform: perspective(600px) rotateX(5deg) rotateY(-5deg) translateY(-40px) scale(105%)`.
- **Botons de zoom** (`0 2px 6px rgb(0 0 0 / 22%)`): elevació mínima sobre la prestatgeria.
- **Popover de filtre** (`0 1rem 2.5rem rgb(0 0 0 / 25%)`): separació del fons fosc.
- **Modal** (`0 1.5rem 5rem rgb(20 16 11 / 35%)`), amb `backdrop-filter: blur(3px)` i fons `rgb(26 22 17 / 62%)`: aïlla la fitxa.
- **Balda**: relleu amb `box-shadow` interior (`inset 0 1px 0 rgb(255 255 255 / 65%)`, `inset 0 -2px 0 rgb(40 45 50 / 35%)`, `inset 0 -10px 14px rgb(0 0 0 / 10%)`).

## Shapes

Les cobertes tenen les cantonades totalment rectes (`border-radius: 0`) i mai no es retallen ni es forcen a una proporció concreta. El placeholder sense coberta sí que reserva una proporció `2 / 3`.

Els controls de la capçalera són rectangles arrodonits de `0.625rem` (`0.55rem` en pantalles estretes); les pastilles d'estat són completament arrodonides (`999px`); els botons de tancar i de netejar valoració són circulars. La modal té un radi gran de `1.1rem`.

## Components

### Capçalera
Fosca, compacta i enganxada a dalt. Conté el buscador, l'ordenació, tres filtres (`Idioma`, `Estat`, `Valoració`), el botó «Restablir» i el logotip.

- **Buscador**: control de `2.5rem` d'alçada amb vora `#808080`, fons `#4d4d4d`, text `#f2f2f2` i placeholder `#a0a0a0`. El focus mostra un contorn blanc.
- **Pastilles de control**: mateix fons, vora i alçada de `2.5rem`. Estat hover `#5c5c5c`; els filtres actius tenen la vora `#f2f2f2` i el fons `#5c5c5c`.
- **Botó «Restablir»**: fons `#3fa9f5`, vora `#8ccbf9`; hover `#2f9dea` amb vora `#a5d7fb`. Neteja cerca, ordenació i filtres i torna a la vista inicial.
- **Logotip**: «Biblioteca.» en PT Serif Italic a la dreta; hover amb opacitat `0.85`.

### Popover de filtre
Panell fosc (`#3f3f3f`) amb vora `#808080`, radi `0.625rem`, ombra forta i opcions amb casella de selecció múltiple. Estat hover de l'opció `rgb(255 255 255 / 8%)`. En pantalles estretes es posiciona fix sota la capçalera.

### Prestatgeria i coberta
- **Filera**: fons `#a8947e`, llibres alineats a baix, balda d'acer galvanitzat de 50px amb textura i relleu.
- **Llibre**: botó sense fons ni vora, amplada segons `mida`, coberta `width: 100%` i `height: auto`. L'efecte d'elevació de `40px` i l'ombra només s'apliquen amb hover i punter fi (també amb focus de teclat en aquests dispositius); en tàctil no s'aplica mai. El contorn de focus visible `#555555` es reserva per a la navegació amb teclat: en tancar la modal amb tàctil no es deixa el focus a la coberta ni, en mòbil, al viewport de la prestatgeria.
- **Sense coberta**: placeholder `#d7c8ad` amb text centrat i proporció `2 / 3`.

### Controls de zoom
Tres botons quadrats de `3rem` a baix a la dreta: apropar, allunyar i enquadrar. Fons `#4d4d4d`, hover `#5c5c5c`, icones SVG de traç blanc i focus `#555555`.

### Fitxa modal
Diàleg clar (`#eeeeee`) amb coberta a l'esquerra i dades a la dreta. El títol és a dalt en PT Serif Italic i no es repeteix a la llista de propietats. Les propietats apareixen en l'ordre exacte del front matter, excloent `titol`, `mida`, `portada`, `publicar` i `tags`; els noms són etiquetes apagades (`#888888`) i els valors text en PT Mono.

- **Valoració**: 5 estrelles SVG interactives; les actives i el preview són daurades (`#c9962e`), les inactives grises (`#b5b5b5`). El botó circular `×` posa la valoració a `0` i queda desactivat quan ja és 0.
- **Estat**: pastilles 2×2 amb punt de color segons l'estat, fons `#fafafa` i vora `#c4c4c4`. L'activa té fons blanc i la vora del seu color d'estat. Els valors es mostren amb la inicial en majúscula.
- **Edició autenticada**: els controls queden inactius fins a iniciar sessió amb GitHub. Un missatge discret a sota dels camps dona accés a l'inici/tancament de sessió i anuncia l'estat del desament sense alterar la composició de la fitxa.
- **Tancar**: botó circular (`border-radius: 50%`) sticky a la part superior dreta, fons `#eee` al 95% i vora `#cccccc`.

### Estat buit
Missatge centrat (`Cap llibre`) en Georgia, amplada màxima `30rem`, sense baldes ni espai buit excessiu.

## Do's and Don'ts

### Do:
- **Do** mantenir les cobertes sense cantonades arrodonides (`border-radius: 0`) i amb `height: auto`, respectant la seva proporció natural.
- **Do** fer servir `#a8947e` com a fons de la prestatgeria i conservar `#eeeeee` per a la fitxa modal.
- **Do** mantenir 15 llibres per filera a escriptori i 7 a mòbil, amb `gap: 40px` i marges de `40px` a la primera i última coberta.
- **Do** conservar l'amplada mínima de `3440px` a escriptori i `2420px` a mòbil quan hi ha llibres, també després de filtrar o cercar.
- **Do** mostrar els valors d'estat amb la inicial en majúscula, mantenint el valor original per filtrar.
- **Do** mantenir el focus visible en gris fosc (`#555555`) sobre fons clar i blanc sobre la capçalera.
- **Do** respectar l'ordre del front matter a la modal i limitar-hi l'edició a `estat` i `valoracio`.
- **Do** mantenir la coberta i el text de la fitxa en dues columnes a escriptori i en una sola columna per sota de `480px`.

### Don't:
- **Don't** retallar, deformar o forçar l'aspecte de les cobertes amb `object-fit: cover` o una proporció fixa.
- **Don't** afegir cantonades arrodonides a les cobertes ni fer servir el blau `#3fa9f5` fora del botó «Restablir».
- **Don't** afegir categories de filtre més enllà d'`Idioma`, `Estat` i `Valoració`.
- **Don't** reinterpretar el valor `0` de `valoracio`: és una valoració vàlida i ha de continuar sent seleccionable.
- **Don't** substituir les fonts PT Mono i PT Serif per fonts del sistema com a estil principal.
- **Don't** posar el títol del llibre dins de la llista de propietats de la modal.
- **Don't** exposar controls d'edició dins de la prestatgeria: la valoració i l'estat s'editen a la modal, després d'autenticar-se amb GitHub.
