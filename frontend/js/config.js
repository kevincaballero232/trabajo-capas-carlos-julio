(function (global) {
  "use strict";

  const EduCRUD = (global.EduCRUD = global.EduCRUD || {});

  EduCRUD.DEFAULT_API_URL = "http://localhost:3000";
  EduCRUD.STORAGE_API_KEY = "educrud_api_url";
  EduCRUD.STORAGE_LOGS_KEY = "educrud_activity_logs";
  EduCRUD.MAX_ACTIVITY_LOGS = 200;

  /**
   * Utilidad para encontrar un registro relacionado comparando IDs como texto
   * (compatible con IDs numéricos en message.json e IDs hex generados por json-server v1).
   */
  function findById(list, id) {
    if (id === null || id === undefined || id === "") return null;
    const target = String(id);
    return (list || []).find((item) => String(item.id) === target) || null;
  }

  EduCRUD.findById = findById;

  /**
   * Íconos SVG inline reutilizables
   */
  EduCRUD.ICONS = {
    programas:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    aprendices:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    instructores:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/><path d="M16 3l2 2 4-4"/></svg>',
    cursos:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    matriculas:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>',
    calificaciones:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    search:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    eye:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    edit:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    trash:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    plus:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    download:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    inbox:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
    checkCircle:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    infoCircle:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    alertTriangle:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    xCircle:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    activity:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
    shieldAlert:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    history:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  };

  /**
   * Helpers de etiquetas legibles para relaciones
   */
  EduCRUD.formatAprendizName = function (aprendiz) {
    if (!aprendiz) return "Sin aprendiz";
    return `${aprendiz.nombres || ""} ${aprendiz.apellidos || ""}`.trim() || `Aprendiz #${aprendiz.id}`;
  };

  EduCRUD.formatInstructorName = function (instructor) {
    if (!instructor) return "Sin instructor";
    return `${instructor.nombres || ""} ${instructor.apellidos || ""}`.trim() || `Instructor #${instructor.id}`;
  };

  EduCRUD.formatMatriculaLabel = function (matricula, db) {
    if (!matricula) return "Matrícula no encontrada";
    const aprendiz = findById(db.aprendices, matricula.aprendizId);
    const curso = findById(db.cursos, matricula.cursoId);
    const nombreAprendiz = aprendiz ? EduCRUD.formatAprendizName(aprendiz) : `Aprendiz #${matricula.aprendizId ?? "?"}`;
    const nombreCurso = curso ? curso.nombre : `Curso #${matricula.cursoId ?? "?"}`;
    return `#${matricula.id} · ${nombreAprendiz} — ${nombreCurso}`;
  };

  /**
   * Configuración declarativa de las 6 colecciones de message.json
   */
  EduCRUD.ENTITIES = [
    {
      key: "programas",
      label: "Programas",
      singular: "Programa",
      description: "Programas de formación técnica y tecnológica",
      accent: "emerald",
      statusFilter: {
        field: "estado",
        type: "boolean",
        options: [
          { value: "true", label: "Activos" },
          { value: "false", label: "Inactivos" },
        ],
      },
      recordTitle: (item) => `${item.codigo ? item.codigo + " — " : ""}${item.nombre || ""}`,
      fields: [
        {
          key: "codigo",
          label: "Código",
          type: "text",
          required: true,
          placeholder: "Ej: ADSO",
        },
        {
          key: "nivel",
          label: "Nivel",
          type: "select",
          required: true,
          options: ["Tecnólogo", "Técnico", "Especialización", "Complementario"],
          defaultValue: "Tecnólogo",
        },
        {
          key: "nombre",
          label: "Nombre del programa",
          type: "text",
          required: true,
          fullWidth: true,
          placeholder: "Ej: Análisis y Desarrollo de Software",
        },
        {
          key: "duracion",
          label: "Duración (meses)",
          type: "number",
          required: true,
          min: 1,
          max: 120,
          step: 1,
          placeholder: "24",
          defaultValue: 24,
        },
        {
          key: "estado",
          label: "Estado",
          type: "boolean",
          trueLabel: "Activo",
          falseLabel: "Inactivo",
          defaultValue: true,
        },
      ],
      columns: [
        { key: "id", label: "ID", sortable: true, format: "id" },
        { key: "codigo", label: "Código", sortable: true, format: "mono" },
        { key: "nombre", label: "Programa", sortable: true, format: "primary" },
        { key: "nivel", label: "Nivel", sortable: true, format: "badge-neutral" },
        {
          key: "duracion",
          label: "Duración",
          sortable: true,
          renderText: (item) => `${item.duracion ?? 0} meses`,
        },
        { key: "estado", label: "Estado", sortable: true, format: "boolean" },
      ],
    },
    {
      key: "aprendices",
      label: "Aprendices",
      singular: "Aprendiz",
      description: "Directorio de estudiantes y datos de contacto",
      accent: "blue",
      statusFilter: {
        field: "estado",
        type: "string",
        options: [
          { value: "Activo", label: "Activo" },
          { value: "Inactivo", label: "Inactivo" },
        ],
      },
      recordTitle: (item) => EduCRUD.formatAprendizName(item),
      dependents: [{ resource: "matriculas", fk: "aprendizId", label: "matrícula(s)" }],
      fields: [
        {
          key: "documento",
          label: "Documento",
          type: "text",
          required: true,
          placeholder: "Ej: 1001234567",
        },
        {
          key: "estado",
          label: "Estado",
          type: "select",
          required: true,
          options: ["Activo", "Inactivo"],
          defaultValue: "Activo",
        },
        {
          key: "nombres",
          label: "Nombres",
          type: "text",
          required: true,
          placeholder: "Ej: Juan David",
        },
        {
          key: "apellidos",
          label: "Apellidos",
          type: "text",
          required: true,
          placeholder: "Ej: Pérez López",
        },
        {
          key: "correo",
          label: "Correo electrónico",
          type: "email",
          required: true,
          placeholder: "correo@example.com",
        },
        {
          key: "telefono",
          label: "Teléfono",
          type: "tel",
          required: true,
          placeholder: "Ej: 3001234567",
        },
        {
          key: "fechaNacimiento",
          label: "Fecha de nacimiento",
          type: "date",
          required: true,
        },
        {
          key: "ciudad",
          label: "Ciudad",
          type: "text",
          required: true,
          placeholder: "Ej: Neiva",
        },
      ],
      columns: [
        { key: "documento", label: "Documento", sortable: true, format: "mono" },
        {
          key: "nombres",
          label: "Aprendiz",
          sortable: true,
          sortValue: (item) => EduCRUD.formatAprendizName(item),
          renderHtml: (item, _db, esc) =>
            `<span class="cell-primary">${esc(EduCRUD.formatAprendizName(item))}</span><span class="cell-secondary">${esc(item.correo || "")}</span>`,
        },
        { key: "telefono", label: "Teléfono", sortable: true },
        { key: "ciudad", label: "Ciudad", sortable: true },
        { key: "fechaNacimiento", label: "Nacimiento", sortable: true },
        { key: "estado", label: "Estado", sortable: true, format: "status" },
      ],
    },
    {
      key: "instructores",
      label: "Instructores",
      singular: "Instructor",
      description: "Docentes y especialistas asignados a cursos",
      accent: "purple",
      statusFilter: {
        field: "estado",
        type: "boolean",
        options: [
          { value: "true", label: "Activos" },
          { value: "false", label: "Inactivos" },
        ],
      },
      recordTitle: (item) => EduCRUD.formatInstructorName(item),
      dependents: [{ resource: "cursos", fk: "instructorId", label: "curso(s)" }],
      fields: [
        {
          key: "documento",
          label: "Documento",
          type: "text",
          required: true,
          placeholder: "Ej: 12345678",
        },
        {
          key: "especialidad",
          label: "Especialidad",
          type: "text",
          required: true,
          placeholder: "Ej: Desarrollo de Software",
        },
        {
          key: "nombres",
          label: "Nombres",
          type: "text",
          required: true,
          placeholder: "Ej: Carlos",
        },
        {
          key: "apellidos",
          label: "Apellidos",
          type: "text",
          required: true,
          placeholder: "Ej: Ramírez",
        },
        {
          key: "correo",
          label: "Correo electrónico",
          type: "email",
          required: true,
          fullWidth: true,
          placeholder: "instructor@example.com",
        },
        {
          key: "estado",
          label: "Estado",
          type: "boolean",
          trueLabel: "Activo",
          falseLabel: "Inactivo",
          defaultValue: true,
          fullWidth: true,
        },
      ],
      columns: [
        { key: "documento", label: "Documento", sortable: true, format: "mono" },
        {
          key: "nombres",
          label: "Instructor",
          sortable: true,
          sortValue: (item) => EduCRUD.formatInstructorName(item),
          renderHtml: (item, _db, esc) =>
            `<span class="cell-primary">${esc(EduCRUD.formatInstructorName(item))}</span><span class="cell-secondary">${esc(item.correo || "")}</span>`,
        },
        { key: "especialidad", label: "Especialidad", sortable: true },
        { key: "estado", label: "Estado", sortable: true, format: "boolean" },
      ],
    },
    {
      key: "cursos",
      label: "Cursos",
      singular: "Curso",
      description: "Catálogo de cursos, intensidad horaria e instructor",
      accent: "teal",
      statusFilter: {
        field: "estado",
        type: "string",
        options: [
          { value: "Disponible", label: "Disponible" },
          { value: "En curso", label: "En curso" },
          { value: "Finalizado", label: "Finalizado" },
          { value: "Inactivo", label: "Inactivo" },
        ],
      },
      recordTitle: (item) => item.nombre || `Curso #${item.id}`,
      dependents: [{ resource: "matriculas", fk: "cursoId", label: "matrícula(s)" }],
      fields: [
        {
          key: "nombre",
          label: "Nombre del curso",
          type: "text",
          required: true,
          fullWidth: true,
          placeholder: "Ej: Fundamentos de Java",
        },
        {
          key: "descripcion",
          label: "Descripción",
          type: "textarea",
          required: true,
          fullWidth: true,
          placeholder: "Describe los temas y objetivos del curso",
        },
        {
          key: "horas",
          label: "Intensidad (horas)",
          type: "number",
          required: true,
          min: 1,
          max: 2000,
          step: 1,
          placeholder: "60",
          defaultValue: 60,
        },
        {
          key: "estado",
          label: "Estado",
          type: "select",
          required: true,
          options: ["Disponible", "En curso", "Finalizado", "Inactivo"],
          defaultValue: "Disponible",
        },
        {
          key: "instructorId",
          label: "Instructor asignado",
          type: "relation",
          required: true,
          fullWidth: true,
          relation: {
            resource: "instructores",
            labelFn: (ins) => `${EduCRUD.formatInstructorName(ins)} (${ins.especialidad || "Sin especialidad"})`,
          },
        },
      ],
      columns: [
        { key: "id", label: "ID", sortable: true, format: "id" },
        {
          key: "nombre",
          label: "Curso",
          sortable: true,
          renderHtml: (item, _db, esc) =>
            `<span class="cell-primary">${esc(item.nombre || "")}</span><span class="cell-secondary cell-truncate" title="${esc(item.descripcion || "")}">${esc(item.descripcion || "")}</span>`,
        },
        {
          key: "horas",
          label: "Horas",
          sortable: true,
          renderText: (item) => `${item.horas ?? 0} h`,
        },
        {
          key: "instructorId",
          label: "Instructor",
          sortable: true,
          sortValue: (item, db) => {
            const ins = findById(db.instructores, item.instructorId);
            return ins ? EduCRUD.formatInstructorName(ins) : "";
          },
          renderText: (item, db) => {
            const ins = findById(db.instructores, item.instructorId);
            return ins ? EduCRUD.formatInstructorName(ins) : "No asignado";
          },
        },
        { key: "estado", label: "Estado", sortable: true, format: "status" },
      ],
    },
    {
      key: "matriculas",
      label: "Matrículas",
      singular: "Matrícula",
      description: "Inscripción de aprendices en cursos activos",
      accent: "amber",
      statusFilter: {
        field: "estado",
        type: "string",
        options: [
          { value: "Matriculado", label: "Matriculado" },
          { value: "Retirado", label: "Retirado" },
          { value: "Finalizado", label: "Finalizado" },
        ],
      },
      recordTitle: (item, db) => EduCRUD.formatMatriculaLabel(item, db),
      dependents: [{ resource: "calificaciones", fk: "matriculaId", label: "calificación(es)" }],
      fields: [
        {
          key: "aprendizId",
          label: "Aprendiz",
          type: "relation",
          required: true,
          fullWidth: true,
          relation: {
            resource: "aprendices",
            labelFn: (ap) => `${EduCRUD.formatAprendizName(ap)} — Doc: ${ap.documento || "N/A"}`,
          },
        },
        {
          key: "cursoId",
          label: "Curso",
          type: "relation",
          required: true,
          fullWidth: true,
          relation: {
            resource: "cursos",
            labelFn: (c) => `${c.nombre || "Curso"} (${c.horas ?? 0} h)`,
          },
        },
        {
          key: "fechaMatricula",
          label: "Fecha de matrícula",
          type: "date",
          required: true,
          defaultToday: true,
        },
        {
          key: "estado",
          label: "Estado",
          type: "select",
          required: true,
          options: ["Matriculado", "Retirado", "Finalizado"],
          defaultValue: "Matriculado",
        },
      ],
      columns: [
        { key: "id", label: "ID", sortable: true, format: "id" },
        {
          key: "aprendizId",
          label: "Aprendiz",
          sortable: true,
          sortValue: (item, db) => {
            const ap = findById(db.aprendices, item.aprendizId);
            return ap ? EduCRUD.formatAprendizName(ap) : "";
          },
          renderHtml: (item, db, esc) => {
            const ap = findById(db.aprendices, item.aprendizId);
            if (!ap) return `<span class="cell-secondary">No asignado</span>`;
            return `<span class="cell-primary">${esc(EduCRUD.formatAprendizName(ap))}</span><span class="cell-secondary">${esc(ap.documento || "")}</span>`;
          },
        },
        {
          key: "cursoId",
          label: "Curso",
          sortable: true,
          sortValue: (item, db) => {
            const c = findById(db.cursos, item.cursoId);
            return c ? c.nombre : "";
          },
          renderText: (item, db) => {
            const c = findById(db.cursos, item.cursoId);
            return c ? c.nombre : "Curso no disponible";
          },
        },
        { key: "fechaMatricula", label: "Fecha", sortable: true },
        { key: "estado", label: "Estado", sortable: true, format: "status" },
      ],
    },
    {
      key: "calificaciones",
      label: "Calificaciones",
      singular: "Calificación",
      description: "Registro de notas (0.0 a 5.0) y observaciones por matrícula",
      accent: "warning",
      statusFilter: {
        field: "__desempeno",
        type: "custom",
        options: [
          { value: "aprobado", label: "Aprobado (≥ 3.0)" },
          { value: "excelente", label: "Excelente (≥ 4.0)" },
          { value: "refuerzo", label: "Requiere refuerzo (< 3.0)" },
        ],
        matchFn: (item, filterValue) => {
          const nota = Number(item.nota);
          if (filterValue === "excelente") return nota >= 4.0;
          if (filterValue === "aprobado") return nota >= 3.0;
          if (filterValue === "refuerzo") return nota < 3.0;
          return true;
        },
      },
      recordTitle: (item, db) => {
        const mat = findById(db.matriculas, item.matriculaId);
        return `Nota ${Number(item.nota).toFixed(1)} · ${mat ? EduCRUD.formatMatriculaLabel(mat, db) : "#" + item.id}`;
      },
      fields: [
        {
          key: "matriculaId",
          label: "Matrícula (Aprendiz — Curso)",
          type: "relation",
          required: true,
          fullWidth: true,
          relation: {
            resource: "matriculas",
            labelFn: (mat, db) => EduCRUD.formatMatriculaLabel(mat, db),
          },
        },
        {
          key: "nota",
          label: "Nota (0.0 - 5.0)",
          type: "number",
          required: true,
          min: 0,
          max: 5,
          step: 0.1,
          placeholder: "Ej: 4.5",
        },
        {
          key: "fecha",
          label: "Fecha de evaluación",
          type: "date",
          required: true,
          defaultToday: true,
        },
        {
          key: "observacion",
          label: "Observación",
          type: "textarea",
          required: true,
          fullWidth: true,
          placeholder: "Ej: Excelente desempeño en las actividades prácticas",
        },
      ],
      columns: [
        { key: "id", label: "ID", sortable: true, format: "id" },
        {
          key: "matriculaId",
          label: "Aprendiz y Curso",
          sortable: true,
          sortValue: (item, db) => {
            const mat = findById(db.matriculas, item.matriculaId);
            return mat ? EduCRUD.formatMatriculaLabel(mat, db) : "";
          },
          renderHtml: (item, db, esc) => {
            const mat = findById(db.matriculas, item.matriculaId);
            if (!mat) return `<span class="cell-secondary">Matrícula no disponible</span>`;
            const ap = findById(db.aprendices, mat.aprendizId);
            const curso = findById(db.cursos, mat.cursoId);
            return `<span class="cell-primary">${esc(ap ? EduCRUD.formatAprendizName(ap) : "Sin aprendiz")}</span><span class="cell-secondary">${esc(curso ? curso.nombre : "Sin curso")} (Matrícula #${esc(mat.id)})</span>`;
          },
        },
        { key: "nota", label: "Nota", sortable: true, format: "grade" },
        {
          key: "observacion",
          label: "Observación",
          sortable: true,
          renderHtml: (item, _db, esc) =>
            `<span class="cell-truncate" style="display:inline-block" title="${esc(item.observacion || "")}">${esc(item.observacion || "")}</span>`,
        },
        { key: "fecha", label: "Fecha", sortable: true },
      ],
    },
  ];

  EduCRUD.ENTITY_MAP = EduCRUD.ENTITIES.reduce((acc, entity) => {
    acc[entity.key] = entity;
    return acc;
  }, {});
})(window);
