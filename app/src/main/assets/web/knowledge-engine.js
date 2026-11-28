/* ===========================================================
   神羽·瑶光 —— 本地知识库增强引擎
   暴露 window.KnowledgeEngine：
     chunk(text, fileName)         按 Markdown 标题分段，段内再按约 600 字切块
     score(chunks, query, options?) BM25 + 中文 2-gram 关键词打分
     buildBlock(hits, fileName)    生成带「来源：文件名 · 标题」引用的注入块
     prepareText(text, fileName)   按扩展名把 txt/md/json/html/csv 转成纯文本
     renderHits(container, hits)   可选：渲染检索结果预览（配合 knowledge-engine.css）
   支持 .txt / .md / .markdown / .json / .html / .htm / .csv；不做 PDF。
   不依赖 app.js 内部变量，不发起任何网络请求，不修改现有文件。
   =========================================================== */

(function () {
  'use strict';

  if (window.KnowledgeEngine && typeof window.KnowledgeEngine.chunk === 'function') return;

  var VERSION = '1.0.0';

  var CHUNK_SIZE = 600;          // 目标切块长度（字）
  var CHUNK_OVERLAP = 80;        // 超长段落硬切时的重叠字数
  var MIN_CHUNK = 20;            // 小于该长度的碎片并入上一块
  var MAX_CHUNKS = 400;          // 单文件最多切块数
  var MAX_FLATTEN_ITEMS = 8000;  // JSON 展开条目上限
  var MAX_SECTION_HEADING = 100; // 标题面包屑最大长度

  var MAX_HITS = 3;              // buildBlock 最多注入的片段数
  var MAX_BLOCK_CHARS = 2000;    // buildBlock 总长度上限（含标题）
  var MAX_SNIPPET_CHARS = 700;   // 单片段长度上限

  var SUPPORTED_EXTENSIONS = ['txt', 'md', 'markdown', 'json', 'html', 'htm', 'csv'];

  var CJK_RUN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+/g;
  var EN_STOP_WORDS = {
    the: 1, a: 1, an: 1, and: 1, or: 1, of: 1, to: 1, in: 1, on: 1, at: 1,
    for: 1, from: 1, by: 1, with: 1, is: 1, are: 1, was: 1, were: 1, be: 1,
    this: 1, that: 1, these: 1, those: 1, it: 1, its: 1, as: 1,
    what: 1, how: 1, why: 1, when: 1, which: 1, who: 1,
    i: 1, you: 1, we: 1, they: 1, he: 1, she: 1, me: 1, my: 1, your: 1
  };

  /* ---------------- 基础工具 ---------------- */

  function normalizeText(text) {
    return String(text == null ? '' : text)
      .replace(/\r\n?/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function normalizeLine(text) {
    return String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  }

  function extOf(fileName) {
    var name = String(fileName == null ? '' : fileName).split(/[\\/]/).pop() || '';
    var dot = name.lastIndexOf('.');
    if (dot <= 0 || dot === name.length - 1) return '';
    return name.slice(dot + 1).toLowerCase();
  }

  function isSupported(fileName) {
    return SUPPORTED_EXTENSIONS.indexOf(extOf(fileName)) >= 0;
  }

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function truncateText(text, limit) {
    var value = String(text == null ? '' : text);
    if (value.length <= limit) return value;
    return value.slice(0, Math.max(0, limit - 1)) + '…';
  }

  /* ---------------- 按格式预处理 ---------------- */

  function decodeEntities(text) {
    var value = String(text == null ? '' : text);
    var named = {
      amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
      middot: '·', mdash: '—', ndash: '–', hellip: '…',
      ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’'
    };
    value = value.replace(/&([a-zA-Z]+);/g, function (match, name) {
      var key = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(named, key) ? named[key] : match;
    });
    value = value.replace(/&#(\d+);/g, function (match, code) {
      var num = parseInt(code, 10);
      return num >= 0 && num <= 0xffff ? String.fromCharCode(num) : match;
    });
    value = value.replace(/&#x([0-9a-fA-F]+);/g, function (match, code) {
      var num = parseInt(code, 16);
      return num >= 0 && num <= 0xffff ? String.fromCharCode(num) : match;
    });
    return value;
  }

  function stripTags(text) {
    return decodeEntities(String(text == null ? '' : text).replace(/<[^>]*>/g, ' '));
  }

  function htmlToMarkdown(html) {
    var value = String(html == null ? '' : html);
    value = value.replace(/<!--[\s\S]*?-->/g, ' ');
    value = value.replace(/<(script|style|noscript|template|svg)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    value = value.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, function (match, level, inner) {
      var marks = new Array(parseInt(level, 10) + 1).join('#');
      return '\n\n' + marks + ' ' + stripTags(inner) + '\n\n';
    });
    value = value.replace(/<img[^>]*alt\s*=\s*"([^"]*)"[^>]*>/gi, ' $1 ');
    value = value.replace(/<br\s*\/?>/gi, '\n');
    value = value.replace(/<li[^>]*>/gi, '\n- ');
    value = value.replace(/<\/(p|div|section|article|main|li|tr|blockquote|pre|table|ul|ol|dl|dd|dt|h[1-6])>/gi, '\n');
    value = value.replace(/<(td|th)[^>]*>/gi, ' ');
    value = value.replace(/<[^>]+>/g, ' ');
    value = decodeEntities(value);
    return normalizeText(value);
  }

  function flattenJson(value, path, out, depth) {
    if (out.length >= MAX_FLATTEN_ITEMS || depth > 20) return;
    if (value == null) return;
    if (typeof value === 'string') {
      var text = value.trim();
      if (text) out.push(path ? path + '：' + text : text);
      return;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      out.push(path ? path + '：' + String(value) : String(value));
      return;
    }
    if (Array.isArray(value)) {
      for (var i = 0; i < value.length && out.length < MAX_FLATTEN_ITEMS; i++) {
        flattenJson(value[i], path ? path + '[' + i + ']' : '[' + i + ']', out, depth + 1);
      }
      return;
    }
    if (typeof value === 'object') {
      var keys = Object.keys(value);
      for (var j = 0; j < keys.length && out.length < MAX_FLATTEN_ITEMS; j++) {
        var key = keys[j];
        flattenJson(value[key], path ? path + '.' + key : key, out, depth + 1);
      }
    }
  }

  function jsonToText(text) {
    var raw = String(text == null ? '' : text);
    try {
      var out = [];
      flattenJson(JSON.parse(raw), '', out, 0);
      return out.length ? normalizeText(out.join('\n')) : normalizeText(raw);
    } catch (e) {
      return normalizeText(raw);
    }
  }

  function parseCsv(text) {
    var value = String(text == null ? '' : text);
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var i;

    for (i = 0; i < value.length; i++) {
      var ch = value.charAt(i);
      if (inQuotes) {
        if (ch === '"') {
          if (value.charAt(i + 1) === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else if (ch !== '\r') {
        field += ch;
      }
    }
    if (field.length || row.length) {
      row.push(field);
      rows.push(row);
    }

    return rows.map(function (cells) {
      return cells.map(function (cell) { return normalizeLine(cell); });
    }).filter(function (cells) {
      return cells.some(function (cell) { return cell.length > 0; });
    });
  }

  function looksLikeHeader(cells) {
    return cells.length > 1 && cells.every(function (cell) {
      return cell && !/^[-+\d.,%() 年月日\/:]+$/.test(cell);
    });
  }

  function csvToText(text) {
    var rows = parseCsv(text);
    if (!rows.length) return '';
    if (rows.length === 1) {
      return normalizeText(rows[0].join(' · '));
    }

    var header = rows[0];
    var hasHeader = looksLikeHeader(header);
    var body = hasHeader ? rows.slice(1) : rows;
    var lines = body.map(function (cells) {
      if (!hasHeader) return cells.join(' · ');
      return cells.map(function (cell, index) {
        var key = header[index] || ('列' + (index + 1));
        return cell ? key + '：' + cell : '';
      }).filter(function (cell) { return cell.length > 0; }).join('；');
    }).filter(function (line) { return line.length > 0; });

    return normalizeText(lines.join('\n'));
  }

  /**
   * 按扩展名把原始文件内容转成纯文本。
   * @param {string} text 文件原始文本
   * @param {string} fileName 文件名（用于判断格式）
   * @returns {string}
   */
  function prepareText(text, fileName) {
    var ext = extOf(fileName);
    if (ext === 'json') return jsonToText(text);
    if (ext === 'html' || ext === 'htm') return htmlToMarkdown(text);
    if (ext === 'csv') return csvToText(text);
    return normalizeText(text);
  }

  /* ---------------- 切块 ---------------- */

  function pushChunk(text, heading, out) {
    if (out.length >= MAX_CHUNKS) return false;
    var value = String(text == null ? '' : text).trim();
    if (!value) return false;
    out.push({
      text: value,
      heading: heading || '',
      index: out.length
    });
    return true;
  }

  function splitSentences(text) {
    var matched = String(text == null ? '' : text).match(/[^。！？!?；;\n]+[。！？!?；;]?/g);
    if (!matched) return [String(text == null ? '' : text)];
    return matched.map(function (sentence) { return sentence.trim(); })
      .filter(function (sentence) { return sentence.length > 0; });
  }

  function hardSplit(text, heading, out) {
    var value = String(text == null ? '' : text);
    var step = CHUNK_SIZE - CHUNK_OVERLAP;
    for (var start = 0; start < value.length && out.length < MAX_CHUNKS; start += step) {
      var piece = value.slice(start, start + CHUNK_SIZE).trim();
      if (piece.length >= MIN_CHUNK) pushChunk(piece, heading, out);
    }
  }

  function emitSection(text, heading, out) {
    if (!text || out.length >= MAX_CHUNKS) return;

    var buffer = '';

    function flush() {
      var value = buffer.trim();
      buffer = '';
      if (!value) return;
      if (value.length < MIN_CHUNK) {
        var previous = out[out.length - 1];
        if (previous && previous.heading === (heading || '') &&
            previous.text.length + 1 + value.length <= CHUNK_SIZE) {
          previous.text = previous.text + '\n' + value;
          return;
        }
        /* 带标题的独立小节即使很短也保留，避免短章节被丢掉 */
        if (heading && value.length >= 2) pushChunk(value, heading, out);
        return;
      }
      pushChunk(value, heading, out);
    }

    function appendUnit(unit) {
      var value = String(unit == null ? '' : unit).trim();
      if (!value) return;
      if (value.length > CHUNK_SIZE) {
        flush();
        hardSplit(value, heading, out);
        return;
      }
      if (buffer && buffer.length + value.length + 1 > CHUNK_SIZE) flush();
      buffer = buffer ? buffer + '\n' + value : value;
    }

    var paragraphs = String(text).split(/\n{2,}/);
    for (var i = 0; i < paragraphs.length && out.length < MAX_CHUNKS; i++) {
      var paragraph = paragraphs[i].trim();
      if (!paragraph) continue;

      if (paragraph.length <= CHUNK_SIZE) {
        appendUnit(paragraph);
        continue;
      }

      var lines = paragraph.split('\n');
      for (var j = 0; j < lines.length && out.length < MAX_CHUNKS; j++) {
        var line = lines[j].trim();
        if (!line) continue;
        if (line.length > CHUNK_SIZE) {
          splitSentences(line).forEach(function (sentence) {
            if (out.length < MAX_CHUNKS) appendUnit(sentence);
          });
        } else {
          appendUnit(line);
        }
      }
    }
    flush();
  }

  function chunkMarkdown(text, out) {
    var lines = String(text == null ? '' : text).split('\n');
    var stack = [];
    var heading = '';
    var bufferLines = [];
    var inFence = false;

    function flushSection() {
      var content = bufferLines.join('\n').trim();
      bufferLines = [];
      if (content) emitSection(content, heading, out);
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];

      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        bufferLines.push(line);
        continue;
      }

      var match = inFence ? null : /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
      if (match) {
        flushSection();
        var level = match[1].length;
        var title = normalizeLine(match[2]);
        while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
        stack.push({ level: level, title: title });
        heading = truncateText(stack.map(function (item) { return item.title; }).join(' › '), MAX_SECTION_HEADING);
        continue;
      }

      bufferLines.push(line);
    }
    flushSection();
  }

  function chunkPlain(text, heading, out) {
    emitSection(text, heading || '', out);
  }

  /**
   * 切分文件文本为知识片段。
   * @param {string} text 原始文本（任意支持格式）
   * @param {string} fileName 文件名，用于判断格式与标题层级
   * @returns {Array<{text:string, heading:string, index:number}>}
   */
  function chunk(text, fileName) {
    var name = String(fileName == null ? '' : fileName);
    var clean = prepareText(text, name);
    if (!clean) return [];

    var ext = extOf(name);
    var out = [];

    if (ext === 'md' || ext === 'markdown' || ext === 'html' || ext === 'htm') {
      chunkMarkdown(clean, out);
    } else if (!ext && /^#{1,6}[ \t]+\S/m.test(clean)) {
      chunkMarkdown(clean, out);
    } else {
      chunkPlain(clean, '', out);
    }

    /* 极短文件 / 只有标题没有正文时兜底，至少保留一段，避免导入后“内容为空” */
    if (!out.length && clean.trim()) {
      pushChunk(truncateText(clean.trim(), CHUNK_SIZE), '', out);
    }

    return out;
  }

  /* ---------------- 检索打分 ---------------- */

  function tokenize(text) {
    var value = String(text == null ? '' : text).toLowerCase();
    var tokens = [];

    var words = value.match(/[a-z0-9][a-z0-9_+#.-]*/g);
    if (words) {
      for (var i = 0; i < words.length; i++) {
        var word = words[i].replace(/[.\-]+$/, '');
        if (word.length >= 2 && !EN_STOP_WORDS[word]) tokens.push(word);
      }
    }

    var runs = value.match(CJK_RUN);
    if (runs) {
      for (var j = 0; j < runs.length; j++) {
        var run = runs[j];
        if (run.length === 1) {
          tokens.push(run);
          continue;
        }
        for (var k = 0; k + 1 < run.length; k++) {
          tokens.push(run.slice(k, k + 2));
        }
      }
    }

    return tokens;
  }

  function uniqueTokens(text) {
    var tokens = tokenize(text);
    var seen = {};
    var result = [];
    for (var i = 0; i < tokens.length; i++) {
      var token = tokens[i];
      if (seen[token]) continue;
      seen[token] = true;
      result.push(token);
    }
    return result;
  }

  function buildDoc(text, heading) {
    var headingText = heading || '';
    var tokens = tokenize(String(text || '') + '\n' + headingText + '\n' + headingText);
    var tf = {};
    for (var i = 0; i < tokens.length; i++) {
      tf[tokens[i]] = (tf[tokens[i]] || 0) + 1;
    }
    return { tf: tf, length: tokens.length };
  }

  function roundScore(value) {
    return Math.round(value * 10000) / 10000;
  }

  /**
   * 用 BM25 + 关键词对片段打分。中文按 2-gram，英文按单词（带停用词过滤），
   * 标题参与打分并做 2 倍加权；查询短语原样命中会额外加分。
   * @param {Array<{text:string,heading?:string,index?:number}>} chunks
   * @param {string} query 用户问题
   * @param {Object} [options] { limit?:number, minScore?:number }
   * @returns {Array<Object>} 按分数降序的命中片段（含 score / matched），无命中返回 []
   */
  function score(chunks, query, options) {
    options = options || {};
    if (!Array.isArray(chunks) || !chunks.length) return [];

    var terms = uniqueTokens(query);
    if (!terms.length) return [];

    var hits = [];
    var docs = [];
    var i;

    for (i = 0; i < chunks.length; i++) {
      var item = chunks[i] || {};
      var text = String(item.text == null ? '' : item.text);
      if (!text.trim()) continue;
      docs.push({
        chunk: item,
        text: text,
        heading: item.heading || '',
        doc: buildDoc(text, item.heading || '')
      });
    }
    if (!docs.length) return [];

    var totalLength = 0;
    docs.forEach(function (entry) { totalLength += entry.doc.length; });
    var averageLength = totalLength / docs.length || 1;

    var documentFrequency = {};
    terms.forEach(function (term) {
      var count = 0;
      docs.forEach(function (entry) {
        if (entry.doc.tf[term]) count++;
      });
      documentFrequency[term] = count;
    });

    var k1 = 1.5;
    var b = 0.75;
    var phrase = String(query == null ? '' : query).toLowerCase().replace(/\s+/g, ' ').trim();

    docs.forEach(function (entry) {
      var docScore = 0;
      var matched = [];

      terms.forEach(function (term) {
        var tf = entry.doc.tf[term];
        if (!tf) return;
        var df = documentFrequency[term] || 0;
        var idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
        var denominator = tf + k1 * (1 - b + b * (entry.doc.length / averageLength));
        docScore += idf * (tf * (k1 + 1)) / denominator;
        matched.push(term);
      });

      if (!matched.length) return;
      if (phrase.length >= 2 && entry.text.toLowerCase().indexOf(phrase) >= 0) {
        docScore += 1.2;
      }

      var chunkIndex = typeof entry.chunk.index === 'number' ? entry.chunk.index : 0;
      hits.push({
        text: entry.text,
        heading: entry.heading,
        index: chunkIndex,
        fileName: entry.chunk.fileName || '',
        score: roundScore(docScore),
        matched: matched
      });
    });

    hits.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.index - b.index;
    });

    if (typeof options.minScore === 'number') {
      hits = hits.filter(function (hit) { return hit.score >= options.minScore; });
    }
    if (typeof options.limit === 'number' && options.limit > 0) {
      hits = hits.slice(0, options.limit);
    }
    return hits;
  }

  /* ---------------- 注入块 ---------------- */

  /**
   * 把检索命中拼成带来源引用的 system 注入块。
   * @param {Array<Object>} hits score() 的返回值
   * @param {string} fileName 当前知识文件名（缺省时取 hit.fileName）
   * @returns {string} 无有效片段时返回 ''
   */
  function buildBlock(hits, fileName) {
    if (!Array.isArray(hits) || !hits.length) return '';

    var header = '【本地知识库 · 可能与当前问题相关的片段】';
    var sections = [];
    var seen = {};
    var used = header.length;

    for (var i = 0; i < hits.length && sections.length < MAX_HITS; i++) {
      var hit = hits[i];
      if (!hit) continue;

      var rawText = String(hit.text == null ? '' : hit.text).trim();
      if (!rawText) continue;
      var text = truncateText(rawText, MAX_SNIPPET_CHARS);
      var dedupeKey = normalizeLine(text).slice(0, 120);
      if (!dedupeKey || seen[dedupeKey]) continue;
      seen[dedupeKey] = true;

      var name = normalizeLine(fileName || hit.fileName || '') || '未命名文件';
      var heading = normalizeLine(hit.heading);
      var citation = '（来源：' + name + (heading ? ' · ' + heading : '') + '）';

      var room = MAX_BLOCK_CHARS - used - citation.length - 4;
      if (room < 40) {
        if (sections.length) break;
        room = MAX_BLOCK_CHARS - used - citation.length - 4;
      }
      var body = text.length <= room ? text : truncateText(text, Math.max(20, room));

      sections.push(citation + '\n' + body);
      used += citation.length + body.length + 2;
    }

    if (!sections.length) return '';
    return header + '\n\n' + sections.join('\n\n');
  }

  /* ---------------- 可选：检索结果预览 ---------------- */

  function resolveContainer(container) {
    if (!container) return null;
    if (typeof container === 'string') {
      try {
        return document.querySelector(container);
      } catch (e) {
        return null;
      }
    }
    return container.nodeType === 1 ? container : null;
  }

  function createElement(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  /**
   * 可选辅助：把检索命中渲染成来源卡片，便于在知识库页面预览。
   * @param {Element|string} container
   * @param {Array<Object>} hits
   * @param {string} [fileName]
   * @returns {{hits:Array}|null}
   */
  function renderHits(container, hits, fileName) {
    var host = resolveContainer(container);
    if (!host) return null;

    var list = Array.isArray(hits) ? hits : [];
    host.innerHTML = '';

    var root = createElement('div', 'yg-knowledge');
    if (!list.length) {
      root.appendChild(createElement('div', 'yg-kn-empty', '没有匹配的知识片段。'));
      host.appendChild(root);
      return { hits: [] };
    }

    var head = createElement('div', 'yg-kn-head');
    head.appendChild(createElement('div', 'yg-kn-title', '知识库命中片段'));
    head.appendChild(createElement('div', 'yg-kn-sub', '按相关度排序，最多展示 5 条。'));
    root.appendChild(head);

    list.slice(0, 5).forEach(function (hit) {
      var item = createElement('div', 'yg-kn-hit');
      var name = normalizeLine(fileName || hit.fileName || '') || '未命名文件';
      var heading = normalizeLine(hit.heading);
      var source = createElement('div', 'yg-kn-source');
      source.appendChild(createElement('span', 'yg-kn-file', name));
      if (heading) source.appendChild(createElement('span', 'yg-kn-heading', ' · ' + heading));
      if (typeof hit.score === 'number') {
        source.appendChild(createElement('span', 'yg-kn-score', '得分 ' + hit.score));
      }
      item.appendChild(source);
      item.appendChild(createElement('div', 'yg-kn-text', hit.text));
      root.appendChild(item);
    });

    host.appendChild(root);
    return { hits: list };
  }

  /* ---------------- 导出 ---------------- */

  window.KnowledgeEngine = {
    version: VERSION,
    CHUNK_SIZE: CHUNK_SIZE,
    supportedExtensions: SUPPORTED_EXTENSIONS.slice(),
    isSupported: isSupported,
    extOf: extOf,
    prepareText: prepareText,
    chunk: chunk,
    score: score,
    buildBlock: buildBlock,
    renderHits: renderHits,
    tokenize: tokenize
  };
})();
