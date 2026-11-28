/* ===========================================================
   神羽·瑶光 —— 对话分支树模块
   暴露 window.renderBranchTree(container, session, onJump)
   - 读取 messages 里的 branch / versions 结构（app.js 用 user.branches）
   - 没有分支结构时按消息顺序画缩进树（用户 / AI 交替缩进）
   - 点击节点回调 onJump(messageIndex, info)；不传回调时派发
     `yg:branch-jump` 事件并尝试滚动到对应消息
   - 纯 DOM 渲染，不依赖 app.js 内部变量；样式见 branch-tree.css
   =========================================================== */

(function () {
  'use strict';

  if (typeof window.renderBranchTree === 'function') return;

  var MAX_SNIPPET = 72;
  var ROLE_LABEL = { user: '你', assistant: 'AI' };

  /* ---------------- 工具 ---------------- */

  function resolveContainer(container) {
    if (!container) return null;
    if (typeof container === 'string') {
      try { return document.querySelector(container); } catch (e) { return null; }
    }
    if (container.nodeType === 1) return container;
    return null;
  }

  function roleLabel(role) {
    return ROLE_LABEL[role] || '系统';
  }

  function normalizeRole(role) {
    return role === 'user' ? 'user' : 'assistant';
  }

  function snippetOf(message) {
    var text = message && message.content != null ? String(message.content) : '';
    text = text.replace(/\s+/g, ' ').trim();
    if (!text) {
      if (message && message.reasoning) {
        text = '（思考）' + String(message.reasoning).replace(/\s+/g, ' ').trim();
      } else if (message && message.images && message.images.length) {
        text = '[图片]';
      } else if (message && message.files && message.files.length) {
        text = '[文件] ' + message.files.length + ' 个';
      }
    }
    if (!text) text = '（空消息）';
    if (text.length > MAX_SNIPPET) text = text.slice(0, MAX_SNIPPET) + '…';
    return text;
  }

  function branchesOf(message) {
    if (!message || typeof message !== 'object') return null;
    var list = message.branches;
    if (!Array.isArray(list) || !list.length) list = message.versions;
    return Array.isArray(list) && list.length ? list : null;
  }

  function clampIndex(value, length) {
    var index = parseInt(value, 10);
    if (!isFinite(index) || index < 0) index = 0;
    if (index >= length) index = length - 1;
    return index;
  }

  function rowOf(message, index) {
    return {
      messageIndex: index,
      role: normalizeRole(message && message.role),
      snippet: snippetOf(message),
      ts: (message && message.ts) || 0,
      branchCount: 0,
      branchIndex: 0,
      alternative: false,
      active: false,
      children: null,
      depth: message && normalizeRole(message.role) === 'user' ? 0 : 1
    };
  }

  function versionRow(snapshot, branchIndex, titleFallback) {
    var item = snapshot && typeof snapshot === 'object' ? snapshot : { content: String(snapshot == null ? '' : snapshot) };
    return {
      messageIndex: -1,
      role: 'assistant',
      snippet: snippetOf(item),
      ts: item.ts || 0,
      branchCount: 0,
      branchIndex: branchIndex,
      alternative: true,
      active: false,
      children: null,
      depth: 1,
      title: titleFallback || ''
    };
  }

  /* ---------------- 结构分析 ---------------- */

  /**
   * 把 session.messages 解析成「节点树」。
   * 有 branches / versions 的消息会生成子节点；没有则按顺序平铺。
   */
  function buildTree(session) {
    var messages = session && Array.isArray(session.messages) ? session.messages : [];
    var nodes = [];
    var branchPoints = 0;
    var branchTotal = 0;
    var i = 0;

    while (i < messages.length) {
      var message = messages[i] || {};
      var node = rowOf(message, i);
      var branches = branchesOf(message);

      // app.js 结构：user.branches = [{content, reasoning, ts, ...}]，user.branchIndex = 当前分支
      if (branches && branches.length > 1 && normalizeRole(message.role) === 'user') {
        var active = clampIndex(message.branchIndex, branches.length);
        var hasReply = !!(messages[i + 1] && normalizeRole(messages[i + 1].role) === 'assistant');
        var replyIndex = hasReply ? i + 1 : i;

        node.branchCount = branches.length;
        node.branchIndex = active;
        node.children = branches.map(function (snapshot, branchIndex) {
          var child = versionRow(snapshot, branchIndex);
          child.messageIndex = replyIndex;
          child.active = branchIndex === active;
          return child;
        });

        branchPoints += 1;
        branchTotal += branches.length;
        nodes.push(node);
        i += hasReply ? 2 : 1;
        continue;
      }

      // 兼容：assistant.versions = [多个回复版本]，点击仍需宿主决定如何切换
      if (branches && branches.length > 1 && normalizeRole(message.role) === 'assistant') {
        var activeVersion = clampIndex(message.branchIndex, branches.length);
        node.branchCount = branches.length;
        node.branchIndex = activeVersion;
        node.children = branches.map(function (snapshot, branchIndex) {
          var child = versionRow(snapshot, branchIndex);
          child.messageIndex = i;
          child.active = branchIndex === activeVersion;
          return child;
        });
        branchPoints += 1;
        branchTotal += branches.length;
        nodes.push(node);
        i += 1;
        continue;
      }

      nodes.push(node);
      i += 1;
    }

    return {
      nodes: nodes,
      messageCount: messages.length,
      branchPoints: branchPoints,
      branchTotal: branchTotal,
      hasBranchData: branchPoints > 0
    };
  }

  /* ---------------- DOM 渲染 ---------------- */

  function makeEl(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function makeChevron() {
    var svgNs = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('class', 'ico tiny chevron yg-bt-chevron');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(svgNs, 'path');
    path.setAttribute('d', 'M9 6l6 6-6 6');
    svg.appendChild(path);
    return svg;
  }

  function makeRow(options) {
    var row = document.createElement('button');
    row.type = 'button';
    row.className = 'yg-bt-row' +
      (options.role === 'user' ? ' is-user' : '') +
      (options.alternative ? ' yg-bt-alt' : '') +
      (options.active ? ' is-active' : '');
    row.dataset.index = String(options.messageIndex);
    row.dataset.role = options.role;
    if (options.branchIndex != null) row.dataset.branch = String(options.branchIndex);
    row.setAttribute('role', 'treeitem');
    row.title = options.snippet;

    row.appendChild(makeEl('span', 'yg-bt-dot'));
    row.appendChild(makeEl('span', 'yg-bt-role', options.label || roleLabel(options.role)));
    row.appendChild(makeEl('span', 'yg-bt-text', options.snippet));

    if (options.badge) row.appendChild(makeEl('span', 'yg-bt-badge', options.badge));
    row.appendChild(makeChevron());
    return row;
  }

  function renderNode(node) {
    var wrap = document.createElement('div');
    wrap.className = 'yg-bt-node' +
      (node.role === 'user' ? ' is-user' : ' is-assistant') +
      (node.children && node.children.length ? ' has-branches' : '');

    var badge = '';
    if (node.branchCount > 1) badge = (node.branchIndex + 1) + '/' + node.branchCount;

    var row = makeRow({
      messageIndex: node.messageIndex,
      role: node.role,
      snippet: node.snippet,
      branchIndex: node.branchCount > 1 ? node.branchIndex : null,
      badge: badge,
      label: node.role === 'user' ? '你' : 'AI'
    });
    row.dataset.depth = String(node.depth || 0);
    wrap.appendChild(row);

    if (node.children && node.children.length) {
      var children = document.createElement('div');
      children.className = 'yg-bt-children';
      children.setAttribute('role', 'group');
      node.children.forEach(function (child) {
        var childRow = makeRow({
          messageIndex: child.messageIndex,
          role: child.role,
          snippet: child.snippet,
          branchIndex: child.branchIndex,
          active: child.active,
          alternative: true,
          label: '分支 ' + (child.branchIndex + 1)
        });
        children.appendChild(childRow);
      });
      wrap.appendChild(children);
    }

    return wrap;
  }

  function announceJump(root, index, info) {
    var event;
    try {
      event = new CustomEvent('yg:branch-jump', { bubbles: true, detail: info });
    } catch (e) {
      event = document.createEvent('CustomEvent');
      event.initCustomEvent('yg:branch-jump', true, false, info);
    }
    root.dispatchEvent(event);

    var target = document.querySelector('.msg[data-index="' + index + '"]');
    if (target && target.scrollIntoView) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  /**
   * 渲染分支树 / 缩进消息树。
   * @param {Element|string} container 容器元素或选择器
   * @param {Object} session 当前会话对象（含 id / title / messages）
   * @param {function(number, Object)} [onJump] 点击节点回调：messageIndex, info
   * @returns {Object|null} 渲染结果；容器无效时返回 null
   */
  function renderBranchTree(container, session, onJump) {
    var host = resolveContainer(container);
    if (!host) return null;

    var tree = buildTree(session || {});
    var sessionId = session && session.id ? String(session.id) : '';

    host.innerHTML = '';
    var root = document.createElement('div');
    root.className = 'yg-bt';
    root.setAttribute('role', 'tree');
    root.setAttribute('aria-label', '对话分支树');

    var head = document.createElement('div');
    head.className = 'yg-bt-head';
    head.appendChild(makeEl('span', 'yg-bt-title', '对话分支'));
    var metaText = tree.messageCount + ' 条消息';
    if (tree.branchPoints) {
      metaText += ' · ' + tree.branchPoints + ' 处分叉 / ' + tree.branchTotal + ' 个分支';
    } else {
      metaText += ' · 单线对话';
    }
    head.appendChild(makeEl('span', 'yg-bt-meta', metaText));
    root.appendChild(head);

    var body = document.createElement('div');
    body.className = 'yg-bt-body';

    if (!tree.nodes.length) {
      body.appendChild(makeEl('div', 'yg-bt-empty', '还没有消息，分支树为空'));
    } else {
      tree.nodes.forEach(function (node) {
        body.appendChild(renderNode(node));
      });
    }
    root.appendChild(body);

    function highlight(row) {
      if (!row) return;
      var previous = body.querySelectorAll('.yg-bt-row.is-selected');
      Array.prototype.forEach.call(previous, function (item) {
        item.classList.remove('is-selected');
      });
      row.classList.add('is-selected');
    }

    function jump(index, info) {
      var row = body.querySelector('.yg-bt-row[data-index="' + index + '"]');
      highlight(row);
      if (typeof onJump === 'function') {
        try {
          onJump(index, info);
        } catch (e) {
          // 回调异常不应破坏树本身
          if (window.console && console.error) console.error('[renderBranchTree] onJump 出错', e);
        }
      } else {
        announceJump(root, index, info);
      }
    }

    body.addEventListener('click', function (event) {
      var target = event.target;
      while (target && target !== body && !(target.classList && target.classList.contains('yg-bt-row'))) {
        target = target.parentNode;
      }
      if (!target || target === body || !target.classList || !target.classList.contains('yg-bt-row')) return;

      var index = parseInt(target.dataset.index, 10);
      if (!isFinite(index)) return;
      var branchIndex = parseInt(target.dataset.branch, 10);
      jump(index, {
        sessionId: sessionId,
        messageIndex: index,
        branchIndex: isFinite(branchIndex) ? branchIndex : 0,
        alternative: target.classList.contains('yg-bt-alt')
      });
    });

    host.appendChild(root);

    return {
      element: root,
      sessionId: sessionId,
      messageCount: tree.messageCount,
      branchPoints: tree.branchPoints,
      branchTotal: tree.branchTotal,
      nodes: tree.nodes,
      jump: function (index) {
        jump(parseInt(index, 10), { sessionId: sessionId, messageIndex: index, branchIndex: 0, alternative: false });
      }
    };
  }

  window.renderBranchTree = renderBranchTree;
  window.YGBranchTree = { render: renderBranchTree, buildTree: buildTree };
})();
