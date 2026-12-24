(() => {
  "use strict";

  const dataNode = document.querySelector("#book-data");
  const viewport = document.querySelector("#library-viewport");
  const world = document.querySelector("#library-world");
  const shelves = document.querySelector("#shelves");
  const searchInput = document.querySelector("#search");
  const sortSelect = document.querySelector("#sort");
  const sortLabel = document.querySelector("#sort-label");
  const filterPanels = [...document.querySelectorAll(".filter-panel")];
  const resultCount = document.querySelector("#result-count");
  const dialog = document.querySelector("#book-dialog");
  const dialogContent = document.querySelector("#dialog-content");
  const dialogClose = document.querySelector("#dialog-close");
  const header = document.querySelector(".site-header");
  const EDITOR_API = "https://biblioteca-editor-api.adriavallsj-biblioteca.workers.dev";
  const SESSION_KEY = "biblioteca-editor-session";
  const PENDING_BOOK_KEY = "biblioteca-editor-pending-book";
  const OPTIMISTIC_BOOKS_KEY = "biblioteca-optimistic-books";

  if (!dataNode || !viewport || !world || !shelves) return;

  const BOOKS_PER_SHELF_DESKTOP = 15;
  const BOOKS_PER_SHELF_MOBILE = 7;
  const books = JSON.parse(dataNode.textContent || "[]").map((book) => {
    const fields = book.fields || {};
    Object.assign(fields, readOptimisticFields(book.id));
    const searchText = normalized(
      ["titol", "autor", "editorial", "categoria", "genere", "tags"]
        .map((key) => valueText(fields[key]))
        .join(" "),
    );
    return {
      id: book.id,
      fields,
      cover: book.cover || "",
      coverMobile: book.coverMobile || book.cover || "",
      coverWidth: Number(book.coverWidth) || 0,
      coverHeight: Number(book.coverHeight) || 0,
      size: book.size || "",
      searchText,
      fieldOrder: Array.isArray(book.fieldOrder) ? book.fieldOrder : [],
    };
  });
  const collator = new Intl.Collator("ca", {
    sensitivity: "base",
    numeric: true,
    ignorePunctuation: true,
  });
  const filterDefinitions = [
    ["idioma", "Idioma"],
    ["estat", "Estat"],
    ["valoracio", "Valoració"],
  ];
  const fieldLabels = {
    titol: "Títol",
    autor: "Autor",
    editorial: "Editorial",
    categoria: "Categoria",
    genere: "Gènere",
    idioma: "Idioma",
    valoracio: "Valoració",
    estat: "Estat",
  };

  let sortMode = "default";
  let activeFilters = {};
  let scale = 1;
  let panX = 0;
  let panY = 0;
  let suppressClick = false;
  let drag = null;
  let pinch = null;
  let clickCandidate = null;
  let lastBookCard = null;
  let lastBookId = null;
  let viewBeforeDialog = null;
  let modalEdited = false;
  let editorToken = null;
  let editorLogin = "";
  let editorAuthState = "checking";
  let editorNotice = "";
  let editorSavePending = false;
  let editorStatusElement = null;
  let editorAuthButton = null;
  let userHasMovedView = false;
  let renderedMobileView = null;
  let lastInteractionWasKeyboard = false;
  const filterPanelStates = [];
  const pointers = new Map();
  const pendingBookSaves = new Map();
  let handlingPopState = false;

  const authCallback = consumeAuthCallback();
  editorToken = authCallback.token || getSessionToken();
  editorAuthState = editorToken ? "checking" : "anonymous";
  editorNotice = authCallback.notice;

  function valueText(value) {
    if (value === null || value === undefined || value === "") return "";
    if (Array.isArray(value)) return value.map(valueText).filter(Boolean).join(", ");
    if (typeof value === "boolean") return value ? "Sí" : "No";
    return String(value);
  }

  function normalized(value) {
    return valueText(value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLocaleLowerCase("ca");
  }

  function readOptimisticFields(bookId) {
    try {
      const entries = JSON.parse(sessionStorage.getItem(OPTIMISTIC_BOOKS_KEY) || "{}");
      const entry = entries[bookId];
      if (!entry || entry.expiresAt <= Date.now()) {
        if (entry) {
          delete entries[bookId];
          sessionStorage.setItem(OPTIMISTIC_BOOKS_KEY, JSON.stringify(entries));
        }
        return {};
      }
      return entry.fields || {};
    } catch {
      return {};
    }
  }

  function storeOptimisticFields(bookId, fields) {
    try {
      const entries = JSON.parse(sessionStorage.getItem(OPTIMISTIC_BOOKS_KEY) || "{}");
      const current =
        entries[bookId]?.expiresAt > Date.now() ? entries[bookId].fields || {} : {};
      entries[bookId] = {
        expiresAt: Date.now() + 2 * 60_000,
        fields: { ...current, ...fields },
      };
      sessionStorage.setItem(OPTIMISTIC_BOOKS_KEY, JSON.stringify(entries));
    } catch {
      // The server save still succeeds when browser storage is unavailable.
    }
  }

  function displayFilterValue(key, text) {
    if (key === "estat" && text) {
      return text.charAt(0).toLocaleUpperCase("ca") + text.slice(1);
    }
    return text;
  }

  function titleOf(book) {
    return valueText(book.fields.titol) || "Sense títol";
  }

  function authorSurname(book) {
    const author = valueText(book.fields.autor).trim();
    if (!author) return "";
    const parts = author.split(/\s+/);
    return parts[parts.length - 1];
  }

  function compareText(a, b) {
    return collator.compare(valueText(a), valueText(b));
  }

  function compareBooks(a, b) {
    if (sortMode === "default") {
      return (
        compareText(a.fields.editorial, b.fields.editorial) ||
        compareText(authorSurname(a), authorSurname(b)) ||
        compareText(titleOf(a), titleOf(b))
      );
    }

    if (sortMode === "autor") {
      return (
        compareText(authorSurname(a), authorSurname(b)) ||
        compareText(titleOf(a), titleOf(b))
      );
    }

    return (
      compareText(a.fields[sortMode], b.fields[sortMode]) ||
      compareText(titleOf(a), titleOf(b))
    );
  }

  function fieldValues(book, key) {
    const value = book.fields[key];
    if (Array.isArray(value)) return value;
    return value === null || value === undefined || value === "" ? [] : [value];
  }

  function positionPopover(state) {
    if (!header || !state.popover) return;
    const headerBottom = header.getBoundingClientRect().bottom;
    state.popover.style.setProperty("--popover-top", `${Math.round(headerBottom + 8)}px`);
  }

  function syncFilterPanels() {
    for (const state of filterPanelStates) {
      const selected = activeFilters[state.key] || new Set();
      const selectedLabels = [...selected].map((value) => state.labels.get(value)).filter(Boolean);
      state.labelEl.textContent =
        selectedLabels.length === 1
          ? selectedLabels[0]
          : selectedLabels.length
            ? `${state.defaultLabel} · ${selectedLabels.length}`
            : state.defaultLabel;
      state.panel.classList.toggle("is-active", selected.size > 0);
      state.panel.querySelector("summary")?.setAttribute(
        "aria-label",
        selected.size ? `${state.defaultLabel}: ${selectedLabels.join(", ")}` : state.defaultLabel,
      );
      state.popover.querySelectorAll('input[type="checkbox"]').forEach((input) => {
        input.checked = selected.has(input.value);
      });
    }
  }

  function makeFilterPanels() {
    for (const panel of filterPanels) {
      const key = panel.dataset.filter;
      const definition = filterDefinitions.find(([filterKey]) => filterKey === key);
      if (!definition) continue;
      const [, defaultLabel] = definition;
      const labelEl = panel.querySelector(".filter-label");
      const popover = panel.querySelector(".filter-popover");
      if (!labelEl || !popover) continue;

      const labels = new Map();
      for (const book of books) {
        for (const value of fieldValues(book, key)) {
          const text = valueText(value).trim();
          if (text) labels.set(normalized(text), displayFilterValue(key, text));
        }
      }

      const sortedLabels = [...labels.entries()].sort((a, b) => collator.compare(a[1], b[1]));
      const state = {
        panel,
        key,
        popover,
        labelEl,
        defaultLabel,
        labels,
      };
      filterPanelStates.push(state);

      popover.replaceChildren();

      const heading = document.createElement("div");
      heading.className = "filter-heading";
      const title = document.createElement("strong");
      title.textContent = defaultLabel;
      const clearButton = document.createElement("button");
      clearButton.type = "button";
      clearButton.className = "text-button";
      clearButton.textContent = "Neteja";
      clearButton.addEventListener("click", () => {
        delete activeFilters[key];
        syncFilterPanels();
        renderBooks();
        requestAnimationFrame(setInitialView);
        updateUrl();
      });
      heading.append(title, clearButton);

      const options = document.createElement("div");
      options.className = "filter-options";
      options.setAttribute("role", "group");
      options.setAttribute("aria-label", `Filtra per ${defaultLabel.toLocaleLowerCase("ca")}`);

      for (const [value, text] of sortedLabels) {
        const option = document.createElement("label");
        option.className = "filter-option";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = value;
        input.checked = (activeFilters[key] || new Set()).has(value);
        input.addEventListener("change", () => {
          const selected = activeFilters[key] || new Set();
          if (input.checked) selected.add(input.value);
          else selected.delete(input.value);
          if (selected.size) activeFilters[key] = selected;
          else delete activeFilters[key];
          syncFilterPanels();
          renderBooks();
          requestAnimationFrame(setInitialView);
          updateUrl();
        });
        const textNode = document.createElement("span");
        textNode.textContent = text;
        option.append(input, textNode);
        options.append(option);
      }

      popover.append(heading, options);

      panel.addEventListener("toggle", () => {
        if (!panel.open) return;
        for (const other of filterPanels) {
          if (other !== panel && other.open) other.open = false;
        }
        positionPopover(state);
      });
    }
  }

  function matchesFilters(book) {
    for (const [key, selected] of Object.entries(activeFilters)) {
      const values = fieldValues(book, key).map(normalized);
      if (![...selected].some((value) => values.includes(value))) return false;
    }
    return true;
  }

  function matchesSearch(book, query) {
    if (!query) return true;
    return book.searchText.includes(query);
  }

  function coverElement(book, className = "book-cover") {
    const cover = document.createElement("span");
    cover.className = className;
    const placeholderClass = className === "dialog-cover" ? "dialog-placeholder" : "cover-placeholder";

    const addPlaceholder = () => {
      const placeholder = document.createElement("span");
      placeholder.className = placeholderClass;
      placeholder.textContent = titleOf(book);
      cover.replaceChildren(placeholder);
    };

    if (book.cover) {
      const image = document.createElement("img");
      image.src = book.cover;
      image.alt = `Coberta de ${titleOf(book)}`;
      image.loading = "lazy";
      image.decoding = "async";
      image.draggable = false;
      if (book.coverMobile && book.coverMobile !== book.cover) {
        const mobileSource = document.createElement("source");
        mobileSource.media = "(max-width: 700px)";
        mobileSource.srcset = book.coverMobile;
        const picture = document.createElement("picture");
        picture.append(mobileSource, image);
        cover.append(picture);
      } else {
        cover.append(image);
      }
      if (book.coverWidth > 0 && book.coverHeight > 0) {
        image.width = book.coverWidth;
        image.height = book.coverHeight;
      }
      image.addEventListener(
        "error",
        () => {
          addPlaceholder();
          if (className === "book-cover" && !userHasMovedView) {
            requestAnimationFrame(setInitialView);
          }
        },
        { once: true },
      );
    } else {
      addPlaceholder();
    }

    return cover;
  }

  function makeBookCard(book) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "book-card";
    button.dataset.bookId = book.id;
    button.dataset.size = normalized(book.size) || "mitjà";
    button.setAttribute("aria-label", `Obre la fitxa: ${titleOf(book)}${book.fields.autor ? `, ${book.fields.autor}` : ""}`);
    button.append(coverElement(book));
    return button;
  }

  function makeShelfRow(rowBooks, rowNumber) {
    const row = document.createElement("div");
    row.className = "shelf-row";
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", `Prestatge ${rowNumber}`);
    rowBooks.forEach((book) => row.append(makeBookCard(book)));
    return row;
  }

  function renderBooks() {
    const query = normalized(searchInput.value);
    const visibleBooks = books
      .filter((book) => matchesFilters(book) && matchesSearch(book, query))
      .sort(compareBooks);
    const booksPerShelf = isMobileView()
      ? BOOKS_PER_SHELF_MOBILE
      : BOOKS_PER_SHELF_DESKTOP;
    renderedMobileView = isMobileView();

    shelves.replaceChildren();
    shelves.classList.toggle("has-books", visibleBooks.length > 0);
    if (!visibleBooks.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No s'han trobat llibres amb aquests criteris.";
      shelves.append(empty);
      applyMobileShelfHeight(visibleBooks);
      updateWorld();
      resultCount.textContent = `0 / ${books.length}`;
      return;
    }

    const fragment = document.createDocumentFragment();
    for (let index = 0; index < visibleBooks.length; index += booksPerShelf) {
      fragment.append(
        makeShelfRow(
          visibleBooks.slice(index, index + booksPerShelf),
          Math.floor(index / booksPerShelf) + 1,
        ),
      );
    }
    shelves.append(fragment);
    applyMobileShelfHeight(visibleBooks);
    updateWorld();
    resultCount.textContent = `${visibleBooks.length} / ${books.length}`;
  }

  function applyMobileShelfHeight(visibleBooks) {
    shelves.querySelector(".shelf-spacer")?.remove();
    shelves.style.minHeight = "";
    if (!isMobileView() || visibleBooks.length >= BOOKS_PER_SHELF_MOBILE * 5) return;

    const rowHeights = [...shelves.querySelectorAll(".shelf-row")].map(
      (row) => row.getBoundingClientRect().height,
    );
    const tallestVisibleRow = Math.max(0, ...rowHeights);
    const tallestBookHeight = Math.max(
      0,
      ...books.map((book) => {
        const width =
          normalized(book.size) === "petit"
            ? 270
            : normalized(book.size) === "gran"
              ? 330
              : normalized(book.size) === "extragran"
                ? 360
                : 300;
        const ratio =
          book.coverWidth > 0 && book.coverHeight > 0
            ? book.coverHeight / book.coverWidth
            : 1.5;
        return width * ratio + 110;
      }),
    );
    const rowHeight = Math.max(tallestVisibleRow, tallestBookHeight);
    const minimumHeight = rowHeight * 5;
    const spacerHeight = Math.max(0, minimumHeight - shelves.scrollHeight);
    if (spacerHeight > 0) {
      const spacer = document.createElement("div");
      spacer.className = "shelf-spacer";
      spacer.setAttribute("aria-hidden", "true");
      spacer.style.height = `${spacerHeight}px`;
      shelves.append(spacer);
    }
  }

  function updateWorld() {
    clampPan();
    world.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${scale})`;
  }

  let pendingTouchFrame = null;

  function scheduleTouchWorldUpdate() {
    if (pendingTouchFrame !== null) return;
    pendingTouchFrame = requestAnimationFrame(() => {
      pendingTouchFrame = null;
      updateWorld();
    });
  }

  function flushTouchWorldUpdate() {
    if (pendingTouchFrame === null) return;
    cancelAnimationFrame(pendingTouchFrame);
    pendingTouchFrame = null;
    updateWorld();
  }

  function clampPan() {
    const rect = viewport.getBoundingClientRect();
    const scaledWidth = world.scrollWidth * scale;
    const scaledHeight = world.scrollHeight * scale;
    panX =
      scaledWidth <= rect.width
        ? (rect.width - scaledWidth) / 2
        : Math.min(0, Math.max(rect.width - scaledWidth, panX));
    panY =
      scaledHeight <= rect.height
        ? (rect.height - scaledHeight) / 2
        : Math.min(0, Math.max(rect.height - scaledHeight, panY));
  }

  function minScale() {
    const rect = viewport.getBoundingClientRect();
    const worldWidth = world.scrollWidth;
    if (!worldWidth || !rect.width) return 0.22;
    const widthFit = rect.width / worldWidth;
    if (isMobileView()) {
      const worldHeight = world.scrollHeight;
      const heightFit = worldHeight && rect.height ? rect.height / worldHeight : widthFit;
      // En mòbil, no permetre reduir fins que aparegui espai buit per sobre o per sota.
      return Math.min(1, Math.max(widthFit, heightFit));
    }
    // A escriptori, el límit d'allunyament encaixa l'ample sencer de la filera.
    return Math.min(1, widthFit);
  }

  function maxScale() {
    const rect = viewport.getBoundingClientRect();
    const worldWidth = world.scrollWidth;
    if (!worldWidth || !rect.width) return 2.2;
    // Si hi ha poques fileres, permet encaixar igualment tot l'ample.
    return Math.max(2.2, rect.width / worldWidth);
  }

  function clampScale(nextScale) {
    return Math.max(minScale(), Math.min(maxScale(), nextScale));
  }

  function zoomAt(nextScale, clientX, clientY) {
    const rect = viewport.getBoundingClientRect();
    const pointX = clientX - rect.left;
    const pointY = clientY - rect.top;
    const worldX = (pointX - panX) / scale;
    const worldY = (pointY - panY) / scale;
    scale = clampScale(nextScale);
    panX = pointX - worldX * scale;
    panY = pointY - worldY * scale;
    updateWorld();
  }

  function centerEmptyState() {
    const rect = viewport.getBoundingClientRect();
    scale = 1;
    panX = (rect.width - world.scrollWidth) / 2;
    panY = (rect.height - world.scrollHeight) / 2;
    updateWorld();
  }

  function fitShelfWidth(preserveVerticalCenter = true, exactWidth = false) {
    const rect = viewport.getBoundingClientRect();
    const worldWidth = world.scrollWidth;
    if (!worldWidth || !world.scrollHeight) return;
    const rows = [...shelves.querySelectorAll(".shelf-row")];
    if (!rows.length) {
      centerEmptyState();
      return;
    }
    const previousCenterWorldY = (rect.height / 2 - panY) / scale;
    scale = exactWidth
      ? Math.min(1, rect.width / worldWidth)
      : clampScale(rect.width / worldWidth);
    panX = (rect.width - worldWidth * scale) / 2;
    if (preserveVerticalCenter) {
      panY = rect.height / 2 - previousCenterWorldY * scale;
    } else {
      const centerRow = rows[Math.floor(rows.length / 2)];
      const rowCenterY = centerRow.offsetTop + centerRow.offsetHeight / 2;
      panY = rect.height / 2 - rowCenterY * scale;
    }
    updateWorld();
  }

  function isMobileView() {
    return window.matchMedia("(max-width: 700px)").matches;
  }

  // A mòbil, enquadra tota l'alçada de la prestatgeria.
  function fitShelfHeight() {
    const rect = viewport.getBoundingClientRect();
    const worldWidth = world.scrollWidth;
    const worldHeight = world.scrollHeight;
    if (!worldWidth || !worldHeight) return;
    if (!shelves.querySelector(".shelf-row")) {
      centerEmptyState();
      return;
    }
    scale = clampScale(rect.height / worldHeight);
    panX = (rect.width - worldWidth * scale) / 2;
    panY = (rect.height - worldHeight * scale) / 2;
    updateWorld();
  }

  // Vista per defecte: ample sencer a escriptori i total vertical a mòbil.
  function setInitialView() {
    if (isMobileView()) {
      fitShelfWidth(false, true);
    } else {
      fitShelfWidth(false);
    }
  }

  const statusColors = {
    abandonat: "#b0584f",
    llegint: "#3f8ea6",
    llegit: "#5a8f5a",
    pendent: "#b58b3a",
  };

  function statusEditor(book, currentValue) {
    const current = valueText(currentValue).trim();
    const values = new Map();
    for (const item of books) {
      const text = valueText(item.fields.estat).trim();
      if (text) {
        values.set(normalized(text), {
          value: text,
          label: displayFilterValue("estat", text),
        });
      }
    }
    if (current && !values.has(normalized(current))) {
      values.set(normalized(current), {
        value: current,
        label: displayFilterValue("estat", current),
      });
    }

    const options = [...values.values()].sort((a, b) => collator.compare(a.label, b.label));
    const group = document.createElement("div");
    group.className = "status-editor";
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", `Estat de ${titleOf(book)}`);
    const buttons = [];

    function update() {
      const active = normalized(book.fields.estat);
      for (const button of buttons) {
        const isActive = normalized(button.dataset.value) === active;
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-checked", String(isActive));
        button.tabIndex = isActive || (!active && button === buttons[0]) ? 0 : -1;
      }
    }

    if (!options.length) {
      const empty = document.createElement("span");
      empty.textContent = "—";
      group.append(empty);
      return group;
    }

    for (const option of options) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "status-option";
      button.classList.add("editor-control");
      button.dataset.value = option.value;
      button.setAttribute("role", "radio");
      button.style.setProperty(
        "--status-color",
        statusColors[normalized(option.value)] || "#888888",
      );
      const dot = document.createElement("span");
      dot.className = "status-dot";
      dot.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = option.label;
      button.append(dot, label);
      button.addEventListener("click", () => {
        if (editorAuthState !== "authenticated" || editorSavePending) return;
        const previousValue = book.fields.estat;
        if (String(previousValue ?? "") === option.value) return;
        book.fields.estat = option.value;
        update();
        void saveBookField(book, "estat", option.value, previousValue, update);
      });
      button.addEventListener("keydown", (event) => {
        const direction =
          event.key === "ArrowRight" || event.key === "ArrowDown"
            ? 1
            : event.key === "ArrowLeft" || event.key === "ArrowUp"
              ? -1
              : 0;
        if (!direction) return;
        event.preventDefault();
        const index = buttons.indexOf(button);
        const next = buttons[(index + direction + buttons.length) % buttons.length];
        if (editorAuthState !== "authenticated" || editorSavePending) return;
        const previousValue = book.fields.estat;
        if (String(previousValue ?? "") === next.dataset.value) return;
        book.fields.estat = next.dataset.value;
        update();
        next.focus();
        void saveBookField(book, "estat", next.dataset.value, previousValue, update);
      });
      group.append(button);
      buttons.push(button);
    }
    update();
    return group;
  }

  function ratingEditor(book, currentValue) {
    const current = valueText(currentValue).trim();
    let rating = Number.parseInt(current, 10);
    if (!Number.isFinite(rating)) rating = 0;
    rating = Math.max(0, Math.min(5, rating));

    const wrapper = document.createElement("div");
    wrapper.className = "rating-editor";
    const group = document.createElement("div");
    group.className = "star-rating";
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", `Valoració de ${titleOf(book)}`);
    const buttons = [];

    function preview(value) {
      buttons.forEach((button, index) => {
        button.classList.toggle("is-preview", value > 0 && index < value);
      });
    }

    function update() {
      preview(0);
      buttons.forEach((button, index) => {
        button.classList.toggle("is-filled", index < rating);
        button.setAttribute("aria-checked", String(index + 1 === rating));
        button.tabIndex = index + 1 === rating || (rating === 0 && index === 0) ? 0 : -1;
      });
      clearButton.dataset.rating = String(rating);
      clearButton.disabled =
        rating === 0 || editorAuthState !== "authenticated" || editorSavePending;
    }

    for (let value = 1; value <= 5; value += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "star-button";
      button.classList.add("editor-control");
      button.setAttribute("role", "radio");
      button.setAttribute("aria-label", `${value} ${value === 1 ? "estrella" : "estrelles"}`);
      button.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.3 6.1 20.5l1.3-6.5L2.5 9.4l6.6-.8z"/></svg>';
      button.addEventListener("click", () => {
        if (editorAuthState !== "authenticated" || editorSavePending) return;
        const previousValue = book.fields.valoracio;
        if (String(previousValue ?? "") === String(value)) return;
        const previousRating = rating;
        rating = value;
        book.fields.valoracio = String(value);
        update();
        void saveBookField(book, "valoracio", String(value), previousValue, () => {
          rating = previousRating;
          update();
        });
      });
      button.addEventListener("pointerenter", (event) => {
        if (event.pointerType === "mouse") preview(value);
      });
      button.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        if (editorAuthState !== "authenticated" || editorSavePending) return;
        event.preventDefault();
        const next = Math.max(1, Math.min(5, rating + (event.key === "ArrowRight" ? 1 : -1)));
        const previousValue = book.fields.valoracio;
        if (String(previousValue ?? "") === String(next)) return;
        const previousRating = rating;
        rating = next;
        book.fields.valoracio = String(next);
        update();
        buttons[next - 1]?.focus();
        void saveBookField(book, "valoracio", String(next), previousValue, () => {
          rating = previousRating;
          update();
        });
      });
      group.append(button);
      buttons.push(button);
    }
    group.addEventListener("pointerleave", () => preview(0));

    const clearButton = document.createElement("button");
    clearButton.type = "button";
    clearButton.className = "rating-clear";
    clearButton.classList.add("editor-control");
    clearButton.textContent = "×";
    clearButton.setAttribute("aria-label", "Posa la valoració a 0");
    clearButton.title = "Valoració 0";
    clearButton.addEventListener("click", () => {
      if (editorAuthState !== "authenticated" || editorSavePending || rating === 0) return;
      const previousValue = book.fields.valoracio;
      const previousRating = rating;
      rating = 0;
      book.fields.valoracio = "0";
      update();
      void saveBookField(book, "valoracio", "0", previousValue, () => {
        rating = previousRating;
        update();
      });
    });

    wrapper.append(group, clearButton);
    update();
    return wrapper;
  }

  function fieldEditor(book, key, currentValue) {
    return key === "valoracio"
      ? ratingEditor(book, currentValue)
      : statusEditor(book, currentValue);
  }

  function saveBookField(book, field, value, previousValue, rollback) {
    if (editorAuthState !== "authenticated" || !editorToken) return;
    let pending = pendingBookSaves.get(book.id);
    if (!pending) {
      pending = { book, fields: {}, previous: {}, rollbacks: [], timer: null };
      pendingBookSaves.set(book.id, pending);
    }
    if (!(field in pending.previous)) pending.previous[field] = previousValue;
    pending.fields[field] = value;
    if (rollback) pending.rollbacks.push(rollback);
    window.clearTimeout(pending.timer);
    pending.timer = window.setTimeout(() => {
      pendingBookSaves.delete(book.id);
      void flushBookSave(pending);
    }, 800);
    editorNotice = "Canvis pendents de desar…";
    refreshEditorAccess();
  }

  async function flushBookSave(pending) {
    const { book, fields, previous, rollbacks } = pending;
    if (editorAuthState !== "authenticated" || !editorToken) {
      Object.assign(book.fields, previous);
      for (const rollback of rollbacks.reverse()) rollback();
      return;
    }
    editorSavePending = true;
    editorNotice = "Desant…";
    refreshEditorAccess();

    try {
      const response = await fetch(`${EDITOR_API}/api/books/${encodeURIComponent(book.id)}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${editorToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ fields }),
      });
      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        clearSessionToken();
        editorToken = null;
        editorLogin = "";
        editorAuthState = "anonymous";
        throw new Error("La sessió ha caducat. Torna a iniciar sessió.");
      }
      if (!response.ok || !result.saved) {
        const error = new Error(result.error || "No s'ha pogut desar el canvi.");
        error.status = response.status;
        throw error;
      }

      modalEdited = true;
      storeOptimisticFields(book.id, fields);
      editorNotice = result.unchanged
        ? "Aquest valor ja estava desat."
        : "Desat a GitHub. La prestatgeria s’actualitzarà en uns instants.";
    } catch (error) {
      Object.assign(book.fields, previous);
      for (const rollback of rollbacks.reverse()) rollback();
      editorNotice =
        error instanceof TypeError
          ? "No s’ha pogut connectar. Comprova la connexió i torna-ho a provar."
          : error.message || "No s'ha pogut desar el canvi.";
    } finally {
      editorSavePending = false;
      refreshEditorAccess();
    }
  }

  function makeEditorAccessPanel(book) {
    const panel = document.createElement("div");
    panel.className = "editor-access";

    const message = document.createElement("p");
    message.className = "editor-access-message";
    message.setAttribute("role", "status");
    message.setAttribute("aria-live", "polite");

    const button = document.createElement("button");
    button.type = "button";
    button.className = "editor-auth-button";
    button.addEventListener("click", () => {
      if (editorAuthState === "authenticated") {
        void endEditorSession();
      } else {
        beginEditorLogin(book);
      }
    });

    panel.append(message, button);
    editorStatusElement = message;
    editorAuthButton = button;
    refreshEditorAccess();
    return panel;
  }

  function refreshEditorAccess() {
    const authenticated = editorAuthState === "authenticated";
    const canEdit = authenticated && !editorSavePending;
    dialog.classList.toggle("editor-locked", !canEdit);
    dialogContent
      .querySelectorAll(".editor-control")
      .forEach((control) => {
        const isEmptyRatingClear =
          control.classList.contains("rating-clear") && control.dataset.rating === "0";
        control.disabled = !canEdit || isEmptyRatingClear;
      });

    if (!editorStatusElement?.isConnected || !editorAuthButton?.isConnected) return;
    if (editorNotice) {
      editorStatusElement.textContent = editorNotice;
    } else if (editorAuthState === "checking") {
      editorStatusElement.textContent = "Comprovant la sessió…";
    } else if (authenticated) {
      editorStatusElement.textContent = `Sessió iniciada com ${editorLogin}.`;
    } else if (editorAuthState === "error") {
      editorStatusElement.textContent = "No s’ha pogut comprovar la sessió.";
    } else {
      editorStatusElement.textContent = "Inicia sessió amb GitHub per editar.";
    }

    editorAuthButton.textContent = authenticated
      ? "Tanca la sessió"
      : "Inicia sessió amb GitHub";
    editorAuthButton.disabled = editorAuthState === "checking" || editorSavePending;
  }

  function beginEditorLogin(book) {
    try {
      sessionStorage.setItem(PENDING_BOOK_KEY, book.id);
    } catch {
      // The OAuth flow can still proceed even if session storage is unavailable.
    }
    window.location.assign(`${EDITOR_API}/auth/login`);
  }

  async function endEditorSession() {
    const token = editorToken;
    clearSessionToken();
    editorToken = null;
    editorLogin = "";
    editorAuthState = "anonymous";
    editorNotice = "Sessió tancada.";
    refreshEditorAccess();

    if (!token) return;
    try {
      await fetch(`${EDITOR_API}/api/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // The local session is removed even if the revocation request cannot reach the Worker.
    }
  }

  async function initializeEditorSession() {
    if (!editorToken) {
      editorAuthState = "anonymous";
      refreshEditorAccess();
      reopenPendingBook();
      return;
    }

    try {
      const response = await fetch(`${EDITOR_API}/api/session`, {
        headers: { Authorization: `Bearer ${editorToken}` },
      });
      if (!response.ok) throw new Error("No s’ha pogut validar la sessió.");
      const result = await response.json();
      if (result.authenticated) {
        editorAuthState = "authenticated";
        editorLogin = result.login || "";
        editorNotice = "";
      } else {
        clearSessionToken();
        editorToken = null;
        editorAuthState = "anonymous";
      }
    } catch {
      editorAuthState = "error";
      editorNotice = "";
    }

    refreshEditorAccess();
    reopenPendingBook();
  }

  function reopenPendingBook() {
    let pendingId = "";
    try {
      pendingId = sessionStorage.getItem(PENDING_BOOK_KEY) || "";
      sessionStorage.removeItem(PENDING_BOOK_KEY);
    } catch {
      // The user can reopen the book manually if session storage is unavailable.
    }

    const pendingBook = books.find((book) => book.id === pendingId);
    if (pendingBook && (editorAuthState === "authenticated" || editorNotice)) {
      openBook(pendingBook, null);
    }
  }

  function consumeAuthCallback() {
    if (!window.location.hash) return { token: null, notice: "" };

    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get("auth_token");
    const error = params.get("auth_error");
    if (!token && !error) return { token: null, notice: "" };

    if (error) clearSessionToken();
    if (token) {
      try {
        sessionStorage.setItem(SESSION_KEY, token);
      } catch {
        history.replaceState(null, document.title, `${window.location.pathname}${window.location.search}`);
        return { token: null, notice: "No s’ha pogut desar la sessió en aquest navegador." };
      }
    }
    history.replaceState(null, document.title, `${window.location.pathname}${window.location.search}`);

    const messages = {
      invalid_state: "No s’ha pogut validar l’inici de sessió. Torna-ho a provar.",
      github_exchange: "GitHub no ha pogut completar l’inici de sessió.",
      github_identity: "No s’ha pogut verificar el compte de GitHub.",
      not_authorized: "Aquest compte de GitHub no té permís per editar.",
    };
    return { token, notice: messages[error] || "" };
  }

  function getSessionToken() {
    try {
      return sessionStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  }

  function clearSessionToken() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Nothing else is required; the Worker session expires after eight hours.
    }
  }

  function openBook(book, card, updateHistory = true) {
    if (!dialog.open) {
      viewBeforeDialog = { scale, panX, panY, userHasMovedView };
    }
    lastBookCard = card || null;
    lastBookId = book.id;
    modalEdited = false;
    editorStatusElement = null;
    editorAuthButton = null;
    dialogContent.replaceChildren();
    const layout = document.createElement("div");
    layout.className = "dialog-layout";
    layout.append(coverElement(book, "dialog-cover"));

    const details = document.createElement("div");
    details.className = "dialog-details";
    const heading = document.createElement("h2");
    heading.id = "dialog-title";
    heading.textContent = titleOf(book);
    details.append(heading);

    const fields = document.createElement("dl");
    fields.className = "book-fields";
    const hiddenFields = new Set(["titol", "mida", "portada", "publicar", "tags"]);
    const editableFields = new Set(["estat", "valoracio"]);
    const orderedKeys = [
      ...new Set([...book.fieldOrder, ...Object.keys(book.fields)]),
    ].filter((key) => !hiddenFields.has(key) && key in book.fields);
    for (const key of orderedKeys) {
      const value = book.fields[key];
      const term = document.createElement("dt");
      term.textContent = fieldLabels[key] || key;
      if (key === "valoracio") term.classList.add("field-term-rating");
      const definition = document.createElement("dd");
      if (editableFields.has(key)) {
        definition.append(fieldEditor(book, key, value));
      } else {
        const text = valueText(value);
        definition.textContent = text || "—";
      }
      fields.append(term, definition);
    }
    details.append(fields);
    details.append(makeEditorAccessPanel(book));
    layout.append(details);
    dialogContent.append(layout);

    if (!dialog.open) dialog.showModal();
    if (updateHistory) updateUrl({ push: true, bookId: book.id });
    refreshEditorAccess();
  }

  function applyUrlState() {
    const previousState = JSON.stringify({
      search: searchInput.value,
      sort: sortMode,
      filters: Object.fromEntries(
        Object.entries(activeFilters)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, values]) => [key, [...values].sort()]),
      ),
    });
    const params = new URLSearchParams(window.location.search);
    searchInput.value = params.get("cerca") || "";
    const requestedSort = params.get("ordre") || "default";
    sortMode = [...sortSelect.options].some((option) => option.value === requestedSort)
      ? requestedSort
      : "default";
    sortSelect.value = sortMode;
    const selectedOption = sortSelect.selectedOptions[0];
    if (sortLabel && selectedOption) {
      sortLabel.textContent = selectedOption.dataset.label || "Ordenar";
    }

    activeFilters = {};
    for (const [key] of filterDefinitions) {
      const allowed = new Set(filterPanelStates.find((state) => state.key === key)?.labels.keys() || []);
      const selected = new Set(params.getAll(key).map(normalized).filter((value) => allowed.has(value)));
      if (selected.size) activeFilters[key] = selected;
    }
    return (
      previousState !==
      JSON.stringify({
        search: searchInput.value,
        sort: sortMode,
        filters: Object.fromEntries(
          Object.entries(activeFilters)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, values]) => [key, [...values].sort()]),
        ),
      })
    );
  }

  function updateUrl({ push = false, bookId } = {}) {
    const url = new URL(window.location.href);
    for (const key of ["cerca", "ordre", "idioma", "estat", "valoracio", "llibre"]) {
      url.searchParams.delete(key);
    }
    if (searchInput.value.trim()) url.searchParams.set("cerca", searchInput.value.trim());
    if (sortMode !== "default") url.searchParams.set("ordre", sortMode);
    for (const [key, values] of Object.entries(activeFilters)) {
      for (const value of values) url.searchParams.append(key, value);
    }
    const activeBookId =
      bookId === undefined ? (dialog.open ? lastBookId : null) : bookId;
    if (activeBookId) url.searchParams.set("llibre", activeBookId);
    const state = { ...(history.state || {}), bibliotecaModal: Boolean(activeBookId) };
    if (push) history.pushState(state, "", url);
    else history.replaceState(state, "", url);
  }

  function clearMobileShelfFocus() {
    if (!isMobileView() || lastInteractionWasKeyboard) return;
    const active = document.activeElement;
    if (active && active !== document.body && typeof active.blur === "function") {
      active.blur();
    }
    requestAnimationFrame(() => {
      if (!isMobileView() || lastInteractionWasKeyboard) return;
      const current = document.activeElement;
      if (current && current !== document.body && typeof current.blur === "function") {
        current.blur();
      }
    });
  }

  function closeBookDialog() {
    if (history.state?.bibliotecaModal && new URLSearchParams(location.search).has("llibre")) {
      history.back();
    } else if (dialog.open) {
      dialog.close();
    }
  }

  function restoreUrlState() {
    const filtersChanged = applyUrlState();
    if (!filtersChanged) return;
    syncFilterPanels();
    renderBooks();
    requestAnimationFrame(setInitialView);
  }

  function resetLibrary() {
    window.clearTimeout(searchTimer);
    activeFilters = {};
    searchInput.value = "";
    sortMode = "default";
    sortSelect.value = "default";
    if (sortLabel) sortLabel.textContent = "Ordenar";
    for (const panel of filterPanels) {
      if (panel.open) panel.open = false;
    }
    syncFilterPanels();
    renderBooks();
    requestAnimationFrame(setInitialView);
    updateUrl();
  }

  let searchTimer = null;
  searchInput.addEventListener("input", () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      renderBooks();
      requestAnimationFrame(setInitialView);
      updateUrl();
    }, 120);
  });

  document.querySelector("#reset-all").addEventListener("click", resetLibrary);

  sortSelect.addEventListener("change", () => {
    sortMode = sortSelect.value;
    const selected = sortSelect.selectedOptions[0];
    if (sortLabel && selected) sortLabel.textContent = selected.dataset.label || "Ordenar";
    renderBooks();
    requestAnimationFrame(setInitialView);
    updateUrl();
  });

  viewport.addEventListener("click", (event) => {
    if (suppressClick) {
      event.preventDefault();
      event.stopPropagation();
      clickCandidate = null;
      return;
    }
    const card = event.target.closest?.(".book-card") || (event.detail > 0 ? clickCandidate : null);
    clickCandidate = null;
    if (!card) return;
    const book = books.find((item) => item.id === card.dataset.bookId);
    if (book) openBook(book, card);
  });

  dialogClose.addEventListener("click", closeBookDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeBookDialog();
  });
  dialog.addEventListener("close", () => {
    if (!handlingPopState) updateUrl();
    if (modalEdited) {
      modalEdited = false;
      renderBooks();
    }
    const card =
      (lastBookCard && lastBookCard.isConnected && lastBookCard) ||
      (lastBookId ? shelves.querySelector(`.book-card[data-book-id="${CSS.escape(lastBookId)}"]`) : null);
    if (card) {
      if (lastInteractionWasKeyboard) card.focus();
      else card.blur();
    }
    if (!lastInteractionWasKeyboard) clearMobileShelfFocus();
    lastBookCard = null;
    lastBookId = null;
    if (viewBeforeDialog) {
      ({ scale, panX, panY, userHasMovedView } = viewBeforeDialog);
      viewBeforeDialog = null;
      updateWorld();
    }
  });

  document.querySelector("#zoom-in").addEventListener("click", () => {
    userHasMovedView = true;
    const rect = viewport.getBoundingClientRect();
    zoomAt(scale * 1.2, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });
  document.querySelector("#zoom-out").addEventListener("click", () => {
    userHasMovedView = true;
    const rect = viewport.getBoundingClientRect();
    zoomAt(scale / 1.2, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });
  document.querySelector("#zoom-fit").addEventListener("click", () => {
    userHasMovedView = true;
    if (isMobileView()) fitShelfHeight();
    else fitShelfWidth();
  });

  viewport.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      userHasMovedView = true;
      if (event.ctrlKey || event.metaKey) {
        zoomAt(scale * (event.deltaY < 0 ? 1.08 : 1 / 1.08), event.clientX, event.clientY);
      } else {
        panX -= event.deltaX;
        panY -= event.deltaY;
        updateWorld();
      }
    },
    { passive: false },
  );

  viewport.addEventListener("pointerdown", (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    if (event.target.closest?.(".zoom-controls")) return;
    clickCandidate = null;
    userHasMovedView = true;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      drag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: panX,
        originY: panY,
        moved: false,
        card: event.target.closest?.(".book-card") || null,
      };
      pinch = null;
    } else if (pointers.size === 2) {
      for (const pointerId of pointers.keys()) {
        if (!viewport.hasPointerCapture(pointerId)) viewport.setPointerCapture(pointerId);
      }
      suppressClick = true;
      const points = [...pointers.values()];
      pinch = {
        distance: Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y),
        midpoint: {
          x: (points[0].x + points[1].x) / 2,
          y: (points[0].y + points[1].y) / 2,
        },
      };
      drag = null;
    }
  });

  viewport.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size >= 2 && pinch) {
      const points = [...pointers.values()];
      const distance = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
      const midpoint = {
        x: (points[0].x + points[1].x) / 2,
        y: (points[0].y + points[1].y) / 2,
      };
      const rect = viewport.getBoundingClientRect();
      const localX = pinch.midpoint.x - rect.left;
      const localY = pinch.midpoint.y - rect.top;
      const worldX = (localX - panX) / scale;
      const worldY = (localY - panY) / scale;
      scale = clampScale(scale * (distance / pinch.distance));
      panX = midpoint.x - rect.left - worldX * scale;
      panY = midpoint.y - rect.top - worldY * scale;
      pinch = { distance, midpoint };
      if (event.pointerType === "touch") scheduleTouchWorldUpdate();
      else updateWorld();
      return;
    }

    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) > 12) {
      drag.moved = true;
      viewport.classList.add("is-dragging");
      if (!viewport.hasPointerCapture(event.pointerId)) {
        viewport.setPointerCapture(event.pointerId);
      }
    }
    if (drag.moved) {
      event.preventDefault();
      panX = drag.originX + deltaX;
      panY = drag.originY + deltaY;
      if (event.pointerType === "touch") scheduleTouchWorldUpdate();
      else updateWorld();
    }
  });

  function endPointer(event) {
    if (event.pointerType === "touch") flushTouchWorldUpdate();
    if (drag && drag.pointerId === event.pointerId) {
      if (drag.moved) suppressClick = true;
      else if (event.type === "pointerup") {
        clickCandidate = drag.card;
        window.setTimeout(() => {
          clickCandidate = null;
        }, 250);
      } else {
        clickCandidate = null;
      }
    }
    pointers.delete(event.pointerId);
    if (pointers.size === 0 && suppressClick) {
      window.setTimeout(() => {
        suppressClick = false;
      }, 0);
    }
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 1) {
      const [pointerId, point] = [...pointers.entries()][0];
      drag = {
        pointerId,
        startX: point.x,
        startY: point.y,
        originX: panX,
        originY: panY,
        moved: false,
      };
    } else {
      drag = null;
    }
    viewport.classList.remove("is-dragging");
  }

  viewport.addEventListener("pointerup", endPointer);
  viewport.addEventListener("pointercancel", endPointer);
  viewport.addEventListener("lostpointercapture", (event) => {
    if (!pointers.has(event.pointerId) && pointers.size === 0) {
      drag = null;
      pinch = null;
      viewport.classList.remove("is-dragging");
    }
  });
  window.addEventListener("blur", () => {
    pointers.clear();
    drag = null;
    pinch = null;
    suppressClick = false;
    viewport.classList.remove("is-dragging");
  });
  viewport.addEventListener("keydown", (event) => {
    if (event.target !== viewport) return;
    const step = 70;
    if (event.key === "ArrowLeft") panX += step;
    else if (event.key === "ArrowRight") panX -= step;
    else if (event.key === "ArrowUp") panY += step;
    else if (event.key === "ArrowDown") panY -= step;
    else if (event.key === "+" || event.key === "=") {
      userHasMovedView = true;
      const rect = viewport.getBoundingClientRect();
      zoomAt(scale * 1.15, rect.left + rect.width / 2, rect.top + rect.height / 2);
      event.preventDefault();
      return;
    } else if (event.key === "-") {
      userHasMovedView = true;
      const rect = viewport.getBoundingClientRect();
      zoomAt(scale / 1.15, rect.left + rect.width / 2, rect.top + rect.height / 2);
      event.preventDefault();
      return;
    } else if (event.key === "0") {
      userHasMovedView = true;
      setInitialView();
      event.preventDefault();
      return;
    } else {
      return;
    }
    userHasMovedView = true;
    updateWorld();
    event.preventDefault();
  });

  document.addEventListener(
    "pointerdown",
    () => {
      lastInteractionWasKeyboard = false;
    },
    true,
  );
  document.addEventListener(
    "keydown",
    () => {
      lastInteractionWasKeyboard = true;
    },
    true,
  );

  document.addEventListener("pointerdown", (event) => {
    if (event.target.closest?.(".filter-panel")) return;
    for (const panel of filterPanels) {
      if (panel.open) panel.open = false;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const openPanel = filterPanels.find((panel) => panel.open);
    if (openPanel) {
      openPanel.open = false;
      openPanel.querySelector("summary")?.focus();
      return;
    }
    if (dialog.open) {
      event.preventDefault();
      closeBookDialog();
    }
  });

  makeFilterPanels();
  applyUrlState();
  syncFilterPanels();
  renderBooks();
  requestAnimationFrame(setInitialView);
  const initialBookId = new URLSearchParams(window.location.search).get("llibre");
  const initialBook = books.find((book) => book.id === initialBookId);
  if (initialBook) openBook(initialBook, null, false);
  window.addEventListener("popstate", () => {
    restoreUrlState();
    const bookId = new URLSearchParams(window.location.search).get("llibre");
    const book = books.find((item) => item.id === bookId);
    if (book && (!dialog.open || book.id !== lastBookId)) {
      openBook(book, null, false);
    } else if (!book && dialog.open) {
      handlingPopState = true;
      dialog.close();
      handlingPopState = false;
    }
  });
  void initializeEditorSession();
  window.addEventListener("resize", () => {
    for (const state of filterPanelStates) {
      if (state.panel.open) positionPopover(state);
    }
    if (renderedMobileView !== isMobileView()) {
      renderBooks();
    }
    if (!userHasMovedView) requestAnimationFrame(setInitialView);
  });
})();
