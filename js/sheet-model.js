/* =============================================================================
 * Answer Sheet · 版式引擎
 * -----------------------------------------------------------------------------
 * 输入一份配置（标题、考生信息、注意事项、若干“板块”），输出可直接打印的
 * A4 答题卡 HTML。所有尺寸单位都是 mm，坐标系以纸面左上角为原点。
 *
 * 板块（section）三要素：
 *   kind  作答形式：choice 选择题（涂卡） / blank 填空题（横线） / essay 简答题（作答区）
 *   title 板块名称：完全自定义，渲染成“一、<title>”
 *   其余字段：起始题号、题数、选项数、每行几组、分值、页数、另起一页……
 *
 * 排版：板块按顺序纵向流动，装不下自动换页并给标题补“（续）”；
 *       简答题按“每题页数”占页，续页只保留题号 +（续）。
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AnswerSheet = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ── 纸面常量（由标准答题卡扫描件反解，单位 mm） ───────────────────────── */
  var P = {
    w: 210, h: 297,
    bottom: 276.40,          /* 答题区下限（页脚提示上方） */
    frameBottom: 282.34,     /* 粉色圆角框底边 */
    frameLeft: 18.37, frameW: 173.08,
    boxLeft: 20.41, boxW: 168.99,
    firstFrameTop: 119.36,   /* 第 1 页答题框默认顶边 */
    contFrameTop: 34.00,     /* 续页答题框顶边 */
    contHead: 34.87,         /* 续页板块标题基线顶 */
    headH: 4.4,
    headGap: 5.13,           /* 标题顶 → 框顶 */
    blockGap: 1.95,          /* 上一个框底 → 下一个标题顶 */
    minEssay: 42,            /* 简答题最小可用高度，低于就换页 */
    noteTop: 46.41, noteLeft: 18.37, noteW: 76.99,
    extrasTop: 97.45, extrasBottom: 115.27,
    row: { choiceH: 5.475, choicePad: 5.02, blankH: 6.90, blankPad: 7.02 }
  };

  var CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

  var DEFAULTS = {
    examName: 'Answer Sheet',
    cardName: '答题卡',
    infoFields: [true, true, true, true],
    infoLabels: ['试室号', '座位号', '姓名', '班级'],
    idDigits: 10,
    showMarks: true,
    showExtras: true,
    showNotes: true,
    notesTitle: '注意事项：',
    notesBody: [
      '1. 答题前，考生务必用黑色字迹的钢笔或签字笔将试室号、座位号、姓名和考生号填写在答题卡上，并用2B铅笔将考生号对应的数字涂黑。',
      '2. 回答选择题时，选出每小题答案以后，用2B铅笔把答题卡上对应题目的答案标号涂黑。如需改动，用橡皮擦干净后，再选其它答案标号涂黑。回答非选择题时，将答案写在答题卡上指定区域内，超出答题区域的答案无效。',
      '3. 正确填涂试卷类型，否则答案无效。',
      '4. 答题卡保持卡面整洁，不要折叠和弄破。'
    ].join('\n'),
    footNote: '请在各题目的答题区域内作答，超出黑色矩形边框限定区域的答案无效',
    theme: '#e8318f',
    mono: false,
    numberStyle: 'cn',       /* cn 一、二、 | part 第一部分 | none 无编号 */
    notesCols: 25,

    sections: [
      { kind: 'choice', title: '选择题', start: 1, count: 11, options: 4, perRow: 3 },
      { kind: 'blank', title: '填空题', start: 12, count: 3, perRow: 3 },
      { kind: 'essay', title: '解答题', start: 15, count: 5, scores: '13,15,15,17,17', pages: '1,1,1,1,2' }
    ]
  };

  /* ── 现成模板 ─────────────────────────────────────────────────────────── */
  var PRESETS = {
    math: {
      name: '数学（标准）',
      cfg: {
        examName: '普通高等学校招生全国统一考试', cardName: '数学答题卡',
        sections: [
          { kind: 'choice', title: '选择题', start: 1, count: 11, options: 4, perRow: 3 },
          { kind: 'blank', title: '填空题', start: 12, count: 3, perRow: 3 },
          { kind: 'essay', title: '解答题', start: 15, count: 5, scores: '13,15,15,17,17', pages: '1,1,1,1,2' }
        ]
      }
    },
    chinese: {
      name: '语文（含作文）',
      cfg: {
        examName: '普通高等学校招生全国统一考试', cardName: '语文答题卡',
        sections: [
          { kind: 'choice', title: '现代文阅读', start: 1, count: 9, options: 4, perRow: 3 },
          { kind: 'blank', title: '古诗文默写', start: 10, count: 6, perRow: 3 },
          { kind: 'essay', title: '语言文字运用', start: 16, count: 2, scores: '', pages: '1,1' },
          { kind: 'essay', title: '作文', start: 18, count: 1, scores: '60', pages: '2', newPage: true }
        ]
      }
    },
    college: {
      name: '大学期末',
      cfg: {
        examName: '期末考试', cardName: '答题卡',
        infoLabels: ['学院', '班级', '姓名', '学号'],
        sections: [
          { kind: 'choice', title: '单项选择题', start: 1, count: 20, options: 4, perRow: 4 },
          { kind: 'choice', title: '多项选择题', start: 21, count: 5, options: 4, perRow: 4 },
          { kind: 'blank', title: '填空题', start: 26, count: 6, perRow: 3 },
          { kind: 'essay', title: '简答题', start: 32, count: 3, scores: '10,10,10', pages: '1,1,1' }
        ]
      }
    },
    plain: {
      name: '空白模板',
      cfg: {
        examName: 'Answer Sheet', cardName: '答题卡', showNotes: false,
        sections: [{ kind: 'essay', title: '作答区', start: 1, count: 1, scores: '', pages: '1' }]
      }
    }
  };

  /* ── 小工具 ───────────────────────────────────────────────────────────── */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function n2(v) { return (Math.round(v * 100) / 100).toFixed(2); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function int(v, d) { var n = parseInt(v, 10); return isNaN(n) ? d : n; }
  function num(v, d) { var n = parseFloat(v); return isNaN(n) ? d : n; }
  function parseList(v) {
    return String(v || '').split(/[,，\s]+/).filter(function (s) { return s !== ''; });
  }
  function cnNumber(n) {
    if (n <= 10) return CN[n - 1] || String(n);
    if (n < 20) return '十' + CN[n - 11];
    var t = Math.floor(n / 10), u = n % 10;
    return CN[t - 1] + '十' + (u ? CN[u - 1] : '');
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ── 配置归一化：缺字段 / 旧存档 / API 调用都能安全渲染 ────────────────── */
  function normalize(cfg) {
    var raw = cfg || {};
    var out = clone(DEFAULTS);
    var k;
    for (k in raw) {
      if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
      if (k === 'sections' || k === 'infoFields' || k === 'infoLabels') continue;
      if (raw[k] != null) out[k] = raw[k];
    }

    out.examName = String(out.examName == null ? '' : out.examName);
    out.cardName = out.cardName == null || out.cardName === '' ? DEFAULTS.cardName : String(out.cardName);
    out.footNote = out.footNote == null ? DEFAULTS.footNote : String(out.footNote);
    out.notesTitle = out.notesTitle == null ? DEFAULTS.notesTitle : String(out.notesTitle);
    out.notesBody = out.notesBody == null ? DEFAULTS.notesBody : String(out.notesBody);
    out.theme = /^#[0-9a-fA-F]{6}$/.test(String(out.theme)) ? String(out.theme) : DEFAULTS.theme;
    out.mono = !!out.mono;
    out.showMarks = out.showMarks !== false;
    out.showExtras = out.showExtras !== false;
    out.showNotes = out.showNotes !== false;
    out.numberStyle = ['cn', 'part', 'none'].indexOf(out.numberStyle) >= 0 ? out.numberStyle : 'cn';
    out.idDigits = clamp(int(out.idDigits, 10), 4, 16);
    out.notesCols = clamp(int(out.notesCols, 27), 18, 40);

    var fields = [], labels = [];
    for (k = 0; k < 4; k++) {
      fields.push(Array.isArray(raw.infoFields) && raw.infoFields[k] != null ? !!raw.infoFields[k] : DEFAULTS.infoFields[k]);
      labels.push(Array.isArray(raw.infoLabels) && raw.infoLabels[k] != null ? String(raw.infoLabels[k]) : DEFAULTS.infoLabels[k]);
    }
    out.infoFields = fields;
    out.infoLabels = labels;

    var list = Array.isArray(raw.sections) ? raw.sections : DEFAULTS.sections;
    out.sections = list.map(function (s, i) { return normSection(s, i); });
    return out;
  }

  function normSection(s, i) {
    s = s || {};
    var kind = s.kind === 'blank' || s.kind === 'essay' ? s.kind : 'choice';
    var dflt = kind === 'choice' ? '选择题' : kind === 'blank' ? '填空题' : '简答题';
    return {
      id: s.id || ('s' + i),
      kind: kind,
      title: s.title != null && s.title !== '' ? String(s.title) : dflt,
      prefix: s.prefix != null ? String(s.prefix) : '',
      start: clamp(int(s.start, 1), 1, 999),
      count: clamp(int(s.count, kind === 'choice' ? 10 : kind === 'blank' ? 5 : 3), 0, 200),
      options: clamp(int(s.options, 4), 2, 8),
      perRow: clamp(int(s.perRow, 3), 1, 6),
      scores: s.scores == null ? '' : String(s.scores),
      pages: s.pages == null ? '' : String(s.pages),
      ruled: !!s.ruled,
      lineGap: clamp(num(s.lineGap, 8.5), 5, 20),
      newPage: !!s.newPage
    };
  }

  /* ── 注意事项：一行一条，数字开头自动编号，超长折行（标点不回行首） ────── */
  function buildNotes(cfg) {
    var out = [], limit = cfg.notesCols;
    String(cfg.notesBody || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/\s+$/, '');
      if (!line.trim()) return;
      var m = line.match(/^\s*(\d+)\s*[.、．]\s*(.*)$/);
      var no = m ? m[1] + '.' : '';
      var text = m ? m[2] : line.replace(/^\s+/, '');
      var chunks = [], cur = '';
      for (var i = 0; i < text.length; i++) {
        var ch = text[i];
        if (cur.length >= limit && !/[，。、；：！？）】”’]/.test(ch)) { chunks.push(cur); cur = ''; }
        cur += ch;
      }
      if (cur) chunks.push(cur);
      chunks.forEach(function (c, i) { out.push({ no: i === 0 ? no : '', text: c }); });
    });
    return out;
  }

  function notesHeight(rows) {
    return Math.max(24, Math.min(49.9, 47.89 + (rows - 9) * 4.58));
  }

  /* ── 版面流 ───────────────────────────────────────────────────────────── */
  function sectionHead(cfg, index, s) {
    if (s.prefix) return s.prefix + s.title;
    if (cfg.numberStyle === 'none') return s.title;
    if (cfg.numberStyle === 'part') return '第' + cnNumber(index) + '部分  ' + s.title;
    return cnNumber(index) + '、' + s.title;
  }

  function layout(cfg) {
    cfg = normalize(cfg);
    var pages = [];
    var page = null, cursor = 0;

    var noteRows = buildNotes(cfg);
    var notesBottom = cfg.showNotes ? P.noteTop + notesHeight(noteRows.length) : 0;
    var extrasBottom = cfg.showExtras ? P.extrasBottom : 0;
    /* 考生号表格底部（115.27）是首屏不可侵入的下界 */
    var firstFrameTop = Math.max(P.firstFrameTop, notesBottom + 4.09, extrasBottom + 4.09);
    var firstHead = firstFrameTop + 1.92;

    function newPage() {
      page = {
        blocks: [],
        first: pages.length === 0,
        frameTop: pages.length === 0 ? firstFrameTop : P.contFrameTop
      };
      page.frameH = P.frameBottom - page.frameTop;
      pages.push(page);
      cursor = pages.length === 1 ? firstHead : P.contHead;
    }
    newPage();

    var visible = cfg.sections.filter(function (s) { return s.count > 0; });
    visible.forEach(function (s, i) {
      var head = sectionHead(cfg, i + 1, s);
      if (s.newPage && page.blocks.length) newPage();
      if (s.kind === 'essay') essayFlow(s, head);
      else rowsFlow(s, head);
    });

    function rowsFlow(s, head) {
      var choice = s.kind === 'choice';
      var rowH = choice ? P.row.choiceH : P.row.blankH;
      var pad = choice ? P.row.choicePad : P.row.blankPad;
      var rows = Math.ceil(s.count / s.perRow);
      var done = 0, part = 0;

      while (done < rows) {
        var boxTop = cursor + P.headGap;
        var avail = P.bottom - boxTop;
        var maxRows = Math.floor((avail - pad) / rowH);
        if (maxRows < 1) { newPage(); continue; }
        var take = Math.min(rows - done, maxRows);
        var h = pad + take * rowH;
        page.blocks.push({
          kind: s.kind, section: s, head: head + (part ? '（续）' : ''),
          rowFrom: done, rowTo: done + take, part: part, top: boxTop, h: h
        });
        done += take;
        cursor = boxTop + h + P.blockGap;
        if (done < rows) { newPage(); part++; }
      }
    }

    function essayFlow(s, head) {
      var scores = parseList(s.scores), pageList = parseList(s.pages);
      for (var i = 0; i < s.count; i++) {
        var pagesQ = clamp(int(pageList[i] || pageList[0] || 1, 1), 1, 4);
        for (var p = 0; p < pagesQ; p++) {
          var boxTop = cursor + P.headGap;
          var avail = P.bottom - boxTop;
          if (avail < P.minEssay) {
            newPage();
            boxTop = cursor + P.headGap;
            avail = P.bottom - boxTop;
          }
          var first = (i === 0 && p === 0);
          page.blocks.push({
            kind: 'essay', section: s, head: first ? head : '',
            qNo: s.start + i, score: scores[i] || '', cont: p > 0,
            top: boxTop, h: avail
          });
          cursor = P.bottom + P.blockGap;
          if (p < pagesQ - 1) newPage();
        }
        if (i < s.count - 1) newPage();
      }
    }

    return {
      pages: pages,
      total: pages.length,
      firstFrameTop: firstFrameTop,
      notesRows: noteRows,
      notesHeight: notesHeight(noteRows.length),
      sections: visible
    };
  }

  /* ── 片段渲染 ─────────────────────────────────────────────────────────── */
  function marksHTML() {
    var out = '<i class="mark corner c-tl"></i><i class="mark corner c-tr"></i>' +
      '<i class="mark corner c-bl"></i><i class="mark corner c-br"></i><div class="dash-row">';
    for (var i = 0; i < 18; i++) out += '<i></i>';
    out += '</div><div class="side-marks side-left">';
    var tops = [0, 5.01, 10.02, 15.04, 20.05, 25.06, 30.07, 35.08, 40.10, 45.09, 65.72, 71.28, 76.85, 82.41];
    for (i = 0; i < tops.length; i++) out += '<i style="top:' + n2(tops[i]) + 'mm"></i>';
    out += '</div><div class="side-marks side-right">';
    for (i = 0; i < tops.length; i++) out += '<i style="top:' + n2(tops[i]) + 'mm"></i>';
    return out + '</div>';
  }

  function infoHTML(cfg) {
    var on = [];
    for (var i = 0; i < 4; i++) if (cfg.infoFields[i]) on.push(i);
    if (!on.length) return '';

    var isDefault = on.length === 4 && cfg.infoLabels.join('|') === '试室号|座位号|姓名|班级';
    var fixed = [
      { l: 21.67, u: 36.54, w: 19.86 },
      { l: 60.00, u: 75.10, w: 19.86 },
      { l: 97.72, u: 109.16, w: 31.90 },
      { l: 145.62, u: 156.75, w: 31.90 }
    ];
    var out = '<div class="info-row">', x = 21.67, span = 154.23, gap = 4.0;

    if (!isDefault) {
      var labelW = on.map(function (i) { return Math.max(8, cfg.infoLabels[i].length * 3.2 + 1.2); });
      var sum = labelW.reduce(function (a, b) { return a + b; }, 0);
      var lineW = Math.max(10, (span - sum - gap * (on.length - 1)) / on.length);
      on.forEach(function (idx, k) {
        var lx = x, ux = x + labelW[k] + 0.4;
        out += '<div class="info-label" style="left:' + n2(lx) + 'mm">' + esc(cfg.infoLabels[idx]) + '：</div>';
        out += '<i class="info-line" style="left:' + n2(ux) + 'mm;width:' + n2(lineW) + 'mm"></i>';
        x = ux + lineW + gap;
      });
      return out + '</div>';
    }

    on.forEach(function (idx) {
      var f = fixed[idx];
      out += '<div class="info-label" style="left:' + n2(f.l) + 'mm">' + esc(cfg.infoLabels[idx]) + '：</div>';
      out += '<i class="info-line" style="left:' + n2(f.u) + 'mm;width:' + n2(f.w) + 'mm"></i>';
    });
    return out + '</div>';
  }

  function notesHTML(cfg, h) {
    var rows = buildNotes(cfg);
    var html = '<section class="notes" style="height:' + n2(h) + 'mm">' +
      '<div class="notes-title">' + esc(cfg.notesTitle) + '</div><div class="notes-list">';
    rows.forEach(function (r) {
      html += '<div class="n-row">' + (r.no ? '<b class="n-no">' + esc(r.no) + '</b>' : '') + esc(r.text) + '</div>';
    });
    return html + '</div></section>';
  }

  function idHTML(cfg) {
    var i, d, cols = '', cells = '', digits = '';
    for (d = 0; d < 10; d++) digits += '<span>[' + d + ']</span>';
    for (i = 0; i < cfg.idDigits; i++) {
      cols += '<i></i>';
      cells += '<div class="id-col">' + digits + '</div>';
    }
    return '<section class="id-grid">' +
      '<div class="id-head">考生号</div>' +
      '<div class="id-write">' + cols + '</div>' +
      '<div class="id-bubbles">' + cells + '</div>' +
      '</section>';
  }

  function extrasHTML() {
    return '<section class="type-box tb-type">' +
      '<div class="tb-title" style="left:2.60mm;top:.20mm">试卷类型：</div>' +
      '<div class="tb-text" style="left:2.60mm;top:6.70mm">试卷 A</div>' +
      '<i class="checkbox" style="left:14.66mm;top:7.34mm"></i>' +
      '<div class="tb-text" style="left:2.60mm;top:13.20mm">试卷 B</div>' +
      '<i class="checkbox" style="left:14.66mm;top:13.15mm;height:3.0mm"></i>' +
      '</section>' +
      '<section class="type-box tb-sample">' +
      '<div class="tb-title" style="left:2.80mm;top:.20mm">填涂样例：</div>' +
      '<div class="tb-text" style="left:2.80mm;top:6.70mm">正确填涂：</div>' +
      '<i class="fill-demo" style="left:17.25mm;top:7.98mm"></i>' +
      '<div class="tb-text" style="left:2.80mm;top:13.20mm">错误填涂：</div>' +
      '<i class="check-demo" style="left:16.88mm;top:12.45mm"></i>' +
      '<i class="bar-demo" style="left:23.38mm;top:13.36mm"><b></b></i>' +
      '</section>' +
      '<section class="type-box tb-absent">' +
      '<div class="tb-title" style="left:1.50mm;top:1.80mm">缺考标记</div>' +
      '<i class="checkbox" style="left:5.80mm;top:10.02mm;height:3.0mm"></i>' +
      '</section>';
  }

  function choiceGeo(s) {
    var optW = 5.4, qnoW = 5.55;
    var groupW0 = (s.options - 1) * 7.49 + optW;
    var pitch = Math.min(50.48, (P.boxW - 2 - 10.35 - groupW0) / Math.max(1, s.perRow - 1));
    pitch = Math.max(pitch, 18);
    var optPitch = Math.min(7.49, (pitch - qnoW - 1.2 - optW) / Math.max(1, s.options - 1));
    optPitch = Math.max(optPitch, 4.0);
    var qPitch = pitch - 0.28;
    if (s.perRow === 3 && s.options === 4) { pitch = 50.48; qPitch = 50.20; optPitch = 7.49; }
    return { pitch: pitch, qPitch: qPitch, optPitch: optPitch };
  }

  function choiceBlockHTML(b) {
    var s = b.section, g = choiceGeo(s);
    var top = b.top - P.headGap;
    var html = '<h2 class="sec-head" style="top:' + n2(top) + 'mm">' + esc(b.head) + '</h2>' +
      '<section class="sec-box box-choice" style="top:' + n2(b.top) + 'mm;height:' + n2(b.h) + 'mm">';
    var letters = 'ABCDEFGH';
    var rows = Math.ceil(s.count / s.perRow);
    for (var r = b.rowFrom; r < b.rowTo; r++) {
      var rowTop = 2.51 + (r - b.rowFrom) * P.row.choiceH;
      html += '<div class="choice-row" style="top:' + n2(rowTop) + 'mm">';
      for (var c = 0; c < s.perRow; c++) {
        /* 逐列向下编号：1..4 / 5..8 / 9..11，与答题卡习惯一致 */
        var no = s.start + c * rows + r;
        if (no >= s.start + s.count) continue;
        var qx = 4.80 + c * g.qPitch;
        var ox = 10.35 + c * g.pitch;
        html += '<span class="qno" style="left:' + n2(qx) + 'mm">' + no + '</span>';
        for (var k = 0; k < s.options; k++) {
          html += '<span class="opt" style="left:' + n2(ox + k * g.optPitch) + 'mm">[' + letters[k] + ']</span>';
        }
      }
      html += '</div>';
    }
    return html + '</section>';
  }

  function blankBlockHTML(b) {
    var s = b.section;
    var cellW = P.boxW / s.perRow;
    var lineW = Math.min(42.30, cellW - 9.5);
    var html = '<h2 class="sec-head" style="top:' + n2(b.top - P.headGap) + 'mm">' + esc(b.head) + '</h2>' +
      '<section class="sec-box box-fill" style="top:' + n2(b.top) + 'mm;height:' + n2(b.h) + 'mm">';
    for (var r = b.rowFrom; r < b.rowTo; r++) {
      var rowTop = 5.90 + (r - b.rowFrom) * P.row.blankH;
      html += '<div class="fill-row" style="top:' + n2(rowTop) + 'mm">';
      for (var c = 0; c < s.perRow; c++) {
        var no = s.start + r * s.perRow + c;
        if (no >= s.start + s.count) break;
        var x = c * cellW;
        html += '<span class="fno" style="left:' + n2(x + 3.55) + 'mm">' + no + '.</span>' +
          '<i class="fline" style="left:' + n2(x + 8.15) + 'mm;width:' + n2(lineW) + 'mm"></i>';
      }
      html += '</div>';
    }
    return html + '</section>';
  }

  function essayBlockHTML(b) {
    var head = b.head
      ? '<h2 class="sec-head" style="top:' + n2(b.top - P.headGap) + 'mm">' + esc(b.head) + '</h2>'
      : '';
    var title = b.qNo + '.' + (b.score !== '' ? '（' + b.score + ' 分）' : '') + (b.cont ? '（续）' : '');
    var html = head + '<section class="sec-box box-subj" style="top:' + n2(b.top) + 'mm;height:' + n2(b.h) + 'mm">' +
      '<div class="q-title">' + esc(title) + '</div>';
    if (b.section.ruled) {
      var gap = b.section.lineGap;
      var room = b.h - 11.5;
      var count = Math.max(1, Math.floor(room / gap));
      html += '<div class="wlines" style="top:9.6mm;height:' + n2(count * gap) + 'mm">';
      for (var i = 0; i < count; i++) html += '<i style="top:' + n2(i * gap) + 'mm"></i>';
      html += '</div>';
    }
    return html + '</section>';
  }

  function blockHTML(b) {
    if (b.kind === 'choice') return choiceBlockHTML(b);
    if (b.kind === 'blank') return blankBlockHTML(b);
    return essayBlockHTML(b);
  }

  function footHTML(cfg) {
    return '<div class="frame-note">' + esc(cfg.footNote) + '</div>';
  }
  function pageNumHTML(cfg, no, total) {
    return '<div class="page-num">' + esc(cfg.cardName) + '第 ' + no + ' 页（共 ' + total + ' 页）</div>';
  }

  function sheetHTML(cfg, page, no, total) {
    var cls = 'sheet' + (cfg.mono ? ' theme-mono' : '') + (cfg.showMarks ? '' : ' no-marks');
    var html = '<article class="' + cls + '" style="--pink:' + esc(cfg.theme) + '">' + marksHTML();

    if (page.first) {
      if (cfg.examName) {
        html += '<h1 class="exam-name">' + esc(cfg.examName) + '</h1>' +
          '<div class="exam-subject">' + esc(cfg.cardName) + '</div>';
      } else {
        html += '<div class="exam-subject" style="top:14.50mm">' + esc(cfg.cardName) + '</div>';
      }
      html += infoHTML(cfg);
      if (cfg.showNotes) html += notesHTML(cfg, notesHeight(buildNotes(cfg).length));
      html += idHTML(cfg);
      if (cfg.showExtras) html += extrasHTML();
    } else {
      html += '<div class="p-head"><span class="p-head-title">' + esc(cfg.cardName) + '</span>' +
        '<span class="p-head-page">第 ' + no + ' 页（共 ' + total + ' 页）</span></div>' +
        '<i class="p-rule"></i>';
    }

    html += '<div class="answer-frame" style="top:' + n2(page.frameTop) + 'mm;height:' + n2(page.frameH) + 'mm"></div>';
    page.blocks.forEach(function (b) { html += blockHTML(b); });
    html += footHTML(cfg) + pageNumHTML(cfg, no, total) + '</article>';
    return html;
  }

  function renderAll(cfg) {
    cfg = normalize(cfg);
    var plan = layout(cfg);
    var html = '';
    for (var i = 0; i < plan.pages.length; i++) {
      html += sheetHTML(cfg, plan.pages[i], i + 1, plan.total);
    }
    return { html: html, total: plan.total, plan: plan, cfg: cfg };
  }

  return {
    P: P,
    DEFAULTS: DEFAULTS,
    PRESETS: PRESETS,
    normalize: normalize,
    layout: layout,
    renderAll: renderAll,
    buildNotes: buildNotes,
    sectionHead: sectionHead,
    cnNumber: cnNumber,
    esc: esc
  };
}));
