# NPD QA – Complaint & RCA Dashboard

Standalone version of the Sleepycat NPD QA complaint and RCA dashboard: complaint status, root causes, products and vendors, open-case ageing, resolution (part / full replacement, no defect, in process), CAPA and sales vs complaints.

**Live dashboard:** https://masudzuber.github.io/npd-qa-dashboard-live/

> This repo is public, so customer details are removed: no customer names, addresses, phone numbers, tracking IDs or order IDs. Order and ticket numbers inside email subjects and notes show as `[removed]`. `make_data_js.py` does this on every refresh.

## Files

| File | What it is |
|---|---|
| `index.html` | The dashboard page: filters, tabs, charts and tables |
| `calcs.js` | Cleans the escalation log and works out every figure (status, root cause, owner, vendor, ageing, complaint rate) |
| `draw.js` | Charts and tables |
| `dash.js` | Small runtime that wires data, filters and drawings together |
| `data.js` | All data: every row of 'CE Team x Escalations' (customer details removed), the RCA pivot, Raw Sheet feedback, EasyEcom sales |
| `sales.json` | EasyEcom sales snapshot from Snowflake (`sales.sql`) |
| `refresh_build.py` | Turns the three Google Sheet tabs into escalations.csv, rca_summary.json, feedback_capa.json |
| `make_data_js.py` | Removes customer details and bundles those files and sales.json into data.js |
| `sales.sql` | Snowflake query for sales.json |

## Updating the data

1. Export the three tabs of the **NPD - QA (RCA)** Google Sheet ('CE Team x Escalations' A1:W, 'RCA for Cx Complaint' A1:F, 'Raw Sheet' A1:J) into `tabs.json` as `{"<tab name>": [[cell, ...], ...]}`.
2. (Cell A1 of 'CE Team x Escalations' is sometimes blank; `refresh_build.py` treats it as the `No` column.)
   `mkdir -p out && python3 refresh_build.py tabs.json out`
3. Optional: run `sales.sql` in Snowflake and save it as `sales.json` (`{"columns": [...], "data": [[...]]}`).
4. `python3 make_data_js.py out`
5. Commit the new `data.js` (and `sales.json`).

## How the figures are worked out

- **Solved**: Final Status is "done" or "resolved". **Pending**: Final Status or Remarks is "pending". **In progress**: anything else.
- **Resolution**: from the Replacment column (Part Replacement, Full Replacement, No Defect, In Process). Where it is blank, from the action written in "status"; still open with nothing written counts as In process, solved with nothing written as Not recorded.
- **Root cause**: grouped from keywords in RCA Status (transit, wrong dispatch, moisture, missing parts, manufacturing, installation, communication, no issue found).
- **Complaint rate**: complaints on beds, bedside tables and recliners ÷ EasyEcom units sold for the same filters. Beds shipped as Part 1/2/3 count once.
- The full list is under "How the figures are worked out" at the bottom of the page.
