const router = require('express').Router();
const { db, HISTORY_PART_COLUMNS } = require('../db');

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s + 'T00:00:00'));
const isMonth = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s || '');
const MAX_ROWS = 5000;

// GET /api/activity/calendar?month=2026-12
// Mahine ke har din ka chhota summary (calendar ke liye)
router.get('/calendar', (req, res) => {
  try {
    const { month } = req.query;
    if (!isMonth(month)) return res.status(400).json({ message: 'month YYYY-MM format mein dein' });

    const [y, m] = month.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const from = `${month}-01`;
    const to = `${month}-${String(lastDay).padStart(2, '0')}`;

    const days = db
      .prepare(
        `SELECT date,
                SUM(inCount) AS inCount, SUM(outCount) AS outCount,
                SUM(inQty) AS inQty,     SUM(outQty) AS outQty
         FROM (
           SELECT date, COUNT(*) AS inCount, 0 AS outCount, SUM(quantity) AS inQty, 0 AS outQty
             FROM stock_in  WHERE date BETWEEN ? AND ? GROUP BY date
           UNION ALL
           SELECT date, 0, COUNT(*), 0, SUM(quantity)
             FROM stock_out WHERE date BETWEEN ? AND ? GROUP BY date
         )
         GROUP BY date ORDER BY date`
      )
      .all(from, to, from, to);

    res.json({ month, days });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// GET /api/activity?from=2026-12-05&to=2026-12-05
// Ek din (ya date range) ki saari Stock In + Stock Out transactions
router.get('/', (req, res) => {
  try {
    const { from } = req.query;
    const to = req.query.to || from;

    if (!isDate(from) || !isDate(to)) {
      return res.status(400).json({ message: 'from / to YYYY-MM-DD format mein dein' });
    }
    if (from > to) return res.status(400).json({ message: '"from" date "to" se pehle honi chahiye' });
    if ((new Date(to) - new Date(from)) / 86400000 > 366) {
      return res.status(400).json({ message: 'Ek baar mein max 1 saal ka range' });
    }

    const transactions = db
      .prepare(
        `SELECT 'IN' AS type, si.id AS id, si.date AS date, si.created_at AS createdAt,
                ${HISTORY_PART_COLUMNS},
                si.quantity AS quantity, si.used_for AS usedFor, si.note AS note,
                '' AS issuedTo, '' AS issuedFor
         FROM stock_in si JOIN parts p ON p.id = si.part_id
         WHERE si.date BETWEEN ? AND ?
         UNION ALL
         SELECT 'OUT', so.id, so.date, so.created_at,
                ${HISTORY_PART_COLUMNS},
                so.quantity, '', '', so.issued_to, so.issued_for
         FROM stock_out so JOIN parts p ON p.id = so.part_id
         WHERE so.date BETWEEN ? AND ?
         ORDER BY date DESC, createdAt DESC, id DESC
         LIMIT ${MAX_ROWS}`
      )
      .all(from, to, from, to);

    const summary = { count: transactions.length, inCount: 0, outCount: 0, inQty: 0, outQty: 0 };
    for (const t of transactions) {
      if (t.type === 'IN') { summary.inCount++; summary.inQty += t.quantity; }
      else { summary.outCount++; summary.outQty += t.quantity; }
    }

    res.json({ from, to, summary, transactions });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
