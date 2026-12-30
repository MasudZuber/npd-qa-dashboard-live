"""Daily refresh for the NPD QA dashboard.

Input : tabs.json = {"<tab name>": [[cell, cell, ...], ...], ...} read from the NPD - QA & RCA Google Sheet
        (tabs needed: 'CE Team x Escalations', 'RCA for Cx Complaint', 'Raw Sheet'; every cell as text)
Output: escalations.csv, rca_summary.json, feedback_capa.json in the output folder.
Usage : python3 -I refresh_build.py tabs.json OUTDIR   (then: python3 make_data_js.py OUTDIR)
"""
import csv, json, sys

src, out = sys.argv[1], sys.argv[2]
S = {k.strip(): [[("" if c is None else str(c)) for c in r] for r in v] for k, v in json.load(open(src, encoding="utf-8")).items()}
for need in ("CE Team x Escalations", "RCA for Cx Complaint", "Raw Sheet"):
    if need not in S:
        sys.exit(f"Missing tab: {need}")
meta = lambda tab: [{"label": "Built by", "value": "Daily refresh scheduled task (refresh_build.py)"},
                    {"label": "Input", "value": f"NPD - QA & RCA sheet, tab '{tab}'"}]

# 1. Escalations, as-is (headers trimmed of spaces only)
esc = [r for r in S["CE Team x Escalations"]]
hdr = [h.strip() for h in esc[0]]
# The serial-number header (cell A1) is sometimes left blank in the sheet; it is the "No" column
# (whatever A1 says, the column just before Month is taken as No)
if "No" not in hdr and hdr[1:2] == ["Month"]:
    hdr[0] = "No"
# The warehouse return column is sometimes headed "Category" too; it must not replace the real Category
if hdr.count("Category") > 1 and "RVP in Wareshouse" not in hdr:
    hdr[len(hdr) - 1 - hdr[::-1].index("Category")] = "RVP in Wareshouse"
for col in ("No", "Month", "Product SKU", "RCA Status", "Final Status", "Escalation Date"):
    if col not in hdr:
        sys.exit(f"Escalations header missing column: {col}")
while esc and not any(c.strip() for c in esc[-1]):
    esc.pop()
with open(f"{out}/escalations.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(hdr)
    for r in esc[1:]:
        w.writerow((r + [""] * len(hdr))[: len(hdr)])

# 2. RCA pivot -> rows. Category rows are Bed/Recliner; a group row's qty equals the sum of the leaves under it.
rows, cat, group, need = [], None, None, 0
for r in S["RCA for Cx Complaint"][1:]:
    r = r + [""] * 6
    label, qty, action, when = r[0].strip(), r[1].strip(), r[2].strip(), r[3].strip()
    if not label or label == "Grand Total":
        continue
    n = int(qty) if qty.isdigit() else 0
    if label in ("Bed", "Recliner"):
        cat, need = label, 0
        continue
    if need == 0:
        group, need = label, n
        continue
    rows.append({"Category": cat, "Root cause group": group, "Issue": label, "Qty": n,
                 "Corrective action": action, "Implemented": when.replace("N0V", "Nov").replace("N0v", "Nov")})
    need -= n
json.dump({"rows": rows, "meta": meta("RCA for Cx Complaint")}, open(f"{out}/rca_summary.json", "w"), ensure_ascii=False, indent=1)

# 3. Product feedback blocks in 'Raw Sheet' (columns F..J)
fb, product, kind = [], None, None
for r in S["Raw Sheet"]:
    r = r + [""] * 10
    c = [x.strip() for x in r[5:10]]
    if c[0] and not any(c[1:]):
        product = c[0].title()
        continue
    if c[0] in ("Complaint", "Problem"):
        kind = "Customer complaint" if c[0] == "Complaint" else "Quality problem"
        continue
    if not c[0] or not product:
        continue
    rca = c[3]
    owner = "Ops" if rca.lower() == "ops" else ("QA / NPD" if rca else "Not assigned")
    fb.append({"Product": product, "Type": kind, "Issue": c[0], "Customers": int(c[1]) if c[1].isdigit() else None,
               "What customers reported": c[2], "RCA / corrective action": rca, "Owner": owner,
               "Action month": c[4].replace("N0v", "Nov").replace("N0V", "Nov")})
json.dump({"rows": fb, "meta": meta("Raw Sheet")}, open(f"{out}/feedback_capa.json", "w"), ensure_ascii=False, indent=1)
print(f"{len(esc) - 1} escalation rows; {len(rows)} RCA rows; {len(fb)} feedback rows")

# 4. Status summary, same rules as the dashboard
H = {h: i for i, h in enumerate(hdr)}
cell = lambda r, k: (r[H[k]].strip() if H.get(k) is not None and H[k] < len(r) else "")
used_cols = ["Category", "Sub-Category", "Product SKU", "Escalation Date", "RCA Status", "status",
             "Customer escalation issue", "ORDER ID", "EMail Subject Line"]
counts = {"Solved": 0, "Pending": 0, "In progress": 0}
for r in esc[1:]:
    if sum(cell(r, k) not in ("", "-") for k in used_cols) < 2:  # one lone cell is a stray entry
        continue
    fin, rem = cell(r, "Final Status").lower(), cell(r, "Remarks").lower()
    s = "Solved" if fin in ("done", "resolved") else "Pending" if fin == "pending" or rem == "pending" else "In progress"
    counts[s] += 1
print(f"SUMMARY: {sum(counts.values())} complaints - {counts['Solved']} solved, {counts['Pending']} pending, {counts['In progress']} in progress")
