-- EasyEcom sales for the NPD QA dashboard (Snowflake). Save the result as sales.json
-- in the shape {"columns": [...], "data": [[...], ...]}, then run make_data_js.py.
WITH base AS (
  SELECT TRY_TO_DATE(LEFT(ORDER_DATE, 10)) AS order_date, UPPER(SKU) AS s, ORDER_ID,
         SUBORDER_QUANTITY, CANCELLED_QUANTITY, RETURNED_QUANTITY, SELLING_PRICE
  FROM SLEEPYCAT_DB.MAPLEMONK.SLEEPYCAT_DB_EASYECOM_FACT_ITEMS
  WHERE TRY_TO_DATE(LEFT(ORDER_DATE, 10)) >= '2026-10-01'
    AND TRY_TO_DATE(LEFT(ORDER_DATE, 10)) < CONVERT_TIMEZONE('Asia/Kolkata', CURRENT_TIMESTAMP())::DATE  -- up to yesterday, India time
    AND ORDER_TYPE <> 'STN'
    AND COALESCE(ORDER_STATUS, '') <> 'CANCELLED'
    AND UPPER(SKU) LIKE ANY ('%OHAYO%', '%KATACHI%', '%ACCACIA%', '%RECLINER%', '%TAURUS%')
), m AS (
  SELECT *,
    CASE WHEN s LIKE '%BEDSIDE%' THEN 'Bedside table'
         WHEN s LIKE '%RECLINER%' AND s NOT LIKE '%RECLINER-BED%' AND s NOT LIKE '%TAURUS%' THEN 'Recliner'
         ELSE 'Bed' END AS category,
    CASE WHEN s LIKE '%BEDSIDE%' AND s LIKE '%OHAYO%' THEN 'Ohayo Bedside Table'
         WHEN s LIKE '%BEDSIDE%' AND s LIKE '%KATACHI%' THEN 'Katachi Bedside Table'
         WHEN s LIKE '%NOA%' THEN 'Noa Recliner'
         WHEN s LIKE '%ENSO%' THEN 'Enso Recliner'
         WHEN s LIKE '%SEIKA%' THEN 'Seika Recliner'
         WHEN s LIKE '%KAIRO%' THEN 'Kairo Recliner'
         WHEN s LIKE '%TAURUS%' THEN 'Taurus Recliner Bed'
         WHEN s LIKE '%OHAYO%' THEN 'Ohayo Bed'
         WHEN s LIKE '%KATACHI%' OR s LIKE '%ACCACIA%' THEN 'Katachi Bed'
         ELSE 'Other' END AS product,
    REGEXP_LIKE(s, '.*PART[ -]*[2-9].*') AS extra_box,
    IFF(REGEXP_LIKE(s, '.*PART[ -]*[2-9].*'), 0, SUBORDER_QUANTITY - COALESCE(CANCELLED_QUANTITY, 0)) AS units
  FROM base
)
SELECT TO_CHAR(order_date, 'YYYY-MM') AS "MonthKey",
       TO_CHAR(order_date, 'Mon YYYY') AS "Month",
       category AS "Category",
       product AS "Product",
       SUM(units) AS "Units sold",
       COUNT(DISTINCT IFF(units > 0, ORDER_ID, NULL)) AS "Orders",
       ROUND(SUM(SELLING_PRICE)) AS "Sales value",
       SUM(IFF(extra_box, 0, COALESCE(RETURNED_QUANTITY, 0))) AS "Units returned"
FROM m
GROUP BY 1, 2, 3, 4
ORDER BY 1, 3, 4;
