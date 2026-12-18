/* SS PREAH — aplicativo local. Dados e fotos permanecem no aparelho. */
const DB_NAME = "ssPreahDB",
  DB_VERSION = 1;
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
];
let db,
  deferredPrompt = null;
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const money = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateBR = (d) =>
  d ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR") : "Data não informada";
const uid = () =>
  crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2);
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      STORES.forEach((s) => {
        if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: "id" });
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function all(store) {
  return new Promise((res, rej) => {
    const r = db.transaction(store).objectStore(store).getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}
function put(store, obj) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(obj);
    tx.oncomplete = () => res(obj);
    tx.onerror = () => rej(tx.error);
  });
}
function remove(store, id) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
function clearStore(store) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).clear();
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}
function esc(s = "") {
  return String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}
function fileData(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}
async function photosFrom(input) {
  const fs = [...(input?.files || [])];
  return Promise.all(
    fs.map(async (f) => ({ name: f.name, type: f.type, data: await fileData(f) })),
  );
}
function formObj(form) {
  return Object.fromEntries(new FormData(form).entries());
}
function resetForm(form) {
  form.reset();
  form.elements.id && (form.elements.id.value = "");
  const cancel = $(`[data-cancel="${form.id}"]`);
  if (cancel) cancel.classList.add("hidden");
  const submit = form.querySelector('[type="submit"],button:not([type])');
  if (submit) submit.textContent = form.id === "tripForm" ? "Salvar passeio" : "Salvar";
}
function editForm(formId, obj) {
  const f = $("#" + formId);
  Object.entries(obj).forEach(([k, v]) => {
    if (f.elements[k] && typeof v !== "object") f.elements[k].value = v ?? "";
  });
  if (f.elements.id) f.elements.id.value = obj.id;
  const c = $(`[data-cancel="${formId}"]`);
  if (c) c.classList.remove("hidden");
  f.scrollIntoView({ behavior: "smooth", block: "start" });
}
function card(item, meta, store, formId) {
  return `<article class="record-card"><div class="record-body"><h3>${esc(item.title || item.name || "Registro")}</h3><p>${meta}</p>${item.notes ? `<p>${esc(item.notes)}</p>` : ""}<div class="record-actions"><button class="small-btn" data-edit="${store}" data-id="${item.id}" data-form="${formId}">Editar</button><button class="small-btn delete" data-delete="${store}" data-id="${item.id}">Excluir</button></div></div></article>`;
}
function empty(msg) {
  return `<div class="empty-state">${msg}</div>`;
}
async function render() {
  const [trips, maint, fuel, expenses, photos, food, dests, people, checks] = await Promise.all(
    STORES.filter((s) => s !== "settings").map(all),
  );
  $("#statTrips").textContent = trips.length;
  $("#statMaintenance").textContent = maint.length;
  $("#statFuel").textContent = fuel.length;
  $("#statExpenses").textContent = money(expenses.reduce((a, x) => a + Number(x.value || 0), 0));
  const recent = [...trips].sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 3);
  $("#recentTrips").innerHTML = recent.length
    ? recent
        .map(
          (x) =>
            `<article class="record-card"><div class="record-body"><h3>${esc(x.title)}</h3><p>${dateBR(x.date)} · ${esc(x.destination || "Destino não informado")}</p></div></article>`,
        )
        .join("")
    : empty("Seus passeios registrados aparecerão aqui.");
  $("#tripsList").innerHTML = trips.length
    ? [...trips]
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .map((x) =>
          card(
            x,
            `${dateBR(x.date)} · ${esc(x.origin || "Saída não informada")} → ${esc(x.destination || "Destino não informado")} · ${x.hours || 0} h`,
            "trips",
            "tripForm",
          ),
        )
        .join("")
    : empty("Nenhum passeio registrado ainda.");
  $("#maintenanceList").innerHTML = maint.length
    ? [...maint]
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .map((x) =>
          card(
            x,
            `${dateBR(x.date)} · ${esc(x.category || "")} · ${money(x.value)} · Responsável: ${esc(x.responsible || "Não informado")}`,
            "maintenance",
            "maintenanceForm",
          ),
        )
        .join("")
    : empty("Nenhuma manutenção registrada.");
  const liters = fuel.reduce((a, x) => a + Number(x.liters || 0), 0),
    fuelCost = fuel.reduce((a, x) => a + Number(x.total || 0), 0);
  $("#fuelSummary").innerHTML =
    `<span>Litros registrados<br><strong>${liters.toLocaleString("pt-BR")} L</strong></span><span>Total abastecido<br><strong>${money(fuelCost)}</strong></span>`;
  $("#fuelList").innerHTML = fuel.length
    ? [...fuel]
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .map((x) =>
          card(
            x,
            `${dateBR(x.date)} · ${x.liters || 0} L · ${money(x.total)} · ${esc(x.location || "Local não informado")}`,
            "fuel",
            "fuelForm",
          ),
        )
        .join("")
    : empty("Nenhum abastecimento registrado.");
  const total = expenses.reduce((a, x) => a + Number(x.value || 0), 0);
  $("#expenseSummary").innerHTML =
    `<span>Total de despesas<br><strong>${money(total)}</strong></span><span>Registros<br><strong>${expenses.length}</strong></span>`;
  $("#expensesList").innerHTML = expenses.length
    ? [...expenses]
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .map((x) =>
          card(
            x,
            `${dateBR(x.date)} · ${esc(x.category)} · ${money(x.value)} · ${esc(x.supplier || "")}`,
            "expenses",
            "expenseForm",
          ),
        )
        .join("")
    : empty("Nenhuma despesa registrada.");
  $("#galleryGrid").innerHTML = photos.length
    ? [...photos]
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .map(
          (x) =>
            `<article class="gallery-item"><img src="${x.data}" alt="${esc(x.title)}"><button class="small-btn delete" data-delete="photos" data-id="${x.id}">Excluir</button><div><b>${esc(x.title)}</b><small>${dateBR(x.date)}</small>${x.notes ? `<p>${esc(x.notes)}</p>` : ""}</div></article>`,
        )
        .join("")
    : empty("Suas fotos aparecerão aqui depois que você adicionar os primeiros momentos.");
  $("#foodList").innerHTML = food.length
    ? food
        .map((x) => card(x, `${dateBR(x.date)} · ${esc(x.people || "")}`, "food", "foodForm"))
        .join("")
    : empty("Nenhum momento gastronômico registrado.");
  $("#destinationsList").innerHTML = dests.length
    ? dests
        .map((x) =>
          card(
            x,
            `${esc(x.category)} · ${esc(x.region || "")}${x.map ? ` · <a href="${esc(x.map)}" target="_blank" rel="noopener">Abrir mapa</a>` : ""}`,
            "destinations",
            "destinationForm",
          ),
        )
        .join("")
    : empty("Nenhum destino salvo.");
  $("#peopleList").innerHTML = people.length
    ? people
        .map((x) => card(x, `${esc(x.phone || "Sem telefone")}`, "people", "peopleForm"))
        .join("")
    : empty("Nenhuma pessoa cadastrada.");
  $("#checkHistory").innerHTML = checks.length
    ? [...checks]
        .reverse()
        .map(
          (x) =>
            `<article class="record-card"><div class="record-body"><h3>Conferência · ${dateBR(x.date)}</h3><p>${x.done.length} de ${x.items.length} itens marcados</p><p>${esc(x.notes || "")}</p></div></article>`,
        )
        .join("")
    : empty("Nenhuma conferência salva.");
}
const configs = [
  [
    "tripForm",
    "trips",
    async (o) => ({
      ...o,
      hours: Number(o.hours || 0),
      photos: await photosFrom($("#tripForm [name=photos]")),
    }),
    "Passeio salvo!",
  ],
  [
    "maintenanceForm",
    "maintenance",
    async (o) => ({
      ...o,
      value: Number(o.value || 0),
      engineHours: Number(o.engineHours || 0),
      photos: await photosFrom($("#maintenanceForm [name=photos]")),
    }),
    "Manutenção salva!",
  ],
  [
    "fuelForm",
    "fuel",
    async (o) => ({
      ...o,
      liters: Number(o.liters || 0),
      price: Number(o.price || 0),
      total: Number(o.total || 0),
      engineHours: Number(o.engineHours || 0),
    }),
    "Abastecimento salvo!",
  ],
  [
    "expenseForm",
    "expenses",
    async (o) => ({ ...o, value: Number(o.value || 0) }),
    "Despesa salva!",
  ],
  [
    "foodForm",
    "food",
    async (o) => ({ ...o, photos: await photosFrom($("#foodForm [name=photos]")) }),
    "Momento salvo!",
  ],
  ["destinationForm", "destinations", async (o) => o, "Lugar salvo!"],
  ["peopleForm", "people", async (o) => o, "Pessoa salva!"],
];
configs.forEach(([formId, store, build, msg]) => {
  $("#" + formId).addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const f = e.currentTarget,
        raw = formObj(f),
        id = raw.id || uid(),
        old = raw.id ? (await all(store)).find((x) => x.id === id) : null,
        obj = { ...old, ...(await build(raw)), id };
      await put(store, obj);
      resetForm(f);
      await render();
      toast(msg);
    } catch (err) {
      console.error(err);
      toast("Não foi possível salvar. Verifique o espaço disponível.");
    }
  });
});
$("#photoForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.currentTarget,
    raw = formObj(f),
    imgs = await photosFrom(f.elements.photos);
  for (const p of imgs)
    await put("photos", { ...p, id: uid(), title: raw.title, date: raw.date, notes: raw.notes });
  f.reset();
  render();
  toast("Fotos adicionadas à galeria!");
});
$("#boatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  await put("settings", { id: "boat", ...formObj(e.currentTarget) });
  toast("Dados da embarcação salvos!");
});
$$("[data-cancel]").forEach((b) =>
  b.addEventListener("click", () => resetForm($("#" + b.dataset.cancel))),
);
document.addEventListener("click", async (e) => {
  const go = e.target.closest("[data-go]");
  if (go) {
    const dest = go.dataset.go;
    if (dest === "mais") {
      $("#moreMenu").classList.toggle("hidden");
      return;
    }
    $("#moreMenu").classList.add("hidden");
    navigate(dest);
  }
  const del = e.target.closest("[data-delete]");
  if (del && confirm("Excluir este registro?")) {
    await remove(del.dataset.delete, del.dataset.id);
    render();
    toast("Registro excluído.");
  }
  const edit = e.target.closest("[data-edit]");
  if (edit) {
    const item = (await all(edit.dataset.edit)).find((x) => x.id === edit.dataset.id);
    if (item) editForm(edit.dataset.form, item);
  }
});
function navigate(id) {
  $$(".page").forEach((p) => p.classList.toggle("active", p.id === id));
  $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.go === id));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
$("#changeCoverBtn").addEventListener("click", () => $("#coverInput").click());
$("#coverInput").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const data = await fileData(f);
  await put("settings", { id: "cover", data });
  $("#hero").style.backgroundImage = `url("${data}")`;
  toast("Foto de capa atualizada!");
});
async function loadSettings() {
  const s = await all("settings");
  const c = s.find((x) => x.id === "cover");
  if (c) $("#hero").style.backgroundImage = `url("${c.data}")`;
  const boat = s.find((x) => x.id === "boat");
  if (boat)
    Object.entries(boat).forEach(([k, v]) => {
      if ($("#boatForm").elements[k]) $("#boatForm").elements[k].value = v;
    });
}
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
$("#checklistItems").innerHTML = checklistDefaults
  .map((x, i) => `<label class="check-item"><input type="checkbox" value="${i}">${x}</label>`)
  .join("");
$("#resetChecklist").addEventListener("click", () => {
  $$("#checklistItems input").forEach((x) => (x.checked = false));
  $("#checkNotes").value = "";
});
$("#saveChecklist").addEventListener("click", async () => {
  const done = $$("#checklistItems input:checked").map((x) => Number(x.value));
  await put("checkHistory", {
    id: uid(),
    date: new Date().toISOString().slice(0, 10),
    done,
    items: checklistDefaults,
    notes: $("#checkNotes").value,
  });
  render();
  toast("Conferência salva!");
});
$("#exportBackup").addEventListener("click", async () => {
  try {
    const data = { app: "SS PREAH", version: 1, exportedAt: new Date().toISOString(), stores: {} };
    for (const s of STORES) data.stores[s] = await all(s);
    const blob = new Blob([JSON.stringify(data)], { type: "application/json" }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `ss-preah-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Backup exportado!");
  } catch (e) {
    toast("Erro ao gerar backup.");
  }
});
$("#importBackup").addEventListener("click", async () => {
  const file = $("#importFile").files[0];
  if (!file) {
    toast("Escolha um arquivo de backup.");
    return;
  }
  if (!confirm("A restauração substituirá os dados atuais. Continuar?")) return;
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== "SS PREAH" || !data.stores) throw Error("Arquivo inválido");
    for (const s of STORES) {
      await clearStore(s);
      for (const item of data.stores[s] || []) await put(s, item);
    }
    await loadSettings();
    await render();
    toast("Backup restaurado com sucesso!");
  } catch (e) {
    console.error(e);
    toast("Não foi possível restaurar esse arquivo.");
  }
});
$("#deleteAll").addEventListener("click", async () => {
  if (!confirm("Tem certeza? Todos os registros, fotos e dados serão apagados deste aparelho."))
    return;
  if (!confirm("Última confirmação: você já fez um backup?")) return;
  for (const s of STORES) await clearStore(s);
  location.reload();
});
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  $("#installBtn").classList.remove("hidden");
});
$("#installBtn").addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $("#installBtn").classList.add("hidden");
});
if ("serviceWorker" in navigator && location.protocol.startsWith("http"))
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("./sw.js").catch(console.error),
  );
(async () => {
  db = await openDB();
  await loadSettings();
  await render();
})();
