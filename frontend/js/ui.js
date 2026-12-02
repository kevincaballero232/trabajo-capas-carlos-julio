(function (global) {
  "use strict";

  const EduCRUD = (global.EduCRUD = global.EduCRUD || {});

  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function renderStatusBadge(value) {
    const normalized = String(value || "").toLowerCase();
    let variant = "badge-neutral";

    if (
      normalized === "activo" ||
      normalized === "disponible" ||
      normalized === "matriculado"
    ) {
      variant = "badge-success";
    } else if (normalized === "inactivo" || normalized === "retirado") {
      variant = "badge-danger";
    } else if (normalized === "en curso" || normalized === "finalizado") {
      variant = "badge-info";
    }

    return `<span class="badge ${variant}">${escapeHtml(value || "Sin estado")}</span>`;
  }

  function renderBooleanBadge(value, trueLabel = "Activo", falseLabel = "Inactivo") {
    const isTrue = value === true || value === "true";
    return `<span class="badge ${isTrue ? "badge-success" : "badge-danger"}">${escapeHtml(
      isTrue ? trueLabel : falseLabel
    )}</span>`;
  }

  function renderGradePill(nota) {
    const num = Number(nota);
    if (Number.isNaN(num)) return `<span class="grade-pill grade-low">—</span>`;
    let cls = "grade-low";
    if (num >= 4.0) cls = "grade-high";
    else if (num >= 3.0) cls = "grade-mid";
    return `<span class="grade-pill ${cls}">${num.toFixed(1)}</span>`;
  }

  function getHttpBadgeClass(status, method) {
    if (status === null || status === undefined || status === "LOCAL") return "http-badge-local";
    if (status === 201) return "http-badge-created";
    if (status >= 200 && status < 300) {
      return String(method || "").toUpperCase() === "GET" ? "http-badge-ok-get" : "http-badge-ok";
    }
    if (status === 404) return "http-badge-notfound";
    return "http-badge-error";
  }

  function renderHttpStatusBadge(status, statusLabel, method) {
    const cls = getHttpBadgeClass(status, method);
    const label =
      statusLabel ||
      (status === null || status === undefined ? "LOCAL" : status ? `HTTP ${status}` : "Sin conexión");
    return `<span class="http-badge ${cls}">${escapeHtml(label)}</span>`;
  }

  function renderHttpMethodPill(method) {
    const upper = String(method || "GET").toUpperCase();
    const cls = `method-${upper.toLowerCase()}`;
    return `<span class="http-method-pill ${cls}">${escapeHtml(upper)}</span>`;
  }

  function renderOperationBadge(operation) {
    const op = String(operation || "CONSULTAR").toUpperCase();
    const metaMap = {
      CREAR: { label: "Crear", cls: "op-crear" },
      CONSULTAR: { label: "Consultar", cls: "op-consultar" },
      BUSCAR: { label: "Buscar", cls: "op-buscar" },
      ACTUALIZAR: { label: "Actualizar", cls: "op-actualizar" },
      ELIMINAR: { label: "Eliminar", cls: "op-eliminar" },
      ERROR_404: { label: "Error 404", cls: "op-error-404" },
      ERROR: { label: "Error", cls: "op-error" },
      EXPORTAR: { label: "Exportar", cls: "op-exportar" },
      CONFIGURACION: { label: "Configuración", cls: "op-config" },
    };
    const meta = metaMap[op] || { label: op, cls: "op-consultar" };
    return `<span class="op-pill ${meta.cls}">${escapeHtml(meta.label)}</span>`;
  }

  function formatModuleLabel(moduleKey) {
    if (!moduleKey || moduleKey === "sistema") return "Sistema";
    const entity = EduCRUD.ENTITY_MAP[moduleKey];
    return entity ? entity.label : moduleKey;
  }

  function renderCell(col, item, db) {
    if (typeof col.renderHtml === "function") {
      return col.renderHtml(item, db, escapeHtml);
    }
    if (typeof col.renderText === "function") {
      return escapeHtml(col.renderText(item, db));
    }

    const raw = item[col.key];
    switch (col.format) {
      case "id":
        return `<span class="cell-mono">#${escapeHtml(raw)}</span>`;
      case "mono":
        return `<span class="cell-mono">${escapeHtml(raw)}</span>`;
      case "primary":
        return `<span class="cell-primary">${escapeHtml(raw)}</span>`;
      case "badge-neutral":
        return `<span class="badge badge-neutral">${escapeHtml(raw)}</span>`;
      case "boolean":
        return renderBooleanBadge(raw);
      case "status":
        return renderStatusBadge(raw);
      case "grade":
        return renderGradePill(raw);
      default:
        return escapeHtml(raw ?? "—");
    }
  }

  function renderSidebarModules(container, activeView, db) {
    container.innerHTML = EduCRUD.ENTITIES.map((entity) => {
      const count = (db[entity.key] || []).length;
      const activeClass = activeView === entity.key ? "active" : "";
      return `
        <button class="nav-item ${activeClass}" data-view="${escapeHtml(entity.key)}" type="button">
          <span class="nav-icon" aria-hidden="true">${EduCRUD.ICONS[entity.key] || ""}</span>
          <span class="nav-label">${escapeHtml(entity.label)}</span>
          <span class="nav-count">${count}</span>
        </button>
      `;
    }).join("");
  }

  function renderLoadingState() {
    return `
      <div class="crud-card">
        <div class="skeleton-wrap">
          <div class="skeleton-line" style="width: 35%"></div>
          <div class="skeleton-line" style="width: 100%; height: 42px"></div>
          <div class="skeleton-line" style="width: 100%; height: 42px"></div>
          <div class="skeleton-line" style="width: 100%; height: 42px"></div>
          <div class="skeleton-line" style="width: 82%; height: 42px"></div>
        </div>
      </div>
    `;
  }

  function renderDashboard(db, httpLogs = []) {
    const programas = db.programas || [];
    const aprendices = db.aprendices || [];
    const instructores = db.instructores || [];
    const cursos = db.cursos || [];
    const matriculas = db.matriculas || [];
    const calificaciones = db.calificaciones || [];

    const programasActivos = programas.filter((p) => p.estado === true).length;
    const aprendicesActivos = aprendices.filter((a) => a.estado === "Activo").length;
    const instructoresActivos = instructores.filter((i) => i.estado === true).length;
    const cursosDisponibles = cursos.filter((c) => c.estado === "Disponible").length;
    const matriculasActivas = matriculas.filter((m) => m.estado === "Matriculado").length;

    const promedioNotas = calificaciones.length
      ? (
          calificaciones.reduce((sum, c) => sum + (Number(c.nota) || 0), 0) /
          calificaciones.length
        ).toFixed(2)
      : "0.00";

    const kpis = [
      {
        key: "programas",
        label: "Programas",
        value: programas.length,
        meta: `${programasActivos} activo(s)`,
        accent: "emerald",
      },
      {
        key: "aprendices",
        label: "Aprendices",
        value: aprendices.length,
        meta: `${aprendicesActivos} activo(s) · ${aprendices.length - aprendicesActivos} inactivo(s)`,
        accent: "blue",
      },
      {
        key: "instructores",
        label: "Instructores",
        value: instructores.length,
        meta: `${instructoresActivos} activo(s)`,
        accent: "purple",
      },
      {
        key: "cursos",
        label: "Cursos",
        value: cursos.length,
        meta: `${cursosDisponibles} disponible(s)`,
        accent: "teal",
      },
      {
        key: "matriculas",
        label: "Matrículas",
        value: matriculas.length,
        meta: `${matriculasActivas} matriculado(s)`,
        accent: "amber",
      },
      {
        key: "calificaciones",
        label: "Promedio General",
        value: promedioNotas,
        meta: `${calificaciones.length} calificación(es) registrada(s)`,
        accent: "warning",
      },
    ];

    // Conteo de matrículas por curso
    const maxMatriculas = Math.max(
      1,
      ...cursos.map((c) => matriculas.filter((m) => String(m.cursoId) === String(c.id)).length)
    );

    const cursosBarsHtml = cursos.length
      ? cursos
          .map((curso) => {
            const totalCurso = matriculas.filter((m) => String(m.cursoId) === String(curso.id));
            const activosCurso = totalCurso.filter((m) => m.estado === "Matriculado").length;
            const ins = EduCRUD.findById(instructores, curso.instructorId);
            const pct = Math.round((totalCurso.length / maxMatriculas) * 100);
            return `
              <div class="bar-item">
                <div class="bar-item-header">
                  <div>
                    <span class="bar-item-name">${escapeHtml(curso.nombre)}</span>
                    <span class="bar-item-meta"> · ${escapeHtml(
                      ins ? EduCRUD.formatInstructorName(ins) : "Sin instructor"
                    )}</span>
                  </div>
                  <span class="bar-item-meta"><strong>${totalCurso.length}</strong> matr. (${activosCurso} activas)</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width: ${pct}%"></div>
                </div>
              </div>
            `;
          })
          .join("")
      : `<p class="panel-subtitle">No hay cursos registrados todavía.</p>`;

    // Distribución de calificaciones
    const excelentes = calificaciones.filter((c) => Number(c.nota) >= 4.0).length;
    const aprobados = calificaciones.filter((c) => Number(c.nota) >= 3.0 && Number(c.nota) < 4.0).length;
    const refuerzo = calificaciones.filter((c) => Number(c.nota) < 3.0).length;
    const totalCal = Math.max(1, calificaciones.length);

    // Últimas calificaciones
    const recentGrades = [...calificaciones]
      .sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")))
      .slice(0, 5);

    const recentGradesRows = recentGrades.length
      ? recentGrades
          .map((cal) => {
            const mat = EduCRUD.findById(matriculas, cal.matriculaId);
            const ap = mat ? EduCRUD.findById(aprendices, mat.aprendizId) : null;
            const cur = mat ? EduCRUD.findById(cursos, mat.cursoId) : null;
            return `
              <tr>
                <td>
                  <span class="cell-primary">${escapeHtml(ap ? EduCRUD.formatAprendizName(ap) : "Sin aprendiz")}</span>
                  <span class="cell-secondary">${escapeHtml(cur ? cur.nombre : "Sin curso")}</span>
                </td>
                <td>${renderGradePill(cal.nota)}</td>
                <td><span class="cell-truncate" style="display:inline-block" title="${escapeHtml(cal.observacion || "")}">${escapeHtml(cal.observacion || "")}</span></td>
                <td class="cell-mono">${escapeHtml(cal.fecha || "—")}</td>
              </tr>
            `;
          })
          .join("")
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:24px">Sin calificaciones registradas</td></tr>`;

    // Matrículas recientes
    const recentEnrollments = [...matriculas]
      .sort((a, b) => String(b.fechaMatricula || "").localeCompare(String(a.fechaMatricula || "")))
      .slice(0, 5);

    const recentEnrollmentsRows = recentEnrollments.length
      ? recentEnrollments
          .map((mat) => {
            const ap = EduCRUD.findById(aprendices, mat.aprendizId);
            const cur = EduCRUD.findById(cursos, mat.cursoId);
            return `
              <tr>
                <td>
                  <span class="cell-primary">${escapeHtml(ap ? EduCRUD.formatAprendizName(ap) : "Sin aprendiz")}</span>
                  <span class="cell-secondary">${escapeHtml(cur ? cur.nombre : "Sin curso")}</span>
                </td>
                <td class="cell-mono">${escapeHtml(mat.fechaMatricula || "—")}</td>
                <td>${renderStatusBadge(mat.estado)}</td>
              </tr>
            `;
          })
          .join("")
      : `<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:24px">Sin matrículas registradas</td></tr>`;

    const httpLogsRows = httpLogs.length
      ? httpLogs
          .slice(0, 6)
          .map(
            (entry) => `
              <tr>
                <td>${renderOperationBadge(entry.operacion)}</td>
                <td><span class="badge badge-neutral">${escapeHtml(formatModuleLabel(entry.modulo))}</span></td>
                <td>
                  <div class="log-endpoint-cell">
                    ${renderHttpMethodPill(entry.metodo)}
                    <code class="cell-mono">${escapeHtml(entry.endpoint)}</code>
                  </div>
                </td>
                <td>${renderHttpStatusBadge(entry.codigoHttp, entry.estadoHttp, entry.metodo)}</td>
                <td>
                  <span class="cell-primary">${escapeHtml(entry.titulo)}</span>
                  <span class="cell-secondary">${escapeHtml(entry.detalle)}</span>
                </td>
                <td class="cell-mono text-right">${escapeHtml(entry.hora)}${
                  entry.duracionMs !== null && entry.duracionMs !== undefined ? ` · ${escapeHtml(entry.duracionMs)} ms` : ""
                }</td>
              </tr>
            `
          )
          .join("")
      : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:20px">Aún no se han registrado operaciones en esta sesión.</td></tr>`;

    return `
      <section class="kpi-grid" aria-label="Indicadores principales">
        ${kpis
          .map(
            (kpi) => `
          <button class="kpi-card" data-nav-target="${escapeHtml(kpi.key)}" type="button">
            <div class="kpi-top">
              <span class="kpi-label">${escapeHtml(kpi.label)}</span>
              <span class="kpi-icon ${kpi.accent}" aria-hidden="true">${EduCRUD.ICONS[kpi.key] || ""}</span>
            </div>
            <div class="kpi-value">${escapeHtml(kpi.value)}</div>
            <div class="kpi-meta">${escapeHtml(kpi.meta)}</div>
          </button>
        `
          )
          .join("")}
      </section>

      <section class="dashboard-grid">
        <article class="panel-card span-12">
          <div class="panel-header panel-header-wrap">
            <div>
              <h2 class="panel-title">Logs automáticos de actividad y respuestas HTTP</h2>
              <p class="panel-subtitle">Auditoría automática en tiempo real de todas las operaciones del CRUD (200 OK, 201 Created, 404 Not Found)</p>
            </div>
            <div class="panel-actions">
              <button class="btn btn-warning-outline btn-sm" data-quick-404="true" type="button">
                ${EduCRUD.ICONS.shieldAlert}
                <span>Simular 404 rápido</span>
              </button>
              <button class="btn btn-secondary btn-sm" data-open-error-test="true" type="button">
                ${EduCRUD.ICONS.activity}
                <span>Prueba controlada</span>
              </button>
              <button class="btn btn-primary btn-sm" data-nav-target="logs" type="button">
                ${EduCRUD.ICONS.history}
                <span>Ver historial (${httpLogs.length})</span>
              </button>
            </div>
          </div>
          <div class="panel-body no-pad">
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Operación</th>
                    <th>Módulo</th>
                    <th>Método / Endpoint</th>
                    <th>Código HTTP</th>
                    <th>Detalle de la actividad</th>
                    <th class="text-right">Hora / Tiempo</th>
                  </tr>
                </thead>
                <tbody>${httpLogsRows}</tbody>
              </table>
            </div>
          </div>
        </article>

        <article class="panel-card span-7">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Matrículas por curso</h2>
              <p class="panel-subtitle">Distribución actual de aprendices inscritos</p>
            </div>
            <button class="btn btn-secondary btn-sm" data-nav-target="cursos" type="button">Ver cursos</button>
          </div>
          <div class="panel-body">
            <div class="bar-list">${cursosBarsHtml}</div>
          </div>
        </article>

        <article class="panel-card span-5">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Acciones rápidas</h2>
              <p class="panel-subtitle">Crea registros directamente en message.json</p>
            </div>
          </div>
          <div class="panel-body">
            <div class="quick-actions-grid">
              ${EduCRUD.ENTITIES.map(
                (e) => `
                <button class="quick-action-btn" data-quick-create="${escapeHtml(e.key)}" type="button">
                  ${EduCRUD.ICONS.plus}
                  <span>Nuevo ${escapeHtml(e.singular)}</span>
                </button>
              `
              ).join("")}
            </div>
            <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-color)">
              <div class="bar-list">
                <div class="bar-item">
                  <div class="bar-item-header">
                    <span class="bar-item-name">Excelente (≥ 4.0)</span>
                    <span class="bar-item-meta">${excelentes} (${Math.round((excelentes / totalCal) * 100)}%)</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill" style="width:${Math.round((excelentes / totalCal) * 100)}%"></div></div>
                </div>
                <div class="bar-item">
                  <div class="bar-item-header">
                    <span class="bar-item-name">Aprobado (3.0 – 3.9)</span>
                    <span class="bar-item-meta">${aprobados} (${Math.round((aprobados / totalCal) * 100)}%)</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill info" style="width:${Math.round((aprobados / totalCal) * 100)}%"></div></div>
                </div>
                <div class="bar-item">
                  <div class="bar-item-header">
                    <span class="bar-item-name">Refuerzo (&lt; 3.0)</span>
                    <span class="bar-item-meta">${refuerzo} (${Math.round((refuerzo / totalCal) * 100)}%)</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill danger" style="width:${Math.round((refuerzo / totalCal) * 100)}%"></div></div>
                </div>
              </div>
            </div>
          </div>
        </article>

        <article class="panel-card span-7">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Últimas calificaciones</h2>
              <p class="panel-subtitle">Evaluaciones recientes por aprendiz y curso</p>
            </div>
            <button class="btn btn-secondary btn-sm" data-nav-target="calificaciones" type="button">Gestionar</button>
          </div>
          <div class="panel-body no-pad">
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Aprendiz / Curso</th>
                    <th>Nota</th>
                    <th>Observación</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>${recentGradesRows}</tbody>
              </table>
            </div>
          </div>
        </article>

        <article class="panel-card span-5">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Matrículas recientes</h2>
              <p class="panel-subtitle">Inscripciones registradas</p>
            </div>
            <button class="btn btn-secondary btn-sm" data-nav-target="matriculas" type="button">Gestionar</button>
          </div>
          <div class="panel-body no-pad">
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Aprendiz / Curso</th>
                    <th>Fecha</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>${recentEnrollmentsRows}</tbody>
              </table>
            </div>
          </div>
        </article>
      </section>
    `;
  }

  function renderCrudShell(entity, state) {
    const filterOptions = entity.statusFilter
      ? `
        <select id="crud-status-filter" class="filter-select" aria-label="Filtrar por estado">
          <option value="all">Todos los estados</option>
          ${entity.statusFilter.options
            .map(
              (opt) =>
                `<option value="${escapeHtml(opt.value)}" ${
                  state.statusFilter === opt.value ? "selected" : ""
                }>${escapeHtml(opt.label)}</option>`
            )
            .join("")}
        </select>
      `
      : "";

    return `
      <section class="crud-card">
        <div class="crud-toolbar">
          <div class="toolbar-filters">
            <form id="crud-search-form" class="search-form" novalidate>
              <div class="search-box">
                ${EduCRUD.ICONS.search}
                <input
                  id="crud-search-input"
                  type="text"
                  class="search-input"
                  placeholder="Buscar por ID o término en ${escapeHtml(entity.label.toLowerCase())}..."
                  value="${escapeHtml(state.searchQuery)}"
                  autocomplete="off"
                />
                <button
                  id="crud-search-clear"
                  type="button"
                  class="search-clear ${state.searchQuery ? "" : "hidden"}"
                  aria-label="Limpiar búsqueda"
                >&times;</button>
              </div>
              <button id="crud-search-submit" type="submit" class="btn btn-secondary btn-sm" title="Consultar en el servidor">
                ${EduCRUD.ICONS.search}
                <span>Buscar</span>
              </button>
            </form>
            ${filterOptions}
          </div>

          <div class="toolbar-right">
            <span id="crud-results-pill" class="results-pill">0 registros</span>
            <button id="btn-export-json" class="btn btn-secondary btn-sm" type="button" title="Descargar registros actuales en JSON">
              ${EduCRUD.ICONS.download}
              <span>Exportar JSON</span>
            </button>
          </div>
        </div>

        <div id="crud-table-region"></div>
      </section>
    `;
  }

  function renderCrudTable(entity, rows, db, sortState, searchContext = {}) {
    if (!rows.length) {
      const activeQuery = String(searchContext.query || "").trim();
      const activeFilter = searchContext.statusFilter && searchContext.statusFilter !== "all" ? searchContext.statusFilter : "";
      const hasCriteria = Boolean(activeQuery || activeFilter);

      if (hasCriteria) {
        const searchedTerm = activeQuery || activeFilter;
        const endpointPath =
          searchContext.httpPath ||
          `/${entity.key}/${encodeURIComponent(searchedTerm)}`;

        return `
          <div class="empty-state empty-state-404" role="alert">
            <div class="empty-state-404-badges">
              ${renderHttpStatusBadge(404, "404 Not Found", "GET")}
              ${renderHttpMethodPill("GET")}
              <code class="cell-mono">${escapeHtml(endpointPath)}</code>
            </div>
            <div class="empty-state-icon empty-state-icon-404">${EduCRUD.ICONS.alertTriangle}</div>
            <h3>Recurso no encontrado (404 Not Found)</h3>
            <p>
              No se encontraron coincidencias para <strong>"${escapeHtml(searchedTerm)}"</strong> en ${escapeHtml(
          entity.label
        )}. La aplicación capturó el código <strong>404 Not Found</strong> de forma amigable sin bloquearse.
            </p>
            <div class="empty-state-actions">
              <button class="btn btn-secondary btn-sm" data-clear-search="true" type="button">
                <span>Limpiar búsqueda</span>
              </button>
              <button class="btn btn-primary btn-sm" data-empty-create="${escapeHtml(entity.key)}" type="button">
                ${EduCRUD.ICONS.plus}
                <span>Crear ${escapeHtml(entity.singular)}</span>
              </button>
            </div>
          </div>
        `;
      }

      return `
        <div class="empty-state">
          <div class="empty-state-icon">${EduCRUD.ICONS.inbox}</div>
          <h3>No se encontraron registros</h3>
          <p>Todavía no hay registros guardados en ${escapeHtml(entity.label.toLowerCase())}.</p>
          <button class="btn btn-primary btn-sm" data-empty-create="${escapeHtml(entity.key)}" type="button">
            ${EduCRUD.ICONS.plus}
            <span>Crear ${escapeHtml(entity.singular)}</span>
          </button>
        </div>
      `;
    }

    const headersHtml = entity.columns
      .map((col) => {
        const isSorted = sortState.key === col.key;
        const indicator = isSorted ? (sortState.dir === "asc" ? "▲" : "▼") : "⇅";
        return `
          <th class="${col.sortable ? "sortable" : ""} ${isSorted ? "sorted" : ""}" data-sort-key="${
          col.sortable ? escapeHtml(col.key) : ""
        }">
            ${escapeHtml(col.label)}
            ${col.sortable ? `<span class="sort-indicator">${indicator}</span>` : ""}
          </th>
        `;
      })
      .join("");

    const rowsHtml = rows
      .map((item) => {
        const cells = entity.columns
          .map((col) => `<td>${renderCell(col, item, db)}</td>`)
          .join("");

        return `
          <tr>
            ${cells}
            <td class="text-right">
              <div class="actions-cell">
                <button class="icon-btn action-view" data-action="view" data-id="${escapeHtml(item.id)}" type="button" title="Ver detalle" aria-label="Ver detalle">
                  ${EduCRUD.ICONS.eye}
                </button>
                <button class="icon-btn action-edit" data-action="edit" data-id="${escapeHtml(item.id)}" type="button" title="Editar" aria-label="Editar">
                  ${EduCRUD.ICONS.edit}
                </button>
                <button class="icon-btn action-delete" data-action="delete" data-id="${escapeHtml(item.id)}" type="button" title="Eliminar" aria-label="Eliminar">
                  ${EduCRUD.ICONS.trash}
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");

    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              ${headersHtml}
              <th class="text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderFormFields(entity, item, db) {
    return entity.fields
      .map((field) => {
        const fullClass = field.fullWidth ? "full-width" : "";
        const reqMark = field.required ? '<span class="req">*</span>' : "";
        const idAttr = `field-${entity.key}-${field.key}`;

        let currentVal;
        if (item && item[field.key] !== undefined && item[field.key] !== null) {
          currentVal = item[field.key];
        } else if (field.defaultToday) {
          currentVal = getTodayISO();
        } else if (field.defaultValue !== undefined) {
          currentVal = field.defaultValue;
        } else {
          currentVal = "";
        }

        if (field.type === "boolean") {
          const checked = currentVal === true || currentVal === "true";
          const trueLbl = field.trueLabel || "Activo";
          const falseLbl = field.falseLabel || "Inactivo";
          return `
            <div class="form-group ${fullClass}">
              <span class="form-label">${escapeHtml(field.label)}</span>
              <div class="switch-row">
                <span class="switch-text" data-switch-label="${escapeHtml(field.key)}">${escapeHtml(
            checked ? trueLbl : falseLbl
          )}</span>
                <label class="switch">
                  <input
                    id="${escapeHtml(idAttr)}"
                    name="${escapeHtml(field.key)}"
                    type="checkbox"
                    data-true-label="${escapeHtml(trueLbl)}"
                    data-false-label="${escapeHtml(falseLbl)}"
                    ${checked ? "checked" : ""}
                  />
                  <span class="switch-slider"></span>
                </label>
              </div>
            </div>
          `;
        }

        if (field.type === "select") {
          const options = (field.options || [])
            .map(
              (opt) =>
                `<option value="${escapeHtml(opt)}" ${
                  String(currentVal) === String(opt) ? "selected" : ""
                }>${escapeHtml(opt)}</option>`
            )
            .join("");

          return `
            <div class="form-group ${fullClass}">
              <label for="${escapeHtml(idAttr)}" class="form-label">${escapeHtml(field.label)}${reqMark}</label>
              <select id="${escapeHtml(idAttr)}" name="${escapeHtml(field.key)}" class="form-select" ${
            field.required ? "required" : ""
          }>
                ${options}
              </select>
            </div>
          `;
        }

        if (field.type === "relation") {
          const relatedList = db[field.relation.resource] || [];
          const options = relatedList
            .map((relItem) => {
              const selected = String(currentVal) === String(relItem.id) ? "selected" : "";
              return `<option value="${escapeHtml(relItem.id)}" ${selected}>${escapeHtml(
                field.relation.labelFn(relItem, db)
              )}</option>`;
            })
            .join("");

          const emptyHint = !relatedList.length
            ? `<span class="form-hint">No hay registros disponibles en ${escapeHtml(field.relation.resource)}. Crea uno primero.</span>`
            : "";

          return `
            <div class="form-group ${fullClass}">
              <label for="${escapeHtml(idAttr)}" class="form-label">${escapeHtml(field.label)}${reqMark}</label>
              <select id="${escapeHtml(idAttr)}" name="${escapeHtml(field.key)}" class="form-select" ${
            field.required ? "required" : ""
          }>
                <option value="">— Selecciona una opción —</option>
                ${options}
              </select>
              ${emptyHint}
            </div>
          `;
        }

        if (field.type === "textarea") {
          return `
            <div class="form-group ${fullClass}">
              <label for="${escapeHtml(idAttr)}" class="form-label">${escapeHtml(field.label)}${reqMark}</label>
              <textarea
                id="${escapeHtml(idAttr)}"
                name="${escapeHtml(field.key)}"
                class="form-textarea"
                placeholder="${escapeHtml(field.placeholder || "")}"
                ${field.required ? "required" : ""}
              >${escapeHtml(currentVal)}</textarea>
            </div>
          `;
        }

        const extraAttrs = [
          field.min !== undefined ? `min="${field.min}"` : "",
          field.max !== undefined ? `max="${field.max}"` : "",
          field.step !== undefined ? `step="${field.step}"` : "",
          field.placeholder ? `placeholder="${escapeHtml(field.placeholder)}"` : "",
          field.required ? "required" : "",
        ]
          .filter(Boolean)
          .join(" ");

        return `
          <div class="form-group ${fullClass}">
            <label for="${escapeHtml(idAttr)}" class="form-label">${escapeHtml(field.label)}${reqMark}</label>
            <input
              id="${escapeHtml(idAttr)}"
              name="${escapeHtml(field.key)}"
              type="${escapeHtml(field.type || "text")}"
              class="form-input"
              value="${escapeHtml(currentVal)}"
              ${extraAttrs}
            />
          </div>
        `;
      })
      .join("");
  }

  function renderDetailModalBody(entity, item, db) {
    const items = [
      `<div class="detail-item"><span class="detail-label">ID</span><span class="detail-value cell-mono">#${escapeHtml(
        item.id
      )}</span></div>`,
    ];

    entity.fields.forEach((field) => {
      const raw = item[field.key];
      let rendered;
      if (field.type === "boolean") {
        rendered = renderBooleanBadge(raw, field.trueLabel, field.falseLabel);
      } else if (field.key === "estado" && field.type === "select") {
        rendered = renderStatusBadge(raw);
      } else if (field.key === "nota") {
        rendered = renderGradePill(raw);
      } else if (field.type === "relation") {
        const rel = EduCRUD.findById(db[field.relation.resource], raw);
        rendered = rel ? escapeHtml(field.relation.labelFn(rel, db)) : '<span class="cell-secondary">No asignado</span>';
      } else {
        rendered = escapeHtml(raw ?? "—");
      }

      const fullClass = field.fullWidth ? "full-width" : "";
      items.push(`
        <div class="detail-item ${fullClass}">
          <span class="detail-label">${escapeHtml(field.label)}</span>
          <span class="detail-value">${rendered}</span>
        </div>
      `);
    });

    return `<div class="detail-list">${items.join("")}</div>`;
  }

  function renderActivityLogsShell(logs, filters) {
    const total = logs.length;
    const lecturas = logs.filter((l) => l.operacion === "CONSULTAR" || l.operacion === "BUSCAR").length;
    const escrituras = logs.filter(
      (l) => l.operacion === "CREAR" || l.operacion === "ACTUALIZAR" || l.operacion === "ELIMINAR"
    ).length;
    const errores = logs.filter((l) => l.operacion === "ERROR_404" || l.operacion === "ERROR").length;
    const persistedCount = logs.filter((l) => l.persistidoServidor).length;

    const moduleOptions = [
      `<option value="all" ${filters.module === "all" ? "selected" : ""}>Todos los módulos</option>`,
      `<option value="sistema" ${filters.module === "sistema" ? "selected" : ""}>Sistema</option>`,
      ...EduCRUD.ENTITIES.map(
        (e) =>
          `<option value="${escapeHtml(e.key)}" ${filters.module === e.key ? "selected" : ""}>${escapeHtml(
            e.label
          )}</option>`
      ),
    ].join("");

    return `
      <section class="kpi-grid logs-kpi-grid" aria-label="Resumen de logs de actividad">
        <div class="kpi-card kpi-static">
          <div class="kpi-top">
            <span class="kpi-label">Total de eventos</span>
            <span class="kpi-icon blue" aria-hidden="true">${EduCRUD.ICONS.history}</span>
          </div>
          <div class="kpi-value" id="logs-kpi-total">${total}</div>
          <div class="kpi-meta" id="logs-kpi-persisted">${persistedCount} guardado(s) en servidor</div>
        </div>
        <div class="kpi-card kpi-static">
          <div class="kpi-top">
            <span class="kpi-label">Consultas y búsquedas</span>
            <span class="kpi-icon teal" aria-hidden="true">${EduCRUD.ICONS.search}</span>
          </div>
          <div class="kpi-value" id="logs-kpi-reads">${lecturas}</div>
          <div class="kpi-meta">Operaciones GET y filtros</div>
        </div>
        <div class="kpi-card kpi-static">
          <div class="kpi-top">
            <span class="kpi-label">Escrituras CRUD</span>
            <span class="kpi-icon emerald" aria-hidden="true">${EduCRUD.ICONS.edit}</span>
          </div>
          <div class="kpi-value" id="logs-kpi-writes">${escrituras}</div>
          <div class="kpi-meta">Crear, actualizar y eliminar</div>
        </div>
        <div class="kpi-card kpi-static">
          <div class="kpi-top">
            <span class="kpi-label">Errores capturados</span>
            <span class="kpi-icon warning" aria-hidden="true">${EduCRUD.ICONS.alertTriangle}</span>
          </div>
          <div class="kpi-value" id="logs-kpi-errors">${errores}</div>
          <div class="kpi-meta">404 Not Found y fallos HTTP</div>
        </div>
      </section>

      <section class="crud-card">
        <div class="crud-toolbar">
          <div class="toolbar-filters">
            <div class="search-box">
              ${EduCRUD.ICONS.search}
              <input
                id="logs-search-input"
                type="text"
                class="search-input"
                placeholder="Buscar en logs por detalle, endpoint, ID o código..."
                value="${escapeHtml(filters.query)}"
                autocomplete="off"
              />
              <button
                id="logs-search-clear"
                type="button"
                class="search-clear ${filters.query ? "" : "hidden"}"
                aria-label="Limpiar búsqueda de logs"
              >&times;</button>
            </div>

            <select id="logs-op-filter" class="filter-select" aria-label="Filtrar por operación">
              <option value="all" ${filters.operation === "all" ? "selected" : ""}>Todas las operaciones</option>
              <option value="CREAR" ${filters.operation === "CREAR" ? "selected" : ""}>Crear (POST)</option>
              <option value="CONSULTAR" ${filters.operation === "CONSULTAR" ? "selected" : ""}>Consultar (GET)</option>
              <option value="BUSCAR" ${filters.operation === "BUSCAR" ? "selected" : ""}>Buscar</option>
              <option value="ACTUALIZAR" ${filters.operation === "ACTUALIZAR" ? "selected" : ""}>Actualizar (PATCH)</option>
              <option value="ELIMINAR" ${filters.operation === "ELIMINAR" ? "selected" : ""}>Eliminar (DELETE)</option>
              <option value="ERROR_404" ${filters.operation === "ERROR_404" ? "selected" : ""}>Error 404</option>
              <option value="ERROR" ${filters.operation === "ERROR" ? "selected" : ""}>Otros errores</option>
              <option value="EXPORTAR" ${filters.operation === "EXPORTAR" ? "selected" : ""}>Exportar</option>
              <option value="CONFIGURACION" ${filters.operation === "CONFIGURACION" ? "selected" : ""}>Configuración</option>
            </select>

            <select id="logs-module-filter" class="filter-select" aria-label="Filtrar por módulo">
              ${moduleOptions}
            </select>

            <select id="logs-status-filter" class="filter-select" aria-label="Filtrar por código HTTP">
              <option value="all" ${filters.status === "all" ? "selected" : ""}>Todos los códigos</option>
              <option value="200" ${filters.status === "200" ? "selected" : ""}>200 OK</option>
              <option value="201" ${filters.status === "201" ? "selected" : ""}>201 Created</option>
              <option value="404" ${filters.status === "404" ? "selected" : ""}>404 Not Found</option>
              <option value="error" ${filters.status === "error" ? "selected" : ""}>Errores / Sin conexión</option>
              <option value="local" ${filters.status === "local" ? "selected" : ""}>Acciones locales</option>
            </select>
          </div>

          <div class="toolbar-right">
            <span id="logs-results-pill" class="results-pill">0 eventos</span>
            <button id="btn-export-logs-csv" class="btn btn-secondary btn-sm" type="button" title="Descargar logs en CSV">
              ${EduCRUD.ICONS.download}
              <span>CSV</span>
            </button>
            <button id="btn-export-logs-json" class="btn btn-secondary btn-sm" type="button" title="Descargar logs en JSON">
              ${EduCRUD.ICONS.download}
              <span>JSON</span>
            </button>
            <button id="btn-clear-logs" class="btn btn-danger-outline btn-sm" type="button" title="Limpiar historial de logs">
              ${EduCRUD.ICONS.trash}
              <span>Limpiar</span>
            </button>
          </div>
        </div>

        <div id="logs-table-region"></div>
      </section>
    `;
  }

  function renderActivityLogsTable(rows) {
    if (!rows.length) {
      return `
        <div class="empty-state">
          <div class="empty-state-icon">${EduCRUD.ICONS.history}</div>
          <h3>Sin registros de actividad</h3>
          <p>No hay logs que coincidan con los filtros seleccionados. Todas las operaciones del CRUD se registran automáticamente aquí.</p>
        </div>
      `;
    }

    const rowsHtml = rows
      .map((entry) => {
        const recordBadge =
          entry.registroId !== null && entry.registroId !== undefined && entry.registroId !== ""
            ? `<span class="log-record-tag">ID #${escapeHtml(entry.registroId)}</span>`
            : "";
        const syncTag = entry.persistidoServidor
          ? `<span class="log-sync-dot synced" title="Guardado en json-server (/logs)"></span>`
          : `<span class="log-sync-dot local" title="Guardado localmente en el navegador"></span>`;

        return `
          <tr>
            <td class="cell-mono log-time-cell">
              <div class="log-time-row">${syncTag}<span>${escapeHtml(entry.fecha || "")}</span></div>
              <span class="cell-secondary">${escapeHtml(entry.hora || "")}${
                entry.duracionMs !== null && entry.duracionMs !== undefined ? ` · ${escapeHtml(entry.duracionMs)} ms` : ""
              }</span>
            </td>
            <td>${renderOperationBadge(entry.operacion)}</td>
            <td><span class="badge badge-neutral">${escapeHtml(formatModuleLabel(entry.modulo))}</span></td>
            <td>
              <div class="log-endpoint-cell">
                ${renderHttpMethodPill(entry.metodo)}
                <code class="cell-mono">${escapeHtml(entry.endpoint || "—")}</code>
              </div>
            </td>
            <td>${renderHttpStatusBadge(entry.codigoHttp, entry.estadoHttp, entry.metodo)}</td>
            <td>
              <div class="log-detail-head">
                <span class="cell-primary">${escapeHtml(entry.titulo || "")}</span>
                ${recordBadge}
              </div>
              <span class="cell-secondary">${escapeHtml(entry.detalle || "")}</span>
            </td>
          </tr>
        `;
      })
      .join("");

    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Fecha y hora</th>
              <th>Operación</th>
              <th>Módulo</th>
              <th>Método / Endpoint</th>
              <th>Código HTTP</th>
              <th>Detalle de la operación</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderErrorTestResult(result) {
    if (!result) return "";

    if (result.status === 404) {
      return `
        <div class="test-alert test-alert-404">
          <div class="test-alert-header">
            <div class="test-alert-badges">
              ${renderHttpStatusBadge(404, result.statusLabel, result.method)}
              ${renderHttpMethodPill(result.method)}
              <code class="cell-mono">${escapeHtml(result.path)}</code>
            </div>
            <span class="cell-mono">${escapeHtml(result.durationMs)} ms</span>
          </div>
          <h3 class="test-alert-title">Alerta amigable: Recurso no encontrado (404 Not Found)</h3>
          <p class="test-alert-desc">${escapeHtml(result.friendlyMessage)}</p>
          <div class="test-alert-status-ok">
            ${EduCRUD.ICONS.checkCircle}
            <span>Error capturado de forma controlada — la aplicación continúa operativa y sin bloqueos.</span>
          </div>
        </div>
      `;
    }

    if (result.ok) {
      const previewJson = JSON.stringify(result.data, null, 2);
      return `
        <div class="test-alert test-alert-ok">
          <div class="test-alert-header">
            <div class="test-alert-badges">
              ${renderHttpStatusBadge(result.status, result.statusLabel, result.method)}
              ${renderHttpMethodPill(result.method)}
              <code class="cell-mono">${escapeHtml(result.path)}</code>
            </div>
            <span class="cell-mono">${escapeHtml(result.durationMs)} ms</span>
          </div>
          <h3 class="test-alert-title">Respuesta exitosa del servidor (${escapeHtml(result.statusLabel)})</h3>
          <p class="test-alert-desc">${escapeHtml(result.friendlyMessage)}</p>
          <pre class="test-alert-code">${escapeHtml(previewJson)}</pre>
        </div>
      `;
    }

    return `
      <div class="test-alert test-alert-error">
        <div class="test-alert-header">
          <div class="test-alert-badges">
            ${renderHttpStatusBadge(result.status, result.statusLabel, result.method)}
            ${renderHttpMethodPill(result.method)}
            <code class="cell-mono">${escapeHtml(result.path)}</code>
          </div>
          <span class="cell-mono">${escapeHtml(result.durationMs)} ms</span>
        </div>
        <h3 class="test-alert-title">Error capturado (${escapeHtml(result.statusLabel)})</h3>
        <p class="test-alert-desc">${escapeHtml(result.friendlyMessage)}</p>
        <div class="test-alert-status-ok">
          ${EduCRUD.ICONS.checkCircle}
          <span>Excepción manejada sin bloquear la interfaz.</span>
        </div>
      </div>
    `;
  }

  function showToast(message, type = "success", httpMeta = null) {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;

    const statusBadgeHtml =
      httpMeta && httpMeta.statusLabel
        ? `<div class="toast-meta">${renderHttpStatusBadge(
            httpMeta.status,
            httpMeta.statusLabel,
            httpMeta.method
          )}${httpMeta.path ? `<code class="toast-path">${escapeHtml(httpMeta.method || "")} ${escapeHtml(httpMeta.path)}</code>` : ""}</div>`
        : "";

    toast.innerHTML = `
      <div class="toast-content">
        ${statusBadgeHtml}
        <span class="toast-message">${escapeHtml(message)}</span>
      </div>
    `;
    container.appendChild(toast);

    const duration = type === "warning" || type === "error" ? 4500 : 3500;
    global.setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
      toast.style.transition = "180ms ease";
      global.setTimeout(() => toast.remove(), 200);
    }, duration);
  }

  EduCRUD.ui = {
    escapeHtml,
    getHttpBadgeClass,
    renderHttpStatusBadge,
    renderHttpMethodPill,
    renderOperationBadge,
    renderSidebarModules,
    renderLoadingState,
    renderDashboard,
    renderCrudShell,
    renderCrudTable,
    renderActivityLogsShell,
    renderActivityLogsTable,
    renderFormFields,
    renderDetailModalBody,
    renderErrorTestResult,
    showToast,
  };
})(window);
