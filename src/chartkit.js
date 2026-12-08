/* LC CV Chart Kit — shared renderer used by the Tableau viz extension and the HTML preview.
   Rows are normalized: {label, group, value, start, end, detail, url}  */
(function (global) {
  'use strict';

  // ---------- Theme (Poppins + .twb blues on Viz Assets cards) ----------
  var THEME = {
    font: "'Poppins', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif",
    ink: '#111827', ink2: '#374151', muted: '#6b7280', faint: '#9ca3af',
    grid: '#e5e7eb', track: '#e8ebf1', border: '#e5e7eb', bg: '#ffffff',
    accent: '#1473fd', accentSoft: '#eef4ff'
  };
  // Category colours carried over from the workbook's "Pokédex Types" mapping, made distinct.
  var CATEGORY_COLORS = {
    'Data Visualization & Design': '#7467e6',
    'Data Analytics & Reporting': '#1473fd',
    'Data Platforms & Databases': '#80cafa',
    'Data Engineering & AI': '#8bca65',
    'Consulting & Leadership': '#8b99f8',
    'BI Tools & Productivity': '#5297f8',
    'XeoMatrix': '#1473fd',
    'SC DEW': '#8b99f8'
  };
  var PALETTES = {
    twb: ['#1473fd', '#7467e6', '#80cafa', '#8bca65', '#8b99f8', '#5297f8', '#e29de9', '#f7ce55', '#ec6298', '#aaaaba', '#eb5435', '#6666b6'],
    uikit: ['#3b82f6', '#8b5cf6', '#06b6d4', '#10b981', '#f97316', '#ef4444', '#a3e635', '#f472b6', '#eab308', '#64748b'],
    blues: ['#0b4fb3', '#1473fd', '#5297f8', '#80cafa', '#8b99f8', '#7467e6', '#b9c7fb', '#c9e8fd']
  };
  var BAND_ORDER = ['Expert', 'Advanced', 'Proficient', 'Working', 'Practical'];
  var BAND_COLORS = { Expert: '#0b4fb3', Advanced: '#1473fd', Proficient: '#5297f8', Working: '#80cafa', Practical: '#c9e8fd' };

  var DEFAULTS = {
    chartType: 'ranking', title: '', subtitle: '', badge: '', showCard: 'true',
    palette: 'twb', fontFamily: 'Poppins', valueFormat: 'auto', topN: '8',
    showFilter: 'true', maxValue: '5', accent: '#1473fd', colorMode: 'group', showLegend: 'true', centerImage: '', showImages: 'true', decimals: '1', iconStyle: 'tiles', iconSize: '', tileWidth: '128', holeSize: '', ringGap: '2', sunburstLegend: 'false'
  };

  function opt(s, k) { return (s && s[k] != null && s[k] !== '') ? s[k] : DEFAULTS[k]; }
  function isTrue(v) { return v === true || v === 'true'; }

  // ---------- Formatting ----------
  function fmt(v, mode) {
    if (v == null || isNaN(v)) return '';
    switch (mode) {
      case 'stars': return (+v).toFixed(1) + ' ★';
      case 'int': return d3.format(',')(Math.round(v));
      case 'dec1': return (+v).toFixed(1);
      case 'pct': return d3.format('.0%')(v);
      default:
        if (Math.abs(v) >= 1e4) return d3.format('.3~s')(v).replace('G', 'B');
        if (Math.abs(v) >= 1000) return d3.format(',')(Math.round(v));
        return Number.isInteger(+v) ? String(v) : (+v).toFixed(1);
    }
  }
  function stars(n) { n = Math.round(n || 0); return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
  function toDate(v) {
    if (v == null || v === '' || v === '%null%') return null;
    if (v instanceof Date) return v;
    if (typeof v === 'number') return new Date(v);
    var s = String(v);
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    var d = new Date(s); return isNaN(d) ? null : d;
  }

  // ---------- Colour ----------
  function colorScale(keys, s) {
    var pal = PALETTES[opt(s, 'palette')] || PALETTES.twb;
    var i = 0, map = {};
    keys.forEach(function (k) {
      if (opt(s, 'palette') === 'twb' && CATEGORY_COLORS[k]) map[k] = CATEGORY_COLORS[k];
      else map[k] = pal[i++ % pal.length];
    });
    return function (k) { return map[k] || pal[0]; };
  }
  function tint(hex, a) { var c = d3.color(hex); c.opacity = a; return c.formatRgb(); }
  function mix(hex, w) { return d3.interpolateRgb(hex, '#ffffff')(w); }

  // ---------- Safe markup (no innerHTML) ----------
  // Renders the tiny markup the kit emits (<b>, <br>, <span style="opacity:..">, <img class src>)
  // with createElement/textContent. Everything else is text. Values are already esc()'d.
  function decode(t) { return t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&'); }
  function renderMarkup(node, str) {
    while (node.firstChild) node.removeChild(node.firstChild);
    var stack = [node], re = /<(\/?)(b|br|span|img)\b([^>]*)>/gi, last = 0, m;
    var cur = function () { return stack[stack.length - 1]; };
    var attr = function (a, n) { var mm = new RegExp(n + '="([^"]*)"').exec(a); return mm ? decode(mm[1]) : null; };
    str = String(str == null ? '' : str);
    while ((m = re.exec(str))) {
      if (m.index > last) cur().appendChild(document.createTextNode(decode(str.slice(last, m.index))));
      last = re.lastIndex;
      var tag = m[2].toLowerCase();
      if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
      if (tag === 'br') { cur().appendChild(document.createElement('br')); continue; }
      if (tag === 'img') {
        var im = document.createElement('img'); var src = attr(m[3], 'src');
        if (src) { im.className = attr(m[3], 'class') || ''; im.alt = '';
          im.addEventListener('error', function () { this.remove(); });
          im.addEventListener('load', function () { if (window.__ckTipMove) window.__ckTipMove(); });
          im.src = src; cur().appendChild(im); }
        continue;
      }
      var el = document.createElement(tag);
      if (tag === 'span') { var st = attr(m[3], 'style'); var op = st && /opacity:\s*([\d.]+)/.exec(st); if (op) el.style.opacity = op[1]; }
      cur().appendChild(el); stack.push(el);
    }
    if (last < str.length) cur().appendChild(document.createTextNode(decode(str.slice(last))));
  }

  // ---------- Tooltip ----------
  var tipEl;
  function tip() {
    if (!tipEl) {
      tipEl = d3.select('body').append('div').attr('class', 'ck-tip');
    }
    return tipEl;
  }
  function showTip(ev, html) {
    var t = tip(); if (html != null) renderMarkup(t.node(), html); t.style('opacity', 1);
    var w = t.node().offsetWidth, h = t.node().offsetHeight;
    var x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + w > window.innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > window.innerHeight - 8) y = ev.clientY - h - 14;
    t.style('left', x + 'px').style('top', y + 'px');
    window.__ckTipMove = function () { showTip(ev, null); };
  }
  function imgTip(d, s) {
    return d && d.image && isTrue(opt(s, 'showImages')) ? '<img class="ck-tipimg" src="' + esc(d.image) + '">' : '';
  }
  function hideTip() { tip().style('opacity', 0); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------- Card frame ----------
  function frame(el, s) {
    var root = d3.select(el); while (el.firstChild) el.removeChild(el.firstChild);
    var card = root.append('div').attr('class', 'ck-card' + (isTrue(opt(s, 'showCard')) ? '' : ' ck-bare'))
      .style('font-family', fontStack(s));
    var title = opt(s, 'title'), sub = opt(s, 'subtitle'), badge = opt(s, 'badge');
    if (title || badge || sub) {
      var head = card.append('div').attr('class', 'ck-head');
      var tw = head.append('div').attr('class', 'ck-titles');
      if (title) tw.append('div').attr('class', 'ck-title').text(title);
      if (sub) tw.append('div').attr('class', 'ck-sub').text(sub);
      if (badge) head.append('div').attr('class', 'ck-badge').text(badge)
        .style('color', opt(s, 'accent')).style('background', tint(opt(s, 'accent'), 0.1));
    }
    var body = card.append('div').attr('class', 'ck-body');
    return body;
  }
  function fontStack(s) {
    var f = opt(s, 'fontFamily');
    return f === 'System' ? "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" : "'" + f + "', " + THEME.font;
  }
  function size(body) {
    var n = body.node();
    return { w: Math.max(120, n.clientWidth), h: Math.max(120, n.clientHeight) };
  }
  function empty(body, msg) {
    renderMarkup(body.append('div').attr('class', 'ck-empty').node(), msg);
  }

  // ---------- Aggregation helpers ----------
  function rollMean(rows, key) {
    return d3.rollups(rows.filter(function (r) { return r.value != null; }), function (v) { return d3.mean(v, function (d) { return d.value; }); }, function (d) { return d[key]; });
  }
  function rollSum(rows, key) {
    return d3.rollups(rows, function (v) { return d3.sum(v, function (d) { return d.value == null ? 1 : d.value; }); }, function (d) { return d[key]; });
  }

  // =====================================================================
  // 1. RADAR — group = axis, value = score (averaged per axis)
  // =====================================================================
  function radar(body, rows, s) {
    var key = rows.some(function (r) { return r.group; }) ? 'group' : 'label';
    var data = rollMean(rows, key).map(function (d) { return { k: d[0], v: d[1] }; });
    if (data.length < 3) return empty(body, 'Radar needs at least <b>3 members</b> on <b>Group</b> and a measure on <b>Value</b>.');
    var max = +opt(s, 'maxValue') || d3.max(data, function (d) { return d.v; });
    var z = size(body), w = z.w, h = z.h;
    var col = colorScale(data.map(function (d) { return d.k; }), s);
    var labelPad = Math.min(95, w * 0.2);
    var R = Math.max(40, Math.min(w / 2 - labelPad, h / 2 - 60));
    var svg = body.append('svg').attr('width', w).attr('height', h);
    var g = svg.append('g').attr('transform', 'translate(' + w / 2 + ',' + (h / 2 + 6) + ')');
    var n = data.length;
    // Same angle formula as the workbook: (i)*2π/n + π/2, mirrored so it reads clockwise
    var ang = function (i) { return -(i * 2 * Math.PI / n + Math.PI / 2); };
    var pt = function (i, r) { return [r * Math.cos(ang(i)), r * Math.sin(ang(i))]; };
    var levels = Math.round(max) || 5;
    for (var L = 1; L <= levels; L++) {
      var ring = d3.range(n).map(function (i) { return pt(i, R * L / levels); });
      g.append('polygon').attr('points', ring.join(' ')).attr('fill', L === levels ? '#fbfcff' : 'none')
        .attr('stroke', L === levels ? '#dfe3ea' : '#e6e9ef').attr('stroke-width', L === levels ? 2 : 1)
        .attr('stroke-dasharray', L === levels ? null : '4 4').lower();
    }
    d3.range(n).forEach(function (i) {
      var p = pt(i, R);
      g.append('line').attr('x2', p[0]).attr('y2', p[1]).attr('stroke', '#e6e9ef');
    });
    // twb "Skill Point Highlight": a point at each level up to CEILING(avg)
    data.forEach(function (d, i) {
      var c = Math.ceil(d.v - 1e-9);
      for (var L = 1; L <= levels; L++) {
        var p = pt(i, R * L / levels);
        g.append('circle').attr('cx', p[0]).attr('cy', p[1]).attr('r', 3)
          .attr('fill', L <= c ? mix(col(d.k), 0.45) : '#e3e7ee');
      }
    });
    var shape = data.map(function (d, i) { return pt(i, R * Math.min(d.v, max) / max); });
    var zero = data.map(function () { return [0, 0]; });
    var poly = g.append('polygon').attr('points', zero.join(' '))
      .attr('fill', tint(opt(s, 'accent'), 0.14)).attr('stroke', opt(s, 'accent')).attr('stroke-width', 2.25).attr('stroke-linejoin', 'round');
    poly.transition().duration(700).ease(d3.easeCubicOut).attr('points', shape.join(' '));
    g.selectAll('.ck-rdot').data(data).join('circle').attr('class', 'ck-rdot')
      .attr('r', 6).attr('fill', function (d) { return col(d.k); }).attr('stroke', '#fff').attr('stroke-width', 2)
      .attr('cx', 0).attr('cy', 0)
      .on('mousemove', function (ev, d) { showTip(ev, '<b>' + esc(d.k) + '</b><br>' + fmt(d.v, 'dec1') + ' / ' + max + '  ' + stars(d.v)); })
      .on('mouseleave', hideTip)
      .transition().duration(700).ease(d3.easeCubicOut)
      .attr('cx', function (d, i) { return shape[i][0]; }).attr('cy', function (d, i) { return shape[i][1]; });
    // Labels (split on " &" like the workbook's Skill Category Labels calc)
    data.forEach(function (d, i) {
      var p = pt(i, R + 18), cos = Math.cos(ang(i));
      var anchor = Math.abs(cos) < 0.2 ? 'middle' : (cos > 0 ? 'start' : 'end');
      var parts = d.k.indexOf(' &') > 0 ? [d.k.split(' &')[0], '& ' + d.k.split(' &')[1].trim()] : [d.k];
      var sin = Math.sin(ang(i));
      var lineH = 15, total = (parts.length + 1) * lineH;
      var y0 = sin < -0.5 ? p[1] - total + 8 : (sin > 0.5 ? p[1] + 6 : p[1] - total / 2 + 10);
      var t = g.append('text').attr('text-anchor', anchor).attr('x', p[0]).attr('y', y0)
        .style('font-size', '11.5px').style('fill', THEME.ink2).style('font-weight', 500);
      parts.forEach(function (pp, j) { t.append('tspan').attr('x', p[0]).attr('dy', j ? lineH : 0).text(pp); });
      t.append('tspan').attr('x', p[0]).attr('dy', lineH).style('fill', col(d.k)).style('font-weight', 700).text(fmt(d.v, 'dec1') + ' ★');
    });
  }

  // =====================================================================
  // 2. TOP-N RANKING — label, value, group (pills), detail (sub-label)
  // =====================================================================
  function ranking(body, rows, s, state) {
    var data = rows.filter(function (r) { return r.value != null; });
    if (!data.length) return empty(body, 'Put a dimension on <b>Label</b> and a measure on <b>Value</b>.');
    var groups = Array.from(new Set(data.map(function (r) { return r.group; }).filter(Boolean)));
    var col = colorScale(groups, s);
    state.filter = state.filter && groups.indexOf(state.filter) >= 0 ? state.filter : 'All';
    if (groups.length > 1 && isTrue(opt(s, 'showFilter'))) {
      var pills = body.append('div').attr('class', 'ck-pills');
      ['All'].concat(groups).forEach(function (gname) {
        pills.append('button').attr('class', 'ck-pill' + (state.filter === gname ? ' on' : ''))
          .style('background', state.filter === gname ? (gname === 'All' ? opt(s, 'accent') : col(gname)) : null)
          .text(gname).on('click', function () { state.filter = gname; state.rerender(); });
      });
    }
    var list = data.filter(function (r) { return state.filter === 'All' || r.group === state.filter; })
      .sort(function (a, b) { return b.value - a.value; });
    var holder = body.append('div').attr('class', 'ck-rank');
    var avail = holder.node().clientHeight || 400;
    var topN = Math.max(1, +opt(s, 'topN') || 8);
    var fit = Math.max(3, Math.floor(avail / 52));
    list = list.slice(0, Math.min(topN, fit));
    var max = (+opt(s, 'maxValue') && opt(s, 'valueFormat') === 'stars') ? +opt(s, 'maxValue') : d3.max(list, function (d) { return d.value; });
    var row = holder.selectAll('.ck-rrow').data(list).join('div').attr('class', 'ck-rrow')
      .on('mousemove', function (ev, d) { showTip(ev, imgTip(d, s) + '<b>' + esc(d.label) + '</b>' + (d.group ? '<br>' + esc(d.group) : '') + (d.detail ? '<br>' + esc(d.detail) : '') + '<br>' + fmt(d.value, opt(s, 'valueFormat'))); })
      .on('mouseleave', hideTip);
    row.append('div').attr('class', function (d, i) { return 'ck-rnum' + (i === 0 ? ' first' : ''); })
      .style('color', function (d, i) { return i === 0 ? opt(s, 'accent') : null; })
      .style('background', function (d, i) { return i === 0 ? tint(opt(s, 'accent'), 0.09) : null; })
      .text(function (d, i) { return i + 1; });
    var mid = row.append('div').attr('class', 'ck-rmid');
    mid.append('div').attr('class', 'ck-rlabel').text(function (d) { return d.label; });
    mid.append('div').attr('class', 'ck-rdetail').text(function (d) { return [d.detail, state.filter === 'All' ? d.group : null].filter(Boolean).join(' · '); });
    mid.append('div').attr('class', 'ck-rtrack').append('div').attr('class', 'ck-rfill')
      .style('background', function (d) { return opt(s, 'colorMode') === 'group' && d.group ? col(d.group) : opt(s, 'accent'); })
      .style('width', '0%').transition().duration(650).delay(function (d, i) { return i * 40; })
      .style('width', function (d) { return Math.max(2, 100 * d.value / max) + '%'; });
    var right = row.append('div').attr('class', 'ck-rright');
    right.append('div').attr('class', 'ck-rval').text(function (d) { return opt(s, 'valueFormat') === 'stars' ? (+d.value).toFixed(+opt(s, 'decimals')) : fmt(d.value, opt(s, 'valueFormat')); });
    right.append('div').attr('class', 'ck-rstars')
      .style('color', function (d) { return opt(s, 'valueFormat') === 'stars' ? '#f5b301' : '#10b981'; })
      .text(function (d) { return opt(s, 'valueFormat') === 'stars' ? stars(d.value) : ''; });
  }

  // =====================================================================
  // 3. GANTT — label, start, end, group (colour), detail (in-bar text)
  // =====================================================================
  function gantt(body, rows, s) {
    var data = rows.map(function (r) { return Object.assign({}, r, { s: toDate(r.start), e: toDate(r.end) || new Date() }); })
      .filter(function (r) { return r.s; }).sort(function (a, b) { return a.s - b.s; });
    if (!data.length) return empty(body, 'Gantt needs <b>Label</b>, <b>Start</b> and <b>End</b> (dates).');
    var z = size(body), w = z.w, h = z.h;
    var groups = Array.from(new Set(data.map(function (d) { return d.group; }).filter(Boolean)));
    var col = colorScale(groups.length ? groups : ['_'], s);
    var labelW = Math.min(250, Math.max(120, w * 0.27));
    var m = { t: 34, r: 16, b: 10, l: labelW };
    var x = d3.scaleTime().domain([d3.timeYear.floor(d3.min(data, function (d) { return d.s; })), d3.timeYear.ceil(d3.max(data, function (d) { return d.e; }))]).range([m.l, w - m.r]);
    var rowH = Math.min(56, (h - m.t - m.b) / data.length);
    var svg = body.append('svg').attr('width', w).attr('height', h);
    var years = x.ticks(d3.timeYear.every(1));
    svg.selectAll('.yl').data(years).join('line').attr('x1', x).attr('x2', x).attr('y1', m.t - 6).attr('y2', m.t + rowH * data.length).attr('stroke', '#edf0f4');
    svg.selectAll('.yt').data(years.slice(0, -1)).join('text').attr('x', function (d) { return (x(d) + x(d3.timeYear.offset(d, 1))) / 2; }).attr('y', m.t - 14)
      .attr('text-anchor', 'middle').style('font-size', '11px').style('font-weight', 600).style('fill', '#94a3b8').text(d3.timeFormat('%Y'));
    svg.append('text').attr('x', 0).attr('y', m.t - 14).style('font-size', '11px').style('font-weight', 600).style('fill', '#94a3b8').text('Role');
    var r = svg.selectAll('.gr').data(data).join('g').attr('transform', function (d, i) { return 'translate(0,' + (m.t + i * rowH) + ')'; });
    var fo = r.append('foreignObject').attr('x', 0).attr('y', 0).attr('width', labelW - 14).attr('height', rowH);
    var lab = fo.append('xhtml:div').attr('class', 'ck-glabel');
    lab.append('div').attr('class', 'ck-gtitle').text(function (d) { return d.label; });
    lab.append('div').attr('class', 'ck-gsub').text(function (d) { return d.group || ''; });
    var bh = Math.min(26, rowH * 0.5);
    var bar = r.append('g').style('cursor', 'default')
      .on('mousemove', function (ev, d) { showTip(ev, '<b>' + esc(d.label) + '</b>' + (d.group ? '<br>' + esc(d.group) : '') + '<br>' + d3.timeFormat('%b %Y')(d.s) + ' – ' + (toDate(d.end) ? d3.timeFormat('%b %Y')(d.e) : 'Present') + (d.detail ? '<br>' + esc(d.detail) : '')); })
      .on('mouseleave', hideTip);
    bar.append('rect').attr('x', function (d) { return x(d.s); }).attr('y', (rowH - bh) / 2).attr('height', bh).attr('rx', bh / 2)
      .attr('width', 0).attr('fill', function (d) { return mix(col(d.group || '_'), 0.82); }).attr('stroke', function (d) { return col(d.group || '_'); }).attr('stroke-width', 1.75)
      .transition().duration(700).attr('width', function (d) { return Math.max(bh, x(d.e) - x(d.s)); });
    bar.append('text').attr('x', function (d) { return x(d.s) + 12; }).attr('y', rowH / 2 + 4)
      .style('font-size', '11px').style('font-weight', 600).style('fill', function (d) { return d3.color(col(d.group || '_')).darker(0.9); })
      .text(function (d) { var lbl = d.detail || ''; return (x(d.e) - x(d.s)) > lbl.length * 6.4 + 18 ? lbl : ''; });
    var now = new Date();
    if (now <= x.domain()[1]) {
      svg.append('line').attr('x1', x(now)).attr('x2', x(now)).attr('y1', m.t - 4).attr('y2', m.t + rowH * data.length).attr('stroke', opt(s, 'accent')).attr('stroke-dasharray', '3 3');
      svg.append('text').attr('x', x(now)).attr('y', m.t + rowH * data.length + 12).attr('text-anchor', 'middle').style('font-size', '10px').style('fill', opt(s, 'accent')).style('font-weight', 600).text('Today');
    }
  }

  // =====================================================================
  // 4. SANKEY — group = source, label = target, value = link weight
  // =====================================================================
  function sankey(body, rows, s) {
    if (!d3.sankey) return empty(body, 'd3-sankey not loaded.');
    var links = d3.rollups(rows.filter(function (r) { return r.group && r.label; }), function (v) { return d3.sum(v, function (d) { return d.value == null ? 1 : d.value; }); }, function (d) { return d.group; }, function (d) { return d.label; });
    var L = [];
    links.forEach(function (a) { a[1].forEach(function (b) { if (b[1] > 0) L.push({ source: 's:' + a[0], target: 't:' + b[0], value: b[1] }); }); });
    if (!L.length) return empty(body, 'Sankey needs a source on <b>Group</b>, a target on <b>Label</b> and a measure on <b>Value</b>.');
    var nodes = Array.from(new Set(L.map(function (l) { return l.source; }).concat(L.map(function (l) { return l.target; })))).map(function (id) { return { id: id, name: id.slice(2), side: id[0] }; });
    var z = size(body), w = z.w, h = z.h;
    var srcOrder = Array.from(new Set(rows.map(function (r) { return r.group; })));
    var tgtNames = nodes.filter(function (n) { return n.side === 't'; }).map(function (n) { return n.name; });
    var colT = colorScale(tgtNames, s);
    var colS = colorScale(srcOrder, Object.assign({}, s, { palette: 'blues' }));
    var lw = Math.min(230, w * 0.26), rw = Math.min(210, w * 0.24);
    var sk = d3.sankey().nodeId(function (d) { return d.id; }).nodeWidth(12).nodePadding(Math.max(8, Math.min(18, h / 30)))
      .nodeSort(function (a, b) { return a.side === 's' ? srcOrder.indexOf(a.name) - srcOrder.indexOf(b.name) : b.value - a.value; })
      .extent([[lw, 8], [w - rw, h - 8]]);
    var graph = sk({ nodes: nodes.map(function (d) { return Object.assign({}, d); }), links: L.map(function (d) { return Object.assign({}, d); }) });
    var nodeColor = function (n) { return n.side === 's' ? colS(n.name) : colT(n.name); };
    var svg = body.append('svg').attr('width', w).attr('height', h);
    var total = d3.sum(graph.links, function (l) { return l.value; });
    var lk = svg.append('g').attr('fill', 'none').selectAll('path').data(graph.links).join('path')
      .attr('d', d3.sankeyLinkHorizontal()).attr('stroke', function (l) { return nodeColor(l.target); })
      .attr('stroke-opacity', 0.32).attr('stroke-width', function (l) { return Math.max(1.5, l.width); })
      .style('mix-blend-mode', 'multiply')
      .on('mousemove', function (ev, l) { d3.select(this).attr('stroke-opacity', 0.6); showTip(ev, '<b>' + esc(l.source.name) + '</b> → <b>' + esc(l.target.name) + '</b><br>' + fmt(l.value, 'int') + ' skills'); })
      .on('mouseleave', function () { d3.select(this).attr('stroke-opacity', 0.32); hideTip(); });
    lk.attr('stroke-dasharray', function () { var len = this.getTotalLength(); return len + ' ' + len; })
      .attr('stroke-dashoffset', function () { return this.getTotalLength(); })
      .transition().duration(900).attr('stroke-dashoffset', 0);
    var nd = svg.append('g').selectAll('g').data(graph.nodes).join('g');
    nd.append('rect').attr('x', function (d) { return d.x0; }).attr('y', function (d) { return d.y0; })
      .attr('width', function (d) { return d.x1 - d.x0; }).attr('height', function (d) { return Math.max(2, d.y1 - d.y0); })
      .attr('rx', 4).attr('fill', nodeColor)
      .on('mousemove', function (ev, d) { showTip(ev, '<b>' + esc(d.name) + '</b><br>' + fmt(d.value, 'int') + ' skills · ' + d3.format('.0%')(d.value / total)); })
      .on('mouseleave', hideTip);
    nd.each(function (d) {
      var g = d3.select(this), left = d.side === 's';
      var x = left ? d.x0 - 10 : d.x1 + 10, cy = (d.y0 + d.y1) / 2;
      var maxW = left ? lw - 14 : rw - 14;
      var t = g.append('text').attr('x', x).attr('y', cy - 2).attr('text-anchor', left ? 'end' : 'start')
        .style('font-size', '12px').style('font-weight', 600).style('fill', THEME.ink);
      wrapInto(t, d.name, maxW, x, 14);
      g.append('text').attr('x', x).attr('y', cy + 12 + (t.selectAll('tspan').size() - 1) * 7).attr('text-anchor', left ? 'end' : 'start')
        .style('font-size', '11px').style('fill', THEME.muted).text(fmt(d.value, 'int') + ' skills');
      // vertically centre multi-line labels
      var nl = t.selectAll('tspan').size();
      if (nl > 1) t.attr('y', cy - 2 - (nl - 1) * 7);
    });
  }
  function wrapInto(textSel, str, maxW, x, lh) {
    var words = String(str).split(/\s+/), line = [], tsp = textSel.append('tspan').attr('x', x).attr('dy', 0), lines = 1;
    words.forEach(function (wd) {
      line.push(wd); tsp.text(line.join(' '));
      if (tsp.node().getComputedTextLength() > maxW && line.length > 1 && lines < 3) {
        line.pop(); tsp.text(line.join(' ')); line = [wd]; lines++;
        tsp = textSel.append('tspan').attr('x', x).attr('dy', lh).text(wd);
      }
    });
  }

  // =====================================================================
  // 5. MILESTONES — label, start (date), group (colour), detail, url
  // =====================================================================
  function milestones(body, rows, s) {
    var data = rows.map(function (r) { return Object.assign({}, r, { d: toDate(r.start) }); }).filter(function (r) { return r.d; }).sort(function (a, b) { return a.d - b.d; });
    if (!data.length) return empty(body, 'Milestones need <b>Label</b> and a date on <b>Start</b>.');
    var z = size(body), w = z.w, h = z.h;
    var groups = Array.from(new Set(data.map(function (d) { return d.group; }).filter(Boolean)));
    var col = colorScale(groups.length ? groups : ['_'], s);
    var pad = 18, cardW = Math.max(120, Math.min(190, w / 6)), cardH = 46, gap = 8, laneGap = 10;
    var x = d3.scaleTime().domain(d3.extent(data, function (d) { return d.d; })).range([pad + cardW / 2, w - pad - cardW / 2]);
    if (data.length === 1) x.range([w / 2, w / 2]);
    // greedy lane assignment, alternating above / below the axis
    var lanesEnd = { up: [], down: [] };
    data.forEach(function (d, i) {
      var cx = x(d.d), left = cx - cardW / 2;
      var prefer = i % 2 ? 'down' : 'up', other = prefer === 'up' ? 'down' : 'up';
      function tryPlace(side) {
        var arr = lanesEnd[side];
        for (var k = 0; k < arr.length; k++) if (arr[k] + gap <= left) { arr[k] = left + cardW; return k; }
        return -1;
      }
      var k = tryPlace(prefer), side = prefer;
      if (k < 0) { k = tryPlace(other); side = other; }
      if (k < 0) { side = lanesEnd.up.length <= lanesEnd.down.length ? 'up' : 'down'; lanesEnd[side].push(left + cardW); k = lanesEnd[side].length - 1; }
      d.side = side; d.lane = k;
    });
    var nUp = lanesEnd.up.length, nDown = lanesEnd.down.length;
    var stemMin = 14;
    var needed = (nUp + nDown) * (cardH + laneGap) + 2 * stemMin + 40;
    var H = Math.max(h, needed);
    var axisY = 10 + nUp * (cardH + laneGap) + stemMin + 6;
    var svg = body.append('svg').attr('width', w).attr('height', H);
    svg.append('line').attr('x1', pad).attr('x2', w - pad).attr('y1', axisY).attr('y2', axisY).attr('stroke', '#e5e7eb').attr('stroke-width', 2);
    var yrs = d3.timeYear.range(d3.timeYear.ceil(x.domain()[0]), x.domain()[1]);
    svg.selectAll('.my').data(yrs).join('text').attr('x', x).attr('y', axisY + 4).attr('dy', '0.32em')
      .attr('text-anchor', 'middle').style('font-size', '10px').style('font-weight', 700).style('fill', '#94a3b8')
      .style('paint-order', 'stroke').style('stroke', '#fff').style('stroke-width', 6).text(d3.timeFormat('%Y'));
    var g = svg.selectAll('.ms').data(data).join('g').attr('class', 'ms')
      .style('cursor', function (d) { return d.url ? 'pointer' : 'default'; })
      .on('click', function (ev, d) { if (d.url) window.open(d.url, '_blank'); })
      .on('mousemove', function (ev, d) { showTip(ev, imgTip(d, s) + '<b>' + esc(d.label) + '</b><br>' + d3.timeFormat('%b %d, %Y')(d.d) + (d.group ? '<br>' + esc(d.group) : '') + (d.detail ? '<br>' + esc(d.detail) : '')); })
      .on('mouseleave', hideTip);
    var stemLayer = svg.insert('g', '.ms');
    g.each(function (d) {
      var gg = d3.select(this), cx = x(d.d), c = col(d.group || '_');
      var cy = d.side === 'up' ? axisY - stemMin - 6 - (d.lane + 1) * (cardH + laneGap) + laneGap : axisY + stemMin + 6 + d.lane * (cardH + laneGap);
      var stemTo = d.side === 'up' ? cy + cardH : cy;
      stemLayer.append('line').attr('x1', cx).attr('x2', cx).attr('y1', axisY).attr('y2', stemTo).attr('stroke', c).attr('stroke-width', 1.5).attr('stroke-opacity', 0.55);
      stemLayer.append('circle').attr('cx', cx).attr('cy', axisY).attr('r', 4.5).attr('fill', c).attr('stroke', '#fff').attr('stroke-width', 1.5);
      var cxl = Math.max(4, Math.min(w - cardW - 4, cx - cardW / 2));
      var fo = gg.append('foreignObject').attr('x', cxl).attr('y', cy).attr('width', cardW).attr('height', cardH);
      var card = fo.append('xhtml:div').attr('class', 'ck-mcard').style('background', mix(c, 0.92)).style('border-color', mix(c, 0.6));
      card.append('div').attr('class', 'ck-mtitle').text(d.label);
      if (d.detail) card.classed('ck-mflag', true).append('span').attr('class', 'ck-mtag').style('background', opt(s, 'accent')).text(d.detail);
      if (d.detail) card.select('.ck-mtitle').style('padding-right', (String(d.detail).length * 6 + 14) + 'px');
      card.append('div').attr('class', 'ck-msub').text(d3.timeFormat('%b %Y')(d.d) + (d.group ? ' · ' + d.group : ''));
      gg.style('opacity', 0).transition().duration(500).delay(data.indexOf(d) * 35).style('opacity', 1);
    });
    if (H > h) body.style('overflow-y', 'auto');
  }

  // =====================================================================
  // 6. TREEMAP — label, value, group (colour)
  // =====================================================================
  function treemap(body, rows, s) {
    var data = rows.filter(function (r) { return r.value > 0; });
    if (!data.length) return empty(body, 'Treemap needs <b>Label</b> and a positive measure on <b>Value</b>.');
    var z = size(body), w = z.w, h = z.h;
    var groups = Array.from(new Set(data.map(function (d) { return d.group; }).filter(Boolean)));
    var col = colorScale(groups.length ? groups : data.map(function (d) { return d.label; }), s);
    var total = d3.sum(data, function (d) { return d.value; });
    if (groups.length > 1) {
      var lg = body.append('div').attr('class', 'ck-tlegend');
      groups.forEach(function (gname) { var it = lg.append('span'); it.append('i').style('background', col(gname)); it.append('span').text(gname); });
      h = Math.max(80, h - lg.node().offsetHeight - 8);
    }
    var root = d3.hierarchy({ children: data }).sum(function (d) { return d.value || 0; }).sort(function (a, b) { return b.value - a.value; });
    d3.treemap().size([w, h]).paddingInner(6).round(true).tile(d3.treemapSquarify.ratio(1.3))(root);
    var svg = body.insert('svg', '.ck-tlegend').attr('width', w).attr('height', h);
    var leaf = svg.selectAll('g').data(root.leaves()).join('g').attr('transform', function (d) { return 'translate(' + d.x0 + ',' + d.y0 + ')'; })
      .style('cursor', function (d) { return d.data.url ? 'pointer' : 'default'; })
      .on('click', function (ev, d) { if (d.data.url) window.open(d.data.url, '_blank'); })
      .on('mousemove', function (ev, d) { showTip(ev, imgTip(d.data, s) + '<b>' + esc(d.data.label) + '</b>' + (d.data.group ? '<br>' + esc(d.data.group) : '') + '<br>' + fmt(d.value, opt(s, 'valueFormat')) + ' · ' + d3.format('.1%')(d.value / total)); })
      .on('mouseleave', hideTip);
    leaf.append('rect').attr('rx', 8).attr('width', function (d) { return Math.max(0, d.x1 - d.x0); }).attr('height', function (d) { return Math.max(0, d.y1 - d.y0); })
      .attr('fill', function (d) { return col(d.data.group || d.data.label); }).style('opacity', 0).transition().duration(500).style('opacity', 1);
    leaf.each(function (d) {
      var bw = d.x1 - d.x0, bh = d.y1 - d.y0, g = d3.select(this);
      if (bw < 64 || bh < 42) return;
      var fill = col(d.data.group || d.data.label), dark = d3.hsl(fill).l > 0.68;
      var fs = bw > 160 && bh > 70 ? 12.5 : 10.5;
      var fo = g.append('foreignObject').attr('width', bw).attr('height', bh);
      var div = fo.append('xhtml:div').attr('class', 'ck-tile').style('color', dark ? '#1f2937' : '#fff').style('font-size', fs + 'px');
      div.append('div').attr('class', 'ck-tlabel').style('-webkit-line-clamp', Math.max(1, Math.floor((bh - 30) / (fs * 1.3)))).text(d.data.label);
      div.append('div').attr('class', 'ck-tval').text(fmt(d.value, opt(s, 'valueFormat')) + ' (' + d3.format('.0%')(d.value / total) + ')');
    });
  }

  // =====================================================================
  // 7. NESTED DONUT — group = outer ring, label = inner ring, value = weight
  // =====================================================================
  function donut(body, rows, s) {
    if (!rows.length) return empty(body, 'Nested donut needs <b>Group</b> (outer) and <b>Label</b> (inner), with <b>Value</b>.');
    var outer = rollSum(rows, 'group').filter(function (d) { return d[0]; });
    var inner = rollSum(rows, 'label').filter(function (d) { return d[0]; });
    var bandSort = function (a, b) { var ia = BAND_ORDER.indexOf(a[0]), ib = BAND_ORDER.indexOf(b[0]); return (ia < 0 || ib < 0) ? b[1] - a[1] : ia - ib; };
    outer.sort(function (a, b) { return b[1] - a[1]; }); inner.sort(bandSort);
    var colO = colorScale(outer.map(function (d) { return d[0]; }), s);
    var colI = function (k) { return BAND_COLORS[k] || colorScale(inner.map(function (d) { return d[0]; }), Object.assign({}, s, { palette: 'blues' }))(k); };
    var total = d3.sum(outer, function (d) { return d[1]; });
    var z = size(body), w = z.w, h = z.h;
    var legendOn = isTrue(opt(s, 'showLegend'));
    var stacked = legendOn && w < 380;
    var dSize = !legendOn ? Math.min(w, h) : stacked ? Math.min(w, h * 0.5) : Math.min(h, w * 0.46);
    var R = dSize / 2 - 6;
    var wrap = body.append('div').attr('class', 'ck-donut' + (stacked ? ' stacked' : ''));
    var svg = wrap.append('svg').attr('width', dSize).attr('height', dSize).append('g').attr('transform', 'translate(' + dSize / 2 + ',' + dSize / 2 + ')');
    var pie = d3.pie().sort(null).value(function (d) { return d[1]; }).padAngle(0.012);
    var hasImg = !!opt(s, 'centerImage');
    var arcO = d3.arc().innerRadius(R * (hasImg ? 0.875 : 0.82)).outerRadius(R).cornerRadius(3);
    var arcI = d3.arc().innerRadius(R * (hasImg ? 0.73 : 0.52)).outerRadius(R * (hasImg ? 0.835 : 0.72)).cornerRadius(3);
    function draw(data, arc, c, lbl) {
      svg.append('g').selectAll('path').data(pie(data)).join('path').attr('fill', function (d) { return c(d.data[0]); })
        .on('mousemove', function (ev, d) { showTip(ev, '<b>' + esc(d.data[0]) + '</b> (' + lbl + ')<br>' + fmt(d.data[1], 'int') + ' · ' + d3.format('.0%')(d.data[1] / total)); })
        .on('mouseleave', hideTip)
        .transition().duration(800).attrTween('d', function (d) { var i = d3.interpolate({ startAngle: d.startAngle, endAngle: d.startAngle }, d); return function (t) { return arc(i(t)); }; });
    }
    draw(outer, arcO, colO, 'outer'); draw(inner, arcI, colI, 'inner');
    var img = opt(s, 'centerImage');
    if (img) {
      var cid = 'ckclip' + Math.random().toString(36).slice(2, 8), ir = R * 0.67;
      svg.append('clipPath').attr('id', cid).append('circle').attr('r', ir);
      svg.append('circle').attr('r', ir + 3).attr('fill', '#fff');
      svg.append('image').attr('href', img).attr('x', -ir).attr('y', -ir).attr('width', ir * 2).attr('height', ir * 2)
        .attr('preserveAspectRatio', 'xMidYMid slice').attr('clip-path', 'url(#' + cid + ')');
    } else {
    svg.append('text').attr('text-anchor', 'middle').attr('dy', '-0.1em').style('font-size', Math.max(16, R * 0.28) + 'px').style('font-weight', 700).style('fill', THEME.ink).text(fmt(total, 'int'));
    svg.append('text').attr('text-anchor', 'middle').attr('dy', '1.4em').style('font-size', '11px').style('fill', THEME.muted).text(opt(s, 'centerLabel') || 'total');
    }
    if (!legendOn) return;
    var leg = wrap.append('div').attr('class', 'ck-leg');
    function section(title, data, c) {
      leg.append('div').attr('class', 'ck-leghead').text(title);
      data.forEach(function (d) {
        var r = leg.append('div').attr('class', 'ck-legrow');
        r.append('span').attr('class', 'ck-dot').style('background', c(d[0]));
        r.append('span').attr('class', 'ck-legname').text(d[0]);
        r.append('span').attr('class', 'ck-legpct').text(d3.format('.0%')(d[1] / total));
        r.append('span').attr('class', 'ck-legn').text(fmt(d[1], 'int'));
      });
    }
    section(opt(s, 'outerTitle') || 'Outer ring', outer, colO);
    section(opt(s, 'innerTitle') || 'Inner ring', inner, colI);
  }

  // =====================================================================
  // 8. KPI / BAN cards — label, value, detail
  // =====================================================================
  function kpi(body, rows, s) {
    if (!rows.length) return empty(body, 'KPI cards need <b>Label</b> (e.g. Measure Names) and <b>Value</b> (Measure Values).');
    var wrap = body.append('div').attr('class', 'ck-kpis');
    rows.forEach(function (r, i) {
      var c = wrap.append('div').attr('class', 'ck-kpi');
      c.append('div').attr('class', 'ck-kpilabel').text(r.label);
      var v = c.append('div').attr('class', 'ck-kpival').style('color', ((rows.length > 1 && i === 0) || isTrue(opt(s, 'accentValue'))) ? opt(s, 'accent') : null).text(fmt(0, opt(s, 'valueFormat')));
      if (r.detail) c.append('div').attr('class', 'ck-kpidetail').text(r.detail);
      var target = r.value || 0;
      v.transition().duration(900).tween('text', function () { var it = d3.interpolateNumber(0, target); return function (t) { this.textContent = fmt(t === 1 ? target : (Number.isInteger(target) ? Math.round(it(t)) : it(t)), opt(s, 'valueFormat')); }; });
    });
  }


  // =====================================================================
  // 9. SUNBURST — Label·Rings = 1-4 fields (inner → outer), Value = weight; optional centre image
  // =====================================================================
  function sunburst(body, rows, s) {
    // Rings: every field on Label · Rings (inner first). If only one field is there, Group becomes the inner ring.
    var data = rows.map(function (r) {
      var rings = (r.rings && r.rings.length ? r.rings : (r.label != null ? [r.label] : [])).filter(function (x) { return x != null; });
      if (r.group && rings.length <= 1) rings = [r.group].concat(rings);
      return Object.assign({}, r, { rings: rings });
    }).filter(function (r) { return r.rings.length && r.rings[0] !== ''; });
    if (!data.length) return empty(body, 'Sunburst needs one or more fields on <b>Label · Rings</b> (inner ring first) and a measure on <b>Value</b>.');
    var depth = d3.max(data, function (r) { return r.rings.length; });
    var root = { name: 'root', children: [] };
    data.forEach(function (r) {
      var node = root;
      r.rings.forEach(function (k, i) {
        node.children = node.children || [];
        var ch = node.children.find(function (c) { return c.name === k; });
        if (!ch) { ch = { name: k }; node.children.push(ch); }
        node = ch;
        if (i === r.rings.length - 1) node.value = (node.value || 0) + (r.value == null ? 1 : r.value);
      });
    });
    var h = d3.hierarchy(root).sum(function (d) { return d.children ? 0 : (d.value || 0); });
    var bandIdx = function (n) { var i = BAND_ORDER.indexOf(n); return i; };
    h.sort(function (a, b) {
      var ia = bandIdx(a.data.name), ib = bandIdx(b.data.name);
      return (ia >= 0 && ib >= 0) ? ia - ib : b.value - a.value;
    });
    var z = size(body), w = z.w, ht = z.h;
    var legendOn = isTrue(opt(s, 'sunburstLegend'));
    var dSize = legendOn ? Math.min(ht, w * 0.5) : Math.min(w, ht);
    var R = dSize / 2 - 4;
    var img = opt(s, 'centerImage');
    var hole = R * Math.max(0.15, Math.min(0.85, (+opt(s, 'holeSize') || (img ? 66 : 40)) / 100));
    var ringW = (R - hole) / depth;
    d3.partition().size([2 * Math.PI, depth + 1])(h);
    var top = h.children.map(function (c) { return c.data.name; });
    var col = colorScale(top, s);
    var colorOf = function (d) {
      var a = d; while (a.depth > 1) a = a.parent;
      var base = col(a.data.name);
      if (d.depth === 1) return base;
      var bi = bandIdx(d.data.name), sib = d.parent.children.length, idx = d.parent.children.indexOf(d);
      var t = bi >= 0 ? 0.08 + bi * 0.16 : 0.12 + 0.55 * idx / Math.max(1, sib);
      return d3.interpolateRgb(base, '#ffffff')(Math.min(0.8, t + (d.depth - 2) * 0.1));
    };
    var gap = +opt(s, 'ringGap') || 2;
    var arc = d3.arc().startAngle(function (d) { return d.x0; }).endAngle(function (d) { return d.x1; })
      .padAngle(0.008).padRadius(R)
      .innerRadius(function (d) { return hole + (d.depth - 1) * ringW + (d.depth > 1 ? gap / 2 : 0); })
      .outerRadius(function (d) { return hole + d.depth * ringW - gap / 2; }).cornerRadius(2);
    var wrap = body.append('div').attr('class', 'ck-donut' + (legendOn ? '' : ' solo'));
    var svg = wrap.append('svg').attr('width', dSize).attr('height', dSize).append('g').attr('transform', 'translate(' + dSize / 2 + ',' + dSize / 2 + ')');
    var total = h.value;
    svg.selectAll('path').data(h.descendants().filter(function (d) { return d.depth > 0; })).join('path')
      .attr('fill', colorOf).attr('stroke', '#fff').attr('stroke-width', 0.5)
      .on('mousemove', function (ev, d) {
        var path = d.ancestors().reverse().slice(1).map(function (a) { return esc(a.data.name); }).join(' › ');
        showTip(ev, '<b>' + path + '</b><br>' + fmt(d.value, 'int') + ' · ' + d3.format('.0%')(d.value / total));
      })
      .on('mouseleave', hideTip)
      .transition().duration(800).attrTween('d', function (d) { var i = d3.interpolate({ x0: d.x0, x1: d.x0 }, d); return function (t) { var v = i(t); return arc(Object.assign({ depth: d.depth }, v)); }; });
    if (img) {
      var cid = 'ckclip' + Math.random().toString(36).slice(2, 8), ir = hole - Math.max(3, gap + 1);
      svg.append('clipPath').attr('id', cid).append('circle').attr('r', ir);
      svg.append('image').attr('href', img).attr('x', -ir).attr('y', -ir).attr('width', ir * 2).attr('height', ir * 2)
        .attr('preserveAspectRatio', 'xMidYMid slice').attr('clip-path', 'url(#' + cid + ')');
    } else if (hole > 24) {
      svg.append('text').attr('text-anchor', 'middle').attr('dy', '-0.1em').style('font-size', Math.max(14, hole * 0.42) + 'px').style('font-weight', 700).style('fill', THEME.ink).text(fmt(total, 'int'));
      svg.append('text').attr('text-anchor', 'middle').attr('dy', '1.4em').style('font-size', '11px').style('fill', THEME.muted).text(opt(s, 'centerLabel') || 'total');
    }
    if (!legendOn) return;
    var leg = wrap.append('div').attr('class', 'ck-leg');
    leg.append('div').attr('class', 'ck-leghead').text(opt(s, 'outerTitle') || 'Inner ring');
    h.children.forEach(function (c) {
      var r = leg.append('div').attr('class', 'ck-legrow');
      r.append('span').attr('class', 'ck-dot').style('background', col(c.data.name));
      r.append('span').attr('class', 'ck-legname').text(c.data.name);
      r.append('span').attr('class', 'ck-legpct').text(d3.format('.0%')(c.value / total));
      r.append('span').attr('class', 'ck-legn').text(fmt(c.value, 'int'));
    });
  }

  // =====================================================================
  // 10. ICONS — Label = name, Detail tile = image/icon URL + link URL + sub-label, Value = optional score (stars)
  //     styles: tiles (tools), buttons (profile links), badges (image grid)
  // =====================================================================
  function icons(body, rows, s) {
    var data = rows.filter(function (r) { return r.label || r.image; }).slice();
    if (!data.length) return empty(body, 'Icons need <b>Label</b>, plus an image/icon URL field and (optionally) a URL field on the <b>Detail</b> tile.');
    if (data.some(function (r) { return r.sort != null; })) data.sort(function (a, b) { return (a.sort == null ? 1e9 : a.sort) - (b.sort == null ? 1e9 : b.sort); });
    var style = opt(s, 'iconStyle');
    var open = function (ev, d) { if (d.url) { ev.preventDefault(); window.open(d.url, '_blank'); } };
    var tipHtml = function (d) {
      return '<b>' + esc(d.label) + '</b>' + (d.group ? '<br>' + esc(d.group) : '') + (d.detail ? '<br>' + esc(d.detail) : '') +
        (d.value != null ? '<br>' + (+d.value).toFixed(+opt(s, 'decimals')) + ' / 5 ' + stars(d.value) : '') + (d.url ? '<br><span style="opacity:.7">Click to open</span>' : '');
    };
    var wrap = body.append('div').attr('class', 'ck-icons ck-icons-' + style);
    if (style === 'tiles') wrap.style('grid-template-columns', 'repeat(auto-fit,minmax(' + (+opt(s, 'tileWidth') || 128) + 'px,1fr))');
    var item = wrap.selectAll('.ck-ic').data(data).join('a').attr('class', 'ck-ic')
      .classed('linked', function (d) { return !!d.url; })
      .attr('href', function (d) { return d.url || null; }).attr('target', '_blank').attr('rel', 'noopener')
      .on('click', open)
      .on('mousemove', function (ev, d) { if (style !== 'buttons' || d.detail) showTip(ev, tipHtml(d)); })
      .on('mouseleave', hideTip);
    var isz = +opt(s, 'iconSize') || (style === 'badges' ? 56 : style === 'buttons' ? 16 : 26);
    item.filter(function (d) { return !!d.image; }).append('img').attr('src', function (d) { return d.image; }).attr('alt', '')
      .style('width', style === 'badges' ? null : isz + 'px').style('height', style === 'badges' ? null : isz + 'px')
      .style('max-height', style === 'badges' ? isz + 'px' : null).style('max-width', style === 'badges' ? '100%' : null).on('error', function () { this.style.visibility = 'hidden'; });
    if (style === 'badges') return;
    var txt = item.append('div').attr('class', 'ck-ictxt');
    txt.append('div').attr('class', 'ck-icname').text(function (d) { return d.label; });
    if (style === 'buttons') return;
    txt.append('div').attr('class', 'ck-icsub').text(function (d) { return d.detail || d.group || ''; });
    txt.filter(function (d) { return d.value != null && !isNaN(d.value) && d.value > 0; }).append('div').attr('class', 'ck-icstars').text(function (d) { return stars(d.value); });
  }

  var CHARTS = { sunburst: sunburst, icons: icons, radar: radar, ranking: ranking, gantt: gantt, sankey: sankey, milestones: milestones, treemap: treemap, donut: donut, kpi: kpi };
  var CHART_LABELS = {
    radar: 'Skill radar', ranking: 'Top-N ranking', gantt: 'Gantt timeline', sankey: 'Sankey flow',
    milestones: 'Milestone timeline', treemap: 'Treemap', donut: 'Nested donut', kpi: 'KPI cards', sunburst: 'Sunburst rings', icons: 'Icons & links'
  };
  var ENCODING_HINTS = {
    radar: 'Group = skill category · Value = AVG(score_stars)',
    ranking: 'Label = skill · Value = AVG(score) · Group = skill category · Detail tile = score_band',
    gantt: 'Label = title · Start Date = start_date · Group = company_short · Detail tile = end_date (name contains “end”), duration_label',
    sankey: 'Group = source (title) · Label = target (skill category) · Value = COUNTD(skill_id)',
    milestones: 'Label = title · Start Date = publish_date · Group = topic · Detail tile = Session Tag, url, thumbnail_url',
    treemap: 'Label = viz title · Value = SUM(view_count) · Group = topic · Detail tile = url, thumbnail_url',
    donut: 'Group = outer ring (skill category) · Label = inner ring (score_band) · Value = COUNTD(skill_id) · optional centre image',
    kpi: 'Label = KPI name · Value = KPI measure · Detail tile = sub-label',
    sunburst: 'Group = inner ring (skill category) · Label = outer ring (score_band) · Value = COUNTD(skill_id) · gear: centre photo',
    icons: 'Label = name · Value = score (optional stars) · Detail tile = icon/image URL, link URL, sub-label, sort_order'
  };

  function render(el, rows, settings, state) {
    state = state || {};
    var s = Object.assign({}, DEFAULTS, settings || {});
    hideTip();
    var body = frame(el, s);
    var fn = CHARTS[s.chartType] || ranking;
    state.rerender = function () { render(el, rows, settings, state); };
    try { fn(body, rows || [], s, state); }
    catch (e) { console.error(e); empty(body, 'Could not draw this chart: ' + esc(e.message)); }
  }

  global.ChartKit = { render: render, CHART_LABELS: CHART_LABELS, ENCODING_HINTS: ENCODING_HINTS, DEFAULTS: DEFAULTS, PALETTES: PALETTES, CATEGORY_COLORS: CATEGORY_COLORS };
})(window);
