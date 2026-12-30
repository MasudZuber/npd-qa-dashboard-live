// Drawings and controls for every element marked data-draw in index.html
(function () {
  const C = { Solved: 'var(--qa-solved)', Pending: 'var(--qa-pending)', 'In progress': 'var(--qa-prog)' };
  const KEYS = ['Solved', 'Pending', 'In progress'];
  const fmt = (v) => (v == null || v === '' ? '—' : typeof v === 'number' ? d3.format(',')(v) : String(v));

  const ready = (el, id) => {
    const d = dash.data(id);
    el.classList.toggle('dash-skeleton', d.status === 'loading');
    return d;
  };
  const note = (el, text) => { const p = document.createElement('div'); p.className = 'empty'; p.textContent = text; el.replaceChildren(p); };
  const notOk = (el, d, what) => {
    if (d.status === 'ok') return false;
    if (d.status === 'error') note(el, `${what} couldn't load.`); else el.replaceChildren();
    return true;
  };
  const setNum = (name, id, field) => dash.draw(name, (el) => {
    const d = ready(el, id);
    const row = d.status === 'ok' && Array.isArray(d.data) ? d.data[0] : null;
    el.textContent = row ? fmt(row[field]) : '—';
  });

  const makeTip = (box) => {
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.hidden = true;
    box.append(tip);
    return {
      show(ev, lines) {
        tip.replaceChildren(...lines.map((l, i) => { const s = document.createElement('div'); s.textContent = l; if (i === 0) s.style.fontWeight = '500'; return s; }));
        tip.hidden = false;
        const r = box.getBoundingClientRect();
        let x = ev.clientX - r.left + 12;
        const w = tip.offsetWidth;
        if (x + w > r.width) x = Math.max(0, ev.clientX - r.left - w - 12);
        tip.style.left = `${x}px`;
        tip.style.top = `${ev.clientY - r.top + 12}px`;
      },
      hide() { tip.hidden = true; },
    };
  };

  // Horizontal bars. rows: [{label, parts: {key: n} | value, note?, tip?}]. Stacked by status when parts is given.
  function hbar(el, rows, opts = {}) {
    if (!rows.length) return note(el, 'No complaints for these filters.');
    el.replaceChildren();
    const W = el.clientWidth || 400, bh = 20, gap = 10;
    const svg = d3.select(el).append('svg').attr('role', 'img').attr('aria-label', opts.aria || 'Bar chart');
    const total = (r) => (r.parts ? d3.sum(KEYS, (k) => r.parts[k] || 0) : r.value);
    const labels = rows.map((r) => r.label);
    const show = opts.fmt || fmt;
    const ends = rows.map((r) => `${show(total(r))}${r.note ? `  ${r.note}` : ''}`);
    const probe = svg.append('g');
    const widest = (list) => d3.max(list, (t) => probe.append('text').text(t).node().getComputedTextLength()) || 0;
    const lw = Math.min(Math.ceil(widest(labels)) + 12, W * 0.42);
    const right = Math.ceil(widest(ends)) + 10;
    probe.remove();
    const H = rows.length * (bh + gap) - gap;
    svg.attr('viewBox', `0 0 ${W} ${H}`).attr('height', H);
    const x = d3.scaleLinear().domain([0, d3.max(rows, total) || 1]).range([0, Math.max(10, W - lw - right)]);
    const tip = makeTip(el);
    const g = svg.selectAll('g.row').data(rows).join('g').attr('class', opts.onClick ? 'row clickable' : 'row')
      .attr('transform', (d, i) => `translate(0,${i * (bh + gap)})`);
    g.append('text').attr('x', lw - 8).attr('y', bh / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d) => d.label)
      .each(function (d) {
        let t = d.label;
        while (this.getComputedTextLength() > lw - 12 && t.length > 4) { t = t.slice(0, -2); d3.select(this).text(`${t}…`); }
      });
    g.each(function (d) {
      const row = d3.select(this);
      if (d.parts) {
        let x0 = 0;
        KEYS.forEach((k) => {
          const n = d.parts[k] || 0;
          if (!n) return;
          row.append('rect').attr('x', lw + x(x0)).attr('width', Math.max(0, x(x0 + n) - x(x0) - 1)).attr('height', bh).style('fill', C[k]);
          x0 += n;
        });
      } else {
        row.append('rect').attr('x', lw).attr('width', x(d.value)).attr('height', bh).attr('rx', 2).style('fill', d.color || opts.color || dash.colors[0]);
      }
    });
    g.append('text').attr('class', 'val').attr('x', (d) => lw + x(total(d)) + 6).attr('y', bh / 2).attr('dy', '0.35em').text((d, i) => ends[i]);
    g.append('rect').attr('width', W).attr('height', bh).style('fill', 'transparent')
      .on('pointermove', (ev, d) => tip.show(ev, d.tip || [d.label, `${fmt(total(d))} complaints`, ...(d.parts ? KEYS.map((k) => `${k}: ${d.parts[k] || 0}`) : [])]))
      .on('pointerleave', () => tip.hide())
      .on('click', (ev, d) => { if (opts.onClick) { tip.hide(); opts.onClick(d); } });
  }
  const parts = (r) => ({ Solved: r.Solved, Pending: r.Pending, 'In progress': r['In progress'] });

  // ---- takeaway -----------------------------------------------------------
  setNum('t-total', 'kpi', 'Total');
  setNum('t-solved', 'kpi', 'Solved');
  setNum('t-open', 'kpi', 'Open');
  const causeWord = (field) => (el) => {
    const d = ready(el, 'by_cause');
    const row = d.status === 'ok' && d.data.length ? d.data[0] : null;
    el.textContent = row ? fmt(row[field]) : '—';
  };
  dash.draw('t-cause', causeWord('Root cause'));
  dash.draw('t-share', causeWord('Share %'));

  // ---- KPI tiles ----------------------------------------------------------
  setNum('k-total', 'kpi', 'Total');
  setNum('k-solved', 'kpi', 'Solved');
  setNum('k-solvedpct', 'kpi', 'Solved %');
  setNum('k-pending', 'kpi', 'Pending');
  setNum('k-prog', 'kpi', 'In progress');
  setNum('k-aged', 'kpi', 'Open over 15 days');
  setNum('k-age', 'kpi', 'Avg open age (days)');
  document.querySelectorAll('.qa .tile[data-status]').forEach((b) => b.addEventListener('click', () => {
    const s = b.getAttribute('data-status');
    dash.setParams({ status: s && dash.params().status !== s ? s : '' });
  }));
  dash.onData(() => {
    const s = dash.params().status || '';
    document.querySelectorAll('.qa .tile[data-status]').forEach((b) => {
      b.setAttribute('aria-pressed', String(!!s && b.getAttribute('data-status') === s));
    });
  });

  // ---- filters ------------------------------------------------------------
  const FILTERS = [
    ['f-month', 'month', 'months', 'All months'],
    ['f-category', 'category', 'categories', 'All categories'],
    ['f-product', 'product', 'products', 'All products'],
    ['f-vendor', 'vendor', 'vendors', 'All vendors'],
    ['f-cause', 'cause', 'causes', 'All root causes'],
    ['f-status', 'status', 'statuses', 'All statuses'],
    ['f-resolution', 'resolution', 'resolutions', 'All resolutions'],
  ];
  FILTERS.forEach(([name, param, key, all]) => dash.draw(name, (sel) => {
    const d = dash.data('filter_options');
    const opts = d.status === 'ok' && d.data && d.data[0] ? d.data[0][key] : [];
    const cur = dash.params()[param] || '';
    const list = cur && !opts.includes(cur) ? [...opts, cur] : opts;
    sel.replaceChildren(new Option(all, ''), ...list.map((o) => new Option(o, o)));
    sel.value = cur;
    sel.onchange = () => dash.setParams({ [param]: sel.value || '' });
  }));
  document.querySelectorAll('.qa #reset').forEach((b) => b.addEventListener('click', () => dash.resetParams()));

  // ---- tabs ---------------------------------------------------------------
  const tabs = [...document.querySelectorAll('.qa .tab[data-tab]')];
  const showTab = (id) => {
    if (!tabs.some((t) => t.getAttribute('data-tab') === id)) return;
    tabs.forEach((t) => {
      const on = t.getAttribute('data-tab') === id;
      t.setAttribute('aria-selected', String(on));
      document.querySelectorAll(`.qa #${t.getAttribute('data-tab')}`).forEach((p) => { p.hidden = !on; });
    });
    dash.setLink(id);
  };
  tabs.forEach((t) => t.addEventListener('click', () => showTab(t.getAttribute('data-tab'))));
  document.querySelectorAll('.qa [data-goto]').forEach((b) => b.addEventListener('click', () => showTab(b.getAttribute('data-goto'))));
  if (location.hash) showTab(location.hash.slice(1));
  let beforePrint = null;
  window.addEventListener('beforeprint', () => {
    if (beforePrint) return;
    beforePrint = tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.getAttribute('data-tab') || 'overview';
    tabs.forEach((t) => document.querySelectorAll(`.qa #${t.getAttribute('data-tab')}`).forEach((p) => { p.hidden = false; }));
  });
  window.addEventListener('afterprint', () => { if (beforePrint) { showTab(beforePrint); beforePrint = null; } });

  // ---- charts -------------------------------------------------------------
  dash.draw('c-month', (el) => {
    const d = ready(el, 'by_month');
    if (notOk(el, d, 'Monthly trend')) return;
    const rows = d.data;
    if (!rows.length) return note(el, 'No complaints for these filters.');
    el.replaceChildren();
    const W = el.clientWidth || 400, H = 220, m = { t: 18, r: 4, b: 24, l: 28 };
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
      .attr('role', 'img').attr('aria-label', 'Complaints per month, split by solved, pending and in progress');
    const x = d3.scaleBand().domain(rows.map((r) => r.Month)).range([m.l, W - m.r]).padding(0.45);
    const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.Total) || 1]).nice().range([H - m.b, m.t]);
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)))
      .call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'); });
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickSize(0).tickPadding(8))
      .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)'));
    const stack = d3.stack().keys(KEYS)(rows);
    const tip = makeTip(el);
    svg.append('g').selectAll('g').data(stack).join('g').style('fill', (s) => C[s.key])
      .selectAll('rect').data((s) => s).join('rect').attr('class', 'clickable')
      .attr('x', (p) => x(p.data.Month)).attr('width', x.bandwidth())
      .attr('y', (p) => y(p[1])).attr('height', (p) => Math.max(0, y(p[0]) - y(p[1]) - (p[1] > p[0] ? 1 : 0)))
      .on('pointermove', (ev, p) => tip.show(ev, [p.data.Month, ...KEYS.map((k) => `${k}: ${p.data[k]}`), `Total: ${p.data.Total}`]))
      .on('pointerleave', () => tip.hide())
      .on('click', (ev, p) => { tip.hide(); dash.setParams({ month: dash.params().month === p.data.Month ? '' : p.data.Month }); });
    svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'val').attr('text-anchor', 'middle')
      .attr('x', (r) => x(r.Month) + x.bandwidth() / 2).attr('y', (r) => y(r.Total) - 5).text((r) => r.Total);
  });

  const causeChart = (limit) => (el) => {
    const d = ready(el, 'by_cause');
    if (notOk(el, d, 'Root causes')) return;
    const rows = limit ? d.data.slice(0, limit) : d.data;
    hbar(el, rows.map((r) => ({
      label: r['Root cause'], parts: parts(r), note: limit ? `(${r['Share %']}%)` : `(${r['Share %']}%, cum ${r['Cumulative %']}%)`,
      tip: [r['Root cause'], `${r.Complaints} complaints (${r['Share %']}%)`, ...KEYS.map((k) => `${k}: ${r[k]}`)],
    })), { aria: 'Complaints by root cause, largest first', onClick: (row) => dash.setParams({ cause: dash.params().cause === row.label ? '' : row.label }) });
  };
  dash.draw('c-cause-top', causeChart(5));
  dash.draw('c-cause', causeChart(0));

  dash.draw('c-owner', (el) => {
    const d = ready(el, 'by_owner');
    if (notOk(el, d, 'Owner areas')) return;
    hbar(el, d.data.map((r) => ({ label: r['Owner area'], parts: parts(r) })), { aria: 'Complaints by owning team' });
  });

  dash.draw('c-product', (el) => {
    const d = ready(el, 'by_product');
    if (notOk(el, d, 'Products')) return;
    hbar(el, d.data.map((r) => ({ label: r.Product, parts: parts(r) })), {
      aria: 'Complaints by product', onClick: (row) => dash.setParams({ product: dash.params().product === row.label ? '' : row.label }),
    });
  });

  const RES_C = {
    'Part replacement': dash.colors[0], 'Full replacement': 'var(--qa-pending)', 'Tech visit': dash.colors[2] || dash.colors[1],
    'Correct item sent': dash.colors[3] || dash.colors[1], 'No defect': 'var(--qa-solved)', 'In process': 'var(--qa-prog)', 'Not recorded': 'var(--cds-chart-muted)',
  };
  const RES_NOTE = {
    'Part replacement': 'Part sent to customer', 'Full replacement': 'Whole unit replaced', 'Tech visit': 'Technician visited / fixed',
    'Correct item sent': 'Wrong item, right one sent', 'No defect': 'Checked – nothing wrong', 'In process': 'Still being worked on', 'Not recorded': 'Closed, action not logged',
  };
  const resOrder = () => window.QA_RES_ORDER || Object.keys(RES_C);
  const pickRes = (r) => dash.setParams({ resolution: dash.params().resolution === r ? '' : r });

  dash.draw('c-resolution', (el) => {
    const d = ready(el, 'by_resolution');
    if (notOk(el, d, 'Resolution types')) return;
    hbar(el, d.data.map((r) => ({
      label: r.Resolution, value: r.Complaints, color: RES_C[r.Resolution] || dash.colors[0], note: `(${r['Share %']}%)`,
    })), { aria: 'Complaints by how they were resolved', onClick: (row) => pickRes(row.label) });
  });

  dash.draw('c-res-mix', (el) => {
    const d = ready(el, 'by_resolution');
    if (notOk(el, d, 'Resolution types')) return;
    hbar(el, d.data.map((r) => ({
      label: r.Resolution, parts: parts(r), note: `(${r['Share %']}%)`,
      tip: [r.Resolution, `${r.Complaints} complaints (${r['Share %']}%)`, ...KEYS.map((k) => `${k}: ${r[k]}`), `Avg TAT: ${r['Avg TAT (days)'] ?? '—'} days`],
    })), { aria: 'Complaints by resolution, split by status', onClick: (row) => pickRes(row.label) });
  });

  dash.draw('r-tiles', (el) => {
    const d = ready(el, 'by_resolution');
    if (notOk(el, d, 'Resolution types')) return;
    if (!d.data.length) return note(el, 'No complaints for these filters.');
    const cur = dash.params().resolution || '';
    el.replaceChildren(...d.data.map((r) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile res-tile';
      b.style.setProperty('--tile-c', RES_C[r.Resolution] || 'var(--color-border-line)');
      b.setAttribute('aria-pressed', String(cur === r.Resolution));
      const where = `Resolution=${encodeURIComponent(r.Resolution)}`;
      const lbl = document.createElement('div'); lbl.className = 'lbl'; lbl.textContent = r.Resolution;
      const num = document.createElement('div'); num.className = 'num'; num.textContent = fmt(r.Complaints);
      num.setAttribute('data-source', 'by_resolution'); num.setAttribute('data-field', 'Complaints'); num.setAttribute('data-where', where);
      const nt = document.createElement('div'); nt.className = 'note';
      const sh = document.createElement('span'); sh.textContent = `${r['Share %']}`;
      sh.setAttribute('data-source', 'by_resolution'); sh.setAttribute('data-field', 'Share %'); sh.setAttribute('data-where', where);
      nt.append('(', sh, `%) · ${RES_NOTE[r.Resolution] || ''}`);
      b.append(lbl, num, nt);
      b.addEventListener('click', () => pickRes(r.Resolution));
      return b;
    }));
  });

  // Matrix of <rowKey> × resolution, cells shaded by count
  const resMatrix = (name, id, rowKey, what, sortRows) => dash.draw(name, (el) => {
    const d = ready(el, id);
    if (notOk(el, d, what)) return;
    if (!d.data.length) return note(el, 'No complaints for these filters.');
    el.replaceChildren();
    const cols = resOrder().filter((r) => d.data.some((x) => x.Resolution === r));
    const rowTot = d3.rollups(d.data, (v) => d3.sum(v, (r) => r.Complaints), (r) => r[rowKey]);
    const rows = sortRows ? sortRows(rowTot) : rowTot.sort((a, b) => b[1] - a[1]);
    const max = d3.max(d.data, (r) => r.Complaints) || 1;
    const look = new Map(d.data.map((r) => [`${r[rowKey]}|${r.Resolution}`, r.Complaints]));
    const table = document.createElement('table');
    table.className = 'heat';
    const hr = table.createTHead().insertRow();
    [rowKey, ...cols, 'Total'].forEach((h, i, a) => { const th = document.createElement('th'); th.textContent = h; if (i === a.length - 1) th.className = 'n'; hr.append(th); });
    const tb = table.createTBody();
    rows.forEach(([k, tot]) => {
      const tr = tb.insertRow();
      const td0 = tr.insertCell(); td0.textContent = k; td0.style.whiteSpace = 'nowrap';
      cols.forEach((c) => {
        const n = look.get(`${k}|${c}`) || 0;
        const td = tr.insertCell();
        td.className = 'c';
        if (!n) return;
        td.textContent = n;
        td.setAttribute('data-source', id);
        td.setAttribute('data-field', 'Complaints');
        td.setAttribute('data-where', `${encodeURIComponent(rowKey)}=${encodeURIComponent(k)}&Resolution=${encodeURIComponent(c)}`);
        const pct = Math.round(15 + 70 * (n / max));
        td.style.background = `color-mix(in srgb, ${RES_C[c] || dash.colors[0]} ${pct}%, transparent)`;
        if (pct > 55) td.style.color = 'var(--color-bg)';
      });
      const tdT = tr.insertCell(); tdT.className = 'n'; tdT.textContent = tot; tdT.style.fontWeight = '500';
    });
    el.append(table);
  });
  resMatrix('m-res-product', 'res_by_product', 'Product', 'Product × resolution');
  resMatrix('m-res-cause', 'res_by_cause', 'Root cause', 'Root cause × resolution');
  const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  const monKey = (m) => { const p = String(m).split(' '); return p.length === 2 && MON[p[0]] ? Number(p[1]) * 100 + MON[p[0]] : 999999; };
  resMatrix('m-res-month', 'res_by_month', 'Month', 'Month × resolution', (rt) => rt.sort((a, b) => monKey(a[0]) - monKey(b[0])));

  dash.draw('c-ageing', (el) => {
    const d = ready(el, 'open_ageing');
    if (notOk(el, d, 'Ageing')) return;
    const sev = { '0–7 days': dash.colors[0], '8–15 days': 'var(--qa-prog)', '16–30 days': 'var(--qa-pending)', 'Over 30 days': 'var(--qa-pending)', 'Date not logged': 'var(--cds-chart-muted)' };
    hbar(el, d.data.filter((r) => r.Band !== 'Date not logged' || r.Complaints > 0)
      .map((r) => ({ label: r.Band, value: r.Complaints, color: sev[r.Band] })), { aria: 'Open complaints by days waiting' });
  });

  dash.draw('c-heat', (el) => {
    const d = ready(el, 'heat');
    if (notOk(el, d, 'Product × root cause')) return;
    if (!d.data.length) return note(el, 'No complaints for these filters.');
    el.replaceChildren();
    const prodTotals = d3.rollups(d.data, (v) => d3.sum(v, (r) => r.Complaints), (r) => r.Product).sort((a, b) => b[1] - a[1]);
    const causeTotals = d3.rollups(d.data, (v) => d3.sum(v, (r) => r.Complaints), (r) => r['Root cause']).sort((a, b) => b[1] - a[1]);
    const max = d3.max(d.data, (r) => r.Complaints) || 1;
    const look = new Map(d.data.map((r) => [`${r.Product}|${r['Root cause']}`, r.Complaints]));
    const table = document.createElement('table');
    table.className = 'heat';
    const hr = table.createTHead().insertRow();
    ['Product', ...causeTotals.map(([c]) => c), 'Total'].forEach((h, i, a) => {
      const th = document.createElement('th'); th.textContent = h; if (i === a.length - 1) th.className = 'n'; hr.append(th);
    });
    const tb = table.createTBody();
    prodTotals.forEach(([p, tot]) => {
      const tr = tb.insertRow();
      const td0 = tr.insertCell(); td0.textContent = p; td0.style.whiteSpace = 'nowrap';
      causeTotals.forEach(([c]) => {
        const n = look.get(`${p}|${c}`) || 0;
        const td = tr.insertCell();
        td.className = 'c';
        if (!n) return;
        td.textContent = n;
        td.setAttribute('data-source', 'heat');
        td.setAttribute('data-field', 'Complaints');
        td.setAttribute('data-where', `Product=${encodeURIComponent(p)}&Root%20cause=${encodeURIComponent(c)}`);
        const pct = Math.round(15 + 70 * (n / max));
        td.style.background = `color-mix(in srgb, ${dash.colors[0]} ${pct}%, transparent)`;
        if (pct > 55) td.style.color = 'var(--color-bg)';
      });
      const tdT = tr.insertCell(); tdT.className = 'n'; tdT.textContent = tot; tdT.style.fontWeight = '500';
    });
    el.append(table);
  });

  // ---- tables -------------------------------------------------------------
  const miniBar = (r) => {
    const box = document.createElement('div');
    box.className = 'mini';
    const t = KEYS.reduce((s, k) => s + (r[k] || 0), 0) || 1;
    KEYS.forEach((k) => { if (!r[k]) return; const s = document.createElement('span'); s.style.width = `${(r[k] / t) * 100}%`; s.style.background = C[k]; box.append(s); });
    return box;
  };
  const fillTable = (name, id, cols, keyCol) => dash.draw(name, (tb) => {
    const d = ready(tb, id);
    tb.replaceChildren();
    const msg = (text) => { const td = tb.insertRow().insertCell(); td.colSpan = cols.length; td.className = 'empty'; td.textContent = text; };
    if (d.status === 'error') return msg("This table couldn't load.");
    if (d.status !== 'ok') return;
    if (!d.data.length) return msg('Nothing here for these filters.');
    for (const r of d.data) {
      const tr = tb.insertRow();
      if (keyCol) tr.dataset.key = encodeURIComponent(r[keyCol] ?? '');
      for (const c of cols) {
        const td = tr.insertCell();
        const v = r[c.f];
        if (c.pill) {
          const s = document.createElement('span');
          s.className = `pill ${v === 'In progress' ? 'prog' : v}`;
          s.textContent = fmt(v);
          td.append(s);
        } else td.textContent = v == null ? '' : fmt(v);
        if (c.n) td.classList.add('n');
        if (c.wrap) td.classList.add('wrap');
        if (c.bad && v != null && v > 15) td.classList.add('bad');
        if (c.mini) {
          const wrap = document.createElement('div');
          wrap.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:8px';
          const num = document.createElement('span');
          num.textContent = fmt(v);
          wrap.append(miniBar(r), num);
          td.replaceChildren(wrap);
        }
      }
    }
  });
  fillTable('tb-product', 'by_product', [{ f: 'Product' }, { f: 'Complaints', n: 1, mini: 1 }, { f: 'Open', n: 1 }, { f: 'Full replacements', n: 1 }, { f: 'Top root cause' }]);
  fillTable('tb-vendor', 'by_vendor', [{ f: 'Vendor' }, { f: 'Complaints', n: 1, mini: 1 }, { f: 'Open', n: 1 }, { f: 'Solved %', n: 1 }, { f: 'Top root cause' }]);
  fillTable('tb-open', 'open_list', [{ f: 'No' }, { f: 'Status', pill: 1 }, { f: 'Age (days)', n: 1, bad: 1 }, { f: 'Escalated' }, { f: 'Product' }, { f: 'Root cause' }, { f: 'Vendor' }, { f: 'Action taken', wrap: 1 }], 'No');
  fillTable('tb-res-summary', 'by_resolution', [{ f: 'Resolution' }, { f: 'Complaints', n: 1, mini: 1 }, { f: 'Share %', n: 1 }, { f: 'Avg TAT (days)', n: 1 }, { f: 'Top root cause' }, { f: 'Top product' }], 'Resolution');
  fillTable('tb-res', 'res_list', [{ f: 'No' }, { f: 'Resolution' }, { f: 'Status', pill: 1 }, { f: 'Month' }, { f: 'Product' }, { f: 'Root cause' }, { f: 'Vendor' }, { f: 'TAT (days)', n: 1 }, { f: 'Action taken', wrap: 1 }, { f: 'Resolution read from' }], 'No');
  fillTable('tb-capa', 'capa', [{ f: 'Ref' }, { f: 'Category' }, { f: 'Root cause group' }, { f: 'Issue', wrap: 1 }, { f: 'Corrective action', wrap: 1 }, { f: 'Implemented' }]);
  fillTable('tb-fb', 'fb_rows', [{ f: 'Ref' }, { f: 'Product' }, { f: 'Issue' }, { f: 'Customers', n: 1 }, { f: 'What customers reported', wrap: 1 }, { f: 'RCA / corrective action', wrap: 1 }, { f: 'Owner' }, { f: 'Action month' }]);

  // Raw data: every column of the sheet, in sheet order
  dash.draw('tb-raw', (tb) => {
    const d = ready(tb, 'escalations');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    const cols = d.data.length ? Object.keys(d.data[0]) : [];
    const head = tb.closest('table').querySelector('thead tr');
    head.replaceChildren(...cols.map((c) => { const th = document.createElement('th'); th.textContent = c; return th; }));
    for (const r of d.data) {
      const tr = tb.insertRow();
      tr.dataset.key = encodeURIComponent(r.No ?? '');
      for (const c of cols) {
        const td = tr.insertCell();
        td.textContent = r[c] == null ? '' : String(r[c]);
        if (c === 'EMail Subject Line' || c === 'RCA Status' || c === 'status') td.className = 'wrap';
      }
    }
  });

  // ---- sales vs complaints ------------------------------------------------
  const inr = (v) => (v == null ? '—' : v >= 1e7 ? `₹${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(1)} L` : `₹${d3.format(',')(Math.round(v))}`);
  const pctf = (v) => (v == null ? '—' : `${v}%`);
  const salesNum = (name, field, f) => dash.draw(name, (el) => {
    const d = ready(el, 'sales_kpi');
    const row = d.status === 'ok' && Array.isArray(d.data) ? d.data[0] : null;
    el.textContent = row ? (f ? f(row[field]) : fmt(row[field])) : '—';
  });
  salesNum('s-units', 'Units sold');
  salesNum('s-value', 'Sales value', inr);
  salesNum('s-orders', 'Orders');
  salesNum('s-complaints', 'Complaints on these categories');
  salesNum('s-rate', 'Complaint rate %', pctf);
  salesNum('k-rate', 'Complaint rate %', pctf);
  salesNum('k-rate-units', 'Units sold');

  const rateChart = (name, id, key, what) => dash.draw(name, (el) => {
    const d = ready(el, id);
    if (notOk(el, d, what)) return;
    const rows = d.data.filter((r) => r['Units sold'] > 0);
    hbar(el, rows.map((r) => ({
      label: r[key], value: r['Complaint rate %'] ?? 0, note: `${r.Complaints} of ${fmt(r['Units sold'])}`,
      tip: [r[key], `Complaint rate: ${pctf(r['Complaint rate %'])}`, `Complaints: ${r.Complaints} (${r.Open} open)`, `Units sold: ${fmt(r['Units sold'])}`, `Sales: ${inr(r['Sales value'])}`],
    })), { aria: `Complaint rate by ${key.toLowerCase()}`, fmt: pctf });
  });
  rateChart('c-rate-cat', 'rate_by_category', 'Category', 'Category rates');
  rateChart('c-rate-prod', 'rate_by_product', 'Product', 'Product rates');

  const fillRateTable = (name, id, cols, soldOnly) => dash.draw(name, (tb) => {
    const d = ready(tb, id);
    tb.replaceChildren();
    const msg = (text) => { const td = tb.insertRow().insertCell(); td.colSpan = cols.length; td.className = 'empty'; td.textContent = text; };
    if (d.status === 'error') return msg("Sales couldn't load.");
    if (d.status !== 'ok') return;
    const list = soldOnly ? d.data.filter((r) => r['Units sold'] > 0) : d.data;
    if (!list.length) return msg('Nothing here for these filters.');
    for (const r of list) {
      const tr = tb.insertRow();
      tr.dataset.key = encodeURIComponent(r[cols[0].f] ?? '');
      for (const c of cols) {
        const td = tr.insertCell();
        const v = r[c.f];
        td.textContent = c.money ? inr(v) : c.pct ? pctf(v) : v == null ? '' : fmt(v);
        if (c.n) td.classList.add('n');
        if (c.pct && v != null && v >= 5) td.classList.add('bad');
      }
    }
  });
  salesNum('ov-units', 'Units sold');
  salesNum('ov-value', 'Sales value', inr);
  salesNum('ov-comp', 'Complaints on these categories');
  salesNum('ov-rate', 'Complaint rate %', pctf);
  fillRateTable('tb-ov-cat', 'rate_by_category', [{ f: 'Category' }, { f: 'Units sold', n: 1 }, { f: 'Sales value', n: 1, money: 1 }, { f: 'Complaints', n: 1 }, { f: 'Open', n: 1 }, { f: 'Complaint rate %', n: 1, pct: 1 }], true);
  fillRateTable('tb-rate-month', 'rate_by_month', [{ f: 'Month' }, { f: 'Units sold', n: 1 }, { f: 'Sales value', n: 1, money: 1 }, { f: 'Complaints', n: 1 }, { f: 'Complaint rate %', n: 1, pct: 1 }]);
  fillRateTable('tb-rate-prod', 'rate_by_product', [{ f: 'Product' }, { f: 'Category' }, { f: 'Units sold', n: 1 }, { f: 'Sales value', n: 1, money: 1 }, { f: 'Complaints', n: 1 }, { f: 'Open', n: 1 }, { f: 'Complaint rate %', n: 1, pct: 1 }]);

  // ---- refresh tab --------------------------------------------------------
  const RF = ['escalations', 'rca_summary', 'feedback_capa', 'sales'];
  const when = (d) => (d ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : 'time not known');
  const isLive = () => !!(window.QA_LIVE_URL || '').trim();
  RF.forEach((id) => {
    dash.draw(`rf-n-${id}`, (el) => { const d = dash.data(id); el.textContent = d.status === 'ok' ? fmt(d.data.length) : '—'; });
    dash.draw(`rf-${id}`, (el) => {
      const s = dash.source(id) || {};
      el.textContent = s.busy ? 'Reading…' : s.error ? `Couldn't refresh: ${s.error}. Showing the last figures.` : `${s.from} · ${when(s.at)}`;
      el.classList.toggle('bad', !!s.error);
    });
  });
  dash.draw('built-at', (el) => {
    const s = dash.source('escalations') || {};
    el.textContent = s.busy ? 'reading the sheet…' : `${s.from}, ${when(s.at)}`;
  });
  dash.draw('rf-mode', (el) => {
    el.textContent = isLive()
      ? 'The three sheet tabs are read live from the Google Sheet each time this page opens. Refresh reads them again now.'
      : 'The live sheet link is not connected yet, so Refresh gets the newest snapshot saved on GitHub. To show today\'s sheet, load an Excel copy below.';
  });
  const msg = (text, bad) => document.querySelectorAll('.qa #refresh-msg').forEach((p) => { p.textContent = text; p.hidden = !text; p.classList.toggle('bad', !!bad); });
  const run = async (ids, b) => { b.disabled = true; msg(''); await dash.refresh(ids); b.disabled = false; };
  document.querySelectorAll('.qa [data-refresh]').forEach((b) => b.addEventListener('click', () => run([b.getAttribute('data-refresh')], b)));
  document.querySelectorAll('.qa #refresh-all').forEach((b) => b.addEventListener('click', () => run(RF, b)));
  document.querySelectorAll('.qa #rf-file').forEach((inp) => inp.addEventListener('change', async () => {
    const f = inp.files[0];
    if (!f) return;
    msg('Reading the file…');
    try {
      await dash.loadFile(f);
      msg(`Loaded ${dash.data('escalations').data.length} rows. Every tab now shows this file, on this screen only.`);
      document.querySelectorAll('.qa #rf-save').forEach((b) => { b.disabled = false; });
    } catch (e) { msg(`Couldn't read that file: ${e.message}`, true); }
    inp.value = '';
  }));
  document.querySelectorAll('.qa #rf-save').forEach((b) => b.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([dash.dataJs()], { type: 'text/javascript' }));
    a.download = 'data.js';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }));
})();
