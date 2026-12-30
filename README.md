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
| `sheet.js` | Turns the three sheet tabs into the dashboard's data and removes customer details |
| `config.js` | Holds the live sheet link (empty = saved snapshot) |
| `apps-script.gs` | Google Apps Script behind the live sheet link |
| `data.js` | All data: every row of 'CE Team x Escalations' (customer details removed), the RCA pivot, Raw Sheet feedback, EasyEcom sales |
| `sales.json` | EasyEcom sales snapshot from Snowflake (`sales.sql`) |
| `refresh_build.py` | Turns the three Google Sheet tabs into escalations.csv, rca_summary.json, feedback_capa.json |
| `make_data_js.py` | Removes customer details and bundles those files and sales.json into data.js |
| `sales.sql` | Snowflake query for sales.json |

## Refresh tab

- **Live link connected:** the three sheet tabs are read from the Google Sheet every time the page opens, and again on Refresh.
- **Not connected:** Refresh gets the newest `data.js` saved in this repo.
- **Excel copy:** load an .xlsx download of the sheet to see it at once on your own screen. "Save data.js for GitHub" then gives the file to upload here for everyone.
- EasyEcom sales always come from `sales.json`, because a public page cannot query Snowflake.

## Connect the live sheet (one time)

1. Signed in with an account that can open the sheet, go to https://script.google.com and choose **New project**.
2. Delete what is there, paste all of `apps-script.gs`, and save.
3. **Deploy → New deployment → Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and approve access.
4. Copy the web app URL (ends in `/exec`), paste it between the quotes in `config.js`, and commit.

The script removes customer details before sending anything, so the link gives out only what this page already shows. If "Anyone" is not offered, the Workspace admin has blocked it; use the Excel copy instead. If `sheet.js` changes, paste the new `apps-script.gs` and deploy a new version.

## Updating the snapshot with scripts

1. Export the three tabs into `tabs.json` as `{"<tab name>": [[cell, ...], ...]}`.
2. `mkdir -p out && python3 refresh_build.py tabs.json out`
3. Optional: run `sales.sql` in Snowflake and save it as `sales.json`.
4. `python3 make_data_js.py out`, then commit `data.js` and `sales.json`.

## How the figures are worked out

- **Solved**: Final Status is "done" or "resolved". **Pending**: Final Status or Remarks is "pending". **In progress**: anything else.
- **Resolution**: from the Replacment column (Part Replacement, Full Replacement, No Defect, In Process). Where it is blank, from the action written in "status"; still open with nothing written counts as In process, solved with nothing written as Not recorded.
- **Root cause**: grouped from keywords in RCA Status (transit, wrong dispatch, moisture, missing parts, manufacturing, installation, communication, no issue found).
- **Complaint rate**: complaints on beds, bedside tables and recliners ÷ EasyEcom units sold for the same filters. Beds shipped as Part 1/2/3 count once.
- The full list is under "How the figures are worked out" at the bottom of the page.
