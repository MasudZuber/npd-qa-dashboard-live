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
    // Re-fetch data.js past the CDN cache and redraw, without a page reload.
    // Returns {changed, builtAt}; throws if the file can't be read or parsed.
    refreshData: async () => {
      const r = await fetch(`data.js?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`data.js came back ${r.status}`);
      const scope = {};
      new Function('window', await r.text())(scope);
      const D = scope.QA_DATA;
      if (!D || !Array.isArray(D.escalations)) throw new Error('data.js did not parse');
      const was = (window.QA_DATA || {}).builtAt;
      window.QA_DATA = D;
      ['escalations', 'rca_summary', 'feedback_capa', 'sales'].forEach((k) => { base[k] = D[k] || []; });
      const stamp = document.getElementById('built-at');
      if (stamp) stamp.textContent = D.builtAt || 'unknown';
      render();
      return { changed: D.builtAt !== was, builtAt: D.builtAt || 'unknown' };
    },
    start: () => {
      const D = window.QA_DATA || {};
      ['escalations', 'rca_summary', 'feedback_capa', 'sales'].forEach((k) => { base[k] = D[k] || []; });
      const stamp = document.getElementById('built-at');
      if (stamp) stamp.textContent = D.builtAt || 'unknown';
      render();
      let w = window.innerWidth;
      window.addEventListener('resize', () => { if (Math.abs(window.innerWidth - w) > 40) { w = window.innerWidth; render(); } });
    },
  };
})();
