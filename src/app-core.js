/* LC CV Portfolio — shared app core.
   One codebase, two entry points:
     • hosted page (GitHub Pages → Tableau Public Web Page object): App.start(window.APP_SNAPSHOT.tables, …)
     • Tableau data app (Desktop / Cloud): tables come from live ds.queryAsync() calls, then App.start(…)
   tables = { profile, skills, experience, skill_by_role, webinars, vizzes, tools, badges, links } — arrays of row objects
   keyed by the CSV column names. No innerHTML anywhere (data-app sandbox rule). */
(function (global) {
  'use strict';

  // ---------------- tiny helpers ----------------
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function num(v) { var n = typeof v === 'number' ? v : parseFloat(v); return isNaN(n) ? null : n; }
  function str(v) { return v == null ? '' : String(v); }
  function isoDate(v) {
    if (v == null || v === '') return null;
    var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    var d = new Date(v); if (isNaN(d)) return null;
    var p = function (x) { return String(x).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function truthy(v) { return v === true || /^(true|1|yes)$/i.test(String(v)); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  // ---------------- data → chart rows ----------------
  function model(t, opts) {
    var P = {};
    (t.profile || []).forEach(function (r) { P[str(r.attribute)] = str(r.value); });
    var skills = (t.skills || []).filter(function (r) { return r.skill; });
    var catOrder = {};
    skills.forEach(function (r) { var k = num(r.skill_category_num); if (k != null) catOrder[r.skill_category] = k; });
    var catOf = {}; skills.forEach(function (r) { catOf[String(num(r.skill_id))] = r.skill_category; });

    // radar: average star rating by category, in the workbook's category order
    var byCat = d3.rollups(skills, function (v) { return d3.mean(v, function (r) { return num(r.score_stars); }); }, function (r) { return r.skill_category; })
      .sort(function (a, b) { return (catOrder[a[0]] || 99) - (catOrder[b[0]] || 99); });
    var radar = byCat.map(function (d) { return { group: d[0], value: d[1] }; });

    var ranking = skills.map(function (r) { return { label: r.skill, group: r.skill_category, value: num(r.score), detail: r.score_band }; });

    var exp = (t.experience || []).filter(function (r) { return r.title; })
      .map(function (r) { return { id: num(r.position_id), label: r.title, group: r.company_short, start: isoDate(r.start_date), end: isoDate(r.end_date), detail: r.duration_label }; })
      .sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    var titleOf = {}; exp.forEach(function (r) { titleOf[String(r.id)] = r.label; });

    // sankey: distinct skills evidenced per role → skill category
    var pairs = {};
    (t.skill_by_role || []).forEach(function (r) {
      var role = titleOf[String(num(r.position_id))] || r.title, cat = catOf[String(num(r.skill_id))];
      if (!role || !cat) return;
      var k = role + '\u0001' + cat; (pairs[k] = pairs[k] || {})[String(num(r.skill_id))] = 1;
    });
    var order = exp.map(function (r) { return r.label; });
    var sankey = Object.keys(pairs).map(function (k) { var p = k.split('\u0001'); return { group: p[0], label: p[1], value: Object.keys(pairs[k]).length }; })
      .sort(function (a, b) { return order.indexOf(a.group) - order.indexOf(b.group); });

    var webinars = (t.webinars || []).filter(function (r) { return r.title; });
    var tugCount = webinars.filter(function (r) { return /TUG/.test(str(r.host_role)); }).length;
    var milestones = webinars.map(function (r) {
      var role = str(r.host_role);
      return { label: r.title, start: isoDate(r.publish_date), group: r.topic, url: r.url || null,
        image: opts.thumbnails ? (r.thumbnail_url || null) : null,
        detail: role === 'TUG Co-presenter' ? 'TUG · CO' : role === 'TUG Host' ? 'TUG · HOST' : (/TUG/.test(role) ? 'TUG' : null) };
    });

    var vizzes = (t.vizzes || []).filter(function (r) { return r.title; });
    var treemap = vizzes.map(function (r) { return { label: r.title, group: r.topic, value: num(r.view_count), url: r.url || null, image: opts.thumbnails ? (r.thumbnail_url || null) : null }; });
    var views = d3.sum(vizzes, function (r) { return num(r.view_count) || 0; });

    var bands = d3.rollups(skills, function (v) { return v.length; }, function (r) { return r.skill_category; }, function (r) { return r.score_band; });
    var donut = []; bands.forEach(function (c) { c[1].forEach(function (b) { donut.push({ group: c[0], label: b[0], value: b[1] }); }); });
    var ring = donut.map(function (d) { return { rings: [d.group, d.label], value: d.value }; });

    var links = (t.links || []).filter(function (r) { return truthy(r.show_on_cv); })
      .map(function (r) { return { label: r.display_name || r.platform, url: r.url, image: r.icon_url || null, sort: num(r.link_order) }; });
    var badges = (t.badges || []).filter(function (r) { return r.badge; })
      .map(function (r) { return { label: r.badge, detail: r.issuer, group: r.badge_category, url: r.url || null, image: r.image_url || null, sort: num(r.sort_order) }; });
    var tools = (t.tools || []).filter(function (r) { return r.tool; })
      .map(function (r) { return { label: r.tool, group: r.tool_category, detail: r.skill_level, value: num(r.skill_stars), url: r.url || null, image: r.icon_url || null, sort: num(r.sort_order) }; });

    var years = num(P.years_experience_total);
    var kpi = [
      { label: 'Years experience', value: years, detail: 'Analytics & BI since ' + (exp.length ? exp[0].start.slice(0, 4) : '') },
      { label: 'Roles held', value: exp.length, detail: plural(new Set(exp.map(function (r) { return r.group; })).size, 'organization') },
      { label: 'Skills scored', value: skills.length, detail: plural(byCat.length, 'category').replace('categorys', 'categories') },
      { label: 'Webinars & TUG talks', value: webinars.length, detail: plural(webinars.length - tugCount, 'webinar') + ' · ' + plural(tugCount, 'TUG session') },
      { label: 'Tableau Public views', value: views, detail: plural(vizzes.length, 'published viz').replace('vizs', 'vizzes') }
    ];
    return { P: P, years: years, nSkills: skills.length, nSessions: webinars.length, radar: radar, ranking: ranking, gantt: exp, sankey: sankey,
      milestones: milestones, treemap: treemap, donut: donut, ring: ring, links: links, badges: badges, tools: tools, kpi: kpi };
  }

  // ---------------- page ----------------
  function cardSpecs(M, opts) {
    var thumbs = opts.thumbnails ? 'hover for thumbnail, click to open' : 'click to open';
    return [
      { id: 'tools', cls: 'span12 h-tools', rows: M.tools, s: { chartType: 'icons', iconStyle: 'tiles', title: 'Tools', subtitle: 'Platforms and apps used day to day · skill level from the skills table where scored', tileWidth: '128' } },
      { id: 'radar', cls: 'span5 h-lg', rows: M.radar, s: { chartType: 'radar', title: 'Skill Profile', subtitle: 'Average skill rating (1–5) by category', badge: M.nSkills + ' SKILLS' } },
      { id: 'ranking', cls: 'span7 h-lg', rows: M.ranking, s: { chartType: 'ranking', title: 'Top Skills', subtitle: 'Weighted skill score · filter by category', valueFormat: 'stars', topN: '8' } },
      { id: 'gantt', cls: 'span12 h-md', rows: M.gantt, s: { chartType: 'gantt', title: 'Career Timeline', subtitle: 'Roles held, ' + (M.gantt.length ? d3.timeFormat('%b %Y')(new Date(M.gantt[0].start + 'T00:00:00')) : '') + ' – present', badge: (M.years != null ? M.years + ' YEARS' : '') } },
      { id: 'sankey', cls: 'span12 h-lg', rows: M.sankey, s: { chartType: 'sankey', title: 'Where the Skills Were Built', subtitle: 'Role → skill category · ribbon width = number of skills evidenced in that role' } },
      { id: 'milestones', cls: 'span12 h-ms', rows: M.milestones, s: { chartType: 'milestones', title: 'Webinars & TUG Presentations', subtitle: 'XeoMatrix webinars and Tableau User Group talks (TUG tag) by date · ' + thumbs, badge: M.nSessions + ' SESSIONS', showImages: opts.thumbnails ? 'true' : 'false' } },
      { id: 'treemap', cls: 'span6 h-lg', rows: M.treemap, s: { chartType: 'treemap', title: 'Tableau Public Portfolio', subtitle: 'Published vizzes sized by views · colour = topic · ' + thumbs, valueFormat: 'int', showImages: opts.thumbnails ? 'true' : 'false' } },
      { id: 'donut', cls: 'span6 h-lg', rows: M.donut, s: { chartType: 'donut', title: 'Skill Mix', subtitle: 'Skill category (outer) vs proficiency band (inner)', outerTitle: 'Skill category', innerTitle: 'Proficiency', centerLabel: 'skills' } }
    ];
  }

  function start(tables, opts) {
    opts = Object.assign({ root: document.getElementById('root'), thumbnails: true, photo: 'assets/profile.jpg', source: 'LC_CV_Dataset', asOf: null }, opts || {});
    var M = model(tables || {}, opts);
    var root = opts.root;
    while (root.firstChild) root.removeChild(root.firstChild);
    var page = el('div', 'lcp-page viz-root');
    var wrap = el('div', 'lcp-wrap');
    page.appendChild(wrap); root.appendChild(page);

    // hero
    var hero = el('section', 'lcp-hero');
    var ring = el('div', 'lcp-ring');
    var info = el('div', 'lcp-info');
    info.appendChild(el('h1', null, M.P.full_name || ''));
    info.appendChild(el('div', 'lcp-role', [M.P.current_title, M.P.current_company].filter(Boolean).join(' · ')));
    info.appendChild(el('div', 'lcp-meta', [[M.P.city, M.P.state].filter(Boolean).join(', '), M.P.tableau_community_role].filter(Boolean).join(' · ')));
    if (M.P.company_bio) info.appendChild(el('p', 'lcp-bio', M.P.company_bio));
    var links = el('div', 'lcp-links'); info.appendChild(links);
    var badges = el('div', 'lcp-badges');
    hero.appendChild(ring); hero.appendChild(info); hero.appendChild(badges);
    wrap.appendChild(hero);

    var kpi = el('div', 'lcp-kpi'); wrap.appendChild(kpi);
    var grid = el('div', 'lcp-grid'); wrap.appendChild(grid);
    var specs = cardSpecs(M, opts);
    var cells = specs.map(function (c) { var cell = el('section', 'lcp-cell ' + c.cls); var ch = el('div', 'lcp-chart'); cell.appendChild(ch); grid.appendChild(cell); return { spec: c, node: ch }; });
    var foot = el('footer', 'lcp-foot',
      'Data: ' + opts.source + (opts.asOf ? ' (as of ' + opts.asOf + ')' : '') + ' · rendered ' + d3.timeFormat('%b %d, %Y %H:%M')(new Date()) +
      ' · built with the LC CV Chart Kit');
    wrap.appendChild(foot);

    var states = {};
    var header = [
      { node: ring, rows: M.ring, s: { chartType: 'sunburst', showCard: 'false', centerImage: opts.photo, holeSize: '64' } },
      { node: links, rows: M.links, s: { chartType: 'icons', iconStyle: 'buttons', showCard: 'false' } },
      { node: badges, rows: M.badges, s: { chartType: 'icons', iconStyle: 'badges', showCard: 'false' } },
      { node: kpi, rows: M.kpi, s: { chartType: 'kpi', showCard: 'false' } }
    ];
    function drawAll() {
      header.forEach(function (h, i) { states['h' + i] = states['h' + i] || {}; ChartKit.render(h.node, h.rows, h.s, states['h' + i]); });
      cells.forEach(function (c) { states[c.spec.id] = states[c.spec.id] || {}; ChartKit.render(c.node, c.spec.rows, c.spec.s, states[c.spec.id]); });
    }
    drawAll();
    // redraw when the zone width changes (Tableau Public "Automatic" size, Desktop resize); skip zero sizes
    var lastW = root.clientWidth, t;
    function check() {
      var w = root.clientWidth;
      if (w > 0 && Math.abs(w - lastW) > 2) { lastW = w; clearTimeout(t); t = setTimeout(drawAll, 150); }
    }
    if (global.ResizeObserver) new ResizeObserver(check).observe(root);
    setInterval(check, 400);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { drawAll(); });
    return { model: M, redraw: drawAll };
  }

  global.App = { start: start, model: model };
})(window);
