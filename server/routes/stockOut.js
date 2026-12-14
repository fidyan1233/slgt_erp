const router = require('express').Router();
const { db, PART_COLUMNS, HISTORY_PART_COLUMNS, toDate } = require('../db');

router.get('/', (req, res) => {
  try {
    const rows = db
      .prepare(
        `SELECT so.id AS _id, ${HISTORY_PART_COLUMNS}, so.quantity AS quantity,
                so.date AS date, so.issued_to AS issuedTo, so.issued_for AS issuedFor
         FROM stock_out so JOIN parts p ON p.id = so.part_id
         ORDER BY so.date DESC, so.id DESC LIMIT 200`
      )
      .all();
    res.json(rows);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.post('/', (req, res) => {
  try {
    const { partId, quantity, date, issuedTo, issuedFor = '' } = req.body;
    const qty = Number(quantity);

    if (!partId || !issuedTo || !String(issuedTo).trim()) {
      return res.status(400).json({ message: 'Part aur "issued to" zaroori hain' });
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({ message: 'Quantity 0 se zyada poora number honi chahiye' });
    }

    // "PART-0007" -> 7
    const m = /^PART-(\d+)$/.exec(String(partId));
    if (!m) return res.status(400).json({ message: 'Part ID sahi nahi hai' });
    const id = parseInt(m[1], 10);

    const issue = db.transaction(() => {
      // Stock tabhi kam hoga jab kafi quantity available ho
      const upd = db
        .prepare('UPDATE parts SET quantity = quantity - ? WHERE id = ? AND quantity >= ?')
        .run(qty, id, qty);

      if (upd.changes === 0) {
        const exists = db.prepare('SELECT quantity FROM parts WHERE id = ?').get(id);
        if (!exists) return { status: 404, message: 'Part nahi mila' };
        return {
          status: 400,
          message: `Stock kam hai. Available: ${exists.quantity}, maangi gayi: ${qty}`,
        };
      }

      const entryId = db
        .prepare(
          'INSERT INTO stock_out (part_id, quantity, date, issued_to, issued_for) VALUES (?, ?, ?, ?, ?)'
        )
        .run(id, qty, toDate(date), String(issuedTo).trim(), String(issuedFor).trim()).lastInsertRowid;
      return { entryId };
    });

    const result = issue();
    if (result.status) return res.status(result.status).json({ message: result.message });

    const part = db.prepare(`SELECT ${PART_COLUMNS} FROM parts p WHERE p.id = ?`).get(id);
    res.status(201).json({ part, entryId: result.entryId });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
