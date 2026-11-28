/* 记忆星图：把「神羽·瑶光」本地记忆库适配成星忆模板需要的数据源。
   模板来自 Operit 星忆（MIT），仅保留界面与星图渲染，数据完全本地。 */
(function () {
  "use strict";

  var pending = [];
  var cached = null;

  function normalize(item, index) {
    var text = String(item && item.text || "").trim();
    if (!text) return null;
    var title = text.replace(/\s+/g, " ").slice(0, 24);
    return {
      id: String(item.id || ("local-" + index)),
      title: title || ("记忆 " + (index + 1)),
      content: text,
      tags: ["本地记忆"],
      folder: "神羽·瑶光 / 记忆库",
      source: item.source === "ai" ? "AI 记录" : "手动添加",
      createdAt: Number(item.createdAt || Date.now()),
      score: 0,
      roleId: "",
      roleName: ""
    };
  }

  function normalizeList(items) {
    var out = [];
    (Array.isArray(items) ? items : []).forEach(function (item, index) {
      var memory = normalize(item, index);
      if (memory) out.push(memory);
    });
    return out;
  }

  function fallbackFromStorage() {
    try {
      var raw = window.localStorage.getItem("yg.memories");
      return normalizeList(JSON.parse(raw || "[]"));
    } catch (e) {
      return [];
    }
  }

  function requestFromParent() {
    return new Promise(function (resolve) {
      if (!window.parent || window.parent === window) {
        resolve(fallbackFromStorage());
        return;
      }
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        resolve(fallbackFromStorage());
      }, 1200);

      function onMessage(event) {
        var data = event.data;
        if (!data || data.type !== "yg-memories-data") return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        cached = normalizeList(data.items);
        resolve(cached);
      }

      window.addEventListener("message", onMessage);
      try {
        window.parent.postMessage({ type: "yg-memories-request" }, "*");
      } catch (e) {
        settled = true;
        clearTimeout(timer);
        resolve(fallbackFromStorage());
      }
    });
  }

  function payload(query) {
    return requestFromParent().then(function (list) {
      var q = String(query || "").trim().toLowerCase();
      var result = q
        ? list.filter(function (item) {
            return (item.title + " " + item.content).toLowerCase().indexOf(q) >= 0;
          })
        : list;
      return { available: true, reason: "", memories: result, roles: [] };
    });
  }

  window.addEventListener("message", function (event) {
    var data = event.data;
    if (!data || data.type !== "yg-memories-refresh") return;
    if (typeof window.__ygRefreshMemories === "function") {
      window.__ygRefreshMemories();
    }
  });

  window.MemoryConstellationHost = {
    pageReady: function () { return Promise.resolve({ ready: true }); },
    pageFailed: function () { return Promise.resolve({ accepted: true }); },
    bootstrap: function () { return payload(""); },
    refresh: function (options) { return payload(options && options.query || ""); },
    search: function (options) { return payload(options && options.query || ""); },
    bindingOptions: function () {
      return Promise.resolve({
        available: false,
        reason: "本地记忆库模式不支持对话接入",
        roles: [],
        chats: [],
        binding: null
      });
    },
    prepareImport: function () { return Promise.reject(new Error("本地记忆库模式不支持对话接入")); },
    importNext: function () { return Promise.reject(new Error("本地记忆库模式不支持对话接入")); },
    finishImport: function () { return Promise.reject(new Error("本地记忆库模式不支持对话接入")); },
    cancelImport: function () { return Promise.resolve({ cancelled: true, completedBatches: 0 }); }
  };
})();
