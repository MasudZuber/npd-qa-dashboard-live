// Small stand-in for the Claude dashboard runtime, so calcs.js and draw.js run on a plain web page.
// Data comes from data.js (window.QA_DATA), built by make_data_js.py.
(function () {
  const calcs = {}, draws = {}, listeners = [];
  const base = {};
  let cache = {};
  let params = { month: '', category: '', product: '', vendor: '', cause: '', status: '', resolution: '' };

  const compute = (id) => {
    if (id in cache) return cache[id];
    if (id in base) return (cache[id] = { status: 'ok', data: base[id] });
    const c = calcs[id];
    if (!c) return { status: 'error', data: null };
    try {
      const ins = c.inputs.map(compute);
      if (ins.some((d) => d.status !== 'ok')) return (cache[id] = { status: 'error', data: null });
      return (cache[id] = { status: 'ok', data: c.fn(...ins.map((d) => d.data)) });
    } catch (e) {
      console.error(`calc ${id} failed`, e);
      return (cache[id] = { status: 'error', data: null });
    }
  };

  const render = () => {
    cache = {};
    for (const [name, fn] of Object.entries(draws)) {
      document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
        try { fn(el); } catch (e) { console.error(`draw ${name} failed`, e); }
      });
    }
    listeners.forEach((f) => f());
  };

  // ---- where the data comes from: saved snapshot, live sheet link, or an Excel copy of the sheet
  const TABS = ['escalations', 'rca_summary', 'feedback_capa'], ALL = [...TABS, 'sales'];
  const state = {};
  const live = () => (window.QA_LIVE_URL || '').trim();
  const builtTime = (D) => { const d = new Date(String(D.builtAt || '').replace(' UTC', 'Z').replace(' ', 'T')); return isNaN(d) ? null : d; };
  const put = (D, ids, from, at) => ids.forEach((k) => {
    if (!Array.isArray(D[k])) return;
    base[k] = D[k];
    state[k] = { from, at, busy: false, error: '' };
  });
  const getText = async (url) => {
    const r = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`the server answered ${r.status}`);
    return r.text();
  };
  const readLive = async () => {
    const text = await getText(live());
    let D;
    try { D = JSON.parse(text); } catch (e) { throw new Error('the live link gave a sign-in page, not data. Its access must be "Anyone"'); }
    if (D.error) throw new Error(D.error);
    if (!TABS.every((k) => Array.isArray(D[k]))) throw new Error('the live link gave no sheet data');
    return D;
  };
  const readSnapshot = async () => {
    const t = await getText('data.js');
    return JSON.parse(t.slice(t.indexOf('{')).replace(/;\s*$/, ''));
  };
  const readSales = async () => {
    const s = JSON.parse(await getText('sales.json'));
    return { sales: s.data.map((r) => Object.fromEntries(s.columns.map((c, i) => [c, r[i]]))) };
  };
  // Re-reads the given sources and redraws. A source that fails keeps its last figures.
  const refresh = async (ids) => {
    ids.forEach((k) => { state[k] = { ...state[k], busy: true, error: '' }; });
    render();
    const run = async (keys, read) => {
      if (!keys.length) return;
      try { const [D, from, at] = await read(); put(D, keys, from, at); } catch (e) {
        keys.forEach((k) => { state[k] = { ...state[k], busy: false, error: e.message }; });
      }
      render();
    };
    await Promise.all([
      run(ids.filter((k) => TABS.includes(k)), async () => {
        if (live()) return [await readLive(), 'Live sheet', new Date()];
        const D = await readSnapshot();
        return [D, 'Saved snapshot', builtTime(D)];
      }),
      run(ids.filter((k) => k === 'sales'), async () => [await readSales(), 'Saved snapshot', state.sales.at]),
    ]);
    return ids.every((k) => !state[k].error);
  };
  const script = (src) => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => no(new Error('the Excel reader could not be downloaded'));
    document.head.append(s);
  });
  // An Excel copy of the sheet, read inside this browser only
  const loadFile = async (file) => {
    if (!window.XLSX) await script('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
    const wb = XLSX.read(await file.arrayBuffer());
    const tabs = {};
    wb.SheetNames.forEach((n) => {
      const ref = wb.Sheets[n]['!ref'];
      if (!ref) return;
      tabs[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { range: `A1:${ref.split(':').pop()}`, header: 1, raw: false, defval: '', blankrows: true });
    });
    put(sheetParse(tabs), TABS, 'Excel copy', new Date());
    render();
  };
  // The figures on screen as a new data.js, one record per line
  const dataJs = () => {
    const j = JSON.stringify;
    const built = new Date().toISOString().slice(0, 16).replace('T', ' ');
    return `window.QA_DATA = {\n${[`"builtAt": "${built} UTC"`, ...ALL.map((k) => `"${k}": [\n${base[k].map((r) => j(r)).join(',\n')}\n]`)].join(',\n')}\n};\n`;
  };

  window.dash = {
    colors: ['#3b6fd8', '#c2410c', '#0f766e', '#7c3aed', '#a16207'],
    calc: (id, def) => { calcs[id] = def; },
    loader: () => {},
    draw: (name, fn) => { draws[name] = fn; },
    data: (id) => compute(id),
    params: () => ({ ...params }),
    setParams: (p) => { params = { ...params, ...p }; render(); },
    resetParams: () => { Object.keys(params).forEach((k) => { params[k] = ''; }); render(); },
    onData: (f) => listeners.push(f),
    setLink: (id) => { history.replaceState(null, '', `#${id}`); },
    source: (id) => state[id],
    refresh, loadFile, dataJs,
    start: () => {
      const D = window.QA_DATA || {};
      put(D, ALL, 'Saved snapshot', builtTime(D));
      render();
      if (live()) refresh(TABS); // live link set up: read the sheet on every open
      let w = window.innerWidth;
      window.addEventListener('resize', () => { if (Math.abs(window.innerWidth - w) > 40) { w = window.innerWidth; render(); } });
    },
  };
})();
