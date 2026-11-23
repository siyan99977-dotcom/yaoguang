/* 神羽·瑶光 界面语言：简体中文 / 繁體中文 / English / 日本語
   以中文原文为 key，按当前语言替换界面文本；聊天内容不参与翻译。 */
(function () {
  var DICT = {
    'zh-TW': {
      '开启新对话': '開啟新對話', '私密对话（不留痕）': '私密對話（不留痕）',
      '搜索对话': '搜尋對話', '历史对话': '歷史對話', '分组': '分組', '未分组': '未分組',
      '不分组': '不分組', '移动到分组': '移動到分組', '分组管理': '分組管理', '关闭': '關閉',
      '新分组名称': '新分組名稱', '创建': '建立', '重命名': '重新命名', '保存': '儲存',
      '删除': '刪除', '取消': '取消', '确认执行': '確認執行', '确认重置': '確認重置',
      '重置所有选项': '重設所有選項', '网络诊断': '網路診斷', '关于与致谢': '關於與致謝',
      '角色卡': '角色卡', '记忆库': '記憶庫', '隐私': '隱私', '设备命令': '裝置命令',
      '提示词': '提示詞', '对话选项': '對話選項', '模型与 API': '模型與 API',
      '外观与字体': '外觀與字型', '主题': '主題', '字体': '字型', '字体大小': '字型大小',
      '强调色': '強調色', '自定义字体': '自訂字型', '深度思考': '深度思考',
      '自动压缩上下文': '自動壓縮上下文', '思考强度': '思考強度', '自定义提示词': '自訂提示詞',
      '私密模式提示词': '私密模式提示詞', '显示模式': '顯示模式', '语言': '語言',
      '给瑶光发送消息': '傳訊息給瑤光', '智能搜索': '智慧搜尋', '压缩': '壓縮',
      '添加附件': '新增附件', '上传文件': '上傳檔案', '上传照片': '上傳照片', '拍照': '拍照',
      '获取位置': '取得位置', '完成': '完成', '返回': '返回', '添加': '新增', '清空': '清空',
      '复制': '複製', '重试': '重試', '开始': '開始', '开始使用': '開始使用',
      '稍后再说': '稍後再說', '同意并继续': '同意並繼續', '不同意，退出应用': '不同意，結束應用',
      '应用锁': '應用鎖', '修改应用锁密码': '修改應用鎖密碼', '数据': '資料',
      '导出全部对话（备份文件）': '匯出全部對話（備份檔案）', '导入备份文件': '匯入備份檔案',
      '从分享链接导入单个对话': '從分享連結匯入單個對話',
      '导入聊天记录（官方导出 ZIP）': '匯入聊天記錄（官方匯出 ZIP）',
      '伪装外观': '偽裝外觀', '正常': '正常', '计算器': '計算機', '浏览器': '瀏覽器',
      '视频播放器': '影片播放器', '低': '低', '高': '高', '最高': '最高',
      '开源、免登录、可独立运行的 DeepSeek 第三方客户端': '開源、免登入、可獨立運作的 DeepSeek 第三方客戶端',
      '开源许可': '開源授權', '第三方与致谢': '第三方與致謝', '免责声明': '免責聲明',
      '作者：siyan': '作者：siyan', '形象：私设': '形象：私設', '性能模式': '效能模式',
      '简洁模式': '簡潔模式', '跟随系统': '跟隨系統', '浅色': '淺色', '深色': '深色',
      '正楷': '正楷', '行楷': '行楷', '自定义': '自訂', '小': '小', '标准': '標準', '大': '大', '特大': '特大'
    },
    'en': {
      '开启新对话': 'New chat', '私密对话（不留痕）': 'Private chat (no trace)',
      '搜索对话': 'Search chats', '历史对话': 'History', '分组': 'Groups', '未分组': 'Ungrouped',
      '不分组': 'No group', '移动到分组': 'Move to group', '分组管理': 'Manage groups',
      '关闭': 'Close', '新分组名称': 'New group name', '创建': 'Create', '重命名': 'Rename',
      '保存': 'Save', '删除': 'Delete', '取消': 'Cancel', '确认执行': 'Confirm',
      '确认重置': 'Reset', '重置所有选项': 'Reset all options', '网络诊断': 'Network diagnostics',
      '关于与致谢': 'About & credits', '角色卡': 'Character cards', '记忆库': 'Memory',
      '隐私': 'Privacy', '设备命令': 'Device commands', '提示词': 'Prompts',
      '对话选项': 'Chat options', '模型与 API': 'Model & API', '外观与字体': 'Appearance & fonts',
      '主题': 'Theme', '字体': 'Font', '字体大小': 'Font size', '强调色': 'Accent color',
      '自定义字体': 'Custom font', '深度思考': 'Deep thinking', '自动压缩上下文': 'Auto compaction',
      '思考强度': 'Thinking effort', '自定义提示词': 'Custom prompt', '私密模式提示词': 'Private mode prompt',
      '显示模式': 'Display mode', '语言': 'Language', '给瑶光发送消息': 'Message Yaoguang',
      '智能搜索': 'Web search', '压缩': 'Compact', '添加附件': 'Add attachment',
      '上传文件': 'Upload file', '上传照片': 'Upload photo', '拍照': 'Take photo',
      '获取位置': 'Get location', '完成': 'Done', '返回': 'Back', '添加': 'Add',
      '清空': 'Clear', '复制': 'Copy', '重试': 'Retry', '开始': 'Start', '开始使用': 'Get started',
      '稍后再说': 'Later', '同意并继续': 'Agree and continue', '不同意，退出应用': 'Decline and exit',
      '应用锁': 'App lock', '修改应用锁密码': 'Change app lock PIN', '数据': 'Data',
      '导出全部对话（备份文件）': 'Export all chats (backup)', '导入备份文件': 'Import backup',
      '从分享链接导入单个对话': 'Import a shared chat link',
      '导入聊天记录（官方导出 ZIP）': 'Import official history ZIP',
      '伪装外观': 'Disguise appearance', '正常': 'Normal', '计算器': 'Calculator',
      '浏览器': 'Browser', '视频播放器': 'Video player', '低': 'Low', '高': 'High', '最高': 'Max',
      '开源、免登录、可独立运行的 DeepSeek 第三方客户端': 'Open-source, login-free standalone DeepSeek client',
      '开源许可': 'License', '第三方与致谢': 'Credits', '免责声明': 'Disclaimer',
      '作者：siyan': 'Author: siyan', '形象：私设': 'Persona: original', '性能模式': 'Performance',
      '简洁模式': 'Simple', '跟随系统': 'System', '浅色': 'Light', '深色': 'Dark',
      '正楷': 'Regular script', '行楷': 'Semi-cursive', '自定义': 'Custom', '小': 'Small', '标准': 'Standard', '大': 'Large', '特大': 'Extra large'
    },
    'ja': {
      '开启新对话': '新しい会話', '私密对话（不留痕）': 'プライベート会話（記録なし）',
      '搜索对话': '会話を検索', '历史对话': '履歴', '分组': 'グループ', '未分组': '未分類',
      '不分组': 'グループなし', '移动到分组': 'グループへ移動', '分组管理': 'グループ管理',
      '关闭': '閉じる', '新分组名称': 'グループ名', '创建': '作成', '重命名': '名称変更',
      '保存': '保存', '删除': '削除', '取消': 'キャンセル', '确认执行': '実行する',
      '确认重置': 'リセット', '重置所有选项': 'すべての設定をリセット', '网络诊断': 'ネットワーク診断',
      '关于与致谢': 'このアプリについて', '角色卡': 'キャラクターカード', '记忆库': 'メモリ',
      '隐私': 'プライバシー', '设备命令': 'デバイスコマンド', '提示词': 'プロンプト',
      '对话选项': '会話オプション', '模型与 API': 'モデルと API', '外观与字体': '外観とフォント',
      '主题': 'テーマ', '字体': 'フォント', '字体大小': '文字サイズ', '强调色': 'アクセントカラー',
      '自定义字体': 'カスタムフォント', '深度思考': '深い思考', '自动压缩上下文': '自動圧縮',
      '思考强度': '思考の強さ', '自定义提示词': 'カスタムプロンプト', '私密模式提示词': 'プライベート用プロンプト',
      '显示模式': '表示モード', '语言': '言語', '给瑶光发送消息': '瑶光にメッセージ',
      '智能搜索': 'ウェブ検索', '压缩': '圧縮', '添加附件': '添付を追加',
      '上传文件': 'ファイルを送信', '上传照片': '写真を送信', '拍照': '写真を撮る',
      '获取位置': '現在地を取得', '完成': '完了', '返回': '戻る', '添加': '追加',
      '清空': 'クリア', '复制': 'コピー', '重试': '再試行', '开始': '開始', '开始使用': 'はじめる',
      '稍后再说': 'あとで', '同意并继续': '同意して続行', '不同意，退出应用': '同意しないで終了',
      '应用锁': 'アプリロック', '修改应用锁密码': 'ロックPINを変更', '数据': 'データ',
      '导出全部对话（备份文件）': '全会話をエクスポート', '导入备份文件': 'バックアップをインポート',
      '从分享链接导入单个对话': '共有リンクから会話をインポート',
      '导入聊天记录（官方导出 ZIP）': '公式履歴ZIPをインポート',
      '伪装外观': '外観の偽装', '正常': '通常', '计算器': '電卓', '浏览器': 'ブラウザ',
      '视频播放器': '動画プレーヤー', '低': '低', '高': '高', '最高': '最大',
      '开源、免登录、可独立运行的 DeepSeek 第三方客户端': 'オープンソース・ログイン不要の DeepSeek サードパーティクライアント',
      '开源许可': 'ライセンス', '第三方与致谢': 'クレジット', '免责声明': '免責事項',
      '作者：siyan': '作者：siyan', '形象：私设': '形象：オリジナル', '性能模式': 'パフォーマンス',
      '简洁模式': 'シンプル', '跟随系统': 'システム', '浅色': 'ライト', '深色': 'ダーク',
      '正楷': '楷書', '行楷': '行書', '自定义': 'カスタム', '小': '小', '标准': '標準', '大': '大', '特大': '特大'
    }
  };

  var lang = 'zh-CN';
  try {
    var saved = JSON.parse(localStorage.getItem('yg.settings') || '{}');
    if (saved.language && DICT[saved.language]) lang = saved.language;
  } catch (e) { /* ignore */ }

  document.documentElement.lang =
    lang === 'zh-TW' ? 'zh-Hant' :
    lang === 'en' ? 'en' :
    lang === 'ja' ? 'ja' : 'zh-CN';

  var map = DICT[lang] || null;
  if (!map) return;

  var SKIP_SELECTOR = [
    '#messages', '.markdown', '.toast', '.session-name', '.session-time',
    '.card-name', '.card-tags', '.memory-text', '.device-code', '.device-output',
    '.poem', '.terms-scroll', '.about-section p', '.about-desc', '.drawer-count',
    '.chat-search-bar', '.model-id', '.model-name', '.group-name', '.file-name',
    '.session', '.message', '.bubble', '.memory-meta', '.card-tags', '.about-author-note'
  ].join(',');

  function shouldSkip(node) {
    var el = node.parentElement;
    if (!el) return true;
    if (el.closest(SKIP_SELECTOR)) return true;
    return false;
  }

  function translateTextNode(node) {
    if (!map || !node.nodeValue) return;
    var text = node.nodeValue;
    var trimmed = text.trim();
    if (!trimmed) return;
    var translated = map[trimmed];
    if (!translated || translated === trimmed) return;
    var lead = text.match(/^\s*/)[0];
    var trail = text.match(/\s*$/)[0];
    node.nodeValue = lead + translated + trail;
  }

  function applyTree(root) {
    if (!map || !root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var tag = node.parentElement && node.parentElement.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE') return;
      if (shouldSkip(node)) return;
      translateTextNode(node);
    });

    if (root.querySelectorAll) {
      Array.prototype.forEach.call(root.querySelectorAll('[placeholder]'), function (el) {
        if (el.closest(SKIP_SELECTOR)) return;
        var value = el.getAttribute('placeholder');
        if (map[value]) el.setAttribute('placeholder', map[value]);
      });
      Array.prototype.forEach.call(root.querySelectorAll('[aria-label]'), function (el) {
        var value = el.getAttribute('aria-label');
        if (map[value]) el.setAttribute('aria-label', map[value]);
      });
      Array.prototype.forEach.call(root.querySelectorAll('[title]'), function (el) {
        var value = el.getAttribute('title');
        if (map[value]) el.setAttribute('title', map[value]);
      });
    }
  }

  window.I18N = {
    lang: lang,
    t: function (text) { return (map && map[text]) || text; },
    apply: applyTree
  };

  function start() {
    applyTree(document.body);
    var observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        Array.prototype.forEach.call(mutation.addedNodes, function (node) {
          if (node.nodeType === 1) applyTree(node);
          else if (node.nodeType === 3 && !shouldSkip(node)) translateTextNode(node);
        });
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
