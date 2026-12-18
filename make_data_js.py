"""Bundle the refreshed data into data.js so index.html opens straight from disk or GitHub Pages.

Usage: python3 make_data_js.py OUTDIR
OUTDIR holds escalations.csv, rca_summary.json and feedback_capa.json from refresh_build.py.
sales.json (EasyEcom snapshot) is read from this folder.

This repo is public, so customer details are removed here before anything is written:
the Customer Name, Customer Address / Customer place (address and phone), any contact or phone column, Tracking ID and ORDER ID columns are dropped,
and order IDs, ticket numbers and phone numbers inside any other text are replaced with [removed].
"""
import csv, json, datetime, pathlib, re, sys

here = pathlib.Path(__file__).resolve().parent
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "out")

DROP = {"Customer Name", "Customer place", "Customer Address", "Customer Contact", "Contact", "Phone", "Mobile",
        "Tracking ID", "ORDER ID", "Order ID"}
KEEP_AS_IS = {"Escalation Date", "Resolved Date", "No", "Qty"}
ID = re.compile(r"(?:POS-?\s?[A-Z][A-Z0-9]*-\s?|OID-|PI)?\d{5,}(?:_R)?")


def clean(row):
    return {k: (v if k in KEEP_AS_IS or not isinstance(v, str) else ID.sub("[removed]", v))
            for k, v in row.items() if k not in DROP}


with open(out / "escalations.csv", newline="", encoding="utf-8") as f:
    esc = [clean(r) for r in csv.DictReader(f)]
rca = [clean(r) for r in json.load(open(out / "rca_summary.json", encoding="utf-8"))["rows"]]
fb = [clean(r) for r in json.load(open(out / "feedback_capa.json", encoding="utf-8"))["rows"]]
s = json.load(open(here / "sales.json", encoding="utf-8"))
sales = [dict(zip(s["columns"], r)) for r in s["data"]]
bundle = {
    "builtAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    "escalations": esc, "rca_summary": rca, "feedback_capa": fb, "sales": sales,
}
# One record per line, so changes show up clearly in git diffs
j = lambda x: json.dumps(x, ensure_ascii=False)
parts = [f'"builtAt": {j(bundle["builtAt"])}']
for k in ("escalations", "rca_summary", "feedback_capa", "sales"):
    parts.append(f'{j(k)}: [\n' + ",\n".join(j(r) for r in bundle[k]) + "\n]")
(here / "data.js").write_text("window.QA_DATA = {\n" + ",\n".join(parts) + "\n};\n", encoding="utf-8")
print(f"data.js: {len(esc)} escalations, {len(rca)} RCA rows, {len(fb)} feedback rows, {len(sales)} sales rows")
