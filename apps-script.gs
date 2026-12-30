// Google Apps Script: gives the dashboard the sheet's current data, with customer details already removed.
// Setup steps are in README.md, "Connect the live sheet". Everything below doGet is a copy of sheet.js.
var SHEET_ID = '12NNsPAAASFx-MRheBSuUC5PD2GaBoIUW3UafyvXrD3c';

function doGet() {
  var out;
  try {
    var want = ['CE Team x Escalations', 'RCA for Cx Complaint', 'Raw Sheet'], tabs = {};
    SpreadsheetApp.openById(SHEET_ID).getSheets().forEach(function (s) {
      var n = s.getName().trim();
      if (want.indexOf(n) >= 0) tabs[n] = s.getDataRange().getDisplayValues();
    });
    out = sheetParse(tabs);
    out.readAt = new Date().toISOString();
  } catch (e) {
    out = { error: String(e.message || e) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Turns the three tabs of the NPD - QA (RCA) sheet into the dashboard's data, with customer details removed.
// The same code runs in the page (Refresh tab, Excel file) and in apps-script.gs (live link).

// This site is public: ONLY these columns of 'CE Team x Escalations' are ever published.
// A new or renamed column stays hidden until it is added here.
var SHEET_PUBLIC_COLS = ['No', 'Month', 'Category', 'Sub-Category', 'Courier', 'EMail Subject Line', 'Escalation Date', 'Resolved Date',
  'Product SKU', 'Qty', 'RVP in Wareshouse', 'Customer escalation issue', 'RCA Status', 'Remarks', 'status', 'Final Status', 'Replacment',
  'Representative', 'Vendor', 'Vendore'];
var SHEET_NEEDED = ['Month', 'Product SKU', 'RCA Status', 'Final Status', 'Escalation Date'];
var SHEET_KEEP = ['Escalation Date', 'Resolved Date', 'No', 'Qty'];

// Order IDs, ticket numbers, phone numbers and email addresses inside free text
function sheetScrub(v) {
  return typeof v !== 'string' ? v : v
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[removed]')
    .replace(/(?:POS-?\s?[A-Z][A-Z0-9]*-\s?|OID-|PI)?\d{5,}(?:_R)?/g, '[removed]');
}

// tabs: {'<tab name>': [[cell text, ...], ...]}
function sheetParse(tabs) {
  var S = {};
  Object.keys(tabs).forEach(function (k) {
    S[k.trim()] = tabs[k].map(function (r) { return (r || []).map(function (c) { return c == null ? '' : String(c); }); });
  });
  ['CE Team x Escalations', 'RCA for Cx Complaint', 'Raw Sheet'].forEach(function (t) {
    if (!S[t] || !S[t].length) throw new Error('Tab "' + t + '" was not found');
  });
  var scrubRow = function (o) { Object.keys(o).forEach(function (k) { if (SHEET_KEEP.indexOf(k) < 0) o[k] = sheetScrub(o[k]); }); return o; };
  var nov = function (s) { return s.replace(/N0V/gi, 'Nov'); };

  // 1. Escalations. Whatever cell A1 says, the column just before Month is the serial number
  var esc = S['CE Team x Escalations'];
  var hdr = esc[0].map(function (h) { return h.trim(); });
  if (hdr.indexOf('No') < 0 && hdr[1] === 'Month') hdr[0] = 'No';
  // The warehouse return column is sometimes headed "Category" too; it must not replace the real Category
  var first = hdr.indexOf('Category'), dup = hdr.lastIndexOf('Category');
  if (dup > first && hdr.indexOf('RVP in Wareshouse') < 0) hdr[dup] = 'RVP in Wareshouse';
  SHEET_NEEDED.forEach(function (c) { if (hdr.indexOf(c) < 0) throw new Error('CE Team x Escalations has no "' + c + '" column'); });
  var rows = esc.slice(1);
  while (rows.length && !rows[rows.length - 1].some(function (c) { return c.trim(); })) rows.pop();
  var escalations = rows.map(function (r) {
    var o = {};
    hdr.forEach(function (h, i) { if (SHEET_PUBLIC_COLS.indexOf(h) >= 0 && !(h in o)) o[h] = r[i] || ''; });
    return scrubRow(o);
  });

  // 2. RCA pivot: Bed / Recliner set the category; a group row's qty is the sum of the issues under it
  var rca = [], cat = null, group = null, need = 0;
  S['RCA for Cx Complaint'].slice(1).forEach(function (raw) {
    var r = raw.concat(['', '', '', '']), label = r[0].trim(), n = /^\d+$/.test(r[1].trim()) ? Number(r[1]) : 0;
    if (!label || label === 'Grand Total') return;
    if (label === 'Bed' || label === 'Recliner') { cat = label; need = 0; return; }
    if (need === 0) { group = label; need = n; return; }
    rca.push(scrubRow({ Category: cat, 'Root cause group': group, Issue: label, Qty: n, 'Corrective action': r[2].trim(), Implemented: nov(r[3].trim()) }));
    need -= n;
  });

  // 3. Product feedback blocks, columns F to J of Raw Sheet
  var fb = [], product = null, kind = null;
  S['Raw Sheet'].forEach(function (raw) {
    var c = raw.concat(['', '', '', '', '', '', '', '', '', '']).slice(5, 10).map(function (x) { return x.trim(); });
    if (c[0] && !c.slice(1).some(Boolean)) { product = c[0].toLowerCase().replace(/\b[a-z]/g, function (m) { return m.toUpperCase(); }); return; }
    if (c[0] === 'Complaint' || c[0] === 'Problem') { kind = c[0] === 'Complaint' ? 'Customer complaint' : 'Quality problem'; return; }
    if (!c[0] || !product) return;
    fb.push(scrubRow({ Product: product, Type: kind, Issue: c[0], Customers: /^\d+$/.test(c[1]) ? Number(c[1]) : null,
      'What customers reported': c[2], 'RCA / corrective action': c[3],
      Owner: c[3].toLowerCase() === 'ops' ? 'Ops' : c[3] ? 'QA / NPD' : 'Not assigned', 'Action month': nov(c[4]) }));
  });
  return { escalations: escalations, rca_summary: rca, feedback_capa: fb };
}
