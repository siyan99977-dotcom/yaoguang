/* ===========================================================
   神羽·瑶光 —— 前端逻辑（纯 JS，无框架）
   流式请求：POST {baseUrl}/chat/completions，SSE 解析
   =========================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var DEFAULTS = {
    apiKey: '',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-flash',
    systemPrompt: '',
    thinking: true,
    effort: 'high',
    theme: 'system'
  };

  var state = {
    settings: loadSettings(),
    history: [],          // [{role, content}]
    sending: false,
    controller: null,
    active: null          // 正在流式输出的那条 assistant 消息
  };

  var els = {
    content: document.querySelector('.content'),
    welcome: $('welcome'),
    messages: $('messages'),
    input: $('input'),
    sendBtn: $('sendBtn'),
    thinkBtn: $('thinkBtn'),
    modelBtn: $('modelBtn'),
    modelName: $('modelName'),
    themeBtn: $('themeBtn'),
    settingsBtn: $('settingsBtn'),
    errorBar: $('errorBar'),
    errorText: $('errorText'),
    errorClose: $('errorClose'),
    // 设置
    settingsSheet: $('settingsSheet'),
    settingsBackdrop: $('settingsBackdrop'),
    settingsClose: $('settingsClose'),
    settingsSave: $('settingsSave'),
    keyInput: $('keyInput'),
    baseInput: $('baseInput'),
    modelInput: $('modelInput'),
    sysInput: $('sysInput'),
    thinkSwitch: $('thinkSwitch'),
    effortField: $('effortField'),
    themeChips: $('themeChips'),
    modelChips: $('modelChips'),
    effortChips: $('effortChips'),
    // 模型面板
    modelSheet: $('modelSheet'),
    modelBackdrop: $('modelBackdrop'),
    customModelBtn: $('customModelBtn')
  };

  /* ---------------- 设置存取 ---------------- */

  function loadSettings() {
    try {
      return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('yg.settings') || '{}'));
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }

  function saveSettings() {
    localStorage.setItem('yg.settings', JSON.stringify(state.settings));
  }

  /* ---------------- 主题 ---------------- */

  var media = window.matchMedia('(prefers-color-scheme: dark)');

  function isDark() {
    if (state.settings.theme === 'dark') return true;
    if (state.settings.theme === 'light') return false;
    return media.matches;
  }

  function applyTheme() {
    var dark = isDark();
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    if (window.Android && window.Android.setDark) {
      try { window.Android.setDark(dark); } catch (e) { /* 预览环境忽略 */ }
    }
    syncSettingUI();
  }

  media.addEventListener('change', function () {
    if (state.settings.theme === 'system') applyTheme();
  });

  /* ---------------- 界面同步 ---------------- */

  function shortModelName(model) {
    if (model === 'deepseek-flash') return 'Flash';
    if (model === 'deepseek-v4-pro') return 'V4 Pro';
    return model;
  }

  function syncSettingUI() {
    els.modelName.textContent = shortModelName(state.settings.model);
    els.thinkBtn.classList.toggle('selected', !!state.settings.thinking);
    els.keyInput.value = state.settings.apiKey;
    els.baseInput.value = state.settings.baseUrl;
    els.modelInput.value = state.settings.model;
    els.sysInput.value = state.settings.systemPrompt;
    els.thinkSwitch.setAttribute('aria-checked', String(!!state.settings.thinking));
    els.effortField.hidden = !state.settings.thinking;

    markChips(els.themeChips, 'themeMode', state.settings.theme);
    markChips(els.modelChips, 'modelChip', state.settings.model);
    markChips(els.effortChips, 'effort', state.settings.effort);

    Array.prototype.forEach.call(document.querySelectorAll('.sheet-item[data-model]'), function (btn) {
      btn.classList.toggle('selected', btn.dataset.model === state.settings.model);
    });
  }

  function markChips(container, key, value) {
    Array.prototype.forEach.call(container.querySelectorAll('.chip'), function (btn) {
      btn.classList.toggle('selected', btn.dataset[key] === value);
    });
  }

  function updateSendButton() {
    var hasText = els.input.value.trim().length > 0;
    els.sendBtn.disabled = !hasText && !state.sending;
    els.sendBtn.classList.toggle('sending', state.sending);
    els.sendBtn.setAttribute('aria-label', state.sending ? '停止' : '发送');
  }

  function autosize() {
    els.input.style.height = 'auto';
    els.input.style.height = Math.min(els.input.scrollHeight, 160) + 'px';
  }

  function showError(text) {
    if (!text) text = '请求失败';
    els.errorText.textContent = text;
    els.errorBar.hidden = false;
  }

  function hideError() {
    els.errorBar.hidden = true;
  }

  function setHasMessages(has) {
    els.content.classList.toggle('has-messages', has);
  }

  function scrollToBottom(force) {
    var m = els.messages;
    var nearBottom = m.scrollHeight - m.scrollTop - m.clientHeight < 96;
    if (force || nearBottom) {
      m.scrollTop = m.scrollHeight;
    }
  }

  /* ---------------- 消息渲染 ---------------- */

  function appendUserMessage(text) {
    var row = document.createElement('div');
    row.className = 'msg user';
    var bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.textContent = text;
    row.appendChild(bubble);
    els.messages.appendChild(row);
  }

  function appendAssistantMessage() {
    var el = document.createElement('div');
    el.className = 'msg assistant';

    var thinking = document.createElement('div');
    thinking.className = 'thinking';
    thinking.hidden = true;
    thinking.innerHTML =
      '<div class="thinking-head">' +
        '<span class="thinking-dot"></span>' +
        '<span class="thinking-title">正在思考…</span>' +
        '<svg class="ico tiny chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>' +
      '</div>' +
      '<div class="thinking-body"><div><div class="thinking-text"></div></div></div>';

    var contentEl = document.createElement('div');
    contentEl.className = 'assistant-text';

    var dots = document.createElement('div');
    dots.className = 'dots';
    dots.innerHTML = '<i></i><i></i><i></i>';

    el.appendChild(thinking);
    el.appendChild(contentEl);
    el.appendChild(dots);
    els.messages.appendChild(el);

    var handle = {
      el: el,
      thinking: thinking,
      thinkingHead: thinking.querySelector('.thinking-head'),
      thinkingTitle: thinking.querySelector('.thinking-title'),
      thinkingText: thinking.querySelector('.thinking-text'),
      contentEl: contentEl,
      dots: dots,
      reasoning: '',
      content: '',
      seconds: null,
      streaming: true,
      open: false
    };

    handle.thinkingHead.addEventListener('click', function () {
      handle.open = !handle.open;
      handle.thinking.classList.toggle('open', handle.open);
    });

    state.active = handle;
    return handle;
  }

  function thinkingTitleFor(handle) {
    if (handle.streaming && !handle.content) return '正在思考…';
    if (handle.streaming) return '已深度思考';
    return handle.seconds != null
      ? '已深度思考（用时 ' + handle.seconds + ' 秒）'
      : '已深度思考';
  }

  var flushQueued = false;

  function scheduleFlush() {
    if (flushQueued) return;
    flushQueued = true;
    requestAnimationFrame(function () {
      flushQueued = false;
      flush();
    });
  }

  function flush() {
    var handle = state.active;
    if (!handle) return;

    if (handle.reasoning) {
      handle.thinking.hidden = false;
      handle.thinkingText.textContent = handle.reasoning;
      handle.thinking.classList.toggle('thinking-live', handle.streaming && !handle.content);
    }

    if (handle.content) {
      handle.contentEl.textContent = handle.content;
      handle.dots.hidden = true;
      handle.thinking.classList.remove('thinking-live');
      handle.thinkingTitle.textContent = thinkingTitleFor(handle);
    } else if (!handle.streaming) {
      handle.dots.hidden = true;
    }

    scrollToBottom(false);
  }

  /* ---------------- 发送 ---------------- */

  function setSendingUI(sending) {
    els.sendBtn.classList.toggle('sending', sending);
    if (sending) {
      els.sendBtn.disabled = false;
    } else {
      updateSendButton();
    }
  }

  function stopStreaming() {
    if (state.controller) {
      state.controller.abort();
      state.controller = null;
    }
  }

  async function send() {
    var text = els.input.value.trim();
    if (!text || state.sending) return;

    if (!state.settings.apiKey) {
      showError('先去「设置」里填 API Key');
      openSettings();
      return;
    }

    hideError();
    els.input.value = '';
    autosize();
    state.sending = true;
    setSendingUI(true);

    state.history.push({ role: 'user', content: text });
    appendUserMessage(text);
    setHasMessages(true);

    var handle = appendAssistantMessage();
    handle.streaming = true;
    flush();
    scrollToBottom(true);

    var payloadMessages = [];
    if (state.settings.systemPrompt.trim()) {
      payloadMessages.push({ role: 'system', content: state.settings.systemPrompt.trim() });
    }
    payloadMessages = payloadMessages.concat(state.history.map(function (m) {
      return { role: m.role, content: m.content };
    }));

    var body = {
      model: state.settings.model.trim() || 'deepseek-flash',
      stream: true,
      messages: payloadMessages,
      thinking: { type: state.settings.thinking ? 'enabled' : 'disabled' }
    };
    if (state.settings.thinking) {
      body.reasoning_effort = state.settings.effort;
    }

    var url = state.settings.baseUrl.trim().replace(/\/+$/, '') + '/chat/completions';
    var startedAt = performance.now();
    var firstContentAt = null;
    state.controller = new AbortController();

    try {
      var response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          'Authorization': 'Bearer ' + state.settings.apiKey.trim()
        },
        body: JSON.stringify(body),
        signal: state.controller.signal
      });

      if (!response.ok) {
        var detail = '';
        try { detail = (await response.text()).slice(0, 500); } catch (e) { /* ignore */ }
        throw new Error('HTTP ' + response.status + (detail ? '\n' + detail : ''));
      }
      if (!response.body) {
        throw new Error('当前 WebView 不支持流式读取，换用系统 WebView 更新试试');
      }

      var reader = response.body.getReader();
      var decoder = new TextDecoder();
      var buffer = '';

      while (true) {
        var chunk = await reader.read();
        if (chunk.done) break;

        buffer += decoder.decode(chunk.value, { stream: true });

        var newline;
        while ((newline = buffer.indexOf('\n')) >= 0) {
          var line = buffer.slice(0, newline).replace(/\r$/, '');
          buffer = buffer.slice(newline + 1);
          if (line.indexOf('data:') !== 0) continue;

          var data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;

          var json;
          try { json = JSON.parse(data); } catch (e) { continue; }

          var delta = json.choices && json.choices[0] && json.choices[0].delta;
          if (!delta) continue;

          if (delta.reasoning_content) {
            handle.reasoning += delta.reasoning_content;
            scheduleFlush();
          }
          if (delta.content) {
            if (firstContentAt === null) firstContentAt = performance.now();
            handle.content += delta.content;
            scheduleFlush();
          }
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        // 用户点了停止，保留已生成内容
      } else {
        showError((err && err.message) ? err.message : '请求失败');
        if (!handle.content && !handle.reasoning) {
          handle.el.remove();
          state.history.pop();
        }
      }
    } finally {
      handle.streaming = false;
      handle.seconds = Math.max(1, Math.round(((firstContentAt || performance.now()) - startedAt) / 1000));
      flush();
      handle.thinkingTitle.textContent = thinkingTitleFor(handle);
      handle.thinking.classList.remove('thinking-live');

      if (handle.content) {
        state.history.push({ role: 'assistant', content: handle.content });
      }

      state.sending = false;
      state.controller = null;
      setSendingUI(false);
      updateSendButton();
      scrollToBottom(true);
    }
  }

  /* ---------------- 弹层 ---------------- */

  function openSettings() {
    syncSettingUI();
    els.settingsBackdrop.classList.add('open');
    els.settingsSheet.classList.add('open');
  }

  function closeSettings() {
    els.settingsBackdrop.classList.remove('open');
    els.settingsSheet.classList.remove('open');
  }

  function openModelSheet() {
    els.modelBackdrop.classList.add('open');
    els.modelSheet.classList.add('open');
  }

  function closeModelSheet() {
    els.modelBackdrop.classList.remove('open');
    els.modelSheet.classList.remove('open');
  }

  function saveSettingsFromForm() {
    state.settings.apiKey = els.keyInput.value.trim();
    state.settings.baseUrl = els.baseInput.value.trim() || DEFAULTS.baseUrl;
    state.settings.model = els.modelInput.value.trim() || DEFAULTS.model;
    state.settings.systemPrompt = els.sysInput.value;
    saveSettings();
    syncSettingUI();
    closeSettings();
  }

  /* ---------------- 事件绑定 ---------------- */

  els.input.addEventListener('input', function () {
    autosize();
    updateSendButton();
  });

  els.input.addEventListener('focus', function () {
    setTimeout(function () { scrollToBottom(true); }, 120);
  });

  els.sendBtn.addEventListener('click', function () {
    if (state.sending) {
      stopStreaming();
    } else {
      send();
    }
  });

  els.thinkBtn.addEventListener('click', function () {
    state.settings.thinking = !state.settings.thinking;
    saveSettings();
    syncSettingUI();
  });

  els.themeBtn.addEventListener('click', function () {
    state.settings.theme = isDark() ? 'light' : 'dark';
    saveSettings();
    applyTheme();
  });

  els.settingsBtn.addEventListener('click', openSettings);
  els.settingsClose.addEventListener('click', closeSettings);
  els.settingsBackdrop.addEventListener('click', closeSettings);
  els.settingsSave.addEventListener('click', saveSettingsFromForm);

  els.modelBtn.addEventListener('click', openModelSheet);
  els.modelBackdrop.addEventListener('click', closeModelSheet);
  els.customModelBtn.addEventListener('click', function () {
    closeModelSheet();
    openSettings();
  });

  els.errorClose.addEventListener('click', hideError);

  Array.prototype.forEach.call(els.modelSheet.querySelectorAll('.sheet-item[data-model]'), function (btn) {
    btn.addEventListener('click', function () {
      state.settings.model = btn.dataset.model;
      saveSettings();
      syncSettingUI();
      closeModelSheet();
    });
  });

  Array.prototype.forEach.call(els.themeChips.querySelectorAll('.chip'), function (btn) {
    btn.addEventListener('click', function () {
      state.settings.theme = btn.dataset.themeMode;
      saveSettings();
      applyTheme();
    });
  });

  Array.prototype.forEach.call(els.modelChips.querySelectorAll('.chip'), function (btn) {
    btn.addEventListener('click', function () {
      state.settings.model = btn.dataset.modelChip;
      els.modelInput.value = state.settings.model;
      saveSettings();
      syncSettingUI();
    });
  });

  Array.prototype.forEach.call(els.effortChips.querySelectorAll('.chip'), function (btn) {
    btn.addEventListener('click', function () {
      state.settings.effort = btn.dataset.effort;
      saveSettings();
      syncSettingUI();
    });
  });

  els.thinkSwitch.addEventListener('click', function () {
    state.settings.thinking = !state.settings.thinking;
    saveSettings();
    syncSettingUI();
  });

  /* ---------------- 启动 ---------------- */

  applyTheme();
  autosize();
  updateSendButton();
  setHasMessages(false);
  hideError();

  /* 启动加载层：等首屏绘制完成 + 最短停留，然后淡出 */
  (function dismissBoot() {
    var boot = $('boot');
    if (!boot) return;
    var shownAt = performance.now();
    var MIN_VISIBLE = 380;

    function done() {
      var wait = Math.max(0, MIN_VISIBLE - (performance.now() - shownAt));
      setTimeout(function () {
        boot.classList.add('done');
        setTimeout(function () { boot.remove(); }, 420);
      }, wait);
    }

    if (document.readyState === 'complete') {
      requestAnimationFrame(done);
    } else {
      window.addEventListener('load', function () { requestAnimationFrame(done); });
    }
  })();
})();
