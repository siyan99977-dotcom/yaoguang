/* ===========================================================
   神羽·瑶光 —— 独立诊断页模块
   暴露 window.renderDiagnostics(container)
   - 只读取本机数据，不发起任何网络请求
   - 不依赖 app.js 内部变量/函数，可单独加载
   - API Key 只显示「已配置 / 未配置」，不显示内容
   =========================================================== */

(function () {
  'use strict';

  if (typeof window.renderDiagnostics === 'function') return;

  var CRASH_LOG_PATH = '/sdcard/神羽瑶光/crash.log';
  var CRASH_PREVIEW_LIMIT = 800;
  var ERROR_PREVIEW_LIMIT = 400;
  var CRASH_READ_TIMEOUT = 4000;
  var VERSION_UNKNOWN = '未知';

  /* ---------------- 基础工具 ---------------- */

  function createElement(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function pad2(value) {
    return value < 10 ? '0' + value : String(value);
  }

  function formatTime(date) {
    try {
      return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) +
        ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ':' + pad2(date.getSeconds());
    } catch (e) {
      return '';
    }
  }

  function truncate(text, limit, suffix) {
    var value = String(text == null ? '' : text);
    if (value.length <= limit) return value;
    return value.slice(0, limit) + (suffix == null ? '…' : suffix);
  }

  function formatBytes(kb) {
    if (kb >= 1024) return (kb / 1024).toFixed(2) + ' MB';
    return kb.toFixed(1) + ' KB';
  }

  function safeParseArray(key) {
    try {
      var value = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(value) ? value : [];
    } catch (e) {
      return [];
    }
  }

  /* ---------------- 各项信息采集 ---------------- */

  function normalizeVersion(value) {
    var text = String(value == null ? '' : value).trim();
    if (!text) return VERSION_UNKNOWN;
    return /^v/i.test(text) ? text : 'v' + text;
  }

  function appVersion() {
    if (window.APP_VERSION != null && String(window.APP_VERSION).trim()) {
      return normalizeVersion(window.APP_VERSION);
    }
    var node = document.getElementById('aboutVersion');
    var text = node && node.textContent ? node.textContent.trim() : '';
    return text ? normalizeVersion(text) : VERSION_UNKNOWN;
  }

  function webViewUA() {
    return (navigator && navigator.userAgent) ? navigator.userAgent : '未知';
  }

  function screenInfo() {
    var viewportWidth = window.innerWidth ||
      (document.documentElement && document.documentElement.clientWidth) || 0;
    var viewportHeight = window.innerHeight ||
      (document.documentElement && document.documentElement.clientHeight) || 0;
    var screenWidth = (window.screen && window.screen.width) || 0;
    var screenHeight = (window.screen && window.screen.height) || 0;
    var dpr = window.devicePixelRatio || 1;
    var text = viewportWidth + ' × ' + viewportHeight + ' px（视口）';
    if (screenWidth && screenHeight && (screenWidth !== viewportWidth || screenHeight !== viewportHeight)) {
      text += '；屏幕 ' + screenWidth + ' × ' + screenHeight + ' px';
    }
    return {
      viewport: viewportWidth + ' × ' + viewportHeight,
      screen: screenWidth && screenHeight ? (screenWidth + ' × ' + screenHeight) : '',
      dpr: dpr,
      text: text
    };
  }

  function storageUsage() {
    var keys = 0;
    var chars = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key == null) continue;
        var value = localStorage.getItem(key);
        keys++;
        chars += key.length + (value ? value.length : 0);
      }
    } catch (e) {
      return { keys: 0, chars: 0, kb: 0, text: '无法读取' };
    }
    // localStorage 字符串按 UTF-16 存储，1 字符约 2 字节
    var kb = chars * 2 / 1024;
    return {
      keys: keys,
      chars: chars,
      kb: kb,
      text: keys + ' 个键 · ' + chars + ' 字符（约 ' + formatBytes(kb) + '）'
    };
  }

  function dataCounts() {
    var sessions = safeParseArray('yg.sessions');
    var messages = 0;
    sessions.forEach(function (session) {
      if (!session || typeof session !== 'object') return;
      if (Array.isArray(session.messages)) messages += session.messages.length;
      var archived = parseInt(session.archivedCount, 10);
      if (archived > 0) messages += archived;
    });
    return {
      sessions: sessions.length,
      messages: messages,
      memories: safeParseArray('yg.memories').length,
      knowledge: safeParseArray('yg.knowledge').length
    };
  }

  function apiKeyConfigured() {
    // 优先问原生桥（Key 通过 Keystore 加密保存），其次看 localStorage 里的旧设置
    try {
      if (window.Android && typeof window.Android.loadApiKey === 'function') {
        var nativeKey = window.Android.loadApiKey();
        if (nativeKey && String(nativeKey).trim()) return true;
      }
    } catch (e) { /* 忽略桥异常 */ }
    try {
      var settings = JSON.parse(localStorage.getItem('yg.settings') || '{}');
      if (settings && settings.apiKey && String(settings.apiKey).trim()) return true;
    } catch (e) { /* 忽略解析异常 */ }
    return false;
  }

  function lastErrorText() {
    var raw = window.__lastError;
    if (!raw) {
      try {
        raw = localStorage.getItem('yg.lastError');
      } catch (e) {
        raw = null;
      }
    }
    if (!raw) return '';

    var text = '';
    if (typeof raw === 'string') {
      var trimmed = raw.trim();
      // 兼容 yg.lastError 存 JSON 的情况：{"time":"…","message":"…"}
      if (trimmed.charAt(0) === '{') {
        try {
          var parsed = JSON.parse(trimmed);
          if (parsed && parsed.message) {
            text = (parsed.time ? '[' + parsed.time + '] ' : '') + parsed.message;
          }
        } catch (e) { text = ''; }
      }
      if (!text) text = trimmed;
    } else if (raw && typeof raw === 'object') {
      if (raw.message) {
        text = String(raw.message);
        if (raw.stack) text += '\n' + String(raw.stack);
      } else {
        try {
          text = JSON.stringify(raw);
        } catch (e) {
          text = String(raw);
        }
      }
    } else {
      text = String(raw);
    }

    text = String(text || '').trim();
    if (!text) return '';
    return truncate(text, ERROR_PREVIEW_LIMIT);
  }

  function crashPreview(text) {
    if (text == null) return '未发现';
    var value = String(text).trim();
    if (!value) return '未发现（日志为空）';
    return truncate(value, CRASH_PREVIEW_LIMIT);
  }

  /* ---------------- 崩溃日志读取（异步桥） ----------------
     Android.readTextFile 是异步的：读完回调 window.__onTextFile(text, path)。
     这里临时接管 __onTextFile / __onTextFileError，读完后原样恢复，
     避免破坏 app.js 的知识库/提示词导入流程。
     -------------------------------------------------------- */

  var crashWaiters = [];
  var crashReadActive = false;
  var crashTimer = null;
  var crashPreviousText = null;
  var crashPreviousError = null;

  function restoreCrashHandlers() {
    if (crashPreviousText) {
      window.__onTextFile = crashPreviousText;
    } else {
      try { delete window.__onTextFile; } catch (e) { window.__onTextFile = undefined; }
    }
    if (crashPreviousError) {
      window.__onTextFileError = crashPreviousError;
    } else {
      try { delete window.__onTextFileError; } catch (e) { window.__onTextFileError = undefined; }
    }
    crashPreviousText = null;
    crashPreviousError = null;
  }

  function installCrashLateGuard() {
    // 超时后原生回调可能迟到：再守一段时间，忽略 crash.log 的迟到结果，
    // 避免它被 app.js 当成提示词/知识库导入内容处理。
    var previousText = window.__onTextFile;
    var previousError = window.__onTextFileError;
    var timer = null;

    function restore() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (window.__onTextFile === guardText) window.__onTextFile = previousText;
      if (window.__onTextFileError === guardError) window.__onTextFileError = previousError;
    }

    function guardText(text, path) {
      if (String(path || '').indexOf('crash.log') >= 0) {
        restore();
        return;
      }
      if (typeof previousText === 'function') previousText(text, path);
    }

    function guardError(message) {
      restore();
      if (typeof previousError === 'function') previousError(message);
    }

    window.__onTextFile = guardText;
    window.__onTextFileError = guardError;
    timer = setTimeout(restore, 30000);
  }

  function finishCrashRead(text, timedOut) {
    if (!crashReadActive) return;
    crashReadActive = false;
    if (crashTimer) {
      clearTimeout(crashTimer);
      crashTimer = null;
    }
    restoreCrashHandlers();
    if (timedOut) installCrashLateGuard();
    var waiters = crashWaiters;
    crashWaiters = [];
    waiters.forEach(function (waiter) {
      if (typeof waiter === 'function') waiter(text);
    });
  }

  function readCrashLog(callback) {
    if (typeof callback === 'function') crashWaiters.push(callback);
    if (crashReadActive) return;
    if (!(window.Android && typeof window.Android.readTextFile === 'function')) {
      crashReadActive = true;
      finishCrashRead(null);
      return;
    }

    crashReadActive = true;
    crashPreviousText = window.__onTextFile;
    crashPreviousError = window.__onTextFileError;

    window.__onTextFile = function (text, path) {
      if (String(path || '').indexOf('crash.log') >= 0) {
        finishCrashRead(text == null ? '' : String(text));
        return;
      }
      if (typeof crashPreviousText === 'function') crashPreviousText(text, path);
    };

    window.__onTextFileError = function () {
      finishCrashRead(null);
    };

    crashTimer = setTimeout(function () {
      finishCrashRead(null, true);
    }, CRASH_READ_TIMEOUT);

    try {
      window.Android.readTextFile(CRASH_LOG_PATH);
    } catch (e) {
      finishCrashRead(null);
    }
  }

  /* ---------------- 复制 ---------------- */

  function copyToClipboard(text) {
    try {
      if (window.Android && typeof window.Android.copyText === 'function') {
        window.Android.copyText(text);
        return true;
      }
    } catch (e) { /* 继续尝试 Web 剪贴板 */ }

    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'readonly');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(area);
      if (ok) return true;
    } catch (e) { /* 忽略 */ }

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* 忽略 */ }
    return false;
  }

  /* ---------------- 视图 ---------------- */

  function createRow(label, value, mono) {
    var row = createElement('div', 'diagnostics-row');
    row.appendChild(createElement('span', 'diagnostics-key', label));
    row.appendChild(createElement('span', 'diagnostics-value' + (mono ? ' is-mono' : ''), value));
    return row;
  }

  function createCard(title, rows) {
    var card = createElement('div', 'diagnostics-card');
    card.appendChild(createElement('div', 'diagnostics-card-title', title));
    rows.forEach(function (pair) {
      card.appendChild(createRow(pair[0], pair[1], pair[2]));
    });
    return card;
  }

  function renderDiagnostics(container) {
    var host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host || typeof host.appendChild !== 'function') return null;

    host.innerHTML = '';

    var info = {
      version: appVersion(),
      ua: webViewUA(),
      screen: screenInfo(),
      storage: storageUsage(),
      counts: dataCounts(),
      apiKeyConfigured: apiKeyConfigured(),
      lastError: lastErrorText(),
      crashText: undefined // undefined = 尚未读完；null = 读取失败；string = 内容
    };

    var root = createElement('div', 'diagnostics');

    var head = createElement('div', 'diagnostics-head');
    head.appendChild(createElement('div', 'diagnostics-title', '诊断信息'));
    head.appendChild(createElement('div', 'diagnostics-sub', '全部数据仅在本机读取，不会上传。'));
    root.appendChild(head);

    root.appendChild(createCard('运行环境', [
      ['App 版本', info.version, false],
      ['WebView UA', info.ua, true],
      ['屏幕', info.screen.text, false],
      ['devicePixelRatio', String(info.screen.dpr), false]
    ]));

    root.appendChild(createCard('本地数据', [
      ['localStorage', info.storage.text, false],
      ['会话', info.counts.sessions + ' 个', false],
      ['消息总数', info.counts.messages + ' 条', false],
      ['记忆', info.counts.memories + ' 条', false],
      ['知识库文件', info.counts.knowledge + ' 个', false],
      ['API Key', info.apiKeyConfigured ? '已配置' : '未配置', false]
    ]));

    var logCard = createCard('错误与日志', [
      ['最近错误', info.lastError || '无', false]
    ]);
    logCard.appendChild(createElement('div', 'diagnostics-log-title',
      '崩溃日志（' + CRASH_LOG_PATH + '，最多显示前 ' + CRASH_PREVIEW_LIMIT + ' 字）'));
    var crashNode = createElement('pre', 'diagnostics-log is-empty', '检测中…');
    logCard.appendChild(crashNode);
    root.appendChild(logCard);

    var actions = createElement('div', 'diagnostics-actions');
    var copyButton = createElement('button', 'diagnostics-btn', '复制诊断信息');
    copyButton.type = 'button';
    actions.appendChild(copyButton);
    root.appendChild(actions);
    root.appendChild(createElement('div', 'diagnostics-hint',
      '复制内容只包含 API Key 的「已配置 / 未配置」状态，不含 Key 原文。'));

    function plainText() {
      var crash = info.crashText === undefined ? '检测中…' : crashPreview(info.crashText);
      return [
        '神羽·瑶光 诊断信息',
        '生成时间：' + formatTime(new Date()),
        'App 版本：' + info.version,
        'WebView UA：' + info.ua,
        '屏幕：' + info.screen.text,
        'devicePixelRatio：' + info.screen.dpr,
        'localStorage：' + info.storage.text,
        '会话：' + info.counts.sessions + ' 个',
        '消息总数：' + info.counts.messages + ' 条',
        '记忆：' + info.counts.memories + ' 条',
        '知识库文件：' + info.counts.knowledge + ' 个',
        'API Key：' + (info.apiKeyConfigured ? '已配置' : '未配置'),
        '最近错误：' + (info.lastError || '无'),
        '崩溃日志：' + crash
      ].join('\n');
    }

    var copyResetTimer = null;
    copyButton.addEventListener('click', function () {
      var ok = copyToClipboard(plainText());
      copyButton.textContent = ok ? '已复制' : '复制失败';
      if (copyResetTimer) clearTimeout(copyResetTimer);
      copyResetTimer = setTimeout(function () {
        copyButton.textContent = '复制诊断信息';
      }, 1600);
    });

    host.appendChild(root);

    readCrashLog(function (text) {
      info.crashText = text;
      var preview = crashPreview(text);
      crashNode.textContent = preview;
      if (text == null || !String(text).trim()) {
        crashNode.className = 'diagnostics-log is-empty';
      } else {
        crashNode.className = 'diagnostics-log';
      }
      // 渲染后若容器被清空/替换，则不再改动
      if (document.documentElement && typeof document.documentElement.contains === 'function' &&
        !document.documentElement.contains(crashNode)) {
        return;
      }
    });

    return {
      info: info,
      plainText: plainText
    };
  }

  window.renderDiagnostics = renderDiagnostics;
})();
