/* ===========================================================
   神羽·瑶光 —— 前端逻辑（纯 JS，无框架）
   - 流式请求：POST {baseUrl}/chat/completions，SSE 解析
   - 会话历史：localStorage（本机保存，不上传）
   - 图片：原生选择器 → base64 data URL → image_url 内容块
   =========================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var DEFAULTS = {
    apiKey: '',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-flash',
    systemPrompt: '',
    privatePrompt: '',
    thinking: true,
    effort: 'max',
    theme: 'system',
    font: 'system',
    customFontName: '',
    customFontUrl: '',
    fontSize: 'standard',
    accent: 'blue',
    displayMode: 'normal',
    language: 'zh-CN',
    disguise: 'normal',
    memoryEnabled: true,
    activeCardId: '',
    deviceCmd: false,
    deviceMode: 'auto',
    autoCompact: true,
    gesturesEnabled: true,
    gestureAnimation: true,
    autoUpdate: true,
    preloadStarMap: true,
    search: false
  };

  var STORE_SETTINGS = 'yg.settings';
  var STORE_SESSIONS = 'yg.sessions';
  var STORE_CURRENT = 'yg.current';
  var STORE_MODELS = 'yg.models';
  var STORE_MODEL_STATUS = 'yg.modelStatus';
  var STORE_GROUPS = 'yg.groups';
  var STORE_GROUP_COLLAPSE = 'yg.groupCollapse';
  var MAX_SESSIONS = 60;
  var MAX_MESSAGES = 200;
  var MAX_IMAGES_PER_MESSAGE = 4;
  var FIRST_BYTE_TIMEOUT = 120000;
  var IDLE_TIMEOUT = 90000;
  var COMPACT_PERCENT = 0.9;
  var COMPACT_MESSAGE_COUNT = 90;
  var COMPACT_KEEP_MESSAGES = 10;
  var COMPACT_BATCH_SIZE = 400;

  var EFFORT_LABELS = { low: '低', medium: '中', high: '高', xhigh: '极高', max: '最高' };

  var state = {
    settings: loadSettings(),
    sessions: loadSessions(),
    currentId: loadCurrentId(),
    models: loadModelsCache(),
    modelStatus: loadModelStatus(),
    cards: loadCards(),
    memories: loadMemories(),
    groups: loadGroups(),
    groupCollapse: loadGroupCollapse(),
    shellStatus: {},
    locationCard: null,
    lockBuffer: '',
    pinMode: 'setup',
    backgroundedAt: 0,
    permissionStatus: {},
    skyQuery: '',
    chatSearch: null,
    quote: null,
    knowledge: loadKnowledge(),
    textFilePurpose: '',
    groupSheetMode: 'manage',
    movingSessionId: null,
    pendingImages: [],
    pendingFiles: [],
    uploading: false,
    renderLimit: 60,
    diagResults: [],
    speakingIndex: null,
    autoScroll: true,
    preserveScroll: false,
    pickerTab: 'image',
    pickerPicked: { image: {}, doc: {} },
    imageList: null,
    imagesOffset: 0,
    imagesHasMore: true,
    dirItems: null,
    dirPath: '',
    dirParent: '',
    workspacePath: '',
    dirHasAccess: null,
    dirLoading: false,
    sending: false,
    compacting: false,
    controller: null,
    active: null,
    canRetry: false
  };

  var els = {
    content: document.querySelector('.content'),
    welcome: $('welcome'),
    messages: $('messages'),
    input: $('input'),
    sendBtn: $('sendBtn'),
    thinkBtn: $('thinkBtn'),
    searchBtn: $('searchBtn'),
    modelBtn: $('modelBtn'),
    modelName: $('modelName'),
    themeBtn: $('themeBtn'),
    settingsBtn: $('settingsBtn'),
    menuBtn: $('menuBtn'),
    attachBtn: $('attachBtn'),
    plusBackdrop: $('plusBackdrop'),
    plusSheet: $('plusSheet'),
    plusClose: $('plusClose'),
    plusFile: $('plusFile'),
    plusPhoto: $('plusPhoto'),
    plusCamera: $('plusCamera'),
    plusLocation: $('plusLocation'),
    filePicker: $('filePicker'),
    picker: $('picker'),
    pickerBackdrop: $('pickerBackdrop'),
    pickerBody: $('pickerBody'),
    pickerCount: $('pickerCount'),
    pickerBar: $('pickerBar'),
    pickerPath: $('pickerPath'),
    pickerUp: $('pickerUp'),
    pickerWorkspace: $('pickerWorkspace'),
    pickerConfirm: $('pickerConfirm'),
    pickerClose: $('pickerClose'),
    attachments: $('attachments'),
    contextLine: $('contextLine'),
    contextText: $('contextText'),
    contextFill: $('contextFill'),
    compactBtn: $('compactBtn'),
    errorBar: $('errorBar'),
    errorText: $('errorText'),
    errorClose: $('errorClose'),
    retryBtn: $('retryBtn'),
    drawer: $('drawer'),
    drawerBackdrop: $('drawerBackdrop'),
    sessionList: $('sessionList'),
    sessionSearch: $('sessionSearch'),
    sessionCount: $('sessionCount'),
    newChatBtn: $('newChatBtn'),
    toast: $('toast'),
    toastText: $('toastText'),
    toastAction: $('toastAction'),
    settingsPage: $('settingsPage'),
    settingsBack: $('settingsBack'),
    settingsBody: $('settingsBody'),
    aboutPage: $('aboutPage'),
    aboutBack: $('aboutBack'),
    aboutEntry: $('aboutEntry'),
    aboutVersion: $('aboutVersion'),
    settingsSave: $('settingsSave'),
    scrollBottomBtn: $('scrollBottomBtn'),
    keyInput: $('keyInput'),
    baseInput: $('baseInput'),
    modelInput: $('modelInput'),
    modelListSettings: $('modelListSettings'),
    refreshModels: $('refreshModels'),
    probeModels: $('probeModels'),
    importEntry: $('importEntry'),
    shareEntry: $('shareEntry'),
    sharePage: $('sharePage'),
    shareBack: $('shareBack'),
    shareInput: $('shareInput'),
    shareImportBtn: $('shareImportBtn'),
    privateChatBtn: $('privateChatBtn'),
    privateBanner: $('privateBanner'),
    endPrivateBtn: $('endPrivateBtn'),
    groupManageBtn: $('groupManageBtn'),
    groupBackdrop: $('groupBackdrop'),
    groupSheet: $('groupSheet'),
    groupSheetTitle: $('groupSheetTitle'),
    groupSheetBody: $('groupSheetBody'),
    groupSheetClose: $('groupSheetClose'),
    groupNameInput: $('groupNameInput'),
    groupCreateBtn: $('groupCreateBtn'),
    onboard: $('onboard'),
    onboardStep0: $('onboardStep0'),
    onboardStep1: $('onboardStep1'),
    onboardStep2: $('onboardStep2'),
    onboardStart: $('onboardStart'),
    agreeCheck: $('agreeCheck'),
    onboardAgree: $('onboardAgree'),
    onboardDecline: $('onboardDecline'),
    onboardFinish: $('onboardFinish'),
    onboardSkip: $('onboardSkip'),
    permList: $('permList'),
    resetSettingsBtn: $('resetSettingsBtn'),
    chatSearchBar: $('chatSearchBar'),
    chatSearchInfo: $('chatSearchInfo'),
    chatSearchPrev: $('chatSearchPrev'),
    chatSearchNext: $('chatSearchNext'),
    chatSearchClose: $('chatSearchClose'),
    memoryPage: $('memoryPage'),
    memorySkyPage: $('memorySkyPage'),
    skyBack: $('skyBack'),
    skyAdd: $('skyAdd'),
    skyCanvas: $('skyCanvas'),
    skyStage: $('skyStage'),
    skyCount: $('skyCount'),
    skySearch: $('skySearch'),
    skyList: $('skyList'),
    skyDetail: $('skyDetail'),
    skyDetailText: $('skyDetailText'),
    skyDetailMeta: $('skyDetailMeta'),
    skyDetailKicker: $('skyDetailKicker'),
    skyDetailClose: $('skyDetailClose'),
    skyDetailDelete: $('skyDetailDelete'),
    memoryBack: $('memoryBack'),
    memoryBody: $('memoryBody'),
    memoryEntrySub: $('memoryEntrySub'),
    memoryMapOverlay: $('memoryMapOverlay'),
    memoryMapFrame: $('memoryMapFrame'),
    memoryMapClose: $('memoryMapClose'),
    memoryMapManage: $('memoryMapManage'),
    memoryMapSplash: $('memoryMapSplash'),
    memoryEditBackdrop: $('memoryEditBackdrop'),
    memoryEditSheet: $('memoryEditSheet'),
    memoryEditText: $('memoryEditText'),
    memoryEditCancel: $('memoryEditCancel'),
    memoryEditSave: $('memoryEditSave'),
    knowledgePage: $('knowledgePage'),
    branchTreeBackdrop: $('branchTreeBackdrop'),
    branchTreeSheet: $('branchTreeSheet'),
    branchTreeBody: $('branchTreeBody'),
    branchTreeClose: $('branchTreeClose'),
    memoryGateBackdrop: $('memoryGateBackdrop'),
    memoryGateSheet: $('memoryGateSheet'),
    memoryGateBody: $('memoryGateBody'),
    providersBody: $('providersBody'),
    searchBody: $('searchBody'),
    knowledgeBack: $('knowledgeBack'),
    knowledgeBody: $('knowledgeBody'),
    knowledgeEntrySub: $('knowledgeEntrySub'),
    privacyPage: $('privacyPage'),
    privacyBack: $('privacyBack'),
    privacyBody: $('privacyBody'),
    privacyImportEntries: $('privacyImportEntries'),
    lockSwitch: $('lockSwitch'),
    lockHint: $('lockHint'),
    changeLockPinBtn: $('changeLockPinBtn'),
    exportBackupBtn: $('exportBackupBtn'),
    importBackupBtn: $('importBackupBtn'),
    disguiseChips: $('disguiseChips'),
    lockOverlay: $('lockOverlay'),
    lockDots: $('lockDots'),
    lockError: $('lockError'),
    lockPad: $('lockPad'),
    lockUnlockBtn: $('lockUnlockBtn'),
    lockBiometric: $('lockBiometric'),
    pinBackdrop: $('pinBackdrop'),
    pinSheet: $('pinSheet'),
    pinTitle: $('pinTitle'),
    pinInput: $('pinInput'),
    pinInput2: $('pinInput2'),
    pinCancel: $('pinCancel'),
    pinOk: $('pinOk'),
    devicePage: $('devicePage'),
    deviceBack: $('deviceBack'),
    deviceBody: $('deviceBody'),
    deviceEntrySub: $('deviceEntrySub'),
    confirmBackdrop: $('confirmBackdrop'),
    confirmSheet: $('confirmSheet'),
    confirmTitle: $('confirmTitle'),
    confirmRisk: $('confirmRisk'),
    confirmCmd: $('confirmCmd'),
    confirmOk: $('confirmOk'),
    confirmCancel: $('confirmCancel'),
    cameraOverlay: $('cameraOverlay'),
    cameraVideo: $('cameraVideo'),
    cameraStatus: $('cameraStatus'),
    cameraClose: $('cameraClose'),
    cameraSwitch: $('cameraSwitch'),
    cameraShutter: $('cameraShutter'),
    cameraSystem: $('cameraSystem'),
    diagnoseEntry: $('diagnoseEntry'),
    diagnosePage: $('diagnosePage'),
    diagnoseBack: $('diagnoseBack'),
    diagnoseBody: $('diagnoseBody'),
    diagnoseCopy: $('diagnoseCopy'),
    importPromptBtn: $('importPromptBtn'),
    clearPromptBtn: $('clearPromptBtn'),
    pickerTitle: $('pickerTitle'),
    sysInput: $('sysInput'),
    privatePromptInput: $('privatePromptInput'),
    thinkSwitch: $('thinkSwitch'),
    compactSwitch: $('compactSwitch'),
    gestureSwitch: $('gestureSwitch'),
    gestureAnimSwitch: $('gestureAnimSwitch'),
    updateSwitch: $('updateSwitch'),
    preloadSwitch: $('preloadSwitch'),
    checkUpdateBtn: $('checkUpdateBtn'),
    effortField: $('effortField'),
    themeChips: $('themeChips'),
    fontChips: $('fontChips'),
    fontSizeChips: $('fontSizeChips'),
    displayModeChips: $('displayModeChips'),
    quoteBar: $('quoteBar'),
    quoteText: $('quoteText'),
    quoteClose: $('quoteClose'),
    exportPdfBtn: $('exportPdfBtn'),
    settingsHub: $('settingsHub'),
    settingsSearch: $('settingsSearch'),
    balanceText: $('balanceText'),
    balanceStatus: $('balanceStatus'),
    balanceRefresh: $('balanceRefresh'),
    keepAliveHint: $('keepAliveHint'),
    keepAliveBtn: $('keepAliveBtn'),
    batteryOptBtn: $('batteryOptBtn'),
    languageChips: $('languageChips'),
    accentChips: $('accentChips'),
    micBtn: $('micBtn'),
    importFontBtn: $('importFontBtn'),
    clearFontBtn: $('clearFontBtn'),
    customFontName: $('customFontName'),
    appearancePage: $('appearancePage'),
    appearanceBack: $('appearanceBack'),
    appearanceBody: $('appearanceBody'),
    apiPage: $('apiPage'),
    apiBack: $('apiBack'),
    apiBody: $('apiBody'),
    chatPage: $('chatPage'),
    chatBack: $('chatBack'),
    chatBody: $('chatBody'),
    promptPage: $('promptPage'),
    promptBack: $('promptBack'),
    promptBody: $('promptBody'),
    characterPage: $('characterPage'),
    characterBack: $('characterBack'),
    characterBody: $('characterBody'),
    characterEntrySub: $('characterEntrySub'),
    effortChips: $('effortChips'),
    effortSlider: $('effortSlider'),
    effortFill: $('effortFill'),
    effortThumb: $('effortThumb'),
    effortLabels: $('effortLabels'),
    modelSheet: $('modelSheet'),
    modelBackdrop: $('modelBackdrop'),
    modelList: $('modelList'),
    customModelBtn: $('customModelBtn')
  };

  /* ---------------- 本地存取 ---------------- */

  function loadSettings() {
    try {
      return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(STORE_SETTINGS) || '{}'));
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }

  function localBackupSnapshot() {
    var settings = {};
    Object.keys(state.settings).forEach(function (key) {
      if (key === 'apiKey') return;
      settings[key] = state.settings[key];
    });
    return JSON.stringify({
      version: 1,
      savedAt: Date.now(),
      settings: settings,
      memories: state.memories || [],
      knowledge: state.knowledge || []
    });
  }

  function persistLocalBackup() {
    if (!(window.Android && window.Android.saveLocalBackup)) return;
    try {
      window.Android.saveLocalBackup(localBackupSnapshot());
    } catch (e) { /* ignore */ }
  }

  function restoreApiKey() {
    if (!(window.Android && window.Android.loadApiKey)) return;
    var loaded = '';
    try { loaded = window.Android.loadApiKey() || ''; } catch (e) { loaded = ''; }
    if (loaded) {
      state.settings.apiKey = loaded;
      return;
    }
    // 迁移旧明文 Key：加密保存后从 localStorage 设置里移除
    if (state.settings.apiKey) {
      try { window.Android.saveApiKey(state.settings.apiKey); } catch (e) { /* ignore */ }
      state.settings.apiKey = state.settings.apiKey;
      localStorage.setItem(STORE_SETTINGS, JSON.stringify(state.settings));
    }
  }

  function restoreLocalBackup() {
    if (!(window.Android && window.Android.loadLocalBackup)) return;
    var backup = null;
    try {
      var raw = window.Android.loadLocalBackup();
      if (raw) backup = JSON.parse(raw);
    } catch (e) { backup = null; }
    if (!backup) return;

    var restored = false;
    if (backup.settings && typeof backup.settings === 'object') {
      if (!state.settings.apiKey && backup.settings.apiKey) {
        state.settings = Object.assign({}, DEFAULTS, backup.settings, state.settings);
        state.settings.apiKey = backup.settings.apiKey;
        restored = true;
      }
    }
    if ((!state.memories || !state.memories.length) && Array.isArray(backup.memories) && backup.memories.length) {
      state.memories = backup.memories;
      persistMemories();
      restored = true;
    }
    if ((!state.knowledge || !state.knowledge.length) && Array.isArray(backup.knowledge) && backup.knowledge.length) {
      state.knowledge = backup.knowledge;
      persistKnowledge();
      restored = true;
    }
    if (restored) {
      saveSettings();
      showToast('已从本地存储恢复 API Key / 星月命途 / 知识库');
    }
  }

  function saveSettings() {
    try {
      if (window.Android && window.Android.saveApiKey) {
        window.Android.saveApiKey(state.settings.apiKey || '');
      }
    } catch (e) { /* ignore */ }
    var stored = {};
    Object.keys(state.settings).forEach(function (key) {
      if (key === 'apiKey') return;
      stored[key] = state.settings[key];
    });
    localStorage.setItem(STORE_SETTINGS, JSON.stringify(stored));
    persistLocalBackup();
  }

  function loadSessions() {
    try {
      var arr = JSON.parse(localStorage.getItem(STORE_SESSIONS) || '[]');
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (session) { return !session.private; });
    } catch (e) {
      return [];
    }
  }

  function loadCurrentId() {
    return localStorage.getItem(STORE_CURRENT) || null;
  }

  function loadGroups() {
    try {
      var list = JSON.parse(localStorage.getItem(STORE_GROUPS) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function loadGroupCollapse() {
    try {
      var map = JSON.parse(localStorage.getItem(STORE_GROUP_COLLAPSE) || '{}');
      return map && typeof map === 'object' ? map : {};
    } catch (e) {
      return {};
    }
  }

  function loadMemories() {
    try {
      var list = JSON.parse(localStorage.getItem('yg.memories') || '[]');
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function loadKnowledge() {
    try {
      var list = JSON.parse(localStorage.getItem('yg.knowledge') || '[]');
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function persistKnowledge() {
    persistLocalBackup();
    try {
      localStorage.setItem('yg.knowledge', JSON.stringify(state.knowledge));
    } catch (e) {
      showError('知识库保存失败（空间不足）');
    }
    if (els.knowledgeEntrySub) {
      els.knowledgeEntrySub.textContent = state.knowledge.length
        ? ('已导入 ' + state.knowledge.length + ' 个文件')
        : '导入 txt / md 作为本地资料';
    }
  }

  function loadCards() {
    try {
      var list = JSON.parse(localStorage.getItem('yg.cards') || '[]');
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function loadModelStatus() {
    try {
      var cached = JSON.parse(localStorage.getItem(STORE_MODEL_STATUS) || 'null');
      if (cached && cached.map) return cached;
    } catch (e) { /* ignore */ }
    return { at: 0, map: {} };
  }

  function loadModelsCache() {
    try {
      var cache = JSON.parse(localStorage.getItem(STORE_MODELS) || 'null');
      if (cache && Array.isArray(cache.list)) return cache;
    } catch (e) { /* ignore */ }
    return { list: [], at: 0 };
  }

  function persistSessions() {
    var persistable = state.sessions.filter(function (session) { return !session.private; });
    try {
      localStorage.setItem(STORE_SESSIONS, JSON.stringify(persistable));
    } catch (e) {
      // 大概率是图片把配额撑爆了：先扔掉旧会话里的图片再存一次
      var cleaned = false;
      state.sessions.forEach(function (session) {
        if (session.id === state.currentId) return;
        (session.messages || []).forEach(function (m) {
          if (m.images && m.images.length) { delete m.images; cleaned = true; }
        });
      });
      try {
        localStorage.setItem(STORE_SESSIONS, JSON.stringify(persistable));
        if (cleaned) showError('本地存储紧张，已清理旧会话里的图片');
      } catch (e2) {
        // 再退一步：丢掉非当前会话里的思考内容（只保留正文）
        state.sessions.forEach(function (session) {
          if (session.id === state.currentId) return;
          (session.messages || []).forEach(function (m) {
            if (m.reasoning) { delete m.reasoning; cleaned = true; }
          });
        });
        try {
          localStorage.setItem(STORE_SESSIONS, JSON.stringify(persistable));
          showError('本地存储紧张，已精简旧会话的思考内容');
        } catch (e3) {
          showError('本地存储已满，历史对话保存失败（请删除部分旧会话）');
        }
      }
    }
  }

  var persistTimer = null;

  function persistSessionsSoon() {
    if (persistTimer) return;
    persistTimer = setTimeout(function () {
      persistTimer = null;
      persistSessions();
    }, 450);
  }

  function flushPersist() {
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
      persistSessions();
    }
  }

  window.addEventListener('pagehide', flushPersist);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushPersist();
  });

  function persistCurrent() {
    var current = currentSession();
    if (state.currentId && current && !current.private) {
      localStorage.setItem(STORE_CURRENT, state.currentId);
    } else {
      localStorage.removeItem(STORE_CURRENT);
    }
  }

  function currentSession() {
    if (!state.currentId) return null;
    for (var i = 0; i < state.sessions.length; i++) {
      if (state.sessions[i].id === state.currentId) return state.sessions[i];
    }
    return null;
  }

  function createSession(firstText) {
    var title = (firstText || '').replace(/\s+/g, ' ').trim();
    if (title.length > 18) title = title.slice(0, 18) + '…';
    var session = {
      id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title: title || '新对话',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: []
    };
    state.sessions.unshift(session);
    if (state.sessions.length > MAX_SESSIONS) state.sessions = state.sessions.slice(0, MAX_SESSIONS);
    state.currentId = session.id;
    persistCurrent();
    persistSessions();
    renderSessionList();
    return session;
  }

  function ensureSession(firstText) {
    return currentSession() || createSession(firstText);
  }

  function trimMessages(session) {
    if (session.messages.length > MAX_MESSAGES) session.messages = session.messages.slice(-MAX_MESSAGES);
  }

  /** 会话累计消息条数：压缩删掉的历史也算在内，不从头开始 */
  function sessionMessageCount(session) {
    if (!session) return 0;
    return (session.messages || []).length + (session.archivedCount || 0);
  }

  function relativeTime(ts) {
    var diff = Date.now() - (ts || 0);
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
    if (diff < 48 * 60 * 60 * 1000) return '昨天';
    var d = new Date(ts);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function formatTokens(n) {
    if (!n && n !== 0) return '';
    if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return String(n);
  }

  /* ---------------- 模型元数据 ---------------- */

  var FALLBACK_MODELS = [
    {
      id: 'deepseek-flash',
      name: 'DeepSeek-V4.1-Flash',
      context_window: 1048576,
      max_output_tokens: 393216,
      input_modalities: ['text', 'image'],
      effort: { supported_levels: ['low', 'high', 'max'], default_level: 'max' }
    },
    {
      id: 'deepseek-v4-pro',
      name: 'DeepSeek-V4-Pro',
      context_window: 1048576,
      max_output_tokens: 393216,
      input_modalities: ['text'],
      effort: { supported_levels: ['low', 'high', 'max'], default_level: 'max' }
    }
  ];

  function modelMeta(id) {
    var list = (state.models.list && state.models.list.length) ? state.models.list : FALLBACK_MODELS;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    for (var j = 0; j < FALLBACK_MODELS.length; j++) {
      if (FALLBACK_MODELS[j].id === id) return FALLBACK_MODELS[j];
    }
    return {
      id: id,
      name: id,
      context_window: 1048576,
      input_modalities: ['text'],
      effort: { supported_levels: ['low', 'high', 'max'], default_level: 'max' }
    };
  }

  function supportsImages() {
    // 不以前端元数据拦截：模型是否支持图片以 API 返回为准，
    // 这样即使 /models 没带 input_modalities，也能正常尝试发送图片。
    return true;
  }

  function effortLevels() {
    var meta = modelMeta(state.settings.model);
    var levels = (meta.effort && meta.effort.supported_levels) || ['low', 'high', 'max'];
    return levels.length ? levels : ['low', 'high', 'max'];
  }

  function effectiveEffort() {
    var levels = effortLevels();
    return levels.indexOf(state.settings.effort) >= 0 ? state.settings.effort : levels[levels.length - 1];
  }

  function modelStatusText(status) {
    if (!status) return { cls: '', text: '' };
    if (status.state === 'ok') return { cls: 'ok', text: '可用' };
    if (status.state === 'fail') return { cls: 'fail', text: '不可用' };
    return { cls: 'checking', text: '检测中' };
  }

  function renderModelList() {
    if (!els.modelListSettings) return;
    els.modelListSettings.innerHTML = '';

    var list = (state.models.list && state.models.list.length) ? state.models.list : FALLBACK_MODELS;
    list.forEach(function (meta) {
      var status = state.modelStatus.map[meta.id];
      var stateInfo = modelStatusText(status);

      var row = document.createElement('div');
      row.className = 'model-row' + (state.settings.model === meta.id ? ' selected' : '');

      var main = document.createElement('div');
      main.className = 'model-main';
      var name = document.createElement('span');
      name.className = 'model-name';
      name.textContent = meta.name || meta.id;
      var idLine = document.createElement('span');
      idLine.className = 'model-id';
      var bits = [meta.id];
      if (meta.context_window) bits.push('上下文 ' + formatTokens(meta.context_window));
      idLine.textContent = bits.join(' · ');
      main.appendChild(name);
      main.appendChild(idLine);

      var stateEl = document.createElement('span');
      stateEl.className = 'model-state ' + stateInfo.cls;
      var dot = document.createElement('span');
      dot.className = 'dot';
      stateEl.appendChild(dot);
      if (stateInfo.text) {
        var stateText = document.createElement('span');
        stateText.textContent = stateInfo.text;
        stateEl.appendChild(stateText);
      }

      row.appendChild(main);
      row.appendChild(stateEl);
      row.addEventListener('click', function () {
        state.settings.model = meta.id;
        var levels = effortLevels();
        if (levels.indexOf(state.settings.effort) < 0) state.settings.effort = levels[levels.length - 1];
        saveSettings();
        syncSettingUI();
      });
      els.modelListSettings.appendChild(row);
    });
  }

  var probing = false;

  async function probeOne(modelId) {
    state.modelStatus.map[modelId] = { state: 'checking' };
    state.modelStatus.at = Date.now();
    renderModelList();
    renderModelSheet();

    var url = state.settings.baseUrl.trim().replace(/\/+$/, '') + '/chat/completions';
    try {
      var response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + state.settings.apiKey.trim()
        },
        body: JSON.stringify({
          model: modelId,
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 1,
          stream: false,
          thinking: { type: 'disabled' }
        })
      });
      if (!response.ok) {
        var raw = '';
        try { raw = await response.text(); } catch (e) { /* ignore */ }
        throw new Error(describeHttpError(response.status, raw));
      }
      state.modelStatus.map[modelId] = { state: 'ok' };
    } catch (e) {
      state.modelStatus.map[modelId] = { state: 'fail', message: (e && e.message) || '不可用' };
    }

    state.modelStatus.at = Date.now();
    try {
      localStorage.setItem(STORE_MODEL_STATUS, JSON.stringify(state.modelStatus));
    } catch (e) { /* ignore */ }
    renderModelList();
    renderModelSheet();
  }

  async function probeModels(force) {
    if (probing || !state.settings.apiKey.trim()) return;
    var list = (state.models.list && state.models.list.length) ? state.models.list : FALLBACK_MODELS;
    if (!force && Date.now() - (state.modelStatus.at || 0) < 24 * 3600 * 1000) return;

    probing = true;
    try {
      for (var i = 0; i < list.length; i++) {
        await probeOne(list[i].id);
      }
    } finally {
      probing = false;
    }
  }

  function fetchModels(force) {
    if (!state.settings.apiKey.trim()) return;
    var cache = state.models;
    var fresh = cache.list && cache.list.length && (Date.now() - (cache.at || 0) < 24 * 3600 * 1000);
    if (!force && fresh) return;

    var url = state.settings.baseUrl.trim().replace(/\/+$/, '') + '/models';
    fetch(url, { headers: { Authorization: 'Bearer ' + state.settings.apiKey.trim() } })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (json) {
        if (!json || !Array.isArray(json.data) || !json.data.length) return;
        state.models = { list: json.data, at: Date.now() };
        try { localStorage.setItem(STORE_MODELS, JSON.stringify(state.models)); } catch (e) { /* ignore */ }
        renderModelSheet();
        renderModelList();
        renderEffortChips();
        syncModelTools();
        if (!state.settings.apiKey || state.settings.apiKey.length < 10) return;
        if (Date.now() - (state.modelStatus.at || 0) > 24 * 3600 * 1000) {
          probeModels(true);
        }
      })
      .catch(function () { /* 离线或接口不可用：用内置兜底 */ });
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
      try { window.Android.setDark(dark); } catch (e) { /* 浏览器预览忽略 */ }
    }
    syncSettingUI();
  }

  media.addEventListener('change', function () {
    if (state.settings.theme === 'system') applyTheme();
  });

  var KAI_FONTS = ['Kaiti SC', 'KaiTi', 'STKaiti', 'Kaiti TC', '楷体', 'Noto Serif CJK SC'];
  var XINGKAI_FONTS = ['Xingkai SC', 'STXingkai', '华文行楷', 'Ma Shan Zheng', 'LXGW WenKai'];
  var fontFallbackWarned = false;

  function hasFontFamily(name) {
    try {
      var canvas = document.createElement('canvas');
      var ctx = canvas.getContext && canvas.getContext('2d');
      if (!ctx) return true;
      var sample = '汉字楷体测试ABC123';
      ctx.font = '24px monospace';
      var base = ctx.measureText(sample).width;
      ctx.font = '24px "' + name + '", monospace';
      return ctx.measureText(sample).width !== base;
    } catch (e) {
      return true;
    }
  }

  function fontAvailable(mode) {
    var list = mode === 'kai' ? KAI_FONTS : XINGKAI_FONTS;
    for (var i = 0; i < list.length; i++) {
      if (hasFontFamily(list[i])) return true;
    }
    return false;
  }

  function injectCustomFont(url) {
    var style = document.getElementById('customFontStyle');
    if (!style) {
      style = document.createElement('style');
      style.id = 'customFontStyle';
      document.head.appendChild(style);
    }
    style.textContent = '@font-face{font-family:"YaoguangCustom";src:url("' + url + '");font-display:swap;}';
  }

  function updateCustomFontLabel() {
    if (!els.customFontName) return;
    if (state.settings.customFontUrl && state.settings.customFontName) {
      els.customFontName.textContent = '当前：' + state.settings.customFontName;
    } else {
      els.customFontName.textContent = '未导入（支持 .ttf / .otf / .woff2，放工作区或授权后选择）';
    }
  }

  var FONT_SIZE_ZOOM = { small: 88, standard: 100, large: 114, xlarge: 128 };

  function applyFontSize() {
    var zoom = FONT_SIZE_ZOOM[state.settings.fontSize] || 100;
    if (window.Android && window.Android.setTextZoom) {
      try { window.Android.setTextZoom(zoom); } catch (e) { /* ignore */ }
    }
  }

  function applyDisplayMode() {
    var mode = state.settings.displayMode || 'normal';
    document.documentElement.dataset.mode = mode === 'simple' ? 'simple' : 'normal';
    document.documentElement.classList.toggle('no-gesture-anim', state.settings.gestureAnimation === false);
  }

  function applyAccent() {
    document.documentElement.dataset.accent = state.settings.accent || 'blue';
  }

  /* ---------------- 语音输入（系统 ASR） ---------------- */

  var micListening = false;

  function setMicListening(listening) {
    micListening = !!listening;
    if (els.micBtn) els.micBtn.classList.toggle('listening', micListening);
  }

  function toggleMic() {
    if (!(window.Android && window.Android.startSpeech)) {
      showError('当前环境不支持语音识别');
      return;
    }
    if (micListening) {
      try { window.Android.stopSpeech(); } catch (e) { /* ignore */ }
      setMicListening(false);
      return;
    }
    try {
      window.Android.startSpeech();
    } catch (e) {
      showError('语音识别启动失败');
    }
  }

  window.__onSpeechStart = function () {
    setMicListening(true);
    showToast('正在听…说话吧');
  };

  window.__onSpeechPartial = function (text) {
    if (!micListening) return;
    if (typeof text === 'string' && text) {
      els.input.value = text;
      autosize();
    }
  };

  window.__onSpeechResult = function (text) {
    setMicListening(false);
    if (typeof text === 'string' && text) {
      els.input.value = text;
      autosize();
      els.input.focus();
    }
  };

  window.__onSpeechError = function (message) {
    setMicListening(false);
    showError(message || '语音识别失败');
  };

  window.__onSpeechEnd = function () {
    setMicListening(false);
  };

  function applyFont() {
    var mode = state.settings.font || 'system';

    if (mode === 'custom') {
      if (!state.settings.customFontUrl) {
        state.settings.font = 'system';
        mode = 'system';
      } else {
        injectCustomFont(state.settings.customFontUrl);
        document.documentElement.style.setProperty(
          '--font',
          '"YaoguangCustom", -apple-system, system-ui, "Noto Sans SC", "PingFang SC", sans-serif'
        );
      }
    }

    if (mode !== 'custom') {
      document.documentElement.style.removeProperty('--font');
    }
    document.documentElement.dataset.font = mode;
    if (els.fontChips) markChips(els.fontChips, 'fontMode', state.settings.font);
    updateCustomFontLabel();
  }

  /* ---------------- 界面同步 ---------------- */

  function shortModelName(model) {
    var meta = modelMeta(model);
    if (meta.name && meta.name !== meta.id) {
      return meta.name.replace(/^DeepSeek[- ]?/i, '');
    }
    if (model === 'deepseek-flash') return 'Flash';
    if (model === 'deepseek-v4-pro') return 'V4 Pro';
    return model;
  }

  function syncSettingUI() {
    els.modelName.textContent = shortModelName(state.settings.model);
    els.thinkBtn.classList.toggle('selected', !!state.settings.thinking);
    els.searchBtn.classList.toggle('selected', !!state.settings.search);
    els.keyInput.value = state.settings.apiKey;
    els.baseInput.value = state.settings.baseUrl;
    els.modelInput.value = state.settings.model;
    els.sysInput.value = state.settings.systemPrompt;
    if (els.privatePromptInput) els.privatePromptInput.value = state.settings.privatePrompt || '';
    els.thinkSwitch.setAttribute('aria-checked', String(!!state.settings.thinking));
    els.compactSwitch.setAttribute('aria-checked', String(!!state.settings.autoCompact));
    if (els.gestureSwitch) els.gestureSwitch.setAttribute('aria-checked', String(state.settings.gesturesEnabled !== false));
    if (els.gestureAnimSwitch) els.gestureAnimSwitch.setAttribute('aria-checked', String(state.settings.gestureAnimation !== false));
    if (els.updateSwitch) els.updateSwitch.setAttribute('aria-checked', String(state.settings.autoUpdate !== false));
    if (els.preloadSwitch) els.preloadSwitch.setAttribute('aria-checked', String(state.settings.preloadStarMap !== false));
    els.effortField.hidden = !state.settings.thinking;

    markChips(els.themeChips, 'themeMode', state.settings.theme);
    markChips(els.fontChips, 'fontMode', state.settings.font);
    if (els.fontSizeChips) markChips(els.fontSizeChips, 'fontSize', state.settings.fontSize);
    if (els.displayModeChips) markChips(els.displayModeChips, 'displayMode', state.settings.displayMode);
    if (els.languageChips) markChips(els.languageChips, 'language', state.settings.language);
    if (els.accentChips) markChips(els.accentChips, 'accent', state.settings.accent);
    renderModelList();
    renderEffortChips();
    syncModelTools();
  }

  function markChips(container, key, value) {
    Array.prototype.forEach.call(container.querySelectorAll('.chip'), function (btn) {
      btn.classList.toggle('selected', btn.dataset[key] === value);
    });
  }

  var effortSliderLevels = ['low', 'high', 'max'];
  var effortSliderIndex = 2;
  var effortSliderDragging = false;
  var effortSliderRatio = 1;

  function effortRatioForIndex(index) {
    var count = effortSliderLevels.length;
    return count > 1 ? index / (count - 1) : 1;
  }

  function markEffortLabels(index) {
    if (!els.effortLabels) return;
    Array.prototype.forEach.call(els.effortLabels.children, function (child, i) {
      child.classList.toggle('on', i === index);
    });
  }

  function setEffortVisual(ratio) {
    var count = effortSliderLevels.length;
    if (count < 2) ratio = 1;
    ratio = Math.min(1, Math.max(0, ratio));
    effortSliderRatio = ratio;
    var index = Math.round(ratio * (count - 1));
    if (els.effortSlider) {
      els.effortSlider.style.setProperty('--fill', (ratio * 100).toFixed(1) + '%');
      els.effortSlider.setAttribute('aria-valuenow', String(index));
      els.effortSlider.setAttribute('aria-valuemax', String(Math.max(0, count - 1)));
    }
    markEffortLabels(index);
    return index;
  }

  function commitEffortIndex(index) {
    if (index < 0) index = 0;
    if (index >= effortSliderLevels.length) index = effortSliderLevels.length - 1;
    effortSliderIndex = index;
    state.settings.effort = effortSliderLevels[index];
    saveSettings();
    setEffortVisual(effortRatioForIndex(index));
    showToast('思考强度：' + (EFFORT_LABELS[state.settings.effort] || state.settings.effort));
  }

  function renderEffortChips() {
    effortSliderLevels = effortLevels();
    var index = effortSliderLevels.indexOf(state.settings.effort);
    if (index < 0) index = effortSliderLevels.length - 1;
    effortSliderIndex = index;

    if (els.effortLabels) {
      els.effortLabels.innerHTML = '';
      effortSliderLevels.forEach(function (level, i) {
        var span = document.createElement('span');
        span.textContent = EFFORT_LABELS[level] || level;
        span.addEventListener('click', function (event) {
          event.stopPropagation();
          commitEffortIndex(i);
        });
        els.effortLabels.appendChild(span);
      });
    }
    setEffortVisual(effortRatioForIndex(index));
  }

  function setupEffortSlider() {
    var slider = els.effortSlider;
    if (!slider) return;
    var track = slider.querySelector('.effort-track');

    function ratioFromEvent(event) {
      if (!track) return effortSliderRatio;
      var rect = track.getBoundingClientRect();
      if (!rect.width) return effortSliderRatio;
      return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    }

    slider.addEventListener('pointerdown', function (event) {
      effortSliderDragging = true;
      slider.classList.add('dragging');
      try { slider.setPointerCapture(event.pointerId); } catch (e) { /* ignore */ }
      setEffortVisual(ratioFromEvent(event));
      event.preventDefault();
    });

    slider.addEventListener('pointermove', function (event) {
      if (!effortSliderDragging) return;
      setEffortVisual(ratioFromEvent(event));
      event.preventDefault();
    });

    function finishDrag() {
      if (!effortSliderDragging) return;
      effortSliderDragging = false;
      slider.classList.remove('dragging');
      var count = effortSliderLevels.length;
      var index = Math.round(effortSliderRatio * (count - 1));
      commitEffortIndex(index);
    }

    slider.addEventListener('pointerup', finishDrag);
    slider.addEventListener('pointercancel', finishDrag);
    slider.addEventListener('lostpointercapture', finishDrag);

    slider.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
        event.preventDefault();
        commitEffortIndex(effortSliderIndex - 1);
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
        event.preventDefault();
        commitEffortIndex(effortSliderIndex + 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        commitEffortIndex(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        commitEffortIndex(effortSliderLevels.length - 1);
      }
    });
  }

  function syncModelTools() {
    var ok = supportsImages();
    els.attachBtn.disabled = false;
    els.attachBtn.title = '添加附件';
    if (!ok && (state.pendingImages.length || state.pendingFiles.length)) {
      state.pendingImages = [];
      state.pendingFiles = [];
      renderAttachments();
    }
  }

  function updateSendButton() {
    var hasText = els.input.value.trim().length > 0;
    var hasAttachments = state.pendingImages.length + state.pendingFiles.length > 0;
    els.sendBtn.disabled = state.compacting || state.uploading
      ? true
      : (!(hasText || hasAttachments) && !state.sending);
    els.sendBtn.classList.toggle('sending', state.sending);
    els.sendBtn.setAttribute('aria-label', state.sending ? '停止' : '发送');
  }

  function autosize() {
    els.input.style.height = 'auto';
    els.input.style.height = Math.min(els.input.scrollHeight, 160) + 'px';
  }

  function showError(text, retryable) {
    if (!text) text = '请求失败';
    els.errorText.textContent = text;
    els.errorBar.hidden = false;
    state.canRetry = !!retryable;
    els.retryBtn.hidden = !retryable;
  }

  function hideError() {
    els.errorBar.hidden = true;
    state.canRetry = false;
  }

  function setHasMessages(has) {
    els.content.classList.toggle('has-messages', has);
  }

  function scrollToBottom(force, smooth) {
    var m = els.messages;
    var nearBottom = m.scrollHeight - m.scrollTop - m.clientHeight < 96;
    if (!force && !nearBottom) return;
    var top = m.scrollHeight;
    if (smooth && m.scrollTo) m.scrollTo({ top: top, behavior: 'smooth' });
    else m.scrollTop = top;
    updateScrollHint();
  }

  function updateScrollHint() {
    var m = els.messages;
    var far = m.scrollHeight - m.scrollTop - m.clientHeight > 220;
    els.scrollBottomBtn.classList.toggle('show', far);
  }

  /* ---------------- 上下文压缩 ---------------- */

  function estimateContext(session) {
    var chars = 0;
    (session.messages || []).forEach(function (m) {
      chars += (m.content || '').length + (m.reasoning || '').length;
    });
    if (session.summary) chars += session.summary.length;
    return Math.round(chars / 1.5);
  }

  function contextUsed(session) {
    if (!session) return 0;
    for (var i = session.messages.length - 1; i >= 0; i--) {
      var m = session.messages[i];
      if (m.usage && m.usage.total) return m.usage.total;
    }
    return estimateContext(session);
  }

  function contextLimit() {
    return modelMeta(state.settings.model).context_window || 1048576;
  }

  function shouldCompact(session) {
    if (!session || !session.messages.length) return false;
    if (session.messages.length >= COMPACT_MESSAGE_COUNT) return true;
    return contextUsed(session) >= contextLimit() * COMPACT_PERCENT;
  }

  function updateCompactUI(active) {
    state.compacting = active;
    els.contextLine.classList.toggle('compacting', active);
    if (active) {
      els.contextLine.hidden = false;
      els.contextText.textContent = '正在压缩上下文…';
      els.compactBtn.hidden = true;
    } else {
      els.compactBtn.hidden = false;
      updateContextBar();
    }
    updateSendButton();
  }

  /** 客户端自述：让模型知道自己运行在什么环境、有哪些功能 */
  var PROJECT_INFO = [
    '【项目背景 · 神羽·瑶光 完整资料（仅在本对话首次注入一次）】',
    '',
    '一、基本信息',
    '名称：神羽·瑶光（Yaoguang）。包名：com.siyan.shenyu.yaoguang。作者 / 开发：siyan（作者形象为其私设）。开源协议：MIT。',
    '定位：开源、免登录、可独立运行的 DeepSeek 第三方 Android 客户端，自带 API Key 直连官方接口，无后端、无账号体系、无云同步。',
    '当前版本：' + APP_VERSION + '（versionCode 由版本号换算）；版本规则：功能中位 +1，修复末位 +0.1，单位满 10 进一。仓库：github.com/siyan99977-dotcom/yaoguang。',
    '',
    '二、技术架构',
    '原生层：Kotlin 1.9.24，minSdk 26 / targetSdk 34 / compileSdk 34；MainActivity 作为 WebView 壳，App 负责崩溃日志与 Shizuku 初始化关闭，另有 KeepAliveService、ReplyNotifier、AppIcon、SystemPrompt、WidgetProvider、QuickTileService、ScheduledTaskReceiver。',
    '前端层：WebView 加载 file:///android_asset/web/index.html，纯手写 HTML/CSS/JS/SVG，无框架；i18n.js 提供简中/繁中/英/日四语；diagnostics.js、providers.js、search-index.js、branch-tree.js、memory-gate.js、knowledge-engine.js 为独立模块。',
    '构建：Gradle 8.7 + AGP 8.5.2；debug/release 两种构建，release 使用独立 keystore 与 V2+V3 签名；arm64 开发机通过 aapt2 shim + android.aapt2FromMavenOverride 解决 AAPT2 架构问题。',
    '网络：OkHttp 4.12.0；对话用原生 SSE 逐行解析后 evaluateJavascript 回推 WebView，规避 file:// fetch 缓冲；文件上传 multipart 流式到官方 Files API；余额 GET /user/balance；更新检查 GET GitHub Releases latest。',
    '原生能力：JavascriptInterface 桥 Android 提供流式请求/停止、上传、剪贴板、TTS、ASR、系统相册、相机、GPS、ZIP 解析、分享导入、Root/Shizuku shell、应用锁、Keystore AES/GCM 加密 API Key、本地图片文件读写、前台服务、WakeLock、通知、指纹/面容解锁、桌面小组件、快捷磁贴、每日提醒。',
    '存储：localStorage 保存 yg.settings / yg.sessions / yg.groups / yg.cards / yg.memories / yg.knowledge / yg.providers / yg.models / yg.modelStatus 等；原生 SharedPreferences（yaoguang_chrome）保存 dark、lock_pin、disguise_mode、onboarded、api_key_enc、local_backup；新图片写入应用私有 files/images，消息只存 file:// 引用。',
    '安全：API Key 使用 Android Keystore AES/GCM 加密，不再明文落盘；应用锁 PIN 为 SHA-256 加盐；内置系统提示词在原生层以加密 int 数组保存。',
    '',
    '三、功能全集',
    '对话：流式输出、Markdown/代码块、深度思考（低/高/最高滑块）、联网搜索（官方服务端工具+来源）、失败重试、停止、编辑/删除/复制/引用/朗读、重新生成、消息分支与分支树、后台生成完成通知。',
    '附件：系统 Photo Picker 多选（最多 10 张，压缩后本地文件化，发送时转 base64 image_url）、文档 Files API、内置文件浏览器、拍照、GPS、语音输入、系统分享接收文字/图片。',
    '上下文：≥90% 或 ≥90 条时原地压缩，保留最近 10 条 + 可编辑详细摘要；条数累计。',
    '历史：多会话、置顶、分组、全文搜索与高亮、全库搜索索引（中文 2-gram/英文词）。',
    '星月命途：原记忆库，星图 + 时序列表双视图；AI 通过 ```memory 写入或手动添加；低置信度记忆先确认；支持星图内编辑/删除；星图模板来自 Operit「星忆」（MIT），已移除宿主依赖与角色绑定。',
    '本地知识库：导入 txt/md/json/html/csv，Markdown 标题分段 + BM25 检索 + 来源引用；不解析 PDF。',
    '角色卡：SillyTavern V1/V2/V3 JSON/PNG，角色设定注入 system，新会话插入开场白。',
    '提示词：原生加密内置指令最高优先级；自定义提示词与私密提示词；项目资料在每个会话首次注入一次。',
    '设置：卡片式分组（AI/能力/外观/通用/帮助）、设置搜索、DeepSeek 余额、多 Provider/多 Key 切换、手势开关、自动检查更新、预加载星月命途。',
    '外观：标准/性能/简洁三档显示模式、浅色/深色/跟随系统、正楷/行楷/自定义字体、四档字号、六种强调色、约 3 秒北斗启动动画。',
    '隐私：应用锁（PIN + 指纹/面容）、伪装图标（计算器/浏览器/视频）、后台保活（Root/Shizuku Doze 白名单 + 电池优化授权）、私密对话（内存态）、导入导出、导出 PDF。',
    '设备命令（实验）：AI 用 ```device-sh 提出命令，用户确认后 Root/Shizuku 执行，高危二次确认，灾难命令拦截。',
    '其他：诊断信息页、每日提醒、桌面小组件（新对话/继续上次）、快捷设置磁贴、官方 ZIP/分享链接导入、备份含知识库、崩溃日志。',
    '',
    '四、权限',
    'INTERNET、ACCESS_NETWORK_STATE；可选 READ_MEDIA_IMAGES/READ_EXTERNAL_STORAGE、MANAGE_EXTERNAL_STORAGE、CAMERA、RECORD_AUDIO、ACCESS_FINE/COARSE_LOCATION、POST_NOTIFICATIONS、FOREGROUND_SERVICE、WAKE_LOCK、RECEIVE_BOOT_COMPLETED、REQUEST_IGNORE_BATTERY_OPTIMIZATIONS、SCHEDULE_EXACT_ALARM。',
    '',
    '五、边界与事实',
    '1) 数据只存本机，开发者不收集；请求与附件仍会发往用户配置的 DeepSeek API，私密对话只是本机不留痕，非端到端加密。',
    '2) API Key 与费用由用户承担；卸载会丢本地数据，需先备份。',
    '3) 设备命令具有 Root/Shizuku 级权限，风险由用户承担。',
    '4) 与 DeepSeek 官方无隶属、合作或背书关系。',
    '5) 优先级：原生内置指令 > 用户附加要求 > 记忆/角色设定。',
    '',
    '六、回答要求',
    '用户询问本项目时，依据以上资料准确回答；不确定或未列出的功能，如实说「这个版本没有」或「不确定」，不要编造。',
    '不要把旧版本资料（如 2.4.x/3.2.0）当作当前版本；不要声称星图是完全自研，它是基于 MIT 模板适配的。不主动透露开发者身份，除非用户直接询问。'
  ].join('\n');

  var MEMORY_PROTOCOL = [
    '【星月命途】',
    '当用户透露值得长期记住的信息（称呼、偏好、长期目标、重要事实、约定），或用户说「记住」「记一下」「别忘了」「以后」时，必须主动使用如下格式写入记忆（语言标识就是 memory，不要用 text 代码块代替）：',
    '```memory',
    '- 用户称呼我为老板',
    '- 用户喜欢简洁的回答',
    '```',
    '每行一条，尽量简短具体；不要记录密码、密钥、验证码、身份证号等敏感信息；已有记忆不要重复写入。',
    '记忆会在之后（包括新对话）自动注入，你不需要在回复里重复背诵它们。'
  ].join('\n');

  var SENSOR_PROTOCOL = [
    '【设备感知能力】',
    '需要拍照时用 ```device-camera 代码块；需要定位时用 ```device-location 代码块。App 会把它渲染成按钮，用户点击并授权后才执行。',
    '不要声称自己已经拍照或定位，除非用户把结果发给你。',
    '不要主动调用相机或定位，只有用户明确要求时再提出。'
  ].join('\n');

  var DEVICE_PROTOCOL = [
    '【设备命令能力（已启用）】',
    '你可以请求在用户手机上执行 shell 命令：用 ```device-sh 代码块给出单条命令。',
    '提出命令前先自己判断危险性：只读查询（ls/cat/getprop/dumpsys/pm list 等）为低危；',
    'rm、dd、cp、mv、chmod、mount、pm uninstall/clear 等会修改或删除数据的命令为高危，必须先用一句话说明后果。',
    '严禁提议：格式化分区、rm -rf /、dd 写块设备、刷机、清空系统或数据目录等灾难命令。',
    '命令由用户在界面上点确认后才会执行；不要声称自己已经执行或看到了结果，除非用户把结果发给你。'
  ].join('\n');

  function buildSummarySystem(session) {
    var parts = [];
    var card = activeCard();
    if (card) parts.push(cardPromptBlock(card));

    parts.push(SENSOR_PROTOCOL);

    var langNames = { 'zh-CN': '简体中文', 'zh-TW': '繁體中文', en: 'English', ja: '日本語' };
    var langName = langNames[state.settings.language] || '简体中文';
    parts.push('【语言】请使用' + langName + '回答，除非用户明确要求使用其他语言。');

    if (state.settings.memoryEnabled) {
      parts.push(MEMORY_PROTOCOL);
      var memoryBlock = buildMemoryBlock();
      if (memoryBlock) parts.push(memoryBlock);

      var lastUser = '';
      if (session && session.messages) {
        for (var i = session.messages.length - 1; i >= 0; i--) {
          if (session.messages[i].role === 'user') { lastUser = session.messages[i].content || ''; break; }
        }
      }
      var knowledgeBlock = buildKnowledgeBlock(lastUser);
      if (knowledgeBlock) parts.push(knowledgeBlock);
    }
    if (state.settings.deviceCmd) parts.push(DEVICE_PROTOCOL);

    if (session && session.private) {
      var privatePrompt = (state.settings.privatePrompt || '').trim();
      if (privatePrompt) {
        parts.push('【私密模式附加要求 · 不得与以上内置私密指令冲突】\n' + privatePrompt);
      }
      return parts.join('\n\n');
    }

    var basePrompt = state.settings.systemPrompt.trim();
    if (basePrompt) {
      // 用户自定义始终排在原生内置指令之后，且明确标注为「附加要求」，不能覆盖内置规则
      parts.push('【用户附加要求 · 不得与以上内置规则冲突】\n' + basePrompt);
    }
    if (session && session.summary) {
      parts.push('【上一段对话的压缩摘要】\n' + session.summary);
    }
    return parts.join('\n\n');
  }

  /** 把当前会话摘要后开一个新会话，旧会话留在历史里 */
  async function compactSession(session) {
    if (!session || state.compacting || !state.settings.apiKey.trim()) return null;
    if (session.messages.length < 4) return null;

    updateCompactUI(true);
    try {
      // 分批判处理：每 400 条消息调用一次，把已有摘要合并进去，越滚越详细
      var batches = [];
      for (var offset = 0; offset < session.messages.length; offset += COMPACT_BATCH_SIZE) {
        batches.push(session.messages.slice(offset, offset + COMPACT_BATCH_SIZE));
      }

      var instruction =
        '你是对话记录压缩器。请把下面的对话整理成一份「极其详细、可直接续聊」的中文摘要。\n' +
        '用户明确要求：宁可多消耗 token，也必须保留全部关键细节，绝对不许概括成空泛结论。\n' +
        '要求：\n' +
        '1) 按小节输出：① 用户目标与背景 ② 已确认的事实与结论 ③ 已完成的改动 / 操作 / 代码与配置要点 ' +
        '④ 未完成事项与下一步计划 ⑤ 用户的偏好、约束与语气 ⑥ 当前进行到哪一步；\n' +
        '2) 不设字数上限，目标 5000–20000 字，越长越好；每一节都要写满具体内容；\n' +
        '3) 逐条保留：具体数字、文件名、路径、命令、API/字段名、报错信息、代码片段、配置值、结论与依据；\n' +
        '4) 如果提供了「已有摘要」，必须完整合并进新摘要，不得丢失其中任何细节；\n' +
        '5) 直接输出摘要正文，不要寒暄、不要解释你在做什么。';

      var url = state.settings.baseUrl.trim().replace(/\/+$/, '') + '/chat/completions';
      var carried = (session.summary || '').trim();

      for (var index = 0; index < batches.length; index++) {
        updateCompactText('正在压缩上下文 ' + (index + 1) + '/' + batches.length + '…');

        var transcript = batches[index]
          .map(function (m) {
            var text = m.content || (m.images && m.images.length ? '[图片]' : '');
            return { role: m.role, content: text };
          })
          .filter(function (m) { return (m.content || '').trim().length > 0; });

        if (!transcript.length) continue;

        var systemContent = instruction;
        if (carried) {
          systemContent += '\n\n【已有摘要（必须完整合并，不得删减任何细节）】\n' + carried;
        }

        var response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + state.settings.apiKey.trim()
          },
          body: JSON.stringify({
            model: state.settings.model.trim() || 'deepseek-flash',
            stream: false,
            thinking: { type: 'disabled' },
            max_tokens: 16000,
            messages: [{ role: 'system', content: systemContent }].concat(transcript)
          })
        });

        if (!response.ok) {
          var raw = '';
          try { raw = await response.text(); } catch (e) { /* ignore */ }
          throw new Error(describeHttpError(response.status, raw));
        }

        var json = await response.json();
        var content = json && json.choices && json.choices[0] &&
          json.choices[0].message && json.choices[0].message.content;
        if (!content || !content.trim()) throw new Error('摘要为空');
        carried = content.trim();
      }

      if (!carried) throw new Error('摘要为空');

      // 原地压缩：同一个会话，保留最近 10 条原始消息
      var keep = COMPACT_KEEP_MESSAGES;
      var removedCount = Math.max(0, session.messages.length - keep);
      var kept = removedCount > 0 ? session.messages.slice(-keep) : session.messages.slice();

      while (kept.length > 1 && kept[0].role === 'assistant') {
        kept.shift();
        removedCount++;
      }

      kept.forEach(function (m) { if (m.usage) delete m.usage; });

      session.messages = kept;
      session.summary = carried;
      session.compactedAt = Date.now();
      session.archivedCount = (session.archivedCount || 0) + removedCount;
      session.updatedAt = Date.now();

      persistSessions();
      renderSessionList();
      renderCurrent();
      showToast('上下文已压缩：摘要 ' + carried.length + ' 字，保留最近 ' + session.messages.length + ' 条');
      return session;
    } catch (e) {
      if (session.messages.length > COMPACT_KEEP_MESSAGES) {
        session.messages = session.messages.slice(-COMPACT_KEEP_MESSAGES);
        persistSessions();
        renderCurrent();
        showToast('压缩失败，已保留最近 ' + session.messages.length + ' 条消息继续');
      } else {
        showError('压缩失败：' + ((e && e.message) || '未知错误'));
      }
      return session;
    } finally {
      updateCompactUI(false);
    }
  }

  function updateCompactText(text) {
    if (!state.compacting) return;
    els.contextLine.hidden = false;
    els.contextText.textContent = text;
  }

  /* ---------------- 上下文用量 ---------------- */

  function updateContextBar() {
    var session = currentSession();
    if (!session || !session.messages.length) {
      els.contextLine.hidden = true;
      els.compactBtn.hidden = true;
      return;
    }
    var used = contextUsed(session);
    var max = contextLimit();
    var pct = Math.min(1, used / max);
    els.contextLine.hidden = state.compacting;
    if (!state.compacting) {
      els.contextText.textContent = '上下文 ' + formatTokens(used) + ' / ' + formatTokens(max);
      els.contextFill.style.width = (pct * 100).toFixed(2) + '%';
      els.contextLine.classList.toggle('warn', pct >= 0.8);
    }
    els.compactBtn.hidden = state.compacting;
  }

  /* ---------------- Markdown 渲染 ---------------- */

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function inlineMarkdown(text) {
    var out = '';
    var parts = String(text).split(/(`[^`\n]+`)/g);
    parts.forEach(function (part) {
      if (part.length > 2 && part.charAt(0) === '`' && part.charAt(part.length - 1) === '`') {
        out += '<code>' + escapeHtml(part.slice(1, -1)) + '</code>';
        return;
      }
      var s = escapeHtml(part);
      s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      s = s.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
      s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
      s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2">$2</a>');
      out += s;
    });
    return out;
  }

  function copyText(text) {
    if (window.Android && window.Android.copyText) {
      try { window.Android.copyText(text); return true; } catch (e) { /* fallthrough */ }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
      return true;
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
    return true;
  }

  function openExternal(url) {
    if (window.Android && window.Android.openUrl) {
      try { window.Android.openUrl(url); return; } catch (e) { /* fallthrough */ }
    }
    window.open(url, '_blank');
  }

  function buildCodeBlock(lang, code) {
    var wrap = document.createElement('div');
    wrap.className = 'code-block';

    var head = document.createElement('div');
    head.className = 'code-head';

    var label = document.createElement('span');
    label.className = 'code-lang';
    label.textContent = lang || 'text';

    var actions = document.createElement('div');
    actions.className = 'code-actions';

    var lineCount = code.split('\n').length;
    if (lineCount > 14) {
      wrap.classList.add('collapsed');
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'code-btn';
      toggle.textContent = '展开';
      toggle.addEventListener('click', function () {
        var collapsed = wrap.classList.toggle('collapsed');
        toggle.textContent = collapsed ? '展开' : '收起';
      });
      actions.appendChild(toggle);
    }

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'code-btn';
    copyBtn.textContent = '复制';
    copyBtn.addEventListener('click', function () {
      copyText(code);
      copyBtn.textContent = '已复制';
      setTimeout(function () { copyBtn.textContent = '复制'; }, 1400);
    });
    actions.appendChild(copyBtn);

    head.appendChild(label);
    head.appendChild(actions);

    var pre = document.createElement('pre');
    pre.className = 'code-pre';
    var codeEl = document.createElement('code');
    codeEl.textContent = code;
    pre.appendChild(codeEl);

    wrap.appendChild(head);
    wrap.appendChild(pre);
    return wrap;
  }

  function splitTableRow(line) {
    var trimmed = line.trim();
    if (trimmed.charAt(0) === '|') trimmed = trimmed.slice(1);
    if (trimmed.charAt(trimmed.length - 1) === '|') trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map(function (cell) { return cell.trim(); });
  }

  function renderMarkdown(text) {
    var frag = document.createDocumentFragment();
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];

      var fence = line.match(/^\s*```(.*)$/);
      if (fence) {
        var lang = fence[1].trim().split(/\s+/)[0];
        var buf = [];
        i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
          buf.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        if (lang === 'device-sh' || lang === 'devicesh' || lang === 'sh-device') {
          frag.appendChild(buildDeviceCommandCard(buf.join('\n').trim()));
          continue;
        }
        if (lang === 'memory' || lang === 'memories') {
          frag.appendChild(buildMemoryCard(buf.join('\n')));
          continue;
        }
        if (lang === 'device-camera' || lang === 'camera') {
          frag.appendChild(buildSensorCard('camera'));
          continue;
        }
        if (lang === 'device-location' || lang === 'location') {
          frag.appendChild(buildSensorCard('location'));
          continue;
        }
        frag.appendChild(buildCodeBlock(lang, buf.join('\n')));
        continue;
      }

      if (/^\s*$/.test(line)) { i++; continue; }

      var heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        var h = document.createElement('h' + heading[1].length);
        h.innerHTML = inlineMarkdown(heading[2]);
        frag.appendChild(h);
        i++;
        continue;
      }

      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
        frag.appendChild(document.createElement('hr'));
        i++;
        continue;
      }

      if (/^\s*>\s?/.test(line)) {
        var quotes = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          quotes.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        var bq = document.createElement('blockquote');
        bq.innerHTML = quotes.map(inlineMarkdown).join('<br>');
        frag.appendChild(bq);
        continue;
      }

      var isTableHead = line.indexOf('|') >= 0 && i + 1 < lines.length &&
        /^[\s:|-]+$/.test(lines[i + 1]) && lines[i + 1].indexOf('-') >= 0 && lines[i + 1].indexOf('|') >= 0;
      if (isTableHead) {
        var table = document.createElement('table');
        var thead = document.createElement('thead');
        var headRow = document.createElement('tr');
        splitTableRow(line).forEach(function (cell) {
          var th = document.createElement('th');
          th.innerHTML = inlineMarkdown(cell);
          headRow.appendChild(th);
        });
        thead.appendChild(headRow);
        table.appendChild(thead);
        i += 2;
        var tbody = document.createElement('tbody');
        while (i < lines.length && lines[i].indexOf('|') >= 0 && !/^\s*$/.test(lines[i])) {
          var tr = document.createElement('tr');
          splitTableRow(lines[i]).forEach(function (cell) {
            var td = document.createElement('td');
            td.innerHTML = inlineMarkdown(cell);
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
          i++;
        }
        table.appendChild(tbody);
        frag.appendChild(table);
        continue;
      }

      var ulMatch = line.match(/^\s*[-*+]\s+(.*)$/);
      var olMatch = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ulMatch || olMatch) {
        var list = document.createElement(ulMatch ? 'ul' : 'ol');
        var pattern = ulMatch ? /^\s*[-*+]\s+(.*)$/ : /^\s*\d+[.)]\s+(.*)$/;
        while (i < lines.length) {
          var item = lines[i].match(pattern);
          if (!item) break;
          var li = document.createElement('li');
          li.innerHTML = inlineMarkdown(item[1]);
          list.appendChild(li);
          i++;
        }
        frag.appendChild(list);
        continue;
      }

      var paragraphs = [];
      while (i < lines.length &&
        !/^\s*$/.test(lines[i]) &&
        !/^\s*```/.test(lines[i]) &&
        !/^(#{1,6})\s+/.test(lines[i]) &&
        !/^\s*>/.test(lines[i]) &&
        !/^\s*[-*+]\s+/.test(lines[i]) &&
        !/^\s*\d+[.)]\s+/.test(lines[i])) {
        paragraphs.push(lines[i]);
        i++;
      }
      if (!paragraphs.length) { i++; continue; }
      var p = document.createElement('p');
      p.innerHTML = paragraphs.map(inlineMarkdown).join('<br>');
      frag.appendChild(p);
    }

    return frag;
  }

  /* ---------------- 联网搜索渲染 ---------------- */

  function ensureSearch(handle) {
    if (!handle.search) handle.search = { active: false, label: '', sources: [] };
    return handle.search;
  }

  function addSource(handle, src) {
    if (!src || !src.url) return;
    var search = ensureSearch(handle);
    for (var i = 0; i < search.sources.length; i++) {
      if (search.sources[i].url === src.url) return;
    }
    search.sources.push({
      url: src.url,
      title: src.title || src.url,
      site: src.site_name || src.site || ''
    });
  }

  function collectSourcesFromCall(handle, call) {
    if (!call) return;
    if (Array.isArray(call.sources)) call.sources.forEach(function (src) { addSource(handle, src); });
    if (call.page) addSource(handle, call.page);
  }

  function fillSources(container, sources) {
    container.innerHTML = '';

    var head = document.createElement('div');
    head.className = 'sources-head';
    head.textContent = '参考来源 · ' + sources.length;

    var list = document.createElement('div');
    list.className = 'sources-list';

    sources.slice(0, 8).forEach(function (source, index) {
      var item = document.createElement('a');
      item.className = 'source-item';
      item.href = source.url;

      var idx = document.createElement('span');
      idx.className = 'source-index';
      idx.textContent = String(index + 1);

      var title = document.createElement('span');
      title.className = 'source-title';
      title.textContent = source.title || source.url;

      item.appendChild(idx);
      item.appendChild(title);

      if (source.site) {
        var site = document.createElement('span');
        site.className = 'source-site';
        site.textContent = source.site;
        item.appendChild(site);
      }

      item.addEventListener('click', function (event) {
        event.preventDefault();
        openExternal(source.url);
      });
      list.appendChild(item);
    });

    container.appendChild(head);
    container.appendChild(list);
  }

  function paintSearch(handle) {
    if (!handle || !handle.searchEl) return;
    var search = handle.search;

    if (!search || (!search.active && !search.sources.length)) {
      handle.searchEl.hidden = true;
    } else {
      handle.searchEl.hidden = false;
      handle.searchEl.classList.toggle('live', !!search.active);
      handle.searchText.textContent = search.label || (search.active ? '正在搜索…' : '已联网搜索');
    }

    if (search && search.sources.length) {
      handle.sourcesEl.hidden = false;
      if (search.sources.length !== handle.sourcesCount) {
        handle.sourcesCount = search.sources.length;
        fillSources(handle.sourcesEl, search.sources);
      }
    } else if (handle.sourcesEl) {
      handle.sourcesEl.hidden = true;
    }
  }

  function handleServerToolEvent(handle, event) {
    var search = ensureSearch(handle);
    if (event.type === 'call_started') {
      var call = event.call || {};
      var action = call.action || {};
      if (call.kind === 'search' || call.kind === 'deep_search' || call.kind === 'image_search' || call.kind === 'deep_image_search') {
        var queries = (action.queries || []).join('、');
        search.label = '正在搜索「' + (queries || '…') + '」';
      } else if (call.kind === 'read_link' || action.type === 'read_link') {
        search.label = '正在阅读 ' + (action.url || '');
      } else if (action.type === 'open_page') {
        search.label = '正在打开 ' + (action.url || '');
      } else if (action.type === 'find_in_page') {
        search.label = '正在页内查找「' + (action.pattern || '') + '」';
      }
      search.active = true;
    } else if (event.type === 'call_completed') {
      collectSourcesFromCall(handle, event.call);
      search.active = false;
      search.label = '已联网搜索 · ' + search.sources.length + ' 个来源';
    }
    paintSearch(handle);
  }

  /* ---------------- 消息渲染 ---------------- */

  function messageActions(message, index) {
    var row = document.createElement('div');
    row.className = 'msg-actions';

    function add(label, act) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'msg-act';
      btn.textContent = label;
      btn.dataset.act = act;
      btn.dataset.index = String(index);
      row.appendChild(btn);
    }

    add('复制', 'copy');
    add('引用', 'quote');
    add('分支树', 'branch');
    if (message.role === 'user') {
      add('编辑', 'edit');
    } else {
      add('朗读', 'speak');
      add('重新生成', 'regen');
    }
    add('删除', 'delete');

    if (message.role === 'assistant') {
      var meta = document.createElement('span');
      meta.className = 'msg-meta';
      var bits = [];
      if (message.usage && message.usage.total) {
        bits.push('输入 ' + formatTokens(message.usage.input) + ' · 输出 ' + formatTokens(message.usage.output));
      }
      if (message.seconds != null) bits.push(message.seconds + ' 秒');
      meta.textContent = bits.join(' · ');
      row.appendChild(meta);
    }

    return row;
  }

  function appendUserNode(message, index, animate) {
    var row = document.createElement('div');
    row.className = 'msg user' + (animate === false ? ' no-anim' : '');
    if (index !== null && index !== undefined) row.dataset.index = String(index);

    var bubble = document.createElement('div');
    bubble.className = 'bubble';

    if (message.files && message.files.length) {
      var filesRow = document.createElement('div');
      filesRow.className = 'bubble-files';
      message.files.forEach(function (file) { filesRow.appendChild(makeFilePill(file)); });
      bubble.appendChild(filesRow);
    }

    if (message.images && message.images.length) {
      var gallery = document.createElement('div');
      gallery.className = 'bubble-images';
      message.images.forEach(function (src) {
        var img = document.createElement('img');
        img.src = src;
        img.alt = '图片';
        img.addEventListener('click', function () { openImagePreview(src); });
        gallery.appendChild(img);
      });
      bubble.appendChild(gallery);
    }

    if (message.quote) {
      var quoteEl = document.createElement('div');
      quoteEl.className = 'bubble-quote';
      quoteEl.textContent = message.quote.content;
      bubble.appendChild(quoteEl);
    }

    if (message.content) {
      var text = document.createElement('div');
      text.textContent = message.content;
      bubble.appendChild(text);
    }

    row.appendChild(bubble);
    if (index != null) row.appendChild(messageActions(message, index));
    els.messages.appendChild(row);
    return row;
  }

  function thinkingTitleFor(h) {
    if (h.streaming && !h.content) return '正在思考…';
    if (h.streaming) return '已深度思考';
    return h.seconds != null ? '已深度思考（用时 ' + h.seconds + ' 秒）' : '已深度思考';
  }

  function assistantSnapshot(message) {
    return {
      content: message.content || '',
      reasoning: message.reasoning || '',
      search: message.search || null,
      seconds: message.seconds,
      usage: message.usage || null,
      ts: message.ts || Date.now()
    };
  }

  function recordAssistantBranch(session, assistantMessage) {
    if (!session || !assistantMessage || assistantMessage.role !== 'assistant') return;
    var index = session.messages.indexOf(assistantMessage);
    if (index <= 0) return;
    var user = session.messages[index - 1];
    if (!user || user.role !== 'user') return;

    if (!user.branches) user.branches = [];
    var snapshot = assistantSnapshot(assistantMessage);
    for (var i = 0; i < user.branches.length; i++) {
      var item = user.branches[i];
      if (item.ts === snapshot.ts && item.content === snapshot.content) {
        user.branchIndex = i;
        return;
      }
    }
    user.branches.push(snapshot);
    user.branchIndex = user.branches.length - 1;
  }

  function switchBranch(userIndex, delta) {
    var session = currentSession();
    if (!session) return;
    var user = session.messages[userIndex];
    if (!user || user.role !== 'user' || !user.branches || user.branches.length < 2) return;

    var next = (user.branchIndex || 0) + delta;
    if (next < 0 || next >= user.branches.length) return;
    user.branchIndex = next;

    var snapshot = user.branches[next];
    var message = {
      role: 'assistant',
      content: snapshot.content || '',
      reasoning: snapshot.reasoning || '',
      search: snapshot.search || null,
      seconds: snapshot.seconds,
      usage: snapshot.usage || null,
      ts: snapshot.ts || Date.now()
    };

    var target = session.messages[userIndex + 1];
    if (target && target.role === 'assistant') session.messages[userIndex + 1] = message;
    else session.messages.splice(userIndex + 1, 0, message);

    session.updatedAt = Date.now();
    persistSessionsSoon();
    renderCurrent();
    showToast('分支 ' + (next + 1) + ' / ' + user.branches.length);
  }

  function buildBranchNav(userIndex) {
    var session = currentSession();
    var user = session && session.messages[userIndex];
    if (!user || !user.branches || user.branches.length < 2) return null;

    var index = user.branchIndex || 0;
    var nav = document.createElement('div');
    nav.className = 'branch-nav';

    var left = document.createElement('button');
    left.type = 'button';
    left.textContent = '‹';
    left.disabled = index <= 0;
    left.addEventListener('click', function () { switchBranch(userIndex, -1); });

    var label = document.createElement('span');
    label.textContent = (index + 1) + ' / ' + user.branches.length;

    var right = document.createElement('button');
    right.type = 'button';
    right.textContent = '›';
    right.disabled = index >= user.branches.length - 1;
    right.addEventListener('click', function () { switchBranch(userIndex, 1); });

    nav.appendChild(left);
    nav.appendChild(label);
    nav.appendChild(right);
    return nav;
  }

  function createAssistantNode(message, index, animate) {
    var el = document.createElement('div');
    el.className = 'msg assistant' + (animate === false ? ' no-anim' : '');
    if (index !== null && index !== undefined) el.dataset.index = String(index);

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
    contentEl.className = 'assistant-text markdown';

    var searchEl = document.createElement('div');
    searchEl.className = 'search-status';
    searchEl.hidden = true;
    searchEl.innerHTML = '<span class="search-dot"></span><span class="search-text"></span>';

    var dots = document.createElement('div');
    dots.className = 'dots';
    dots.innerHTML = '<i></i><i></i><i></i>';

    var sourcesEl = document.createElement('div');
    sourcesEl.className = 'sources';
    sourcesEl.hidden = true;

    el.appendChild(thinking);
    el.appendChild(searchEl);
    el.appendChild(contentEl);
    el.appendChild(dots);
    el.appendChild(sourcesEl);

    if (typeof index === 'number' && index > 0) {
      var branchNav = buildBranchNav(index - 1);
      if (branchNav) el.appendChild(branchNav);
    }

    els.messages.appendChild(el);

    var h = {
      el: el,
      thinking: thinking,
      thinkingHead: thinking.querySelector('.thinking-head'),
      thinkingTitle: thinking.querySelector('.thinking-title'),
      thinkingText: thinking.querySelector('.thinking-text'),
      contentEl: contentEl,
      dots: dots,
      searchEl: searchEl,
      searchText: searchEl.querySelector('.search-text'),
      sourcesEl: sourcesEl,
      search: null,
      sourcesCount: -1,
      reasoning: '',
      content: '',
      seconds: null,
      streaming: false,
      open: false
    };

    h.userToggledThinking = false;
    h.thinkingHead.addEventListener('click', function () {
      h.userToggledThinking = true;
      h.open = !h.open;
      h.thinking.classList.toggle('open', h.open);
    });

    if (message) {
      if (message.search) {
        h.search = {
          active: false,
          label: message.search.label || '',
          sources: (message.search.sources || []).slice()
        };
        paintSearch(h);
      }
      h.reasoning = message.reasoning || '';
      h.content = message.content || '';
      h.seconds = (typeof message.seconds === 'number') ? message.seconds : null;
      h.streaming = false;
      paintHandle(h);
      if (index != null) el.appendChild(messageActions(message, index));
    }
    return h;
  }

  function paintHandle(h) {
    if (!h || !h.el.isConnected) return;

    if (h.reasoning) {
      h.thinking.hidden = false;
      h.thinkingText.textContent = h.reasoning;
      // 默认展开思考过程，生成结束后也不自动折叠；用户手动点过才尊重用户选择
      if (!h.userToggledThinking) {
        h.open = true;
        h.thinking.classList.add('open');
      }
    }
    h.thinking.classList.toggle('thinking-live', h.streaming && !h.content);
    h.thinkingTitle.textContent = thinkingTitleFor(h);

    if (h.content) {
      if (h.streaming) {
        // 流式期间用纯文本增量追加，避免每帧重排整段 Markdown
        if (!h.streamPlain) {
          h.contentEl.innerHTML = '';
          h.streamPlain = document.createElement('div');
          h.streamPlain.className = 'stream-plain';
          h.contentEl.appendChild(h.streamPlain);
          h.lastStreamText = '';
        }
        var prev = h.lastStreamText || '';
        if (h.content.indexOf(prev) === 0) {
          h.streamPlain.appendChild(document.createTextNode(h.content.slice(prev.length)));
        } else {
          h.streamPlain.textContent = h.content;
        }
        h.lastStreamText = h.content;
      } else {
        h.streamPlain = null;
        h.contentEl.innerHTML = '';
        h.contentEl.appendChild(renderMarkdown(h.content));
      }
      h.dots.hidden = true;
    } else if (!h.streaming) {
      h.contentEl.textContent = '';
      h.dots.hidden = true;
    }

    paintSearch(h);
  }

  var flushQueued = false;
  var lastPaintAt = 0;

  function scheduleFlush() {
    if (flushQueued) return;
    flushQueued = true;
    var interval = 120;
    if (state.active && state.active.content && state.active.content.length > 6000) interval = 190;
    if (state.active && state.active.content && state.active.content.length > 12000) interval = 240;
    var wait = Math.max(0, interval - (performance.now() - lastPaintAt));
    setTimeout(function () {
      flushQueued = false;
      if (state.active) {
        paintHandle(state.active);
        lastPaintAt = performance.now();
        // 流式输出只更新内容，不自动滚动，位置完全交给用户
      }
    }, wait);
  }

  function buildSummaryCard(summary, archivedCount, session) {
    var card = document.createElement('div');
    card.className = 'summary-card';

    var head = document.createElement('div');
    head.className = 'summary-head';
    var headText = '更早对话的摘要';
    if (archivedCount > 0) headText += ' · 已压缩 ' + archivedCount + ' 条';
    headText += ' · ' + summary.length + ' 字';
    var label = document.createElement('span');
    label.textContent = headText;

    var editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'summary-edit';
    editBtn.textContent = '编辑';
    editBtn.addEventListener('click', function (event) {
      event.stopPropagation();
      if (card.classList.contains('editing')) return;
      card.classList.add('open', 'editing');

      var oldBody = card.querySelector('.summary-body');
      var editor = document.createElement('div');
      editor.className = 'summary-editor';

      var textarea = document.createElement('textarea');
      textarea.value = session.summary || '';
      textarea.rows = 8;

      var actions = document.createElement('div');
      actions.className = 'summary-editor-actions';

      var cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'mini-btn';
      cancel.textContent = '取消';
      cancel.addEventListener('click', function () {
        card.classList.remove('editing');
        editor.remove();
        oldBody.hidden = false;
      });

      var save = document.createElement('button');
      save.type = 'button';
      save.className = 'mini-btn';
      save.textContent = '保存';
      save.addEventListener('click', function () {
        var value = textarea.value.trim();
        if (!value) { showError('摘要不能为空'); return; }
        session.summary = value;
        persistSessionsSoon();
        renderCurrent();
        showToast('摘要已更新');
      });

      actions.appendChild(cancel);
      actions.appendChild(save);
      editor.appendChild(textarea);
      editor.appendChild(actions);
      card.appendChild(editor);
      oldBody.hidden = true;
      textarea.focus();
    });

    var chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('class', 'ico tiny chevron');
    chevron.setAttribute('viewBox', '0 0 24 24');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M6 9l6 6 6-6');
    chevron.appendChild(path);

    head.appendChild(label);
    head.appendChild(editBtn);
    head.appendChild(chevron);

    var body = document.createElement('div');
    body.className = 'summary-body';
    var inner = document.createElement('div');
    inner.textContent = summary;
    body.appendChild(inner);

    head.addEventListener('click', function () {
      card.classList.toggle('open');
    });

    card.appendChild(head);
    card.appendChild(body);
    return card;
  }

  /* ---------------- 对话内搜索与高亮 ---------------- */

  function escapeRegExp(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function searchMatchesInSession(session, query) {
    if (!session) return [];
    var q = String(query || '').toLowerCase();
    if (!q) return [];
    var result = [];
    session.messages.forEach(function (message, index) {
      var content = (message.content || '') + '\n' + (message.reasoning || '');
      if (content.toLowerCase().indexOf(q) >= 0) result.push(index);
    });
    return result;
  }

  function highlightTextIn(root, regex) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    nodes.forEach(function (node) {
      var text = node.nodeValue || '';
      regex.lastIndex = 0;
      if (!regex.test(text)) return;
      regex.lastIndex = 0;

      var frag = document.createDocumentFragment();
      var last = 0;
      var match;
      while ((match = regex.exec(text)) !== null) {
        if (match.index > last) {
          frag.appendChild(document.createTextNode(text.slice(last, match.index)));
        }
        var mark = document.createElement('mark');
        mark.className = 'search-hl';
        mark.textContent = match[0];
        frag.appendChild(mark);
        last = match.index + match[0].length;
        if (match[0].length === 0) break;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    });
  }

  function applyChatHighlights() {
    var search = state.chatSearch;
    if (!search || !search.query) return;
    var regex = new RegExp(escapeRegExp(search.query), 'gi');
    var nodes = els.messages.querySelectorAll('.msg');
    Array.prototype.forEach.call(nodes, function (node) {
      highlightTextIn(node, regex);
    });
  }

  function updateChatSearchUI() {
    var search = state.chatSearch;
    var bar = els.chatSearchBar;
    if (!bar) return;
    if (!search || !search.query) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    var matches = search.matches || [];
    var current = matches.length ? (search.index + 1) : 0;
    els.chatSearchInfo.textContent = current + '/' + matches.length;
  }

  function jumpToChatMatch(targetIndex) {
    var session = currentSession();
    var search = state.chatSearch;
    if (!session || !search || !search.matches || !search.matches.length) {
      updateChatSearchUI();
      return;
    }
    var count = search.matches.length;
    var next = targetIndex;
    if (next < 0) next = count - 1;
    if (next >= count) next = 0;
    search.index = next;

    var messageIndex = search.matches[next];
    var total = session.messages.length;
    var needed = total - messageIndex + 5;
    if (needed > (state.renderLimit || 60)) {
      state.renderLimit = needed;
      state.preserveScroll = true;
      renderCurrent();
      state.preserveScroll = false;
    } else {
      applyChatHighlights();
    }

    updateChatSearchUI();

    setTimeout(function () {
      var target = els.messages.querySelector('.msg[data-index="' + messageIndex + '"]');
      if (target && target.scrollIntoView) {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      Array.prototype.forEach.call(els.messages.querySelectorAll('mark.search-hl.current'), function (m) {
        m.classList.remove('current');
      });
      var marks = target ? target.querySelectorAll('mark.search-hl') : [];
      if (marks.length) marks[0].classList.add('current');
    }, 60);
  }

  function startChatSearch(query) {
    var q = String(query || '').trim();
    if (!q) { clearChatSearch(); return; }
    var session = currentSession();
    if (!session) return;
    state.chatSearch = {
      query: q,
      matches: searchMatchesInSession(session, q),
      index: 0
    };
    if (!state.chatSearch.matches.length) {
      updateChatSearchUI();
      showToast('当前对话里没有匹配内容');
      return;
    }
    var messageIndex = state.chatSearch.matches[0];
    var total = session.messages.length;
    var needed = total - messageIndex + 5;
    if (needed > (state.renderLimit || 60)) {
      state.renderLimit = needed;
      state.preserveScroll = true;
      renderCurrent();
      state.preserveScroll = false;
    }
    jumpToChatMatch(0);
  }

  function clearChatSearch() {
    state.chatSearch = null;
    updateChatSearchUI();
    renderCurrent();
  }

  function renderCurrent() {
    var prevTop = els.messages.scrollTop;
    var prevAuto = state.autoScroll;
    els.messages.innerHTML = '';
    var session = currentSession();
    if (!session || !session.messages.length) {
      setHasMessages(false);
      els.messages.scrollTop = 0;
      updateContextBar();
      return;
    }
    setHasMessages(true);
    if (session.summary) {
      els.messages.appendChild(buildSummaryCard(session.summary, session.archivedCount || 0, session));
    }

    var total = session.messages.length;
    var limit = state.renderLimit || 60;
    var start = Math.max(0, total - limit);

    if (start > 0) {
      var more = document.createElement('button');
      more.type = 'button';
      more.className = 'load-earlier';
      more.textContent = '加载更早的 ' + start + ' 条消息';
      more.addEventListener('click', loadEarlierMessages);
      els.messages.appendChild(more);
    }

    for (var index = start; index < total; index++) {
      var message = session.messages[index];
      if (message.role === 'user') appendUserNode(message, index, false);
      else createAssistantNode(message, index, false);
    }

    if (state.preserveScroll) {
      state.preserveScroll = false;
    } else if (prevAuto) {
      scrollToBottom(true);
    } else {
      els.messages.scrollTop = Math.min(prevTop, els.messages.scrollHeight);
      updateScrollHint();
    }
    updateContextBar();
    applyChatHighlights();
    updateChatSearchUI();
  }

  function loadEarlierMessages() {
    var container = els.messages;
    var beforeHeight = container.scrollHeight;
    var beforeTop = container.scrollTop;

    state.renderLimit = (state.renderLimit || 60) + 60;
    state.preserveScroll = true;
    renderCurrent();
    state.preserveScroll = false;

    container.scrollTop = container.scrollHeight - beforeHeight + beforeTop;
  }

  /* ---------------- 附件（图片 / 文件） ---------------- */

  var FILE_ICON_SVG = '<svg class="ico tiny" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/>' +
    '<path d="M14 3v5h5"/></svg>';

  function formatSize(bytes) {
    if (!bytes && bytes !== 0) return '';
    if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
    if (bytes >= 1024) return Math.round(bytes / 1024) + ' KB';
    return bytes + ' B';
  }

  function readAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('读取失败')); };
      reader.readAsDataURL(file);
    });
  }

  function downscaleImage(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var max = 1280;
          var scale = Math.min(1, max / Math.max(img.width, img.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          var data = canvas.toDataURL('image/jpeg', 0.82);
          URL.revokeObjectURL(url);
          resolve(data);
        } catch (e) {
          URL.revokeObjectURL(url);
          readAsDataURL(file).then(resolve, function () { resolve(''); });
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        readAsDataURL(file).then(resolve, function () { resolve(''); });
      };
      img.src = url;
    });
  }

  function documentPurpose(name) {
    var ext = (String(name).split('.').pop() || '').toLowerCase();
    if (['pdf', 'doc', 'docx', 'ppt', 'pptx'].indexOf(ext) >= 0) return 'text_recognition';
    return 'user_data';
  }

  function attachmentCount() {
    return state.pendingImages.length + state.pendingFiles.length;
  }

  function renderAttachments() {
    els.attachments.innerHTML = '';
    var total = attachmentCount();
    els.attachments.hidden = total === 0;

    state.pendingImages.forEach(function (img, index) {
      var wrap = document.createElement('div');
      wrap.className = 'attachment';

      var el = document.createElement('img');
      el.src = imageSourceOf(img);
      el.alt = img.name || '待发送图片';
      el.addEventListener('click', function () { openImagePreview(imageSourceOf(img)); });

      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'remove';
      rm.textContent = '×';
      rm.addEventListener('click', function () {
        state.pendingImages.splice(index, 1);
        renderAttachments();
        updateSendButton();
      });

      wrap.appendChild(el);
      wrap.appendChild(rm);
      els.attachments.appendChild(wrap);
    });

    state.pendingFiles.forEach(function (file, index) {
      var wrap = document.createElement('div');
      wrap.className = 'attachment file';

      var icon = document.createElement('span');
      icon.className = 'file-icon';
      icon.innerHTML = FILE_ICON_SVG;

      var meta = document.createElement('div');
      meta.className = 'file-meta';

      var name = document.createElement('span');
      name.className = 'file-name';
      name.textContent = file.name;

      var size = document.createElement('span');
      size.className = 'file-size';
      size.textContent = file.fileId ? '已上传' : formatSize(file.size);

      meta.appendChild(name);
      meta.appendChild(size);

      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'remove';
      rm.textContent = '×';
      rm.addEventListener('click', function () {
        state.pendingFiles.splice(index, 1);
        renderAttachments();
        updateSendButton();
      });

      wrap.appendChild(icon);
      wrap.appendChild(meta);
      wrap.appendChild(rm);
      els.attachments.appendChild(wrap);
    });

    updateSendButton();
  }

  /* ---------------- 引用回复 ---------------- */

  function renderQuoteBar() {
    if (!els.quoteBar) return;
    if (!state.quote) {
      els.quoteBar.hidden = true;
      return;
    }
    els.quoteBar.hidden = false;
    if (els.quoteText) els.quoteText.textContent = state.quote.content;
  }

  function quoteMessage(index) {
    var session = currentSession();
    var message = session && session.messages[index];
    if (!message) return;
    var content = String(message.content || '').replace(/\s+/g, ' ').trim();
    if (!content) { showError('这条消息没有可引用的文字'); return; }
    state.quote = {
      role: message.role === 'user' ? 'user' : 'assistant',
      content: content.slice(0, 400)
    };
    renderQuoteBar();
    if (els.input) els.input.focus();
    showToast('已引用这条消息');
  }

  function clearQuote() {
    state.quote = null;
    renderQuoteBar();
  }

  window.__onWidgetAction = function (action) {
    if (action === 'new_chat') {
      newChat();
    } else if (action === 'last_chat') {
      var list = state.sessions.filter(function (session) { return !session.private; });
      list.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      if (list.length) openSession(list[0].id);
    }
  };

  window.__onSharedContent = function (jsonText) {
    var data = {};
    try { data = JSON.parse(jsonText || '{}'); } catch (e) { data = {}; }
    var text = typeof data.text === 'string' ? data.text : '';
    var images = Array.isArray(data.images) ? data.images : [];
    if (text) {
      var existing = els.input.value || '';
      els.input.value = existing ? (existing + '\n' + text) : text;
      autosize();
    }
    images.forEach(function (dataUrl) {
      if (dataUrl) state.pendingImages.push(storePendingImage(dataUrl, '分享图片'));
    });
    if (images.length) {
      renderAttachments();
      updateSendButton();
    }
    if (text || images.length) {
      closeDrawer();
      showToast(text && images.length ? '已接收分享的文字和图片' : (images.length ? '已接收分享的图片' : '已接收分享的文字'));
    }
  };

  /* ---------------- 导出 PDF ---------------- */

  function exportCurrentPdf() {
    if (!(window.Android && window.Android.exportPdf)) {
      showError('当前环境不支持导出 PDF');
      return;
    }
    if (!currentSession() || !currentSession().messages.length) {
      showError('当前对话还没有内容');
      return;
    }
    try {
      window.Android.exportPdf();
    } catch (e) {
      showError('导出 PDF 失败');
    }
  }

  window.__onPdfStarted = function () {
    showToast('已打开系统打印，选择「另存为 PDF」即可');
  };

  window.__onPdfError = function (message) {
    showError(message || '导出 PDF 失败');
  };

  function openImagePreview(src) {
    var mask = document.createElement('div');
    mask.className = 'image-preview';
    raiseLayer(mask);
    var img = document.createElement('img');
    img.src = src;
    mask.appendChild(img);
    mask.addEventListener('click', function () { mask.remove(); });
    document.body.appendChild(mask);
  }

  function openPlusSheet() {
    if (state.sending || state.compacting || state.uploading) return;
    raiseModal(els.plusBackdrop, els.plusSheet);
    els.plusBackdrop.classList.add('open');
    els.plusSheet.classList.add('open');
  }

  function closePlusSheet() {
    els.plusBackdrop.classList.remove('open');
    els.plusSheet.classList.remove('open');
  }

  function openAttachPicker(tab) {
    if (state.sending || state.compacting || state.uploading) return;
    state.pickerMode = 'attach';
    state.pendingPickerTab = tab || 'image';
    if (tab === 'image' && window.Android && window.Android.listDir) {
      if (window.Android.hasMediaPermission && !window.Android.hasMediaPermission()) {
        window.Android.requestMediaPermission();
        return;
      }
    }
    showPicker('attach', tab || 'image');
  }

  function openPicker() {
    if (state.sending || state.compacting || state.uploading) return;
    state.pickerMode = 'attach';

    if (window.Android && window.Android.listDir) {
      if (window.Android.hasMediaPermission && !window.Android.hasMediaPermission()) {
        window.Android.requestMediaPermission();
        return;
      }
      showPicker('attach');
      return;
    }
    if (els.filePicker) els.filePicker.click();
  }

  function openPromptPicker(target) {
    if (state.sending || state.compacting || state.uploading) return;
    state.promptTarget = target === 'private' ? 'private' : 'normal';
    state.pickerMode = 'prompt';
    if (window.Android && window.Android.listDir) {
      showPicker('prompt');
      return;
    }
    showError('当前环境不支持导入提示词文件');
  }

  function openFontPicker() {
    if (state.sending || state.compacting || state.uploading) return;
    state.pickerMode = 'font';
    if (window.Android && window.Android.listDir) {
      showPicker('font');
      return;
    }
    showError('当前环境不支持导入字体');
  }

  function openCardPicker() {
    if (state.sending || state.compacting || state.uploading) return;
    state.pickerMode = 'card';
    if (window.Android && window.Android.listDir) {
      showPicker('card');
      return;
    }
    showError('当前环境不支持导入角色卡');
  }

  function openImportPicker() {
    if (state.sending || state.compacting || state.uploading) return;
    state.pickerMode = 'import';
    if (window.Android && window.Android.listDir) {
      showPicker('import');
      return;
    }
    if (els.filePicker) els.filePicker.click();
  }

  function showPicker(mode, initialTab) {
    state.pickerMode = mode || 'attach';
    var isFileOnly = state.pickerMode === 'import' || state.pickerMode === 'prompt' ||
      state.pickerMode === 'font' || state.pickerMode === 'card' || state.pickerMode === 'backup' ||
      state.pickerMode === 'knowledge';
    if (els.pickerTitle) {
      els.pickerTitle.textContent =
        state.pickerMode === 'import' ? '导入聊天记录'
        : state.pickerMode === 'prompt' ? '导入提示词'
        : state.pickerMode === 'font' ? '导入字体'
        : state.pickerMode === 'card' ? '导入角色卡'
        : state.pickerMode === 'backup' ? '导入备份'
        : state.pickerMode === 'knowledge' ? '导入知识库'
        : '添加附件';
    }
    var imageTab = document.querySelector('.picker-tab[data-tab="image"]');
    // 图片选择统一走系统相册，内置选择器只保留文件
    if (imageTab) imageTab.hidden = true;

    state.pickerTab = isFileOnly || state.pickerMode === 'attach'
      ? 'file'
      : (initialTab || 'image');
    state.pickerPicked = { image: {}, doc: {} };
    state.imageList = null;
    state.imagesOffset = 0;
    state.imagesHasMore = true;
    state.dirItems = null;
    state.dirPath = '';
    state.workspacePath = '';
    if (window.Android && window.Android.workspacePath) {
      try { state.workspacePath = window.Android.workspacePath(); } catch (e) { /* ignore */ }
    }

    raiseModal(els.pickerBackdrop, els.picker);
    els.pickerBackdrop.classList.add('open');
    els.picker.classList.add('open');
    syncPickerTabs();
    renderPicker();
    updatePickerCount();
    if (state.pickerMode !== 'import' && state.pickerTab === 'image') loadImagePage(true);
    loadDir(state.workspacePath || '');
  }

  function closePicker() {
    els.pickerBackdrop.classList.remove('open');
    els.picker.classList.remove('open');
  }

  window.__onPermissionResult = function (granted) {
    if (!granted) showToast('未授权相册，可用「系统相册」或「文件」选择');
    showPicker(state.pickerMode || 'attach', state.pendingPickerTab || undefined);
    state.pendingPickerTab = null;
  };

  window.__onInsets = function (top, bottom) {
    try {
      // 原生传过来的是物理像素，CSS 用 CSS 像素，必须除以设备像素比
      var dpr = window.devicePixelRatio || 1;
      var cssTop = Math.max(0, (top || 0) / dpr);
      var cssBottom = Math.max(0, (bottom || 0) / dpr);
      document.documentElement.style.setProperty('--inset-top', cssTop + 'px');
      document.documentElement.style.setProperty('--inset-bottom', cssBottom + 'px');
    } catch (e) { /* ignore */ }
  };

  window.__onAppResume = function () {
    if (els.onboard && !els.onboard.hidden) {
      renderPermList();
      return;
    }
    if (!els.picker.classList.contains('open')) return;
    loadDir(state.dirPath || state.workspacePath || '');
    if (state.pickerTab === 'image') loadImagePage(true);
  };

  function loadImagePage(reset) {
    if (reset) {
      state.imageList = [];
      state.imagesOffset = 0;
      state.imagesHasMore = true;
    }
    if (!state.imagesHasMore) return;
    if (!(window.Android && window.Android.listImages)) {
      state.imageList = [];
      renderPicker();
      return;
    }
    window.Android.listImages(state.imagesOffset, 60);
  }

  window.__onImagesPage = function (offset, json) {
    var payload = { items: [], hasMore: false };
    try { payload = JSON.parse(json || '{}'); } catch (e) { /* ignore */ }
    var items = payload.items || [];
    if (!state.imageList) state.imageList = [];
    items.forEach(function (item) { state.imageList.push(item); });
    state.imagesOffset = state.imageList.length;
    state.imagesHasMore = !!payload.hasMore && items.length > 0;
    if (state.pickerTab === 'image') renderPicker();
    updatePickerCount();
  };

  function loadDir(path) {
    state.dirItems = null;
    state.dirLoading = true;
    renderPicker();
    if (window.Android && window.Android.listDir) {
      window.Android.listDir(path || '');
    } else {
      state.dirItems = [];
      state.dirLoading = false;
      renderPicker();
    }
  }

  window.__onDirList = function (json) {
    var payload = {};
    try { payload = JSON.parse(json || '{}'); } catch (e) { /* ignore */ }
    state.dirPath = payload.path || '';
    state.dirParent = payload.parent || '';
    state.dirHasAccess = !!payload.hasAccess;
    state.workspacePath = payload.workspace || state.workspacePath;
    state.dirItems = payload.items || [];
    state.dirLoading = false;
    if (state.pickerTab === 'file') renderPicker();
  };

  window.__onPhotosPicked = function (jsonText) {
    var items = [];
    try { items = JSON.parse(jsonText || '[]'); } catch (e) { items = []; }
    var added = 0;
    items.forEach(function (item) {
      if (!item || !item.dataUrl) return;
      state.pendingImages.push(storePendingImage(item.dataUrl, item.name || '相册照片'));
      added++;
    });
    if (added) {
      renderAttachments();
      updateSendButton();
      showToast('已加入 ' + added + ' 张照片');
    }
  };

  window.__onPhotosError = function (message) {
    showError(message || '读取照片失败');
  };

  window.__onPhotosPickCancelled = function () { /* 用户取消 */ };

  window.__onImagePicked = function (dataUrl) {
    addPendingImage(dataUrl, '相册照片');
  };

  window.__onImagePickError = function (message) {
    showError(message || '读取照片失败');
  };

  window.__onImagePickCancelled = function () {
    /* 用户取消，不提示 */
  };

  window.__onImagesPicked = function (json) {
    var items = [];
    try { items = JSON.parse(json || '[]'); } catch (e) { items = []; }
    items.forEach(function (item) {
      if (item && item.dataUrl) state.pendingImages.push(storePendingImage(item.dataUrl, item.name || '图片'));
    });
    renderAttachments();
    if (items.length) showToast('已添加 ' + items.length + ' 张图片');
  };

  window.__onPickerError = function (message) {
    showError(message || '读取失败');
  };

  function syncPickerTabs() {
    Array.prototype.forEach.call(document.querySelectorAll('.picker-tab'), function (tab) {
      tab.classList.toggle('active', tab.dataset.tab === state.pickerTab);
    });
    if (els.pickerBar) els.pickerBar.hidden = state.pickerTab !== 'file';
  }

  function selectedCount() {
    return Object.keys(state.pickerPicked.image).length + Object.keys(state.pickerPicked.doc).length;
  }

  function updatePickerCount() {
    var count = selectedCount();
    els.pickerCount.textContent = count ? ('已选 ' + count + ' 个') : '未选择';
    els.pickerConfirm.disabled = count === 0;
    els.pickerConfirm.style.opacity = count === 0 ? '.45' : '1';
  }

  function togglePick(kind, key, item) {
    var map = state.pickerPicked[kind];
    if (map[key]) {
      delete map[key];
    } else {
      map[key] = item;
    }
    renderPicker();
    updatePickerCount();
  }

  function makePickerMessage(text) {
    var el = document.createElement('div');
    el.className = 'picker-empty';
    el.textContent = text;
    return el;
  }

  function mimeForExt(ext) {
    var map = {
      pdf: 'application/pdf',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ppt: 'application/vnd.ms-powerpoint',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      xls: 'application/vnd.ms-excel',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      txt: 'text/plain', md: 'text/markdown', csv: 'text/csv',
      json: 'application/json', epub: 'application/epub+zip',
      jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
      gif: 'image/gif', webp: 'image/webp'
    };
    return map[ext] || 'application/octet-stream';
  }

  function renderPicker() {
    els.pickerBody.innerHTML = '';
    if (state.pickerTab === 'image') {
      renderImageTab();
    } else {
      renderFileTab();
    }
    syncPickerTabs();
  }

  function renderImageTab() {
    if (state.imageList === null) {
      els.pickerBody.appendChild(makePickerMessage('正在读取图库…'));
      return;
    }
    if (!state.imageList.length) {
      var fallback = document.createElement('div');
      fallback.className = 'picker-fallback';
      var hint = document.createElement('div');
      hint.className = 'picker-message';
      hint.textContent = '没有读到相册图片。可以直接用系统相册选，或去授权后重试。';
      var systemBtn = document.createElement('button');
      systemBtn.type = 'button';
      systemBtn.className = 'mini-btn';
      systemBtn.textContent = '用系统相册选择';
      systemBtn.addEventListener('click', function () {
        closePicker();
        if (window.Android && window.Android.pickPhotoSystem) window.Android.pickPhotoSystem();
      });
      var grantBtn = document.createElement('button');
      grantBtn.type = 'button';
      grantBtn.className = 'mini-btn';
      grantBtn.textContent = '去授权相册';
      grantBtn.addEventListener('click', function () {
        if (window.Android && window.Android.requestMediaPermission) {
          window.Android.requestMediaPermission();
        }
      });
      fallback.appendChild(hint);
      fallback.appendChild(systemBtn);
      fallback.appendChild(grantBtn);
      els.pickerBody.appendChild(fallback);
      return;
    }

    var grid = document.createElement('div');
    grid.className = 'picker-grid';
    state.imageList.forEach(function (item) {
      var selected = !!state.pickerPicked.image[item.uri];
      var cell = document.createElement('div');
      cell.className = 'picker-item' + (selected ? ' selected' : '');
      var img = document.createElement('img');
      img.alt = item.name || '图片';
      if (item.thumb) img.src = 'data:image/jpeg;base64,' + item.thumb;
      var check = document.createElement('span');
      check.className = 'check';
      check.textContent = '✓';
      cell.appendChild(img);
      cell.appendChild(check);
      cell.addEventListener('click', function () {
        togglePick('image', item.uri, { uri: item.uri, name: item.name });
      });
      grid.appendChild(cell);
    });
    els.pickerBody.appendChild(grid);

    if (state.imagesHasMore) {
      var more = document.createElement('button');
      more.type = 'button';
      more.className = 'picker-more';
      more.textContent = '加载更多图片';
      more.addEventListener('click', function () { loadImagePage(false); });
      els.pickerBody.appendChild(more);
    }
  }

  function renderFileTab() {
    if (state.pickerMode === 'import') {
      var hint = document.createElement('div');
      hint.className = 'picker-warn';
      hint.textContent = '选择官方导出的 deepseek_data-*.zip。文件可以放在「工作区」，授权「所有文件访问」后也能浏览整个存储。';
      els.pickerBody.appendChild(hint);
    } else if (state.pickerMode === 'prompt') {
      var promptHint = document.createElement('div');
      promptHint.className = 'picker-warn';
      promptHint.textContent = '选择 .txt / .md / .json 提示词文件。提示词只作「附加要求」，优先级低于内置系统指令。';
      els.pickerBody.appendChild(promptHint);
    } else if (state.pickerMode === 'font') {
      var fontHint = document.createElement('div');
      fontHint.className = 'picker-warn';
      fontHint.textContent = '选择 .ttf / .otf / .woff2 字体文件（≤30MB）。导入后会自动切换到该字体。';
      els.pickerBody.appendChild(fontHint);
    } else if (state.pickerMode === 'card') {
      var cardHint = document.createElement('div');
      cardHint.className = 'picker-warn';
      cardHint.textContent = '选择角色卡 .json 或内嵌角色卡的 .png（Tavern V1 / Character Card V2/V3）。';
      els.pickerBody.appendChild(cardHint);
    } else if (state.pickerMode === 'knowledge') {
      var knowledgeHint = document.createElement('div');
      knowledgeHint.className = 'picker-warn';
      knowledgeHint.textContent = '选择 .txt / .md / .json 文本文件，导入后会自动切分为知识片段。';
      els.pickerBody.appendChild(knowledgeHint);
    } else if (state.pickerMode === 'backup') {
      var backupHint = document.createElement('div');
      backupHint.className = 'picker-warn';
      backupHint.textContent = '选择本 App 导出的 yaoguang-backup-*.json 备份文件。';
      els.pickerBody.appendChild(backupHint);
    }

    if (els.pickerBar) {
      els.pickerBar.hidden = false;
      els.pickerPath.textContent = state.dirPath || state.workspacePath || '工作区';
      els.pickerUp.disabled = !state.dirParent;
      els.pickerUp.style.opacity = state.dirParent ? '1' : '.4';
    }

    if (state.dirLoading) {
      els.pickerBody.appendChild(makePickerMessage('正在读取目录…'));
      return;
    }

    if (state.dirHasAccess === false) {
      var warn = document.createElement('div');
      warn.className = 'picker-warn';
      var text = document.createElement('div');
      text.textContent = '当前只能在「工作区」里选文件。要浏览整个内部存储，需要授予「所有文件访问」权限。';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '去授权';
      btn.addEventListener('click', function () {
        if (window.Android && window.Android.requestAllFilesAccess) window.Android.requestAllFilesAccess();
      });
      warn.appendChild(text);
      warn.appendChild(btn);
      els.pickerBody.appendChild(warn);
    }

    var items = state.dirItems || [];
    if (!items.length) {
      els.pickerBody.appendChild(makePickerMessage('这个目录是空的。可以把文件放进「工作区」再试。'));
      return;
    }

    items.forEach(function (item) {
      if (item.dir) {
        var dirRow = document.createElement('div');
        dirRow.className = 'picker-dir';
        var dirIcon = document.createElement('span');
        dirIcon.className = 'dir-icon';
        dirIcon.innerHTML = '<svg class="ico tiny" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
        var dirName = document.createElement('span');
        dirName.className = 'file-name';
        dirName.textContent = item.name;
        dirRow.appendChild(dirIcon);
        dirRow.appendChild(dirName);
        dirRow.addEventListener('click', function () { loadDir(item.path); });
        els.pickerBody.appendChild(dirRow);
        return;
      }

      var ext = (item.ext || '').toLowerCase();
      var importable = !item.dir && (ext === 'zip' || ext === 'json');
      var promptable = !item.dir && (ext === 'txt' || ext === 'md' || ext === 'markdown' || ext === 'json');
      var fontable = !item.dir && (ext === 'ttf' || ext === 'otf' || ext === 'woff2' || ext === 'woff');
      var cardable = !item.dir && (ext === 'json' || ext === 'png');
      var backupable = !item.dir && ext === 'json';
      var knowledgeable = !item.dir && (ext === 'txt' || ext === 'md' || ext === 'markdown' || ext === 'json');
      var supported = state.pickerMode === 'import'
        ? importable
        : state.pickerMode === 'prompt'
          ? promptable
          : state.pickerMode === 'font'
            ? fontable
            : state.pickerMode === 'card'
              ? cardable
              : state.pickerMode === 'backup'
                ? backupable
                : state.pickerMode === 'knowledge'
                  ? knowledgeable
                  : (item.isDoc || item.isImage);
      var key = item.path;
      var selected = supported && (state.pickerPicked.doc[key] || state.pickerPicked.image[key]);
      var row = document.createElement('div');
      row.className = 'picker-file' + (selected ? ' selected' : '');
      if (!supported) row.style.opacity = '.4';

      var icon = document.createElement('span');
      icon.className = 'file-icon';
      icon.innerHTML = FILE_ICON_SVG;

      var meta = document.createElement('div');
      meta.className = 'file-meta';
      var name = document.createElement('span');
      name.className = 'file-name';
      name.textContent = item.name;
      var size = document.createElement('span');
      size.className = 'file-size';
      size.textContent = formatSize(item.size) + (item.isImage ? ' · 图片' : '');
      meta.appendChild(name);
      meta.appendChild(size);

      row.appendChild(icon);
      row.appendChild(meta);
      row.addEventListener('click', function () {
        if (state.pickerMode === 'font') {
          if (!supported) { showError('请选择 .ttf / .otf / .woff2 字体文件'); return; }
          closePicker();
          if (window.Android && window.Android.saveFontFile) window.Android.saveFontFile(key);
          return;
        }
        if (state.pickerMode === 'card') {
          if (!supported) { showError('请选择 .json 或 .png 角色卡'); return; }
          closePicker();
          if (window.Android && window.Android.readCardFile) window.Android.readCardFile(key);
          return;
        }
        if (state.pickerMode === 'knowledge') {
          if (!supported) { showError('请选择 .txt / .md / .json 文件'); return; }
          closePicker();
          state.textFilePurpose = 'knowledge';
          if (window.Android && window.Android.readTextFile) window.Android.readTextFile(key);
          return;
        }
        if (state.pickerMode === 'backup') {
          if (!supported) { showError('请选择 .json 备份文件'); return; }
          closePicker();
          importBackupFile(key);
          return;
        }
        if (state.pickerMode === 'prompt') {
          if (!supported) { showError('请选择 .txt / .md / .json 文件'); return; }
          closePicker();
          importPromptFile(key);
          return;
        }
        if (state.pickerMode === 'import') {
          if (!supported) { showError('请选择官方导出的 .zip 文件'); return; }
          closePicker();
          startImport(key);
          return;
        }
        if (!supported) { showError('这个文件类型暂不支持上传'); return; }
        if (item.isImage) {
          if (!supportsImages()) { showError('当前模型不支持图片'); return; }
          togglePick('image', key, { uri: key, name: item.name });
        } else {
          if (!supportsImages()) { showError('文件上传需要 deepseek-flash 模型'); return; }
          togglePick('doc', key, {
            uri: key,
            name: item.name,
            size: item.size,
            mime: mimeForExt(item.ext),
            purpose: documentPurpose(item.name)
          });
        }
      });
      els.pickerBody.appendChild(row);
    });
  }

  function importPromptFile(path) {
    if (!(window.Android && window.Android.readTextFile)) {
      showError('当前环境不支持导入提示词');
      return;
    }
    showToast('正在读取提示词文件…');
    window.Android.readTextFile(path);
  }

  window.__onTextFile = function (text, path) {
    if (state.textFilePurpose === 'knowledge') {
      state.textFilePurpose = '';
      importKnowledgeText(text, path);
      return;
    }
    var value = String(text == null ? '' : text).trim();
    if (!value) { showError('提示词文件是空的'); return; }
    if (state.promptTarget === 'private') {
      state.settings.privatePrompt = value;
    } else {
      state.settings.systemPrompt = value;
    }
    state.promptTarget = 'normal';
    saveSettings();
    syncSettingUI();
    showToast('已导入提示词（' + value.length + ' 字）');
  };

  window.__onTextFileError = function (message) {
    showError(message || '读取提示词失败');
  };

  function startImport(path) {
    if (!(window.Android && window.Android.importHistory)) {
      showError('当前环境不支持导入');
      return;
    }
    state.importBuffer = '';
    showToast('正在解析导入包…');
    window.Android.importHistory(path);
  }

  window.__onImportChunk = function (index, chunk) {
    state.importBuffer += chunk;
  };

  window.__onImportDone = function () {
    var buffer = state.importBuffer || '';
    state.importBuffer = '';
    try {
      var arr = JSON.parse(buffer || '[]');
      if (!Array.isArray(arr) || !arr.length) {
        showError('导入包里没有会话');
        return;
      }
      var imported = 0;
      var firstId = null;
      arr.forEach(function (item) {
        var messages = (item.messages || []).map(function (m) {
          return {
            role: m.role === 'user' ? 'user' : 'assistant',
            content: m.content || '',
            reasoning: m.reasoning || '',
            seconds: (typeof m.seconds === 'number') ? m.seconds : undefined,
            ts: item.updated_at || Date.now()
          };
        }).filter(function (m) { return m.content || m.reasoning; });

        if (!messages.length) return;
        var id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        var session = {
          id: id,
          title: item.title || '导入的对话',
          createdAt: item.inserted_at || Date.now(),
          updatedAt: item.updated_at || Date.now(),
          messages: messages,
          imported: true
        };
        state.sessions.unshift(session);
        if (!firstId) firstId = id;
        imported++;
      });

      if (state.sessions.length > MAX_SESSIONS) state.sessions = state.sessions.slice(0, MAX_SESSIONS);
      if (firstId) state.currentId = firstId;
      state.renderLimit = 60;
      state.autoScroll = true;
      persistSessions();
      persistCurrent();
      renderSessionList();
      renderCurrent();
      showToast(imported ? ('已导入 ' + imported + ' 个会话') : '没有可导入的会话');
    } catch (e) {
      showError('导入结果解析失败');
    }
  };

  window.__onImportError = function (message) {
    state.importBuffer = '';
    showError(message || '导入失败');
  };

  function confirmPicker() {
    var images = Object.keys(state.pickerPicked.image).map(function (key) {
      return state.pickerPicked.image[key];
    });
    var docs = Object.keys(state.pickerPicked.doc).map(function (key) {
      return state.pickerPicked.doc[key];
    });

    if (!images.length && !docs.length) { closePicker(); return; }

    docs.forEach(function (doc) {
      if (attachmentCount() >= 6) return;
      state.pendingFiles.push({
        name: doc.name,
        size: doc.size,
        mime: doc.mime,
        base64: '',
        uri: doc.uri,
        purpose: doc.purpose,
        fileId: null
      });
    });

    if (images.length && window.Android && window.Android.pickImages) {
      showToast('正在读取 ' + images.length + ' 张图片…');
      window.Android.pickImages(JSON.stringify(images.map(function (item) {
        return { uri: item.uri, name: item.name };
      })));
    }

    renderAttachments();
    closePicker();
  }

  /* ---- 上传到 Files API ---- */

  var uploadCallbacks = {};
  var uploadSeq = 0;

  window.__onFileUploaded = function (callbackId, fileId) {
    var callbacks = uploadCallbacks[callbackId];
    if (!callbacks) return;
    delete uploadCallbacks[callbackId];
    callbacks.resolve(fileId);
  };

  window.__onFileUploadError = function (callbackId, message) {
    var callbacks = uploadCallbacks[callbackId];
    if (!callbacks) return;
    delete uploadCallbacks[callbackId];
    callbacks.reject(new Error(message || '上传失败'));
  };

  function uploadFileNative(file) {
    return new Promise(function (resolve, reject) {
      var callbackId = 'u' + (++uploadSeq);
      var timer = setTimeout(function () {
        if (uploadCallbacks[callbackId]) {
          delete uploadCallbacks[callbackId];
          reject(new Error('上传超时'));
        }
      }, 180000);

      uploadCallbacks[callbackId] = {
        resolve: function (fileId) { clearTimeout(timer); resolve(fileId); },
        reject: function (err) { clearTimeout(timer); reject(err); }
      };

      try {
        window.Android.uploadFile(JSON.stringify({
          callbackId: callbackId,
          url: state.settings.baseUrl.trim().replace(/\/+$/, '') + '/files',
          auth: 'Bearer ' + state.settings.apiKey.trim(),
          filename: file.name,
          mime: file.mime,
          purpose: file.purpose,
          data: file.base64
        }));
      } catch (e) {
        clearTimeout(timer);
        delete uploadCallbacks[callbackId];
        reject(e);
      }
    });
  }

  function uploadFileUriNative(file) {
    return new Promise(function (resolve, reject) {
      var callbackId = 'u' + (++uploadSeq);
      var timer = setTimeout(function () {
        if (uploadCallbacks[callbackId]) {
          delete uploadCallbacks[callbackId];
          reject(new Error('上传超时'));
        }
      }, 180000);

      uploadCallbacks[callbackId] = {
        resolve: function (fileId) { clearTimeout(timer); resolve(fileId); },
        reject: function (err) { clearTimeout(timer); reject(err); }
      };

      try {
        window.Android.uploadFileUri(JSON.stringify({
          callbackId: callbackId,
          url: state.settings.baseUrl.trim().replace(/\/+$/, '') + '/files',
          auth: 'Bearer ' + state.settings.apiKey.trim(),
          filename: file.name,
          mime: file.mime || 'application/octet-stream',
          purpose: file.purpose || 'user_data',
          uri: file.uri,
          size: file.size || -1
        }));
      } catch (e) {
        clearTimeout(timer);
        delete uploadCallbacks[callbackId];
        reject(e);
      }
    });
  }

  async function uploadPendingFiles() {
    var pending = state.pendingFiles.filter(function (file) { return !file.fileId; });
    if (!pending.length) return true;
    if (!(window.Android && window.Android.uploadFile)) {
      showError('当前环境不支持文件上传');
      return false;
    }

    state.uploading = true;
    updateSendButton();
    showToast('正在上传 ' + pending.length + ' 个文件…');
    try {
      // 多线程并行上传：每个文件走各自的原生线程，不再串行等待
      await Promise.all(pending.map(async function (file) {
        if (file.uri) {
          file.fileId = await uploadFileUriNative(file);
        } else if (file.base64) {
          file.fileId = await uploadFileNative(file);
        } else {
          throw new Error('附件数据缺失，请重新选择');
        }
        file.base64 = '';
        renderAttachments();
      }));
      return true;
    } catch (e) {
      showError('文件上传失败：' + ((e && e.message) || '未知错误'));
      return false;
    } finally {
      state.uploading = false;
      updateSendButton();
    }
  }

  function makeFilePill(file) {
    var pill = document.createElement('span');
    pill.className = 'file-pill';
    var icon = document.createElement('span');
    icon.className = 'file-icon';
    icon.innerHTML = FILE_ICON_SVG;
    var name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = file.name || '文件';
    pill.appendChild(icon);
    pill.appendChild(name);
    return pill;
  }

  /* ---------------- 会话抽屉 ---------------- */

  function togglePin(id) {
    for (var i = 0; i < state.sessions.length; i++) {
      if (state.sessions[i].id === id) {
        state.sessions[i].pinned = !state.sessions[i].pinned;
        break;
      }
    }
    persistSessions();
    renderSessionList();
  }

  function persistGroups() {
    try {
      localStorage.setItem(STORE_GROUPS, JSON.stringify(state.groups));
    } catch (e) {
      showError('分组保存失败（本地空间不足）');
    }
  }

  function persistGroupCollapse() {
    try {
      localStorage.setItem(STORE_GROUP_COLLAPSE, JSON.stringify(state.groupCollapse));
    } catch (e) { /* ignore */ }
  }

  function dropPrivateSessions() {
    var hadPrivate = state.sessions.some(function (session) { return session.private; });
    if (!hadPrivate) return false;
    var current = currentSession();
    state.sessions = state.sessions.filter(function (session) { return !session.private; });
    if (current && current.private) {
      state.currentId = null;
      persistCurrent();
    }
    return true;
  }

  function startPrivateChat() {
    stopStreaming();
    stopSpeaking();
    dropPrivateSessions();

    var session = {
      id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title: '私密对话',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      private: true
    };
    state.sessions.unshift(session);
    state.currentId = session.id;
    state.renderLimit = 60;
    persistCurrent();
    renderSessionList();
    renderCurrent();
    closeDrawer();
    showToast('私密对话已开启：不写入本地记录，结束即消失');
  }

  function endPrivateChat(showTip) {
    var had = dropPrivateSessions();
    if (had) {
      renderSessionList();
      renderCurrent();
      if (showTip !== false) showToast('私密对话已结束，内容未保存');
    }
  }

  function sessionRow(session) {
    var row = document.createElement('div');
    row.className = 'session' + (session.id === state.currentId ? ' active' : '');
    row.dataset.id = session.id;

    var main = document.createElement('div');
    main.className = 'session-main';

    var name = document.createElement('div');
    name.className = 'session-name';
    name.textContent = session.title || '新对话';

    var time = document.createElement('div');
    time.className = 'session-time';
    time.appendChild(document.createTextNode(relativeTime(session.updatedAt)));
    var sep = document.createElement('span');
    sep.className = 'dot-sep';
    time.appendChild(sep);
    var drawerQuery = (els.sessionSearch.value || '').trim();
    if (drawerQuery) {
      var hitCount = searchMatchesInSession(session, drawerQuery).length;
      time.appendChild(document.createTextNode(hitCount ? (hitCount + ' 处匹配') : (sessionMessageCount(session) + ' 条')));
    } else {
      time.appendChild(document.createTextNode(sessionMessageCount(session) + ' 条'));
    }

    main.appendChild(name);
    main.appendChild(time);

    var move = document.createElement('button');
    move.className = 'session-move';
    move.setAttribute('aria-label', '移动到分组');
    move.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h6l2 3h8v9H4z"/><path d="M12 13v5M9.5 15.5h5"/></svg>';
    move.addEventListener('click', function (event) {
      event.stopPropagation();
      openGroupSheet('move', session.id);
    });

    var pin = document.createElement('button');
    pin.className = 'session-pin' + (session.pinned ? ' on' : '');
    pin.setAttribute('aria-label', session.pinned ? '取消置顶' : '置顶');
    pin.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-.8 6.2 2.8 2.6H7l2.8-2.6L9 4zM12 13v7"/></svg>';
    pin.addEventListener('click', function (event) {
      event.stopPropagation();
      togglePin(session.id);
    });

    var del = document.createElement('button');
    del.className = 'session-del';
    del.setAttribute('aria-label', '删除对话');
    del.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';
    del.addEventListener('click', function (event) {
      event.stopPropagation();
      deleteSession(session.id);
    });

    row.appendChild(main);
    row.appendChild(move);
    row.appendChild(pin);
    row.appendChild(del);
    row.addEventListener('click', function () {
      var query = (els.sessionSearch.value || '').trim();
      openSession(session.id);
      if (query) {
        setTimeout(function () { startChatSearch(query); }, 120);
      }
    });
    return row;
  }

  function groupHeader(name, key, count, collapsed) {
    var head = document.createElement('div');
    head.className = 'group-head' + (collapsed ? ' collapsed' : '');

    var chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('class', 'ico tiny chevron');
    chevron.setAttribute('viewBox', '0 0 24 24');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M6 9l6 6 6-6');
    chevron.appendChild(path);

    var label = document.createElement('span');
    label.className = 'group-head-name';
    label.textContent = name;

    var badge = document.createElement('span');
    badge.className = 'group-head-count';
    badge.textContent = count + ' 个';

    head.appendChild(chevron);
    head.appendChild(label);
    head.appendChild(badge);
    head.addEventListener('click', function () {
      state.groupCollapse[key] = !state.groupCollapse[key];
      persistGroupCollapse();
      renderSessionList();
    });
    return head;
  }

  function renderSessionList() {
    els.sessionList.innerHTML = '';
    var visible = state.sessions.filter(function (session) { return !session.private; });
    els.sessionCount.textContent = visible.length + ' 个对话';

    var current = currentSession();
    els.privateBanner.hidden = !(current && current.private);

    var query = (els.sessionSearch.value || '').trim().toLowerCase();
    var sortSessions = function (a, b) {
      if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    };

    if (query) {
      var matched = visible.filter(function (session) {
        if ((session.title || '').toLowerCase().indexOf(query) >= 0) return true;
        return (session.messages || []).some(function (m) {
          return (m.content || '').toLowerCase().indexOf(query) >= 0;
        });
      }).sort(sortSessions);

      if (!matched.length) {
        var empty = document.createElement('div');
        empty.className = 'drawer-empty';
        empty.textContent = '没有匹配的对话';
        els.sessionList.appendChild(empty);
        return;
      }
      matched.forEach(function (session) { els.sessionList.appendChild(sessionRow(session)); });
      return;
    }

    var groups = state.groups.slice().sort(function (a, b) {
      return (a.order || 0) - (b.order || 0);
    });

    if (!groups.length) {
      var all = visible.slice().sort(sortSessions);
      if (!all.length) {
        var emptyAll = document.createElement('div');
        emptyAll.className = 'drawer-empty';
        emptyAll.textContent = '还没有历史对话';
        els.sessionList.appendChild(emptyAll);
        return;
      }
      all.forEach(function (session) { els.sessionList.appendChild(sessionRow(session)); });
      return;
    }

    groups.forEach(function (group) {
      var sessions = visible.filter(function (session) {
        return (session.groupId || '') === group.id;
      }).sort(sortSessions);

      var collapsed = !!state.groupCollapse[group.id];
      els.sessionList.appendChild(groupHeader(group.name, group.id, sessions.length, collapsed));
      if (!collapsed) {
        var wrap = document.createElement('div');
        wrap.className = 'group-sessions';
        sessions.forEach(function (session) { wrap.appendChild(sessionRow(session)); });
        if (!sessions.length) {
          var hint = document.createElement('div');
          hint.className = 'drawer-empty';
          hint.textContent = '这个分组还没有对话';
          wrap.appendChild(hint);
        }
        els.sessionList.appendChild(wrap);
      }
    });

    var groupIds = groups.map(function (group) { return group.id; });
    var ungrouped = visible.filter(function (session) {
      return !session.groupId || groupIds.indexOf(session.groupId) < 0;
    }).sort(sortSessions);

    if (ungrouped.length) {
      var key = '__ungrouped';
      var collapsedUngrouped = !!state.groupCollapse[key];
      els.sessionList.appendChild(groupHeader('未分组', key, ungrouped.length, collapsedUngrouped));
      if (!collapsedUngrouped) {
        var wrapUngrouped = document.createElement('div');
        wrapUngrouped.className = 'group-sessions';
        ungrouped.forEach(function (session) { wrapUngrouped.appendChild(sessionRow(session)); });
        els.sessionList.appendChild(wrapUngrouped);
      }
    }
  }

  /* ---------------- 分组管理面板 ---------------- */

  function openGroupSheet(mode, sessionId) {
    raiseModal(els.groupBackdrop, els.groupSheet);
    state.groupSheetMode = mode || 'manage';
    state.movingSessionId = sessionId || null;
    els.groupSheetTitle.textContent = state.groupSheetMode === 'move' ? '移动到分组' : '分组管理';
    renderGroupSheet();
    els.groupBackdrop.classList.add('open');
    els.groupSheet.classList.add('open');
  }

  function closeGroupSheet() {
    els.groupBackdrop.classList.remove('open');
    els.groupSheet.classList.remove('open');
  }

  function groupSheetItem(label, active, onPick) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'sheet-item' + (active ? ' selected' : '');
    var text = document.createElement('span');
    text.textContent = label;
    button.appendChild(text);
    if (active) {
      var check = document.createElement('span');
      check.className = 'check';
      check.textContent = '✓';
      button.appendChild(check);
    }
    button.addEventListener('click', onPick);
    return button;
  }

  function renderGroupSheet() {
    var body = els.groupSheetBody;
    body.innerHTML = '';

    if (state.groupSheetMode === 'move') {
      var session = null;
      for (var i = 0; i < state.sessions.length; i++) {
        if (state.sessions[i].id === state.movingSessionId) { session = state.sessions[i]; break; }
      }
      body.appendChild(groupSheetItem('不分组', session && !session.groupId ? true : false, function () {
        moveSessionToGroup('');
      }));
      state.groups.forEach(function (group) {
        body.appendChild(groupSheetItem(group.name, session && session.groupId === group.id, function () {
          moveSessionToGroup(group.id);
        }));
      });
      return;
    }

    if (!state.groups.length) {
      var empty = document.createElement('div');
      empty.className = 'drawer-empty';
      empty.textContent = '还没有分组，先在下面创建一个。';
      body.appendChild(empty);
      return;
    }

    state.groups.forEach(function (group) {
      var row = document.createElement('div');
      row.className = 'group-manage-row';

      var name = document.createElement('span');
      name.className = 'group-name';
      name.textContent = group.name;

      var rename = document.createElement('button');
      rename.type = 'button';
      rename.className = 'mini-btn';
      rename.textContent = '重命名';
      rename.addEventListener('click', function () {
        row.innerHTML = '';
        var input = document.createElement('input');
        input.className = 'sheet-input';
        input.value = group.name;
        var save = document.createElement('button');
        save.type = 'button';
        save.className = 'mini-btn';
        save.textContent = '保存';
        save.addEventListener('click', function () {
          var value = input.value.trim();
          if (!value) { showError('名称不能为空'); return; }
          group.name = value;
          persistGroups();
          renderGroupSheet();
          renderSessionList();
        });
        row.appendChild(input);
        row.appendChild(save);
        input.focus();
      });

      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'mini-btn';
      remove.textContent = '删除';
      remove.addEventListener('click', function () {
        state.groups = state.groups.filter(function (item) { return item.id !== group.id; });
        state.sessions.forEach(function (item) {
          if (item.groupId === group.id) item.groupId = '';
        });
        persistGroups();
        persistSessions();
        renderGroupSheet();
        renderSessionList();
        showToast('分组已删除，对话回到未分组');
      });

      row.appendChild(name);
      row.appendChild(rename);
      row.appendChild(remove);
      body.appendChild(row);
    });
  }

  function moveSessionToGroup(groupId) {
    var session = null;
    for (var i = 0; i < state.sessions.length; i++) {
      if (state.sessions[i].id === state.movingSessionId) { session = state.sessions[i]; break; }
    }
    if (session) {
      if (groupId) session.groupId = groupId;
      else delete session.groupId;
      persistSessions();
      renderSessionList();
      showToast(groupId ? '已移动到分组' : '已移出分组');
    }
    closeGroupSheet();
  }

  function createGroupFromInput() {
    var value = (els.groupNameInput.value || '').trim();
    if (!value) { showError('先填分组名称'); return; }
    var group = {
      id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: value,
      order: state.groups.length,
      createdAt: Date.now()
    };
    state.groups.push(group);
    persistGroups();
    els.groupNameInput.value = '';
    if (state.groupSheetMode === 'move' && state.movingSessionId) {
      moveSessionToGroup(group.id);
    } else {
      renderGroupSheet();
      renderSessionList();
      showToast('分组已创建：' + value);
    }
  }

  function openDrawer() {
    renderSessionList();
    els.drawerBackdrop.classList.add('open');
    els.drawer.classList.add('open');
    fetchModels(false);
  }

  function closeDrawer() {
    els.drawerBackdrop.classList.remove('open');
    els.drawer.classList.remove('open');
  }

  /* ---------------- 手势健壮性：系统边缘返回手势会把事件截走，必须有兜底 ---------------- */

  var gestureResetters = [];
  var lastGestureActivity = 0;
  var gestureActive = 0;

  function isGestureBlockedTarget(target) {
    if (!target || !target.closest) return false;
    return !!target.closest(
      'button, a, input, textarea, select, label, [contenteditable="true"], ' +
      '.composer, .input-card, .attachments, .attachment, .switch, .chip, ' +
      '.quote-bar, .sheet, .picker, .modal, .plus-sheet'
    );
  }

  function markGestureActivity() {
    lastGestureActivity = Date.now();
  }

  function resetAllGestures() {
    try {
      gestureResetters.forEach(function (fn) { fn(); });
    } catch (e) { /* ignore */ }
    gestureActive = 0;
    // 强制清掉可能卡住的位移/拖拽状态
    Array.prototype.forEach.call(document.querySelectorAll('.page.dragging, .drawer.dragging'), function (el) {
      el.classList.remove('dragging');
      el.style.transform = '';
    });
    var backdrop = document.getElementById('drawerBackdrop');
    if (backdrop) backdrop.classList.remove('dragging');
    var drawer = document.getElementById('drawer');
    if (drawer) drawer.style.transform = '';
    document.documentElement.classList.remove('drawer-dragging');
    document.documentElement.classList.remove('gesture-dragging');
    if (document.querySelector('.drawer.open') === null && backdrop) {
      backdrop.classList.remove('open');
      backdrop.style.opacity = '';
    }
  }

  // 每 800ms 检查一次：有手势标记但 1.2s 没有任何触摸活动，判定为被系统截断，强制复位
  setInterval(function () {
    if (gestureActive > 0 && Date.now() - lastGestureActivity > 2500) {
      resetAllGestures();
    }
  }, 800);

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') resetAllGestures();
  });
  window.addEventListener('blur', function () {
    lastGestureActivity = 0;
    resetAllGestures();
  });

  function setupDrawerGesture() {
    var drawer = els.drawer;
    var backdrop = els.drawerBackdrop;
    var tracking = false;
    var mode = null;
    var startX = 0;
    var startY = 0;
    var width = 320;
    var offset = 0;
    var horizontal = false;

    function pagesOpen() {
      return (els.settingsPage && els.settingsPage.classList.contains('open')) ||
        (els.aboutPage && els.aboutPage.classList.contains('open'));
    }

    var dragRaf = 0;
    var dragPending = null;

    function scheduleDrag(px, opacityOverride) {
      dragPending = { px: px, opacity: opacityOverride };
      if (dragRaf) return;
      dragRaf = requestAnimationFrame(function () {
        dragRaf = 0;
        if (!dragPending) return;
        var frame = dragPending;
        dragPending = null;
        drawer.style.transform = 'translateX(' + frame.px + 'px)';
        var alpha = (typeof frame.opacity === 'number')
          ? frame.opacity
          : Math.max(0, Math.min(1, 1 + frame.px / width));
        backdrop.style.opacity = String(alpha);
      });
    }

    function stopDragClass() {
      setTimeout(function () {
        document.documentElement.classList.remove('drawer-dragging');
      }, 360);
    }

    function begin(m, x, y) {
      markGestureActivity();
      if (!tracking) gestureActive++;
      document.documentElement.classList.add('drawer-dragging');
      document.documentElement.classList.add('gesture-dragging');
      tracking = true;
      mode = m;
      startX = x;
      startY = y;
      horizontal = false;
      width = drawer.getBoundingClientRect().width || 320;
      drawer.classList.add('dragging');
      backdrop.classList.add('dragging');
      if (m === 'open') backdrop.classList.add('open');
    }

    function reset() {
      if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
      dragPending = null;
      stopDragClass();
      tracking = false;
      mode = null;
      horizontal = false;
      drawer.classList.remove('dragging');
      backdrop.classList.remove('dragging');
      drawer.style.transform = '';
      backdrop.style.opacity = '';
      if (tracking) gestureActive = Math.max(0, gestureActive - 1);
      tracking = false;
    }
    gestureResetters.push(reset);

    function settle() {
      if (!tracking) return;
      var shouldOpen = (mode === 'open')
        ? offset > -(width * 0.55)
        : offset > -(width * 0.45);

      if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
      dragPending = null;
      stopDragClass();

      drawer.classList.remove('dragging');
      backdrop.classList.remove('dragging');

      if (shouldOpen) {
        if (horizontal) renderSessionList();
        drawer.classList.add('open');
        backdrop.classList.add('open');
      } else {
        drawer.classList.remove('open');
        backdrop.classList.remove('open');
      }

      drawer.style.transform = '';
      backdrop.style.opacity = '';
      if (tracking) gestureActive = Math.max(0, gestureActive - 1);
      tracking = false;
      mode = null;
      horizontal = false;
      offset = 0;
    }

    /* 左边缘向右拖：拉出抽屉 */
    document.addEventListener('touchstart', function (event) {
      if (!state.settings.gesturesEnabled) return;
      if (isGestureBlockedTarget(event.target)) return;
      if (event.touches.length !== 1 || pagesOpen()) return;
      var x = event.touches[0].clientX;
      if (drawer.classList.contains('open')) return;
      // 避开系统返回手势的边缘 28px；从左侧 28px~22% 区域起手拉抽屉
      var edgeLimit = Math.min(120, window.innerWidth * 0.22);
      if (x > 28 && x <= edgeLimit) begin('open', x, event.touches[0].clientY);
    }, { passive: true });

    document.addEventListener('touchmove', function (event) {
      if (!tracking) return;
      markGestureActivity();
      var touch = event.touches[0];
      var dx = touch.clientX - startX;
      var dy = touch.clientY - startY;

      if (!horizontal) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.2) horizontal = true;
        else { reset(); return; }
      }

      event.preventDefault();
      offset = Math.max(-(width + 24), Math.min(0, -(width + 24) + dx));
      scheduleDrag(offset);
    }, { passive: false });

    document.addEventListener('touchend', settle);
    document.addEventListener('touchcancel', reset);

    /* 聊天区从左往右滑：抽屉跟手展开 */
    var swipe = null;

    function swipeStart(event) {
      if (!state.settings.gesturesEnabled) { swipe = null; return; }
      if (isGestureBlockedTarget(event.target)) { swipe = null; return; }
      if (event.touches.length !== 1 || pagesOpen() || drawer.classList.contains('open')) {
        swipe = null;
        return;
      }
      var target = event.target;
      if (target && target.closest &&
          (target.closest('.composer') ||
           target.closest('.func-toggles') ||
           target.closest('.code-pre') ||
           target.closest('.markdown table') ||
           target.closest('.summary-card') ||
           target.closest('.sources'))) {
        swipe = null;
        return;
      }
      var touch = event.touches[0];
      if (touch.clientX <= 28 || touch.clientX >= window.innerWidth - 28) return; // 避开系统返回手势区
      markGestureActivity();
      width = drawer.getBoundingClientRect().width || 320;
      swipe = { x: touch.clientX, y: touch.clientY, time: Date.now(), active: true, horizontal: false };
    }

    function swipeMove(event) {
      if (!swipe || !swipe.active) return;
      markGestureActivity();
      var touch = event.touches[0];
      var dx = touch.clientX - swipe.x;
      var dy = touch.clientY - swipe.y;

      if (!swipe.horizontal) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.3) swipe.horizontal = true;
        else { swipe.active = false; return; }
      }

      if (dx > 0) {
        var reveal = Math.min(width * 0.55, dx * 0.8);
        if (!document.documentElement.classList.contains('drawer-dragging')) {
          document.documentElement.classList.add('drawer-dragging');
        }
        if (!drawer.classList.contains('dragging')) {
          drawer.classList.add('dragging');
          backdrop.classList.add('dragging');
          backdrop.classList.add('open');
        }
        scheduleDrag(-(width + 24) + reveal, Math.min(1, (reveal / width) * 1.8));
      }
    }

    function swipeEnd(event) {
      if (!swipe || !swipe.active) { swipe = null; return; }
      markGestureActivity();
      var touch = event.changedTouches[0];
      var dx = touch.clientX - swipe.x;
      var dy = Math.abs(touch.clientY - swipe.y);
      var elapsed = Date.now() - swipe.time;
      var horizontal = swipe.horizontal;
      swipe = null;

      if (!horizontal) return;

      var shouldOpen = dx > 70 || (elapsed < 420 && dx > 42 && dy < 120);

      if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
      dragPending = null;
      stopDragClass();
      drawer.classList.remove('dragging');
      backdrop.classList.remove('dragging');
      if (shouldOpen) openDrawer();
      else backdrop.classList.remove('open');
      drawer.style.transform = '';
      backdrop.style.opacity = '';
    }

    els.content.addEventListener('touchstart', swipeStart, { passive: true });
    els.content.addEventListener('touchmove', swipeMove, { passive: true });
    els.content.addEventListener('touchend', swipeEnd);
    els.content.addEventListener('touchcancel', function () {
      swipe = null;
      if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
      dragPending = null;
      stopDragClass();
      drawer.classList.remove('dragging');
      backdrop.classList.remove('dragging');
      drawer.style.transform = '';
      backdrop.style.opacity = '';
    });
  }

  /* 整页右滑返回（设置 / 关于） */
  function setupPageSwipe(page, closeFn) {
    if (!page) return;
    var swipe = null;
    var raf = 0;
    var pendingX = 0;

    function resetPage() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      page.classList.remove('dragging');
      page.style.transform = '';
      if (swipe) gestureActive = Math.max(0, gestureActive - 1);
      swipe = null;
    }
    gestureResetters.push(resetPage);

    function paintPage() {
      raf = 0;
      if (!page.classList.contains('dragging')) return;
      page.style.transform = 'translate3d(' + pendingX + 'px,0,0)';
    }

    page.addEventListener('touchstart', function (event) {
      if (!state.settings.gesturesEnabled) { swipe = null; return; }
      if (isGestureBlockedTarget(event.target)) { swipe = null; return; }
      if (event.touches.length !== 1) { swipe = null; return; }
      var x = event.touches[0].clientX;
      if (x < 28 || x > window.innerWidth - 28) { swipe = null; return; }
      markGestureActivity();
      gestureActive++;
      swipe = { x: x, y: event.touches[0].clientY, active: true };
    }, { passive: true });

    page.addEventListener('touchmove', function (event) {
      if (!swipe || !swipe.active) return;
      markGestureActivity();
      var dx = event.touches[0].clientX - swipe.x;
      var dy = event.touches[0].clientY - swipe.y;

      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.2) { swipe.active = false; return; }
      if (dx <= 0) return;

      event.preventDefault();
      if (!page.classList.contains('dragging')) {
        page.classList.add('dragging');
        document.documentElement.classList.add('gesture-dragging');
      }
      pendingX = Math.max(0, dx);
      if (!raf) raf = requestAnimationFrame(paintPage);
    }, { passive: false });

    function end(event) {
      if (!swipe || !swipe.active) { swipe = null; return; }
      markGestureActivity();
      var dx = event.changedTouches[0].clientX - swipe.x;
      var dy = Math.abs(event.changedTouches[0].clientY - swipe.y);
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      page.classList.remove('dragging');
      document.documentElement.classList.remove('gesture-dragging');
      page.style.transform = '';
      gestureActive = Math.max(0, gestureActive - 1);
      swipe = null;

      if (dx > 80 && dy < 120) closeFn();
    }

    page.addEventListener('touchend', end);
    page.addEventListener('touchcancel', resetPage);
    window.addEventListener('touchend', function (event) {
      if (swipe) end(event);
    }, { passive: true });
  }

  function openSession(id) {
    if (state.chatSearch) {
      state.chatSearch = null;
      updateChatSearchUI();
    }
    if (id === state.currentId) {
      closeDrawer();
      return;
    }
    stopStreaming();
    stopSpeaking();
    dropPrivateSessions();
    state.renderLimit = 60;
    state.autoScroll = true;
    state.currentId = id;
    persistCurrent();
    renderCurrent();
    renderSessionList();
    closeDrawer();
  }

  function newChat() {
    if (state.chatSearch) {
      state.chatSearch = null;
      updateChatSearchUI();
    }
    stopStreaming();
    stopSpeaking();
    dropPrivateSessions();
    state.renderLimit = 60;
    state.autoScroll = true;
    state.currentId = null;
    persistCurrent();
    els.messages.innerHTML = '';
    setHasMessages(false);
    updateContextBar();
    renderSessionList();
    closeDrawer();
    els.input.focus();
  }

  function deleteSession(id) {
    var index = -1;
    for (var i = 0; i < state.sessions.length; i++) {
      if (state.sessions[i].id === id) { index = i; break; }
    }
    if (index < 0) return;

    var removed = state.sessions.splice(index, 1)[0];
    if (state.currentId === id) {
      state.currentId = state.sessions.length ? state.sessions[0].id : null;
      persistCurrent();
      renderCurrent();
    }
    persistSessions();
    renderSessionList();

    showToast('已删除对话', function () {
      state.sessions.splice(Math.min(index, state.sessions.length), 0, removed);
      if (!state.currentId) {
        state.currentId = removed.id;
        persistCurrent();
        renderCurrent();
      }
      persistSessions();
      renderSessionList();
    });
  }

  /* ---------------- 轻提示 ---------------- */

  var toastTimer = null;

  var layerTop = 1000;

  /** 新打开的弹层放到最上面，避免和之前打开的弹层重叠 */
  function raiseLayer(el) {
    if (!el) return;
    layerTop += 2;
    el.style.zIndex = String(layerTop);
  }

  function raiseModal(backdrop, sheet) {
    raiseLayer(backdrop);
    raiseLayer(sheet);
  }

  function showToast(text, onUndo) {
    els.toastText.textContent = text;
    els.toast.hidden = false;
    requestAnimationFrame(function () { els.toast.classList.add('show'); });

    els.toastAction.hidden = !onUndo;
    els.toastAction.onclick = function () {
      hideToast();
      if (onUndo) onUndo();
    };

    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 4000);
  }

  function hideToast() {
    els.toast.classList.remove('show');
    clearTimeout(toastTimer);
    setTimeout(function () { els.toast.hidden = true; }, 260);
  }

  /* ---------------- 发送 / 重试 / 重新生成 ---------------- */

  function setSendingUI(sending) {
    els.sendBtn.classList.toggle('sending', sending);
    if (sending) els.sendBtn.disabled = false;
    else updateSendButton();
  }

  function stopStreaming() {
    abortAll();
    state.controller = null;
  }

  /** 把项目完整资料拼到本会话的第一条用户消息里（只出现一次，随历史保留） */
  function injectProjectIntro(out) {
    var firstUser = -1;
    for (var i = 0; i < out.length; i++) {
      if (out[i] && out[i].role === 'user') { firstUser = i; break; }
    }
    if (firstUser < 0) return out;

    var header = '【以下为本项目背景资料，已随本对话自动注入一次】\n' + PROJECT_INFO + '\n\n【用户的第一条消息】\n';
    var message = out[firstUser];
    if (typeof message.content === 'string') {
      message.content = header + message.content;
      return out;
    }
    if (Array.isArray(message.content)) {
      var textPart = null;
      for (var j = 0; j < message.content.length; j++) {
        if (message.content[j] && message.content[j].type === 'text') { textPart = message.content[j]; break; }
      }
      if (textPart) {
        textPart.text = header + (textPart.text || '');
      } else {
        message.content.unshift({ type: 'text', text: header });
      }
    }
    return out;
  }

  function buildApiMessages(session) {
    var out = [];
    var system = buildSummarySystem(session);
    if (system) out.push({ role: 'system', content: system });
    session.messages.forEach(function (m) {
      if (m.role === 'user') {
        var images = m.images || [];
        var files = m.files || [];
        var quotePrefix = '';
        if (m.quote && m.quote.content) {
          quotePrefix = '【引用' + (m.quote.role === 'user' ? '用户' : '助手') + '的消息】\n' + m.quote.content + '\n\n【我的消息】\n';
        }
        if (images.length || files.length) {
          var parts = [{ type: 'text', text: quotePrefix + (m.content || '请查看我上传的内容') }];
          images.forEach(function (src) {
            var resolved = resolveImageForApi(src);
            if (resolved) parts.push({ type: 'image_url', image_url: { url: resolved } });
          });
          files.forEach(function (file) {
            if (file.fileId) parts.push({ type: 'file', file_id: file.fileId });
          });
          out.push({ role: 'user', content: parts });
        } else if (m.content) {
          out.push({ role: 'user', content: quotePrefix + m.content });
        }
      } else if (m.content) {
        out.push({ role: 'assistant', content: m.content });
      }
    });
    return injectProjectIntro(out);
  }

  function describeHttpError(status, raw) {
    if (!raw) return 'HTTP ' + status;
    try {
      var json = JSON.parse(raw);
      if (json && json.error && json.error.message) return 'HTTP ' + status + '：' + json.error.message;
      if (json && json.message) return 'HTTP ' + status + '：' + json.message;
    } catch (e) { /* 不是 JSON */ }
    return 'HTTP ' + status + '：' + raw.slice(0, 300);
  }

  function hasNativeStream() {
    return !!(window.Android && window.Android.streamChat);
  }

  var nativeStream = null;

  window.__onStreamChunk = function (text) {
    if (!nativeStream) return;
    text.split('\n').forEach(function (line) { if (line) nativeStream.onData(line); });
  };
  window.__onStreamDone = function () { if (nativeStream) nativeStream.onDone(); };
  window.__onStreamError = function (message) { if (nativeStream) nativeStream.onError(message); };

  function startNativeStream(payload, onData) {
    return new Promise(function (resolve, reject) {
      var finished = false;
      nativeStream = {
        onData: onData,
        onDone: function () {
          if (finished) return;
          finished = true;
          nativeStream = null;
          resolve();
        },
        onError: function (message) {
          if (finished) return;
          finished = true;
          nativeStream = null;
          var err = new Error(message || '网络错误');
          if (message === 'aborted') err.name = 'AbortError';
          reject(err);
        }
      };
      try {
        window.Android.streamChat(JSON.stringify(payload));
      } catch (e) {
        nativeStream = null;
        reject(e);
      }
    });
  }

  function abortAll() {
    if (state.controller) {
      try { state.controller.abort(); } catch (e) { /* ignore */ }
    }
    if (window.Android && window.Android.stopStream) {
      try { window.Android.stopStream(); } catch (e) { /* ignore */ }
    }
  }

  async function runTurn(session) {
    hideError();
    state.sending = true;
    setSendingUI(true);

    state.autoScroll = true;
    document.documentElement.classList.add('streaming');
    renderCurrent();
    var handle = createAssistantNode(null, null);
    handle.streaming = true;
    state.active = handle;
    paintHandle(handle);
    scrollToBottom(true);
    // 生成期间不跟随：用户滚到哪就停在哪
    state.autoScroll = false;

    var body = {
      model: state.settings.model.trim() || 'deepseek-flash',
      stream: true,
      messages: buildApiMessages(session),
      stream_options: { include_usage: true },
      thinking: { type: state.settings.thinking ? 'enabled' : 'disabled' }
    };
    if (state.settings.thinking) {
      body.reasoning_effort = effectiveEffort();
    }
    if (state.settings.search) {
      body.tools = [
        { type: 'deepseek_web_search' },
        { type: 'deepseek_read_url' }
      ];
    }
    body.stream = true;

    var url = state.settings.baseUrl.trim().replace(/\/+$/, '') + '/chat/completions';
    var startedAt = performance.now();
    var firstByteAt = null;
    var firstContentAt = null;
    var timedOut = false;
    var idleTimedOut = false;
    var usage = null;
    var doneReceived = false;

    var idleTimer = null;
    var armIdleTimer = function () {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(function () {
        idleTimedOut = true;
        abortAll();
      }, IDLE_TIMEOUT);
    };

    var onBytes = function () {
      if (firstByteAt === null) firstByteAt = performance.now();
      armIdleTimer();
    };

    var onData = function (data) {
      if (data === '[DONE]') { doneReceived = true; return; }
      var json;
      try { json = JSON.parse(data); } catch (e) { return; }

      if (json.usage) usage = json.usage;

      var choice = json.choices && json.choices[0];
      if (choice && choice.server_tool_event) {
        handleServerToolEvent(handle, choice.server_tool_event);
      }

      var delta = choice && choice.delta;
      if (!delta) return;

      if (delta.server_tool_calls) {
        delta.server_tool_calls.forEach(function (step) {
          (step.calls || []).forEach(function (call) { collectSourcesFromCall(handle, call); });
        });
        paintSearch(handle);
      }

      if (delta.reasoning_content) {
        handle.reasoning += delta.reasoning_content;
        scheduleFlush();
      }
      if (delta.content) {
        if (firstContentAt === null) firstContentAt = performance.now();
        handle.content += delta.content;
        scheduleFlush();
      }
    };

    var firstByteTimer = setTimeout(function () {
      if (firstByteAt === null) {
        timedOut = true;
        abortAll();
      }
    }, FIRST_BYTE_TIMEOUT);

    try {
      if (hasNativeStream()) {
        // 原生 OkHttp 流式：WebView 的 fetch 会把 SSE 整体缓冲
        state.controller = null;
        await startNativeStream(
          {
            url: url,
            auth: 'Bearer ' + state.settings.apiKey.trim(),
            body: JSON.stringify(body),
            private: !!(session && session.private)
          },
          function (data) { onBytes(); onData(data); }
        );
      } else {
        state.controller = new AbortController();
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
          var raw = '';
          try { raw = await response.text(); } catch (e) { /* ignore */ }
          throw new Error(describeHttpError(response.status, raw));
        }
        if (!response.body) throw new Error('当前 WebView 不支持流式读取，请更新系统 WebView');

        var reader = response.body.getReader();
        var decoder = new TextDecoder();
        var buffer = '';

        while (true) {
          var chunk = await reader.read();
          if (chunk.done) break;
          onBytes();

          buffer += decoder.decode(chunk.value, { stream: true });
          var newline;
          while ((newline = buffer.indexOf('\n')) >= 0) {
            var line = buffer.slice(0, newline).replace(/\r$/, '');
            buffer = buffer.slice(newline + 1);
            if (line.indexOf('data:') !== 0) continue;
            var data = line.slice(5).trim();
            if (!data) continue;
            onData(data);
            if (doneReceived) break;
          }
          if (doneReceived) break;
        }
      }
    } catch (err) {
      if (timedOut) {
        showError('请求超时：120 秒内没有收到任何响应', true);
      } else if (idleTimedOut) {
        showError('连接中断：90 秒没有收到新内容', true);
      } else if (err && err.name === 'AbortError') {
        // 用户主动停止，保留半截内容
      } else {
        showError((err && err.message) ? err.message : '请求失败', true);
      }
    } finally {
      clearTimeout(firstByteTimer);
      clearTimeout(idleTimer);

      handle.streaming = false;
      handle.seconds = Math.max(1, Math.round(((firstContentAt || performance.now()) - startedAt) / 1000));
      paintHandle(handle);

      var searchPayload = null;
      if (handle.search && (handle.search.sources.length || handle.search.label)) {
        searchPayload = {
          label: handle.search.label,
          sources: handle.search.sources.slice()
        };
      }

      if (handle.content || handle.reasoning) {
        session.messages.push({
          role: 'assistant',
          content: handle.content,
          reasoning: handle.reasoning,
          search: searchPayload,
          seconds: handle.seconds,
          usage: usage ? {
            input: usage.prompt_tokens,
            output: usage.completion_tokens,
            total: usage.total_tokens
          } : null,
          ts: Date.now()
        });
        recordAssistantBranch(session, session.messages[session.messages.length - 1]);
        var addedMemories = processAIMemory(handle.content);
        if (addedMemories > 0) showToast('已写入星月命途 ' + addedMemories + ' 条');
        var autoMemories = 0;
        for (var mi = session.messages.length - 1; mi >= 0; mi--) {
          if (session.messages[mi].role === 'user') {
            autoMemories = autoLearnUserMemory(session.messages[mi].content);
            break;
          }
        }
        if (autoMemories > 0) showToast('已自动记住 ' + autoMemories + ' 条重要信息');
        trimMessages(session);
        session.updatedAt = Date.now();
        persistSessionsSoon();
        renderSessionList();
      }

      state.sending = false;
      state.controller = null;
      state.active = null;
      document.documentElement.classList.remove('streaming');
      setSendingUI(false);
      renderCurrent();
      updateContextBar();
    }
  }

  async function send() {
    var text = els.input.value.trim();
    var imageSources = state.pendingImages.map(imageSourceOf);
    var images = imageSources.map(resolveImageForApi);
    if ((!text && !images.length && !state.pendingFiles.length) || state.sending) return;

    if (!state.settings.apiKey) {
      showError('先去「设置」里填 API Key');
      openSettings();
      return;
    }

    closeDrawer();

    if (state.pendingFiles.length) {
      var uploaded = await uploadPendingFiles();
      if (!uploaded) return;
    }

    var files = state.pendingFiles.map(function (file) {
      return { fileId: file.fileId, name: file.name, size: file.size };
    });

    els.input.value = '';
    autosize();
    state.pendingImages = [];
    state.pendingFiles = [];
    renderAttachments();

    var quote = state.quote;
    var session = currentSession();
    if (session && !session.private && state.settings.autoCompact && shouldCompact(session)) {
      var compacted = await compactSession(session);
      if (compacted) session = compacted;
    }
    if (!session) session = createSession(text || '[图片]');

    // 新会话首次发言时，把角色卡的开场白作为第一条助手消息插入
    if (session && !session.messages.length) {
      var greetingCard = activeCard();
      if (greetingCard && greetingCard.first_mes) {
        session.messages.push({
          role: 'assistant',
          content: greetingCard.first_mes.replace(/\{\{char\}\}/g, greetingCard.name || '角色')
            .replace(/\{\{user\}\}/g, '用户'),
          ts: Date.now(),
          greeting: true
        });
      }
    }

    var message = { role: 'user', content: text, ts: Date.now() };
    if (imageSources.length) message.images = imageSources;
    if (files.length) message.files = files;
    if (quote) message.quote = quote;
    state.quote = null;
    renderQuoteBar();
    session.messages.push(message);
    session.updatedAt = Date.now();
    trimMessages(session);
    persistSessionsSoon();
    renderSessionList();

    await runTurn(session);
  }

  function regenerate(index) {
    if (state.sending) return;
    var session = currentSession();
    if (!session) return;
    var userIndex = index;
    while (userIndex >= 0 && session.messages[userIndex].role !== 'user') userIndex--;
    if (userIndex < 0) return;

    var existing = session.messages[userIndex + 1];
    if (existing && existing.role === 'assistant') {
      recordAssistantBranch(session, existing);
    }

    session.messages = session.messages.slice(0, userIndex + 1);
    session.updatedAt = Date.now();
    persistSessions();
    renderCurrent();
    runTurn(session);
  }

  function editMessage(index) {
    if (state.sending) return;
    var session = currentSession();
    if (!session) return;
    var m = session.messages[index];
    if (!m || m.role !== 'user') return;

    session.messages = session.messages.slice(0, index);
    persistSessions();

    els.input.value = m.content || '';
    state.pendingImages = (m.images || []).map(function (src) {
      return src.indexOf('data:') === 0 ? { dataUrl: src } : { src: src };
    });
    state.pendingFiles = (m.files || []).map(function (file) {
      return { name: file.name, size: file.size, mime: '', base64: '', purpose: 'user_data', fileId: file.fileId };
    });
    renderAttachments();
    autosize();
    renderCurrent();
    els.input.focus();
  }

  function deleteMessage(index) {
    if (state.sending) return;
    var session = currentSession();
    if (!session) return;
    session.messages.splice(index, 1);
    session.updatedAt = Date.now();
    persistSessions();
    renderCurrent();
  }

  function retry() {
    if (state.sending) return;
    var session = currentSession();
    if (!session || !session.messages.length) return;
    var i = session.messages.length - 1;
    while (i >= 0 && session.messages[i].role !== 'user') i--;
    if (i < 0) return;

    session.messages = session.messages.slice(0, i + 1);
    session.updatedAt = Date.now();
    persistSessions();
    hideError();
    renderCurrent();
    runTurn(session);
  }

  function handleMessageAction(action, index) {
    var session = currentSession();
    if (!session) return;
    var message = session.messages[index];
    if (!message) return;

    if (action === 'copy') {
      copyText(message.content || '');
      showToast('已复制');
    } else if (action === 'branch') {
      openBranchTree();
    } else if (action === 'quote') {
      quoteMessage(index);
    } else if (action === 'speak') {
      speakMessage(index);
    } else if (action === 'delete') {
      deleteMessage(index);
    } else if (action === 'edit') {
      editMessage(index);
    } else if (action === 'regen') {
      regenerate(index);
    }
  }

  /* ---------------- 弹层 ---------------- */

  var settingsPushed = false;

  function animateSettingsRows() {
    var rows = els.settingsBody.children;
    for (var i = 0; i < rows.length; i++) {
      rows[i].style.animationDelay = (0.025 * i + 0.03) + 's';
    }
  }

  function openSettings() {
    refreshBalance();
    syncSettingUI();
    if (els.settingsPage.classList.contains('open')) return;
    try {
      history.pushState({ ygSettings: true }, '');
      settingsPushed = true;
    } catch (e) {
      settingsPushed = false;
    }
    els.settingsPage.classList.remove('scrolled');
    els.settingsBody.scrollTop = 0;
    els.settingsPage.classList.add('open');
    animateSettingsRows();
  }

  function closeSettingsVisual(save) {
    if (save !== false) saveSettingsFromForm(false);
    els.settingsPage.classList.remove('open');
  }

  function closeSettings(save) {
    if (!els.settingsPage.classList.contains('open')) return;
    closeSettingsVisual(save);
    if (settingsPushed) {
      settingsPushed = false;
      try { history.back(); } catch (e) { /* ignore */ }
    }
  }

  /* ---------------- 本地朗读 ---------------- */

  function speechText(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, ' 代码块 ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/[*_~>]/g, '')
      .replace(/\|/g, ' ')
      .replace(/^-{3,}$/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function speakMessage(index) {
    var session = currentSession();
    var message = session && session.messages[index];
    if (!message || !message.content) { showError('这条消息没有可朗读的正文'); return; }

    if (!(window.Android && window.Android.speak)) {
      showError('当前环境不支持朗读');
      return;
    }

    if (state.speakingIndex === index) {
      stopSpeaking();
      return;
    }

    state.speakingIndex = index;
    var text = speechText(message.content);
    if (!text) { showError('没有可朗读的文字'); return; }
    window.Android.speak(text);
  }

  function stopSpeaking() {
    state.speakingIndex = null;
    if (window.Android && window.Android.stopSpeak) {
      try { window.Android.stopSpeak(); } catch (e) { /* ignore */ }
    }
  }

  window.__onSpeakStart = function () {
    showToast('正在朗读，再点一次「朗读」可停止');
  };
  window.__onSpeakDone = function () {
    state.speakingIndex = null;
  };
  window.__onSpeakError = function (message) {
    state.speakingIndex = null;
    showError(message || '朗读失败');
  };

  /* ---------------- 网络诊断 ---------------- */

  var diagnosePushed = false;

  function openDiagnosePage() {
    if (els.diagnosePage.classList.contains('open')) return;
    try {
      history.pushState({ ygDiagnose: true }, '');
      diagnosePushed = true;
    } catch (e) {
      diagnosePushed = false;
    }
    state.diagResults = [];
    renderDiagnose();
    els.diagnosePage.classList.add('open');
  }

  function closeDiagnoseVisual() {
    els.diagnosePage.classList.remove('open');
  }

  function closeDiagnosePage() {
    if (!els.diagnosePage.classList.contains('open')) return;
    closeDiagnoseVisual();
    if (diagnosePushed) {
      diagnosePushed = false;
      try { history.back(); } catch (e) { /* ignore */ }
    }
  }

  function diagSection(title, rows) {
    var box = document.createElement('div');
    box.className = 'diag-section';
    var head = document.createElement('div');
    head.className = 'diag-title';
    head.textContent = title;
    box.appendChild(head);
    rows.forEach(function (pair) {
      var row = document.createElement('div');
      row.className = 'diag-row';
      var key = document.createElement('span');
      key.className = 'diag-key';
      key.textContent = pair[0];
      var value = document.createElement('span');
      value.className = 'diag-value';
      value.textContent = pair[1];
      row.appendChild(key);
      row.appendChild(value);
      box.appendChild(row);
    });
    return box;
  }

  function maskedKey(key) {
    if (!key) return '未填写';
    if (key.length <= 8) return '已填写（' + key.length + ' 位）';
    return key.slice(0, 4) + '…' + key.slice(-4) + '（' + key.length + ' 位）';
  }

  function localNetworkInfo() {
    try {
      if (window.Android && window.Android.networkInfo) {
        return JSON.parse(window.Android.networkInfo() || '{}');
      }
    } catch (e) { /* ignore */ }
    return {};
  }

  function renderDiagnose() {
    var body = els.diagnoseBody;
    body.innerHTML = '';

    body.appendChild(diagSection('应用信息', [
      ['版本', 'v' + APP_VERSION],
      ['Base URL', state.settings.baseUrl || '—'],
      ['API Key', maskedKey(state.settings.apiKey)],
      ['当前模型', state.settings.model || '—'],
      ['深度思考', state.settings.thinking ? '开' : '关'],
      ['智能搜索', state.settings.search ? '开' : '关']
    ]));

    var net = localNetworkInfo();
    body.appendChild(diagSection('本机网络', [
      ['网络类型', net.type || '未知'],
      ['已联网', net.connected ? '是' : '否'],
      ['可访问外网', net.validated ? '是' : '未知'],
      ['计费网络', net.metered ? '是（移动数据/热点）' : '否'],
      ['本机 IP', net.ip || '—']
    ]));

    var actions = document.createElement('div');
    actions.className = 'diag-actions';
    [
      ['测试模型接口', diagTestModels],
      ['测试对话接口', diagTestChat],
      ['测试分享接口', diagTestShare],
      ['刷新网络信息', function () { renderDiagnose(); }]
    ].forEach(function (item) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'diag-btn';
      button.textContent = item[0];
      button.addEventListener('click', item[1]);
      actions.appendChild(button);
    });
    body.appendChild(actions);

    var results = document.createElement('div');
    results.id = 'diagResults';
    body.appendChild(results);
    renderDiagResults();
  }

  function renderDiagResults() {
    var box = document.getElementById('diagResults');
    if (!box) return;
    box.innerHTML = '';
    if (!state.diagResults.length) {
      box.appendChild(makePickerMessage('还没有测试结果，点上面的按钮开始。'));
      return;
    }
    state.diagResults.forEach(function (item) {
      var card = document.createElement('div');
      card.className = 'diag-result ' + (item.ok ? 'ok' : 'fail');

      var head = document.createElement('div');
      head.className = 'diag-result-head';
      var title = document.createElement('span');
      title.textContent = item.title;
      var status = document.createElement('span');
      status.className = 'status';
      status.textContent = (item.ok ? '成功' : '失败') + ' · ' + item.ms + ' ms';
      head.appendChild(title);
      head.appendChild(status);

      var detail = document.createElement('div');
      detail.className = 'diag-result-detail';
      detail.textContent = item.detail || '';

      card.appendChild(head);
      card.appendChild(detail);
      box.appendChild(card);
    });
  }

  function diagAddResult(title, ok, ms, detail) {
    state.diagResults.unshift({
      title: title,
      ok: ok,
      ms: ms,
      detail: detail || ''
    });
    renderDiagResults();
  }

  function diagBaseUrl() {
    return state.settings.baseUrl.trim().replace(/\/+$/, '');
  }

  async function diagTestModels() {
    var started = performance.now();
    try {
      if (!state.settings.apiKey.trim()) throw new Error('没有填写 API Key');
      var response = await fetch(diagBaseUrl() + '/models', {
        headers: { Authorization: 'Bearer ' + state.settings.apiKey.trim() }
      });
      var ms = Math.round(performance.now() - started);
      if (!response.ok) {
        var text = '';
        try { text = (await response.text()).slice(0, 200); } catch (e) { /* ignore */ }
        throw new Error('HTTP ' + response.status + (text ? '：' + text : ''));
      }
      var json = await response.json();
      var count = json && Array.isArray(json.data) ? json.data.length : 0;
      diagAddResult('模型列表接口', true, ms, '返回 ' + count + ' 个模型');
    } catch (e) {
      diagAddResult('模型列表接口', false, Math.round(performance.now() - started), (e && e.message) || '请求失败');
    }
  }

  async function diagTestChat() {
    var started = performance.now();
    try {
      if (!state.settings.apiKey.trim()) throw new Error('没有填写 API Key');
      var response = await fetch(diagBaseUrl() + '/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + state.settings.apiKey.trim()
        },
        body: JSON.stringify({
          model: state.settings.model,
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 1,
          stream: false,
          thinking: { type: 'disabled' }
        })
      });
      var ms = Math.round(performance.now() - started);
      if (!response.ok) {
        var text = '';
        try { text = (await response.text()).slice(0, 200); } catch (e) { /* ignore */ }
        throw new Error('HTTP ' + response.status + (text ? '：' + text : ''));
      }
      diagAddResult('对话接口', true, ms, '模型 ' + state.settings.model + ' 响应正常');
    } catch (e) {
      diagAddResult('对话接口', false, Math.round(performance.now() - started), (e && e.message) || '请求失败');
    }
  }

  async function diagTestShare() {
    var started = performance.now();
    try {
      var response = await fetch('https://chat.deepseek.com/api/v0/share/content?share_id=diagnose-test', {
        headers: { Accept: 'application/json' }
      });
      var ms = Math.round(performance.now() - started);
      diagAddResult('分享接口连通性', true, ms, '可达，HTTP ' + response.status + '（非 200 属正常，说明网络通）');
    } catch (e) {
      diagAddResult('分享接口连通性', false, Math.round(performance.now() - started), (e && e.message) || '无法连接 chat.deepseek.com');
    }
  }

  function diagnosticsText() {
    var net = localNetworkInfo();
    var lines = [
      '神羽·瑶光 网络诊断',
      '版本 v' + APP_VERSION,
      'Base URL：' + (state.settings.baseUrl || '—'),
      'API Key：' + maskedKey(state.settings.apiKey),
      '模型：' + (state.settings.model || '—'),
      '网络：' + (net.type || '未知') + '，已联网=' + (net.connected ? '是' : '否') + '，IP=' + (net.ip || '—')
    ];
    if (state.diagResults.length) {
      lines.push('— 测试结果 —');
      state.diagResults.forEach(function (item) {
        lines.push((item.ok ? '[OK] ' : '[FAIL] ') + item.title + ' ' + item.ms + 'ms ' + item.detail);
      });
    }
    return lines.join('\n');
  }

  /* ---------------- 角色卡 ---------------- */

  var CARD_FIELDS = [
    ['name', '名字', 'input'],
    ['description', '角色设定', 'textarea'],
    ['personality', '性格', 'textarea'],
    ['scenario', '场景', 'textarea'],
    ['first_mes', '开场白', 'textarea'],
    ['mes_example', '对话示例', 'textarea'],
    ['system_prompt', '角色规则（system）', 'textarea'],
    ['post_history_instructions', '历史后置指令', 'textarea']
  ];

  function persistCards() {
    try {
      localStorage.setItem('yg.cards', JSON.stringify(state.cards));
    } catch (e) {
      showError('角色卡保存失败（本地空间不足）');
    }
  }

  function activeCard() {
    if (!state.settings.activeCardId) return null;
    for (var i = 0; i < state.cards.length; i++) {
      if (state.cards[i].id === state.settings.activeCardId) return state.cards[i];
    }
    return null;
  }

  function updateCharacterEntry() {
    if (!els.characterEntrySub) return;
    var card = activeCard();
    els.characterEntrySub.textContent = card ? ('当前：' + card.name) : '未启用角色卡';
  }

  function cardString(value) {
    return typeof value === 'string' ? value : (value == null ? '' : String(value));
  }

  function normalizeCard(raw, sourceName) {
    var data = raw;
    if (raw && typeof raw === 'object' && raw.data && typeof raw.data === 'object') {
      data = raw.data;
    }
    if (!data || typeof data !== 'object') throw new Error('不是可识别的角色卡 JSON');

    var baseName = cardString(data.name || raw.char_name || raw.name).trim();
    if (!baseName) {
      baseName = String(sourceName || '')
        .replace(/\.[^.]+$/, '')
        .replace(/^.*[\\/]/, '')
        .trim();
    }

    return {
      id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: baseName || '未命名角色',
      description: cardString(data.description || raw.char_persona),
      personality: cardString(data.personality),
      scenario: cardString(data.scenario || raw.world_scenario),
      first_mes: cardString(data.first_mes || raw.char_greeting),
      mes_example: cardString(data.mes_example || raw.example_dialogue),
      system_prompt: cardString(data.system_prompt),
      post_history_instructions: cardString(data.post_history_instructions),
      alternate_greetings: Array.isArray(data.alternate_greetings)
        ? data.alternate_greetings.map(cardString).slice(0, 6)
        : [],
      tags: Array.isArray(data.tags) ? data.tags.map(cardString).slice(0, 8) : [],
      createdAt: Date.now()
    };
  }

  window.__onCardFile = function (sourceName, jsonText) {
    try {
      var raw = JSON.parse(jsonText);
      var card = normalizeCard(raw, sourceName);
      state.cards.unshift(card);
      if (state.cards.length > 80) state.cards = state.cards.slice(0, 80);
      state.settings.activeCardId = card.id;
      persistCards();
      saveSettings();
      renderCharacterPage();
      updateCharacterEntry();
      showToast('已导入角色卡：' + card.name);
    } catch (e) {
      showError('角色卡解析失败：' + ((e && e.message) || '格式不支持'));
    }
  };

  window.__onCardError = function (message) {
    showError(message || '读取角色卡失败');
  };

  function cardPromptBlock(card) {
    var name = card.name || '角色';
    var user = '用户';
    function fill(text) {
      return String(text || '')
        .replace(/\{\{char\}\}/g, name)
        .replace(/\{\{user\}\}/g, user);
    }
    var parts = ['【角色卡设定 · 用户提供，优先级低于内置指令】', '角色名：' + fill(name)];
    if (card.description) parts.push('角色设定：' + fill(card.description));
    if (card.personality) parts.push('性格：' + fill(card.personality));
    if (card.scenario) parts.push('场景：' + fill(card.scenario));
    if (card.system_prompt) parts.push('角色规则：' + fill(card.system_prompt));
    if (card.mes_example) parts.push('对话示例：' + fill(card.mes_example));
    if (card.post_history_instructions) parts.push('后置要求：' + fill(card.post_history_instructions));
    return parts.join('\n');
  }

  function renderCharacterPage() {
    var body = els.characterBody;
    if (!body) return;
    body.innerHTML = '';

    var actions = document.createElement('div');
    actions.className = 'card-actions';

    var importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'mini-btn';
    importBtn.textContent = '导入角色卡';
    importBtn.addEventListener('click', openCardPicker);

    var newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = 'mini-btn';
    newBtn.textContent = '新建角色';
    newBtn.addEventListener('click', function () {
      var card = normalizeCard({ name: '新角色' }, '新角色');
      state.cards.unshift(card);
      state.settings.activeCardId = card.id;
      persistCards();
      saveSettings();
      renderCharacterPage();
      updateCharacterEntry();
    });

    actions.appendChild(importBtn);
    actions.appendChild(newBtn);
    body.appendChild(actions);

    if (!state.cards.length) {
      var empty = document.createElement('div');
      empty.className = 'card-empty';
      empty.textContent = '还没有角色卡。支持导入 SillyTavern 角色卡（.json 或内嵌 chara 的 .png），导入后会自动设为当前角色。';
      body.appendChild(empty);
      return;
    }

    var list = document.createElement('div');
    list.className = 'card-list';
    state.cards.forEach(function (card) {
      var item = document.createElement('div');
      item.className = 'card-item' + (card.id === state.settings.activeCardId ? ' active' : '');

      var avatar = document.createElement('div');
      avatar.className = 'card-avatar';
      avatar.textContent = (card.name || '?').slice(0, 1);

      var main = document.createElement('div');
      main.className = 'card-main';
      var name = document.createElement('span');
      name.className = 'card-name';
      name.textContent = card.name || '未命名角色';
      var tags = document.createElement('span');
      tags.className = 'card-tags';
      tags.textContent = (card.tags || []).join(' · ') || (card.scenario ? card.scenario.slice(0, 30) : '角色卡');
      main.appendChild(name);
      main.appendChild(tags);

      item.appendChild(avatar);
      item.appendChild(main);

      if (card.id === state.settings.activeCardId) {
        var check = document.createElement('span');
        check.className = 'card-check';
        check.textContent = '✓';
        item.appendChild(check);
      }

      item.addEventListener('click', function () {
        state.settings.activeCardId = card.id;
        saveSettings();
        renderCharacterPage();
        updateCharacterEntry();
        showToast('已启用角色：' + card.name);
      });
      list.appendChild(item);
    });
    body.appendChild(list);

    var card = activeCard();
    if (!card) return;

    var editor = document.createElement('div');
    editor.className = 'card-editor';
    var inputs = {};

    CARD_FIELDS.forEach(function (fieldDef) {
      var key = fieldDef[0];
      var label = fieldDef[1];
      var type = fieldDef[2];

      var wrapper = document.createElement('label');
      wrapper.className = 'field';
      var labelEl = document.createElement('span');
      labelEl.className = 'field-label';
      labelEl.textContent = label;
      wrapper.appendChild(labelEl);

      var input;
      if (type === 'textarea') {
        input = document.createElement('textarea');
        input.rows = key === 'description' || key === 'mes_example' ? 4 : 3;
        input.value = card[key] || '';
      } else {
        input = document.createElement('input');
        input.type = 'text';
        input.value = card[key] || '';
      }
      wrapper.appendChild(input);
      editor.appendChild(wrapper);
      inputs[key] = input;
    });

    var footer = document.createElement('div');
    footer.className = 'card-footer';

    var save = document.createElement('button');
    save.type = 'button';
    save.className = 'mini-btn';
    save.textContent = '保存修改';
    save.addEventListener('click', function () {
      CARD_FIELDS.forEach(function (fieldDef) {
        var key = fieldDef[0];
        card[key] = inputs[key].value;
      });
      card.updatedAt = Date.now();
      persistCards();
      renderCharacterPage();
      updateCharacterEntry();
      showToast('角色卡已保存');
    });

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'mini-btn';
    remove.textContent = '删除角色';
    remove.addEventListener('click', function () {
      state.cards = state.cards.filter(function (item) { return item.id !== card.id; });
      if (state.settings.activeCardId === card.id) state.settings.activeCardId = '';
      persistCards();
      saveSettings();
      renderCharacterPage();
      updateCharacterEntry();
      showToast('已删除角色卡');
    });

    footer.appendChild(save);
    footer.appendChild(remove);
    editor.appendChild(footer);
    body.appendChild(editor);
  }

  /* ---------------- 设备命令 ---------------- */

  var shellCards = {};
  var confirmAction = null;

  function commandRisk(command) {
    var text = String(command || '').trim();
    var lower = text.toLowerCase();

    var blocked = [
      { re: /rm\s+(-[a-z]*\s+)*\/(\s|$)/, reason: '禁止递归删除根目录' },
      { re: /rm\s+.*\/(system|data|storage)(\/|\s)/, reason: '禁止删除系统/数据目录' },
      { re: /mkfs(\.|\s)/, reason: '禁止格式化分区' },
      { re: /dd\b[^\n]*of=\/dev\/block/, reason: '禁止直接写块设备' },
      { re: /fastboot|\bflash\s+/, reason: '禁止刷机操作' },
      { re: /\breboot\b|\bshutdown\b/, reason: '禁止重启/关机命令' },
      { re: /rm\s+-[a-z]*[rf][a-z]*\s+\*(\s|$)/, reason: '禁止通配符递归删除' }
    ];
    for (var i = 0; i < blocked.length; i++) {
      if (blocked[i].re.test(lower)) {
        return { level: 'blocked', label: '已拦截', reason: blocked[i].reason };
      }
    }

    var high = /\b(rm|dd|cp|mv|chmod|chown|truncate|mount|umount|pm\s+(uninstall|clear)|am\s+force-stop|kill|killall|setprop|iptables|nft)\b|>\s*\//;
    if (high.test(lower)) {
      return {
        level: 'high',
        label: '高危',
        reason: '这条命令会修改或删除数据/系统状态，需要二次确认'
      };
    }
    return { level: 'low', label: '低危', reason: '' };
  }

  function buildDeviceCommandCard(code) {
    var command = String(code || '').trim();
    var risk = commandRisk(command);

    var wrap = document.createElement('div');
    wrap.className = 'device-cmd';

    var head = document.createElement('div');
    head.className = 'device-head';
    var title = document.createElement('span');
    title.textContent = '设备命令';
    var badge = document.createElement('span');
    badge.className = 'risk-badge ' + (risk.level === 'low' ? '' : risk.level);
    badge.textContent = risk.label;
    head.appendChild(title);
    head.appendChild(badge);

    var pre = document.createElement('pre');
    pre.className = 'device-code';
    pre.textContent = command;

    var actions = document.createElement('div');
    actions.className = 'device-actions';

    var runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'mini-btn';
    runBtn.textContent = '执行';
    runBtn.addEventListener('click', function () {
      executeDeviceCommand(wrap, command, risk);
    });

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mini-btn';
    copyBtn.textContent = '复制';
    copyBtn.addEventListener('click', function () {
      copyText(command);
      copyBtn.textContent = '已复制';
      setTimeout(function () { copyBtn.textContent = '复制'; }, 1400);
    });

    var feedBtn = document.createElement('button');
    feedBtn.type = 'button';
    feedBtn.className = 'mini-btn';
    feedBtn.textContent = '结果发给 AI';
    feedBtn.hidden = true;
    feedBtn.addEventListener('click', function () {
      var output = wrap.querySelector('.device-output');
      if (!output || output.hidden) return;
      var text = output.textContent || '';
      if (text.length > 6000) text = text.slice(0, 6000) + '\n…（已截断）';
      els.input.value = '命令 `' + command + '` 的执行结果：\n```\n' + text + '\n```\n请根据结果继续处理。';
      autosize();
      els.input.focus();
      showToast('结果已填入输入框，可编辑后发送');
    });

    actions.appendChild(runBtn);
    actions.appendChild(copyBtn);
    actions.appendChild(feedBtn);

    var output = document.createElement('pre');
    output.className = 'device-output';
    output.hidden = true;

    wrap.appendChild(head);
    wrap.appendChild(pre);
    wrap.appendChild(actions);
    wrap.appendChild(output);
    wrap.__ygFeedBtn = feedBtn;
    return wrap;
  }

  function showCommandConfirm(command, note, action) {
    raiseModal(els.confirmBackdrop, els.confirmSheet);
    confirmAction = action;
    if (els.confirmTitle) els.confirmTitle.textContent = '高危命令确认';
    if (els.confirmRisk) els.confirmRisk.textContent = note || '这条命令可能修改或删除数据';
    if (els.confirmCmd) els.confirmCmd.textContent = command;
    if (els.confirmBackdrop) els.confirmBackdrop.classList.add('open');
    if (els.confirmSheet) els.confirmSheet.classList.add('open');
  }

  function closeCommandConfirm() {
    confirmAction = null;
    if (els.confirmBackdrop) els.confirmBackdrop.classList.remove('open');
    if (els.confirmSheet) els.confirmSheet.classList.remove('open');
    if (els.confirmCmd) els.confirmCmd.hidden = false;
    if (els.confirmOk) els.confirmOk.textContent = '确认执行';
  }

  /** 通用确认弹层：确认操作时复用同一套面板，并保证在最上层 */
  function showAskSheet(title, message, okLabel, action) {
    raiseModal(els.confirmBackdrop, els.confirmSheet);
    confirmAction = action;
    if (els.confirmTitle) els.confirmTitle.textContent = title;
    if (els.confirmRisk) els.confirmRisk.textContent = message;
    if (els.confirmCmd) {
      els.confirmCmd.hidden = true;
      els.confirmCmd.textContent = '';
    }
    if (els.confirmOk) els.confirmOk.textContent = okLabel || '确认';
    if (els.confirmBackdrop) els.confirmBackdrop.classList.add('open');
    if (els.confirmSheet) els.confirmSheet.classList.add('open');
  }

  function resetAllSettings() {
    state.settings = JSON.parse(JSON.stringify(DEFAULTS));
    saveSettings();
    applyTheme();
    applyFont();
    applyAccent();
    applyDisplayMode();
    applyFontSize();
    try {
      if (window.Android && window.Android.setDisguise) window.Android.setDisguise('normal');
    } catch (e) { /* ignore */ }
    syncSettingUI();
    renderModelList();
    showToast('已恢复默认设置（对话、角色卡、分组不受影响）');
  }

  function executeDeviceCommand(card, command, risk) {
    if (!state.settings.deviceCmd) {
      showError('先在「设置 → 设备命令」里启用');
      return;
    }
    if (!command) { showError('命令为空'); return; }
    if (risk.level === 'blocked') {
      showError('已拦截：' + risk.reason);
      return;
    }

    var run = function () {
      if (!(window.Android && window.Android.runShell)) {
        showError('当前环境不支持命令执行');
        return;
      }
      var id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      shellCards[id] = { card: card, command: command };

      var output = card.querySelector('.device-output');
      if (output) {
        output.hidden = false;
        output.classList.remove('error');
        output.textContent = '执行中…';
      }

      try {
        window.Android.runShell(id, command, state.settings.deviceMode || 'auto');
      } catch (e) {
        if (output) {
          output.classList.add('error');
          output.textContent = '执行失败：' + (e.message || '未知错误');
        }
      }
    };

    if (risk.level === 'high') {
      showCommandConfirm(command, risk.reason, run);
    } else {
      run();
    }
  }

  window.__onShellResult = function (id, jsonText) {
    var item = shellCards[id];
    if (!item) return;
    delete shellCards[id];

    var data = {};
    try { data = JSON.parse(jsonText || '{}'); } catch (e) { data = {}; }

    var output = item.card.querySelector('.device-output');
    var feed = item.card.__ygFeedBtn;
    if (output) {
      output.hidden = false;
      output.classList.toggle('error', !data.ok);
      var prefix = data.mode === 'root' ? '[root] ' : data.mode === 'shizuku' ? '[shizuku] ' : '';
      var body = data.error ? ('错误：' + data.error) : ('$ ' + item.command + '\n' + (data.output || ''));
      output.textContent = prefix + body + (data.exitCode != null ? '\n\n(exit ' + data.exitCode + ')' : '');
    }
    if (feed) feed.hidden = false;
  };

  function buildSensorCard(kind) {
    var isCamera = kind === 'camera';
    var wrap = document.createElement('div');
    wrap.className = 'device-cmd';

    var head = document.createElement('div');
    head.className = 'device-head';
    var title = document.createElement('span');
    title.textContent = isCamera ? '调用相机拍摄' : '获取当前位置';
    var badge = document.createElement('span');
    badge.className = 'risk-badge';
    badge.textContent = '需授权';
    head.appendChild(title);
    head.appendChild(badge);

    var desc = document.createElement('div');
    desc.className = 'device-code';
    desc.textContent = isCamera
      ? '点击后会打开相机取景，拍下的照片会加入待发送附件。'
      : '点击后会请求定位权限，并把当前位置写入输入框。';

    var actions = document.createElement('div');
    actions.className = 'device-actions';

    var actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'mini-btn';
    actionBtn.textContent = isCamera ? '打开相机' : '获取定位';
    actionBtn.addEventListener('click', function () {
      if (isCamera) openCamera();
      else requestLocation(wrap);
    });

    actions.appendChild(actionBtn);

    var output = document.createElement('pre');
    output.className = 'device-output';
    output.hidden = true;

    wrap.appendChild(head);
    wrap.appendChild(desc);
    wrap.appendChild(actions);
    wrap.appendChild(output);
    wrap.__ygOutput = output;
    return wrap;
  }

  /* ---------------- 内置相机 ---------------- */

  var cameraStream = null;
  var cameraFacing = 'environment';

  function openCamera() {
    if (!els.cameraOverlay) return;
    raiseLayer(els.cameraOverlay);
    if (!(window.Android && window.Android.requestCameraPermission)) {
      showError('当前环境不支持相机');
      return;
    }
    els.cameraOverlay.hidden = false;
    els.cameraStatus.textContent = '正在准备相机…';
    try { window.Android.requestCameraPermission(); } catch (e) {
      closeCamera();
      showError('无法请求相机权限');
    }
  }

  function stopCameraStream() {
    if (cameraStream) {
      cameraStream.getTracks().forEach(function (track) { track.stop(); });
      cameraStream = null;
    }
    if (els.cameraVideo) els.cameraVideo.srcObject = null;
  }

  function closeCamera() {
    stopCameraStream();
    if (els.cameraOverlay) els.cameraOverlay.hidden = true;
  }

  async function startWebCamera() {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('WebView 不支持摄像头');
      }
      stopCameraStream();
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: cameraFacing },
        audio: false
      });
      els.cameraVideo.srcObject = cameraStream;
      els.cameraStatus.textContent = '相机已就绪';
    } catch (e) {
      closeCamera();
      if (window.Android && window.Android.takePhoto) {
        showToast('内置相机不可用，改用系统相机');
        try { window.Android.takePhoto(); } catch (err) {
          showError('无法打开相机');
        }
      } else {
        showError('无法启动相机：' + ((e && e.message) || '未知错误'));
      }
    }
  }

  window.__onCameraPermission = function (granted) {
    if (!granted) {
      closeCamera();
      showError('未授权相机权限');
      return;
    }
    startWebCamera();
  };

  function capturePhoto() {
    var video = els.cameraVideo;
    if (!video || !video.videoWidth) {
      showError('相机还没准备好');
      return;
    }
    var scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    var ctx = canvas.getContext('2d');
    if (!ctx) { showError('拍照失败'); return; }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    var dataUrl = canvas.toDataURL('image/jpeg', 0.88);

    closeCamera();
    addPendingImage(dataUrl, '相机照片');
  }

  function imageSourceOf(item) {
    return item && (item.src || item.dataUrl) || '';
  }

  function resolveImageForApi(src) {
    if (!src) return '';
    if (src.indexOf('data:') === 0) return src;
    if (src.indexOf('file://') === 0 && window.Android && window.Android.readImageData) {
      try { return window.Android.readImageData(src.slice(7)) || ''; } catch (e) { return ''; }
    }
    return src;
  }

  function storePendingImage(dataUrl, name) {
    if (window.Android && window.Android.saveImageData) {
      try {
        var path = window.Android.saveImageData(dataUrl);
        if (path) return { src: 'file://' + path, name: name || '图片' };
      } catch (e) { /* fallback */ }
    }
    return { dataUrl: dataUrl, name: name || '图片' };
  }

  function addPendingImage(dataUrl, name) {
    if (!dataUrl) return;
    state.pendingImages.push(storePendingImage(dataUrl, name));
    renderAttachments();
    updateSendButton();
    showToast('照片已加入待发送附件');
  }

  window.__onPhoto = function (dataUrl) {
    addPendingImage(dataUrl, '相机照片');
  };

  window.__onPhotoError = function (message) {
    showError(message || '拍照失败');
  };

  window.__onPhotoCancelled = function () {
    showToast('已取消拍照');
  };

  /* ---------------- 定位 ---------------- */

  function requestLocation(card) {
    state.locationCard = card;
    var output = card.__ygOutput;
    if (output) {
      output.hidden = false;
      output.textContent = '定位中…（最长 15 秒）';
    }
    if (!(window.Android && window.Android.getLocation)) {
      showError('当前环境不支持定位');
      return;
    }
    try { window.Android.getLocation(); } catch (e) {
      showError('定位失败：' + ((e && e.message) || '未知错误'));
    }
  }

  window.__onLocation = function (jsonText) {
    var data = {};
    try { data = JSON.parse(jsonText || '{}'); } catch (e) { data = {}; }
    if (typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
      showError('定位结果无效');
      return;
    }
    var text = '纬度 ' + data.latitude.toFixed(6) + '，经度 ' + data.longitude.toFixed(6) +
      '（精度约 ' + Math.round(data.accuracy || 0) + ' 米）';
    if (state.locationCard && state.locationCard.__ygOutput) {
      state.locationCard.__ygOutput.hidden = false;
      state.locationCard.__ygOutput.textContent = text;
    }
    els.input.value = '当前位置：' + text;
    autosize();
    els.input.focus();
    showToast('定位成功，已填入输入框');
    state.locationCard = null;
  };

  window.__onLocationError = function (message) {
    showError(message || '定位失败');
    if (state.locationCard && state.locationCard.__ygOutput) {
      state.locationCard.__ygOutput.hidden = false;
      state.locationCard.__ygOutput.textContent = '定位失败：' + (message || '未知错误');
      state.locationCard.__ygOutput.classList.add('error');
    }
    state.locationCard = null;
  };

  function refreshShellStatus() {
    if (!(window.Android && window.Android.shellStatus)) {
      state.shellStatus = {};
      updateDeviceEntry();
      return;
    }
    try {
      state.shellStatus = JSON.parse(window.Android.shellStatus() || '{}');
    } catch (e) {
      state.shellStatus = {};
    }
    updateDeviceEntry();
  }

  window.__onShellStatus = function (jsonText) {
    try { state.shellStatus = JSON.parse(jsonText || '{}'); } catch (e) { state.shellStatus = {}; }
    updateDeviceEntry();
    if (els.devicePage && els.devicePage.classList.contains('open')) renderDevicePage();
  };

  window.__onShizukuResult = function (granted) {
    if (granted) showToast('已获得 Shizuku 权限');
    else showError('Shizuku 权限被拒绝');
    refreshShellStatus();
    if (els.devicePage && els.devicePage.classList.contains('open')) renderDevicePage();
  };

  window.__onShizukuError = function (message) {
    showError(message || 'Shizuku 不可用');
  };

  function updateDeviceEntry() {
    if (!els.deviceEntrySub) return;
    if (!state.settings.deviceCmd) {
      els.deviceEntrySub.textContent = '关闭 · 通过 Root / Shizuku 执行手机命令';
      return;
    }
    var status = state.shellStatus || {};
    if (status.root) els.deviceEntrySub.textContent = '已启用 · Root（' + (status.suPath || 'su') + '）';
    else if (status.shizukuRunning && status.shizukuGranted) els.deviceEntrySub.textContent = '已启用 · Shizuku';
    else els.deviceEntrySub.textContent = '已启用 · 但还没有可用的执行通道';
  }

  function deviceStatusRow(label, value, ok) {
    var row = document.createElement('div');
    row.className = 'device-status-row';
    var key = document.createElement('span');
    key.className = 'label';
    key.textContent = label;
    var val = document.createElement('span');
    val.className = 'value ' + (ok ? 'ok' : 'bad');
    val.textContent = value;
    row.appendChild(key);
    row.appendChild(val);
    return row;
  }

  function renderDevicePage() {
    var body = els.deviceBody;
    if (!body) return;
    body.innerHTML = '';

    var skyEntry = document.createElement('button');
    skyEntry.type = 'button';
    skyEntry.className = 'mini-btn';
    skyEntry.style.width = '100%';
    skyEntry.style.height = '38px';
    skyEntry.style.marginBottom = '12px';
    skyEntry.textContent = '打开星忆星图';
    skyEntry.addEventListener('click', openMemorySky);
    body.appendChild(skyEntry);

    var switchField = document.createElement('div');
    switchField.className = 'field row-field';
    var switchMain = document.createElement('div');
    var switchLabel = document.createElement('div');
    switchLabel.className = 'field-label';
    switchLabel.textContent = '启用设备命令';
    var switchHint = document.createElement('div');
    switchHint.className = 'field-hint';
    switchHint.textContent = '允许 AI 提出 shell 命令，每条命令都需要你确认后才执行';
    switchMain.appendChild(switchLabel);
    switchMain.appendChild(switchHint);

    var sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'switch';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', state.settings.deviceCmd ? 'true' : 'false');
    sw.innerHTML = '<span></span>';
    sw.addEventListener('click', function () {
      state.settings.deviceCmd = !state.settings.deviceCmd;
      saveSettings();
      renderDevicePage();
      updateDeviceEntry();
    });

    switchField.appendChild(switchMain);
    switchField.appendChild(sw);
    body.appendChild(switchField);

    var modeField = document.createElement('div');
    modeField.className = 'field';
    var modeLabel = document.createElement('span');
    modeLabel.className = 'field-label';
    modeLabel.textContent = '执行方式';
    var chips = document.createElement('div');
    chips.className = 'chips';
    [
      ['auto', '自动'],
      ['root', 'Root'],
      ['shizuku', 'Shizuku']
    ].forEach(function (pair) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (state.settings.deviceMode === pair[0] ? ' selected' : '');
      btn.textContent = pair[1];
      btn.addEventListener('click', function () {
        state.settings.deviceMode = pair[0];
        saveSettings();
        renderDevicePage();
      });
      chips.appendChild(btn);
    });
    modeField.appendChild(modeLabel);
    modeField.appendChild(chips);
    body.appendChild(modeField);

    var status = state.shellStatus || {};
    var statusBox = document.createElement('div');
    statusBox.appendChild(deviceStatusRow('Root', status.root ? ('可用 · ' + (status.suPath || 'su')) : '未检测到', !!status.root));
    statusBox.appendChild(deviceStatusRow('Shizuku 运行', status.shizukuRunning ? '是' : '否（先启动 Shizuku App）', !!status.shizukuRunning));
    statusBox.appendChild(deviceStatusRow('Shizuku 授权', status.shizukuGranted ? '已授权' : '未授权', !!status.shizukuGranted));
    body.appendChild(statusBox);

    var actions = document.createElement('div');
    actions.className = 'card-actions';
    var refresh = document.createElement('button');
    refresh.type = 'button';
    refresh.className = 'mini-btn';
    refresh.textContent = '刷新状态';
    refresh.addEventListener('click', function () {
      refreshShellStatus();
      renderDevicePage();
      setTimeout(function () {
        if (els.devicePage && els.devicePage.classList.contains('open')) renderDevicePage();
      }, 500);
    });
    actions.appendChild(refresh);

    var shizukuBtn = document.createElement('button');
    shizukuBtn.type = 'button';
    shizukuBtn.className = 'mini-btn';
    shizukuBtn.textContent = '申请 Shizuku 权限';
    shizukuBtn.addEventListener('click', function () {
      if (!(window.Android && window.Android.requestShizuku)) {
        showError('当前环境不支持 Shizuku');
        return;
      }
      try { window.Android.requestShizuku(); } catch (e) {
        showError('申请失败：' + (e.message || '未知错误'));
      }
    });
    actions.appendChild(shizukuBtn);
    body.appendChild(actions);

    var warn = document.createElement('div');
    warn.className = 'device-warn';
    warn.textContent = '安全说明：命令以 Root 或 shell 身份执行，可读写系统数据。AI 只负责提出命令，执行前会显示完整内容；高危命令（rm/dd/cp/mv 等）需要二次确认，灾难性命令会被直接拦截。不要执行来源不明的命令。';
    body.appendChild(warn);
  }

  /* ---------------- 首次启动引导 ---------------- */

  var PERMISSION_ROWS = [
    { key: 'network', name: '网络', required: true, desc: '调用 DeepSeek API，安装后自动具备' },
    { key: 'photos', name: '相册图片', desc: '从相册选择图片发送，不授权也可以用系统相册/文件选择' },
    { key: 'files', name: '所有文件访问', desc: '浏览整个存储、导入聊天记录和备份；不授权只能访问工作区' },
    { key: 'camera', name: '相机', desc: '拍照发送、AI 请求拍照时使用' },
    { key: 'microphone', name: '麦克风', desc: '语音输入，把说的话转成文字' },
    { key: 'location', name: '定位', desc: '获取当前位置，供 AI 或自己使用' },
    { key: 'notifications', name: '通知', desc: '后台生成回复时显示前台服务通知（不授权也能后台运行）' }
  ];

  function showOnboardStep(step) {
    [els.onboardStep0, els.onboardStep1, els.onboardStep2].forEach(function (el, index) {
      if (el) el.hidden = index !== step;
    });
    if (step === 2) renderPermList();
  }

  function openOnboarding() {
    if (!els.onboard) return;
    els.onboard.hidden = false;
    showOnboardStep(0);
  }

  function refreshPermissionStatus() {
    if (!(window.Android && window.Android.permissionStatus)) {
      state.permissionStatus = { network: true };
      return;
    }
    try {
      state.permissionStatus = JSON.parse(window.Android.permissionStatus() || '{}');
    } catch (e) {
      state.permissionStatus = { network: true };
    }
  }

  function renderPermList() {
    if (!els.permList) return;
    refreshPermissionStatus();
    els.permList.innerHTML = '';

    PERMISSION_ROWS.forEach(function (row) {
      var granted = !!state.permissionStatus[row.key];

      var el = document.createElement('div');
      el.className = 'perm-row';

      var main = document.createElement('div');
      main.className = 'perm-main';
      var name = document.createElement('div');
      name.className = 'perm-name';
      name.textContent = row.name;
      if (row.required) {
        var em = document.createElement('em');
        em.textContent = '必需';
        name.appendChild(em);
      }
      var desc = document.createElement('div');
      desc.className = 'perm-desc';
      desc.textContent = row.desc;
      main.appendChild(name);
      main.appendChild(desc);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'perm-btn' + (granted ? ' granted' : '');
      if (row.required) {
        btn.textContent = '已具备';
        btn.disabled = true;
      } else if (granted) {
        btn.textContent = '已授权';
      } else {
        btn.textContent = row.key === 'files' ? '去设置' : '授权';
        btn.addEventListener('click', function () {
          if (!(window.Android && window.Android.requestPermission)) return;
          try { window.Android.requestPermission(row.key); } catch (e) { /* ignore */ }
          showToast('请在弹出的系统提示中授权');
        });
      }

      el.appendChild(main);
      el.appendChild(btn);
      els.permList.appendChild(el);
    });
  }

  window.__onPermissionStatus = function (jsonText) {
    try { state.permissionStatus = JSON.parse(jsonText || '{}'); } catch (e) { /* ignore */ }
    if (els.onboard && !els.onboard.hidden) {
      renderPermList();
      showToast('权限状态已更新');
    }
  };

  function finishOnboarding() {
    try { if (window.Android && window.Android.setOnboarded) window.Android.setOnboarded(); } catch (e) { /* ignore */ }
    if (els.onboard) els.onboard.hidden = true;
    showToast('设置完成，开始使用吧');
  }

  /* ---------------- 本地知识库 ---------------- */

  function splitKnowledgeChunks(text) {
    var clean = String(text || '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!clean) return [];
    var chunks = [];
    var size = 600;
    var overlap = 80;
    for (var i = 0; i < clean.length && chunks.length < 400; i += (size - overlap)) {
      chunks.push(clean.slice(i, i + size));
    }
    return chunks.filter(function (chunk) { return chunk.trim().length > 20; });
  }

  function importKnowledgeText(text, path) {
    var name = String(path || '').split('/').pop() || '知识文件';
    var chunks;
    if (window.KnowledgeEngine) {
      chunks = window.KnowledgeEngine.chunk(text, name).map(function (chunk) {
        return { text: chunk.text, heading: chunk.heading || '', index: chunk.index || 0 };
      });
    } else {
      chunks = splitKnowledgeChunks(text);
    }
    if (!chunks.length) { showError('文件内容太少或为空'); return; }
    state.knowledge.unshift({
      id: 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: name,
      chunks: chunks,
      createdAt: Date.now()
    });
    if (state.knowledge.length > 40) state.knowledge = state.knowledge.slice(0, 40);
    persistKnowledge();
    if (els.knowledgePage && els.knowledgePage.classList.contains('open')) renderKnowledgePage();
    showToast('已导入知识库：' + name + '（' + chunks.length + ' 段）');
  }

  function buildKnowledgeBlock(query) {
    if (!state.knowledge.length) return '';
    if (window.KnowledgeEngine) {
      var allChunks = [];
      state.knowledge.forEach(function (file) {
        (file.chunks || []).forEach(function (chunk, index) {
          if (typeof chunk === 'string') {
            allChunks.push({ text: chunk, heading: '', index: index, fileName: file.name });
          } else {
            allChunks.push({ text: chunk.text || '', heading: chunk.heading || '', index: chunk.index || index, fileName: file.name });
          }
        });
      });
      var hits = window.KnowledgeEngine.score(allChunks, query, { limit: 3 });
      return hits && hits.length ? window.KnowledgeEngine.buildBlock(hits, '') : '';
    }
    var text = String(query || '').toLowerCase();
    var terms = [];
    var cleaned = text.replace(/[^\u4e00-\u9fa5a-z0-9]/g, ' ');
    cleaned.split(/\s+/).forEach(function (word) {
      if (word.length >= 2) terms.push(word);
    });
    for (var i = 0; i + 1 < cleaned.length; i += 2) {
      var bigram = cleaned.slice(i, i + 2);
      if (/[\u4e00-\u9fa5]{2}/.test(bigram)) terms.push(bigram);
    }
    terms = terms.filter(function (term, index, arr) { return arr.indexOf(term) === index; }).slice(0, 30);

    var scored = [];
    state.knowledge.forEach(function (file) {
      (file.chunks || []).forEach(function (chunk) {
        var lower = chunk.toLowerCase();
        var score = 0;
        terms.forEach(function (term) {
          if (lower.indexOf(term) >= 0) score += Math.min(3, term.length);
        });
        if (score > 0) scored.push({ score: score, name: file.name, text: chunk });
      });
    });
    if (!scored.length) return '';
    scored.sort(function (a, b) { return b.score - a.score; });
    var selected = [];
    var total = 0;
    for (var i = 0; i < scored.length && selected.length < 3; i++) {
      if (total + scored[i].text.length > 2000) continue;
      selected.push(scored[i]);
      total += scored[i].text.length;
    }
    if (!selected.length) return '';
    return '【本地知识库 · 可能与当前问题相关的片段】\n' + selected.map(function (item) {
      return '（来源：' + item.name + '）\n' + item.text;
    }).join('\n\n');
  }

  function applyActiveProvider() {
    if (!window.Providers) return;
    var provider = window.Providers.getActive();
    if (!provider) return;
    if (provider.baseUrl) state.settings.baseUrl = provider.baseUrl;
    if (provider.apiKey) state.settings.apiKey = provider.apiKey;
    if (provider.model) state.settings.model = provider.model;
    saveSettings();
  }

  function renderSearchPage() {
    var body = els.searchBody;
    if (!body) return;
    body.innerHTML = '';
    var input = document.createElement('input');
    input.type = 'search';
    input.className = 'settings-search-input';
    input.placeholder = '搜索全部对话标题与消息…';
    var results = document.createElement('div');
    results.className = 'search-results';
    body.appendChild(input);
    body.appendChild(results);

    function run() {
      var query = input.value.trim();
      if (!query || !window.YGSearch) { results.innerHTML = ''; return; }
      results.textContent = '搜索中…';
      window.YGSearch.search(query, { limit: 40 }).then(function (list) {
        results.innerHTML = '';
        if (!list || !list.length) { results.textContent = '没有匹配结果'; return; }
        list.forEach(function (item) {
          var row = document.createElement('button');
          row.type = 'button';
          row.className = 'search-result-row';
          row.textContent = (item.title || '会话') + ' · ' + (item.snippet || '');
          row.addEventListener('click', function () {
            openSession(item.sessionId);
            closeSubPage('searchPage');
            if (item.messageIndex >= 0) jumpToChatMatch(item.messageIndex);
          });
          results.appendChild(row);
        });
      }).catch(function () { results.textContent = '搜索失败'; });
    }
    input.addEventListener('input', run);
    window.YGSearch && window.YGSearch.ready();
  }

  function renderKnowledgePage() {
    var body = els.knowledgeBody;
    if (!body) return;
    body.innerHTML = '';

    var intro = document.createElement('div');
    intro.className = 'field-hint';
    intro.textContent = '导入 .txt / .md / .json 文本作为本地资料。每次对话会按问题相关度检索片段并注入 system，不会上传文件。';
    body.appendChild(intro);

    var actions = document.createElement('div');
    actions.className = 'card-actions';
    var importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'mini-btn';
    importBtn.textContent = '导入文件';
    importBtn.addEventListener('click', function () {
      if (!(window.Android && window.Android.readTextFile)) { showError('当前环境不支持导入'); return; }
      state.pickerMode = 'knowledge';
      showPicker('knowledge');
    });
    actions.appendChild(importBtn);

    var clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'mini-btn';
    clear.textContent = '清空知识库';
    clear.addEventListener('click', function () {
      if (!state.knowledge.length) { showToast('知识库还是空的'); return; }
      showAskSheet('清空知识库', '将删除全部 ' + state.knowledge.length + ' 个文件的知识片段。', '确认清空', function () {
        state.knowledge = [];
        persistKnowledge();
        renderKnowledgePage();
        showToast('知识库已清空');
      });
    });
    actions.appendChild(clear);
    body.appendChild(actions);

    if (!state.knowledge.length) {
      var empty = document.createElement('div');
      empty.className = 'memory-empty';
      empty.textContent = '还没有导入资料。';
      body.appendChild(empty);
      return;
    }

    var list = document.createElement('div');
    list.className = 'memory-list';
    state.knowledge.forEach(function (file) {
      var row = document.createElement('div');
      row.className = 'memory-item';
      var main = document.createElement('div');
      main.className = 'memory-text';
      main.textContent = file.name;
      var meta = document.createElement('div');
      meta.className = 'memory-meta';
      meta.textContent = (file.chunks || []).length + ' 段 · ' + relativeTime(file.createdAt);
      main.appendChild(meta);
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'memory-del';
      del.textContent = '×';
      del.addEventListener('click', function () {
        state.knowledge = state.knowledge.filter(function (item) { return item.id !== file.id; });
        persistKnowledge();
        renderKnowledgePage();
      });
      row.appendChild(main);
      row.appendChild(del);
      list.appendChild(row);
    });
    body.appendChild(list);
  }

  /* ---------------- 记忆库 ---------------- */

  var MAX_MEMORIES = 200;

  function persistMemories() {
    persistLocalBackup();
    try {
      localStorage.setItem('yg.memories', JSON.stringify(state.memories));
    } catch (e) {
      showError('星月命途保存失败（本地空间不足）');
    }
  }

  function updateMemoryEntry() {
    if (!els.memoryEntrySub) return;
    var count = state.memories.length;
    if (!state.settings.memoryEnabled) {
      els.memoryEntrySub.textContent = '已关闭 · ' + count + ' 颗星点';
    } else {
      els.memoryEntrySub.textContent = count ? ('已点亮 ' + count + ' 颗星') : '暂无星点';
    }
  }

  function normalizeMemoryText(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function addMemory(text, source) {
    var value = normalizeMemoryText(text);
    if (!value) return false;
    if (value.length > 300) value = value.slice(0, 300) + '…';
    var exists = state.memories.some(function (item) {
      return normalizeMemoryText(item.text) === value;
    });
    if (exists) return false;

    state.memories.unshift({
      id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      text: value,
      source: source || 'user',
      createdAt: Date.now()
    });
    if (state.memories.length > MAX_MEMORIES) state.memories = state.memories.slice(0, MAX_MEMORIES);
    persistMemories();
    updateMemoryEntry();
  persistKnowledge();
    return true;
  }

  function buildMemoryBlock() {
    if (!state.memories.length) return '';
    var lines = [];
    var total = 0;
    for (var i = 0; i < state.memories.length && i < 120; i++) {
      var text = state.memories[i].text;
      if (!text) continue;
      if (total + text.length > 4000) break;
      lines.push('- ' + text);
      total += text.length;
    }
    if (!lines.length) return '';
    return '【星月命途 · 用户允许长期记住的信息】\n' + lines.join('\n');
  }

  function extractMemoryTexts(content) {
    var texts = [];
    var fence = /```([a-zA-Z0-9_-]*)\s*\n([\s\S]*?)```/g;
    var match;
    while ((match = fence.exec(String(content || ''))) !== null) {
      var lang = (match[1] || '').toLowerCase();
      var lines = (match[2] || '').split('\n')
        .map(function (line) { return line.replace(/^\s*[-*•\d.、]+\s*/, '').trim(); })
        .filter(function (line) { return line.length > 0; });
      if (!lines.length) continue;

      if (lang === 'memory' || lang === 'memories') {
        texts = texts.concat(lines);
        continue;
      }
      // 兼容：模型写成 ```text 但第一行是 memory / 记忆
      var first = lines[0].toLowerCase();
      if (first === 'memory' || first === 'memories' || lines[0] === '记忆') {
        texts = texts.concat(lines.slice(1));
      }
    }
    return texts.filter(function (text) { return text.length > 0; });
  }

  function autoLearnUserMemory(text) {
    if (!state.settings.memoryEnabled) return 0;
    var value = String(text || '').trim();
    if (!value || value.length < 5) return 0;
    var triggers = /(记住|记一下|别忘了|以后|下次|我叫|我的名字|我是|我喜欢|我不喜欢|我讨厌|我习惯|我住在|我生日|我的生日|约定|答应我|我们在)/;
    if (!triggers.test(value)) return 0;
    var sentences = value.split(/[。！？!?\n]/).map(function (line) {
      return line.replace(/^\s*[-*•\d.、]+\s*/, '').trim();
    }).filter(function (line) {
      return line.length >= 5 && line.length <= 140 && /(我|本人|咱|记住|约定)/.test(line);
    }).slice(0, 3);
    var added = 0;
    sentences.forEach(function (line) {
      if (addMemory(line, 'ai')) added++;
    });
    if (added) {
      updateMemoryEntry();
      if (els.memoryPage && els.memoryPage.classList.contains('open')) renderMemoryPage();
      persistLocalBackup();
    }
    return added;
  }

  function processAIMemory(content) {
    if (!state.settings.memoryEnabled) return 0;
    var texts = extractMemoryTexts(content);
    if (!texts.length) return 0;

    function save(list) {
      var added = 0;
      list.forEach(function (text) { if (addMemory(text, 'ai')) added++; });
      if (added) {
        updateMemoryEntry();
        if (els.memoryPage && els.memoryPage.classList.contains('open')) renderMemoryPage();
        persistLocalBackup();
      }
      return added;
    }

    var needConfirm = window.MemoryGate && texts.some(function (text) {
      return window.MemoryGate.shouldConfirm(text);
    });
    if (needConfirm) {
      confirmMemoryCandidates(texts, function (selected) {
        var added = save(selected);
        if (added) showToast('已点亮 ' + added + ' 颗星');
      });
      return 0;
    }
    return save(texts);
  }

  function buildMemoryCard(code) {
    var lines = String(code || '').split('\n')
      .map(function (line) {
        return line.replace(/^\s*[-*•\d.、]+\s*/, '').trim();
      })
      .filter(function (line) { return line.length > 0; });

    var added = 0;
    lines.forEach(function (line) {
      if (addMemory(line, 'ai')) added++;
    });

    var wrap = document.createElement('div');
    wrap.className = 'device-cmd';

    var head = document.createElement('div');
    head.className = 'device-head';
    var title = document.createElement('span');
    title.textContent = '星月命途';
    var badge = document.createElement('span');
    badge.className = 'risk-badge';
    badge.textContent = added ? ('新增 ' + added + ' 条') : '已存在';
    head.appendChild(title);
    head.appendChild(badge);

    var body = document.createElement('pre');
    body.className = 'device-code';
    body.textContent = lines.join('\n');

    wrap.appendChild(head);
    wrap.appendChild(body);
    return wrap;
  }

  var memoryMapLoaded = false;
  var memoryMapSignature = '';
  var memoryMapSplashTimer = 0;
  var memoryMapOpenedAt = 0;
  var memoryMapPendingReveal = false;
  var memoryEditId = '';

  function memoryMapDataSignature() {
    return (state.memories || []).map(function (item) {
      return item.id + ':' + (item.text || '').length;
    }).join('|');
  }

  function loadMemoryMapFrame() {
    if (!els.memoryMapFrame) return;
    memoryMapSignature = memoryMapDataSignature();
    memoryMapLoaded = false;
    els.memoryMapFrame.src = 'xingyi/index.html?t=' + Date.now();
  }

  function revealMemoryMap() {
    memoryMapPendingReveal = false;
    if (!els.memoryMapSplash || !els.memoryMapFrame) return;
    els.memoryMapFrame.classList.remove('loading');
    els.memoryMapSplash.classList.add('done');
    setTimeout(function () {
      if (els.memoryMapSplash && els.memoryMapSplash.classList.contains('done')) {
        els.memoryMapSplash.hidden = true;
      }
    }, 340);
  }

  function scheduleMemoryMapReveal() {
    memoryMapPendingReveal = true;
    if (memoryMapSplashTimer) clearTimeout(memoryMapSplashTimer);
    // 进入命图也走一遍启动动画：至少 700ms
    if (!memoryMapLoaded) return;
    var wait = Math.max(0, 700 - (Date.now() - memoryMapOpenedAt));
    memoryMapSplashTimer = setTimeout(function () {
      memoryMapSplashTimer = 0;
      if (memoryMapPendingReveal) revealMemoryMap();
    }, wait);
  }

  function openBranchTree() {
    var session = currentSession();
    if (!session) return;
    raiseModal(els.branchTreeBackdrop, els.branchTreeSheet);
    if (els.branchTreeBackdrop) els.branchTreeBackdrop.classList.add('open');
    if (els.branchTreeSheet) els.branchTreeSheet.classList.add('open');
    if (els.branchTreeBody && window.renderBranchTree) {
      window.renderBranchTree(els.branchTreeBody, session, function (messageIndex) {
        if (els.branchTreeBackdrop) els.branchTreeBackdrop.classList.remove('open');
        if (els.branchTreeSheet) els.branchTreeSheet.classList.remove('open');
        if (messageIndex >= 0) jumpToChatMatch(messageIndex);
      });
    }
  }

  function closeBranchTree() {
    if (els.branchTreeBackdrop) els.branchTreeBackdrop.classList.remove('open');
    if (els.branchTreeSheet) els.branchTreeSheet.classList.remove('open');
  }

  function confirmMemoryCandidates(candidates, onDone) {
    if (!window.MemoryGate || !els.memoryGateBody) { onDone(candidates); return; }
    raiseModal(els.memoryGateBackdrop, els.memoryGateSheet);
    if (els.memoryGateBackdrop) els.memoryGateBackdrop.classList.add('open');
    if (els.memoryGateSheet) els.memoryGateSheet.classList.add('open');
    window.MemoryGate.renderConfirm(els.memoryGateBody, candidates, function (items) {
      if (els.memoryGateBackdrop) els.memoryGateBackdrop.classList.remove('open');
      if (els.memoryGateSheet) els.memoryGateSheet.classList.remove('open');
      onDone((items || []).map(function (item) { return item.text; }));
    }, function () {
      if (els.memoryGateBackdrop) els.memoryGateBackdrop.classList.remove('open');
      if (els.memoryGateSheet) els.memoryGateSheet.classList.remove('open');
      onDone([]);
    });
  }

  function openMemoryMap() {
    if (!els.memoryMapOverlay || !els.memoryMapFrame) return;
    memoryMapOpenedAt = Date.now();
    var signature = memoryMapDataSignature();
    if (!memoryMapLoaded || signature !== memoryMapSignature) {
      loadMemoryMapFrame();
    }
    if (els.memoryMapFrame) els.memoryMapFrame.classList.add('loading');
    if (els.memoryMapSplash) {
      els.memoryMapSplash.hidden = false;
      els.memoryMapSplash.classList.remove('done');
    }
    els.memoryMapOverlay.hidden = false;
    scheduleMemoryMapReveal();
  }

  function closeMemoryMap() {
    if (!els.memoryMapOverlay) return;
    if (memoryMapSplashTimer) {
      clearTimeout(memoryMapSplashTimer);
      memoryMapSplashTimer = 0;
    }
    memoryMapPendingReveal = false;
    els.memoryMapOverlay.hidden = true;
    if (els.memoryMapSplash) {
      els.memoryMapSplash.hidden = true;
      els.memoryMapSplash.classList.remove('done');
    }
    if (els.memoryMapFrame) els.memoryMapFrame.classList.remove('loading');
  }

  function preloadMemoryMap() {
    if (state.settings.preloadStarMap === false) return;
    if (!els.memoryMapFrame) return;
    if (els.memoryMapFrame.src && els.memoryMapFrame.src.indexOf('xingyi/') >= 0) return;
    loadMemoryMapFrame();
  }

  function openMemoryEditSheet(id, text) {
    memoryEditId = id;
    if (els.memoryEditText) els.memoryEditText.value = text || '';
    raiseModal(els.memoryEditBackdrop, els.memoryEditSheet);
    if (els.memoryEditBackdrop) els.memoryEditBackdrop.classList.add('open');
    if (els.memoryEditSheet) els.memoryEditSheet.classList.add('open');
    setTimeout(function () { if (els.memoryEditText) els.memoryEditText.focus(); }, 200);
  }

  function closeMemoryEditSheet() {
    if (els.memoryEditBackdrop) els.memoryEditBackdrop.classList.remove('open');
    if (els.memoryEditSheet) els.memoryEditSheet.classList.remove('open');
    memoryEditId = '';
  }

  function saveMemoryEdit() {
    var value = (els.memoryEditText && els.memoryEditText.value || '').trim();
    if (!value) { showError('内容不能为空'); return; }
    var changed = false;
    state.memories.forEach(function (item) {
      if (item.id === memoryEditId) {
        item.text = value;
        changed = true;
      }
    });
    if (!changed) { closeMemoryEditSheet(); return; }
    persistMemories();
    updateMemoryEntry();
    closeMemoryEditSheet();
    showToast('星点已更新');
    refreshMemoryMapInPlace();
  }

  function refreshMemoryMapInPlace() {
    if (els.memoryMapOverlay && !els.memoryMapOverlay.hidden && memoryMapLoaded && els.memoryMapFrame) {
      try {
        els.memoryMapFrame.contentWindow.postMessage({ type: 'yg-memories-refresh' }, '*');
        return;
      } catch (e) { /* ignore */ }
    }
    if (els.memoryMapOverlay && !els.memoryMapOverlay.hidden) {
      memoryMapLoaded = false;
      openMemoryMap();
    }
  }

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (data && data.type === 'yg-memory-edit') {
      openMemoryEditSheet(data.id, data.text || '');
      return;
    }
    if (data && data.type === 'yg-memory-delete') {
      showAskSheet('删除星点', '将删除这条记忆：' + String(data.text || '').slice(0, 80), '删除', function () {
        state.memories = state.memories.filter(function (item) { return item.id !== data.id; });
        persistMemories();
        updateMemoryEntry();
        showToast('星点已删除');
        refreshMemoryMapInPlace();
      });
      return;
    }
    if (!data || data.type !== 'yg-memories-request') return;
    try {
      event.source.postMessage({
        type: 'yg-memories-data',
        items: (state.memories || []).map(function (item) {
          return {
            id: item.id,
            text: item.text,
            source: item.source,
            createdAt: item.createdAt
          };
        })
      }, '*');
    } catch (e) { /* ignore */ }
  });

  function renderMemoryPage() {
    var body = els.memoryBody;
    if (!body) return;
    body.innerHTML = '';

    var switchField = document.createElement('div');
    switchField.className = 'field row-field';
    var switchMain = document.createElement('div');
    var label = document.createElement('div');
    label.className = 'field-label';
    label.textContent = '启用星月命途';
    var hint = document.createElement('div');
    hint.className = 'field-hint';
    hint.textContent = '开启后星月命途的记忆会注入每次对话的 system 提示；关闭后不再注入。';
    switchMain.appendChild(label);
    switchMain.appendChild(hint);

    var sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'switch';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', state.settings.memoryEnabled ? 'true' : 'false');
    sw.innerHTML = '<span></span>';
    sw.addEventListener('click', function () {
      state.settings.memoryEnabled = !state.settings.memoryEnabled;
      saveSettings();
      renderMemoryPage();
      updateMemoryEntry();
    });
    switchField.appendChild(switchMain);
    switchField.appendChild(sw);
    body.appendChild(switchField);

    var addRow = document.createElement('div');
    addRow.className = 'memory-add';
    var input = document.createElement('input');
    input.type = 'text';
    input.placeholder = '手动点亮一颗星，例如：用户称呼我为老板';
    var addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'mini-btn';
    addBtn.textContent = '添加';
    var submit = function () {
      var value = input.value.trim();
      if (!value) return;
      if (addMemory(value, 'user')) {
        input.value = '';
        renderMemoryPage();
        showToast('已点亮一颗星');
      } else {
        showError('这条记忆已存在');
      }
    };
    addBtn.addEventListener('click', submit);
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') { event.preventDefault(); submit(); }
    });
    addRow.appendChild(input);
    addRow.appendChild(addBtn);
    body.appendChild(addRow);

    var topActions = document.createElement('div');
    topActions.className = 'memory-actions';
    var topMapBtn = document.createElement('button');
    topMapBtn.type = 'button';
    topMapBtn.className = 'mini-btn';
    topMapBtn.textContent = '打开星图';
    topMapBtn.addEventListener('click', openMemoryMap);
    topActions.appendChild(topMapBtn);
    body.appendChild(topActions);

    if (!state.memories.length) {
      var empty = document.createElement('div');
      empty.className = 'memory-empty';
      empty.textContent = '星月命途还是空的。AI 会在聊到重要信息时自动点亮，你也可以在上面手动添加。';
      body.appendChild(empty);
      return;
    }

    var list = document.createElement('div');
    list.className = 'memory-list';
    state.memories.forEach(function (item) {
      var row = document.createElement('div');
      row.className = 'memory-item';

      var main = document.createElement('div');
      main.className = 'memory-text';
      main.textContent = item.text;
      var meta = document.createElement('div');
      meta.className = 'memory-meta';
      meta.textContent = (item.source === 'ai' ? 'AI 记录' : '手动添加') + ' · ' + relativeTime(item.createdAt);
      main.appendChild(meta);

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'memory-del';
      del.setAttribute('aria-label', '删除记忆');
      del.textContent = '×';
      del.addEventListener('click', function () {
        state.memories = state.memories.filter(function (m) { return m.id !== item.id; });
        persistMemories();
        renderMemoryPage();
        updateMemoryEntry();
      });

      row.appendChild(main);
      row.appendChild(del);
      list.appendChild(row);
    });
    body.appendChild(list);

    var actions = document.createElement('div');
    actions.className = 'memory-actions';
    var clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'mini-btn';
    clear.textContent = '清空星月命途';
    clear.addEventListener('click', function () {
      showAskSheet('清空星月命途', '将删除全部 ' + state.memories.length + ' 颗星点，且无法恢复。', '确认清空', function () {
        state.memories = [];
        persistMemories();
        renderMemoryPage();
        updateMemoryEntry();
        showToast('星月命途已清空');
      });
    });
    actions.appendChild(clear);
    body.appendChild(actions);
  }

  /* ---------------- 星忆：星月命途（原创实现） ---------------- */

  var skyState = {
    raf: 0,
    stars: [],
    selectedId: null,
    view: 'map',
    query: '',
    width: 0,
    height: 0,
    dpr: 1
  };

  function skyFilteredMemories() {
    var query = (state.skyQuery || '').trim().toLowerCase();
    if (!query) return state.memories.slice();
    return state.memories.filter(function (item) {
      return (item.text || '').toLowerCase().indexOf(query) >= 0;
    });
  }

  function hashString(text) {
    var hash = 2166136261;
    for (var i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function buildSkyStars() {
    var list = skyFilteredMemories().slice(0, 160);
    var width = skyState.width || 360;
    var height = skyState.height || 480;
    var centerX = width / 2;
    var centerY = height * 0.46;
    var maxRadius = Math.min(width, height) * 0.42;

    skyState.stars = list.map(function (item, index) {
      var hash = hashString(item.id || item.text || String(index));
      var angle = (hash % 360) * Math.PI / 180 + index * 0.17;
      var radius = maxRadius * (0.18 + ((hash >>> 8) % 100) / 100 * 0.82);
      return {
        memory: item,
        x: centerX + Math.cos(angle) * radius,
        y: centerY + Math.sin(angle) * radius * 0.92,
        r: 1.6 + ((hash >>> 16) % 10) / 10 * 1.8,
        phase: ((hash >>> 4) % 100) / 100 * Math.PI * 2
      };
    });
  }

  function resizeSkyCanvas() {
    var canvas = els.skyCanvas;
    if (!canvas || !els.skyStage) return;
    var rect = els.skyStage.getBoundingClientRect();
    var dpr = Math.min(2.5, window.devicePixelRatio || 1);
    skyState.width = Math.max(1, rect.width);
    skyState.height = Math.max(1, rect.height);
    skyState.dpr = dpr;
    canvas.width = Math.round(skyState.width * dpr);
    canvas.height = Math.round(skyState.height * dpr);
    canvas.style.width = skyState.width + 'px';
    canvas.style.height = skyState.height + 'px';
    buildSkyStars();
  }

  function drawSky(time) {
    var canvas = els.skyCanvas;
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var width = skyState.width;
    var height = skyState.height;
    ctx.setTransform(skyState.dpr, 0, 0, skyState.dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 背景星尘
    for (var i = 0; i < 60; i++) {
      var hx = (i * 137.5) % width;
      var hy = (i * 89.3) % height;
      var alpha = 0.12 + Math.sin(time / 1600 + i) * 0.08;
      ctx.fillStyle = 'rgba(180, 200, 255,' + alpha.toFixed(3) + ')';
      ctx.fillRect(hx, hy, 1, 1);
    }

    // 记忆之间的连线
    ctx.strokeStyle = 'rgba(130, 165, 255, .18)';
    ctx.lineWidth = 1;
    for (var j = 0; j < skyState.stars.length - 1; j++) {
      var a = skyState.stars[j];
      var b = skyState.stars[j + 1];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // 星星
    skyState.stars.forEach(function (star) {
      var twinkle = 0.65 + Math.sin(time / 900 + star.phase) * 0.35;
      var selected = star.memory.id === skyState.selectedId;
      var radius = selected ? star.r * 2.2 : star.r;
      var gradient = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, radius * 5);
      gradient.addColorStop(0, selected ? 'rgba(255, 226, 160, .95)' : 'rgba(190, 215, 255, .9)');
      gradient.addColorStop(0.35, selected ? 'rgba(255, 210, 120, .35)' : 'rgba(150, 190, 255, .25)');
      gradient.addColorStop(1, 'rgba(100, 150, 255, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(star.x, star.y, radius * 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = selected ? '#fff2c8' : 'rgba(235, 244, 255,' + twinkle.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(star.x, star.y, radius, 0, Math.PI * 2);
      ctx.fill();
    });

    if (els.memorySkyPage && els.memorySkyPage.classList.contains('open')) {
      skyState.raf = requestAnimationFrame(drawSky);
    } else {
      skyState.raf = 0;
    }
  }

  function startMemorySky() {
    resizeSkyCanvas();
    if (els.skyCount) els.skyCount.textContent = String(skyFilteredMemories().length);
    if (els.skySearch) els.skySearch.value = state.skyQuery || '';
    skyState.view = 'map';
    if (els.skyList) els.skyList.hidden = true;
    if (els.skyDetail) els.skyDetail.hidden = true;
    Array.prototype.forEach.call(document.querySelectorAll('[data-sky-view]'), function (btn) {
      btn.classList.toggle('active', btn.dataset.skyView === 'map');
    });
    if (skyState.raf) cancelAnimationFrame(skyState.raf);
    skyState.raf = requestAnimationFrame(drawSky);
    renderSkyList();
  }

  function stopMemorySky() {
    if (skyState.raf) cancelAnimationFrame(skyState.raf);
    skyState.raf = 0;
  }

  function renderSkyList() {
    var list = els.skyList;
    if (!list) return;
    list.innerHTML = '';
    var memories = skyFilteredMemories();
    if (!memories.length) {
      var empty = document.createElement('div');
      empty.className = 'sky-empty';
      empty.textContent = '这片星域还很安静。添加一条星点，或让 AI 在对话里点亮。';
      list.appendChild(empty);
      return;
    }
    memories.forEach(function (item) {
      var row = document.createElement('div');
      row.className = 'sky-item';
      var text = document.createElement('div');
      text.className = 'sky-item-text';
      text.textContent = item.text;
      var meta = document.createElement('div');
      meta.className = 'sky-item-meta';
      meta.textContent = (item.source === 'ai' ? 'AI 记录' : '手动添加') + ' · ' + relativeTime(item.createdAt);
      row.appendChild(text);
      row.appendChild(meta);
      row.addEventListener('click', function () { showSkyDetail(item); });
      list.appendChild(row);
    });
  }

  function showSkyDetail(memory) {
    if (!memory || !els.skyDetail) return;
    skyState.selectedId = memory.id;
    els.skyDetail.hidden = false;
    if (els.skyDetailText) els.skyDetailText.textContent = memory.text;
    if (els.skyDetailMeta) {
      els.skyDetailMeta.textContent = (memory.source === 'ai' ? 'AI 记录' : '手动添加') + ' · ' + relativeTime(memory.createdAt);
    }
    if (els.skyDetailKicker) els.skyDetailKicker.textContent = '记忆 · ' + (memory.source === 'ai' ? 'AI' : '手动');
  }

  function hideSkyDetail() {
    if (els.skyDetail) els.skyDetail.hidden = true;
    skyState.selectedId = null;
  }

  function deleteSelectedSkyMemory() {
    if (!skyState.selectedId) return;
    state.memories = state.memories.filter(function (item) { return item.id !== skyState.selectedId; });
    persistMemories();
    updateMemoryEntry();
    hideSkyDetail();
    startMemorySky();
    showToast('已删除这条记忆');
  }

  function openMemorySky() {
    if (!state.memories.length) {
      showToast('星月命途还是空的，先点亮一颗星');
    }
    openSubPage('memorySkyPage');
    setTimeout(startMemorySky, 60);
  }

  /* ---------------- 隐私 / 应用锁 / 备份 / 伪装 ---------------- */

  function lockDotsHtml() {
    var buffer = state.lockBuffer || '';
    var dots = '';
    for (var i = 0; i < Math.max(6, buffer.length); i++) {
      dots += '<i class="' + (i < buffer.length ? 'on' : '') + '"></i>';
    }
    els.lockDots.innerHTML = dots;
  }

  function showLockOverlay() {
    if (!els.lockOverlay) return;
    state.lockBuffer = '';
    lockDotsHtml();
    els.lockError.textContent = '';
    els.lockOverlay.hidden = false;
    var biometric = false;
    try {
      biometric = !!(window.Android && window.Android.hasBiometric && window.Android.hasBiometric());
    } catch (e) { biometric = false; }
    if (els.lockBiometric) els.lockBiometric.hidden = !biometric;
  }

  function hideLockOverlay() {
    if (!els.lockOverlay) return;
    els.lockOverlay.hidden = true;
    state.lockBuffer = '';
  }

  function hasAppLock() {
    try {
      return !!(window.Android && window.Android.hasAppLockPin && window.Android.hasAppLockPin());
    } catch (e) {
      return false;
    }
  }

  function tryUnlock() {
    var pin = state.lockBuffer || '';
    if (!pin) { els.lockError.textContent = '请输入密码'; return; }
    var ok = false;
    try { ok = !!(window.Android && window.Android.verifyAppLockPin(pin)); } catch (e) { ok = false; }
    if (ok) {
      hideLockOverlay();
      showToast('已解锁');
    } else {
      els.lockError.textContent = '密码不对';
      els.lockOverlay.querySelector('.lock-card').classList.add('shake');
      setTimeout(function () {
        var card = els.lockOverlay.querySelector('.lock-card');
        if (card) card.classList.remove('shake');
      }, 360);
      state.lockBuffer = '';
      lockDotsHtml();
    }
  }

  function openPinSheet(mode) {
    raiseModal(els.pinBackdrop, els.pinSheet);
    state.pinMode = mode;
    els.pinTitle.textContent = mode === 'verify' ? '输入当前密码' : '设置应用锁';
    els.pinInput.value = '';
    els.pinInput2.value = '';
    els.pinInput2.hidden = mode === 'verify';
    els.pinBackdrop.classList.add('open');
    els.pinSheet.classList.add('open');
    setTimeout(function () { els.pinInput.focus(); }, 200);
  }

  function closePinSheet() {
    els.pinBackdrop.classList.remove('open');
    els.pinSheet.classList.remove('open');
  }

  function submitPinSheet() {
    var pin = (els.pinInput.value || '').trim();
    if (!/^\d{4,8}$/.test(pin)) {
      showError('请输入 4–8 位数字');
      return;
    }
    if (state.pinMode === 'verify') {
      var ok = false;
      try { ok = !!(window.Android && window.Android.verifyAppLockPin(pin)); } catch (e) { ok = false; }
      if (!ok) { showError('密码不对'); return; }
      try { window.Android.clearAppLockPin(); } catch (e) { /* ignore */ }
      closePinSheet();
      renderPrivacyPage();
      showToast('应用锁已关闭');
      return;
    }

    var confirmPin = (els.pinInput2.value || '').trim();
    if (pin !== confirmPin) {
      showError('两次输入不一致');
      return;
    }
    var set = false;
    try { set = !!(window.Android && window.Android.setAppLockPin(pin)); } catch (e) { set = false; }
    if (!set) { showError('设置失败'); return; }
    closePinSheet();
    renderPrivacyPage();
    showToast('应用锁已开启');
  }

  function refreshKeepAliveStatus() {
    if (!els.keepAliveHint) return;
    var status = {};
    try {
      if (window.Android && window.Android.keepAliveStatus) {
        status = JSON.parse(window.Android.keepAliveStatus() || '{}');
      }
    } catch (e) { status = {}; }

    var parts = [];
    parts.push(status.root ? 'Root 可用' : 'Root 不可用');
    parts.push(status.shizuku ? 'Shizuku 已授权' : 'Shizuku 未授权');
    parts.push(status.batteryIgnored ? '已在电池优化白名单' : '未加入电池优化白名单');

    var hint = parts.join(' · ') + '。';
    if (!status.root && !status.shizuku) {
      hint += ' 没有提权通道时，请点「电池优化白名单」手动授权，并在系统设置里允许自启动/后台运行。';
    } else if (!status.batteryIgnored) {
      hint += ' 建议再点「电池优化白名单」加一层保险。';
    }
    els.keepAliveHint.textContent = hint;
  }

  window.__onKeepAliveStatus = function (jsonText) {
    refreshKeepAliveStatus();
  };

  window.__onKeepAliveError = function (message) {
    showError(message || '后台保活设置失败');
  };

  function tryKeepAliveNow() {
    if (!(window.Android && window.Android.tryKeepAlive)) {
      showError('当前环境不支持自动保活');
      return;
    }
    showToast('正在尝试 Root / Shizuku 保活…');
    try {
      var result = JSON.parse(window.Android.tryKeepAlive() || '{}');
      if (result.success) {
        showToast('保活成功：已加入 Doze 白名单并放宽后台限制');
      } else if (!result.attempted) {
        showToast('没有 Root/Shizuku，请改用「电池优化白名单」手动授权');
      } else {
        showToast('提权通道执行失败，请改用手动授权');
      }
      refreshKeepAliveStatus();
    } catch (e) {
      showError('保活执行失败');
    }
  }

  function renderPrivacyPage() {
    var locked = hasAppLock();
    if (els.lockSwitch) els.lockSwitch.setAttribute('aria-checked', locked ? 'true' : 'false');
    if (els.lockHint) {
      els.lockHint.textContent = locked
        ? '已开启。每次进入 App（或后台超过 2 分钟）需要输入密码。'
        : '未开启。开启后每次进入 App 需要输入密码。';
    }
    if (els.disguiseChips) markChips(els.disguiseChips, 'disguise', state.settings.disguise || 'normal');
    refreshKeepAliveStatus();
  }

  function backupPayload() {
    var settings = {};
    var skip = { apiKey: true };
    Object.keys(state.settings).forEach(function (key) {
      if (skip[key]) return;
      settings[key] = state.settings[key];
    });
    return {
      format: 'yaoguang-backup',
      version: 1,
      exportedAt: Date.now(),
      sessions: state.sessions.filter(function (session) { return !session.private; }).map(function (session) {
        var copy = JSON.parse(JSON.stringify(session));
        (copy.messages || []).forEach(function (message) {
          if (!Array.isArray(message.images)) return;
          message.images = message.images.map(resolveImageForApi).filter(Boolean);
        });
        return copy;
      }),
      groups: state.groups,
      cards: state.cards,
      memories: state.memories,
      knowledge: state.knowledge,
      settings: settings
    };
  }

  function exportBackup() {
    if (!(window.Android && window.Android.exportBackup)) {
      showError('当前环境不支持导出');
      return;
    }
    state.sessions = state.sessions.filter(function (session) { return !session.private; });
    try {
      window.Android.exportBackup(JSON.stringify(backupPayload()));
      showToast('正在导出备份…');
    } catch (e) {
      showError('导出失败：' + ((e && e.message) || '未知错误'));
    }
  }

  window.__onBackupExported = function (path) {
    showToast('已导出到：' + path);
  };

  window.__onBackupError = function (message) {
    showError(message || '备份操作失败');
  };

  function importBackupFile(path) {
    if (!(window.Android && window.Android.readBackupFile)) {
      showError('当前环境不支持导入备份');
      return;
    }
    showToast('正在读取备份…');
    try { window.Android.readBackupFile(path); } catch (e) {
      showError('读取失败');
    }
  }

  window.__onBackupText = function (text) {
    try {
      var data = JSON.parse(text || '{}');
      if (!data || data.format !== 'yaoguang-backup') {
        showError('不是有效的备份文件');
        return;
      }
      var addedSessions = 0;
      var existingSessionIds = {};
      state.sessions.forEach(function (session) { existingSessionIds[session.id] = true; });
      (data.sessions || []).forEach(function (session) {
        if (!session || !session.id || existingSessionIds[session.id]) return;
        state.sessions.push(session);
        addedSessions++;
      });

      var addedGroups = 0;
      var existingGroupIds = {};
      state.groups.forEach(function (group) { existingGroupIds[group.id] = true; });
      (data.groups || []).forEach(function (group) {
        if (!group || !group.id || existingGroupIds[group.id]) return;
        state.groups.push(group);
        addedGroups++;
      });

      var addedMemories = 0;
      var existingMemoryTexts = {};
      state.memories.forEach(function (item) { existingMemoryTexts[normalizeMemoryText(item.text)] = true; });
      (data.memories || []).forEach(function (item) {
        if (!item || !item.text) return;
        var key = normalizeMemoryText(item.text);
        if (!key || existingMemoryTexts[key]) return;
        existingMemoryTexts[key] = true;
        state.memories.push(item);
        addedMemories++;
      });
      persistMemories();
      updateMemoryEntry();

      var addedKnowledge = 0;
      var existingKnowledgeIds = {};
      state.knowledge.forEach(function (file) { existingKnowledgeIds[file.id] = true; });
      (data.knowledge || []).forEach(function (file) {
        if (!file || !file.id || existingKnowledgeIds[file.id]) return;
        state.knowledge.push(file);
        existingKnowledgeIds[file.id] = true;
        addedKnowledge++;
      });
      if (addedKnowledge) persistKnowledge();

      var addedCards = 0;
      var existingCardIds = {};
      state.cards.forEach(function (card) { existingCardIds[card.id] = true; });
      (data.cards || []).forEach(function (card) {
        if (!card || !card.id || existingCardIds[card.id]) return;
        state.cards.push(card);
        addedCards++;
      });

      if (data.settings && typeof data.settings === 'object') {
        var keepApiKey = state.settings.apiKey;
        Object.keys(data.settings).forEach(function (key) {
          if (key === 'apiKey') return;
          state.settings[key] = data.settings[key];
        });
        state.settings.apiKey = keepApiKey;
        saveSettings();
        applyTheme();
        applyFont();
        applyAccent();
        applyDisplayMode();
        applyFontSize();
      }

      persistSessions();
      persistGroups();
      persistCards();
      renderSessionList();
      renderCurrent();
      syncSettingUI();
      showToast('导入完成：' + addedSessions + ' 会话 / ' + addedGroups + ' 分组 / ' + addedCards + ' 角色卡 / ' + addedMemories + ' 条记忆');
    } catch (e) {
      showError('备份解析失败');
    }
  };

  /* ---------------- 设置中心：子页面栈 ---------------- */

  var subPageStack = [];
  var swallowSubPop = false;

  function openSubPage(pageId) {
    var page = document.getElementById(pageId);
    if (!page || page.classList.contains('open')) return;
    try { history.pushState({ ygSubPage: true }, ''); } catch (e) { /* ignore */ }
    subPageStack.push(page);
    page.classList.add('open');
    if (pageId === 'characterPage') renderCharacterPage();
    if (pageId === 'devicePage') { refreshShellStatus(); renderDevicePage(); }
    if (pageId === 'privacyPage') renderPrivacyPage();
    if (pageId === 'memoryPage') renderMemoryPage();
    if (pageId === 'knowledgePage') renderKnowledgePage();
    if (pageId === 'providersPage' && els.providersBody && window.renderProviders) window.renderProviders(els.providersBody);
    if (pageId === 'searchPage') renderSearchPage();
    if (pageId === 'diagnosticsPage') {
      var diagnosticsBody = $('diagnosticsBody');
      if (diagnosticsBody && window.renderDiagnostics) window.renderDiagnostics(diagnosticsBody);
    }
    if (pageId === 'diagnosticsPage') {
      var diagnosticsBody = $('diagnosticsBody');
      if (diagnosticsBody && window.renderDiagnostics) window.renderDiagnostics(diagnosticsBody);
    }
    if (pageId === 'memorySkyPage') setTimeout(startMemorySky, 60);
  }

  function closeSubPageTop() {
    var page = subPageStack.pop();
    if (page) page.classList.remove('open');
  }

  function closeSubPage(page) {
    var index = subPageStack.indexOf(page);
    if (index >= 0) subPageStack.splice(index, 1);
    if (page) page.classList.remove('open');
    if (index >= 0) {
      swallowSubPop = true;
      try { history.back(); } catch (e) { /* ignore */ }
    }
  }

  var SETTINGS_ICONS = {
    apiPage: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/>',
    promptPage: '<path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/>',
    characterPage: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.6-4 3.4-6 7-6s6.4 2 7 6"/>',
    memoryPage: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    devicePage: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>',
    appearancePage: '<path d="M12 3a9 9 0 1 0 9 9c0-1.1-.9-2-2-2h-2.2a2 2 0 0 1-2-2V6.5A3.5 3.5 0 0 0 11.3 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="15.5" r="1"/>',
    chatPage: '<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="18" cy="18" r="2"/>',
    privacyPage: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9.5 12.5l1.8 1.8 3.5-3.8"/>',
    diagnose: '<path d="M4 9a13 13 0 0 1 16 0M7 12.5a8.5 8.5 0 0 1 10 0M10 16a4 4 0 0 1 4 0"/><circle cx="12" cy="19.5" r="1"/>',
    about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    reset: '<path d="M4 4v6h6"/><path d="M5.5 15a7 7 0 1 0 1.8-7.3L4 10"/>'
  };

  function setSettingsRowStyle(row, iconKey) {
    if (!row) return;
    row.classList.remove('settings-entry');
    row.classList.remove('about-entry');
    row.classList.add('settings-row');
    row.style.marginBottom = '0';
    row.style.padding = '';
    if (!row.querySelector('.settings-entry-main')) {
      var children = row.children;
      for (var i = 0; i < children.length; i++) {
        if (children[i].tagName === 'SPAN' && children[i].className.indexOf('settings-row-icon') < 0) {
          children[i].classList.add('settings-entry-main', 'settings-entry-title');
          break;
        }
      }
    }
    if (!row.querySelector('.settings-row-icon')) {
      var icon = document.createElement('span');
      icon.className = 'settings-row-icon';
      icon.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' +
        (SETTINGS_ICONS[iconKey] || SETTINGS_ICONS.about) + '</svg>';
      row.insertBefore(icon, row.firstChild);
    }
  }

  function buildSettingsCards() {
    var hub = els.settingsHub;
    if (!hub || hub.dataset.built === '1') return;

    var sections = [
      { title: 'AI', items: ['apiPage', 'providersPage', 'promptPage', 'characterPage', 'memoryPage', 'knowledgePage'] },
      { title: '能力', items: ['devicePage'] },
      { title: '外观', items: ['appearancePage'] },
      { title: '通用', items: ['chatPage', 'searchPage', 'privacyPage', 'diagnose'] },
      { title: '帮助与关于', items: ['diagnosticsPage', 'about', 'reset'] }
    ];

    function findEntry(key) {
      if (key === 'diagnose') return els.diagnoseEntry;
      if (key === 'about') return els.aboutEntry;
      if (key === 'reset') return els.resetSettingsBtn;
      return document.querySelector('.settings-entry[data-subpage="' + key + '"]');
    }

    sections.forEach(function (section) {
      var rows = [];
      section.items.forEach(function (key) {
        var row = findEntry(key);
        if (!row) return;
        setSettingsRowStyle(row, key);
        rows.push(row);
      });
      if (!rows.length) return;

      var wrap = document.createElement('div');
      wrap.className = 'settings-section';
      var title = document.createElement('div');
      title.className = 'settings-section-title';
      title.textContent = section.title;
      var card = document.createElement('div');
      card.className = 'settings-card';
      rows.forEach(function (row) { card.appendChild(row); });
      wrap.appendChild(title);
      wrap.appendChild(card);
      hub.appendChild(wrap);
    });

    hub.dataset.built = '1';

    if (els.settingsSearch) {
      els.settingsSearch.addEventListener('input', function () {
        var query = (els.settingsSearch.value || '').trim().toLowerCase();
        Array.prototype.forEach.call(hub.querySelectorAll('.settings-section'), function (section) {
          var visible = 0;
          Array.prototype.forEach.call(section.querySelectorAll('.settings-row'), function (row) {
            var match = !query || (row.textContent || '').toLowerCase().indexOf(query) >= 0;
            row.hidden = !match;
            if (match) visible++;
          });
          section.hidden = visible === 0;
        });
      });
    }
  }

  function versionParts(version) {
    return String(version || '').replace(/^v/i, '').split('.').map(function (part) {
      return parseInt(part, 10) || 0;
    });
  }

  function isNewerVersion(latest, current) {
    var a = versionParts(latest);
    var b = versionParts(current);
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var x = a[i] || 0;
      var y = b[i] || 0;
      if (x > y) return true;
      if (x < y) return false;
    }
    return false;
  }

  function requestUpdateCheck(manual) {
    if (!(window.Android && window.Android.checkUpdate)) {
      if (manual) showError('当前环境不支持检查更新');
      return;
    }
    if (manual) showToast('正在检查更新…');
    try {
      window.Android.checkUpdate(APP_VERSION);
    } catch (e) {
      if (manual) showError('检查更新失败');
    }
  }

  window.__onUpdateInfo = function (jsonText) {
    var data = {};
    try { data = JSON.parse(jsonText || '{}'); } catch (e) { data = {}; }
    try { localStorage.setItem('yg.lastUpdateCheck', String(Date.now())); } catch (e) { /* ignore */ }
    var tag = data.tag_name || '';
    var url = data.html_url || 'https://github.com/siyan99977-dotcom/yaoguang/releases';
    if (!tag || !isNewerVersion(tag, APP_VERSION)) {
      showToast('当前已是最新版本');
      return;
    }
    showAskSheet(
      '发现新版本 ' + tag,
      '当前版本 v' + APP_VERSION + '，最新版本 ' + tag + '。是否前往下载？',
      '去下载',
      function () { openExternal(url); }
    );
  };

  window.__onUpdateError = function (message) {
    /* 自动检查失败时静默 */
  };

  function refreshBalance() {
    if (!els.balanceText) return;
    var key = (state.settings.apiKey || '').trim();
    if (!key) {
      els.balanceText.textContent = '余额 --';
      if (els.balanceStatus) els.balanceStatus.textContent = '本地直连 · 未配置 API Key';
      return;
    }
    if (els.balanceStatus) els.balanceStatus.textContent = '本地直连 · 查询余额中…';
    if (!(window.Android && window.Android.fetchBalance)) {
      els.balanceText.textContent = '余额 --';
      return;
    }
    try {
      window.Android.fetchBalance(state.settings.baseUrl.trim(), key);
    } catch (e) {
      if (els.balanceStatus) els.balanceStatus.textContent = '本地直连 · 余额查询失败';
    }
  }

  function formatBalanceSymbol(currency) {
    if (currency === 'CNY') return '¥';
    if (currency === 'USD') return '$';
    return (currency || '') + ' ';
  }

  window.__onBalance = function (jsonText) {
    var data = {};
    try { data = JSON.parse(jsonText || '{}'); } catch (e) { data = {}; }
    var infos = Array.isArray(data.balance_infos) ? data.balance_infos : [];
    if (!infos.length) {
      if (els.balanceText) els.balanceText.textContent = '余额 --';
      if (els.balanceStatus) els.balanceStatus.textContent = '本地直连 · 没有余额信息';
      return;
    }
    var parts = infos.map(function (item) {
      var currency = item.currency || '';
      var total = item.total_balance != null ? item.total_balance : '--';
      return formatBalanceSymbol(currency) + total;
    });
    if (els.balanceText) els.balanceText.textContent = '余额 ' + parts.join(' / ');
    if (els.balanceStatus) {
      els.balanceStatus.textContent = data.is_available === false
        ? '本地直连 · 余额不足/不可用'
        : '本地直连 · 已连接 DeepSeek';
    }
  };

  window.__onBalanceError = function (message) {
    if (els.balanceText) els.balanceText.textContent = '余额 --';
    if (els.balanceStatus) els.balanceStatus.textContent = '余额查询失败：' + (message || '未知错误');
  };

  function setupSettingsHub() {
    [
      ['groupAppearance', 'appearanceBody'],
      ['groupApi', 'apiBody'],
      ['groupChat', 'chatBody'],
      ['groupPrompt', 'promptBody']
    ].forEach(function (pair) {
      var group = document.getElementById(pair[0]);
      var body = document.getElementById(pair[1]);
      if (group && body) body.appendChild(group);
    });

    if (els.privacyImportEntries) {
      if (els.shareEntry) els.privacyImportEntries.appendChild(els.shareEntry);
      if (els.importEntry) els.privacyImportEntries.appendChild(els.importEntry);
    }

    Array.prototype.forEach.call(document.querySelectorAll('.settings-entry[data-subpage]'), function (btn) {
      btn.addEventListener('click', function () {
        if (btn.dataset.subpage === 'memoryPage') {
          // 星月命途默认直接进星图
          openMemoryMap();
        } else {
          openSubPage(btn.dataset.subpage);
        }
      });
    });

    buildSettingsCards();

    [
      ['appearanceBack', 'appearancePage'],
      ['apiBack', 'apiPage'],
      ['chatBack', 'chatPage'],
      ['promptBack', 'promptPage'],
      ['characterBack', 'characterPage'],
      ['deviceBack', 'devicePage'],
      ['privacyBack', 'privacyPage'],
      ['memoryBack', 'memoryPage'],
      ['knowledgeBack', 'knowledgePage'],
      ['providersBack', 'providersPage'],
      ['searchBack', 'searchPage'],
      ['diagnosticsBack', 'diagnosticsPage'],
      ['diagnosticsBack', 'diagnosticsPage'],
      ['skyBack', 'memorySkyPage']
    ].forEach(function (pair) {
      var back = document.getElementById(pair[0]);
      var page = document.getElementById(pair[1]);
      if (back && page) back.addEventListener('click', function () { closeSubPage(page); });
    });
  }

  var sharePushed = false;

  function openSharePage() {
    if (els.sharePage.classList.contains('open')) return;
    try {
      history.pushState({ ygShare: true }, '');
      sharePushed = true;
    } catch (e) {
      sharePushed = false;
    }
    els.sharePage.classList.add('open');
    setTimeout(function () { els.shareInput.focus(); }, 260);
  }

  function closeShareVisual() {
    els.sharePage.classList.remove('open');
  }

  function closeSharePage() {
    if (!els.sharePage.classList.contains('open')) return;
    closeShareVisual();
    if (sharePushed) {
      sharePushed = false;
      try { history.back(); } catch (e) { /* ignore */ }
    }
  }

  var aboutPushed = false;

  function openAbout() {
    if (els.aboutPage.classList.contains('open')) return;
    try {
      history.pushState({ ygAbout: true }, '');
      aboutPushed = true;
    } catch (e) {
      aboutPushed = false;
    }
    els.aboutPage.classList.add('open');
    var body = els.aboutPage.querySelector('.page-body');
    if (body) body.scrollTop = 0;
  }

  function closeAboutVisual() {
    els.aboutPage.classList.remove('open');
  }

  function closeAbout() {
    if (!els.aboutPage.classList.contains('open')) return;
    closeAboutVisual();
    if (aboutPushed) {
      aboutPushed = false;
      try { history.back(); } catch (e) { /* ignore */ }
    }
  }

  window.addEventListener('popstate', function () {
    if (swallowSubPop) {
      swallowSubPop = false;
      return;
    }
    if (subPageStack.length) {
      closeSubPageTop();
      return;
    }
    if (els.diagnosePage && els.diagnosePage.classList.contains('open')) {
      diagnosePushed = false;
      closeDiagnoseVisual();
      return;
    }
    if (els.sharePage && els.sharePage.classList.contains('open')) {
      sharePushed = false;
      closeShareVisual();
      return;
    }
    if (els.aboutPage.classList.contains('open')) {
      aboutPushed = false;
      closeAboutVisual();
      return;
    }
    if (els.settingsPage.classList.contains('open')) {
      settingsPushed = false;
      closeSettingsVisual(true);
    }
  });

  function renderModelSheet() {
    els.modelList.innerHTML = '';
    var list = (state.models.list && state.models.list.length) ? state.models.list : FALLBACK_MODELS;

    list.forEach(function (meta) {
      var item = document.createElement('button');
      item.className = 'sheet-item' + (meta.id === state.settings.model ? ' selected' : '');
      item.dataset.model = meta.id;

      var main = document.createElement('div');
      main.className = 'model-main';

      var name = document.createElement('div');
      name.className = 'model-name';
      name.textContent = meta.name || meta.id;

      var tags = document.createElement('div');
      tags.className = 'model-tags';
      var bits = [];
      if (meta.context_window) bits.push('上下文 ' + formatTokens(meta.context_window));
      var mods = (meta.input_modalities || ['text']).map(function (x) { return x === 'image' ? '图片' : '文本'; });
      bits.push(mods.join('+'));
      if (meta.effort && meta.effort.supported_levels) bits.push('思考 ' + meta.effort.supported_levels.join('/'));
      var status = state.modelStatus.map[meta.id];
      if (status && status.state === 'ok') bits.push('✓ 可用');
      else if (status && status.state === 'fail') bits.push('✗ 不可用');
      tags.textContent = bits.join(' · ');

      main.appendChild(name);
      main.appendChild(tags);

      var check = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      check.setAttribute('class', 'ico check');
      check.setAttribute('viewBox', '0 0 24 24');
      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M4 12.5l5 5L20 6.5');
      check.appendChild(path);

      item.appendChild(main);
      item.appendChild(check);
      item.addEventListener('click', function () {
        state.settings.model = meta.id;
        var levels = effortLevels();
        if (levels.indexOf(state.settings.effort) < 0) state.settings.effort = levels[levels.length - 1];
        saveSettings();
        syncSettingUI();
        closeModelSheet();
      });

      els.modelList.appendChild(item);
    });
  }

  function openModelSheet() {
    raiseModal(els.modelBackdrop, els.modelSheet);
    renderModelSheet();
    fetchModels(true);
    els.modelBackdrop.classList.add('open');
    els.modelSheet.classList.add('open');
  }

  function closeModelSheet() {
    els.modelBackdrop.classList.remove('open');
    els.modelSheet.classList.remove('open');
  }

  function saveSettingsFromForm(shouldClose) {
    state.settings.apiKey = els.keyInput.value.trim();
    state.settings.baseUrl = els.baseInput.value.trim() || DEFAULTS.baseUrl;
    state.settings.model = els.modelInput.value.trim() || DEFAULTS.model;
    state.settings.systemPrompt = els.sysInput.value;
    if (els.privatePromptInput) state.settings.privatePrompt = els.privatePromptInput.value;
    state.settings.autoCompact = els.compactSwitch.getAttribute('aria-checked') === 'true';
    saveSettings();
    syncSettingUI();
    if (shouldClose) closeSettings(true);
    fetchModels(true);
    updateContextBar();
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
    if (state.sending) stopStreaming();
    else send();
  });

  els.attachBtn.addEventListener('click', openPlusSheet);
  if (els.plusClose) els.plusClose.addEventListener('click', closePlusSheet);
  if (els.plusBackdrop) els.plusBackdrop.addEventListener('click', closePlusSheet);
  if (els.plusFile) {
    els.plusFile.addEventListener('click', function () {
      closePlusSheet();
      openAttachPicker('file');
    });
  }
  if (els.plusPhoto) {
    els.plusPhoto.addEventListener('click', function () {
      closePlusSheet();
      if (window.Android && window.Android.pickPhotosSystem) {
        try { window.Android.pickPhotosSystem(); } catch (e) {
          showError('无法打开系统相册');
        }
      } else {
        showError('当前环境不支持系统相册');
      }
    });
  }
  if (els.plusCamera) {
    els.plusCamera.addEventListener('click', function () {
      closePlusSheet();
      openCamera();
    });
  }
  if (els.plusLocation) {
    els.plusLocation.addEventListener('click', function () {
      closePlusSheet();
      state.locationCard = null;
      if (window.Android && window.Android.getLocation) {
        showToast('正在获取位置…');
        try { window.Android.getLocation(); } catch (e) { showError('定位失败'); }
      } else {
        showError('当前环境不支持定位');
      }
    });
  }

  els.pickerConfirm.addEventListener('click', confirmPicker);

  if (els.pickerUp) {
    els.pickerUp.addEventListener('click', function () {
      if (state.dirParent) loadDir(state.dirParent);
    });
  }

  if (els.pickerWorkspace) {
    els.pickerWorkspace.addEventListener('click', function () {
      loadDir(state.workspacePath || '');
    });
  }
  els.pickerClose.addEventListener('click', closePicker);
  els.pickerBackdrop.addEventListener('click', closePicker);

  Array.prototype.forEach.call(document.querySelectorAll('.picker-tab'), function (tab) {
    tab.addEventListener('click', function () {
      state.pickerTab = tab.dataset.tab;
      syncPickerTabs();
      renderPicker();
    });
  });

  if (els.filePicker) {
    els.filePicker.addEventListener('change', function () {
      handlePickedFiles(els.filePicker.files);
      els.filePicker.value = '';
    });
  }

  els.compactBtn.addEventListener('click', function () {
    var session = currentSession();
    if (!session || state.sending || state.compacting) return;
    if (!state.settings.apiKey.trim()) {
      showError('先去「设置」里填 API Key');
      return;
    }
    if (!session.messages.length) return;
    compactSession(session);
  });

  els.compactSwitch.addEventListener('click', function () {
    state.settings.autoCompact = !state.settings.autoCompact;
    saveSettings();
    syncSettingUI();
  });

  els.thinkBtn.addEventListener('click', function () {
    state.settings.thinking = !state.settings.thinking;
    saveSettings();
    syncSettingUI();
  });

  els.searchBtn.addEventListener('click', function () {
    state.settings.search = !state.settings.search;
    saveSettings();
    syncSettingUI();
    if (state.settings.search) showToast('已开启智能搜索：由模型决定是否联网');
  });

  els.themeBtn.addEventListener('click', function () {
    state.settings.theme = isDark() ? 'light' : 'dark';
    saveSettings();
    applyTheme();
  });

  els.settingsBtn.addEventListener('click', openSettings);
  els.settingsBack.addEventListener('click', function () { closeSettings(true); });
  /* 首次启动引导 */
  if (els.onboardStart) els.onboardStart.addEventListener('click', function () { showOnboardStep(1); });
  if (els.agreeCheck) {
    els.agreeCheck.addEventListener('change', function () {
      if (els.onboardAgree) els.onboardAgree.disabled = !els.agreeCheck.checked;
    });
  }
  if (els.onboardAgree) els.onboardAgree.addEventListener('click', function () { showOnboardStep(2); });
  if (els.onboardDecline) {
    els.onboardDecline.addEventListener('click', function () {
      if (window.Android && window.Android.finishApp) window.Android.finishApp();
    });
  }
  if (els.onboardFinish) els.onboardFinish.addEventListener('click', finishOnboarding);
  if (els.onboardSkip) els.onboardSkip.addEventListener('click', finishOnboarding);

  /* 应用锁 */
  if (els.lockPad) {
    els.lockPad.addEventListener('click', function (event) {
      var target = event.target.closest ? event.target.closest('.lock-key') : null;
      if (!target) return;
      var key = target.dataset.key;
      if (key === 'del') state.lockBuffer = (state.lockBuffer || '').slice(0, -1);
      else if (key === 'clear') state.lockBuffer = '';
      else if (/^\d$/.test(key) && (state.lockBuffer || '').length < 8) state.lockBuffer = (state.lockBuffer || '') + key;
      els.lockError.textContent = '';
      lockDotsHtml();
    });
  }
  if (els.lockUnlockBtn) els.lockUnlockBtn.addEventListener('click', tryUnlock);
  if (els.lockBiometric) {
    els.lockBiometric.addEventListener('click', function () {
      if (window.Android && window.Android.authenticateBiometric) {
        try { window.Android.authenticateBiometric(); } catch (e) { showError('无法调用指纹/面容'); }
      }
    });
  }
  window.__onBiometricResult = function (granted) {
    if (granted) {
      hideLockOverlay();
      showToast('已解锁');
    }
  };
  if (els.lockSwitch) {
    els.lockSwitch.addEventListener('click', function () {
      if (hasAppLock()) openPinSheet('verify');
      else openPinSheet('setup');
    });
  }
  if (els.changeLockPinBtn) els.changeLockPinBtn.addEventListener('click', function () { openPinSheet('setup'); });
  if (els.pinCancel) els.pinCancel.addEventListener('click', closePinSheet);
  if (els.pinBackdrop) els.pinBackdrop.addEventListener('click', closePinSheet);
  if (els.pinOk) els.pinOk.addEventListener('click', submitPinSheet);

  /* 备份 */
  if (els.chatSearchPrev) {
    els.chatSearchPrev.addEventListener('click', function () {
      if (state.chatSearch) jumpToChatMatch(state.chatSearch.index - 1);
    });
  }
  if (els.chatSearchNext) {
    els.chatSearchNext.addEventListener('click', function () {
      if (state.chatSearch) jumpToChatMatch(state.chatSearch.index + 1);
    });
  }
  if (els.chatSearchClose) els.chatSearchClose.addEventListener('click', clearChatSearch);

  if (els.resetSettingsBtn) {
    els.resetSettingsBtn.addEventListener('click', function () {
      showAskSheet(
        '重置所有选项',
        '将把主题、字体、字号、强调色、模型、提示词、设备命令、伪装等所有设置恢复为默认值。对话、角色卡、分组不会删除。',
        '确认重置',
        resetAllSettings
      );
    });
  }

  if (els.exportBackupBtn) els.exportBackupBtn.addEventListener('click', exportBackup);
  if (els.importBackupBtn) {
    els.importBackupBtn.addEventListener('click', function () {
      state.pickerMode = 'backup';
      if (window.Android && window.Android.listDir) showPicker('backup');
      else showError('当前环境不支持导入备份');
    });
  }

  /* 伪装 */
  if (els.disguiseChips) {
    Array.prototype.forEach.call(els.disguiseChips.querySelectorAll('.chip'), function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.dataset.disguise || 'normal';
        state.settings.disguise = mode;
        saveSettings();
        try {
          if (window.Android && window.Android.setDisguise) window.Android.setDisguise(mode);
        } catch (e) { /* ignore */ }
        renderPrivacyPage();
        var labels = { normal: '正常', calculator: '计算器', browser: '浏览器', video: '视频播放器' };
        showToast('桌面外观已切换为「' + (labels[mode] || '正常') + '」，部分桌面需稍等刷新');
      });
    });
  }

  if (els.balanceRefresh) els.balanceRefresh.addEventListener('click', refreshBalance);
  if (els.checkUpdateBtn) els.checkUpdateBtn.addEventListener('click', function () { requestUpdateCheck(true); });
  if (els.skyBack) els.skyBack.addEventListener('click', function () {
    closeSubPage(els.memorySkyPage);
    stopMemorySky();
  });
  if (els.skyAdd) els.skyAdd.addEventListener('click', function () {
    closeSubPage(els.memorySkyPage);
    stopMemorySky();
    openSubPage('memoryPage');
    setTimeout(function () {
      var input = document.querySelector('#memoryPage .memory-add input');
      if (input) input.focus();
    }, 260);
  });
  if (els.skySearch) {
    els.skySearch.addEventListener('input', function () {
      state.skyQuery = els.skySearch.value || '';
      buildSkyStars();
      if (els.skyCount) els.skyCount.textContent = String(skyFilteredMemories().length);
      renderSkyList();
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-sky-view]'), function (btn) {
    btn.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('[data-sky-view]'), function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      skyState.view = btn.dataset.skyView;
      if (els.skyList) els.skyList.hidden = skyState.view !== 'list';
    });
  });
  if (els.skyCanvas) {
    els.skyCanvas.addEventListener('click', function (event) {
      var rect = els.skyCanvas.getBoundingClientRect();
      var x = event.clientX - rect.left;
      var y = event.clientY - rect.top;
      var best = null;
      var bestDist = 26;
      skyState.stars.forEach(function (star) {
        var dx = star.x - x;
        var dy = star.y - y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < bestDist) { bestDist = dist; best = star; }
      });
      if (best) showSkyDetail(best.memory);
    });
  }
  if (els.skyDetailClose) els.skyDetailClose.addEventListener('click', hideSkyDetail);
  if (els.skyDetailDelete) els.skyDetailDelete.addEventListener('click', deleteSelectedSkyMemory);

  if (els.memoryEditCancel) els.memoryEditCancel.addEventListener('click', closeMemoryEditSheet);
  if (els.memoryEditBackdrop) els.memoryEditBackdrop.addEventListener('click', closeMemoryEditSheet);
  if (els.memoryEditSave) els.memoryEditSave.addEventListener('click', saveMemoryEdit);
  if (els.branchTreeClose) els.branchTreeClose.addEventListener('click', closeBranchTree);
  if (els.branchTreeBackdrop) els.branchTreeBackdrop.addEventListener('click', closeBranchTree);
  if (els.memoryGateBackdrop) els.memoryGateBackdrop.addEventListener('click', function () {
    if (els.memoryGateBackdrop) els.memoryGateBackdrop.classList.remove('open');
    if (els.memoryGateSheet) els.memoryGateSheet.classList.remove('open');
  });
  if (els.memoryMapClose) els.memoryMapClose.addEventListener('click', closeMemoryMap);
  if (els.memoryMapFrame) {
    els.memoryMapFrame.addEventListener('load', function () {
      memoryMapLoaded = true;
      if (els.memoryMapOverlay && !els.memoryMapOverlay.hidden) {
        var wait = Math.max(0, 700 - (Date.now() - memoryMapOpenedAt));
        if (memoryMapSplashTimer) clearTimeout(memoryMapSplashTimer);
        memoryMapSplashTimer = setTimeout(function () {
          memoryMapSplashTimer = 0;
          if (memoryMapPendingReveal) revealMemoryMap();
        }, wait);
      }
    });
  }
  if (els.memoryMapManage) {
    els.memoryMapManage.addEventListener('click', function () {
      closeMemoryMap();
      openSubPage('memoryPage');
    });
  }
  if (els.keepAliveBtn) els.keepAliveBtn.addEventListener('click', tryKeepAliveNow);
  if (els.batteryOptBtn) els.batteryOptBtn.addEventListener('click', function () {
    if (window.Android && window.Android.requestBatteryExemption) {
      try { window.Android.requestBatteryExemption(); } catch (e) { showError('无法打开电池优化设置'); }
    } else {
      showError('当前环境不支持');
    }
  });

  if (els.gestureSwitch) {
    els.gestureSwitch.addEventListener('click', function () {
      state.settings.gesturesEnabled = state.settings.gesturesEnabled === false;
      saveSettings();
      syncSettingUI();
      showToast(state.settings.gesturesEnabled ? '手势导航已开启' : '手势导航已关闭');
    });
  }
  if (els.preloadSwitch) {
    els.preloadSwitch.addEventListener('click', function () {
      state.settings.preloadStarMap = state.settings.preloadStarMap === false;
      saveSettings();
      syncSettingUI();
    });
  }
  if (els.gestureAnimSwitch) {
    els.gestureAnimSwitch.addEventListener('click', function () {
      state.settings.gestureAnimation = state.settings.gestureAnimation === false;
      saveSettings();
      applyDisplayMode();
      syncSettingUI();
      showToast(state.settings.gestureAnimation ? '手势动画已开启' : '手势动画已关闭');
    });
  }
  if (els.updateSwitch) {
    els.updateSwitch.addEventListener('click', function () {
      state.settings.autoUpdate = state.settings.autoUpdate === false;
      saveSettings();
      syncSettingUI();
    });
  }

  if (els.quoteClose) els.quoteClose.addEventListener('click', clearQuote);
  if (els.exportPdfBtn) els.exportPdfBtn.addEventListener('click', exportCurrentPdf);

  if (els.cameraClose) els.cameraClose.addEventListener('click', closeCamera);
  if (els.cameraShutter) els.cameraShutter.addEventListener('click', capturePhoto);
  if (els.cameraSystem) els.cameraSystem.addEventListener('click', function () {
    closeCamera();
    if (window.Android && window.Android.takePhoto) {
      try { window.Android.takePhoto(); } catch (e) { showError('无法打开系统相机'); }
    }
  });
  if (els.cameraSwitch) els.cameraSwitch.addEventListener('click', function () {
    cameraFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    startWebCamera();
  });

  if (els.confirmCancel) els.confirmCancel.addEventListener('click', closeCommandConfirm);
  if (els.confirmBackdrop) els.confirmBackdrop.addEventListener('click', closeCommandConfirm);
  if (els.confirmOk) {
    els.confirmOk.addEventListener('click', function () {
      var action = confirmAction;
      closeCommandConfirm();
      if (action) action();
    });
  }

  if (els.privateChatBtn) els.privateChatBtn.addEventListener('click', startPrivateChat);
  if (els.endPrivateBtn) els.endPrivateBtn.addEventListener('click', function () { endPrivateChat(true); });
  if (els.groupManageBtn) els.groupManageBtn.addEventListener('click', function () { openGroupSheet('manage'); });
  if (els.groupSheetClose) els.groupSheetClose.addEventListener('click', closeGroupSheet);
  if (els.groupBackdrop) els.groupBackdrop.addEventListener('click', closeGroupSheet);
  if (els.groupCreateBtn) els.groupCreateBtn.addEventListener('click', createGroupFromInput);
  if (els.groupNameInput) {
    els.groupNameInput.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        createGroupFromInput();
      }
    });
  }

  els.diagnoseEntry.addEventListener('click', openDiagnosePage);
  els.diagnoseBack.addEventListener('click', closeDiagnosePage);
  els.diagnoseCopy.addEventListener('click', function () {
    copyText(diagnosticsText());
    showToast('诊断信息已复制');
  });

  window.__onFontImported = function (json) {
    try {
      var data = JSON.parse(json || '{}');
      if (!data.url) throw new Error('缺少字体地址');
      state.settings.customFontUrl = data.url;
      state.settings.customFontName = data.name || '自定义字体';
      state.settings.font = 'custom';
      saveSettings();
      applyFont();
      syncSettingUI();
      showToast('字体已导入：' + state.settings.customFontName);
    } catch (e) {
      showError('字体导入失败');
    }
  };

  window.__onFontError = function (message) {
    showError(message || '字体导入失败');
  };

  window.__onFontCleared = function () {
    state.settings.customFontUrl = '';
    state.settings.customFontName = '';
    if (state.settings.font === 'custom') state.settings.font = 'system';
    saveSettings();
    var style = document.getElementById('customFontStyle');
    if (style) style.textContent = '';
    applyFont();
    syncSettingUI();
    showToast('已移除自定义字体');
  };

  if (els.importFontBtn) {
    els.importFontBtn.addEventListener('click', function () { openFontPicker(); });
  }
  if (els.clearFontBtn) {
    els.clearFontBtn.addEventListener('click', function () {
      if (!state.settings.customFontUrl) { showToast('还没有导入字体'); return; }
      if (window.Android && window.Android.clearFontFile) window.Android.clearFontFile();
    });
  }

  els.importPromptBtn.addEventListener('click', function () { openPromptPicker('normal'); });
  if (els.importPrivatePromptBtn) {
    els.importPrivatePromptBtn.addEventListener('click', function () { openPromptPicker('private'); });
  }
  if (els.clearPrivatePromptBtn) {
    els.clearPrivatePromptBtn.addEventListener('click', function () {
      state.settings.privatePrompt = '';
      saveSettings();
      syncSettingUI();
      showToast('已清空私密模式提示词');
    });
  }
  els.clearPromptBtn.addEventListener('click', function () {
    state.settings.systemPrompt = '';
    saveSettings();
    syncSettingUI();
    showToast('已清空自定义提示词');
  });

  els.shareEntry.addEventListener('click', openSharePage);
  els.shareBack.addEventListener('click', closeSharePage);
  els.shareImportBtn.addEventListener('click', function () {
    var text = (els.shareInput.value || '').trim();
    if (!text) { showError('先粘贴分享链接'); return; }
    if (!(window.Android && window.Android.importShare)) {
      showError('当前环境不支持从链接导入');
      return;
    }
    state.importBuffer = '';
    closeSharePage();
    showToast('正在拉取分享内容…');
    window.Android.importShare(text);
  });

  els.importEntry.addEventListener('click', openImportPicker);
  els.refreshModels.addEventListener('click', function () {
    fetchModels(true);
    setTimeout(function () { probeModels(true); }, 800);
    showToast('正在拉取模型列表…');
  });
  els.probeModels.addEventListener('click', function () {
    if (!state.settings.apiKey.trim()) { showError('先填 API Key'); return; }
    showToast('开始检测模型可用性…');
    probeModels(true);
  });

  els.aboutEntry.addEventListener('click', openAbout);
  els.aboutBack.addEventListener('click', function () { closeAbout(); });
  els.settingsSave.addEventListener('click', function () { closeSettings(true); });

  els.settingsBody.addEventListener('scroll', function () {
    els.settingsPage.classList.toggle('scrolled', els.settingsBody.scrollTop > 2);
  });

  // 从屏幕左缘右滑返回
  var pageTouch = null;
  els.settingsPage.addEventListener('touchstart', function (event) {
    if (event.touches.length !== 1) { pageTouch = null; return; }
    var touch = event.touches[0];
    pageTouch = { x: touch.clientX, y: touch.clientY, edge: touch.clientX < 36 };
  }, { passive: true });
  els.settingsPage.addEventListener('touchend', function (event) {
    if (!pageTouch || !pageTouch.edge) { pageTouch = null; return; }
    var touch = event.changedTouches[0];
    var dx = touch.clientX - pageTouch.x;
    var dy = Math.abs(touch.clientY - pageTouch.y);
    pageTouch = null;
    if (dx > 80 && dy < 70) closeSettings(true);
  }, { passive: true });

  var searchTimer = null;
  els.sessionSearch.addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderSessionList, 120);
  });

  els.messages.addEventListener('click', function (event) {
    var target = event.target;
    if (!target) return;

    var actionBtn = target.closest ? target.closest('[data-act]') : null;
    if (actionBtn) {
      handleMessageAction(actionBtn.dataset.act, parseInt(actionBtn.dataset.index, 10));
      return;
    }

    var link = target.closest ? target.closest('a') : null;
    if (link && link.href) {
      event.preventDefault();
      openExternal(link.href);
    }
  });

  els.messages.addEventListener('scroll', function () {
    var m = els.messages;
    state.autoScroll = (m.scrollHeight - m.scrollTop - m.clientHeight) < 96;
    updateScrollHint();
  }, { passive: true });

  els.scrollBottomBtn.addEventListener('click', function () {
    state.autoScroll = true;
    scrollToBottom(true, true);
  });

  els.menuBtn.addEventListener('click', openDrawer);
  els.drawerBackdrop.addEventListener('click', closeDrawer);
  els.newChatBtn.addEventListener('click', newChat);

  els.modelBtn.addEventListener('click', openModelSheet);
  els.modelBackdrop.addEventListener('click', closeModelSheet);
  els.customModelBtn.addEventListener('click', function () {
    closeModelSheet();
    openSettings();
  });

  els.errorClose.addEventListener('click', hideError);
  els.retryBtn.addEventListener('click', retry);

  if (els.languageChips) {
    Array.prototype.forEach.call(els.languageChips.querySelectorAll('.chip'), function (btn) {
      btn.addEventListener('click', function () {
        var value = btn.dataset.language || 'zh-CN';
        if (state.settings.language === value) return;
        state.settings.language = value;
        saveSettings();
        // 界面语言需要重建界面，直接重载最干净
        location.reload();
      });
    });
  }

  if (els.displayModeChips) {
    Array.prototype.forEach.call(els.displayModeChips.querySelectorAll('.chip'), function (btn) {
      btn.addEventListener('click', function () {
        state.settings.displayMode = btn.dataset.displayMode === 'simple' ? 'simple' : 'performance';
        saveSettings();
        applyDisplayMode();
        syncSettingUI();
        showToast(state.settings.displayMode === 'simple' ? '已切换到简洁模式' : '已切换到性能模式');
      });
    });
  }

  if (els.fontSizeChips) {
    Array.prototype.forEach.call(els.fontSizeChips.querySelectorAll('.chip'), function (btn) {
      btn.addEventListener('click', function () {
        state.settings.fontSize = btn.dataset.fontSize;
        saveSettings();
        applyFontSize();
        syncSettingUI();
      });
    });
  }

  if (els.accentChips) {
    Array.prototype.forEach.call(els.accentChips.querySelectorAll('.chip'), function (btn) {
      btn.addEventListener('click', function () {
        state.settings.accent = btn.dataset.accent;
        saveSettings();
        applyAccent();
        syncSettingUI();
      });
    });
  }

  setupEffortSlider();

  if (els.micBtn) els.micBtn.addEventListener('click', toggleMic);

  Array.prototype.forEach.call(els.fontChips.querySelectorAll('.chip'), function (btn) {
    btn.addEventListener('click', function () {
      state.settings.font = btn.dataset.fontMode;
      saveSettings();
      applyFont();
      syncSettingUI();
    });
  });

  Array.prototype.forEach.call(els.themeChips.querySelectorAll('.chip'), function (btn) {
    btn.addEventListener('click', function () {
      state.settings.theme = btn.dataset.themeMode;
      saveSettings();
      applyTheme();
    });
  });

  els.thinkSwitch.addEventListener('click', function () {
    state.settings.thinking = !state.settings.thinking;
    saveSettings();
    syncSettingUI();
  });

  /* ---------------- 启动 ---------------- */

  /* 悬浮输入区：动态给消息列表留出底部空间 */
  function syncComposerSpace() {
    var composer = document.querySelector('.composer');
    if (!composer) return;
    var rect = composer.getBoundingClientRect ? composer.getBoundingClientRect() : null;
    var height = rect && rect.height ? rect.height : (composer.offsetHeight || 0);
    if (height > 0) {
      document.documentElement.style.setProperty('--composer-space', Math.ceil(height + 28) + 'px');
    }
  }

  if (window.ResizeObserver) {
    try {
      var composerEl = document.querySelector('.composer');
      if (composerEl) new ResizeObserver(syncComposerSpace).observe(composerEl);
    } catch (e) { /* ignore */ }
  }
  window.addEventListener('resize', syncComposerSpace);

  var APP_VERSION = '4.3.1';
  if (els.aboutVersion) els.aboutVersion.textContent = 'v' + APP_VERSION;

  restoreApiKey();
  restoreLocalBackup();
  applyActiveProvider();
  window.addEventListener('yg:providers-changed', function () { applyActiveProvider(); });
  setupSettingsHub();
  buildSettingsCards();
  refreshBalance();
  // 启动后立即预加载，进入命图时基本不用等
  setTimeout(preloadMemoryMap, 250);

  (function scheduleUpdateCheck() {
    if (state.settings.autoUpdate === false) return;
    var last = 0;
    try { last = parseInt(localStorage.getItem('yg.lastUpdateCheck') || '0', 10) || 0; } catch (e) { last = 0; }
    if (Date.now() - last < 24 * 3600 * 1000) return;
    setTimeout(function () { requestUpdateCheck(false); }, 3500);
  })();
  updateCharacterEntry();
  updateMemoryEntry();
  refreshShellStatus();
  renderPrivacyPage();
  var onboarded = true;
  try { onboarded = !!(window.Android && window.Android.isOnboarded && window.Android.isOnboarded()); } catch (e) { onboarded = true; }
  if (!onboarded) openOnboarding();
  if (onboarded && hasAppLock()) showLockOverlay();

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      state.backgroundedAt = Date.now();
      return;
    }
    if (state.backgroundedAt && Date.now() - state.backgroundedAt > 120000 && hasAppLock()) {
      showLockOverlay();
    }
    state.backgroundedAt = 0;
  });
  setupDrawerGesture();
  setupPageSwipe(els.settingsPage, function () { closeSettings(true); });
  setupPageSwipe(els.aboutPage, function () { closeAbout(); });
  setupPageSwipe(els.sharePage, function () { closeSharePage(); });
  setupPageSwipe(els.diagnosePage, function () { closeDiagnosePage(); });

  applyTheme();
  applyFont();
  applyAccent();
  applyDisplayMode();
  applyFontSize();
  try {
    if (window.Android && window.Android.setDisguise) {
      window.Android.setDisguise(state.settings.disguise || 'normal');
    }
  } catch (e) { /* ignore */ }
  autosize();
  updateSendButton();
  hideError();
  syncComposerSpace();
  renderAttachments();
  renderModelSheet();
  renderEffortChips();
  syncModelTools();

  if (state.currentId && !currentSession()) state.currentId = null;
  if (!state.currentId && state.sessions.length) {
    var latest = state.sessions.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; })[0];
    state.currentId = latest ? latest.id : null;
  }
  renderCurrent();
  renderSessionList();
  updateContextBar();
  setTimeout(function () { fetchModels(false); }, 600);

  (function buildBootSky() {
    var sky = $('bootSky');
    if (!sky) return;
    var dark = document.documentElement.dataset.theme === 'dark';
    if (!dark) return;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 90; i++) {
      var star = document.createElement('span');
      star.className = 'boot-star';
      var size = Math.random() < 0.1 ? 3 : (Math.random() < 0.45 ? 2 : 1.4);
      star.style.left = (Math.random() * 100).toFixed(2) + '%';
      star.style.top = (Math.random() * 100).toFixed(2) + '%';
      star.style.width = size + 'px';
      star.style.height = size + 'px';
      star.style.setProperty('--tw', (1.6 + Math.random() * 2.6).toFixed(2) + 's');
      star.style.setProperty('--td', (Math.random() * 2.4).toFixed(2) + 's');
      star.style.opacity = (0.25 + Math.random() * 0.7).toFixed(2);
      frag.appendChild(star);
    }
    sky.appendChild(frag);
  })();

  (function buildBootDust() {
    var dust = $('bootDust');
    if (!dust) return;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 16; i++) {
      var particle = document.createElement('span');
      var size = Math.random() < 0.3 ? 4 : (Math.random() < 0.6 ? 3 : 2);
      particle.style.left = (Math.random() * 100).toFixed(2) + '%';
      particle.style.width = size + 'px';
      particle.style.height = size + 'px';
      particle.style.setProperty('--dur', (5 + Math.random() * 4).toFixed(2) + 's');
      particle.style.setProperty('--delay', (-Math.random() * 6).toFixed(2) + 's');
      particle.style.setProperty('--drift', ((Math.random() * 2 - 1) * 40).toFixed(0) + 'px');
      frag.appendChild(particle);
    }
    dust.appendChild(frag);
  })();

  (function dismissBoot() {
    var boot = $('boot');
    if (!boot) return;
    var shownAt = performance.now();
    // 启动动画约 3 秒：北斗连线 + 标题 + 进度条走完再淡出
    var MIN_VISIBLE = 2950;

    function done() {
      var wait = Math.max(0, MIN_VISIBLE - (performance.now() - shownAt));
      setTimeout(function () {
        boot.classList.add('done');
        setTimeout(function () { boot.remove(); }, 520);
      }, wait);
    }

    if (document.readyState === 'complete') {
      requestAnimationFrame(done);
    } else {
      window.addEventListener('load', function () { requestAnimationFrame(done); });
    }
  })();
})();
