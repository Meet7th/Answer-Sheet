/* =============================================================================
 * Answer Sheet · 面板控制器
 * 参数 → 模型 → 纸面，单向渲染；改动 120ms 防抖后重排并落盘 localStorage。
 * ========================================================================== */
(function () {
  'use strict';

  var AS = window.AnswerSheet;
  var STORE = 'answer-sheet.v2';
  var $ = function (id) { return document.getElementById(id); };

  var cfg = load();
  var fitMode = true;
  var timer = 0;
  var dragIndex = -1;

  /* ── 存取 ──────────────────────────────────────────────────────────── */
  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (raw && typeof raw === 'object') return AS.normalize(raw);
    } catch (e) { /* file:// 或隐私模式下忽略 */ }
    return AS.normalize(AS.DEFAULTS);
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {}
  }

  /* ── 渲染纸面 ──────────────────────────────────────────────────────── */
  function paint() {
    var out = AS.renderAll(cfg);
    $('sheets').innerHTML = out.html;
    $('chipPages').textContent = out.total;
    $('chipSections').textContent = cfg.sections.filter(function (s) { return s.count > 0; }).length;
    $('chipQuestions').textContent = cfg.sections.reduce(function (n, s) { return n + (s.count || 0); }, 0);
    fit();
  }
  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(function () { paint(); save(); }, 120);
  }

  /* ── 缩放 ──────────────────────────────────────────────────────────── */
  function fit() {
    var stage = $('stage');
    var sheetPx = 210 * 96 / 25.4;
    var avail = stage.clientWidth - 64;
    var scale = fitMode ? Math.min(1, Math.max(0.45, avail / sheetPx)) : 1;
    document.documentElement.style.setProperty('--fit', scale.toFixed(4));
    $('btnFit').textContent = fitMode ? '100%' : '适应宽度';
    $('btnFit').title = fitMode ? '切到实际大小' : '切到适应窗口';
  }

  /* ── 考生信息栏 ────────────────────────────────────────────────────── */
  function renderInfoGrid() {
    var box = $('infoGrid');
    box.innerHTML = cfg.infoFields.map(function (on, i) {
      return '<label><input type="checkbox" data-info="' + i + '"' + (on ? ' checked' : '') + ' />' +
        '<input type="text" value="' + AS.esc(cfg.infoLabels[i]) + '" data-label="' + i + '" maxlength="8" /></label>';
    }).join('');
  }

  /* ── 板块卡片 ──────────────────────────────────────────────────────── */
  var KIND_NAME = { choice: '涂卡', blank: '横线', essay: '作答区' };

  function sectionMeta(s) {
    var n = Math.max(0, Math.round(s.count) || 0);
    var range = n > 0 ? '第 ' + s.start + '–' + (s.start + n - 1) + ' 题' : '空板块';
    if (s.kind === 'choice') {
      return '涂卡 · ' + range + ' · 每题 ' + s.options + ' 选项 · 每行 ' + s.perRow + ' 组';
    }
    if (s.kind === 'blank') {
      return '横线 · ' + range + ' · 每行 ' + s.perRow + ' 个';
    }
    var pages = String(s.pages || '').split(',')
      .map(function (x) { return parseInt(x, 10) || 0; })
      .filter(function (x) { return x > 0; });
    var total = pages.length ? pages.reduce(function (a, b) { return a + b; }, 0) : (n || 1);
    return '作答区 · ' + range + ' · 共 ' + total + ' 页';
  }

  function syncMeta(card, s) {
    var el = card.querySelector('[data-meta]');
    if (el) el.textContent = sectionMeta(s);
  }

  function sectionCard(s, i) {
    var idx = i + 1;
    return '' +
      '<div class="sec-card" data-index="' + i + '" data-kind="' + s.kind + '" draggable="false">' +
        '<div class="sec-card-head">' +
          '<span class="grip" title="拖动调整顺序">⠿</span>' +
          '<span class="sec-idx">' + idx + '</span>' +
          '<input class="sec-name" data-key="title" value="' + AS.esc(s.title) + '" maxlength="16" title="板块标题" />' +
          '<button class="icon" data-act="up" title="上移">↑</button>' +
          '<button class="icon" data-act="down" title="下移">↓</button>' +
          '<button class="icon del" data-act="del" title="删除">✕</button>' +
        '</div>' +
        '<div class="sec-meta" data-meta>' + sectionMeta(s) + '</div>' +
        '<div class="sec-card-body"><div class="grid2">' +
          '<label class="mini"><span>题型</span><select data-key="kind">' +
            Object.keys(KIND_NAME).map(function (k) {
              return '<option value="' + k + '"' + (k === s.kind ? ' selected' : '') + '>' + KIND_NAME[k] + '</option>';
            }).join('') +
          '</select></label>' +
          '<label class="mini"><span>起始题号</span><input data-key="start" type="number" min="1" max="999" value="' + s.start + '" /></label>' +
          '<label class="mini"><span>题目数量</span><input data-key="count" type="number" min="0" max="200" value="' + s.count + '" /></label>' +
          '<label class="mini only-choice"><span>选项数</span><input data-key="options" type="number" min="2" max="8" value="' + s.options + '" /></label>' +
          '<label class="mini"><span>每行几组</span><input data-key="perRow" type="number" min="1" max="6" value="' + s.perRow + '" /></label>' +
          '<label class="mini only-essay wide2"><span>各题分值（逗号分隔，可留空）</span><input data-key="scores" type="text" value="' + AS.esc(s.scores) + '" placeholder="13,15,15" /></label>' +
          '<label class="mini only-essay wide2"><span>各题占页数（逗号分隔）</span><input data-key="pages" type="text" value="' + AS.esc(s.pages) + '" placeholder="1,1,2" /></label>' +
          '<label class="mini only-essay"><span>横线间距 mm</span><input data-key="lineGap" type="number" min="5" max="20" step="0.5" value="' + s.lineGap + '" /></label>' +
          '<label class="mini"><span>自定义编号</span><input data-key="prefix" type="text" value="' + AS.esc(s.prefix) + '" placeholder="自动" maxlength="8" /></label>' +
        '</div>' +
        '<label class="check"><input type="checkbox" data-key="newPage"' + (s.newPage ? ' checked' : '') + ' /> 从新的一页开始</label>' +
        '</div></div>';
  }

  function renderSections() {
    $('sectionList').innerHTML = cfg.sections.map(sectionCard).join('') ||
      '<p class="hint">还没有板块，用下面的按钮添加。</p>';
  }

  /* ── 板块操作 ──────────────────────────────────────────────────────── */
  function addSection(kind) {
    var last = cfg.sections[cfg.sections.length - 1];
    var start = 1;
    cfg.sections.forEach(function (s) { start = Math.max(start, s.start + s.count); });
    var base = { kind: kind, start: start, count: kind === 'choice' ? 6 : kind === 'blank' ? 4 : 2, perRow: 3 };
    if (kind === 'essay') { base.scores = ''; base.pages = '1'; base.ruled = false; base.lineGap = 8.5; }
    cfg.sections.push(AS.normalize({ sections: [base] }).sections[0]);
    renderSections(); paint(); save();
  }

  function moveSection(from, to) {
    if (to < 0 || to >= cfg.sections.length || from === to) return;
    var item = cfg.sections.splice(from, 1)[0];
    cfg.sections.splice(to, 0, item);
    renderSections(); paint(); save();
  }

  /* ── 控件回填 ──────────────────────────────────────────────────────── */
  function fillControls() {
    $('fExamName').value = cfg.examName;
    $('fCardName').value = cfg.cardName;
    $('fIdDigits').value = cfg.idDigits;
    $('fFootNote').value = cfg.footNote;
    $('fMarks').checked = cfg.showMarks;
    $('fExtras').checked = cfg.showExtras;
    $('fNotes').checked = cfg.showNotes;
    $('fNotesTitle').value = cfg.notesTitle;
    $('fNotesBody').value = cfg.notesBody;
    $('fNumberStyle').value = cfg.numberStyle;
    $('fColor').value = cfg.theme;
    $('fMono').checked = cfg.mono;
    document.querySelectorAll('.swatch').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.color.toLowerCase() === cfg.theme.toLowerCase()));
    });
    document.documentElement.style.setProperty('--accent', cfg.theme);
    renderInfoGrid();
  }

  /* ── 事件 ──────────────────────────────────────────────────────────── */
  function bind() {
    var simple = [
      ['fExamName', 'examName', 'text'], ['fCardName', 'cardName', 'text'],
      ['fIdDigits', 'idDigits', 'int'], ['fFootNote', 'footNote', 'text'],
      ['fNotesTitle', 'notesTitle', 'text'], ['fNotesBody', 'notesBody', 'text'],
      ['fNumberStyle', 'numberStyle', 'text']
    ];
    simple.forEach(function (row) {
      var el = $(row[0]);
      el.addEventListener('input', function () {
        cfg[row[1]] = row[2] === 'int' ? parseInt(el.value, 10) || 10 : el.value;
        refresh();
      });
    });

    [['fMarks', 'showMarks'], ['fExtras', 'showExtras'], ['fNotes', 'showNotes'], ['fMono', 'mono']]
      .forEach(function (row) {
        $(row[0]).addEventListener('change', function () {
          cfg[row[1]] = $(row[0]).checked;
          document.documentElement.style.setProperty('--accent', cfg.theme);
          paint(); save();
        });
      });

    $('fColor').addEventListener('input', function () { setTheme($('fColor').value); });
    document.querySelectorAll('.swatch').forEach(function (b) {
      b.addEventListener('click', function () { setTheme(b.dataset.color); });
    });

    $('infoGrid').addEventListener('input', function (e) {
      var t = e.target, i = t.dataset.info || t.dataset.label;
      if (i == null) return;
      i = +i;
      if (t.dataset.info != null) cfg.infoFields[i] = t.checked;
      else cfg.infoLabels[i] = t.value;
      refresh();
    });

    $('btnFit').addEventListener('click', function () { fitMode = !fitMode; fit(); });
    $('fZoom').addEventListener('change', function () { fitMode = $('fZoom').checked; fit(); });
    $('btnPrint').addEventListener('click', function () { window.print(); });
    $('btnRestore').addEventListener('click', function () { apply(AS.DEFAULTS); });
    $('btnClear').addEventListener('click', function () {
      cfg.sections = [];
      renderSections(); paint(); save();
    });
    $('btnRenumber').addEventListener('click', renumber);
    $('btnExportJson').addEventListener('click', exportJson);
    $('btnImportJson').addEventListener('click', function () { $('fileInput').click(); });
    $('fileInput').addEventListener('change', importJson);

    $('presetSelect').addEventListener('change', function () {
      var key = this.value;
      if (!key) return;
      var preset = AS.PRESETS[key];
      apply(preset ? preset.cfg : AS.DEFAULTS);
      this.value = '';
    });

    document.querySelectorAll('[data-add]').forEach(function (b) {
      b.addEventListener('click', function () { addSection(b.dataset.add); });
    });

    bindSectionList();
    window.addEventListener('resize', fit);
  }

  function setTheme(color) {
    cfg.theme = color;
    document.documentElement.style.setProperty('--accent', color);
    fillControls();
    paint(); save();
  }

  function bindSectionList() {
    var list = $('sectionList');

    list.addEventListener('mousedown', function (e) {
      var g = e.target.closest('.grip');
      if (g) g.closest('.sec-card').setAttribute('draggable', 'true');
    });

    list.addEventListener('input', function (e) {
      var card = e.target.closest('.sec-card');
      if (!card) return;
      var key = e.target.dataset.key;
      if (!key) return;
      var s = cfg.sections[+card.dataset.index];
      var v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (['start', 'count', 'options', 'perRow', 'lineGap'].indexOf(key) >= 0) v = parseFloat(v) || 0;
      s[key] = v;
      if (key === 'kind') {
        s.title = defaultTitle(v, s.title);
        renderSections(); fillControls();
      }
      syncMeta(card, s);
      refresh();
    });

    list.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var card = btn.closest('.sec-card');
      var i = +card.dataset.index;
      var act = btn.dataset.act;
      if (act === 'del') {
        cfg.sections.splice(i, 1);
        renderSections(); paint(); save();
      } else if (act === 'up') {
        moveSection(i, i - 1);
      } else if (act === 'down') {
        moveSection(i, i + 1);
      }
    });

    list.addEventListener('dragstart', function (e) {
      var card = e.target.closest('.sec-card');
      if (!card) return;
      dragIndex = +card.dataset.index;
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', String(dragIndex)); } catch (err) {}
    });

    list.addEventListener('dragover', function (e) {
      if (dragIndex < 0) return;
      e.preventDefault();
      var card = e.target.closest('.sec-card');
      list.querySelectorAll('.drop-before,.drop-after').forEach(function (c) {
        c.classList.remove('drop-before', 'drop-after');
      });
      if (!card || +card.dataset.index === dragIndex) return;
      var r = card.getBoundingClientRect();
      card.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-before' : 'drop-after');
    });

    list.addEventListener('drop', function (e) {
      if (dragIndex < 0) return;
      e.preventDefault();
      var card = e.target.closest('.sec-card');
      var from = dragIndex;
      dragIndex = -1;
      if (!card) return;
      var target = +card.dataset.index;
      var after = card.classList.contains('drop-after');
      var to = target + (after ? 1 : 0);
      if (to > from) to -= 1;
      moveSection(from, to);
    });

    list.addEventListener('dragend', function () {
      dragIndex = -1;
      list.querySelectorAll('.dragging,.drop-before,.drop-after').forEach(function (c) {
        c.classList.remove('dragging', 'drop-before', 'drop-after');
      });
      list.querySelectorAll('.sec-card').forEach(function (c) { c.setAttribute('draggable', 'false'); });
    });
  }

  function defaultTitle(kind, current) {
    var known = ['选择题', '填空题', '简答题', '解答题', '涂卡题', '横线题', '作答区'];
    if (current && known.indexOf(current) < 0 && current.trim()) return current;
    return kind === 'choice' ? '选择题' : kind === 'blank' ? '填空题' : '简答题';
  }

  function renumber() {
    var n = 1;
    cfg.sections.forEach(function (s) {
      s.start = n;
      n += s.count || 0;
    });
    renderSections(); paint(); save();
  }

  function exportJson() {
    var blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'answer-sheet.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  function importJson(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        apply(JSON.parse(String(reader.result)));
        $('saveHint').textContent = '已导入：' + file.name;
      } catch (err) {
        $('saveHint').textContent = '导入失败：不是有效的参数文件';
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  }

  function apply(raw) {
    cfg = AS.normalize(raw);
    fillControls();
    renderSections();
    paint();
    save();
  }

  /* ── 启动 ──────────────────────────────────────────────────────────── */
  fillControls();
  renderSections();
  paint();
  bind();
  fit();
})();
