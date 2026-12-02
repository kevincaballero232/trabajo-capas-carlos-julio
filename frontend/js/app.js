(function (global) {
  "use strict";

  const EduCRUD = (global.EduCRUD = global.EduCRUD || {});

  const state = {
    view: "dashboard",
    db: {
      programas: [],
      aprendices: [],
      instructores: [],
      cursos: [],
      matriculas: [],
      calificaciones: [],
    },
    loading: true,
    online: false,
    searchQuery: "",
    statusFilter: "all",
    sort: { key: "id", dir: "asc" },
    formContext: null, // { entityKey, mode: 'create'|'edit', id: string|null }
    deleteContext: null, // { entityKey, id }
    detailContext: null, // { entityKey, id }
  };

  // Referencias al DOM
  const dom = {};

  function cacheDom() {
    dom.sidebar = document.getElementById("sidebar");
    dom.sidebarBackdrop = document.getElementById("sidebar-backdrop");
    dom.navModules = document.getElementById("nav-modules");
    dom.dashboardNavBtn = document.querySelector('.nav-item[data-view="dashboard"]');
    dom.btnOpenSidebar = document.getElementById("btn-open-sidebar");
    dom.btnCloseSidebar = document.getElementById("btn-close-sidebar");

    dom.pageTitle = document.getElementById("page-title");
    dom.pageSubtitle = document.getElementById("page-subtitle");
    dom.btnRefresh = document.getElementById("btn-refresh");
    dom.btnPrimaryAction = document.getElementById("btn-primary-action");
    dom.btnPrimaryLabel = document.getElementById("btn-primary-label");

    dom.connectionCard = document.getElementById("connection-card");
    dom.connectionText = document.getElementById("connection-text");
    dom.connectionUrl = document.getElementById("connection-url");
    dom.btnApiSettings = document.getElementById("btn-api-settings");
    dom.offlineBanner = document.getElementById("offline-banner");
    dom.btnRetryConnection = document.getElementById("btn-retry-connection");

    dom.mainContent = document.getElementById("main-content");

    // Modales
    dom.formModal = document.getElementById("form-modal");
    dom.formModalTitle = document.getElementById("form-modal-title");
    dom.formModalSubtitle = document.getElementById("form-modal-subtitle");
    dom.entityForm = document.getElementById("entity-form");
    dom.entityFormFields = document.getElementById("entity-form-fields");
    dom.formError = document.getElementById("form-error");
    dom.btnSubmitForm = document.getElementById("btn-submit-form");

    dom.detailModal = document.getElementById("detail-modal");
    dom.detailModalTitle = document.getElementById("detail-modal-title");
    dom.detailModalSubtitle = document.getElementById("detail-modal-subtitle");
    dom.detailModalBody = document.getElementById("detail-modal-body");
    dom.btnDetailEdit = document.getElementById("btn-detail-edit");

    dom.deleteModal = document.getElementById("delete-modal");
    dom.deleteModalMessage = document.getElementById("delete-modal-message");
    dom.deleteModalWarning = document.getElementById("delete-modal-warning");
    dom.btnConfirmDelete = document.getElementById("btn-confirm-delete");

    dom.settingsModal = document.getElementById("settings-modal");
    dom.settingsForm = document.getElementById("settings-form");
    dom.inputApiUrl = document.getElementById("input-api-url");
    dom.btnResetApiUrl = document.getElementById("btn-reset-api-url");
  }

  /* ========================================================================
     Conexión y carga de datos
     ======================================================================== */

  function updateConnectionUI(status) {
    dom.connectionUrl.textContent = EduCRUD.api.getBaseUrl();
    dom.connectionCard.classList.remove("online", "offline", "checking");
    dom.connectionCard.classList.add(status);

    if (status === "online") {
      dom.connectionText.textContent = "Servidor conectado";
      dom.offlineBanner.classList.add("hidden");
    } else if (status === "offline") {
      dom.connectionText.textContent = "Sin conexión";
      dom.offlineBanner.classList.remove("hidden");
    } else {
      dom.connectionText.textContent = "Conectando...";
    }
  }

  async function loadAllData(showSuccessToast = false) {
    state.loading = true;
    updateConnectionUI("checking");
    renderCurrentView();

    try {
      const db = await EduCRUD.api.fetchAllResources();
      state.db = db;
      state.online = true;
      updateConnectionUI("online");
      if (showSuccessToast) {
        EduCRUD.ui.showToast("Datos sincronizados con json-server", "info");
      }
    } catch (error) {
      state.online = false;
      updateConnectionUI("offline");
      EduCRUD.ui.showToast("No se pudo conectar con el backend", "error");
      console.error("[EduCRUD] Error cargando datos:", error);
    } finally {
      state.loading = false;
      renderSidebar();
      renderCurrentView();
    }
  }

  /* ========================================================================
     Navegación y renderizado de vistas
     ======================================================================== */

  function closeMobileSidebar() {
    dom.sidebar.classList.remove("open");
    dom.sidebarBackdrop.classList.remove("open");
  }

  function renderSidebar() {
    dom.dashboardNavBtn.classList.toggle("active", state.view === "dashboard");
    EduCRUD.ui.renderSidebarModules(dom.navModules, state.view, state.db);
  }

  function navigateTo(view) {
    if (view !== "dashboard" && !EduCRUD.ENTITY_MAP[view]) return;
    state.view = view;
    state.searchQuery = "";
    state.statusFilter = "all";
    state.sort = { key: "id", dir: "asc" };

    closeMobileSidebar();
    renderSidebar();
    renderCurrentView();
  }

  function updateTopbar() {
    if (state.view === "dashboard") {
      dom.pageTitle.textContent = "Panel Resumen";
      dom.pageSubtitle.textContent = "Vista general de los 6 módulos de message.json";
      dom.btnPrimaryAction.classList.add("hidden");
      return;
    }

    const entity = EduCRUD.ENTITY_MAP[state.view];
    dom.pageTitle.textContent = entity.label;
    dom.pageSubtitle.textContent = entity.description;
    dom.btnPrimaryLabel.textContent = `Nuevo ${entity.singular}`;
    dom.btnPrimaryAction.classList.remove("hidden");
  }

  function getSearchableText(entity, item) {
    const parts = [String(item.id ?? "")];

    entity.fields.forEach((field) => {
      const val = item[field.key];
      if (val !== undefined && val !== null) {
        parts.push(String(val));
      }
      if (field.type === "boolean") {
        parts.push(val ? field.trueLabel || "activo" : field.falseLabel || "inactivo");
      }
      if (field.type === "relation") {
        const related = EduCRUD.findById(state.db[field.relation.resource], val);
        if (related) {
          parts.push(field.relation.labelFn(related, state.db));
        }
      }
    });

    return parts.join(" ").toLowerCase();
  }

  function getFilteredAndSortedRows(entity) {
    const rawList = state.db[entity.key] || [];
    const query = state.searchQuery.trim().toLowerCase();
    const filterVal = state.statusFilter;

    let filtered = rawList.filter((item) => {
      if (filterVal !== "all" && entity.statusFilter) {
        const sf = entity.statusFilter;
        if (sf.type === "boolean") {
          if (String(Boolean(item[sf.field])) !== filterVal) return false;
        } else if (sf.type === "custom" && typeof sf.matchFn === "function") {
          if (!sf.matchFn(item, filterVal)) return false;
        } else {
          if (String(item[sf.field] ?? "") !== filterVal) return false;
        }
      }

      if (query) {
        return getSearchableText(entity, item).includes(query);
      }
      return true;
    });

    const sortCol = entity.columns.find((c) => c.key === state.sort.key);
    const dir = state.sort.dir === "asc" ? 1 : -1;

    filtered = [...filtered].sort((a, b) => {
      let va = sortCol && typeof sortCol.sortValue === "function" ? sortCol.sortValue(a, state.db) : a[state.sort.key];
      let vb = sortCol && typeof sortCol.sortValue === "function" ? sortCol.sortValue(b, state.db) : b[state.sort.key];

      const na = Number(va);
      const nb = Number(vb);
      if (va !== "" && vb !== "" && !Number.isNaN(na) && !Number.isNaN(nb) && typeof va !== "boolean" && typeof vb !== "boolean") {
        return (na - nb) * dir;
      }

      return String(va ?? "").localeCompare(String(vb ?? ""), "es", { sensitivity: "base" }) * dir;
    });

    return filtered;
  }

  function renderCrudTableRegion() {
    const entity = EduCRUD.ENTITY_MAP[state.view];
    if (!entity) return;

    const tableRegion = document.getElementById("crud-table-region");
    const resultsPill = document.getElementById("crud-results-pill");
    if (!tableRegion) return;

    const rows = getFilteredAndSortedRows(entity);
    const total = (state.db[entity.key] || []).length;

    if (resultsPill) {
      resultsPill.textContent =
        rows.length === total
          ? `${total} registro${total === 1 ? "" : "s"}`
          : `${rows.length} de ${total} registros`;
    }

    tableRegion.innerHTML = EduCRUD.ui.renderCrudTable(entity, rows, state.db, state.sort);
  }

  function renderCurrentView() {
    updateTopbar();

    if (state.loading) {
      dom.mainContent.innerHTML = EduCRUD.ui.renderLoadingState();
      return;
    }

    if (state.view === "dashboard") {
      dom.mainContent.innerHTML = EduCRUD.ui.renderDashboard(state.db);
      return;
    }

    const entity = EduCRUD.ENTITY_MAP[state.view];
    dom.mainContent.innerHTML = EduCRUD.ui.renderCrudShell(entity, state);
    renderCrudTableRegion();
    bindCrudToolbarEvents();
  }

  function bindCrudToolbarEvents() {
    const searchInput = document.getElementById("crud-search-input");
    const searchClear = document.getElementById("crud-search-clear");
    const statusFilter = document.getElementById("crud-status-filter");
    const exportBtn = document.getElementById("btn-export-json");

    if (searchInput) {
      searchInput.addEventListener("input", (event) => {
        state.searchQuery = event.target.value;
        if (searchClear) {
          searchClear.classList.toggle("hidden", !state.searchQuery);
        }
        renderCrudTableRegion();
      });
    }

    if (searchClear && searchInput) {
      searchClear.addEventListener("click", () => {
        state.searchQuery = "";
        searchInput.value = "";
        searchClear.classList.add("hidden");
        searchInput.focus();
        renderCrudTableRegion();
      });
    }

    if (statusFilter) {
      statusFilter.addEventListener("change", (event) => {
        state.statusFilter = event.target.value;
        renderCrudTableRegion();
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener("click", handleExportJson);
    }
  }

  function handleExportJson() {
    const entity = EduCRUD.ENTITY_MAP[state.view];
    if (!entity) return;
    const rows = getFilteredAndSortedRows(entity);
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${entity.key}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    EduCRUD.ui.showToast(`Archivo ${entity.key}.json descargado`, "info");
  }

  /* ========================================================================
     Modales CRUD (Crear, Editar, Ver detalle, Eliminar)
     ======================================================================== */

  function openModal(modalEl) {
    modalEl.classList.remove("hidden");
  }

  function closeModal(modalEl) {
    modalEl.classList.add("hidden");
  }

  function closeAllModals() {
    [dom.formModal, dom.detailModal, dom.deleteModal, dom.settingsModal].forEach(closeModal);
  }

  function openFormModal(entityKey, mode, id = null) {
    const entity = EduCRUD.ENTITY_MAP[entityKey];
    if (!entity) return;

    const item = mode === "edit" ? EduCRUD.findById(state.db[entityKey], id) : null;
    if (mode === "edit" && !item) {
      EduCRUD.ui.showToast("No se encontró el registro seleccionado", "error");
      return;
    }

    state.formContext = { entityKey, mode, id: item ? item.id : null };
    dom.formModalTitle.textContent =
      mode === "edit" ? `Editar ${entity.singular}` : `Nuevo ${entity.singular}`;
    dom.formModalSubtitle.textContent =
      mode === "edit"
        ? `Actualizando registro #${item.id} en /${entity.key}`
        : `Se guardará en /${entity.key} dentro de message.json`;

    dom.formError.classList.add("hidden");
    dom.formError.textContent = "";
    dom.entityFormFields.innerHTML = EduCRUD.ui.renderFormFields(entity, item, state.db);
    dom.btnSubmitForm.textContent = mode === "edit" ? "Guardar cambios" : `Crear ${entity.singular}`;
    dom.btnSubmitForm.disabled = false;

    // Etiqueta dinámica de switches booleanos
    dom.entityFormFields.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
      checkbox.addEventListener("change", () => {
        const labelEl = dom.entityFormFields.querySelector(
          `[data-switch-label="${checkbox.name}"]`
        );
        if (labelEl) {
          labelEl.textContent = checkbox.checked
            ? checkbox.dataset.trueLabel || "Activo"
            : checkbox.dataset.falseLabel || "Inactivo";
        }
      });
    });

    openModal(dom.formModal);

    const firstInput = dom.entityFormFields.querySelector("input:not([type='checkbox']), select, textarea");
    if (firstInput) firstInput.focus();
  }

  function collectAndValidateForm(entity) {
    const payload = {};
    const errors = [];

    entity.fields.forEach((field) => {
      const el = dom.entityForm.elements[field.key];
      if (!el) return;
      el.classList.remove("invalid");

      if (field.type === "boolean") {
        payload[field.key] = Boolean(el.checked);
        return;
      }

      const raw = String(el.value || "").trim();

      if (field.required && raw === "") {
        el.classList.add("invalid");
        errors.push(`El campo "${field.label}" es obligatorio.`);
        return;
      }

      if (field.type === "number") {
        const num = Number(raw);
        if (Number.isNaN(num)) {
          el.classList.add("invalid");
          errors.push(`"${field.label}" debe ser un número válido.`);
          return;
        }
        if (field.min !== undefined && num < field.min) {
          el.classList.add("invalid");
          errors.push(`"${field.label}" no puede ser menor que ${field.min}.`);
          return;
        }
        if (field.max !== undefined && num > field.max) {
          el.classList.add("invalid");
          errors.push(`"${field.label}" no puede ser mayor que ${field.max}.`);
          return;
        }
        payload[field.key] = num;
        return;
      }

      if (field.type === "email" && raw !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
        el.classList.add("invalid");
        errors.push(`Ingresa un correo electrónico válido en "${field.label}".`);
        return;
      }

      if (field.type === "relation") {
        payload[field.key] = /^\d+$/.test(raw) ? Number(raw) : raw;
        return;
      }

      payload[field.key] = raw;
    });

    return { payload, errors };
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    if (!state.formContext) return;

    const { entityKey, mode, id } = state.formContext;
    const entity = EduCRUD.ENTITY_MAP[entityKey];
    const { payload, errors } = collectAndValidateForm(entity);

    if (errors.length) {
      dom.formError.textContent = errors[0];
      dom.formError.classList.remove("hidden");
      return;
    }

    dom.formError.classList.add("hidden");
    dom.btnSubmitForm.disabled = true;
    dom.btnSubmitForm.textContent = "Guardando...";

    try {
      if (mode === "edit") {
        await EduCRUD.api.patch(entityKey, id, payload);
        EduCRUD.ui.showToast(`${entity.singular} actualizado correctamente`);
      } else {
        await EduCRUD.api.create(entityKey, payload);
        EduCRUD.ui.showToast(`${entity.singular} creado correctamente`);
      }

      closeModal(dom.formModal);
      state.db = await EduCRUD.api.fetchAllResources();
      state.online = true;
      updateConnectionUI("online");
      renderSidebar();
      renderCurrentView();
    } catch (error) {
      dom.formError.textContent = `Error al guardar: ${error.message}`;
      dom.formError.classList.remove("hidden");
      EduCRUD.ui.showToast("No se pudo guardar el registro", "error");
    } finally {
      dom.btnSubmitForm.disabled = false;
      dom.btnSubmitForm.textContent = mode === "edit" ? "Guardar cambios" : `Crear ${entity.singular}`;
    }
  }

  function openDetailModal(entityKey, id) {
    const entity = EduCRUD.ENTITY_MAP[entityKey];
    const item = EduCRUD.findById(state.db[entityKey], id);
    if (!entity || !item) return;

    state.detailContext = { entityKey, id: item.id };
    dom.detailModalTitle.textContent = entity.recordTitle(item, state.db);
    dom.detailModalSubtitle.textContent = `${entity.singular} · Registro #${item.id}`;
    dom.detailModalBody.innerHTML = EduCRUD.ui.renderDetailModalBody(entity, item, state.db);
    openModal(dom.detailModal);
  }

  function openDeleteModal(entityKey, id) {
    const entity = EduCRUD.ENTITY_MAP[entityKey];
    const item = EduCRUD.findById(state.db[entityKey], id);
    if (!entity || !item) return;

    state.deleteContext = { entityKey, id: item.id };
    dom.deleteModalMessage.textContent = `¿Seguro que deseas eliminar "${entity.recordTitle(
      item,
      state.db
    )}" de ${entity.label}?`;

    // Verificar registros dependientes
    const warnings = [];
    (entity.dependents || []).forEach((dep) => {
      const count = (state.db[dep.resource] || []).filter(
        (row) => String(row[dep.fk]) === String(item.id)
      ).length;
      if (count > 0) {
        warnings.push(`${count} ${dep.label}`);
      }
    });

    if (warnings.length) {
      dom.deleteModalWarning.textContent = `Atención: este registro está relacionado con ${warnings.join(
        " y "
      )}. Si lo eliminas, esas referencias podrían quedar vacías.`;
      dom.deleteModalWarning.classList.remove("hidden");
    } else {
      dom.deleteModalWarning.classList.add("hidden");
    }

    dom.btnConfirmDelete.disabled = false;
    dom.btnConfirmDelete.textContent = "Sí, eliminar";
    openModal(dom.deleteModal);
  }

  async function handleConfirmDelete() {
    if (!state.deleteContext) return;
    const { entityKey, id } = state.deleteContext;
    const entity = EduCRUD.ENTITY_MAP[entityKey];

    dom.btnConfirmDelete.disabled = true;
    dom.btnConfirmDelete.textContent = "Eliminando...";

    try {
      await EduCRUD.api.remove(entityKey, id);
      closeModal(dom.deleteModal);
      EduCRUD.ui.showToast(`${entity.singular} eliminado correctamente`);
      state.db = await EduCRUD.api.fetchAllResources();
      renderSidebar();
      renderCurrentView();
    } catch (error) {
      EduCRUD.ui.showToast(`Error al eliminar: ${error.message}`, "error");
    } finally {
      dom.btnConfirmDelete.disabled = false;
      dom.btnConfirmDelete.textContent = "Sí, eliminar";
    }
  }

  /* ========================================================================
     Eventos globales
     ======================================================================== */

  function bindGlobalEvents() {
    // Sidebar móvil
    dom.btnOpenSidebar.addEventListener("click", () => {
      dom.sidebar.classList.add("open");
      dom.sidebarBackdrop.classList.add("open");
    });
    dom.btnCloseSidebar.addEventListener("click", closeMobileSidebar);
    dom.sidebarBackdrop.addEventListener("click", closeMobileSidebar);

    // Navegación del sidebar
    dom.sidebar.addEventListener("click", (event) => {
      const navBtn = event.target.closest(".nav-item[data-view]");
      if (navBtn) {
        navigateTo(navBtn.dataset.view);
      }
    });

    // Topbar
    dom.btnRefresh.addEventListener("click", () => loadAllData(true));
    dom.btnRetryConnection.addEventListener("click", () => loadAllData(true));
    dom.btnPrimaryAction.addEventListener("click", () => {
      if (state.view !== "dashboard") {
        openFormModal(state.view, "create");
      }
    });

    // Delegación dentro del área principal (Dashboard y Tablas CRUD)
    dom.mainContent.addEventListener("click", (event) => {
      // Saltar a módulo desde Dashboard
      const navTarget = event.target.closest("[data-nav-target]");
      if (navTarget) {
        navigateTo(navTarget.dataset.navTarget);
        return;
      }

      // Acción rápida de creación desde Dashboard
      const quickCreate = event.target.closest("[data-quick-create]");
      if (quickCreate) {
        openFormModal(quickCreate.dataset.quickCreate, "create");
        return;
      }

      // Crear desde estado vacío
      const emptyCreate = event.target.closest("[data-empty-create]");
      if (emptyCreate) {
        openFormModal(emptyCreate.dataset.emptyCreate, "create");
        return;
      }

      // Ordenar columnas
      const sortHeader = event.target.closest("th[data-sort-key]");
      if (sortHeader && sortHeader.dataset.sortKey) {
        const key = sortHeader.dataset.sortKey;
        if (state.sort.key === key) {
          state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
        } else {
          state.sort = { key, dir: "asc" };
        }
        renderCrudTableRegion();
        return;
      }

      // Acciones de fila (Ver, Editar, Eliminar)
      const actionBtn = event.target.closest("[data-action][data-id]");
      if (actionBtn && state.view !== "dashboard") {
        const { action, id } = actionBtn.dataset;
        if (action === "view") openDetailModal(state.view, id);
        if (action === "edit") openFormModal(state.view, "edit", id);
        if (action === "delete") openDeleteModal(state.view, id);
      }
    });

    // Formularios y modales
    dom.entityForm.addEventListener("submit", handleFormSubmit);
    dom.btnConfirmDelete.addEventListener("click", handleConfirmDelete);
    dom.btnDetailEdit.addEventListener("click", () => {
      if (!state.detailContext) return;
      const { entityKey, id } = state.detailContext;
      closeModal(dom.detailModal);
      openFormModal(entityKey, "edit", id);
    });

    // Configuración de URL del servidor
    dom.btnApiSettings.addEventListener("click", () => {
      dom.inputApiUrl.value = EduCRUD.api.getBaseUrl();
      openModal(dom.settingsModal);
      dom.inputApiUrl.focus();
    });

    dom.btnResetApiUrl.addEventListener("click", () => {
      dom.inputApiUrl.value = EduCRUD.DEFAULT_API_URL;
    });

    dom.settingsForm.addEventListener("submit", (event) => {
      event.preventDefault();
      EduCRUD.api.setBaseUrl(dom.inputApiUrl.value);
      closeModal(dom.settingsModal);
      loadAllData(true);
    });

    // Botones de cerrar modales y clic en backdrop
    document.addEventListener("click", (event) => {
      const closeBtn = event.target.closest("[data-close-modal]");
      if (closeBtn) {
        const modal = document.getElementById(closeBtn.dataset.closeModal);
        if (modal) closeModal(modal);
        return;
      }

      if (event.target.classList && event.target.classList.contains("modal-overlay")) {
        closeModal(event.target);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeAllModals();
        closeMobileSidebar();
      }
    });
  }

  /* ========================================================================
     Inicialización
     ======================================================================== */

  document.addEventListener("DOMContentLoaded", () => {
    cacheDom();
    bindGlobalEvents();
    renderSidebar();
    loadAllData(false);
  });
})(window);
