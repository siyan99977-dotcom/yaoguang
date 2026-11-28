(function () {
  "use strict";

  var protectedStartupSettled = false;

  function reportProtectedStartupFailure(value) {
    if (protectedStartupSettled) return;
    protectedStartupSettled = true;
    var api = host();
    if (!api || typeof api.pageFailed !== "function") return;
    var startupMessage = value && value.message
      ? String(value.message)
      : String(value || "PROTECTED_PAGE_BOOTSTRAP");
    invoke("pageFailed", { message: startupMessage.slice(0, 240) }).catch(function () {});
  }

  function reportProtectedStartupReady() {
    if (protectedStartupSettled) return;
    var api = host();
    if (!api || typeof api.pageReady !== "function") return;
    invoke("pageReady", { protocol: 1 }).then(function () {
      protectedStartupSettled = true;
    }, reportProtectedStartupFailure);
  }

  window.addEventListener("error", function (event) {
    reportProtectedStartupFailure(event && (event.error || event.message));
  });
  window.addEventListener("unhandledrejection", function (event) {
    reportProtectedStartupFailure(event && event.reason);
  });

  var canvas = document.getElementById("sky");
  var app = document.querySelector(".app-shell");
  var engine = null;
  var toastTimer = 0;
  var state = {
    memories: [],
    roles: [],
    roleCounts: {},
    roleId: "",
    query: "",
    view: "map",
    available: true,
    loading: false,
    selectedId: "",
    importOptions: null,
    importToken: "",
    importRunning: false,
    importCancelled: false,
    loadRevision: 0
  };

  function iconRefresh(root) {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons({ root: root || document });
    }
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function host() {
    return window.MemoryConstellationHost;
  }

  function ensureLocalPreviewHost() {
    if (window.__MEMORY_CONSTELLATION_PREVIEW__ === true) return Promise.resolve();
    if (!/^\/app\//.test(window.location.pathname)) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = "/preview/mock-host.js";
      script.onload = resolve;
      script.onerror = function () { reject(new Error("鏈湴棰勮瀹夊叏瀹夊叏鍔犺浇澶辫触")); };
      document.head.appendChild(script);
    });
  }

  function invoke(method, payload) {
    var api = host();
    if (!api || typeof api[method] !== "function") return Promise.reject(new Error("记忆桥接尚未就绪"));
    try {
      return Promise.resolve(payload === undefined ? api[method]() : api[method](payload));
    } catch (error) {
      return Promise.reject(error);
    }
  }

  function message(error) {
    return error && error.message ? String(error.message) : String(error || "读取失败");
  }

  function showToast(text) {
    var element = document.getElementById("toast");
    element.textContent = text;
    element.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { element.classList.remove("show"); }, 2200);
  }

  function roleName(roleId) {
    var role = state.roles.find(function (item) { return item.id === roleId; });
    return role ? role.name : "";
  }

  function words(memory) {
    var tokens = [];
    (memory.tags || []).forEach(function (tag) { tokens.push(String(tag).toLowerCase()); });
    [memory.folder, memory.roleName, memory.title].forEach(function (value) {
      String(value || "").toLowerCase().split(/[\s/\\|,，、:：;；。！？!?（）()\[\]【】]+/).forEach(function (part) {
        if (part.length > 1) tokens.push(part);
      });
    });
    var title = String(memory.title || "").replace(/\s+/g, "");
    for (var index = 0; index < title.length - 1 && index < 18; index += 1) tokens.push(title.slice(index, index + 2));
    return Array.from(new Set(tokens));
  }

  function relation(left, right) {
    if (!left || !right || left.id === right.id) return 0;
    var leftWords = left._words || (left._words = words(left));
    var rightSet = new Set(right._words || (right._words = words(right)));
    var shared = leftWords.filter(function (word) { return rightSet.has(word); });
    var score = shared.length * 2;
    if (left.roleId && left.roleId === right.roleId) score += 1.35;
    if (left.folder && left.folder === right.folder) score += 2.8;
    if (left.source && left.source === right.source) score += .7;
    return score;
  }

  function relatedMemories(memory, limit) {
    return state.memories.map(function (other) {
      return { memory: other, score: relation(memory, other) };
    }).filter(function (item) { return item.score > 1.5; })
      .sort(function (left, right) { return right.score - left.score; })
      .slice(0, limit || 6);
  }

  function memoryEnergy(memory) {
    var score = Number(memory.score || 0);
    var normalized = score > 1 ? score / 100 : score;
    var contentBoost = Math.min(1.15, String(memory.content || "").length / 1250);
    var tagBoost = Math.min(.85, (memory.tags || []).length / 7);
    return Math.max(0, Math.min(1, normalized)) + contentBoost + tagBoost;
  }

  function memoryType(memory) {
    var text = [memory.folder, memory.source].concat(memory.tags || []).join(" ");
    if (/感受|情绪|心情|陪伴|feel/i.test(text)) return "feel";
    if (/经历|片段|日记|回忆|聊天|diary/i.test(text)) return "diary";
    if (/约定|规则|长期|永久|边界|permanent/i.test(text)) return "permanent";
    return "dynamic";
  }

  function graphData() {
    var energies = state.memories.map(memoryEnergy);
    var sorted = energies.slice().sort(function (left, right) { return right - left; });
    var pinThreshold = sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor(sorted.length * .18)))] || 99;
    var nodes = state.memories.map(function (memory, index) {
      var energy = energies[index];
      return {
        id: memory.id,
        title: memory.title,
        type: memoryType(memory),
        importance: Math.max(1, Math.min(10, 2.4 + energy * 3.2)),
        activity: Math.max(0, Math.min(1, Number(memory.score || 0))),
        pinned: state.memories.length > 5 && energy >= pinThreshold,
        memory: memory
      };
    });
    var edgeMap = new Map();
    state.memories.forEach(function (memory) {
      relatedMemories(memory, 4).forEach(function (item) {
        var key = [memory.id, item.memory.id].sort().join("|");
        var existing = edgeMap.get(key);
        var similarity = Math.max(.22, Math.min(1, item.score / 8.5));
        if (!existing || existing.similarity < similarity) {
          edgeMap.set(key, { source: memory.id, target: item.memory.id, similarity: similarity });
        }
      });
    });
    return { nodes: nodes, edges: Array.from(edgeMap.values()) };
  }

  function exposeEngineForDiagnostics() {
    if (
      engine
      && (
        window.location.search.indexOf("verify=") >= 0
        || window.__MEMORY_CONSTELLATION_PREVIEW__ === true
      )
    ) {
      window.__memoryStarEngine = engine;
    }
  }

  function initEngine() {
    if (typeof window.MemoryStarEngine !== "function") {
      showToast("星图引擎加载失败");
      return;
    }
    try {
      engine = new window.MemoryStarEngine(canvas, {
        onSelect: function (id) {
          if (!id) return closeDetail(false);
          var memory = state.memories.find(function (item) { return item.id === id; });
          if (memory) openDetail(memory, true);
        },
        onError: showToast
      });
      exposeEngineForDiagnostics();
    } catch (error) {
      showToast("星图引擎启动失败：" + message(error));
    }
  }

  function rebuildGraph() {
    if (!engine) return;
    var graph = graphData();
    engine.setData(graph.nodes, graph.edges);
    window.setTimeout(function () { engine.resize(); }, 80);
    window.setTimeout(function () { engine.resize(); }, 320);
  }

  function formatDate(value) {
    if (!value) return "时间未记录";
    try {
      return new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "short", day: "numeric" }).format(new Date(value));
    } catch (_error) {
      return "时间未记录";
    }
  }

  function openDetail(memory, fromEngine) {
    if (!memory) return;
    state.selectedId = memory.id;
    if (engine && !fromEngine) engine.select(memory.id, false);
    document.getElementById("detail-title").textContent = memory.title;
    document.getElementById("detail-kicker").textContent = memory.folder || "原生记忆";
    document.getElementById("detail-content").textContent = memory.content || "这段记忆没有附加正文。";
    var meta = [
      { icon: "calendar-days", value: formatDate(memory.createdAt) },
      { icon: "user-round", value: memory.roleName || "公共记忆" }
    ];
    if (memory.source) meta.push({ icon: "database", value: memory.source });
    document.getElementById("detail-meta").innerHTML = meta.map(function (item) {
      return "<span><i data-lucide=\"" + item.icon + "\"></i>" + escapeHtml(item.value) + "</span>";
    }).join("");
    document.getElementById("detail-tags").innerHTML = (memory.tags || []).slice(0, 8).map(function (tag) {
      return "<span>#" + escapeHtml(tag) + "</span>";
    }).join("");
    var related = relatedMemories(memory, 6);
    document.getElementById("related-count").textContent = String(related.length);
    document.getElementById("related-list").innerHTML = related.length ? related.map(function (item) {
      return "<button class=\"related-item\" type=\"button\" data-memory-id=\"" + escapeHtml(item.memory.id) + "\">"
        + "<span class=\"related-dot\"></span><span><strong>" + escapeHtml(item.memory.title) + "</strong>"
        + "<small>关联度 " + Math.round(item.score * 10) + "</small></span></button>";
    }).join("") : "<p class=\"quiet-copy\">这颗星暂时独自发光。</p>";
    document.getElementById("detail-sheet").classList.add("open");
    document.getElementById("detail-sheet").setAttribute("aria-hidden", "false");
    app.classList.add("detail-open");
    iconRefresh(document.getElementById("detail-sheet"));
  }

  function closeDetail(updateEngine) {
    document.getElementById("detail-sheet").classList.remove("open");
    document.getElementById("detail-sheet").setAttribute("aria-hidden", "true");
    app.classList.remove("detail-open");
    state.selectedId = "";
    if (engine && updateEngine !== false) engine.select("", false);
  }

  function monthKey(timestampValue) {
    if (!timestampValue) return "未标注时间";
    var date = new Date(timestampValue);
    return date.getFullYear() + " 年 " + (date.getMonth() + 1) + " 月";
  }

  function renderTimeline() {
    var sorted = state.memories.slice().sort(function (left, right) {
      return Number(right.createdAt || 0) - Number(left.createdAt || 0);
    });
    var currentMonth = "";
    var html = "";
    sorted.forEach(function (memory) {
      var month = monthKey(memory.createdAt);
      if (month !== currentMonth) {
        currentMonth = month;
        html += "<h3 class=\"month-label\">" + escapeHtml(month) + "</h3>";
      }
      html += "<button class=\"timeline-item\" type=\"button\" data-memory-id=\"" + escapeHtml(memory.id) + "\">"
        + "<span class=\"timeline-star\"></span><span><strong>" + escapeHtml(memory.title) + "</strong>"
        + "<p>" + escapeHtml(memory.content || "无正文") + "</p>"
        + "<small>" + escapeHtml(memory.roleName || "公共记忆") + " · " + escapeHtml(memory.folder || "原生记忆") + "</small></span>"
        + "</button>";
    });
    document.getElementById("timeline-list").innerHTML = html;
  }

  function renderScopes() {
    var options = [{ id: "", name: "全部角色", count: state.roleCounts.all || state.memories.length }]
      .concat(state.roles.map(function (role) {
        return { id: role.id, name: role.name, count: state.roleCounts[role.id] || 0 };
      }));
    document.getElementById("scope-options").innerHTML = options.map(function (option) {
      var active = option.id === state.roleId;
      return "<button class=\"scope-option" + (active ? " active" : "") + "\" type=\"button\" data-role-id=\"" + escapeHtml(option.id) + "\">"
        + "<span class=\"role-orbit\">" + escapeHtml(option.name.slice(0, 1)) + "</span>"
        + "<span class=\"scope-copy\"><strong>" + escapeHtml(option.name) + "</strong><small>" + option.count + " 颗记忆星</small></span>"
        + (active ? "<i data-lucide=\"check\"></i>" : "<span></span>")
        + "</button>";
    }).join("");
    iconRefresh(document.getElementById("scope-options"));
  }

  function updateShell() {
    var scope = state.roleId ? roleName(state.roleId) : "全部记忆";
    document.getElementById("scope-label").textContent = state.query ? "“" + state.query + "” · " + scope : scope;
    document.getElementById("scope-button-label").textContent = state.roleId ? roleName(state.roleId) : "全部角色";
    document.getElementById("memory-count").textContent = String(state.memories.length);
    var empty = !state.loading && state.memories.length === 0;
    document.getElementById("empty-state").classList.toggle("hidden", !empty);
    document.getElementById("map-hud").classList.toggle("hidden", empty || state.view !== "map");
    document.getElementById("timeline").classList.toggle("hidden", state.view !== "list" || empty);
    canvas.classList.toggle("hidden", state.view !== "map");
    document.getElementById("empty-copy").textContent = state.available
      ? (state.query ? "没有找到与“" + state.query + "”相关的记忆。" : "原生记忆库中暂时没有可展示的内容。")
      : "当前环境还没有提供原生记忆数据。";
    renderScopes();
  }

  function setLoading(loading) {
    state.loading = loading;
    app.classList.toggle("loading", loading);
    document.getElementById("refresh-button").disabled = loading;
  }

  function rememberCounts(memories) {
    if (state.roleId) {
      state.roleCounts[state.roleId] = memories.length;
      return;
    }
    var counts = { all: memories.length };
    memories.forEach(function (memory) {
      if (memory.roleId) counts[memory.roleId] = (counts[memory.roleId] || 0) + 1;
    });
    state.roleCounts = counts;
  }

  function applyPayload(payload) {
    payload = payload || {};
    state.available = payload.available !== false;
    state.memories = Array.isArray(payload.memories) ? payload.memories : [];
    state.roles = Array.isArray(payload.roles) ? payload.roles : state.roles;
    rememberCounts(state.memories);
    closeDetail(false);
    rebuildGraph();
    renderTimeline();
    updateShell();
    if (payload.reason && !state.memories.length) showToast(payload.reason);
  }

  function load(method, payload, successText) {
    var requestRevision = ++state.loadRevision;
    setLoading(true);
    return invoke(method, payload).then(function (result) {
      if (requestRevision !== state.loadRevision) return;
      applyPayload(result);
      if (successText) showToast(successText.replace("{count}", state.memories.length));
    }).catch(function (error) {
      if (requestRevision !== state.loadRevision) return;
      showToast(message(error));
      if (!state.memories.length) applyPayload({ available: false, reason: message(error), memories: [], roles: [] });
    }).finally(function () {
      if (requestRevision !== state.loadRevision) return;
      setLoading(false);
      updateShell();
    });
  }

  function openModal(id) {
    document.getElementById("scrim").classList.remove("hidden");
    document.getElementById(id).classList.remove("hidden");
    if (id === "search-sheet") setTimeout(function () { document.getElementById("search-input").focus(); }, 120);
  }

  function cancelImportTask() {
    state.importCancelled = true;
    if (!state.importToken) return Promise.resolve();
    var token = state.importToken;
    state.importToken = "";
    return invoke("cancelImport", { token: token }).catch(function () {});
  }

  function closeModals() {
    if (state.importRunning) cancelImportTask();
    document.getElementById("scrim").classList.add("hidden");
    document.querySelectorAll(".modal-sheet").forEach(function (sheet) { sheet.classList.add("hidden"); });
    document.getElementById("search-input").blur();
    app.scrollTop = 0;
    window.setTimeout(function () { app.scrollTop = 0; }, 0);
    if (engine) {
      window.setTimeout(function () { engine.resize(); }, 90);
      window.setTimeout(function () { engine.resize(); }, 340);
    }
  }

  function optionHtml(value, label) {
    return "<option value=\"" + escapeHtml(value) + "\">" + escapeHtml(label) + "</option>";
  }

  function matchingChats(roleId) {
    var options = state.importOptions || {};
    var selectedRole = (options.roles || []).find(function (role) { return role.id === roleId; });
    if (!selectedRole) return [];
    return (options.chats || []).filter(function (chat) {
      return chat.characterCardId
        ? chat.characterCardId === roleId
        : chat.characterCardName === selectedRole.name;
    });
  }

  function selectedImportChat() {
    var chatId = document.getElementById("import-chat").value;
    return matchingChats(document.getElementById("import-role").value).find(function (chat) {
      return chat.id === chatId;
    });
  }

  function updateImportWarning(prepared) {
    var warning = document.getElementById("import-warning");
    var textElement = document.getElementById("import-warning-text");
    var chat = selectedImportChat();
    var truncated = prepared ? prepared.truncated : chat && chat.messageCount > 200;
    if (!truncated) {
      warning.classList.add("hidden");
      textElement.textContent = "";
      return;
    }
    var limit = prepared ? prepared.apiLimit : 200;
    var total = prepared ? prepared.totalMessageCount : chat.messageCount;
    textElement.textContent = "该对话共有 " + total + " 条消息，本次接入最近 " + limit + " 条。";
    warning.classList.remove("hidden");
  }

  function renderImportChats(preferredChatId) {
    var select = document.getElementById("import-chat");
    var chats = matchingChats(document.getElementById("import-role").value);
    if (!chats.length) {
      select.innerHTML = optionHtml("", "该角色暂无对话");
      select.disabled = true;
    } else {
      select.innerHTML = chats.map(function (chat) {
        var count = chat.messageCount ? " · " + chat.messageCount + " 条" : "";
        return optionHtml(chat.id, chat.title + count);
      }).join("");
      select.disabled = state.importRunning;
      var preferred = chats.find(function (chat) { return chat.id === preferredChatId; })
        || chats.find(function (chat) { return chat.isCurrent; })
        || chats[0];
      select.value = preferred.id;
    }
    updateImportWarning();
    document.getElementById("import-submit").disabled = state.importRunning || !chats.length;
  }

  function renderImportOptions(options) {
    state.importOptions = options || {};
    var roleSelect = document.getElementById("import-role");
    var binding = state.importOptions.binding;
    var roles = Array.isArray(state.importOptions.roles) ? state.importOptions.roles : [];
    roleSelect.innerHTML = roles.length
      ? roles.map(function (role) { return optionHtml(role.id, role.name); }).join("")
      : optionHtml("", "暂无可绑定角色");
    roleSelect.disabled = state.importRunning || !roles.length;
    var preferredRole = roles.find(function (role) { return binding && role.id === binding.roleCardId; })
      || roles.find(function (role) { return role.id === state.roleId; })
      || roles[0];
    if (preferredRole) roleSelect.value = preferredRole.id;
    renderImportChats(binding && binding.roleCardId === roleSelect.value ? binding.chatId : state.importOptions.currentChatId);
    var statusText = document.getElementById("binding-status-text");
    statusText.textContent = binding && binding.roleCardId
      ? "已绑定 " + binding.roleName + " · " + binding.chatTitle
      : (state.importOptions.available === false ? state.importOptions.reason : "尚未绑定角色与对话");
    document.getElementById("import-submit").disabled = state.importOptions.available === false || !preferredRole || !document.getElementById("import-chat").value;
  }

  function setImportProgress(percent, stage, detail, mode) {
    var panel = document.getElementById("import-progress");
    var value = Math.max(0, Math.min(100, Number(percent || 0)));
    panel.classList.remove("hidden", "success", "error");
    if (mode) panel.classList.add(mode);
    document.getElementById("import-stage").textContent = stage;
    document.getElementById("import-percent").textContent = Math.round(value) + "%";
    document.getElementById("import-progress-detail").textContent = detail;
    document.getElementById("import-progress-bar").style.width = value + "%";
    document.querySelector("#import-progress .progress-track").setAttribute("aria-valuenow", String(Math.round(value)));
  }

  function setImportRunning(running) {
    state.importRunning = running;
    document.getElementById("import-role").disabled = running;
    document.getElementById("import-chat").disabled = running;
    document.getElementById("import-submit").disabled = running;
    document.getElementById("import-close").disabled = false;
    document.getElementById("import-submit-label").textContent = running ? "正在接入" : "绑定并接入记忆库";
    document.getElementById("import-cancel-label").textContent = running ? "取消接入" : "取消";
  }

  function openImport() {
    openModal("import-sheet");
    document.getElementById("binding-status-text").textContent = "正在读取绑定状态";
    setImportProgress(0, "等待接入", "选择角色和对话后开始", "");
    document.getElementById("import-warning").classList.add("hidden");
    document.getElementById("import-submit").disabled = true;
    invoke("bindingOptions").then(function (options) {
      renderImportOptions(options);
    }).catch(function (error) {
      renderImportOptions({ available: false, reason: message(error), roles: [], chats: [] });
      showToast(message(error));
    });
  }

  async function startImport() {
    var roleCardId = document.getElementById("import-role").value;
    var chatId = document.getElementById("import-chat").value;
    if (!roleCardId || !chatId || state.importRunning) return;
    state.importCancelled = false;
    state.importToken = "";
    setImportRunning(true);
    setImportProgress(0, "正在读取对话", "准备接入所选对话", "");
    try {
      var prepared = await invoke("prepareImport", { roleCardId: roleCardId, chatId: chatId });
      state.importToken = prepared.token;
      if (state.importCancelled) {
        await cancelImportTask();
        return;
      }
      updateImportWarning(prepared);
      setImportProgress(0, "开始写入记忆库", "共 " + prepared.loadedCount + " 条消息，分为 " + prepared.totalBatches + " 个批次", "");
      var latest = null;
      for (var index = 0; index < prepared.totalBatches; index += 1) {
        if (state.importCancelled) return;
        latest = await invoke("importNext", { token: prepared.token, index: index });
        if (state.importCancelled) return;
        setImportProgress(
          latest.percent,
          "正在写入第 " + latest.completedBatches + " / " + latest.totalBatches + " 批",
          "已处理 " + latest.processedMessages + " / " + latest.totalMessages + " 条消息",
          ""
        );
      }
      await invoke("finishImport", { token: prepared.token });
      state.importToken = "";
      if (state.importCancelled) return;
      setImportProgress(100, "接入完成", "已写入 " + prepared.loadedCount + " 条消息并绑定角色", "success");
      document.getElementById("binding-status-text").textContent = "已绑定 " + prepared.roleName + " · " + prepared.chatTitle;
      state.roleId = prepared.roleId;
      state.query = "";
      window.setTimeout(function () {
        closeModals();
        load("refresh", { roleId: state.roleId, query: "" }, "已接入对话并点亮 {count} 颗记忆星");
        }, 1300);
    } catch (error) {
      if (!state.importCancelled) {
        setImportProgress(0, "接入中断", message(error), "error");
        showToast(message(error));
      }
      if (state.importToken) await cancelImportTask();
    } finally {
      setImportRunning(false);
      if (state.importOptions && !state.importCancelled) {
        document.getElementById("import-role").disabled = false;
        renderImportChats(document.getElementById("import-chat").value);
      }
    }
  }

  function setView(view) {
    state.view = view;
    document.querySelectorAll("[data-view]").forEach(function (button) {
      var active = button.getAttribute("data-view") === view;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
    closeDetail();
    updateShell();
    if (view === "map" && engine) {
      engine.resize();
      window.setTimeout(function () { engine.resize(); }, 80);
    }
  }

  document.getElementById("detail-close").addEventListener("click", function () { closeDetail(); });
  document.getElementById("detail-edit").addEventListener("click", function () {
    var memory = state.memories.find(function (item) { return item.id === state.selectedId; });
    if (!memory) return;
    try {
      window.parent.postMessage({ type: "yg-memory-edit", id: memory.id, text: memory.content || memory.title }, "*");
    } catch (e) { /* ignore */ }
  });
  document.getElementById("detail-delete").addEventListener("click", function () {
    var memory = state.memories.find(function (item) { return item.id === state.selectedId; });
    if (!memory) return;
    try {
      window.parent.postMessage({ type: "yg-memory-delete", id: memory.id, text: memory.content || memory.title }, "*");
    } catch (e) { /* ignore */ }
  });
  document.getElementById("recenter-button").addEventListener("click", function () {
    closeDetail();
    if (engine) engine.fit(true);
  });
  document.getElementById("refresh-button").addEventListener("click", function () {
    load("refresh", { roleId: state.roleId, query: state.query }, "已重新点亮 {count} 颗记忆星");
  });
  document.getElementById("empty-refresh").addEventListener("click", function () {
    load("refresh", { roleId: state.roleId, query: state.query });
  });
  document.getElementById("search-button").addEventListener("click", function () { openModal("search-sheet"); });
  document.getElementById("scope-button").addEventListener("click", function () { openModal("scope-sheet"); });
  document.getElementById("import-button").addEventListener("click", openImport);
  document.getElementById("import-close").addEventListener("click", closeModals);
  document.getElementById("import-cancel").addEventListener("click", closeModals);
  document.getElementById("scrim").addEventListener("click", closeModals);
  document.querySelectorAll("[data-close-modal]").forEach(function (button) { button.addEventListener("click", closeModals); });
  document.querySelectorAll("[data-view]").forEach(function (button) {
    button.addEventListener("click", function () { setView(button.getAttribute("data-view")); });
  });
  document.getElementById("search-input").addEventListener("input", function (event) {
    document.getElementById("clear-search").classList.toggle("hidden", !event.target.value);
  });
  document.getElementById("clear-search").addEventListener("click", function () {
    document.getElementById("search-input").value = "";
    document.getElementById("clear-search").classList.add("hidden");
    document.getElementById("search-input").focus();
  });
  document.querySelectorAll("[data-suggestion]").forEach(function (button) {
    button.addEventListener("click", function () {
      document.getElementById("search-input").value = button.getAttribute("data-suggestion");
      document.getElementById("clear-search").classList.remove("hidden");
    });
  });
  document.getElementById("search-form").addEventListener("submit", function (event) {
    event.preventDefault();
    state.query = document.getElementById("search-input").value.trim();
    closeModals();
    load("search", { roleId: state.roleId, query: state.query });
  });
  document.getElementById("scope-options").addEventListener("click", function (event) {
    var button = event.target.closest("[data-role-id]");
    if (!button) return;
    state.roleId = button.getAttribute("data-role-id");
    closeModals();
    load("refresh", { roleId: state.roleId, query: state.query });
  });
  document.getElementById("import-role").addEventListener("change", function () { renderImportChats(""); });
  document.getElementById("import-chat").addEventListener("change", function () { updateImportWarning(); });
  document.getElementById("import-form").addEventListener("submit", function (event) {
    event.preventDefault();
    startImport();
  });
  document.body.addEventListener("click", function (event) {
    var target = event.target.closest("[data-memory-id]");
    if (!target) return;
    var memory = state.memories.find(function (item) { return item.id === target.getAttribute("data-memory-id"); });
    if (memory) {
      if (state.view !== "map") setView("map");
      openDetail(memory, false);
    }
  });

  iconRefresh();
  initEngine();
  reportProtectedStartupReady();
  ensureLocalPreviewHost().then(function () {
    exposeEngineForDiagnostics();
    load("bootstrap");
  }, function () {
    exposeEngineForDiagnostics();
    load("bootstrap");
  });

  // 神羽·瑶光：父页面编辑后局部刷新，不整页重载
  window.__ygRefreshMemories = function () {
    try {
      load("refresh", { roleId: state.roleId, query: state.query });
    } catch (e) { /* ignore */ }
  };
}());
