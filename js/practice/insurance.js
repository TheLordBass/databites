/* Insurance support: SQL questions from the work of a product support
   analyst at a motor insurer that sells through brokers. Failed EDI
   messages, quotability, a rates release, the Motor Insurance Database,
   premium leakage and broker activation. Same format as more-sql.js:
   setup defines _ref_sql, and _example / _cases return dicts of
   {table name: DataFrame}.

   They're the one set not set in the café: an interview-prep set, so
   the words are the industry's own, and every brief explains them. The
   questions run on SQLite, so dates are fixed in the question ("today is
   1 December 2026") instead of CURRENT_DATE, and day gaps use julianday.
   Each brief's last line gives the Postgres way, as used at work.
   Tagged `insurance`, which Practice offers as a set under SQL. */

export const INSURANCE_SQL = [

/* ── Easy ──────────────────────────────────────────────── */
{
  id: 's57', difficulty: 'easy', lang: 'sql', tags: ['insurance', 'group by', 'dates'],
  title: "Yesterday's failed EDI by source and cause",
  prompt: [
    '`edi_messages` has one row per message a software house sent: `msg_id`, `software_house`, `received_ts` (text like `2026-11-30 09:14`), `status` (`ok` or `failed`) and `error_code`.',
    'Today is 1 December 2026. For the messages that **failed yesterday** (30 November), count them per `software_house` and `error_code`.',
    'Return `software_house`, `error_code` and `failures`, biggest count first, then by `software_house`, then `error_code`.',
  ],
  stub: 'SELECT *\nFROM edi_messages;\n',
  mode: 'frame_ordered',
  setup: `
_ref_sql = """SELECT software_house, error_code, COUNT(*) AS failures
FROM edi_messages
WHERE status = 'failed' AND DATE(received_ts) = '2026-11-30'
GROUP BY software_house, error_code
ORDER BY failures DESC, software_house, error_code"""

def _edi(rows):
    return {"edi_messages": pd.DataFrame(rows, columns=["msg_id", "software_house", "received_ts", "status", "error_code"])}

def _example():
    return _edi([
        [1, "SSP", "2026-11-30 08:02", "failed", "E104"],
        [2, "SSP", "2026-11-30 09:15", "failed", "E104"],
        [3, "Acturis", "2026-11-30 10:40", "failed", "E220"],
        [4, "SSP", "2026-11-30 11:05", "ok", None],
        [5, "SSP", "2026-11-30 13:30", "failed", "E104"],
        [6, "Open GI", "2026-11-30 14:10", "failed", "E104"],
        [7, "Acturis", "2026-11-29 16:00", "failed", "E220"],
        [8, "SSP", "2026-12-01 07:45", "failed", "E104"],
    ])

def _cases():
    return [
        _example(),
        _edi([
            [1, "SSP", "2026-11-29 23:59", "failed", "E104"],
            [2, "SSP", "2026-11-30 00:00", "failed", "E311"],
            [3, "Acturis", "2026-11-30 23:59", "failed", "E220"],
            [4, "Acturis", "2026-11-30 12:00", "failed", "E220"],
            [5, "Open GI", "2026-11-30 12:00", "ok", None],
            [6, "Open GI", "2026-12-01 00:00", "failed", "E104"],
        ]),
        _edi([
            [1, "SSP", "2026-11-30 10:00", "ok", None],
            [2, "Acturis", "2026-11-28 10:00", "failed", "E220"],
        ]),
    ]
`,
  hint: "Two filters: `status = 'failed'` and `DATE(received_ts) = '2026-11-30'` (DATE keeps just the day). Then `GROUP BY software_house, error_code` with `COUNT(*)`.",
  solution: "SELECT software_house, error_code, COUNT(*) AS failures\nFROM edi_messages\nWHERE status = 'failed'\n  AND DATE(received_ts) = '2026-11-30'\nGROUP BY software_house, error_code\nORDER BY failures DESC, software_house, error_code;\n",
  alt: [
    "SELECT software_house, error_code, COUNT(*) AS failures FROM edi_messages WHERE status = 'failed' AND received_ts LIKE '2026-11-30%' GROUP BY software_house, error_code ORDER BY failures DESC, software_house, error_code;\n",
    "SELECT software_house, error_code, COUNT(*) AS failures FROM edi_messages WHERE status = 'failed' AND received_ts >= '2026-11-30' AND received_ts < '2026-12-01' GROUP BY software_house, error_code ORDER BY 3 DESC, 1, 2;\n",
  ],
  wrong: [
    "SELECT software_house, error_code, COUNT(*) AS failures\nFROM edi_messages\nWHERE status = 'failed'\nGROUP BY software_house, error_code\nORDER BY failures DESC, software_house, error_code;\n",
    "SELECT software_house, error_code, COUNT(*) AS failures\nFROM edi_messages\nWHERE DATE(received_ts) = '2026-11-30'\nGROUP BY software_house, error_code\nORDER BY failures DESC, software_house, error_code;\n",
  ],
},
{
  id: 's58', difficulty: 'easy', lang: 'sql', tags: ['insurance', 'joins'],
  title: 'Premium leakage: written for less than quoted',
  prompt: [
    '`policies` has `policy_id`, `quote_id`, `broker_id` and `premium` (what the customer was actually charged). `quotes` has `quote_id` and `premium` (the price they were quoted).',
    'Find the policies charged **less** than their quote. Return `policy_id`, `broker_id`, `quoted`, `written` and `shortfall` (quoted minus written, rounded to 2 places), biggest shortfall first, then by `policy_id`.',
  ],
  stub: 'SELECT *\nFROM policies;\n',
  mode: 'frame_ordered',
  setup: `
_ref_sql = """SELECT p.policy_id, p.broker_id, q.premium AS quoted, p.premium AS written,
       ROUND(q.premium - p.premium, 2) AS shortfall
FROM policies p JOIN quotes q ON q.quote_id = p.quote_id
WHERE p.premium < q.premium
ORDER BY shortfall DESC, p.policy_id"""

def _tables(pol, quo):
    return {"policies": pd.DataFrame(pol, columns=["policy_id", "quote_id", "broker_id", "premium"]),
            "quotes": pd.DataFrame(quo, columns=["quote_id", "premium"])}

def _example():
    return _tables(
        [[501, 11, "B07", 480.00], [502, 12, "B02", 612.50], [503, 13, "B07", 350.00], [504, 14, "B05", 905.20]],
        [[11, 520.00], [12, 612.50], [13, 310.00], [14, 980.70], [15, 400.00]])

def _cases():
    return [
        _example(),
        _tables(
            [[1, 1, "B01", 100.00], [2, 2, "B01", 99.99], [3, 3, "B02", 75.00], [4, 4, "B03", 200.00]],
            [[1, 100.00], [2, 100.00], [3, 100.00], [4, 225.00]]),
        _tables([[1, 1, "B01", 300.00]], [[1, 250.00]]),
    ]
`,
  hint: 'Join `policies p` to `quotes q` on `quote_id`, keep `p.premium < q.premium`, and work out `ROUND(q.premium - p.premium, 2) AS shortfall`. Both tables have a `premium`, so say which one each time.',
  solution: 'SELECT p.policy_id, p.broker_id,\n       q.premium AS quoted,\n       p.premium AS written,\n       ROUND(q.premium - p.premium, 2) AS shortfall\nFROM policies p\nJOIN quotes q ON q.quote_id = p.quote_id\nWHERE p.premium < q.premium\nORDER BY shortfall DESC, p.policy_id;\n',
  alt: ['SELECT p.policy_id, p.broker_id, q.premium AS quoted, p.premium AS written, ROUND(q.premium - p.premium, 2) AS shortfall FROM quotes q, policies p WHERE p.quote_id = q.quote_id AND q.premium - p.premium > 0 ORDER BY 5 DESC, 1;\n'],
  wrong: [
    'SELECT p.policy_id, p.broker_id, q.premium AS quoted, p.premium AS written,\n       ROUND(q.premium - p.premium, 2) AS shortfall\nFROM policies p\nJOIN quotes q ON q.quote_id = p.quote_id\nWHERE p.premium <= q.premium\nORDER BY shortfall DESC, p.policy_id;\n',
    'SELECT p.policy_id, p.broker_id, q.premium AS quoted, p.premium AS written,\n       ROUND(p.premium - q.premium, 2) AS shortfall\nFROM policies p\nJOIN quotes q ON q.quote_id = p.quote_id\nWHERE p.premium < q.premium\nORDER BY shortfall DESC, p.policy_id;\n',
  ],
},

/* ── Medium ────────────────────────────────────────────── */
{
  id: 's59', difficulty: 'medium', lang: 'sql', tags: ['insurance', 'CASE', 'group by'],
  title: 'Quotability by software house',
  prompt: [
    "`quotes` holds last week's price requests: `quote_id`, `software_house` and `status`, which is `quoted` (got a price), `declined` (the rules said no) or `error` (something broke).",
    'For each software house return `requests` (how many), `quotability_pct` (the percentage that were quoted, rounded to 1 place) and `errors` (how many errored).',
    'Lowest `quotability_pct` first, then by `software_house`.',
  ],
  stub: 'SELECT *\nFROM quotes;\n',
  mode: 'frame_ordered',
  setup: `
_ref_sql = """SELECT software_house, COUNT(*) AS requests,
       ROUND(100.0 * SUM(CASE WHEN status = 'quoted' THEN 1 ELSE 0 END) / COUNT(*), 1) AS quotability_pct,
       SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors
FROM quotes
GROUP BY software_house
ORDER BY quotability_pct, software_house"""

def _q(rows):
    return {"quotes": pd.DataFrame(rows, columns=["quote_id", "software_house", "status"])}

def _example():
    return _q([
        [1, "SSP", "quoted"], [2, "SSP", "quoted"], [3, "SSP", "error"],
        [4, "Acturis", "quoted"], [5, "Acturis", "declined"], [6, "Acturis", "quoted"], [7, "Acturis", "quoted"],
        [8, "Open GI", "error"], [9, "Open GI", "error"], [10, "Open GI", "quoted"],
    ])

def _cases():
    return [
        _example(),
        _q([[1, "SSP", "quoted"], [2, "SSP", "quoted"], [3, "SSP", "declined"],
            [4, "Acturis", "quoted"], [5, "Acturis", "quoted"], [6, "Acturis", "quoted"],
            [7, "Acturis", "quoted"], [8, "Acturis", "quoted"], [9, "Acturis", "quoted"], [10, "Acturis", "declined"]]),
        _q([[1, "Open GI", "error"], [2, "Open GI", "declined"], [3, "SSP", "quoted"]]),
    ]
`,
  hint: "Count only some rows with `SUM(CASE WHEN status = 'quoted' THEN 1 ELSE 0 END)`. For the percentage, multiply by `100.0`, not `100`: with whole numbers only, SQLite rounds the division down to a whole number.",
  solution: "SELECT software_house,\n       COUNT(*) AS requests,\n       ROUND(100.0 * SUM(CASE WHEN status = 'quoted' THEN 1 ELSE 0 END) / COUNT(*), 1) AS quotability_pct,\n       SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors\nFROM quotes\nGROUP BY software_house\nORDER BY quotability_pct, software_house;\n",
  alt: ["SELECT software_house, COUNT(*) AS requests, ROUND(AVG(status = 'quoted') * 100, 1) AS quotability_pct, COUNT(CASE WHEN status = 'error' THEN 1 END) AS errors FROM quotes GROUP BY software_house ORDER BY 3, 1;\n"],
  wrong: [
    "SELECT software_house,\n       COUNT(*) AS requests,\n       ROUND(100 * SUM(CASE WHEN status = 'quoted' THEN 1 ELSE 0 END) / COUNT(*), 1) AS quotability_pct,\n       SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors\nFROM quotes\nGROUP BY software_house\nORDER BY quotability_pct, software_house;\n",
    "SELECT software_house,\n       COUNT(*) AS requests,\n       ROUND(100.0 * SUM(CASE WHEN status = 'quoted' THEN 1 ELSE 0 END) / COUNT(*), 1) AS quotability_pct,\n       COUNT(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors\nFROM quotes\nGROUP BY software_house\nORDER BY quotability_pct, software_house;\n",
  ],
},
{
  id: 's60', difficulty: 'medium', lang: 'sql', tags: ['insurance', 'CASE', 'dates'],
  title: 'Premiums before and after a rates release',
  prompt: [
    '`quotes` has `quote_id`, `scheme_id`, `quote_ts` (text like `2026-11-24 15:20`), `premium` and `status` (`quoted`, `declined` or `error`).',
    'New prices went live at midnight on **25 November 2026**. Look at the quotes that got a price from 18 November up to and including 1 December. Label each `before` or `after` the release, in a column `period`.',
    'Return `scheme_id`, `period`, `quotes` (how many) and `avg_premium` (rounded to 2 places), one row per scheme and period. Row order doesn\'t matter.',
  ],
  stub: 'SELECT *\nFROM quotes;\n',
  mode: 'frame',
  setup: `
_ref_sql = """SELECT scheme_id,
       CASE WHEN quote_ts >= '2026-11-25' THEN 'after' ELSE 'before' END AS period,
       COUNT(*) AS quotes, ROUND(AVG(premium), 2) AS avg_premium
FROM quotes
WHERE status = 'quoted' AND quote_ts >= '2026-11-18' AND quote_ts < '2026-12-02'
GROUP BY scheme_id, period"""

def _q(rows):
    return {"quotes": pd.DataFrame(rows, columns=["quote_id", "scheme_id", "quote_ts", "premium", "status"])}

def _example():
    return _q([
        [1, "MOTOR-A", "2026-11-19 10:00", 500.0, "quoted"],
        [2, "MOTOR-A", "2026-11-22 12:30", 520.0, "quoted"],
        [3, "MOTOR-A", "2026-11-26 09:10", 545.0, "quoted"],
        [4, "MOTOR-A", "2026-11-28 17:45", 551.0, "quoted"],
        [5, "VAN-B", "2026-11-20 08:00", 900.0, "quoted"],
        [6, "VAN-B", "2026-11-27 11:00", 1080.0, "quoted"],
        [7, "VAN-B", "2026-11-27 11:05", None, "error"],
        [8, "MOTOR-A", "2026-11-10 09:00", 480.0, "quoted"],
    ])

def _cases():
    return [
        _example(),
        _q([
            [1, "HOME-C", "2026-11-18 00:00", 300.0, "quoted"],
            [2, "HOME-C", "2026-11-24 23:59", 310.0, "quoted"],
            [3, "HOME-C", "2026-11-25 00:00", 330.0, "quoted"],
            [4, "HOME-C", "2026-12-01 23:30", 340.0, "quoted"],
            [5, "HOME-C", "2026-12-02 00:00", 999.0, "quoted"],
            [6, "HOME-C", "2026-11-17 23:59", 1.0, "quoted"],
            [7, "HOME-C", "2026-11-26 10:00", 50.0, "declined"],
        ]),
        _q([
            [1, "PET-D", "2026-11-30 10:00", 120.0, "quoted"],
            [2, "PET-D", "2026-11-30 11:00", 125.0, "quoted"],
            [3, "PET-D", "2026-11-30 12:00", 131.0, "quoted"],
        ]),
    ]
`,
  hint: "Make the label with `CASE WHEN quote_ts >= '2026-11-25' THEN 'after' ELSE 'before' END AS period`, then `GROUP BY scheme_id, period`. The window is `quote_ts >= '2026-11-18' AND quote_ts < '2026-12-02'`: before the 2nd takes in all of the 1st.",
  solution: "SELECT scheme_id,\n       CASE WHEN quote_ts >= '2026-11-25' THEN 'after' ELSE 'before' END AS period,\n       COUNT(*) AS quotes,\n       ROUND(AVG(premium), 2) AS avg_premium\nFROM quotes\nWHERE status = 'quoted'\n  AND quote_ts >= '2026-11-18' AND quote_ts < '2026-12-02'\nGROUP BY scheme_id, period;\n",
  alt: ["SELECT scheme_id, CASE WHEN DATE(quote_ts) < '2026-11-25' THEN 'before' ELSE 'after' END AS period, COUNT(*) AS quotes, ROUND(AVG(premium), 2) AS avg_premium FROM quotes WHERE status = 'quoted' AND DATE(quote_ts) BETWEEN '2026-11-18' AND '2026-12-01' GROUP BY 1, 2;\n"],
  wrong: [
    "SELECT scheme_id,\n       CASE WHEN quote_ts >= '2026-11-25' THEN 'after' ELSE 'before' END AS period,\n       COUNT(*) AS quotes,\n       ROUND(AVG(premium), 2) AS avg_premium\nFROM quotes\nWHERE quote_ts >= '2026-11-18' AND quote_ts < '2026-12-02'\nGROUP BY scheme_id, period;\n",
    "SELECT scheme_id,\n       CASE WHEN quote_ts >= '2026-11-25' THEN 'after' ELSE 'before' END AS period,\n       COUNT(*) AS quotes,\n       ROUND(AVG(premium), 2) AS avg_premium\nFROM quotes\nWHERE status = 'quoted'\nGROUP BY scheme_id, period;\n",
    "SELECT scheme_id,\n       CASE WHEN quote_ts >= '2026-11-25' THEN 'after' ELSE 'before' END AS period,\n       COUNT(*) AS quotes,\n       ROUND(AVG(premium), 2) AS avg_premium\nFROM quotes\nWHERE status = 'quoted'\n  AND quote_ts >= '2026-11-18' AND quote_ts <= '2026-12-01'\nGROUP BY scheme_id, period;\n",
  ],
},
{
  id: 's61', difficulty: 'medium', lang: 'sql', tags: ['insurance', 'joins', 'NULL', 'dates'],
  title: 'Unresolved failed EDI against the 7-day clock',
  prompt: [
    '`edi_messages` has `msg_id`, `policy_id`, `software_house`, `status` (`ok` or `failed`) and `resolved_ts` (when someone fixed it; NULL if nobody has). `policies` has `policy_id` and `inception_date` (the day cover started).',
    'Today is 1 December 2026. List the failed messages **nobody has fixed yet**, with `days_since_start`: whole days from the policy\'s `inception_date` to today.',
    'Return `msg_id`, `policy_id`, `software_house` and `days_since_start`, oldest first (most days), then by `msg_id`.',
  ],
  stub: 'SELECT *\nFROM edi_messages;\n',
  mode: 'frame_ordered',
  setup: `
_ref_sql = """SELECT e.msg_id, e.policy_id, e.software_house,
       CAST(julianday('2026-12-01') - julianday(p.inception_date) AS INTEGER) AS days_since_start
FROM edi_messages e JOIN policies p ON p.policy_id = e.policy_id
WHERE e.status = 'failed' AND e.resolved_ts IS NULL
ORDER BY days_since_start DESC, e.msg_id"""

def _tables(edi, pol):
    return {"edi_messages": pd.DataFrame(edi, columns=["msg_id", "policy_id", "software_house", "status", "resolved_ts"]),
            "policies": pd.DataFrame(pol, columns=["policy_id", "inception_date"])}

def _example():
    return _tables(
        [[1, 501, "SSP", "failed", None], [2, 502, "Acturis", "failed", "2026-11-29 10:00"],
         [3, 503, "SSP", "failed", None], [4, 504, "Open GI", "ok", None], [5, 505, "Acturis", "failed", None]],
        [[501, "2026-11-28"], [502, "2026-11-25"], [503, "2026-11-24"], [504, "2026-11-20"], [505, "2026-11-30"]])

def _cases():
    return [
        _example(),
        _tables(
            [[1, 1, "SSP", "failed", None], [2, 2, "SSP", "failed", None], [3, 3, "SSP", "ok", None],
             [4, 4, "Acturis", "failed", "2026-11-30 09:00"], [5, 5, "Open GI", "failed", None]],
            [[1, "2026-11-26"], [2, "2026-11-26"], [3, "2026-11-01"], [4, "2026-11-02"], [5, "2026-12-01"]]),
        _tables([[1, 1, "SSP", "ok", None]], [[1, "2026-11-20"]]),
    ]
`,
  hint: "Join on `policy_id`. Unfixed means `e.status = 'failed' AND e.resolved_ts IS NULL` (never `= NULL`, which matches nothing). In SQLite, days between two dates is `julianday(later) - julianday(earlier)`; wrap it in `CAST(... AS INTEGER)`.",
  solution: "SELECT e.msg_id, e.policy_id, e.software_house,\n       CAST(julianday('2026-12-01') - julianday(p.inception_date) AS INTEGER) AS days_since_start\nFROM edi_messages e\nJOIN policies p ON p.policy_id = e.policy_id\nWHERE e.status = 'failed'\n  AND e.resolved_ts IS NULL\nORDER BY days_since_start DESC, e.msg_id;\n",
  alt: ["SELECT e.msg_id, e.policy_id, e.software_house, julianday('2026-12-01') - julianday(p.inception_date) AS days_since_start FROM edi_messages e JOIN policies p USING (policy_id) WHERE e.status = 'failed' AND e.resolved_ts IS NULL ORDER BY p.inception_date, e.msg_id;\n"],
  wrong: [
    "SELECT e.msg_id, e.policy_id, e.software_house,\n       CAST(julianday('2026-12-01') - julianday(p.inception_date) AS INTEGER) AS days_since_start\nFROM edi_messages e\nJOIN policies p ON p.policy_id = e.policy_id\nWHERE e.resolved_ts IS NULL\nORDER BY days_since_start DESC, e.msg_id;\n",
    "SELECT e.msg_id, e.policy_id, e.software_house,\n       CAST(julianday('2026-12-01') - julianday(p.inception_date) AS INTEGER) AS days_since_start\nFROM edi_messages e\nJOIN policies p ON p.policy_id = e.policy_id\nWHERE e.status = 'failed'\n  AND e.resolved_ts = NULL\nORDER BY days_since_start DESC, e.msg_id;\n",
    "SELECT e.msg_id, e.policy_id, e.software_house,\n       CAST(julianday('2026-12-01') - julianday(p.inception_date) AS INTEGER) AS days_since_start\nFROM edi_messages e\nJOIN policies p ON p.policy_id = e.policy_id\nWHERE e.status = 'failed'\nORDER BY days_since_start DESC, e.msg_id;\n",
  ],
},
{
  id: 's62', difficulty: 'medium', lang: 'sql', tags: ['insurance', 'CASE', 'NULL', 'dates'],
  title: 'Monthly MID time-to-supply',
  prompt: [
    '`mid_submissions` has one row per policy sent to the Motor Insurance Database: `policy_id`, `effective_date` (the day cover starts) and `loaded_date` (the day it reached the database; NULL if it hasn\'t yet).',
    'The target is to load each policy **within 7 days** of its `effective_date` (7 days exactly still counts). A policy not loaded yet is a miss.',
    'For each month of `effective_date` (as `2026-11`), return `month`, `records` (every policy, loaded or not) and `pct_within_7d` (rounded to 1 place), in month order.',
  ],
  stub: 'SELECT *\nFROM mid_submissions;\n',
  mode: 'frame_ordered',
  setup: `
_ref_sql = """SELECT strftime('%Y-%m', effective_date) AS month, COUNT(*) AS records,
       ROUND(100.0 * SUM(CASE WHEN julianday(loaded_date) - julianday(effective_date) <= 7 THEN 1 ELSE 0 END) / COUNT(*), 1) AS pct_within_7d
FROM mid_submissions
GROUP BY month
ORDER BY month"""

def _m(rows):
    return {"mid_submissions": pd.DataFrame(rows, columns=["policy_id", "effective_date", "loaded_date"])}

def _example():
    return _m([
        [1, "2026-10-03", "2026-10-05"], [2, "2026-10-10", "2026-10-20"], [3, "2026-10-21", "2026-10-28"],
        [4, "2026-11-02", "2026-11-03"], [5, "2026-11-15", None], [6, "2026-11-20", "2026-11-22"],
        [7, "2026-11-25", "2026-11-26"],
    ])

def _cases():
    return [
        _example(),
        _m([[1, "2026-09-01", "2026-09-08"], [2, "2026-09-01", "2026-09-09"], [3, "2026-09-30", None],
            [4, "2026-12-01", "2026-12-01"]]),
        _m([[1, "2026-11-01", None], [2, "2026-11-02", None], [3, "2026-11-03", "2026-11-04"]]),
    ]
`,
  hint: "`strftime('%Y-%m', effective_date)` gives the month. Days taken is `julianday(loaded_date) - julianday(effective_date)`. Count the hits with `SUM(CASE WHEN ... <= 7 THEN 1 ELSE 0 END)`: a NULL `loaded_date` makes the test NULL, so it falls to `ELSE 0`, a miss. Divide by `COUNT(*)` and multiply by `100.0`.",
  solution: "SELECT strftime('%Y-%m', effective_date) AS month,\n       COUNT(*) AS records,\n       ROUND(100.0 * SUM(CASE WHEN julianday(loaded_date) - julianday(effective_date) <= 7 THEN 1 ELSE 0 END) / COUNT(*), 1) AS pct_within_7d\nFROM mid_submissions\nGROUP BY month\nORDER BY month;\n",
  alt: ["SELECT substr(effective_date, 1, 7) AS month, COUNT(*) AS records, ROUND(100.0 * COUNT(CASE WHEN julianday(loaded_date) <= julianday(effective_date) + 7 THEN 1 END) / COUNT(*), 1) AS pct_within_7d FROM mid_submissions GROUP BY 1 ORDER BY 1;\n"],
  wrong: [
    "SELECT strftime('%Y-%m', effective_date) AS month,\n       COUNT(loaded_date) AS records,\n       ROUND(100.0 * SUM(CASE WHEN julianday(loaded_date) - julianday(effective_date) <= 7 THEN 1 ELSE 0 END) / COUNT(loaded_date), 1) AS pct_within_7d\nFROM mid_submissions\nGROUP BY month\nORDER BY month;\n",
    "SELECT strftime('%Y-%m', effective_date) AS month,\n       COUNT(*) AS records,\n       ROUND(100.0 * SUM(CASE WHEN julianday(loaded_date) - julianday(effective_date) < 7 THEN 1 ELSE 0 END) / COUNT(*), 1) AS pct_within_7d\nFROM mid_submissions\nGROUP BY month\nORDER BY month;\n",
  ],
},

/* ── Hard ──────────────────────────────────────────────── */
{
  id: 's63', difficulty: 'hard', lang: 'sql', tags: ['insurance', 'joins', 'anti-join'],
  title: 'Active brokers with no quotes in 30 days',
  prompt: [
    '`brokers` has `broker_id`, `broker_name` and `active_flag` (1 if switched on to sell, 0 if not). `quotes` has `quote_id`, `broker_id` and `quote_ts` (text like `2026-11-14 10:00`).',
    'Today is 1 December 2026, so the last 30 days start on **1 November**. Find the active brokers with **no quotes at all** since then.',
    'Return `broker_id` and `broker_name`, by `broker_id`.',
  ],
  stub: 'SELECT *\nFROM brokers;\n',
  mode: 'frame_ordered',
  setup: `
_ref_sql = """SELECT b.broker_id, b.broker_name
FROM brokers b
LEFT JOIN quotes q ON q.broker_id = b.broker_id AND q.quote_ts >= '2026-11-01'
WHERE b.active_flag = 1 AND q.quote_id IS NULL
ORDER BY b.broker_id"""

def _tables(br, qu):
    return {"brokers": pd.DataFrame(br, columns=["broker_id", "broker_name", "active_flag"]),
            "quotes": pd.DataFrame(qu, columns=["quote_id", "broker_id", "quote_ts"])}

def _example():
    return _tables(
        [["B01", "Northgate Cover", 1], ["B02", "Kestrel Insure", 1], ["B03", "Parkway Brokers", 0], ["B04", "Harbour Direct", 1]],
        [[1, "B01", "2026-11-20 09:00"], [2, "B01", "2026-11-28 14:00"], [3, "B02", "2026-10-12 11:00"]])

def _cases():
    return [
        _example(),
        _tables(
            [["B01", "Alder", 1], ["B02", "Birch", 1], ["B03", "Cedar", 1], ["B04", "Dove", 0]],
            [[1, "B01", "2026-10-31 23:59"], [2, "B02", "2026-11-01 00:00"], [3, "B04", "2026-10-01 10:00"]]),
        _tables([["B01", "Alder", 1], ["B02", "Birch", 1]], [[1, "B01", "2026-11-30 10:00"], [2, "B02", "2026-11-05 10:00"]]),
    ]
`,
  hint: "LEFT JOIN `quotes` and keep the brokers whose quote side came back empty: `q.quote_id IS NULL`. Put the date test inside the ON (`ON q.broker_id = b.broker_id AND q.quote_ts >= '2026-11-01'`), not in WHERE: in WHERE it throws away the empty rows you're looking for.",
  solution: "SELECT b.broker_id, b.broker_name\nFROM brokers b\nLEFT JOIN quotes q\n  ON q.broker_id = b.broker_id\n AND q.quote_ts >= '2026-11-01'\nWHERE b.active_flag = 1\n  AND q.quote_id IS NULL\nORDER BY b.broker_id;\n",
  alt: [
    "SELECT broker_id, broker_name FROM brokers b WHERE active_flag = 1 AND NOT EXISTS (SELECT 1 FROM quotes q WHERE q.broker_id = b.broker_id AND q.quote_ts >= '2026-11-01') ORDER BY broker_id;\n",
    "SELECT broker_id, broker_name FROM brokers WHERE active_flag = 1 AND broker_id NOT IN (SELECT broker_id FROM quotes WHERE quote_ts >= '2026-11-01') ORDER BY broker_id;\n",
  ],
  wrong: [
    "SELECT b.broker_id, b.broker_name\nFROM brokers b\nLEFT JOIN quotes q ON q.broker_id = b.broker_id\nWHERE b.active_flag = 1\n  AND q.quote_ts >= '2026-11-01'\n  AND q.quote_id IS NULL\nORDER BY b.broker_id;\n",
    "SELECT b.broker_id, b.broker_name\nFROM brokers b\nLEFT JOIN quotes q ON q.broker_id = b.broker_id\nWHERE b.active_flag = 1\n  AND q.quote_id IS NULL\nORDER BY b.broker_id;\n",
    "SELECT b.broker_id, b.broker_name\nFROM brokers b\nLEFT JOIN quotes q\n  ON q.broker_id = b.broker_id\n AND q.quote_ts >= '2026-11-01'\nWHERE q.quote_id IS NULL\nORDER BY b.broker_id;\n",
  ],
},
{
  id: 's64', difficulty: 'hard', lang: 'sql', tags: ['insurance', 'window functions', 'CTE'],
  title: 'Spotting a spike in failed EDI',
  prompt: [
    '`edi_messages` has `msg_id`, `received_ts` (text like `2026-11-30 09:14`) and `status` (`ok` or `failed`). Every day in the table has at least one failure.',
    'For each day, count the failures, and work out `prev_7d_avg`: the average of the **7 days before** it (fewer at the start; nothing for the first day). Flag a day `SPIKE` when its failures are more than 1.5 times that average; otherwise leave `flag` empty.',
    'Return `day`, `failures`, `prev_7d_avg` (rounded to 1 place) and `flag`, newest day first.',
  ],
  stub: 'SELECT *\nFROM edi_messages;\n',
  mode: 'frame_ordered',
  setup: `
_ref_sql = """WITH daily AS (
  SELECT DATE(received_ts) AS day, COUNT(*) AS failures
  FROM edi_messages WHERE status = 'failed' GROUP BY 1
), with_avg AS (
  SELECT day, failures,
         AVG(failures) OVER (ORDER BY day ROWS BETWEEN 7 PRECEDING AND 1 PRECEDING) AS prev_7d_avg
  FROM daily
)
SELECT day, failures, ROUND(prev_7d_avg, 1) AS prev_7d_avg,
       CASE WHEN failures > 1.5 * prev_7d_avg THEN 'SPIKE' END AS flag
FROM with_avg
ORDER BY day DESC"""

def _days(counts, start="2026-11-01", ok_every=2):
    rows, i = [], 1
    base = pd.Timestamp(start)
    for d, n in enumerate(counts):
        day = (base + pd.Timedelta(days=d)).strftime("%Y-%m-%d")
        for k in range(n):
            rows.append([i, f"{day} {8 + k % 10:02d}:{(k * 7) % 60:02d}", "failed"]); i += 1
        if d % ok_every == 0:
            rows.append([i, f"{day} 12:00", "ok"]); i += 1
    return {"edi_messages": pd.DataFrame(rows, columns=["msg_id", "received_ts", "status"])}

def _example():
    return _days([4, 5, 3, 4, 6, 4, 5, 4, 12, 5])

def _cases():
    return [
        _example(),
        _days([2, 2, 2, 2, 2, 2, 2, 20, 2, 2, 3], ok_every=1),
        _days([10, 15, 30]),
    ]
`,
  hint: "Step 1, a CTE `daily`: `DATE(received_ts) AS day, COUNT(*) AS failures` for failed rows. Step 2: `AVG(failures) OVER (ORDER BY day ROWS BETWEEN 7 PRECEDING AND 1 PRECEDING)` averages the 7 rows before each day and leaves the row itself out. Step 3: `CASE WHEN failures > 1.5 * prev_7d_avg THEN 'SPIKE' END`, with no ELSE, so the rest stay empty.",
  solution: "WITH daily AS (\n  SELECT DATE(received_ts) AS day, COUNT(*) AS failures\n  FROM edi_messages\n  WHERE status = 'failed'\n  GROUP BY 1\n), with_avg AS (\n  SELECT day, failures,\n         AVG(failures) OVER (ORDER BY day ROWS BETWEEN 7 PRECEDING AND 1 PRECEDING) AS prev_7d_avg\n  FROM daily\n)\nSELECT day, failures, ROUND(prev_7d_avg, 1) AS prev_7d_avg,\n       CASE WHEN failures > 1.5 * prev_7d_avg THEN 'SPIKE' END AS flag\nFROM with_avg\nORDER BY day DESC;\n",
  alt: ["SELECT day, failures, ROUND(a, 1) AS prev_7d_avg, CASE WHEN failures > 1.5 * a THEN 'SPIKE' END AS flag FROM (SELECT day, failures, AVG(failures) OVER w AS a FROM (SELECT substr(received_ts, 1, 10) AS day, COUNT(*) AS failures FROM edi_messages WHERE status = 'failed' GROUP BY day) WINDOW w AS (ORDER BY day ROWS BETWEEN 7 PRECEDING AND 1 PRECEDING)) ORDER BY day DESC;\n"],
  wrong: [
    "WITH daily AS (\n  SELECT DATE(received_ts) AS day, COUNT(*) AS failures\n  FROM edi_messages\n  WHERE status = 'failed'\n  GROUP BY 1\n), with_avg AS (\n  SELECT day, failures,\n         AVG(failures) OVER (ORDER BY day ROWS BETWEEN 7 PRECEDING AND CURRENT ROW) AS prev_7d_avg\n  FROM daily\n)\nSELECT day, failures, ROUND(prev_7d_avg, 1) AS prev_7d_avg,\n       CASE WHEN failures > 1.5 * prev_7d_avg THEN 'SPIKE' END AS flag\nFROM with_avg\nORDER BY day DESC;\n",
    "WITH daily AS (\n  SELECT DATE(received_ts) AS day, COUNT(*) AS failures\n  FROM edi_messages\n  WHERE status = 'failed'\n  GROUP BY 1\n), with_avg AS (\n  SELECT day, failures,\n         AVG(failures) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND 1 PRECEDING) AS prev_7d_avg\n  FROM daily\n)\nSELECT day, failures, ROUND(prev_7d_avg, 1) AS prev_7d_avg,\n       CASE WHEN failures > 1.5 * prev_7d_avg THEN 'SPIKE' END AS flag\nFROM with_avg\nORDER BY day DESC;\n",
    "WITH daily AS (\n  SELECT DATE(received_ts) AS day, COUNT(*) AS failures\n  FROM edi_messages\n  GROUP BY 1\n), with_avg AS (\n  SELECT day, failures,\n         AVG(failures) OVER (ORDER BY day ROWS BETWEEN 7 PRECEDING AND 1 PRECEDING) AS prev_7d_avg\n  FROM daily\n)\nSELECT day, failures, ROUND(prev_7d_avg, 1) AS prev_7d_avg,\n       CASE WHEN failures > 1.5 * prev_7d_avg THEN 'SPIKE' END AS flag\nFROM with_avg\nORDER BY day DESC;\n",
  ],
},
];
