(() => {
  "use strict";

  const dataNode = document.querySelector("#book-data");
  const viewport = document.querySelector("#library-viewport");
  const world = document.querySelector("#library-world");
  const shelves = document.querySelector("#shelves");
  const searchInput = document.querySelector("#search");
  const sortSelect = document.querySelector("#sort");
  const filterControls = document.querySelector("#filter-controls");
  const resultCount = document.querySelector("#result-count");
  const dialog = document.querySelector("#book-dialog");
  const dialogContent = document.querySelector("#dialog-content");
  const dialogClose = document.querySelector("#dialog-close");

  if (!dataNode || !viewport || !world || !shelves) return;

  const books = JSON.parse(dataNode.textContent || "[]").map((book) => ({
    id: book.id,
    fields: book.fields || {},
    cover: book.cover || "",
  }));
  const collator = new Intl.Collator("ca", {
    sensitivity: "base",
    numeric: true,
    ignorePunctuation: true,
  });
  const filterDefinitions = [
    ["categoria", "Categoria"],
    ["genere", "Gènere"],
    ["editorial", "Editorial"],
    ["autor", "Autor"],
    ["estat", "Estat"],
    ["idioma", "Idioma"],
    ["valoracio", "Valoració"],
    ["mida", "Mida"],
    ["tags", "Etiquetes"],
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
    portada: "Portada",
    mida: "Mida",
    tags: "Etiquetes",
    publicar: "Publicar",
  };

  let sortMode = "default";
  let activeFilters = {};
  let scale = 1;
  let panX = 0;
  let panY = 0;
  let suppressClick = false;
  let drag = null;
  let pinch = null;
  const pointers = new Map();
  const mobileQuery = window.matchMedia("(max-width: 760px)");

  function valueText(value) {
    if (value === null || value === undefined || value === "") return "";
    if (Array.isArray(value)) return value.map(valueText).filter(Boolean).join(", ");
    if (typeof value === "boolean") return value ? "Sí" : "No";
    return String(value);
  }

  function normalized(value) {
    return valueText(value).trim().toLocaleLowerCase("ca");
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

  function makeFilterControls() {
    filterControls.replaceChildren();
    for (const [key, label] of filterDefinitions) {
      const values = new Map();
      for (const book of books) {
        for (const value of fieldValues(book, key)) {
          const text = valueText(value).trim();
          if (text) values.set(normalized(text), text);
        }
      }

      const wrapper = document.createElement("label");
      wrapper.className = "filter-field";
      wrapper.append(document.createTextNode(label));

      const select = document.createElement("select");
      select.dataset.filter = key;
      select.setAttribute("aria-label", `Filtra per ${label.toLocaleLowerCase("ca")}`);
      const allOption = document.createElement("option");
      allOption.value = "";
      allOption.textContent = "Tots";
      select.append(allOption);

      [...values.entries()]
        .sort((a, b) => collator.compare(a[1], b[1]))
        .forEach(([value, text]) => {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = text;
          select.append(option);
        });

      select.addEventListener("change", () => {
        if (select.value) activeFilters[key] = select.value;
        else delete activeFilters[key];
        renderBooks();
        requestAnimationFrame(fitShelves);
      });

      wrapper.append(select);
      filterControls.append(wrapper);
    }
  }

  function matchesFilters(book) {
    for (const [key, selected] of Object.entries(activeFilters)) {
      const values = fieldValues(book, key).map(normalized);
      if (!values.includes(selected)) return false;
    }
    return true;
  }

  function matchesSearch(book, query) {
    if (!query) return true;
    const searchable = Object.values(book.fields).map(valueText).join(" ");
    return normalized(searchable).includes(query);
  }

  function coverElement(book, className = "book-cover") {
    const cover = document.createElement("span");
    cover.className = className;

    if (book.cover) {
      const image = document.createElement("img");
      image.src = book.cover;
      image.alt = `Coberta de ${titleOf(book)}`;
      image.loading = "lazy";
      image.draggable = false;
      cover.append(image);
    } else {
      const placeholder = document.createElement("span");
      placeholder.className = className === "dialog-cover" ? "dialog-placeholder" : "cover-placeholder";
      placeholder.textContent = titleOf(book);
      cover.append(placeholder);
    }

    return cover;
  }

  function makeBookCard(book) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "book-card";
    button.dataset.bookId = book.id;
    button.dataset.size = normalized(book.fields.mida) || "mitjà";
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

    shelves.replaceChildren();
    if (!visibleBooks.length) {
      shelves.style.setProperty("--shelf-columns", mobileQuery.matches ? "10" : "18");
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No s'han trobat llibres amb aquests criteris.";
      shelves.append(empty);
      updateWorld();
      resultCount.textContent = "Cap llibre";
      return;
    }

    const columns = mobileQuery.matches ? 10 : 18;
    shelves.style.setProperty("--shelf-columns", String(columns));
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < visibleBooks.length; index += columns) {
      fragment.append(
        makeShelfRow(visibleBooks.slice(index, index + columns), Math.floor(index / columns) + 1),
      );
    }
    shelves.append(fragment);
    updateWorld();
    resultCount.textContent = `${visibleBooks.length} ${visibleBooks.length === 1 ? "llibre" : "llibres"}`;
  }

  function updateWorld() {
    clampPan();
    world.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${scale})`;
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

  function clampScale(nextScale) {
    return Math.max(0.22, Math.min(2.2, nextScale));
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

  function fitShelves() {
    const rect = viewport.getBoundingClientRect();
    const worldWidth = world.scrollWidth;
    const worldHeight = world.scrollHeight;
    if (!worldWidth || !worldHeight) return;
    scale = clampScale(
      Math.min((rect.width - 48) / worldWidth, (rect.height - 70) / worldHeight),
    );
    panX = (rect.width - worldWidth * scale) / 2;
    panY = (rect.height - worldHeight * scale) / 2;
    updateWorld();
  }

  function setInitialView() {
    const rect = viewport.getBoundingClientRect();
    const rows = [...shelves.querySelectorAll(".shelf-row")];
    if (!rows.length) {
      fitShelves();
      return;
    }
    const rowGap = Number.parseFloat(getComputedStyle(shelves).rowGap) || 0;
    const rowPitch =
      rows.length > 1
        ? rows[1].offsetTop - rows[0].offsetTop
        : rows[0].offsetHeight + rowGap;
    scale = clampScale(rect.height / (2 * rowPitch));
    const centerRow = rows[Math.floor(rows.length / 2)];
    const rowCenterY = centerRow.offsetTop + centerRow.offsetHeight / 2;
    panX = (rect.width - world.scrollWidth * scale) / 2;
    panY = rect.height / 2 - rowCenterY * scale;
    updateWorld();
  }

  function openBook(book) {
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
    const entries = Object.entries(book.fields);
    for (const [key, value] of entries) {
      const term = document.createElement("dt");
      term.textContent = fieldLabels[key] || key;
      const definition = document.createElement("dd");
      if (key === "portada" && book.cover) {
        const link = document.createElement("a");
        link.href = book.cover;
        link.target = "_blank";
        link.rel = "noreferrer";
        link.textContent = valueText(value);
        definition.append(link);
      } else if (key === "tags" && Array.isArray(value) && value.length === 0) {
        definition.textContent = "Cap etiqueta";
      } else {
        definition.textContent = valueText(value) || "—";
      }
      fields.append(term, definition);
    }
    details.append(fields);
    layout.append(details);
    dialogContent.append(layout);

    if (!dialog.open) dialog.showModal();
  }

  function resetFilters() {
    activeFilters = {};
    filterControls.querySelectorAll("select").forEach((select) => {
      select.value = "";
    });
    searchInput.value = "";
    renderBooks();
  }

  searchInput.addEventListener("input", () => {
    renderBooks();
    requestAnimationFrame(fitShelves);
  });
  sortSelect.addEventListener("change", () => {
    sortMode = sortSelect.value;
    renderBooks();
  });
  document.querySelector("#reset-filters").addEventListener("click", resetFilters);
  shelves.addEventListener("click", (event) => {
    const card = event.target.closest(".book-card");
    if (!card) return;
    if (suppressClick) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const book = books.find((item) => item.id === card.dataset.bookId);
    if (book) openBook(book);
  });
  dialogClose.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    const active = document.activeElement;
    if (active && active.matches(".book-card")) active.focus();
  });

  document.querySelector("#zoom-in").addEventListener("click", () => {
    const rect = viewport.getBoundingClientRect();
    zoomAt(scale * 1.2, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });
  document.querySelector("#zoom-out").addEventListener("click", () => {
    const rect = viewport.getBoundingClientRect();
    zoomAt(scale / 1.2, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });
  document.querySelector("#zoom-fit").addEventListener("click", fitShelves);

  viewport.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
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
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const captureTarget = event.target.closest?.(".book-card") || viewport;
    captureTarget.setPointerCapture(event.pointerId);
    if (pointers.size === 1) {
      drag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: panX,
        originY: panY,
        moved: false,
      };
      pinch = null;
    } else if (pointers.size === 2) {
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
      updateWorld();
      return;
    }

    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) > 7) {
      drag.moved = true;
      viewport.classList.add("is-dragging");
    }
    if (drag.moved) {
      event.preventDefault();
      panX = drag.originX + deltaX;
      panY = drag.originY + deltaY;
      updateWorld();
    }
  });

  function endPointer(event) {
    if (drag && drag.pointerId === event.pointerId && drag.moved) {
      suppressClick = true;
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
  viewport.addEventListener("keydown", (event) => {
    if (event.target !== viewport) return;
    const step = 70;
    if (event.key === "ArrowLeft") panX += step;
    else if (event.key === "ArrowRight") panX -= step;
    else if (event.key === "ArrowUp") panY += step;
    else if (event.key === "ArrowDown") panY -= step;
    else if (event.key === "+" || event.key === "=") {
      const rect = viewport.getBoundingClientRect();
      zoomAt(scale * 1.15, rect.left + rect.width / 2, rect.top + rect.height / 2);
      event.preventDefault();
      return;
    } else if (event.key === "-") {
      const rect = viewport.getBoundingClientRect();
      zoomAt(scale / 1.15, rect.left + rect.width / 2, rect.top + rect.height / 2);
      event.preventDefault();
      return;
    } else if (event.key === "0") {
      fitShelves();
      event.preventDefault();
      return;
    } else {
      return;
    }
    updateWorld();
    event.preventDefault();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && dialog.open) dialog.close();
  });

  makeFilterControls();
  renderBooks();
  requestAnimationFrame(setInitialView);
  mobileQuery.addEventListener("change", () => {
    renderBooks();
    requestAnimationFrame(setInitialView);
  });
  window.addEventListener("resize", () => requestAnimationFrame(setInitialView));
})();
