(function (global) {
  "use strict";

  const EduCRUD = (global.EduCRUD = global.EduCRUD || {});

  const HTTP_STATUS_TEXTS = {
    200: "OK",
    201: "Created",
    204: "No Content",
    400: "Bad Request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Not Found",
    405: "Method Not Allowed",
    408: "Request Timeout",
    409: "Conflict",
    422: "Unprocessable Entity",
    500: "Internal Server Error",
    502: "Bad Gateway",
    503: "Service Unavailable",
  };

  function getStatusText(status, fallback = "") {
    if (status && HTTP_STATUS_TEXTS[status]) {
      return HTTP_STATUS_TEXTS[status];
    }
    return fallback || (status ? "HTTP" : "Error de red");
  }

  function formatStatusLabel(status, statusText) {
    if (!status) return "Sin conexión";
    const text = getStatusText(status, statusText);
    return `${status} ${text}`.trim();
  }

  class ApiHttpError extends Error {
    constructor(message, details = {}) {
      super(message);
      this.name = "ApiHttpError";
      this.status = details.status ?? 0;
      this.statusText = getStatusText(this.status, details.statusText);
      this.statusLabel = formatStatusLabel(this.status, this.statusText);
      this.method = details.method || "GET";
      this.path = details.path || "/";
      this.url = details.url || "";
      this.durationMs = details.durationMs ?? 0;
      this.isNetworkError = Boolean(details.isNetworkError);
      this.body = details.body ?? null;
    }
  }

  function normalizeBaseUrl(url) {
    const cleaned = String(url || "").trim().replace(/\/+$/, "");
    return cleaned || EduCRUD.DEFAULT_API_URL;
  }

  function getStoredApiUrl() {
    try {
      const saved = global.localStorage.getItem(EduCRUD.STORAGE_API_KEY);
      return normalizeBaseUrl(saved || EduCRUD.DEFAULT_API_URL);
    } catch {
      return EduCRUD.DEFAULT_API_URL;
    }
  }

  function setStoredApiUrl(url) {
    const normalized = normalizeBaseUrl(url);
    try {
      global.localStorage.setItem(EduCRUD.STORAGE_API_KEY, normalized);
    } catch {
      // Ignorar si localStorage no está disponible
    }
    return normalized;
  }

  async function request(path, options = {}) {
    const baseUrl = getStoredApiUrl();
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const url = `${baseUrl}${normalizedPath}`;
    const method = (options.method || "GET").toUpperCase();
    const controller = new AbortController();
    const timeoutId = global.setTimeout(() => controller.abort(), 8000);
    const startedAt = global.performance ? global.performance.now() : Date.now();

    try {
      const headers = { ...(options.headers || {}) };
      if (options.body !== undefined && options.body !== null && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
      }

      const fetchOptions = {
        ...options,
        method,
        headers,
        signal: controller.signal,
      };

      const response = await fetch(url, fetchOptions);
      const finishedAt = global.performance ? global.performance.now() : Date.now();
      const durationMs = Math.max(1, Math.round(finishedAt - startedAt));
      const status = response.status;
      const statusText = getStatusText(status, response.statusText);
      const statusLabel = formatStatusLabel(status, statusText);

      let parsedBody = null;
      if (status !== 204) {
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          try {
            parsedBody = await response.json();
          } catch {
            parsedBody = null;
          }
        } else {
          try {
            parsedBody = await response.text();
          } catch {
            parsedBody = null;
          }
        }
      }

      if (!response.ok) {
        const detailMsg =
          parsedBody && typeof parsedBody === "object" && parsedBody.error
            ? `${statusLabel}: ${parsedBody.error}`
            : statusLabel;

        throw new ApiHttpError(detailMsg, {
          status,
          statusText,
          method,
          path: normalizedPath,
          url,
          durationMs,
          isNetworkError: false,
          body: parsedBody,
        });
      }

      return {
        data: parsedBody,
        status,
        statusText,
        statusLabel,
        method,
        path: normalizedPath,
        url,
        durationMs,
      };
    } catch (error) {
      if (error instanceof ApiHttpError) {
        throw error;
      }

      const finishedAt = global.performance ? global.performance.now() : Date.now();
      const durationMs = Math.max(1, Math.round(finishedAt - startedAt));

      if (error && error.name === "AbortError") {
        throw new ApiHttpError("Tiempo de espera agotado al conectar con el backend.", {
          status: 408,
          statusText: "Request Timeout",
          method,
          path: normalizedPath,
          url,
          durationMs,
          isNetworkError: true,
        });
      }

      throw new ApiHttpError("No se pudo establecer conexión con el servidor backend.", {
        status: 0,
        statusText: "Sin conexión",
        method,
        path: normalizedPath,
        url,
        durationMs,
        isNetworkError: true,
      });
    } finally {
      global.clearTimeout(timeoutId);
    }
  }

  EduCRUD.api = {
    ApiHttpError,
    getStatusText,
    formatStatusLabel,
    getBaseUrl: getStoredApiUrl,
    setBaseUrl: setStoredApiUrl,

    async getAll(resource) {
      const res = await request(`/${encodeURIComponent(resource)}`);
      return {
        ...res,
        data: Array.isArray(res.data) ? res.data : [],
      };
    },

    async getById(resource, id) {
      return request(`/${encodeURIComponent(resource)}/${encodeURIComponent(String(id))}`);
    },

    async fetchAllResources() {
      const keys = EduCRUD.ENTITIES.map((e) => e.key);
      const startedAt = global.performance ? global.performance.now() : Date.now();
      const responses = await Promise.all(keys.map((key) => this.getAll(key)));
      const finishedAt = global.performance ? global.performance.now() : Date.now();
      const db = {};
      let totalRecords = 0;

      keys.forEach((key, index) => {
        db[key] = responses[index].data;
        totalRecords += responses[index].data.length;
      });

      const primaryStatus = responses[0]?.status || 200;
      const primaryStatusText = getStatusText(primaryStatus, responses[0]?.statusText);

      return {
        db,
        totalRecords,
        collectionsCount: keys.length,
        status: primaryStatus,
        statusText: primaryStatusText,
        statusLabel: formatStatusLabel(primaryStatus, primaryStatusText),
        method: "GET",
        path: `/(${keys.length} colecciones)`,
        durationMs: Math.max(1, Math.round(finishedAt - startedAt)),
      };
    },

    async create(resource, payload) {
      return request(`/${encodeURIComponent(resource)}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    async update(resource, id, payload) {
      return request(`/${encodeURIComponent(resource)}/${encodeURIComponent(String(id))}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    async patch(resource, id, payload) {
      return request(`/${encodeURIComponent(resource)}/${encodeURIComponent(String(id))}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    async remove(resource, id) {
      return request(`/${encodeURIComponent(resource)}/${encodeURIComponent(String(id))}`, {
        method: "DELETE",
      });
    },

    async testEndpoint(method, path, payload = null) {
      const upper = String(method || "GET").toUpperCase();
      const options = { method: upper };
      if ((upper === "POST" || upper === "PUT" || upper === "PATCH") && payload !== null) {
        options.body = JSON.stringify(payload);
      }
      return request(path, options);
    },

    async getLogs() {
      const res = await request("/logs");
      return {
        ...res,
        data: Array.isArray(res.data) ? res.data : [],
      };
    },

    async createLog(logEntry) {
      return request("/logs", {
        method: "POST",
        body: JSON.stringify(logEntry),
      });
    },

    async deleteLog(id) {
      return request(`/logs/${encodeURIComponent(String(id))}`, {
        method: "DELETE",
      });
    },
  };
})(window);
