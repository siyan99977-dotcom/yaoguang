/* ===========================================================
   神羽·瑶光 —— 多 Provider / 多 Key 模块
   暴露：
     window.Providers = { list, getActive, setActive, save, remove, maskKey }
     window.renderProviders(container)
   - 数据只保存在本机 localStorage：
       yg.providers        数组 [{ id, name, baseUrl, apiKey, model, createdAt }]
       yg.activeProvider   当前 Provider 的 id
   - 不发起任何网络请求，不上传 Key
   - 不依赖 app.js 内部变量/函数，可单独加载
   =========================================================== */

(function () {
  'use strict';

  if (window.Providers && typeof window.renderProviders === 'function') return;

  var STORE_PROVIDERS = 'yg.providers';
  var STORE_ACTIVE = 'yg.activeProvider';
  var CHANGE_EVENT = 'yg:providers-changed';
  var DEFAULT_MODEL = '';
  var KEY_MASK = '••••••';

  /* ---------------- 基础工具 ---------------- */

  function createElement(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function str(value) {
    return value == null ? '' : String(value).trim();
  }

  function emitChange(source) {
    try {
      var event;
      if (typeof window.CustomEvent === 'function') {
        event = new window.CustomEvent(CHANGE_EVENT, {
          detail: { source: source || 'api', active: getActive() }
        });
      } else {
        event = document.createEvent('CustomEvent');
        event.initCustomEvent(CHANGE_EVENT, false, false, {
          source: source || 'api', active: getActive()
        });
      }
      window.dispatchEvent(event);
    } catch (e) { /* 事件仅用于通知，失败不影响数据 */ }
  }

  function generateId() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ---------------- 读写 localStorage ---------------- */

  function normalizeProvider(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var id = str(raw.id);
    if (!id) return null;
    var createdAt = Number(raw.createdAt);
    return {
      id: id,
      name: str(raw.name),
      baseUrl: str(raw.baseUrl),
      apiKey: str(raw.apiKey),
      model: str(raw.model),
      createdAt: isFinite(createdAt) && createdAt > 0 ? createdAt : 0
    };
  }

  function readProviders() {
    var parsed;
    try {
      parsed = JSON.parse(localStorage.getItem(STORE_PROVIDERS) || '[]');
    } catch (e) {
      return [];
    }
    if (!Array.isArray(parsed)) return [];
    var list = [];
    parsed.forEach(function (item) {
      var normalized = normalizeProvider(item);
      if (normalized) list.push(normalized);
    });
    return list;
  }

  function writeProviders(list) {
    try {
      localStorage.setItem(STORE_PROVIDERS, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  function readActiveId() {
    try {
      return str(localStorage.getItem(STORE_ACTIVE));
    } catch (e) {
      return '';
    }
  }

  function writeActiveId(id) {
    try {
      if (id) localStorage.setItem(STORE_ACTIVE, id);
      else localStorage.removeItem(STORE_ACTIVE);
      return true;
    } catch (e) {
      return false;
    }
  }

  function findById(list, id) {
    if (!id) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  /* ---------------- 对外 API ---------------- */

  function list() {
    return readProviders().map(function (item) {
      return Object.assign({}, item);
    });
  }

  function getActive() {
    var all = readProviders();
    if (!all.length) {
      if (readActiveId()) writeActiveId('');
      return null;
    }
    var active = findById(all, readActiveId());
    if (!active) {
      // 当前 id 失效（被删除 / 旧数据）：自动回退到第一个 Provider
      active = all[0];
      writeActiveId(active.id);
    }
    return Object.assign({}, active);
  }

  function setActive(id) {
    var all = readProviders();
    var nextId = str(id);
    if (!nextId) {
      if (writeActiveId('')) emitChange('api');
      return true;
    }
    var target = findById(all, nextId);
    if (!target) return false;
    if (!writeActiveId(target.id)) return false;
    emitChange('api');
    return true;
  }

  /**
   * 新增或更新一个 Provider。
   * @param {Object} item { id?, name, baseUrl, apiKey, model }
   * @returns {Object|null} 保存后的完整记录；Base URL 为空或写入失败时返回 null
   */
  function save(item) {
    if (!item || typeof item !== 'object') return null;

    var all = readProviders();
    var baseUrl = str(item.baseUrl);
    if (!baseUrl) return null;
    // 兼容用户直接粘贴完整接口地址 / 末尾多余的斜杠
    baseUrl = baseUrl.replace(/\/chat\/completions\/?$/i, '');
    if (!/^https?:\/\//i.test(baseUrl)) baseUrl = 'https://' + baseUrl;
    baseUrl = baseUrl.replace(/\/+$/, '');

    var id = str(item.id);
    var existing = id ? findById(all, id) : null;
    var record = {
      id: existing ? existing.id : (id || generateId()),
      name: str(item.name),
      baseUrl: baseUrl,
      apiKey: str(item.apiKey),
      model: str(item.model) || DEFAULT_MODEL,
      createdAt: existing && existing.createdAt
        ? existing.createdAt
        : (Number(item.createdAt) > 0 ? Number(item.createdAt) : Date.now())
    };
    if (!record.name) record.name = hostName(record.baseUrl) || '未命名 Provider';

    if (existing) {
      var index = all.indexOf(existing);
      all[index] = record;
    } else {
      all.push(record);
    }
    if (!writeProviders(all)) return null;

    // 第一个 Provider 自动设为当前，避免存完还不能用
    var activeId = readActiveId();
    if (!findById(all, activeId)) writeActiveId(record.id);
    emitChange('api');
    return Object.assign({}, record);
  }

  function remove(id) {
    var targetId = str(id);
    if (!targetId) return false;
    var all = readProviders();
    var next = all.filter(function (item) { return item.id !== targetId; });
    if (next.length === all.length) return false;
    if (!writeProviders(next)) return false;

    if (readActiveId() === targetId) {
      writeActiveId(next.length ? next[0].id : '');
    }
    emitChange('api');
    return true;
  }

  function maskKey(key) {
    var value = str(key);
    if (!value) return '';
    if (value.length <= 8) return KEY_MASK;
    return value.slice(0, 4) + KEY_MASK + value.slice(-4);
  }

  function hostName(url) {
    var match = /^https?:\/\/([^/?#]+)/i.exec(str(url));
    return match ? match[1] : '';
  }

  window.Providers = {
    list: list,
    getActive: getActive,
    setActive: setActive,
    save: save,
    remove: remove,
    maskKey: maskKey,
    DEFAULT_MODEL: DEFAULT_MODEL
  };

  /* ---------------- 管理界面 ---------------- */

  var mounted = null;     // { container, render, destroy }
  var suppressEvent = false;

  function withSuppress(fn) {
    suppressEvent = true;
    try {
      return fn();
    } finally {
      suppressEvent = false;
    }
  }

  function resolveContainer(container) {
    if (typeof container === 'string') {
      try { return document.querySelector(container); } catch (e) { return null; }
    }
    return container && container.nodeType === 1 ? container : null;
  }

  function renderProviders(container) {
    var root = resolveContainer(container);
    if (!root) return null;

    var ui = {
      editingId: '',
      showForm: false,
      showKey: false,
      status: '',
      statusTimer: null
    };

    var statusSeq = 0;

    function clearStatusTimer() {
      statusSeq += 1;
      if (ui.statusTimer) {
        clearTimeout(ui.statusTimer);
        ui.statusTimer = null;
      }
    }

    function statusNode() {
      return root ? root.querySelector('.providers-status') : null;
    }

    // 只更新状态文字，不整页重绘，避免打断正在输入的 Provider 表单
    function flash(message) {
      ui.status = message;
      statusSeq += 1;
      var seq = statusSeq;
      if (ui.statusTimer) {
        clearTimeout(ui.statusTimer);
        ui.statusTimer = null;
      }
      var node = statusNode();
      if (!node) {
        var head = root ? root.querySelector('.providers-head') : null;
        if (head) head.appendChild(createElement('div', 'providers-status', message));
      } else {
        node.textContent = message;
      }
      ui.statusTimer = setTimeout(function () {
        ui.statusTimer = null;
        if (seq !== statusSeq) return;
        ui.status = '';
        var current = statusNode();
        if (current && current.parentNode) current.parentNode.removeChild(current);
      }, 2600);
    }

    function currentActiveId() {
      var active = getActive();
      return active ? active.id : '';
    }

    function resetForm() {
      ui.editingId = '';
      ui.showForm = false;
      ui.showKey = false;
    }

    function beginCreate() {
      ui.editingId = '';
      ui.showForm = true;
      ui.showKey = false;
      render();
      focusFirstInput();
    }

    function beginEdit(provider) {
      if (!provider) return;
      ui.editingId = provider.id;
      ui.showForm = true;
      ui.showKey = false;
      render();
      focusFirstInput();
    }

    function focusFirstInput() {
      var input = root.querySelector('.providers-input');
      if (input && typeof input.focus === 'function') {
        try { input.focus(); } catch (e) { /* ignore */ }
      }
    }

    function renderHead(wrap) {
      var head = createElement('div', 'providers-head');
      head.appendChild(createElement('div', 'providers-title', '多 Provider 管理'));
      head.appendChild(createElement('div', 'providers-sub',
        '每套 Base URL / API Key / 模型独立保存，只存在本机 localStorage，不会上传。'));
      if (ui.status) head.appendChild(createElement('div', 'providers-status', ui.status));
      wrap.appendChild(head);
    }

    function renderMetaRow(parent, label, value, mono) {
      var row = createElement('div', 'providers-meta-row');
      row.appendChild(createElement('span', 'providers-meta-key', label));
      row.appendChild(createElement('span',
        'providers-meta-value' + (mono ? ' is-mono' : ''), value));
      parent.appendChild(row);
    }

    function renderCard(parent, provider, activeId) {
      var isActive = provider.id === activeId;
      var card = createElement('div', 'providers-card' + (isActive ? ' is-active' : ''));
      card.dataset.providerId = provider.id;

      var head = createElement('div', 'providers-card-head');
      head.appendChild(createElement('div', 'providers-card-name',
        provider.name || '未命名 Provider'));
      if (isActive) head.appendChild(createElement('span', 'providers-badge', '当前'));
      card.appendChild(head);

      var meta = createElement('div', 'providers-meta');
      renderMetaRow(meta, 'Base URL', provider.baseUrl || '—', true);
      renderMetaRow(meta, '模型', provider.model || '沿用当前模型');
      renderMetaRow(meta, 'API Key',
        provider.apiKey ? maskKey(provider.apiKey) : '未填写（部分本地服务无需 Key）', true);
      card.appendChild(meta);

      var actions = createElement('div', 'providers-card-actions');

      var useBtn = createElement('button', 'providers-btn is-primary',
        isActive ? '使用中' : '设为当前');
      useBtn.type = 'button';
      if (isActive) {
        useBtn.disabled = true;
      } else {
        useBtn.addEventListener('click', function () {
          if (withSuppress(function () { return setActive(provider.id); })) {
            flash('已切换到「' + (provider.name || '未命名 Provider') + '」');
          } else {
            flash('切换失败，请重试');
          }
          render();
        });
      }
      actions.appendChild(useBtn);

      var editBtn = createElement('button', 'providers-btn', '编辑');
      editBtn.type = 'button';
      editBtn.addEventListener('click', function () {
        beginEdit(provider);
      });
      actions.appendChild(editBtn);

      var removeBtn = createElement('button', 'providers-btn is-danger', '删除');
      removeBtn.type = 'button';
      removeBtn.addEventListener('click', function () {
        var name = provider.name || '未命名 Provider';
        var ok;
        try {
          ok = window.confirm('删除 Provider「' + name + '」？此操作不可撤销。');
        } catch (e) {
          ok = true;
        }
        if (!ok) return;
        if (withSuppress(function () { return remove(provider.id); })) {
          flash('已删除「' + name + '」');
        } else {
          flash('删除失败，请重试');
        }
        if (ui.editingId === provider.id) resetForm();
        render();
      });
      actions.appendChild(removeBtn);

      card.appendChild(actions);
      parent.appendChild(card);
    }

    function renderList(wrap) {
      var providers = list();
      var activeId = currentActiveId();
      if (!providers.length) {
        wrap.appendChild(createElement('div', 'providers-empty',
          '还没有 Provider。点击下方「新增 Provider」，填入 Base URL、API Key 和模型即可。'));
        return;
      }
      var listNode = createElement('div', 'providers-list');
      providers.forEach(function (provider) {
        renderCard(listNode, provider, activeId);
      });
      wrap.appendChild(listNode);
    }

    function buildForm(provider) {
      var isEdit = !!(provider && provider.id);
      var form = createElement('div', 'providers-form');
      form.appendChild(createElement('div', 'providers-form-title',
        isEdit ? '编辑 Provider' : '新增 Provider'));

      var values = provider || {
        name: '', baseUrl: '', apiKey: '', model: ''
      };

      function field(labelText, input, hintText) {
        var label = createElement('label', 'providers-field');
        label.appendChild(createElement('span', 'providers-label', labelText));
        label.appendChild(input);
        if (hintText) label.appendChild(createElement('span', 'providers-hint', hintText));
        form.appendChild(label);
        return label;
      }

      var nameInput = createElement('input', 'providers-input');
      nameInput.type = 'text';
      nameInput.placeholder = '例如：DeepSeek 官方';
      nameInput.autocomplete = 'off';
      nameInput.value = values.name || '';
      field('名称（可留空，自动取域名）', nameInput);

      var baseInput = createElement('input', 'providers-input');
      baseInput.type = 'url';
      baseInput.inputMode = 'url';
      baseInput.placeholder = 'https://api.deepseek.com';
      baseInput.autocomplete = 'off';
      baseInput.spellcheck = false;
      baseInput.value = values.baseUrl || '';
      field('Base URL', baseInput,
        '只写域名即可；请求地址 = Base URL + /chat/completions，末尾 / 会自动去掉。');

      var keyRow = createElement('div', 'providers-key-row');
      var keyInput = createElement('input', 'providers-input');
      keyInput.type = 'password';
      keyInput.placeholder = 'sk-...（可留空）';
      keyInput.autocomplete = 'off';
      keyInput.spellcheck = false;
      keyInput.value = values.apiKey || '';
      var keyToggle = createElement('button', 'providers-btn providers-key-toggle', '显示');
      keyToggle.type = 'button';
      keyToggle.addEventListener('click', function () {
        var show = keyInput.type === 'password';
        keyInput.type = show ? 'text' : 'password';
        keyToggle.textContent = show ? '隐藏' : '显示';
      });
      keyRow.appendChild(keyInput);
      keyRow.appendChild(keyToggle);
      field('API Key', keyRow, '只保存在本机，不会随备份导出，也不会发给除该 Base URL 以外的服务。');

      var modelInput = createElement('input', 'providers-input');
      modelInput.type = 'text';
      modelInput.placeholder = 'deepseek-chat';
      modelInput.autocomplete = 'off';
      modelInput.spellcheck = false;
      modelInput.value = values.model || '';
      field('模型（可留空，沿用 App 当前模型）', modelInput);

      var errorNode = createElement('div', 'providers-error');
      errorNode.hidden = true;
      form.appendChild(errorNode);

      function showError(message) {
        errorNode.textContent = message;
        errorNode.hidden = false;
      }

      var actions = createElement('div', 'providers-form-actions');

      var saveBtn = createElement('button', 'providers-btn is-primary', '保存');
      saveBtn.type = 'button';
      saveBtn.addEventListener('click', function () {
        var saved = withSuppress(function () {
          return save({
            id: isEdit ? provider.id : '',
            name: nameInput.value,
            baseUrl: baseInput.value,
            apiKey: keyInput.value,
            model: modelInput.value
          });
        });
        if (!saved) {
          showError('保存失败：请填写有效的 Base URL（例如 https://api.deepseek.com）。');
          return;
        }
        resetForm();
        flash('已保存「' + saved.name + '」');
        render();
      });
      actions.appendChild(saveBtn);

      var cancelBtn = createElement('button', 'providers-btn', '取消');
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', function () {
        resetForm();
        render();
      });
      actions.appendChild(cancelBtn);
      form.appendChild(actions);

      nameInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') { event.preventDefault(); saveBtn.click(); }
      });
      baseInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') { event.preventDefault(); saveBtn.click(); }
      });
      keyInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') { event.preventDefault(); saveBtn.click(); }
      });
      modelInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') { event.preventDefault(); saveBtn.click(); }
      });

      return form;
    }

    function renderForm(wrap) {
      if (!ui.showForm) return;
      var editing = ui.editingId ? findById(readProviders(), ui.editingId) : null;
      wrap.appendChild(buildForm(editing));
    }

    function renderActions(wrap) {
      var row = createElement('div', 'providers-actions-row');
      var btn = createElement('button', 'providers-btn is-primary providers-add-btn',
        ui.showForm ? '收起表单' : '新增 Provider');
      btn.type = 'button';
      btn.addEventListener('click', function () {
        if (ui.showForm) {
          resetForm();
          render();
        } else {
          beginCreate();
        }
      });
      row.appendChild(btn);
      wrap.appendChild(row);
    }

    function render() {
      if (!mounted || mounted.container !== root) return;
      root.textContent = '';
      var wrap = createElement('div', 'providers');
      renderHead(wrap);
      renderForm(wrap);
      renderList(wrap);
      renderActions(wrap);
      root.appendChild(wrap);
    }

    function onExternalChange(event) {
      if (suppressEvent) return;
      if (event && event.detail && event.detail.source === 'ui') return;
      if (!mounted || mounted.container !== root) return;
      if (ui.showForm) {
        // 表单正在输入时只刷新状态文字，避免打断用户
        flash('Provider 列表已更新');
        return;
      }
      render();
    }

    function destroy() {
      clearStatusTimer();
      statusSeq += 1;
      window.removeEventListener(CHANGE_EVENT, onExternalChange);
      if (root) root.textContent = '';
      if (mounted && mounted.container === root) mounted = null;
    }

    if (mounted && mounted.container === root) {
      // 同一容器重复渲染：沿用原实例，直接刷新
      mounted.render();
      return mounted;
    }
    if (mounted && mounted.destroy) mounted.destroy();

    mounted = { container: root, render: render, refresh: render, destroy: destroy };
    window.addEventListener(CHANGE_EVENT, onExternalChange);
    render();
    return mounted;
  }

  window.renderProviders = renderProviders;
})();
