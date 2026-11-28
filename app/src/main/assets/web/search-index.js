/* ===========================================================
   神羽·瑶光 —— 全库搜索索引模块（内存倒排，不依赖 IndexedDB）
   暴露 window.YGSearch = { rebuild, search, ready, stats, renderResults }
   - 中文按 2-gram 切分，英文 / 数字按单词切分
   - 索引「会话标题 + 消息正文 + 思考内容」
   - 纯前端内存索引；不写 IndexedDB、不发网络请求、不依赖 app.js
   - 结果 messageIndex 为 -1 表示命中会话标题（跳会话顶部即可）
   =========================================================== */

(function () {
  'use strict';

  if (window.YGSearch && typeof window.YGSearch.search === 'function') return;

  var STORE_SESSIONS = 'yg.sessions';
  var DEFAULT_LIMIT = 30;
  var MAX_LIMIT = 100;
  var SNIPPET_BEFORE = 34;
  var SNIPPET_AFTER = 60;

  /* 英文 / 数字单词（连续字母数字），以及中日韩连续字串 */
  var TOKEN_SOURCE = '[a-z0-9]+|[\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff\\u3040-\\u30ff\\u3005\\u3007]+';

  var state = {
    built: false,
    building: null,
    builtAt: 0,
    sessionCount: 0,
    docCount: 0,
    tokenCount: 0,
    docs: [],
    postings: {}
  };

  /* ---------------- 基础工具 ---------------- */

  function isCjkCode(code) {
    return (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0x3040 && code <= 0x30ff) ||
      code === 0x3005 || code === 0x3007;
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function escapeRegExp(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function toLower(text) {
    return String(text == null ? '' : text).toLowerCase();
  }

  function loadSessionsFromStorage() {
    try {
      var list = JSON.parse(localStorage.getItem(STORE_SESSIONS) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  /* ---------------- 索引构建 ---------------- */

  function resetIndex() {
    state.docs = [];
    state.postings = {};
    state.built = false;
    state.builtAt = 0;
    state.sessionCount = 0;
    state.docCount = 0;
    state.tokenCount = 0;
  }

  function addToken(token, docId) {
    var posting = state.postings[token];
    if (!posting) {
      posting = { df: 0, docs: {} };
      state.postings[token] = posting;
    }
    var tf = posting.docs[docId];
    if (tf == null) {
      posting.docs[docId] = 1;
      posting.df += 1;
    } else {
      posting.docs[docId] = tf + 1;
    }
  }

  /** 中文按 2-gram、英文按单词写入倒排表 */
  function indexText(text, docId) {
    var str = toLower(text);
    if (!str) return;
    var re = new RegExp(TOKEN_SOURCE, 'g');
    var match;
    while ((match = re.exec(str)) !== null) {
      var run = match[0];
      if (isCjkCode(run.charCodeAt(0))) {
        if (run.length === 1) {
          addToken(run, docId);
        } else {
          for (var i = 0; i < run.length - 1; i++) {
            addToken(run.substr(i, 2), docId);
          }
        }
      } else if (run.length >= 2) {
        addToken(run, docId);
      }
    }
  }

  function buildIndex(sessions) {
    resetIndex();
    var list = Array.isArray(sessions) ? sessions : [];

    list.forEach(function (session) {
      if (!session || typeof session !== 'object') return;
      var title = session.title == null ? '' : String(session.title);
      var messages = Array.isArray(session.messages) ? session.messages : [];
      var ts = session.updatedAt || session.createdAt || 0;

      // 标题单独成文档：命中时 messageIndex = -1，跳会话顶部
      var titleDocId = state.docs.length;
      state.docs.push({
        sessionId: session.id,
        messageIndex: -1,
        role: 'title',
        ts: ts,
        title: title,
        text: title,
        isTitle: true
      });
      indexText(title, titleDocId);

      messages.forEach(function (message, index) {
        if (!message || typeof message !== 'object') return;
        var content = message.content == null ? '' : String(message.content);
        var reasoning = message.reasoning == null ? '' : String(message.reasoning);
        var text = reasoning ? (content + '\n' + reasoning) : content;
        if (!text.trim()) return;

        var docId = state.docs.length;
        state.docs.push({
          sessionId: session.id,
          messageIndex: index,
          role: message.role === 'user' ? 'user' : 'assistant',
          ts: message.ts || 0,
          title: title,
          text: text,
          isTitle: false
        });
        indexText(text, docId);
      });
    });

    state.sessionCount = list.length;
    state.docCount = state.docs.length;
    state.tokenCount = Object.keys(state.postings).length;
    state.builtAt = Date.now();
    state.built = true;

    return {
      sessions: state.sessionCount,
      docs: state.docCount,
      tokens: state.tokenCount,
      builtAt: state.builtAt
    };
  }

  function rebuild(sessions) {
    var list = Array.isArray(sessions) ? sessions : loadSessionsFromStorage();
    var failed = false;
    var summary;
    try {
      summary = buildIndex(list);
    } catch (e) {
      resetIndex();
      failed = true;
      summary = { sessions: 0, docs: 0, tokens: 0, builtAt: 0, error: e && e.message ? e.message : String(e) };
    }
    state.building = Promise.resolve(summary).then(function (value) {
      // 构建失败时清空 building 标记，下一次 ready()/search() 可以重试
      if (failed) state.building = null;
      return value;
    });
    return state.building;
  }

  function ready() {
    if (state.built) return Promise.resolve(true);
    var pending = state.building || rebuild();
    return pending.then(function () {
      if (state.built) return true;
      return rebuild().then(function () { return state.built; });
    });
  }

  function stats() {
    return {
      built: state.built,
      building: !!state.building && !state.built,
      sessions: state.sessionCount,
      docs: state.docCount,
      tokens: state.tokenCount,
      builtAt: state.builtAt
    };
  }

  /* ---------------- 查询解析 ---------------- */

  function addTerm(bucket, seen, value) {
    if (!value || seen[value]) return;
    seen[value] = true;
    bucket.push(value);
  }

  function addNeedle(bucket, seen, value) {
    if (!value || seen[value]) return;
    seen[value] = true;
    bucket.push(value);
  }

  function parseQuery(query) {
    var raw = String(query == null ? '' : query).trim();
    if (!raw) return null;
    var normalized = raw.toLowerCase().replace(/\s+/g, ' ');

    var terms = [];
    var seenTerms = {};
    var needles = [];
    var seenNeedles = {};
    var hasCjk = false;
    var re = new RegExp(TOKEN_SOURCE, 'g');
    var match;

    while ((match = re.exec(normalized)) !== null) {
      var run = match[0];
      if (isCjkCode(run.charCodeAt(0))) {
        hasCjk = true;
        if (run.length === 1) {
          addNeedle(needles, seenNeedles, run);
        } else {
          for (var i = 0; i < run.length - 1; i++) {
            addTerm(terms, seenTerms, run.substr(i, 2));
          }
        }
      } else if (run.length >= 2) {
        addTerm(terms, seenTerms, run);
      } else {
        addNeedle(needles, seenNeedles, run);
      }
    }

    if (!terms.length && !needles.length) return null;
    return { raw: raw, normalized: normalized, terms: terms, needles: needles, hasCjk: hasCjk };
  }

  /* ---------------- 评分与摘要 ---------------- */

  function bump(scores, docId, amount, matched) {
    var slot = scores[docId];
    if (!slot) slot = scores[docId] = { score: 0, matched: 0 };
    slot.score += amount;
    if (matched) slot.matched += 1;
  }

  function lengthFactor(doc) {
    var len = doc.text ? doc.text.length : 0;
    return 1 / (1 + 0.28 * Math.log(1 + len / 520));
  }

  function findSnippetPos(lower, parsed) {
    var pos = -1;
    if (parsed.normalized) pos = lower.indexOf(parsed.normalized);
    if (pos < 0) {
      for (var i = 0; i < parsed.terms.length; i++) {
        pos = lower.indexOf(parsed.terms[i]);
        if (pos >= 0) return pos;
      }
    }
    if (pos < 0) {
      for (var j = 0; j < parsed.needles.length; j++) {
        pos = lower.indexOf(parsed.needles[j]);
        if (pos >= 0) return pos;
      }
    }
    return pos;
  }

  function makeSnippet(doc, parsed) {
    var flat = String(doc.text || '').replace(/\s+/g, ' ').trim();
    if (!flat) return '';
    if (doc.isTitle) return flat;

    var lower = flat.toLowerCase();
    var pos = findSnippetPos(lower, parsed);
    if (pos < 0) pos = 0;

    var focus = parsed.normalized.length || 8;
    var start = Math.max(0, pos - SNIPPET_BEFORE);
    var end = Math.min(flat.length, pos + focus + SNIPPET_AFTER);

    // 尽量不把英文单词从中间切断
    if (start > 0) {
      var space = flat.indexOf(' ', start);
      if (space >= 0 && space < pos) start = space + 1;
    }
    if (end < flat.length) {
      var spaceEnd = flat.lastIndexOf(' ', end);
      if (spaceEnd > pos + focus) end = spaceEnd;
    }

    return (start > 0 ? '…' : '') + flat.slice(start, end).trim() + (end < flat.length ? '…' : '');
  }

  /* ---------------- 搜索 ---------------- */

  function normalizeLimit(value) {
    var limit = parseInt(value, 10);
    if (!limit || limit < 1) return DEFAULT_LIMIT;
    return Math.min(limit, MAX_LIMIT);
  }

  function search(query, options) {
    var parsed = parseQuery(query);
    if (!parsed) return Promise.resolve([]);

    options = options || {};
    var limit = normalizeLimit(options.limit);
    var onlySession = options.sessionId ? String(options.sessionId) : '';

    return ready().then(function () {
      if (!state.built) return [];

      var scores = {};
      var totalDocs = state.docs.length;
      var idfCache = {};
      var totalTerms = parsed.terms.length + parsed.needles.length;

      // 1) 倒排表打分（idf * 词频权重）
      parsed.terms.forEach(function (term) {
        var posting = state.postings[term];
        if (!posting || !posting.df) return;
        var idf = Math.log(1 + totalDocs / Math.max(1, posting.df));
        idfCache[term] = idf;
        Object.keys(posting.docs).forEach(function (key) {
          var tf = posting.docs[key];
          bump(scores, Number(key), idf * (1 + Math.log(tf)), 1);
        });
      });

      // 2) 单字 / 短语兜底：单字查询或完整短语命中额外加分
      var needleHits = {};
      state.docs.forEach(function (doc, docId) {
        var lower = toLower(doc.text);
        if (!lower) return;

        if (parsed.normalized.length >= 2 && lower.indexOf(parsed.normalized) >= 0) {
          bump(scores, docId, 2.5 + Math.min(6, parsed.normalized.length * 0.25), 1);
        }

        parsed.needles.forEach(function (needle) {
          if (!needle || lower.indexOf(needle) < 0) return;
          if (!needleHits[needle]) needleHits[needle] = [];
          needleHits[needle].push(docId);
        });
      });

      Object.keys(needleHits).forEach(function (needle) {
        var hits = needleHits[needle];
        var idf = Math.log(1 + totalDocs / Math.max(1, hits.length));
        hits.forEach(function (docId) {
          bump(scores, docId, idf, 1);
        });
      });

      // 3) 汇总：覆盖度 + 长度归一 + 标题小幅加成
      var candidates = [];
      Object.keys(scores).forEach(function (key) {
        var docId = Number(key);
        var doc = state.docs[docId];
        if (!doc) return;
        if (onlySession && String(doc.sessionId) !== onlySession) return;
        var slot = scores[docId];
        var coverage = totalTerms ? Math.min(1, slot.matched / totalTerms) : 1;
        var score = slot.score * (0.55 + 0.45 * coverage) * lengthFactor(doc);
        if (doc.isTitle) score *= 1.15;
        if (!(score > 0)) return;
        candidates.push({ docId: docId, score: score });
      });

      candidates.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        var docA = state.docs[a.docId];
        var docB = state.docs[b.docId];
        return (docB.ts || 0) - (docA.ts || 0);
      });

      // 同一会话已有消息命中时，去掉多余的标题命中，避免重复
      var sessionsWithMessage = {};
      candidates.forEach(function (item) {
        var doc = state.docs[item.docId];
        if (doc && doc.messageIndex >= 0) sessionsWithMessage[doc.sessionId] = true;
      });

      var results = [];
      for (var i = 0; i < candidates.length && results.length < limit; i++) {
        var candidate = candidates[i];
        var doc = state.docs[candidate.docId];
        if (!doc) continue;
        if (doc.isTitle && sessionsWithMessage[doc.sessionId]) continue;
        results.push({
          sessionId: doc.sessionId,
          messageIndex: doc.messageIndex,
          snippet: makeSnippet(doc, parsed),
          score: Math.round(candidate.score * 100) / 100,
          title: doc.title || '',
          role: doc.role,
          ts: doc.ts || 0
        });
      }
      return results;
    });
  }

  /* ---------------- 可选：结果列表渲染 ---------------- */

  function resolveContainer(container) {
    if (!container) return null;
    if (typeof container === 'string') {
      try { return document.querySelector(container); } catch (e) { return null; }
    }
    if (container.nodeType === 1) return container;
    return null;
  }

  function highlightInto(host, text, query) {
    var parsed = parseQuery(query);
    var terms = [];
    var seen = {};
    if (parsed) {
      parsed.needles.concat(parsed.terms).forEach(function (term) {
        if (!term || seen[term]) return;
        seen[term] = true;
        terms.push(term);
      });
    }
    if (!terms.length) {
      host.textContent = text;
      return;
    }
    terms.sort(function (a, b) { return b.length - a.length; });
    var regex = new RegExp('(' + terms.map(escapeRegExp).join('|') + ')', 'gi');
    var parts = String(text).split(regex);
    parts.forEach(function (part, index) {
      if (!part) return;
      if (index % 2 === 1) {
        var mark = document.createElement('mark');
        mark.className = 'yg-sr-hl';
        mark.textContent = part;
        host.appendChild(mark);
      } else {
        host.appendChild(document.createTextNode(part));
      }
    });
  }

  /**
   * 把搜索结果渲染成列表（可选辅助，不调用也不影响搜索 API）。
   * @param {Element|string} container
   * @param {Array} results search() 的返回值
   * @param {{query?: string, onOpen?: function(Object, number)}} options
   */
  function renderResults(container, results, options) {
    var host = resolveContainer(container);
    if (!host) return null;
    options = options || {};
    var query = options.query || '';
    var list = Array.isArray(results) ? results : [];

    host.innerHTML = '';
    var root = document.createElement('div');
    root.className = 'yg-search-results';

    if (!list.length) {
      var empty = document.createElement('div');
      empty.className = 'yg-search-empty';
      empty.textContent = query ? ('没有找到与「' + query + '」相关的内容') : '输入关键词开始搜索';
      root.appendChild(empty);
      host.appendChild(root);
      return root;
    }

    list.forEach(function (result, index) {
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'yg-sr-item';
      item.dataset.index = String(result.messageIndex);
      item.dataset.sessionId = result.sessionId || '';

      var head = document.createElement('span');
      head.className = 'yg-sr-head';

      var title = document.createElement('span');
      title.className = 'yg-sr-title';
      title.textContent = result.title || '未命名对话';
      head.appendChild(title);

      var role = document.createElement('span');
      role.className = 'yg-sr-role';
      role.textContent = result.messageIndex < 0 ? '标题' : (result.role === 'user' ? '你' : 'AI');
      head.appendChild(role);

      var snippet = document.createElement('span');
      snippet.className = 'yg-sr-snippet';
      highlightInto(snippet, result.snippet || '', query);

      item.appendChild(head);
      item.appendChild(snippet);
      item.addEventListener('click', function () {
        if (typeof options.onOpen === 'function') options.onOpen(result, index);
      });
      root.appendChild(item);
    });

    host.appendChild(root);
    return root;
  }

  /* ---------------- 导出 ---------------- */

  window.YGSearch = {
    rebuild: rebuild,
    search: search,
    ready: ready,
    stats: stats,
    renderResults: renderResults
  };
})();
