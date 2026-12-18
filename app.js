/* MEU BARCO — aplicativo local.
   Dados e fotos permanecem no aparelho, usando IndexedDB. */

const DB_NAME = "ssPreahDB"; // Mantido para preservar os dados antigos.
const DB_VERSION = 2;

const STORES = [
  "trips",
  "maintenance",
  "fuel",
  "expenses",
  "photos",
  "food",
  "destinations",
  "people",
  "checkHistory",
  "settings",
  "services",
];

let db;
let deferredPrompt = null;

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

const money = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

const dateBR = (d) =>
  d
    ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR")
    : "Data não informada";

const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now() + "-" + Math.random().toString(16).slice(2);

const photoDrafts = new Map();

/* BANCO DE DADOS */

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const database = req.result;

      STORES.forEach((store) => {
        if (!database.objectStoreNames.contains(store)) {
          database.createObjectStore(store, { keyPath: "id" });
        }
      });
    };

    req.onsuccess = () => {
      db = req.result;
      resolve(db);
    };

    req.onerror = () => reject(req.error);
  });
}

function all(store) {
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).getAll();

    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function put(store, obj) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");

    tx.objectStore(store).put(obj);

    tx.oncomplete = () => resolve(obj);
    tx.onerror = () => reject(tx.error);
  });
}

function remove(store, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");

    tx.objectStore(store).delete(id);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function clearStore(store) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");

    tx.objectStore(store).clear();

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* UTILITÁRIOS */

function toast(message) {
  const element = $("#toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  setTimeout(() => element.classList.remove("show"), 2600);
}

function esc(value = "") {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );
}

function imageSource(photo) {
  if (!photo || typeof photo.data !== "string") return "";

  // Só permite imagens em formato Data URL.
  if (!/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(photo.data)) {
    return "";
  }

  return photo.data;
}

function fileData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);

    reader.readAsDataURL(file);
  });
}

async function photosFrom(input) {
  const files = [...(input?.files || [])];

  return Promise.all(
    files.map(async (file) => ({
      name: file.name,
      type: file.type,
      data: await fileData(file),
    })),
  );
}

function formObj(form) {
  return Object.fromEntries(new FormData(form).entries());
}

/* FOTOS DOS FORMULÁRIOS */

function getPhotoInput(form) {
  return form?.querySelector('[name="photos"]');
}

function getPhotoContainer(form) {
  const input = getPhotoInput(form);
  if (!input) return null;

  let container = form.querySelector(".photo-preview");

  if (!container) {
    container = document.createElement("div");
    container.className = "photo-preview";
    container.setAttribute("aria-live", "polite");
  }

  // Mantém a prévia fora da label do campo de arquivo.
  const label = input.closest("label");

  if (label) {
    if (container.parentElement !== form || container.previousElementSibling !== label) {
      label.insertAdjacentElement("afterend", container);
    }
  } else if (!container.parentElement) {
    input.insertAdjacentElement("afterend", container);
  }

  return container;
}

function renderPhotoPreview(form) {
  if (!form) return;

  const container = getPhotoContainer(form);
  if (!container) return;

  const photos = photoDrafts.get(form.id) || [];

  if (!photos.length) {
    container.innerHTML = "";
    return;
  }

  container.innerHTML = `
    <p class="photo-preview-title">
      ✅ ${photos.length} foto(s) selecionada(s) com sucesso!
    </p>

    <div class="photo-preview-grid">
      ${photos.map((photo, index) => {
        const src = imageSource(photo);
        const fileName = photo.name || "Foto sem nome";

        return `
          <div class="photo-preview-item">
            ${src ? `
              <img
                src="${esc(src)}"
                alt="${esc(fileName)}"
              />
            ` : ""}

            <div class="photo-preview-info">
              <span
                class="photo-preview-name"
                title="${esc(fileName)}"
              >
                📄 ${esc(fileName)}
              </span>

              <button
                type="button"
                class="small-btn delete"
                data-remove-draft-photo="${index}"
                data-form="${esc(form.id)}"
                aria-label="Remover foto ${esc(fileName)}"
              >
                Remover
              </button>
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function setFormPhotos(form, photos = []) {
  if (!form) return;

  photoDrafts.set(form.id, [...photos]);

  const input = getPhotoInput(form);
  if (input) input.value = "";

  renderPhotoPreview(form);
}


function setupPhotoInputs() {
  const formIds = [
    "tripForm",
    "maintenanceForm",
    "foodForm",
    "serviceForm",
  ];

  formIds.forEach((formId) => {
    const form = $("#" + formId);
    const input = getPhotoInput(form);

    if (!form || !input) return;

    getPhotoContainer(form);

    input.addEventListener("change", async () => {
      try {
        const newPhotos = await photosFrom(input);

        if (!newPhotos.length) return;

        const currentPhotos = photoDrafts.get(formId) || [];

        photoDrafts.set(formId, [...currentPhotos, ...newPhotos]);

        input.value = "";

        renderPhotoPreview(form);

        const quantidade = newPhotos.length;

        toast(
          quantidade === 1
            ? "✅ Foto selecionada com sucesso!"
            : `✅ ${quantidade} fotos selecionadas com sucesso!`
        );

      } catch (error) {
        console.error(error);
        toast("Não foi possível carregar uma das fotos.");
      }
    });
  });
}

/* FORMULÁRIOS */

function resetForm(form) {
  if (!form) return;

  form.reset();

  if (form.elements.id) {
    form.elements.id.value = "";
  }

  photoDrafts.delete(form.id);
  renderPhotoPreview(form);

  const cancel = $(`[data-cancel="${form.id}"]`);
  if (cancel) cancel.classList.add("hidden");

  const submit = form.querySelector('[type="submit"], button:not([type])');

  if (submit) {
    submit.textContent =
      form.id === "tripForm"
        ? "Salvar passeio"
        : form.id === "serviceForm"
          ? "Salvar serviço"
          : "Salvar";
  }
}

function editForm(formId, obj) {
  const form = $("#" + formId);
  if (!form) return;

  Object.entries(obj).forEach(([key, value]) => {
    if (
      form.elements[key] &&
      typeof value !== "object" &&
      value !== null
    ) {
      form.elements[key].value = value ?? "";
    }
  });

  if (form.elements.id) {
    form.elements.id.value = obj.id;
  }

  // Mantém as fotos antigas durante a edição.
  setFormPhotos(form, obj.photos || []);

  const cancel = $(`[data-cancel="${formId}"]`);
  if (cancel) cancel.classList.remove("hidden");

  const submit = form.querySelector('[type="submit"], button:not([type])');

  if (submit) {
    submit.textContent = "Atualizar registro";
  }

  form.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}

/* CARTÕES E FOTOS */

function photosHTML(photos = []) {
  if (!Array.isArray(photos) || !photos.length) return "";

  const validPhotos = photos
    .map((photo) => ({
      ...photo,
      safeSrc: imageSource(photo),
    }))
    .filter((photo) => photo.safeSrc);

  if (!validPhotos.length) return "";

  return `
    <div class="record-photos">
      ${validPhotos
        .map(
          (photo) => `
            <img
              src="${esc(photo.safeSrc)}"
              alt="${esc(photo.name || "Foto do registro")}"
              loading="lazy"
            />
          `,
        )
        .join("")}
    </div>
  `;
}

function card(item, meta, store, formId) {
  return `
    <article class="record-card">
      <div class="record-body">
        <h3>${esc(item.title || item.name || "Registro")}</h3>

        <p>${meta}</p>

        ${item.notes ? `<p>${esc(item.notes)}</p>` : ""}
        ${item.description ? `<p>${esc(item.description)}</p>` : ""}

        ${photosHTML(item.photos)}

        <div class="record-actions">
          <button
            class="small-btn"
            data-edit="${store}"
            data-id="${esc(item.id)}"
            data-form="${formId}"
          >
            Editar
          </button>

          <button
            class="small-btn delete"
            data-delete="${store}"
            data-id="${esc(item.id)}"
          >
            Excluir
          </button>
        </div>
      </div>
    </article>
  `;
}

function empty(message) {
  return `<div class="empty-state">${message}</div>`;
}

/* SERVIÇOS */

function serviceStatusClass(status) {
  if (status === "Concluído") return "status-concluido";
  if (status === "Em andamento") return "status-andamento";

  return "status-pendente";
}

function servicePriorityClass(priority) {
  if (priority === "Alta") return "priority-alta";
  if (priority === "Média") return "priority-media";

  return "priority-baixa";
}

function renderServices(services) {
  const list = $("#servicesList");
  if (!list) return;

  const pending = services.filter((service) => service.status === "Pendente").length;
  const inProgress = services.filter(
    (service) => service.status === "Em andamento",
  ).length;
  const completed = services.filter(
    (service) => service.status === "Concluído",
  ).length;

  const summary = $("#servicesSummary");

  if (summary) {
    summary.innerHTML = `
      <span>
        Pendentes<br />
        <strong>${pending}</strong>
      </span>

      <span>
        Em andamento<br />
        <strong>${inProgress}</strong>
      </span>

      <span>
        Concluídos<br />
        <strong>${completed}</strong>
      </span>
    `;
  }

  if (!services.length) {
    list.innerHTML = empty("Nenhum serviço solicitado ainda.");
    return;
  }

  list.innerHTML = [...services]
    .sort((a, b) => {
      const dateA = a.dueDate || a.requestDate || "";
      const dateB = b.dueDate || b.requestDate || "";

      return dateA.localeCompare(dateB);
    })
    .map((service) => {
      const status = service.status || "Pendente";
      const priority = service.priority || "Média";

      return `
        <article class="record-card service-card">
          <div class="record-body">
            <div class="service-badges">
              <span class="${serviceStatusClass(status)}">
                ${esc(status)}
              </span>

              <span class="${servicePriorityClass(priority)}">
                Prioridade ${esc(priority)}
              </span>
            </div>

            <h3>${esc(service.title || "Serviço sem título")}</h3>

            <p>
              Solicitado em: ${dateBR(service.requestDate)}
              ${service.dueDate ? ` · Prazo: ${dateBR(service.dueDate)}` : ""}
            </p>

            <p>
              Responsável: ${esc(service.responsible || "Não informado")}
            </p>

            ${
              service.cost
                ? `<p>Valor: ${money(service.cost)}</p>`
                : ""
            }

            ${
              service.description
                ? `<p>${esc(service.description)}</p>`
                : ""
            }

            ${photosHTML(service.photos)}

            <div class="record-actions">
              <button
                class="small-btn"
                data-edit="services"
                data-id="${esc(service.id)}"
                data-form="serviceForm"
              >
                Editar
              </button>

              <button
                class="small-btn delete"
                data-delete="services"
                data-id="${esc(service.id)}"
              >
                Excluir
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

/* RENDERIZAÇÃO GERAL */

async function render() {
  const [
    trips,
    maint,
    fuel,
    expenses,
    photos,
    food,
    dests,
    people,
    checks,
    services,
  ] = await Promise.all([
    all("trips"),
    all("maintenance"),
    all("fuel"),
    all("expenses"),
    all("photos"),
    all("food"),
    all("destinations"),
    all("people"),
    all("checkHistory"),
    all("services"),
  ]);

  if ($("#statTrips")) $("#statTrips").textContent = trips.length;

  if ($("#statMaintenance")) {
    $("#statMaintenance").textContent = maint.length;
  }

  if ($("#statFuel")) $("#statFuel").textContent = fuel.length;

  if ($("#statExpenses")) {
    $("#statExpenses").textContent = money(
      expenses.reduce((total, item) => total + Number(item.value || 0), 0),
    );
  }

  /* Passeios recentes */

  const recent = [...trips]
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .slice(0, 3);

  if ($("#recentTrips")) {
    $("#recentTrips").innerHTML = recent.length
      ? recent
          .map(
            (item) => `
              <article class="record-card">
                <div class="record-body">
                  <h3>${esc(item.title || "Passeio")}</h3>
                  <p>
                    ${dateBR(item.date)} ·
                    ${esc(item.destination || "Destino não informado")}
                  </p>
                  ${photosHTML(item.photos)}
                </div>
              </article>
            `,
          )
          .join("")
      : empty("Seus passeios registrados aparecerão aqui.");
  }

  /* Passeios */

  if ($("#tripsList")) {
    $("#tripsList").innerHTML = trips.length
      ? [...trips]
          .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
          .map((item) =>
            card(
              item,
              `${dateBR(item.date)} ·
              ${esc(item.origin || "Saída não informada")} →
              ${esc(item.destination || "Destino não informado")} ·
              ${Number(item.hours || 0)} h`,
              "trips",
              "tripForm",
            ),
          )
          .join("")
      : empty("Nenhum passeio registrado ainda.");
  }

  /* Manutenções */

  if ($("#maintenanceList")) {
    $("#maintenanceList").innerHTML = maint.length
      ? [...maint]
          .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
          .map((item) =>
            card(
              item,
              `${dateBR(item.date)} · ${esc(item.category || "")} ·
              ${money(item.value)} · Responsável:
              ${esc(item.responsible || "Não informado")}`,
              "maintenance",
              "maintenanceForm",
            ),
          )
          .join("")
      : empty("Nenhuma manutenção registrada.");
  }

  /* Combustível */

  const liters = fuel.reduce(
    (total, item) => total + Number(item.liters || 0),
    0,
  );

  const fuelCost = fuel.reduce(
    (total, item) => total + Number(item.total || 0),
    0,
  );

  if ($("#fuelSummary")) {
    $("#fuelSummary").innerHTML = `
      <span>
        Litros registrados<br />
        <strong>${liters.toLocaleString("pt-BR")} L</strong>
      </span>

      <span>
        Total abastecido<br />
        <strong>${money(fuelCost)}</strong>
      </span>
    `;
  }

  if ($("#fuelList")) {
    $("#fuelList").innerHTML = fuel.length
      ? [...fuel]
          .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
          .map((item) =>
            card(
              item,
              `${dateBR(item.date)} · ${item.liters || 0} L ·
              ${money(item.total)} · ${esc(item.location || "Local não informado")}`,
              "fuel",
              "fuelForm",
            ),
          )
          .join("")
      : empty("Nenhum abastecimento registrado.");
  }

  /* Despesas */

  const totalExpenses = expenses.reduce(
    (total, item) => total + Number(item.value || 0),
    0,
  );

  if ($("#expenseSummary")) {
    $("#expenseSummary").innerHTML = `
      <span>
        Total de despesas<br />
        <strong>${money(totalExpenses)}</strong>
      </span>

      <span>
        Registros<br />
        <strong>${expenses.length}</strong>
      </span>
    `;
  }

  if ($("#expensesList")) {
    $("#expensesList").innerHTML = expenses.length
      ? [...expenses]
          .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
          .map((item) =>
            card(
              item,
              `${dateBR(item.date)} · ${esc(item.category || "")} ·
              ${money(item.value)} · ${esc(item.supplier || "")}`,
              "expenses",
              "expenseForm",
            ),
          )
          .join("")
      : empty("Nenhuma despesa registrada.");
  }

  /* Galeria */

  if ($("#galleryGrid")) {
    $("#galleryGrid").innerHTML = photos.length
      ? [...photos]
          .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
          .map((item) => {
            const src = imageSource(item);

            return `
              <article class="gallery-item">
                ${
                  src
                    ? `<img src="${esc(src)}" alt="${esc(item.title || "Foto")}" loading="lazy" />`
                    : ""
                }

                <button
                  class="small-btn delete"
                  data-delete="photos"
                  data-id="${esc(item.id)}"
                >
                  Excluir
                </button>

                <div>
                  <b>${esc(item.title || "Foto")}</b>
                  <small>${dateBR(item.date)}</small>
                  ${item.notes ? `<p>${esc(item.notes)}</p>` : ""}
                </div>
              </article>
            `;
          })
          .join("")
      : empty("Suas fotos aparecerão aqui depois que você adicionar os primeiros momentos.");
  }

  /* Gastronomia */

  if ($("#foodList")) {
    $("#foodList").innerHTML = food.length
      ? [...food]
          .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
          .map((item) =>
            card(
              item,
              `${dateBR(item.date)} · ${esc(item.people || "")}`,
              "food",
              "foodForm",
            ),
          )
          .join("")
      : empty("Nenhum momento gastronômico registrado.");
  }

  /* Destinos */

  if ($("#destinationsList")) {
    $("#destinationsList").innerHTML = dests.length
      ? dests
          .map((item) =>
            card(
              item,
              `${esc(item.category || "")} · ${esc(item.region || "")}${
                item.map
                  ? ` · <a href="${esc(item.map)}" target="_blank" rel="noopener noreferrer">Abrir mapa</a>`
                  : ""
              }`,
              "destinations",
              "destinationForm",
            ),
          )
          .join("")
      : empty("Nenhum destino salvo.");
  }

  /* Pessoas */

  if ($("#peopleList")) {
    $("#peopleList").innerHTML = people.length
      ? people
          .map((item) =>
            card(
              item,
              esc(item.phone || "Sem telefone"),
              "people",
              "peopleForm",
            ),
          )
          .join("")
      : empty("Nenhuma pessoa cadastrada.");
  }

  /* Histórico do checklist */

  if ($("#checkHistory")) {
    $("#checkHistory").innerHTML = checks.length
      ? [...checks]
          .reverse()
          .map(
            (item) => `
              <article class="record-card">
                <div class="record-body">
                  <h3>Conferência · ${dateBR(item.date)}</h3>
                  <p>
                    ${(item.done || []).length} de
                    ${(item.items || []).length} itens marcados
                  </p>
                  <p>${esc(item.notes || "")}</p>
                </div>
              </article>
            `,
          )
          .join("")
      : empty("Nenhuma conferência salva.");
  }

  /* Serviços solicitados */

  renderServices(services);
}

/* CONFIGURAÇÃO DOS FORMULÁRIOS */

const configs = [
  [
    "tripForm",
    "trips",
    async (obj) => ({
      ...obj,
      hours: Number(obj.hours || 0),
    }),
    "Passeio salvo!",
  ],

  [
    "maintenanceForm",
    "maintenance",
    async (obj) => ({
      ...obj,
      value: Number(obj.value || 0),
      engineHours: Number(obj.engineHours || 0),
    }),
    "Manutenção salva!",
  ],

  [
    "fuelForm",
    "fuel",
    async (obj) => ({
      ...obj,
      liters: Number(obj.liters || 0),
      price: Number(obj.price || 0),
      total: Number(obj.total || 0),
      engineHours: Number(obj.engineHours || 0),
    }),
    "Abastecimento salvo!",
  ],

  [
    "expenseForm",
    "expenses",
    async (obj) => ({
      ...obj,
      value: Number(obj.value || 0),
    }),
    "Despesa salva!",
  ],

  [
    "foodForm",
    "food",
    async (obj) => obj,
    "Momento salvo!",
  ],

  [
    "destinationForm",
    "destinations",
    async (obj) => obj,
    "Lugar salvo!",
  ],

  [
    "peopleForm",
    "people",
    async (obj) => obj,
    "Pessoa salva!",
  ],

  [
    "serviceForm",
    "services",
    async (obj) => ({
      ...obj,
      cost: Number(obj.cost || 0),
    }),
    "Serviço salvo!",
  ],
];

configs.forEach(([formId, store, build, message]) => {
  const form = $("#" + formId);
  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    try {
      const raw = formObj(form);
      const id = raw.id || uid();

      const old = raw.id
        ? (await all(store)).find((item) => item.id === id)
        : null;

      const photos = photoDrafts.get(formId) || old?.photos || [];

      const obj = {
        ...old,
        ...(await build(raw)),
        id,
        photos: [...photos],
      };

      await put(store, obj);

      resetForm(form);
      await render();

      toast(message);
    } catch (error) {
      console.error(error);
      toast("Não foi possível salvar. Verifique o espaço disponível.");
    }
  });
});

/* GALERIA DE FOTOS */

const photoForm = $("#photoForm");

if (photoForm) {
  photoForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    try {
      const raw = formObj(photoForm);
      const images = await photosFrom(photoForm.elements.photos);

      if (!images.length) {
        toast("Selecione pelo menos uma foto.");
        return;
      }

      for (const photo of images) {
        await put("photos", {
          ...photo,
          id: uid(),
          title: raw.title,
          date: raw.date,
          notes: raw.notes,
        });
      }

      photoForm.reset();
      await render();

      toast("Fotos adicionadas à galeria!");
    } catch (error) {
      console.error(error);
      toast("Não foi possível adicionar as fotos.");
    }
  });
}

/* DADOS DA EMBARCAÇÃO */

const boatForm = $("#boatForm");

if (boatForm) {
  boatForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    await put("settings", {
      id: "boat",
      ...formObj(boatForm),
    });

    toast("Dados da embarcação salvos!");
  });
}

/* CANCELAR EDIÇÃO */

$$("[data-cancel]").forEach((button) => {
  button.addEventListener("click", () => {
    resetForm($("#" + button.dataset.cancel));
  });
});

/* EVENTOS GERAIS */

document.addEventListener("click", async (event) => {
  /* Navegação */

  const go = event.target.closest("[data-go]");

  if (go) {
    const destination = go.dataset.go;

    if (destination === "mais") {
      $("#moreMenu")?.classList.toggle("hidden");
      return;
    }

    $("#moreMenu")?.classList.add("hidden");
    navigate(destination);
  }

  /* Remover uma foto da pré-visualização */

  const removeDraft = event.target.closest("[data-remove-draft-photo]");

  if (removeDraft) {
    const formId = removeDraft.dataset.form;
    const index = Number(removeDraft.dataset.removeDraftPhoto);
    const photos = photoDrafts.get(formId) || [];

    photos.splice(index, 1);
    photoDrafts.set(formId, photos);

    renderPhotoPreview($("#" + formId));
    return;
  }

  /* Excluir registro */

  const deleteButton = event.target.closest("[data-delete]");

  if (
    deleteButton &&
    confirm("Excluir este registro? Essa ação não poderá ser desfeita.")
  ) {
    await remove(
      deleteButton.dataset.delete,
      deleteButton.dataset.id,
    );

    await render();
    toast("Registro excluído.");
  }

  /* Editar registro */

  const editButton = event.target.closest("[data-edit]");

  if (editButton) {
    const item = (await all(editButton.dataset.edit)).find(
      (entry) => entry.id === editButton.dataset.id,
    );

    if (item) {
      editForm(editButton.dataset.form, item);
    }
  }
});

/* NAVEGAÇÃO */

function navigate(id) {
  $$(".page").forEach((page) => {
    page.classList.toggle("active", page.id === id);
  });

  $$(".nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.go === id);
  });

  window.scrollTo({
    top: 0,
    behavior: "smooth",
  });
}

/* FOTO DE CAPA */

const changeCoverButton = $("#changeCoverBtn");
const coverInput = $("#coverInput");

if (changeCoverButton && coverInput) {
  changeCoverButton.addEventListener("click", () => {
    coverInput.click();
  });

  coverInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    try {
      const data = await fileData(file);

      await put("settings", {
        id: "cover",
        data,
      });

      $("#hero").style.backgroundImage = `url("${data}")`;

      toast("Foto de capa atualizada!");
    } catch (error) {
      console.error(error);
      toast("Não foi possível atualizar a foto de capa.");
    }
  });
}

/* CONFIGURAÇÕES SALVAS */

async function loadSettings() {
  const settings = await all("settings");

  const cover = settings.find((item) => item.id === "cover");

  if (cover?.data && $("#hero")) {
    $("#hero").style.backgroundImage = `url("${cover.data}")`;
  }

  const boat = settings.find((item) => item.id === "boat");

  if (boat && $("#boatForm")) {
    Object.entries(boat).forEach(([key, value]) => {
      if ($("#boatForm").elements[key]) {
        $("#boatForm").elements[key].value = value;
      }
    });
  }
}

/* CHECKLIST DE SAÍDA */

const checklistDefaults = [
  "Combustível conferido",
  "Óleo e fluidos verificados",
  "Bateria e parte elétrica verificadas",
  "Coletes salva-vidas disponíveis",
  "Equipamentos de segurança conferidos",
  "Comunicação funcionando",
  "Documentos da embarcação a bordo",
  "Previsão e condições meteorológicas verificadas",
  "Condições gerais da embarcação verificadas",
];

const checklistItems = $("#checklistItems");

if (checklistItems) {
  checklistItems.innerHTML = checklistDefaults
    .map(
      (item, index) => `
        <label class="check-item">
          <input type="checkbox" value="${index}" />
          ${esc(item)}
        </label>
      `,
    )
    .join("");
}

$("#resetChecklist")?.addEventListener("click", () => {
  $$("#checklistItems input").forEach((input) => {
    input.checked = false;
  });

  if ($("#checkNotes")) $("#checkNotes").value = "";
});

$("#saveChecklist")?.addEventListener("click", async () => {
  const done = $$("#checklistItems input:checked").map((x) => Number(x.value));
  await put("checkHistory", {
    id: uid(),
    date: new Date().toISOString().slice(0, 10),
    done,
    items: checklistDefaults,
    notes: $("#checkNotes")?.value || "",
  });

  await render();
  toast("Conferência salva!");
});

/* BACKUP E RESTAURAÇÃO */

$("#exportBackup")?.addEventListener("click", async () => {
  try {
    const data = {
      app: "Meu Barco",
      previousApp: "SS PREAH",
      version: 2,
      exportedAt: new Date().toISOString(),
      stores: {},
    };

    for (const store of STORES) {
      data.stores[store] = await all(store);
    }

    const blob = new Blob(
      [JSON.stringify(data)],
      { type: "application/json" },
    );

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = `meu-barco-backup-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;

    anchor.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    toast("Backup exportado!");
  } catch (error) {
    console.error(error);
    toast("Erro ao gerar backup.");
  }
});

$("#importBackup")?.addEventListener("click", async () => {
  const file = $("#importFile")?.files[0];

  if (!file) {
    toast("Escolha um arquivo de backup.");
    return;
  }

  if (
    !confirm(
      "A restauração substituirá os dados atuais deste aparelho. Você já exportou um backup atualizado?",
    )
  ) {
    return;
  }

  try {
    const data = JSON.parse(await file.text());

    const validApp =
      data.app === "SS PREAH" ||
      data.app === "Meu Barco";

    if (!validApp || !data.stores) {
      throw new Error("Arquivo de backup inválido.");
    }

    for (const store of STORES) {
      await clearStore(store);

      const records = data.stores[store] || [];

      for (const item of records) {
        await put(store, item);
      }
    }

    await loadSettings();
    await render();

    toast("Backup restaurado com sucesso!");
  } catch (error) {
    console.error(error);
    toast("Não foi possível restaurar esse arquivo.");
  }
});

/* APAGAR TODOS OS DADOS */

$("#deleteAll")?.addEventListener("click", async () => {
  if (
    !confirm(
      "Tem certeza? Todos os registros, fotos e dados serão apagados deste aparelho.",
    )
  ) {
    return;
  }

  if (!confirm("Última confirmação: você já fez um backup?")) {
    return;
  }

  for (const store of STORES) {
    await clearStore(store);
  }

  location.reload();
});

/* INSTALAÇÃO DA PWA */

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredPrompt = event;

  $("#installBtn")?.classList.remove("hidden");
});

$("#installBtn")?.addEventListener("click", async () => {
  if (!deferredPrompt) return;

  deferredPrompt.prompt();

  await deferredPrompt.userChoice;

  deferredPrompt = null;

  $("#installBtn")?.classList.add("hidden");
});

/* SERVICE WORKER */

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .catch(console.error);
  });
}

/* INICIALIZAÇÃO */

(async () => {
  try {
    await openDB();
    await loadSettings();

    setupPhotoInputs();

    await render();
  } catch (error) {
    console.error("Erro ao iniciar o Meu Barco:", error);
    toast("Erro ao abrir o aplicativo. Verifique os dados do aparelho.");
  }
})();
