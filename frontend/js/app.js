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
    activityLogs: [],
    logFilters: {
      query: "",
      operation: "all",
      module: "all",
      status: "all",
    },
    loading: true,
    online: false,
    searchQuery: "",
    statusFilter: "all",
    lastSearchHttp: null,
    sort: { key: "id", dir: "asc" },
    formContext: null, // { entityKey, mode: 'create'|'edit', id: string|null }
    deleteContext: null, // { entityKey, id }
    detailContext: null, // { entityKey, id }
  };

  let searchDebounceTimer = null;
  let searchRequestSeq = 0;
  let logSeq = 0;
  let logPersistChain = Promise.resolve();

  // Referencias al DOM
  const dom = {};

  function cacheDom() {
    dom.sidebar = document.getElementById("sidebar");
    dom.sidebarBackdrop = document.getElementById("sidebar-backdrop");
    dom.navModules = document.getElementById("nav-modules");
    dom.dashboardNavBtn = document.querySelector('.nav-item[data-view="dashboard"]');
    dom.logsNavBtn = document.querySelector('.nav-item[data-view="logs"]');
    dom.navLogsCount = document.getElementById("nav-logs-count");
    dom.btnOpenSidebar = document.getElementById("btn-open-sidebar");
    dom.btnCloseSidebar = document.getElementById("btn-close-sidebar");

    dom.pageTitle = document.getElementById("page-title");
    dom.pageSubtitle = document.getElementById("page-subtitle");
    dom.btnSimulate404 = document.getElementById("btn-simulate-404");
    dom.btnRefresh = document.getElementById("btn-refresh");
    dom.btnPrimaryAction = document.getElementById("btn-primary-action");
    dom.btnPrimaryLabel = document.getElementById("btn-primary-label");

    dom.connectionCard = document.getElementById("connection-card");
    dom.connectionText = document.getElementById("connection-text");
    dom.connectionUrl = document.getElementById("connection-url");
    dom.btnApiSettings = document.getElementById("btn-api-settings");
    dom.offlineBanner = document.getElementById("offline-banner");
    dom.btnRetryConnection = document.getElementById("btn-retry-connection");

    // Banner dinámico de retroalimentación HTTP
    dom.httpFeedbackBanner = document.getElementById("http-feedback-banner");
    dom.httpFeedbackIcon = document.getElementById("http-feedback-icon");
    dom.httpFeedbackBadge = document.getElementById("http-feedback-badge");
    dom.httpFeedbackEndpoint = document.getElementById("http-feedback-endpoint");
    dom.httpFeedbackMeta = document.getElementById("http-feedback-meta");
    dom.httpFeedbackTitle = document.getElementById("http-feedback-title");
    dom.httpFeedbackMessage = document.getElementById("http-feedback-message");
    dom.btnCloseFeedback = document.getElementById("btn-close-feedback");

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

    // Modal de simulación y captura de error 404
    dom.errorTestModal = document.getElementById("error-test-modal");
    dom.errorTestForm = document.getElementById("error-test-form");
    dom.testResource = document.getElementById("test-resource");
    dom.testMethod = document.getElementById("test-method");
    dom.testRecordId = document.getElementById("test-record-id");
    dom.testUrlPreview = document.getElementById("test-url-preview");
    dom.errorTestResult = document.getElementById("error-test-result");
    dom.btnRunErrorTest = document.getElementById("btn-run-error-test");
  }

  /* ========================================================================
     Logs automáticos de actividad y retroalimentación visual HTTP
     ======================================================================== */

  function getCurrentDateLabel(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getCurrentTimeLabel(date = new Date()) {
    return date.toLocaleTimeString("es-CO", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function loadLocalLogs() {
    try {
      const raw = global.localStorage.getItem(EduCRUD.STORAGE_LOGS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLocalLogs() {
    try {
      global.localStorage.setItem(
        EduCRUD.STORAGE_LOGS_KEY,
        JSON.stringify(state.activityLogs.slice(0, EduCRUD.MAX_ACTIVITY_LOGS))
      );
    } catch {
      // Ignorar si localStorage no está disponible o lleno
    }
  }

  function inferModuleFromPath(path) {
    const clean = String(path || "").replace(/^\/+/, "");
    const firstSegment = clean.split(/[/?]/)[0];
    if (firstSegment && EduCRUD.ENTITY_MAP[firstSegment]) {
      return firstSegment;
    }
    return "sistema";
  }

  function inferOperation(method, status) {
    if (status === 404) return "ERROR_404";
    if (status === 0 || (typeof status === "number" && status >= 400)) return "ERROR";
    const upper = String(method || "GET").toUpperCase();
    if (upper === "POST") return "CREAR";
    if (upper === "PATCH" || upper === "PUT") return "ACTUALIZAR";
    if (upper === "DELETE") return "ELIMINAR";
    if (upper === "LOCAL") return "CONFIGURACION";
    return "CONSULTAR";
  }

  function updateLogsCountBadge() {
    if (dom.navLogsCount) {
      dom.navLogsCount.textContent = String(state.activityLogs.length);
    }
  }

  function updateLiveLogsViewIfActive() {
    updateLogsCountBadge();

    if (state.view === "dashboard" && !state.loading) {
      dom.mainContent.innerHTML = EduCRUD.ui.renderDashboard(state.db, state.activityLogs);
      return;
    }

    if (state.view === "logs" && !state.loading) {
      updateLogsKpisInDom();
      renderLogsTableRegion();
    }
  }

  function enqueuePersistLog(entry) {
    const payload = {
      clientId: entry.clientId,
      fecha: entry.fecha,
      hora: entry.hora,
      timestamp: entry.timestamp,
      operacion: entry.operacion,
      modulo: entry.modulo,
      metodo: entry.metodo,
      endpoint: entry.endpoint,
      codigoHttp: entry.codigoHttp,
      estadoHttp: entry.estadoHttp,
      registroId: entry.registroId,
      titulo: entry.titulo,
      detalle: entry.detalle,
      duracionMs: entry.duracionMs,
      origen: entry.origen,
    };

    logPersistChain = logPersistChain
      .then(async () => {
        try {
          const saved = await EduCRUD.api.createLog(payload);
          if (saved && saved.data && saved.data.id !== undefined) {
            entry.id = saved.data.id;
            entry.persistidoServidor = true;
            saveLocalLogs();
            if (state.view === "logs" && !state.loading) {
              updateLogsKpisInDom();
              renderLogsTableRegion();
            }
          }
        } catch {
          // Si json-server está apagado o sin colección /logs, se mantiene en localStorage sin bloquear
        }
      })
      .catch(() => {});
  }

  function logActivity({
    operation,
    module,
    method = "LOCAL",
    endpoint = "—",
    status = null,
    statusLabel = "LOCAL",
    recordId = null,
    title = "Actividad registrada",
    detail = "",
    durationMs = null,
    persist = true,
  }) {
    const now = new Date();
    const resolvedOp = operation || inferOperation(method, status);
    const resolvedModule = module || inferModuleFromPath(endpoint);
    const entry = {
      id: null,
      clientId: `log-${now.getTime()}-${++logSeq}`,
      fecha: getCurrentDateLabel(now),
      hora: getCurrentTimeLabel(now),
      timestamp: now.toISOString(),
      operacion: resolvedOp,
      modulo: resolvedModule,
      metodo: String(method || "LOCAL").toUpperCase(),
      endpoint,
      codigoHttp: status,
      estadoHttp: statusLabel,
      registroId: recordId !== undefined ? recordId : null,
      titulo: title,
      detalle: detail,
      duracionMs: durationMs,
      origen: "automatico",
      persistidoServidor: false,
    };

    state.activityLogs.unshift(entry);
    if (state.activityLogs.length > EduCRUD.MAX_ACTIVITY_LOGS) {
      state.activityLogs.length = EduCRUD.MAX_ACTIVITY_LOGS;
    }

    saveLocalLogs();
    updateLiveLogsViewIfActive();

    if (persist) {
      enqueuePersistLog(entry);
    }

    return entry;
  }

  async function syncServerLogs() {
    try {
      const res = await EduCRUD.api.getLogs();
      const serverLogs = (res.data || []).map((item) => ({
        ...item,
        clientId: item.clientId || `srv-${item.id}`,
        persistidoServidor: true,
      }));

      const mergedMap = new Map();
      [...serverLogs, ...state.activityLogs].forEach((item) => {
        const key = item.clientId || (item.id !== null && item.id !== undefined ? `srv-${item.id}` : `${item.timestamp}-${item.endpoint}`);
        const existing = mergedMap.get(key);
        if (!existing || (!existing.persistidoServidor && item.persistidoServidor)) {
          mergedMap.set(key, item);
        }
      });

      state.activityLogs = Array.from(mergedMap.values())
        .sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")))
        .slice(0, EduCRUD.MAX_ACTIVITY_LOGS);

      saveLocalLogs();
      updateLiveLogsViewIfActive();
    } catch {
      // Si /logs aún no existe en json-server, se usan los logs locales sin error
    }
  }

  function getFeedbackPresentation(status, method) {
    const upperMethod = String(method || "GET").toUpperCase();
    if (status === 201) {
      return {
        bannerVariant: "variant-created",
        icon: EduCRUD.ICONS.checkCircle,
        toastType: "success",
      };
    }
    if (status >= 200 && status < 300) {
      if (upperMethod === "GET") {
        return {
          bannerVariant: "variant-ok-get",
          icon: EduCRUD.ICONS.infoCircle,
          toastType: "info",
        };
      }
      return {
        bannerVariant: "variant-ok",
        icon: EduCRUD.ICONS.checkCircle,
        toastType: "success",
      };
    }
    if (status === 404) {
      return {
        bannerVariant: "variant-notfound",
        icon: EduCRUD.ICONS.alertTriangle,
        toastType: "warning",
      };
    }
    return {
      bannerVariant: "variant-error",
      icon: EduCRUD.ICONS.xCircle,
      toastType: "error",
    };
  }

  function renderHttpFeedbackBanner(entry) {
    if (!dom.httpFeedbackBanner) return;

    const pres = getFeedbackPresentation(entry.codigoHttp, entry.metodo);
    const badgeClass = EduCRUD.ui.getHttpBadgeClass(entry.codigoHttp, entry.metodo);

    dom.httpFeedbackBanner.className = `http-feedback-banner ${pres.bannerVariant}`;
    dom.httpFeedbackIcon.innerHTML = pres.icon;
    dom.httpFeedbackBadge.className = `http-badge ${badgeClass}`;
    dom.httpFeedbackBadge.textContent = entry.estadoHttp;
    dom.httpFeedbackEndpoint.textContent = `${entry.metodo} ${entry.endpoint}`;
    dom.httpFeedbackMeta.textContent = `${entry.hora}${
      entry.duracionMs !== null && entry.duracionMs !== undefined ? ` · ${entry.duracionMs} ms` : ""
    }`;
    dom.httpFeedbackTitle.textContent = `${entry.titulo}: `;
    dom.httpFeedbackMessage.textContent = entry.detalle;

    // Reiniciar animación sutil para evidenciar cada actualización
    dom.httpFeedbackBanner.classList.remove("feedback-pulse");
    void dom.httpFeedbackBanner.offsetWidth;
    dom.httpFeedbackBanner.classList.add("feedback-pulse");
  }

  function recordHttpFeedback({
    status = 200,
    statusLabel,
    method = "GET",
    path = "/",
    durationMs = 1,
    title = "Respuesta HTTP",
    message = "",
    operation,
    module,
    recordId = null,
    toastType,
    showToast = true,
  }) {
    const resolvedLabel = statusLabel || EduCRUD.api.formatStatusLabel(status);
    const upperMethod = String(method || "GET").toUpperCase();
    const pres = getFeedbackPresentation(status, upperMethod);

    const entry = logActivity({
      operation: operation || inferOperation(upperMethod, status),
      module: module || inferModuleFromPath(path),
      method: upperMethod,
      endpoint: path,
      status,
      statusLabel: resolvedLabel,
      recordId,
      title,
      detail: message,
      durationMs,
      persist: status !== 0,
    });

    renderHttpFeedbackBanner(entry);

    if (showToast) {
      EduCRUD.ui.showToast(message || title, toastType || pres.toastType, {
        status,
        statusLabel: resolvedLabel,
        method: upperMethod,
        path,
      });
    }

    return entry;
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

  async function loadAllData(showSuccessToast = true) {
    state.loading = true;
    updateConnectionUI("checking");
    renderCurrentView();

    let result;
    try {
      result = await EduCRUD.api.fetchAllResources();
      state.db = result.db;
      state.online = true;
      updateConnectionUI("online");
      await syncServerLogs();
    } catch (error) {
      state.online = false;
      state.loading = false;
      updateConnectionUI("offline");
      renderSidebar();
      renderCurrentView();

      recordHttpFeedback({
        status: error.status ?? 0,
        statusLabel: error.statusLabel || "Sin conexión",
        method: error.method || "GET",
        path: error.path || "/",
        durationMs: error.durationMs ?? 0,
        title: "Error de conexión",
        message: error.message || "No se pudo conectar con el servidor json-server.",
        toastType: "error",
        showToast: true,
      });
      console.error("[EduCRUD] Error cargando datos:", error);
      return;
    }

    state.loading = false;
    renderSidebar();
    renderCurrentView();

    recordHttpFeedback({
      status: result.status,
      statusLabel: result.statusLabel,
      method: result.method,
      path: result.path,
      durationMs: result.durationMs,
      operation: "CONSULTAR",
      module: "sistema",
      title: "Consulta general exitosa",
      message: `Se cargaron ${result.totalRecords} registro(s) desde ${result.collectionsCount} colecciones del servidor.`,
      toastType: "info",
      showToast: showSuccessToast,
    });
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
    if (dom.logsNavBtn) {
      dom.logsNavBtn.classList.toggle("active", state.view === "logs");
    }
    updateLogsCountBadge();
    EduCRUD.ui.renderSidebarModules(dom.navModules, state.view, state.db);
  }

  async function refreshSingleModuleFromServer(entityKey) {
    const entity = EduCRUD.ENTITY_MAP[entityKey];
    if (!entity) return;

    try {
      const res = await EduCRUD.api.getAll(entityKey);
      state.db[entityKey] = res.data;
      state.online = true;
      updateConnectionUI("online");
      renderSidebar();

      if (state.view === entityKey) {
        renderCrudTableRegion();
      }

      recordHttpFeedback({
        status: res.status,
        statusLabel: res.statusLabel,
        method: res.method,
        path: res.path,
        durationMs: res.durationMs,
        title: `Consulta de ${entity.label}`,
        message: `Se obtuvieron ${res.data.length} registro(s) vigentes desde el servidor.`,
        toastType: "info",
        showToast: true,
      });
    } catch (error) {
      if (error.status === 404) {
        recordHttpFeedback({
          status: 404,
          statusLabel: error.statusLabel,
          method: error.method || "GET",
          path: error.path || `/${entityKey}`,
          durationMs: error.durationMs ?? 0,
          title: "Colección no encontrada",
          message: `El recurso /${entityKey} no fue encontrado en el servidor (404 Not Found). La aplicación continúa operativa.`,
          toastType: "warning",
          showToast: true,
        });
      } else {
        state.online = false;
        updateConnectionUI("offline");
        recordHttpFeedback({
          status: error.status ?? 0,
          statusLabel: error.statusLabel || "Sin conexión",
          method: error.method || "GET",
          path: error.path || `/${entityKey}`,
          durationMs: error.durationMs ?? 0,
          title: `Error al consultar ${entity.label}`,
          message: error.message,
          toastType: "error",
          showToast: true,
        });
      }
    }
  }

  function navigateTo(view) {
    if (view !== "dashboard" && view !== "logs" && !EduCRUD.ENTITY_MAP[view]) return;
    if (searchDebounceTimer) {
      global.clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
    }
    searchRequestSeq += 1;
    state.view = view;
    state.searchQuery = "";
    state.statusFilter = "all";
    state.lastSearchHttp = null;
    state.sort = { key: "id", dir: "asc" };

    closeMobileSidebar();
    renderSidebar();
    renderCurrentView();

    if (view !== "dashboard" && view !== "logs") {
      refreshSingleModuleFromServer(view);
    } else if (view === "logs" && state.online) {
      syncServerLogs();
    }
  }

  function updateTopbar() {
    if (state.view === "dashboard") {
      dom.pageTitle.textContent = "Panel Resumen";
      dom.pageSubtitle.textContent = "Vista general de los 6 módulos de message.json";
      dom.btnPrimaryAction.classList.add("hidden");
      return;
    }

    if (state.view === "logs") {
      dom.pageTitle.textContent = "Logs de Actividad";
      dom.pageSubtitle.textContent = "Registro automático de todas las operaciones del CRUD y respuestas del servidor";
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
      if (
        va !== "" &&
        vb !== "" &&
        !Number.isNaN(na) &&
        !Number.isNaN(nb) &&
        typeof va !== "boolean" &&
        typeof vb !== "boolean"
      ) {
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

    tableRegion.innerHTML = EduCRUD.ui.renderCrudTable(entity, rows, state.db, state.sort, {
      query: state.searchQuery,
      statusFilter: state.statusFilter,
      httpPath: state.lastSearchHttp ? state.lastSearchHttp.path : "",
    });
  }

  function scheduleCrudSearchQuery(entityKey, immediate = false) {
    if (searchDebounceTimer) {
      global.clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
    }

    const query = state.searchQuery.trim();
    const filterVal = state.statusFilter;

    if (!query && filterVal === "all") {
      searchRequestSeq += 1;
      state.lastSearchHttp = null;
      return;
    }

    if (immediate) {
      executeCrudSearchQuery(entityKey);
      return;
    }

    searchDebounceTimer = global.setTimeout(() => {
      searchDebounceTimer = null;
      executeCrudSearchQuery(entityKey);
    }, 450);
  }

  async function executeCrudSearchQuery(entityKey) {
    const entity = EduCRUD.ENTITY_MAP[entityKey];
    if (!entity || state.view !== entityKey) return;

    const query = state.searchQuery.trim();
    const filterVal = state.statusFilter;
    if (!query && filterVal === "all") return;

    const seq = ++searchRequestSeq;
    const searchedLabel = query || filterVal;
    const currentRows = getFilteredAndSortedRows(entity);

    // Si no hay coincidencias locales, consultamos directamente GET /:recurso/:termino al servidor
    // para recibir y capturar el código real 404 Not Found de json-server.
    if (!currentRows.length) {
      try {
        const res = await EduCRUD.api.getById(entityKey, searchedLabel);
        if (seq !== searchRequestSeq || state.view !== entityKey) return;

        // Si el registro existía en el servidor pero aún no estaba en caché local, lo incorporamos
        const existsLocal = EduCRUD.findById(state.db[entityKey], res.data.id);
        if (!existsLocal && res.data) {
          state.db[entityKey] = [...(state.db[entityKey] || []), res.data];
          renderSidebar();
        }
        state.lastSearchHttp = { status: res.status, path: res.path };
        renderCrudTableRegion();

        recordHttpFeedback({
          status: res.status,
          statusLabel: res.statusLabel,
          method: res.method,
          path: res.path,
          durationMs: res.durationMs,
          title: `Consulta en ${entity.label}`,
          message: `Se encontró el registro #${res.data.id} para "${searchedLabel}" en el servidor.`,
          toastType: "info",
          showToast: true,
        });
      } catch (error) {
        if (seq !== searchRequestSeq || state.view !== entityKey) return;

        const is404 = error.status === 404;
        const path = error.path || `/${entityKey}/${encodeURIComponent(searchedLabel)}`;
        state.lastSearchHttp = { status: error.status ?? 0, path };
        renderCrudTableRegion();

        const friendlyMsg = is404
          ? `No se encontraron registros para "${searchedLabel}" en ${entity.label}. El servidor respondió 404 Not Found y la alerta se mostró sin bloquear la aplicación.`
          : error.message || "Error al consultar el servidor.";

        recordHttpFeedback({
          status: error.status ?? 0,
          statusLabel: error.statusLabel || "Error HTTP",
          method: error.method || "GET",
          path,
          durationMs: error.durationMs ?? 0,
          title: is404 ? `Sin resultados en ${entity.label}` : "Error de consulta",
          message: friendlyMsg,
          toastType: is404 ? "warning" : "error",
          showToast: true,
        });
      }
      return;
    }

    // Si hay coincidencias, realizamos consulta real al servidor para reportar 200 OK
    try {
      const exactIdMatch = query && currentRows.length === 1 && String(currentRows[0].id) === query;
      const res = exactIdMatch
        ? await EduCRUD.api.getById(entityKey, query)
        : await EduCRUD.api.getAll(entityKey);

      if (seq !== searchRequestSeq || state.view !== entityKey) return;

      if (!exactIdMatch) {
        state.db[entityKey] = res.data;
        renderSidebar();
      }

      const refreshedRows = getFilteredAndSortedRows(entity);
      if (!refreshedRows.length) {
        try {
          await EduCRUD.api.getById(entityKey, searchedLabel);
        } catch (notFoundErr) {
          if (seq !== searchRequestSeq || state.view !== entityKey) return;
          const path = notFoundErr.path || `/${entityKey}/${encodeURIComponent(searchedLabel)}`;
          state.lastSearchHttp = { status: notFoundErr.status ?? 404, path };
          renderCrudTableRegion();
          recordHttpFeedback({
            status: notFoundErr.status ?? 404,
            statusLabel: notFoundErr.statusLabel || "404 Not Found",
            method: "GET",
            path,
            durationMs: notFoundErr.durationMs ?? 0,
            title: `Sin resultados en ${entity.label}`,
            message: `No se encontraron registros para "${searchedLabel}" en ${entity.label}. El servidor respondió 404 Not Found y la alerta se mostró sin bloquear la aplicación.`,
            toastType: "warning",
            showToast: true,
          });
          return;
        }
      }

      state.lastSearchHttp = { status: res.status, path: res.path };
      renderCrudTableRegion();

      recordHttpFeedback({
        status: res.status,
        statusLabel: res.statusLabel,
        method: res.method,
        path: res.path,
        durationMs: res.durationMs,
        operation: "BUSCAR",
        module: entityKey,
        title: `Búsqueda en ${entity.label}`,
        message: `Consulta exitosa: ${refreshedRows.length} coincidencia(s) encontrada(s) para "${searchedLabel}".`,
        toastType: "info",
        showToast: true,
      });
    } catch (error) {
      if (seq !== searchRequestSeq || state.view !== entityKey) return;

      const is404 = error.status === 404;
      state.lastSearchHttp = { status: error.status ?? 0, path: error.path || `/${entityKey}` };
      recordHttpFeedback({
        status: error.status ?? 0,
        statusLabel: error.statusLabel || "Error HTTP",
        method: error.method || "GET",
        path: error.path || `/${entityKey}`,
        durationMs: error.durationMs ?? 0,
        title: is404 ? "Recurso no encontrado" : "Error de consulta",
        message: is404
          ? `El recurso consultado para "${searchedLabel}" devolvió 404 Not Found.`
          : error.message,
        toastType: is404 ? "warning" : "error",
        showToast: true,
      });
    }
  }

  function clearCrudSearchAndFilters() {
    if (searchDebounceTimer) {
      global.clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
    }
    searchRequestSeq += 1;
    state.searchQuery = "";
    state.statusFilter = "all";
    state.lastSearchHttp = null;

    const searchInput = document.getElementById("crud-search-input");
    const searchClear = document.getElementById("crud-search-clear");
    const statusFilter = document.getElementById("crud-status-filter");

    if (searchInput) {
      searchInput.value = "";
      searchInput.focus();
    }
    if (searchClear) searchClear.classList.add("hidden");
    if (statusFilter) statusFilter.value = "all";

    renderCrudTableRegion();
  }

  function renderCurrentView() {
    updateTopbar();

    if (state.loading) {
      dom.mainContent.innerHTML = EduCRUD.ui.renderLoadingState();
      return;
    }

    if (state.view === "dashboard") {
      dom.mainContent.innerHTML = EduCRUD.ui.renderDashboard(state.db, state.activityLogs);
      return;
    }

    if (state.view === "logs") {
      dom.mainContent.innerHTML = EduCRUD.ui.renderActivityLogsShell(state.activityLogs, state.logFilters);
      renderLogsTableRegion();
      bindLogsToolbarEvents();
      return;
    }

    const entity = EduCRUD.ENTITY_MAP[state.view];
    dom.mainContent.innerHTML = EduCRUD.ui.renderCrudShell(entity, state);
    renderCrudTableRegion();
    bindCrudToolbarEvents();
  }

  /* ========================================================================
     Vista de Logs de Actividad (filtros, exportación y limpieza)
     ======================================================================== */

  function getFilteredActivityLogs() {
    const q = state.logFilters.query.trim().toLowerCase();
    const op = state.logFilters.operation;
    const mod = state.logFilters.module;
    const status = state.logFilters.status;

    return state.activityLogs.filter((entry) => {
      if (op !== "all" && entry.operacion !== op) return false;
      if (mod !== "all" && entry.modulo !== mod) return false;

      if (status !== "all") {
        if (status === "200" && entry.codigoHttp !== 200) return false;
        if (status === "201" && entry.codigoHttp !== 201) return false;
        if (status === "404" && entry.codigoHttp !== 404) return false;
        if (
          status === "error" &&
          !(entry.codigoHttp === 0 || (typeof entry.codigoHttp === "number" && entry.codigoHttp >= 400 && entry.codigoHttp !== 404))
        ) {
          return false;
        }
        if (status === "local" && entry.codigoHttp !== null && entry.codigoHttp !== undefined) return false;
      }

      if (q) {
        const haystack = [
          entry.fecha,
          entry.hora,
          entry.operacion,
          entry.modulo,
          entry.metodo,
          entry.endpoint,
          entry.estadoHttp,
          entry.registroId,
          entry.titulo,
          entry.detalle,
        ]
          .filter((v) => v !== null && v !== undefined)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }

  function updateLogsKpisInDom() {
    const logs = state.activityLogs;
    const elTotal = document.getElementById("logs-kpi-total");
    const elPersisted = document.getElementById("logs-kpi-persisted");
    const elReads = document.getElementById("logs-kpi-reads");
    const elWrites = document.getElementById("logs-kpi-writes");
    const elErrors = document.getElementById("logs-kpi-errors");

    if (elTotal) elTotal.textContent = String(logs.length);
    if (elPersisted) {
      const persisted = logs.filter((l) => l.persistidoServidor).length;
      elPersisted.textContent = `${persisted} guardado(s) en servidor`;
    }
    if (elReads) {
      elReads.textContent = String(
        logs.filter((l) => l.operacion === "CONSULTAR" || l.operacion === "BUSCAR").length
      );
    }
    if (elWrites) {
      elWrites.textContent = String(
        logs.filter(
          (l) => l.operacion === "CREAR" || l.operacion === "ACTUALIZAR" || l.operacion === "ELIMINAR"
        ).length
      );
    }
    if (elErrors) {
      elErrors.textContent = String(
        logs.filter((l) => l.operacion === "ERROR_404" || l.operacion === "ERROR").length
      );
    }
  }

  function renderLogsTableRegion() {
    const region = document.getElementById("logs-table-region");
    const pill = document.getElementById("logs-results-pill");
    if (!region) return;

    const filtered = getFilteredActivityLogs();
    const total = state.activityLogs.length;

    if (pill) {
      pill.textContent =
        filtered.length === total
          ? `${total} evento${total === 1 ? "" : "s"}`
          : `${filtered.length} de ${total} eventos`;
    }

    region.innerHTML = EduCRUD.ui.renderActivityLogsTable(filtered);
  }

  function bindLogsToolbarEvents() {
    const searchInput = document.getElementById("logs-search-input");
    const searchClear = document.getElementById("logs-search-clear");
    const opFilter = document.getElementById("logs-op-filter");
    const modFilter = document.getElementById("logs-module-filter");
    const statusFilter = document.getElementById("logs-status-filter");
    const exportJsonBtn = document.getElementById("btn-export-logs-json");
    const exportCsvBtn = document.getElementById("btn-export-logs-csv");
    const clearLogsBtn = document.getElementById("btn-clear-logs");

    if (searchInput) {
      searchInput.addEventListener("input", (event) => {
        state.logFilters.query = event.target.value;
        if (searchClear) {
          searchClear.classList.toggle("hidden", !state.logFilters.query);
        }
        renderLogsTableRegion();
      });
    }

    if (searchClear && searchInput) {
      searchClear.addEventListener("click", () => {
        state.logFilters.query = "";
        searchInput.value = "";
        searchClear.classList.add("hidden");
        searchInput.focus();
        renderLogsTableRegion();
      });
    }

    if (opFilter) {
      opFilter.addEventListener("change", (event) => {
        state.logFilters.operation = event.target.value;
        renderLogsTableRegion();
      });
    }

    if (modFilter) {
      modFilter.addEventListener("change", (event) => {
        state.logFilters.module = event.target.value;
        renderLogsTableRegion();
      });
    }

    if (statusFilter) {
      statusFilter.addEventListener("change", (event) => {
        state.logFilters.status = event.target.value;
        renderLogsTableRegion();
      });
    }

    if (exportJsonBtn) {
      exportJsonBtn.addEventListener("click", handleExportLogsJson);
    }

    if (exportCsvBtn) {
      exportCsvBtn.addEventListener("click", handleExportLogsCsv);
    }

    if (clearLogsBtn) {
      clearLogsBtn.addEventListener("click", handleClearLogs);
    }
  }

  function triggerFileDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function handleExportLogsJson() {
    const rows = getFilteredActivityLogs();
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" });
    triggerFileDownload(blob, "logs-actividad.json");

    logActivity({
      operation: "EXPORTAR",
      module: "sistema",
      method: "LOCAL",
      endpoint: "/logs (JSON)",
      status: null,
      statusLabel: "LOCAL",
      title: "Exportación de logs JSON",
      detail: `Se descargaron ${rows.length} evento(s) en logs-actividad.json.`,
    });
    EduCRUD.ui.showToast(`Se exportaron ${rows.length} log(s) en JSON`, "info");
  }

  function handleExportLogsCsv() {
    const rows = getFilteredActivityLogs();
    const headers = [
      "Fecha",
      "Hora",
      "Operacion",
      "Modulo",
      "Metodo",
      "Endpoint",
      "CodigoHTTP",
      "EstadoHTTP",
      "RegistroID",
      "Titulo",
      "Detalle",
      "DuracionMs",
    ];

    const escapeCsv = (val) => {
      const str = val === null || val === undefined ? "" : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };

    const lines = [
      headers.join(","),
      ...rows.map((r) =>
        [
          r.fecha,
          r.hora,
          r.operacion,
          r.modulo,
          r.metodo,
          r.endpoint,
          r.codigoHttp ?? "",
          r.estadoHttp ?? "",
          r.registroId ?? "",
          r.titulo ?? "",
          r.detalle ?? "",
          r.duracionMs ?? "",
        ]
          .map(escapeCsv)
          .join(",")
      ),
    ];

    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    triggerFileDownload(blob, "logs-actividad.csv");

    logActivity({
      operation: "EXPORTAR",
      module: "sistema",
      method: "LOCAL",
      endpoint: "/logs (CSV)",
      status: null,
      statusLabel: "LOCAL",
      title: "Exportación de logs CSV",
      detail: `Se descargaron ${rows.length} evento(s) en logs-actividad.csv.`,
    });
    EduCRUD.ui.showToast(`Se exportaron ${rows.length} log(s) en CSV`, "info");
  }

  async function handleClearLogs() {
    if (!state.activityLogs.length) return;
    const confirmed = global.confirm(
      "¿Deseas limpiar todo el historial de logs de actividad (navegador y servidor)?"
    );
    if (!confirmed) return;

    const toDeleteIds = state.activityLogs
      .filter((entry) => entry.persistidoServidor && entry.id !== null && entry.id !== undefined)
      .map((entry) => entry.id);

    state.activityLogs = [];
    saveLocalLogs();
    updateLiveLogsViewIfActive();

    for (const id of toDeleteIds) {
      try {
        await EduCRUD.api.deleteLog(id);
      } catch {
        // Continuar limpiando los demás
      }
    }

    logActivity({
      operation: "CONFIGURACION",
      module: "sistema",
      method: "LOCAL",
      endpoint: "/logs",
      status: null,
      statusLabel: "LOCAL",
      title: "Historial de logs reiniciado",
      detail: "Se limpió el historial anterior de logs de actividad.",
    });
    EduCRUD.ui.showToast("Historial de logs limpiado correctamente", "info");
  }

  function bindCrudToolbarEvents() {
    const searchForm = document.getElementById("crud-search-form");
    const searchInput = document.getElementById("crud-search-input");
    const searchClear = document.getElementById("crud-search-clear");
    const statusFilter = document.getElementById("crud-status-filter");
    const exportBtn = document.getElementById("btn-export-json");

    if (searchForm) {
      searchForm.addEventListener("submit", (event) => {
        event.preventDefault();
        if (state.view === "dashboard") return;
        if (!state.searchQuery.trim() && state.statusFilter === "all") {
          refreshSingleModuleFromServer(state.view);
          return;
        }
        scheduleCrudSearchQuery(state.view, true);
      });
    }

    if (searchInput) {
      searchInput.addEventListener("input", (event) => {
        state.searchQuery = event.target.value;
        state.lastSearchHttp = null;
        if (searchClear) {
          searchClear.classList.toggle("hidden", !state.searchQuery);
        }
        renderCrudTableRegion();
        if (state.view !== "dashboard") {
          scheduleCrudSearchQuery(state.view, false);
        }
      });
    }

    if (searchClear && searchInput) {
      searchClear.addEventListener("click", () => {
        clearCrudSearchAndFilters();
      });
    }

    if (statusFilter) {
      statusFilter.addEventListener("change", (event) => {
        state.statusFilter = event.target.value;
        state.lastSearchHttp = null;
        renderCrudTableRegion();
        if (state.view !== "dashboard") {
          if (state.statusFilter === "all" && !state.searchQuery.trim()) {
            refreshSingleModuleFromServer(state.view);
          } else {
            scheduleCrudSearchQuery(state.view, true);
          }
        }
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
    triggerFileDownload(blob, `${entity.key}.json`);

    logActivity({
      operation: "EXPORTAR",
      module: entity.key,
      method: "LOCAL",
      endpoint: `/${entity.key} (JSON)`,
      status: null,
      statusLabel: "LOCAL",
      title: `Exportación de ${entity.label}`,
      detail: `Se descargaron ${rows.length} registro(s) en ${entity.key}.json.`,
    });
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
    [dom.formModal, dom.detailModal, dom.deleteModal, dom.settingsModal, dom.errorTestModal].forEach(
      closeModal
    );
  }

  function openFormModal(entityKey, mode, id = null) {
    const entity = EduCRUD.ENTITY_MAP[entityKey];
    if (!entity) return;

    const item = mode === "edit" ? EduCRUD.findById(state.db[entityKey], id) : null;
    if (mode === "edit" && !item) {
      EduCRUD.ui.showToast("No se encontró el registro seleccionado", "warning");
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
      let opResponse;
      if (mode === "edit") {
        opResponse = await EduCRUD.api.patch(entityKey, id, payload);
      } else {
        opResponse = await EduCRUD.api.create(entityKey, payload);
      }

      closeModal(dom.formModal);

      // Sincronizar estado local sin sobreescribir el aviso HTTP de la operación principal
      const syncResult = await EduCRUD.api.fetchAllResources();
      state.db = syncResult.db;
      state.online = true;
      updateConnectionUI("online");
      renderSidebar();
      renderCurrentView();

      if (mode === "edit") {
        recordHttpFeedback({
          status: opResponse.status,
          statusLabel: opResponse.statusLabel,
          method: opResponse.method,
          path: opResponse.path,
          durationMs: opResponse.durationMs,
          operation: "ACTUALIZAR",
          module: entityKey,
          recordId: id,
          title: `${entity.singular} actualizado`,
          message: `El registro #${id} de ${entity.label} se actualizó correctamente en el servidor.`,
          toastType: "success",
          showToast: true,
        });
      } else {
        const createdIdValue = opResponse.data && opResponse.data.id !== undefined ? opResponse.data.id : null;
        const createdId = createdIdValue !== null ? ` (ID #${createdIdValue})` : "";
        recordHttpFeedback({
          status: opResponse.status,
          statusLabel: opResponse.statusLabel,
          method: opResponse.method,
          path: opResponse.path,
          durationMs: opResponse.durationMs,
          operation: "CREAR",
          module: entityKey,
          recordId: createdIdValue,
          title: `${entity.singular} registrado`,
          message: `Nuevo registro creado y guardado en /${entityKey}${createdId}.`,
          toastType: "success",
          showToast: true,
        });
      }
    } catch (error) {
      const is404 = error.status === 404;
      const friendlyMsg = is404
        ? `No se encontró el registro #${id} en ${entity.label} (404 Not Found). Es posible que haya sido eliminado previamente.`
        : `Error al guardar: ${error.message}`;

      dom.formError.textContent = friendlyMsg;
      dom.formError.classList.remove("hidden");

      recordHttpFeedback({
        status: error.status ?? 0,
        statusLabel: error.statusLabel || "Error HTTP",
        method: error.method || (mode === "edit" ? "PATCH" : "POST"),
        path: error.path || `/${entityKey}${id ? "/" + id : ""}`,
        durationMs: error.durationMs ?? 0,
        title: is404 ? "Recurso no encontrado" : "Error al guardar",
        message: friendlyMsg,
        toastType: is404 ? "warning" : "error",
        showToast: true,
      });
    } finally {
      dom.btnSubmitForm.disabled = false;
      dom.btnSubmitForm.textContent = mode === "edit" ? "Guardar cambios" : `Crear ${entity.singular}`;
    }
  }

  async function openDetailModal(entityKey, id) {
    const entity = EduCRUD.ENTITY_MAP[entityKey];
    if (!entity) return;

    try {
      // Consulta real por ID al servidor para validar estado actual y reportar 200 OK / 404 Not Found
      const res = await EduCRUD.api.getById(entityKey, id);
      const item = res.data;

      state.detailContext = { entityKey, id: item.id };
      dom.detailModalTitle.textContent = entity.recordTitle(item, state.db);
      dom.detailModalSubtitle.textContent = `${entity.singular} · Registro #${item.id} · ${res.statusLabel}`;
      dom.detailModalBody.innerHTML = EduCRUD.ui.renderDetailModalBody(entity, item, state.db);
      openModal(dom.detailModal);

      recordHttpFeedback({
        status: res.status,
        statusLabel: res.statusLabel,
        method: res.method,
        path: res.path,
        durationMs: res.durationMs,
        operation: "CONSULTAR",
        module: entityKey,
        recordId: item.id,
        title: "Consulta por ID exitosa",
        message: `Se consultó el detalle de ${entity.singular} #${item.id} desde el servidor.`,
        toastType: "info",
        showToast: true,
      });
    } catch (error) {
      if (error.status === 404) {
        recordHttpFeedback({
          status: 404,
          statusLabel: error.statusLabel,
          method: error.method || "GET",
          path: error.path || `/${entityKey}/${id}`,
          durationMs: error.durationMs ?? 0,
          title: "Registro no encontrado",
          message: `El registro #${id} ya no existe en ${entity.label} (404 Not Found). La aplicación capturó el error sin bloquearse.`,
          toastType: "warning",
          showToast: true,
        });
        return;
      }

      // Respaldo local si el backend está temporalmente fuera de línea
      const fallbackItem = EduCRUD.findById(state.db[entityKey], id);
      if (fallbackItem) {
        state.detailContext = { entityKey, id: fallbackItem.id };
        dom.detailModalTitle.textContent = entity.recordTitle(fallbackItem, state.db);
        dom.detailModalSubtitle.textContent = `${entity.singular} · Registro #${fallbackItem.id} (caché local)`;
        dom.detailModalBody.innerHTML = EduCRUD.ui.renderDetailModalBody(entity, fallbackItem, state.db);
        openModal(dom.detailModal);
      }

      recordHttpFeedback({
        status: error.status ?? 0,
        statusLabel: error.statusLabel || "Sin conexión",
        method: error.method || "GET",
        path: error.path || `/${entityKey}/${id}`,
        durationMs: error.durationMs ?? 0,
        title: "Error al consultar detalle",
        message: error.message,
        toastType: "error",
        showToast: true,
      });
    }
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
      const delResponse = await EduCRUD.api.remove(entityKey, id);
      closeModal(dom.deleteModal);

      const syncResult = await EduCRUD.api.fetchAllResources();
      state.db = syncResult.db;
      renderSidebar();
      renderCurrentView();

      recordHttpFeedback({
        status: delResponse.status,
        statusLabel: delResponse.statusLabel,
        method: delResponse.method,
        path: delResponse.path,
        durationMs: delResponse.durationMs,
        operation: "ELIMINAR",
        module: entityKey,
        recordId: id,
        title: `${entity.singular} eliminado`,
        message: `El registro #${id} de ${entity.label} fue eliminado correctamente del servidor.`,
        toastType: "success",
        showToast: true,
      });
    } catch (error) {
      const is404 = error.status === 404;
      const friendlyMsg = is404
        ? `El registro #${id} no existe en ${entity.label} (404 Not Found). La aplicación capturó el error sin bloquearse.`
        : `Error al eliminar: ${error.message}`;

      recordHttpFeedback({
        status: error.status ?? 0,
        statusLabel: error.statusLabel || "Error HTTP",
        method: error.method || "DELETE",
        path: error.path || `/${entityKey}/${id}`,
        durationMs: error.durationMs ?? 0,
        title: is404 ? "Registro inexistente" : "Error al eliminar",
        message: friendlyMsg,
        toastType: is404 ? "warning" : "error",
        showToast: true,
      });
    } finally {
      dom.btnConfirmDelete.disabled = false;
      dom.btnConfirmDelete.textContent = "Sí, eliminar";
    }
  }

  /* ========================================================================
     Simulación y captura controlada de errores (404 Not Found)
     ======================================================================== */

  function buildErrorTestPath(resource, recordId) {
    const cleanResource = String(resource || "programas").trim().replace(/^\/+/, "");
    const cleanId = String(recordId || "").trim();
    if (!cleanId) {
      return `/${encodeURIComponent(cleanResource)}`;
    }
    return `/${encodeURIComponent(cleanResource)}/${encodeURIComponent(cleanId)}`;
  }

  function updateErrorTestPreview() {
    if (!dom.testUrlPreview) return;
    const resource = dom.testResource.value;
    const method = dom.testMethod.value;
    const recordId = dom.testRecordId.value;
    const path = buildErrorTestPath(resource, recordId);
    dom.testUrlPreview.textContent = `${method} ${EduCRUD.api.getBaseUrl()}${path}`;
  }

  function syncActivePresetChip() {
    const resource = dom.testResource.value;
    const method = dom.testMethod.value;
    const recordId = dom.testRecordId.value.trim();

    dom.errorTestModal.querySelectorAll(".preset-chip").forEach((chip) => {
      const matches =
        chip.dataset.presetResource === resource &&
        chip.dataset.presetId === recordId &&
        chip.dataset.presetMethod === method;
      chip.classList.toggle("active", matches);
    });
  }

  function openErrorTestModal() {
    const defaultResource =
      state.view !== "dashboard" && EduCRUD.ENTITY_MAP[state.view] ? state.view : "programas";

    dom.testResource.value = defaultResource;
    dom.testMethod.value = "GET";
    dom.testRecordId.value = "999999";
    dom.errorTestResult.classList.add("hidden");
    dom.errorTestResult.innerHTML = "";
    dom.btnRunErrorTest.disabled = false;
    dom.btnRunErrorTest.textContent = "Ejecutar prueba controlada";

    updateErrorTestPreview();
    syncActivePresetChip();
    openModal(dom.errorTestModal);
  }

  async function runControlledErrorTest({ resource, recordId, method = "GET", updateModalResult = false }) {
    const path = buildErrorTestPath(resource, recordId);
    const upperMethod = String(method || "GET").toUpperCase();
    const entity = EduCRUD.ENTITY_MAP[resource];
    const resourceLabel = entity ? entity.label : `/${resource}`;
    const payload = upperMethod === "PATCH" ? {} : null;

    if (updateModalResult && dom.btnRunErrorTest) {
      dom.btnRunErrorTest.disabled = true;
      dom.btnRunErrorTest.textContent = "Ejecutando prueba...";
    }

    try {
      const res = await EduCRUD.api.testEndpoint(upperMethod, path, payload);

      const friendlyMessage = recordId
        ? `El servidor encontró el registro con ID "${recordId}" en ${resourceLabel} y respondió ${res.statusLabel}.`
        : `La consulta a ${path} respondió correctamente con ${res.statusLabel}.`;

      recordHttpFeedback({
        status: res.status,
        statusLabel: res.statusLabel,
        method: res.method,
        path: res.path,
        durationMs: res.durationMs,
        operation: "CONSULTAR",
        module: entity ? entity.key : "sistema",
        recordId: recordId || null,
        title: "Prueba controlada exitosa",
        message: friendlyMessage,
        toastType: "info",
        showToast: true,
      });

      if (updateModalResult && dom.errorTestResult) {
        dom.errorTestResult.innerHTML = EduCRUD.ui.renderErrorTestResult({
          ok: true,
          status: res.status,
          statusLabel: res.statusLabel,
          method: res.method,
          path: res.path,
          durationMs: res.durationMs,
          data: res.data,
          friendlyMessage,
        });
        dom.errorTestResult.classList.remove("hidden");
      }
    } catch (error) {
      const is404 = error.status === 404;
      let friendlyMessage;

      if (is404) {
        friendlyMessage = recordId
          ? `No existe ningún registro con el ID "${recordId}" en ${resourceLabel}. El servidor devolvió 404 Not Found y la alerta se mostró sin bloquear la aplicación.`
          : `El recurso "${path}" no existe en el servidor. Se capturó 404 Not Found de forma controlada sin interrumpir el uso de la aplicación.`;
      } else if (error.isNetworkError) {
        friendlyMessage =
          "No se pudo contactar con json-server. Verifica que el servidor esté encendido en la URL configurada; la aplicación capturó el fallo sin bloquearse.";
      } else {
        friendlyMessage = `El servidor respondió con ${error.statusLabel}. El error fue capturado de forma segura.`;
      }

      recordHttpFeedback({
        status: error.status ?? 0,
        statusLabel: error.statusLabel || "Error",
        method: error.method || upperMethod,
        path: error.path || path,
        durationMs: error.durationMs ?? 0,
        operation: is404 ? "ERROR_404" : "ERROR",
        module: entity ? entity.key : "sistema",
        recordId: recordId || null,
        title: is404 ? "Error 404 capturado" : "Error capturado",
        message: friendlyMessage,
        toastType: is404 ? "warning" : "error",
        showToast: true,
      });

      if (updateModalResult && dom.errorTestResult) {
        dom.errorTestResult.innerHTML = EduCRUD.ui.renderErrorTestResult({
          ok: false,
          status: error.status ?? 0,
          statusLabel: error.statusLabel || "Error de conexión",
          method: error.method || upperMethod,
          path: error.path || path,
          durationMs: error.durationMs ?? 0,
          friendlyMessage,
        });
        dom.errorTestResult.classList.remove("hidden");
      }
    } finally {
      if (updateModalResult && dom.btnRunErrorTest) {
        dom.btnRunErrorTest.disabled = false;
        dom.btnRunErrorTest.textContent = "Ejecutar prueba controlada";
      }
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

    // Topbar y banner HTTP
    dom.btnSimulate404.addEventListener("click", openErrorTestModal);
    dom.btnRefresh.addEventListener("click", () => loadAllData(true));
    dom.btnRetryConnection.addEventListener("click", () => loadAllData(true));
    dom.btnCloseFeedback.addEventListener("click", () => {
      dom.httpFeedbackBanner.classList.add("hidden");
    });
    dom.btnPrimaryAction.addEventListener("click", () => {
      if (state.view !== "dashboard" && state.view !== "logs") {
        openFormModal(state.view, "create");
      }
    });

    // Delegación dentro del área principal (Dashboard y Tablas CRUD)
    dom.mainContent.addEventListener("click", (event) => {
      // Simulación rápida de 404 desde el Monitor HTTP del Dashboard
      const quick404Btn = event.target.closest("[data-quick-404]");
      if (quick404Btn) {
        runControlledErrorTest({
          resource: "programas",
          recordId: "999999",
          method: "GET",
          updateModalResult: false,
        });
        return;
      }

      // Abrir modal de prueba controlada desde el Dashboard
      const openErrorTestBtn = event.target.closest("[data-open-error-test]");
      if (openErrorTestBtn) {
        openErrorTestModal();
        return;
      }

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

      // Limpiar búsqueda desde estado 404
      const clearSearchBtn = event.target.closest("[data-clear-search]");
      if (clearSearchBtn) {
        clearCrudSearchAndFilters();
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
      if (actionBtn && state.view !== "dashboard" && state.view !== "logs") {
        const { action, id } = actionBtn.dataset;
        if (action === "view") openDetailModal(state.view, id);
        if (action === "edit") openFormModal(state.view, "edit", id);
        if (action === "delete") openDeleteModal(state.view, id);
      }
    });

    // Formularios y modales CRUD
    dom.entityForm.addEventListener("submit", handleFormSubmit);
    dom.btnConfirmDelete.addEventListener("click", handleConfirmDelete);
    dom.btnDetailEdit.addEventListener("click", () => {
      if (!state.detailContext) return;
      const { entityKey, id } = state.detailContext;
      closeModal(dom.detailModal);
      openFormModal(entityKey, "edit", id);
    });

    // Modal de simulación 404
    dom.errorTestModal.addEventListener("click", (event) => {
      const chip = event.target.closest(".preset-chip");
      if (!chip) return;
      dom.testResource.value = chip.dataset.presetResource || "programas";
      dom.testRecordId.value = chip.dataset.presetId ?? "";
      dom.testMethod.value = chip.dataset.presetMethod || "GET";
      updateErrorTestPreview();
      syncActivePresetChip();
    });

    [dom.testResource, dom.testMethod, dom.testRecordId].forEach((input) => {
      input.addEventListener("input", () => {
        updateErrorTestPreview();
        syncActivePresetChip();
      });
      input.addEventListener("change", () => {
        updateErrorTestPreview();
        syncActivePresetChip();
      });
    });

    dom.errorTestForm.addEventListener("submit", (event) => {
      event.preventDefault();
      runControlledErrorTest({
        resource: dom.testResource.value,
        recordId: dom.testRecordId.value.trim(),
        method: dom.testMethod.value,
        updateModalResult: true,
      });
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
      const newUrl = EduCRUD.api.setBaseUrl(dom.inputApiUrl.value);
      closeModal(dom.settingsModal);
      logActivity({
        operation: "CONFIGURACION",
        module: "sistema",
        method: "LOCAL",
        endpoint: newUrl,
        status: null,
        statusLabel: "LOCAL",
        title: "URL del servidor actualizada",
        detail: `Se configuró el backend en ${newUrl}.`,
      });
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
    state.activityLogs = loadLocalLogs();
    cacheDom();
    bindGlobalEvents();
    renderSidebar();
    loadAllData(true);
  });
})(window);
