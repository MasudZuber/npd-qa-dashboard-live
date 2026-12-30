// Cleans the escalation log and works out every figure on the page.
(function () {
  const RES_ORDER = ['Part replacement', 'Full replacement', 'Tech visit', 'Correct item sent', 'No defect', 'In process', 'Not recorded'];
  window.QA_RES_ORDER = RES_ORDER;
  dash.calc('complaints', {
    title: 'Complaints (cleaned)',
    description: 'One row per logged escalation, with month, product, root cause, owner, vendor, resolution and status tidied into fixed groups.',
    inputs: ['escalations'],
    fn: (escalations) => {
      const get = (r, k) => {
        const v = r[k];
        return v == null ? '' : String(v).trim();
      };
      const blank = (v) => !v || v === '-';
      const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
      const NAMES = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const pad = (n) => String(n).padStart(2, '0');
      const fixO = (s) => s.replace(/0ct/gi, 'Oct').replace(/n0v/gi, 'Nov');
      const parseDate = (s) => {
        s = fixO(s || '').trim();
        if (/^\d{5}$/.test(s)) {
          const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 864e5);
          return d.toISOString().slice(0, 10);
        }
        const m = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3}|\d{1,2})[-/ ](\d{4})/);
        if (!m) return null;
        const mon = /\d/.test(m[2]) ? Number(m[2]) : MONTHS[m[2].toLowerCase()];
        if (!mon || mon > 12) return null;
        return `${m[3]}-${pad(mon)}-${pad(Number(m[1]))}`;
      };
      const monthKey = (s) => {
        const m = fixO(s || '').trim().match(/^([A-Za-z]{3})[-\s]*(\d{4})/);
        return m && MONTHS[m[1].toLowerCase()] ? `${m[2]}-${pad(MONTHS[m[1].toLowerCase()])}` : null;
      };
      const today = new Date();
      const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
      const days = (a, b) => Math.round((b - Date.parse(a)) / 864e5);

      const cause = (rca) => {
        const t = rca.toLowerCase();
        if (blank(t)) return 'RCA not recorded';
        if (/no issue/.test(t)) return 'No issue found';
        if (/transit|intragate|handling/.test(t)) return 'In-transit / handling damage';
        if (/wrong dispatch|miss dispatch/.test(t)) return 'Wrong dispatch';
        if (/moisture|wet/.test(t)) return 'Moisture / wet wood';
        if (/missing|packing|hardware/.test(t)) return 'Missing / wrong parts';
        if (/manif|manuf|weild|weld|finishing|lubric|wire|rails/.test(t)) return 'Manufacturing defect';
        if (/install|assembly/.test(t)) return 'Installation / assembly';
        if (/misunderstand|awareness|aked|video|communicat/.test(t)) return 'Communication gap';
        return 'Other';
      };
      const OWNER = {
        'In-transit / handling damage': 'Logistics / courier',
        'Wrong dispatch': 'Warehouse / dispatch',
        'Moisture / wet wood': 'Vendor / factory',
        'Missing / wrong parts': 'Vendor / factory',
        'Manufacturing defect': 'Vendor / factory',
        'Installation / assembly': 'Installation / CRM',
        'Communication gap': 'CX communication',
        'No issue found': 'No defect found',
        'RCA not recorded': 'Not recorded',
        Other: 'Other',
      };

      const out = [];
      for (const r of escalations) {
        const cat = get(r, 'Category'), sub = get(r, 'Sub-Category'), sku = get(r, 'Product SKU');
        const issue = get(r, 'Customer escalation issue'), rca = get(r, 'RCA Status');
        const esc = get(r, 'Escalation Date');
        const used = [cat, sub, sku, esc, rca, get(r, 'status'), issue, get(r, 'ORDER ID'), get(r, 'EMail Subject Line')].filter((v) => !blank(v)).length > 1; // one lone cell is a stray entry, not a complaint
        if (!used) continue;

        // The SKU decides category and product when it names one; otherwise fall back to the issue and email subject
        const pick = (t) => (/bed ?side|side ?table/.test(t) ? 'Ohayo Bedside Table'
          : /ohayo/.test(t) ? 'Ohayo Bed'
          : /katachi/.test(t) ? 'Katachi Bed'
          : /\bnoa\b|nova/.test(t) ? 'Noa Recliner'
          : /enso/.test(t) ? 'Enso Recliner'
          : /orig/.test(t) ? 'Original Mattress' : null);
        const pickCat = (t) => (/bed ?side|side ?table/.test(t) ? 'Bedside table'
          : /sc-orig/.test(t) ? 'Mattress'
          : /recl|\bnoa\b|nova|enso/.test(t) ? 'Recliner'
          : /bed|ohayo|katachi|orig/.test(t) ? 'Bed' : null);
        const skuT = sku.toLowerCase();
        const restT = `${cat} ${sub} ${issue} ${get(r, 'EMail Subject Line')}`.toLowerCase();
        const category = pickCat(skuT) || pickCat(restT) || 'Not recorded';
        const product = pick(skuT) || pick(restT)
          || (category === 'Recliner' ? 'Recliner (model not logged)' : category === 'Bed' ? 'Bed (model not logged)' : 'Not recorded');
        const sz = sku.match(/(\d{2})\s*[x×*]\s*(\d{2})/i);

        const fin = get(r, 'Final Status').toLowerCase(), rem = get(r, 'Remarks').toLowerCase();
        const status = fin === 'done' || fin === 'resolved' ? 'Solved' : fin === 'pending' || rem === 'pending' ? 'Pending' : 'In progress';

        const v = (get(r, 'Vendor') || get(r, 'Vendore')).toLowerCase();
        const vendor = /nxt|nex/.test(v) ? 'NXTWOOD' : /art/.test(v) ? 'ARTZONE' : /factory/.test(v) ? 'Factory'
          : /lital/.test(v) ? 'Lital Nap' : /lns/.test(v) ? 'LNS' : blank(v) ? 'Not recorded' : (get(r, 'Vendor') || get(r, 'Vendore'));

        // Resolution: the Replacment column decides; where it is blank, the action written in "status" does
        const rep = get(r, 'Replacment').toLowerCase(), st = get(r, 'status').toLowerCase();
        const fromCol = /in proc|in prog/.test(rep) ? 'In process' : /no ?defect|no issue/.test(rep) ? 'No defect' : /part/.test(rep) ? 'Part replacement' : /full|complete/.test(rep) ? 'Full replacement'
          : /tech/.test(rep) ? 'Tech visit' : null;
        const fromText = /no defect|no is+ue/.test(st) ? 'No defect'
          : /complete replacement|full replac/.test(st) ? 'Full replacement'
          : /correct sku|correct item|right sku/.test(st) ? 'Correct item sent'
          : /part replac|hardware|side panel|headboard|foot ?board|adapter|beam/.test(st) ? 'Part replacement'
          : /technician|tech visit/.test(st) ? 'Tech visit'
          : null;
        const fin0 = get(r, 'Final Status').toLowerCase();
        const solved0 = fin0 === 'done' || fin0 === 'resolved';
        const resolution = fromCol || fromText || (solved0 ? 'Not recorded' : 'In process');
        const resolutionFrom = fromCol ? 'Replacment column' : fromText ? 'Action text (status)' : '—';

        const mk = monthKey(get(r, 'Month'));
        let escalated = parseDate(esc);
        // A date that falls outside the row's logged month (± 1) is a typo; keep the month, drop the date
        if (escalated && mk) {
          const gap = Math.abs((Number(escalated.slice(0, 4)) * 12 + Number(escalated.slice(5, 7))) - (Number(mk.slice(0, 4)) * 12 + Number(mk.slice(5, 7))));
          if (gap > 1) escalated = null;
        }
        const resolved = parseDate(get(r, 'Resolved Date'));
        const month = mk || (escalated ? escalated.slice(0, 7) : null);
        const rc = cause(rca);

        out.push({
          No: get(r, 'No'),
          Month: month ? `${NAMES[Number(month.slice(5))]} ${month.slice(0, 4)}` : 'Not recorded',
          MonthKey: month || '9999-99',
          Category: category,
          Product: product,
          Size: sz ? `${sz[1]}x${sz[2]}` : '',
          'Product SKU': sku,
          'Order ID': get(r, 'ORDER ID'),
          Issue: issue,
          'RCA (as logged)': rca,
          'Root cause': rc,
          'Owner area': OWNER[rc],
          Vendor: vendor,
          Resolution: resolution,
          'Resolution read from': resolutionFrom,
          Status: status,
          'Action taken': get(r, 'status'),
          Escalated: escalated,
          Resolved: resolved,
          'Age (days)': status !== 'Solved' && escalated ? days(escalated, todayUTC) : null,
          'TAT (days)': status === 'Solved' && escalated && resolved ? days(escalated, Date.parse(resolved)) : null,
          Qty: Number(get(r, 'Qty')) || 1,
        });
      }
      return out;
    },
  });

  dash.calc('filter_options', {
    title: 'Filter choices',
    description: 'Months, categories, products, vendors, root causes and statuses present in the complaint log and EasyEcom sales.',
    inputs: ['complaints', 'sales'],
    fn: (complaints, sales) => {
      const all = [...complaints, ...sales.map((r) => ({ Month: r.Month, MonthKey: r.MonthKey, Category: r.Category, Product: r.Product }))];
      const uniq = (k, sortKey) => [...new Map(all.filter((c) => c[k] != null && c[k] !== undefined).map((c) => [c[k], c[sortKey || k]])).entries()]
        .sort((a, b) => String(a[1]).localeCompare(String(b[1]))).map((e) => e[0]);
      return [{
        months: uniq('Month', 'MonthKey'), categories: uniq('Category'), products: uniq('Product'),
        vendors: [...new Set(complaints.map((c) => c.Vendor))].sort(), causes: [...new Set(complaints.map((c) => c['Root cause']))].sort(), statuses: ['Solved', 'Pending', 'In progress'].filter((s) => complaints.some((c) => c.Status === s)),
        resolutions: RES_ORDER.filter((s) => complaints.some((c) => c.Resolution === s)),
      }];
    },
  });

  dash.calc('cf', {
    title: 'Complaints in view',
    description: 'Cleaned complaints narrowed to the filters picked at the top of the page.',
    inputs: ['complaints'],
    fn: (complaints) => {
      const p = dash.params();
      return complaints.filter((c) =>
        (!p.month || c.Month === p.month) && (!p.category || c.Category === p.category) && (!p.vendor || c.Vendor === p.vendor)
        && (!p.product || c.Product === p.product) && (!p.cause || c['Root cause'] === p.cause) && (!p.status || c.Status === p.status)
        && (!p.resolution || c.Resolution === p.resolution));
    },
  });

  dash.calc('kpi', {
    title: 'Headline counts',
    description: 'Totals for the complaints in view.',
    inputs: ['cf'],
    fn: (complaints) => {
      const n = (s) => complaints.filter((c) => c.Status === s).length;
      const open = complaints.filter((c) => c.Status !== 'Solved');
      const aged = open.filter((c) => c['Age (days)'] != null);
      const tat = complaints.filter((c) => c['TAT (days)'] != null);
      return [{
        Total: complaints.length,
        Solved: n('Solved'),
        Pending: n('Pending'),
        'In progress': n('In progress'),
        Open: open.length,
        'Solved %': complaints.length ? Math.round((n('Solved') / complaints.length) * 100) : 0,
        'Open over 15 days': aged.filter((c) => c['Age (days)'] > 15).length,
        'Avg open age (days)': aged.length ? Math.round(aged.reduce((s, c) => s + c['Age (days)'], 0) / aged.length) : null,
        'Avg TAT (days)': tat.length ? Math.round((tat.reduce((s, c) => s + c['TAT (days)'], 0) / tat.length) * 10) / 10 : null,
        'TAT sample': tat.length,
        'Full replacements': complaints.filter((c) => c.Resolution === 'Full replacement').length,
      }];
    },
  });

  dash.calc('by_month', {
    title: 'Complaints by month and status',
    inputs: ['cf'],
    fn: (complaints) => {
      const m = new Map();
      for (const c of complaints) {
        if (!m.has(c.Month)) m.set(c.Month, { Month: c.Month, key: c.MonthKey, Solved: 0, Pending: 0, 'In progress': 0, Total: 0 });
        const r = m.get(c.Month);
        r[c.Status] += 1;
        r.Total += 1;
      }
      return [...m.values()].sort((a, b) => a.key.localeCompare(b.key)).map(({ key, ...r }) => r);
    },
  });

  const groupBy = (complaints, key) => {
    const m = new Map();
    for (const c of complaints) {
      const k = c[key];
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(c);
    }
    return m;
  };
  const top = (list, key) => {
    const m = groupBy(list, key);
    let best = null;
    for (const [k, v] of m) if (!best || v.length > best[1]) best = [k, v.length];
    return best ? best[0] : '';
  };
  const split = (v) => ({
    Solved: v.filter((c) => c.Status === 'Solved').length,
    Pending: v.filter((c) => c.Status === 'Pending').length,
    'In progress': v.filter((c) => c.Status === 'In progress').length,
  });

  dash.calc('by_cause', {
    title: 'Root causes (Pareto)',
    description: 'Complaints in view by cleaned root cause, largest first, with running share.',
    inputs: ['cf'],
    fn: (complaints) => {
      const rows = [...groupBy(complaints, 'Root cause')].map(([k, v]) => ({
        'Root cause': k, Complaints: v.length, ...split(v), Open: v.filter((c) => c.Status !== 'Solved').length,
      })).sort((a, b) => b.Complaints - a.Complaints);
      let run = 0;
      const total = complaints.length || 1;
      return rows.map((r) => {
        run += r.Complaints;
        return { ...r, 'Share %': Math.round((r.Complaints / total) * 100), 'Cumulative %': Math.round((run / total) * 100) };
      });
    },
  });

  dash.calc('by_owner', {
    title: 'Complaints by owning area',
    description: 'Which team the root cause points to.',
    inputs: ['cf'],
    fn: (complaints) => [...groupBy(complaints, 'Owner area')].map(([k, v]) => ({
      'Owner area': k, Complaints: v.length, ...split(v), Open: v.filter((c) => c.Status !== 'Solved').length,
    })).sort((a, b) => b.Complaints - a.Complaints),
  });

  dash.calc('by_product', {
    title: 'Product scorecard',
    inputs: ['cf'],
    fn: (complaints) => [...groupBy(complaints, 'Product')].map(([k, v]) => ({
      Product: k,
      Complaints: v.length,
      ...split(v),
      Open: v.filter((c) => c.Status !== 'Solved').length,
      'Top root cause': top(v, 'Root cause'),
      'Full replacements': v.filter((c) => c.Resolution === 'Full replacement').length,
    })).sort((a, b) => b.Complaints - a.Complaints),
  });

  dash.calc('heat', {
    title: 'Product × root cause',
    description: 'Complaint count for each product and root cause.',
    inputs: ['cf'],
    fn: (complaints) => {
      const m = new Map();
      for (const c of complaints) {
        const k = `${c.Product}|${c['Root cause']}`;
        m.set(k, (m.get(k) || 0) + 1);
      }
      return [...m].map(([k, n]) => ({ Product: k.split('|')[0], 'Root cause': k.split('|')[1], Complaints: n }));
    },
  });

  dash.calc('by_vendor', {
    title: 'Vendor scorecard',
    inputs: ['cf'],
    fn: (complaints) => [...groupBy(complaints, 'Vendor')].map(([k, v]) => {
      const solved = v.filter((c) => c.Status === 'Solved').length;
      return {
        Vendor: k,
        Complaints: v.length,
        ...split(v),
        Open: v.length - solved,
        'Solved %': Math.round((solved / v.length) * 100),
        'Top root cause': top(v, 'Root cause'),
      };
    }).sort((a, b) => b.Complaints - a.Complaints),
  });

  dash.calc('by_resolution', {
    title: 'How complaints were resolved',
    description: 'Complaints in view by resolution type (part / full replacement, tech visit, correct item sent, no defect), with status split, share and average turnaround.',
    inputs: ['cf'],
    fn: (complaints) => {
      const total = complaints.length || 1;
      return [...groupBy(complaints, 'Resolution')].map(([k, v]) => {
        const tat = v.filter((c) => c['TAT (days)'] != null);
        return {
          Resolution: k, Complaints: v.length, ...split(v),
          'Share %': Math.round((v.length / total) * 100),
          'Avg TAT (days)': tat.length ? Math.round((tat.reduce((s, c) => s + c['TAT (days)'], 0) / tat.length) * 10) / 10 : null,
          'Top root cause': top(v, 'Root cause'),
          'Top product': top(v, 'Product'),
        };
      }).sort((a, b) => RES_ORDER.indexOf(a.Resolution) - RES_ORDER.indexOf(b.Resolution));
    },
  });

  const crossRes = (complaints, key) => {
    const m = new Map();
    for (const c of complaints) {
      const k = `${c[key]}|${c.Resolution}`;
      m.set(k, (m.get(k) || 0) + 1);
    }
    return [...m].map(([k, n]) => ({ [key]: k.split('|')[0], Resolution: k.split('|')[1], Complaints: n }));
  };
  dash.calc('res_by_product', {
    title: 'Product × resolution',
    description: 'Complaint count for each product and resolution type.',
    inputs: ['cf'],
    fn: (complaints) => crossRes(complaints, 'Product'),
  });
  dash.calc('res_by_cause', {
    title: 'Root cause × resolution',
    description: 'Complaint count for each root cause and resolution type.',
    inputs: ['cf'],
    fn: (complaints) => crossRes(complaints, 'Root cause'),
  });
  dash.calc('res_by_month', {
    title: 'Month × resolution',
    description: 'Complaint count for each month and resolution type.',
    inputs: ['cf'],
    fn: (complaints) => crossRes(complaints, 'Month'),
  });

  dash.calc('res_list', {
    title: 'Complaints with their resolution',
    description: 'Every complaint in view with how it was resolved, in resolution order.',
    inputs: ['cf'],
    fn: (complaints) => complaints.slice()
      .sort((a, b) => RES_ORDER.indexOf(a.Resolution) - RES_ORDER.indexOf(b.Resolution) || Number(a.No) - Number(b.No))
      .map((c) => ({
        No: c.No, Resolution: c.Resolution, Status: c.Status, Month: c.Month, Product: c.Product, 'Root cause': c['Root cause'],
        Vendor: c.Vendor, 'TAT (days)': c['TAT (days)'], 'Action taken': c['Action taken'], 'Resolution read from': c['Resolution read from'],
      })),
  });

  dash.calc('open_list', {
    title: 'Open complaints by age',
    description: 'Pending and in-progress complaints in view, oldest first.',
    inputs: ['cf'],
    fn: (complaints) => complaints.filter((c) => c.Status !== 'Solved')
      .sort((a, b) => (b['Age (days)'] ?? -1) - (a['Age (days)'] ?? -1))
      .map((c) => ({
        No: c.No, Status: c.Status, 'Age (days)': c['Age (days)'], Escalated: c.Escalated, Product: c.Product,
        'Product SKU': c['Product SKU'], 'Root cause': c['Root cause'], Vendor: c.Vendor, 'Action taken': c['Action taken'],
      })),
  });

  dash.calc('open_ageing', {
    title: 'Open complaints by age band',
    inputs: ['open_list'],
    fn: (open) => {
      const bands = [['0–7 days', 0, 7], ['8–15 days', 8, 15], ['16–30 days', 16, 30], ['Over 30 days', 31, 1e9]];
      const rows = bands.map(([b, lo, hi]) => ({ Band: b, Complaints: open.filter((c) => c['Age (days)'] != null && c['Age (days)'] >= lo && c['Age (days)'] <= hi).length }));
      rows.push({ Band: 'Date not logged', Complaints: open.filter((c) => c['Age (days)'] == null).length });
      return rows;
    },
  });

  dash.calc('capa', {
    title: 'Corrective actions logged',
    description: 'Issues from the RCA tab that have a corrective action written against them.',
    inputs: ['rca_summary'],
    fn: (rca) => rca.filter((r) => r['Corrective action']).map((r, i) => ({
      Ref: `C${i + 1}`, Category: r.Category, 'Root cause group': r['Root cause group'], Issue: r.Issue,
      'Corrective action': r['Corrective action'], Implemented: r.Implemented || 'Not dated',
    })),
  });

  dash.calc('fb_rows', {
    title: 'Feedback issues with keys',
    inputs: ['feedback_capa'],
    fn: (fb) => fb.map((r, i) => ({ Ref: `F${i + 1}`, ...r })),
  });

  // ---- EasyEcom sales (snapshot in sales.json) --------------------------

  dash.calc('sales_f', {
    title: 'Sales in view',
    description: 'EasyEcom sales narrowed to the month, category and product filters (vendor, root cause and status do not apply to sales).',
    inputs: ['sales'],
    fn: (sales) => {
      const p = dash.params();
      return sales.map((r) => ({ ...r, 'Units sold': Number(r['Units sold']) || 0, 'Sales value': Number(r['Sales value']) || 0, Orders: Number(r.Orders) || 0 }))
        .filter((r) => (!p.month || r.Month === p.month) && (!p.category || r.Category === p.category) && (!p.product || r.Product === p.product));
    },
  });

  const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);

  dash.calc('sales_kpi', {
    title: 'Sales vs complaints – headline',
    description: 'Units sold, sales value and orders from EasyEcom against complaints in view. Complaint rate = complaints on beds, bedside tables and recliners ÷ units sold.',
    inputs: ['sales_f', 'cf'],
    fn: (sales, complaints) => {
      const units = sales.reduce((s, r) => s + r['Units sold'], 0);
      const matched = complaints.filter((c) => ['Bed', 'Bedside table', 'Recliner'].includes(c.Category)).length;
      return [{
        'Units sold': units,
        'Sales value': Math.round(sales.reduce((s, r) => s + r['Sales value'], 0)),
        Orders: sales.reduce((s, r) => s + r.Orders, 0),
        Complaints: complaints.length,
        'Complaints on these categories': matched,
        'Complaint rate %': pct(matched, units),
      }];
    },
  });

  const rateRows = (sales, complaints, key, extra) => {
    const m = new Map();
    const row = (k) => {
      if (!m.has(k)) m.set(k, { [key]: k, 'Units sold': 0, 'Sales value': 0, Orders: 0, Complaints: 0, Open: 0, ...(extra ? extra(k) : {}) });
      return m.get(k);
    };
    for (const r of sales) { const x = row(r[key]); x['Units sold'] += r['Units sold']; x['Sales value'] += r['Sales value']; x.Orders += r.Orders; if (extra) Object.assign(x, extra(r[key], r)); }
    for (const c of complaints) { const x = row(c[key]); x.Complaints += 1; if (c.Status !== 'Solved') x.Open += 1; if (extra) Object.assign(x, extra(c[key], c)); }
    return [...m.values()].map((x) => ({ ...x, 'Sales value': Math.round(x['Sales value']), 'Complaint rate %': pct(x.Complaints, x['Units sold']) }));
  };

  dash.calc('rate_by_category', {
    title: 'Complaint rate by category',
    description: 'Complaints ÷ units sold for each category. Categories with no EasyEcom sales show no rate.',
    inputs: ['sales_f', 'cf'],
    fn: (sales, complaints) => rateRows(sales, complaints, 'Category')
      .sort((a, b) => (b['Units sold'] > 0) - (a['Units sold'] > 0) || (b['Complaint rate %'] ?? -1) - (a['Complaint rate %'] ?? -1)),
  });

  dash.calc('rate_by_product', {
    title: 'Complaint rate by product',
    description: 'Complaints ÷ units sold for each product.',
    inputs: ['sales_f', 'cf'],
    fn: (sales, complaints) => rateRows(sales, complaints, 'Product', (k, r) => (r && r.Category ? { Category: r.Category } : {}))
      .sort((a, b) => (b['Units sold'] > 0) - (a['Units sold'] > 0) || (b['Complaint rate %'] ?? -1) - (a['Complaint rate %'] ?? -1) || b.Complaints - a.Complaints),
  });

  dash.calc('rate_by_month', {
    title: 'Complaint rate by month',
    description: 'Units sold and complaints logged in each month.',
    inputs: ['sales_f', 'cf'],
    fn: (sales, complaints) => {
      const keys = new Map([...sales.map((r) => [r.Month, r.MonthKey]), ...complaints.map((c) => [c.Month, c.MonthKey])]);
      const scoped = complaints.filter((c) => ['Bed', 'Bedside table', 'Recliner'].includes(c.Category));
      return rateRows(sales, scoped, 'Month').map((r) => ({ ...r, key: keys.get(r.Month) || '9999' }))
        .sort((a, b) => String(a.key).localeCompare(String(b.key))).map(({ key, ...r }) => r);
    },
  });
})();
