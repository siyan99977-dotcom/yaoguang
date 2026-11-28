/* ===========================================================
   神羽·瑶光 —— 记忆确认门模块
   暴露 window.MemoryGate：
     shouldConfirm(text, options?)           判断一条待写入记忆是否需要先确认
     renderConfirm(container, candidates, onAccept, onIgnore)
                                             渲染确认卡片，用户勾选后回调
   设计目标：
     - 低置信度 / 长文本 / 疑问句 / 寒暄等记忆先请用户确认
     - 明确的第一人称偏好、约定等高置信度短句直接返回 false（无需打扰）
     - 不依赖 app.js 内部变量，不发起任何网络请求，不修改现有文件
   =========================================================== */

(function () {
  'use strict';

  if (window.MemoryGate && typeof window.MemoryGate.shouldConfirm === 'function') return;

  var VERSION = '1.0.0';

  /* 阈值与长度参数，均可通过 options 覆盖 */
  var DEFAULT_THRESHOLD = 0.6;   // 置信度低于该值时要求确认
  var DEFAULT_LONG_TEXT = 80;    // 超过该长度一律要求确认（长文本记忆）
  var MAX_CANDIDATES = 20;       // 一次最多展示多少条候选记忆

  /* 值得长期记住的内容线索（偏好、身份、目标、约定……） */
  var MEMORY_CUES = /(?:我叫|我是|我的名字|叫我|称呼|喜欢|不喜欢|讨厌|爱吃|爱喝|过敏|忌口|习惯|偏好|目标|计划|正在学|正在做|住在|来自|生日|纪念日|约定|答应|记住|请记下|帮我记|以后|每次|总是|从来不)/;
  /* 含糊、不肯定的措辞 */
  var WEAK_CUES = /(?:可能|也许|大概|好像|似乎|听说|不确定|不清楚|暂时|随便|无所谓|或许|应该是)/;
  /* 用户明确要求记住的信号 */
  var EXPLICIT_CUES = /(?:记住|请记下|帮我记|记一下|备注|别忘了)/;
  /* 第一人称（排除「我们」这类泛指） */
  var FIRST_PERSON = /(?:^|[\s，,。.;；：:、!！?？])(?:我|本人|咱|俺)(?!们)/;
  var QUESTION_END = /[?？]\s*$/;
  /* 纯寒暄 / 无信息量的短句 */
  var NOISE = /^(?:嗯+|哦+|噢+|好的?|收到|ok|okay|谢谢|多谢|哈+|嘿+|在吗|你好|早|晚安|再见)[。.!！~～…\s]*$/i;
  /* 占位、含糊内容 */
  var PLACEHOLDER = /(?:待补充|未知|不知道|不确定|随便吧|无)/;

  /* ---------------- 基础工具 ---------------- */

  function normalizeText(text) {
    return String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').trim();
  }

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function numberOr(value, fallback) {
    return typeof value === 'number' && isFinite(value) ? value : fallback;
  }

  /* 把内部原因码翻译成给用户看的一句话 */
  var REASON_TEXT = {
    empty: '内容为空',
    short: '内容过短，信息量不足',
    chatter: '更像寒暄，不像长期记忆',
    vague: '措辞不确定',
    question: '是疑问句，不是事实陈述',
    placeholder: '含占位或含糊内容',
    long: '长文本，建议逐条确认',
    veryLong: '文本较长，建议逐条确认',
    firstPerson: '第一人称陈述',
    memoryCue: '含偏好 / 身份 / 约定等信息',
    explicit: '含「记住」等明确要求',
    none: '没有明显的记忆特征'
  };

  /**
   * 评估一条记忆文本的置信度。
   * @param {string} text
   * @param {Object} [options] { threshold, longTextLength }
   * @returns {{confidence:number, confirm:boolean, reasons:string[], reasonText:string, length:number, level:string}}
   */
  function evaluate(text, options) {
    options = options || {};
    var threshold = numberOr(options.threshold, DEFAULT_THRESHOLD);
    var longTextLength = numberOr(options.longTextLength, DEFAULT_LONG_TEXT);
    var value = normalizeText(text);
    var length = value.length;

    if (!value) {
      return {
        confidence: 0,
        confirm: false,
        reasons: ['empty'],
        reasonText: REASON_TEXT.empty,
        length: 0,
        level: 'low'
      };
    }

    var confidence = 0.5;
    var reasons = [];
    var hasExplicit = EXPLICIT_CUES.test(value);
    var hasFirstPerson = FIRST_PERSON.test(value);
    var hasMemoryCue = MEMORY_CUES.test(value);

    if (length < 4 || NOISE.test(value)) {
      confidence -= 0.4;
      reasons.push(length < 4 ? 'short' : 'chatter');
    } else {
      if (hasFirstPerson) {
        confidence += 0.15;
        reasons.push('firstPerson');
      }
      if (hasMemoryCue) {
        confidence += 0.15;
        reasons.push('memoryCue');
      }
      if (hasExplicit) {
        confidence += 0.2;
        reasons.push('explicit');
      }
      if (WEAK_CUES.test(value)) {
        confidence -= 0.25;
        reasons.push('vague');
      }
      if (QUESTION_END.test(value)) {
        confidence -= 0.3;
        reasons.push('question');
      }
      if (PLACEHOLDER.test(value)) {
        confidence -= 0.15;
        reasons.push('placeholder');
      }
      if (length > 160) {
        confidence -= 0.3;
        reasons.push('veryLong');
      } else if (length > longTextLength) {
        confidence -= 0.18;
        reasons.push('long');
      } else if (length < 8) {
        confidence -= 0.08;
      }
      if (length > 120 && /[。.!！；;]/.test(value)) {
        confidence -= 0.05;
      }
    }

    confidence = clamp(confidence, 0, 0.99);

    /* 长文本即使置信度不低，也先确认（用户可能只想记住其中一部分） */
    var needLongConfirm = length > longTextLength;
    var confirm = needLongConfirm || confidence < threshold;
    if (!reasons.length) reasons.push('none');

    return {
      confidence: Math.round(confidence * 100) / 100,
      confirm: confirm,
      reasons: reasons,
      reasonText: REASON_TEXT[reasons[0]] || '',
      length: length,
      level: confidence >= 0.75 ? 'high' : (confidence >= 0.5 ? 'mid' : 'low')
    };
  }

  /**
   * AI 写入记忆前的判断入口。
   * @param {string} text 待写入的记忆文本
   * @param {Object} [options] { threshold?:number, longTextLength?:number }
   * @returns {boolean} true 表示应先调用 renderConfirm 让用户确认
   */
  function shouldConfirm(text, options) {
    return evaluate(text, options).confirm;
  }

  /* ---------------- 候选记忆规整 ---------------- */

  function normalizeCandidates(candidates) {
    var list = Array.isArray(candidates) ? candidates : (candidates == null ? [] : [candidates]);
    var result = [];
    var seen = {};

    list.forEach(function (candidate) {
      var raw = candidate;
      if (typeof raw === 'string') raw = { text: raw };
      if (!raw || typeof raw !== 'object') return;

      var text = normalizeText(raw.text != null ? raw.text : raw.content);
      if (!text) return;

      var key = text.replace(/\s+/g, ' ');
      if (seen[key]) return;
      seen[key] = true;

      var assessment = evaluate(text);
      var confidence = typeof raw.confidence === 'number'
        ? clamp(raw.confidence, 0, 1)
        : assessment.confidence;
      var level = confidence >= 0.75 ? 'high' : (confidence >= 0.5 ? 'mid' : 'low');
      var reason = typeof raw.reason === 'string' && raw.reason
        ? raw.reason
        : assessment.reasonText;

      result.push({
        text: text,
        confidence: confidence,
        level: level,
        reason: reason,
        source: raw.source || 'ai'
      });
    });

    return result.slice(0, MAX_CANDIDATES);
  }

  /* ---------------- 确认卡片 ---------------- */

  function createElement(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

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

  var LEVEL_LABEL = { low: '低置信', mid: '中置信', high: '高置信' };

  /**
   * 渲染记忆确认卡片。容器会被清空并重建。
   * @param {Element|string} container 容器元素或 CSS 选择器
   * @param {Array<string|Object>} candidates 候选记忆，可传字符串或 { text, confidence?, reason?, source? }
   * @param {Function} [onAccept] 确认后回调，参数为勾选保留的候选数组 [{text, confidence, reason, source}]
   * @param {Function} [onIgnore] 全部忽略后回调
   * @returns {Object|null} 控制器 { items, getSelected(), accept(), ignore(), destroy() }
   */
  function renderConfirm(container, candidates, onAccept, onIgnore) {
    var host = resolveContainer(container);
    if (!host) return null;

    var items = normalizeCandidates(candidates);
    host.innerHTML = '';

    var root = createElement('div', 'yg-memory-gate');
    var finished = false;
    var destroyed = false;

    var head = createElement('div', 'yg-mg-head');
    head.appendChild(createElement('div', 'yg-mg-title', '确认要记住这些内容吗？'));

    if (!items.length) {
      head.appendChild(createElement('div', 'yg-mg-sub', '本次没有提取到需要确认的记忆。'));
      root.appendChild(head);
      host.appendChild(root);
      return {
        items: [],
        getSelected: function () { return []; },
        accept: function () {},
        ignore: function () {},
        destroy: function () { host.innerHTML = ''; }
      };
    }

    head.appendChild(createElement(
      'div',
      'yg-mg-sub',
      'AI 提取了 ' + items.length + ' 条可能值得长期记住的内容。确认后写入「星月命途」，只保存在本机。'
    ));
    root.appendChild(head);

    /* 全选栏 */
    var toolbar = createElement('div', 'yg-mg-toolbar');
    var selectAllLabel = createElement('label', 'yg-mg-selectall');
    var selectAll = createElement('input', 'yg-mg-checkbox');
    selectAll.type = 'checkbox';
    selectAll.checked = true;
    selectAllLabel.appendChild(selectAll);
    selectAllLabel.appendChild(createElement('span', null, '全选'));
    toolbar.appendChild(selectAllLabel);
    var countLabel = createElement('span', 'yg-mg-count');
    toolbar.appendChild(countLabel);
    root.appendChild(toolbar);

    /* 候选项列表 */
    var list = createElement('div', 'yg-mg-list');
    var checkboxList = [];

    items.forEach(function (item) {
      var row = createElement('label', 'yg-mg-item');
      var cb = createElement('input', 'yg-mg-checkbox');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.setAttribute('aria-label', '记住：' + item.text);
      row.appendChild(cb);
      checkboxList.push(cb);

      var body = createElement('span', 'yg-mg-body');
      body.appendChild(createElement('span', 'yg-mg-text', item.text));

      var meta = createElement('span', 'yg-mg-meta');
      var badge = createElement('span', 'yg-mg-badge is-' + item.level, LEVEL_LABEL[item.level]);
      meta.appendChild(badge);
      if (item.reason) meta.appendChild(createElement('span', 'yg-mg-reason', item.reason));
      body.appendChild(meta);

      row.appendChild(body);
      list.appendChild(row);
    });
    root.appendChild(list);

    /* 操作按钮 */
    var actions = createElement('div', 'yg-mg-actions');
    var ignoreBtn = createElement('button', 'yg-mg-btn is-ghost', '全部忽略');
    ignoreBtn.type = 'button';
    var acceptBtn = createElement('button', 'yg-mg-btn is-primary', '');
    acceptBtn.type = 'button';
    actions.appendChild(ignoreBtn);
    actions.appendChild(acceptBtn);
    root.appendChild(actions);

    function selectedItems() {
      var selected = [];
      items.forEach(function (item, index) {
        if (checkboxList[index] && checkboxList[index].checked) selected.push(item);
      });
      return selected;
    }

    function refreshCount() {
      var selected = selectedItems().length;
      countLabel.textContent = '已选 ' + selected + ' / ' + items.length;
      acceptBtn.textContent = selected ? ('确认记住（' + selected + '）') : '确认记住';
      acceptBtn.disabled = selected === 0;
      selectAll.checked = selected === items.length;
      selectAll.indeterminate = selected > 0 && selected < items.length;
    }

    function finish(accepted) {
      if (finished || destroyed) return;
      finished = true;
      acceptBtn.disabled = true;
      ignoreBtn.disabled = true;
      checkboxList.forEach(function (cb) { cb.disabled = true; });
      selectAll.disabled = true;
      root.classList.add('is-done');

      var selected = accepted ? selectedItems().map(function (item) {
        return {
          text: item.text,
          confidence: item.confidence,
          reason: item.reason,
          source: item.source
        };
      }) : [];

      try {
        if (accepted) {
          if (typeof onAccept === 'function') onAccept(selected);
        } else if (typeof onIgnore === 'function') {
          onIgnore();
        }
      } catch (error) {
        if (window.console && console.error) console.error('[MemoryGate] 回调执行失败', error);
      }
    }

    checkboxList.forEach(function (cb) {
      cb.addEventListener('change', refreshCount);
    });
    selectAll.addEventListener('change', function () {
      var checked = selectAll.checked;
      checkboxList.forEach(function (cb) { cb.checked = checked; });
      refreshCount();
    });
    acceptBtn.addEventListener('click', function () { finish(true); });
    ignoreBtn.addEventListener('click', function () { finish(false); });

    host.appendChild(root);
    refreshCount();

    return {
      items: items,
      getSelected: selectedItems,
      accept: function () { finish(true); },
      ignore: function () { finish(false); },
      destroy: function () {
        destroyed = true;
        host.innerHTML = '';
      }
    };
  }

  /* ---------------- 导出 ---------------- */

  window.MemoryGate = {
    version: VERSION,
    /**
     * @param {string} text
     * @param {Object} [options]
     * @returns {Object} 详细的置信度评估结果（调试 / 展示用）
     */
    evaluate: evaluate,
    shouldConfirm: shouldConfirm,
    renderConfirm: renderConfirm
  };
})();
