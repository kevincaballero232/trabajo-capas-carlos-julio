(function (global) {
  "use strict";

  const EduCRUD = (global.EduCRUD = global.EduCRUD || {});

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
    const url = `${baseUrl}${path}`;
    const controller = new AbortController();
    const timeoutId = global.setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(url, {
        headers: {
          "Content-Type": "application/json",
          ...(options.headers || {}),
        },
        signal: controller.signal,
        ...options,
      });

      if (!response.ok) {
        let message = `Error HTTP ${response.status}`;
        try {
          const errBody = await response.json();
          if (errBody && errBody.error) {
            message = `${message}: ${errBody.error}`;
          }
        } catch {
          // Mantener mensaje por defecto
        }
        throw new Error(message);
      }

      if (response.status === 204) {
        return null;
      }

      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        return await response.json();
      }
      return await response.text();
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("Tiempo de espera agotado al conectar con el backend.");
      }
      throw error;
    } finally {
      global.clearTimeout(timeoutId);
    }
  }

  EduCRUD.api = {
    getBaseUrl: getStoredApiUrl,
    setBaseUrl: setStoredApiUrl,

    async getAll(resource) {
      const data = await request(`/${encodeURIComponent(resource)}`);
      return Array.isArray(data) ? data : [];
    },

    async fetchAllResources() {
      const keys = EduCRUD.ENTITIES.map((e) => e.key);
      const results = await Promise.all(keys.map((key) => this.getAll(key)));
      const db = {};
      keys.forEach((key, index) => {
        db[key] = results[index];
      });
      return db;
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
  };
})(window);
