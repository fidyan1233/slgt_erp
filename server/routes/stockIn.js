const router = require('express').Router();
const { db, PART_COLUMNS, HISTORY_PART_COLUMNS, toDate } = require('../db');

router.get('/', (req, res) => {
  try {
    const rows = db
      .prepare(
        `SELECT si.id AS _id, ${HISTORY_PART_COLUMNS}, si.quantity AS quantity,
                si.used_for AS usedFor, si.note AS note, si.date AS date
         FROM stock_in si JOIN parts p ON p.id = si.part_id
         ORDER BY si.date DESC, si.id DESC LIMIT 200`
      )
      .all();
    res.json(rows);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// Naya part number => naya part (PART-000X)
// Pehle se maujood part number => usi part ka stock barh jata hai
router.post('/', (req, res) => {
  try {
    const { partName, partNumber, category, quantity, usedFor = '', note = '', date } = req.body;
    const qty = Number(quantity);

    if (!partName || !partNumber || !category) {
      return res.status(400).json({ message: 'Part name, part number aur category zaroori hain' });
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({ message: 'Quantity 0 se zyada poora number honi chahiye' });
    }

    const pn = String(partNumber).trim().toUpperCase();
    const used = String(usedFor).trim();
    const nt = String(note).trim();

    // transaction: ya to sab kuch save hoga, ya kuch bhi nahi
    const save = db.transaction(() => {
      const found = db.prepare('SELECT id FROM parts WHERE part_number = ?').get(pn);
      let partRowId;

      if (!found) {
        partRowId = db
          .prepare(
            `INSERT INTO parts (part_number, part_name, category, used_for, note, quantity)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(pn, String(partName).trim(), String(category).trim(), used, nt, qty).lastInsertRowid;
      } else {
        partRowId = found.id;
        db.prepare(
          `UPDATE parts SET quantity = quantity + ?,
             used_for = CASE WHEN ? <> '' THEN ? ELSE used_for END,
             note     = CASE WHEN ? <> '' THEN ? ELSE note END
           WHERE id = ?`
        ).run(qty, used, used, nt, nt, partRowId);
      }

      const entryId = db
        .prepare('INSERT INTO stock_in (part_id, quantity, used_for, note, date) VALUES (?, ?, ?, ?, ?)')
        .run(partRowId, qty, used, nt, toDate(date)).lastInsertRowid;

      return { partRowId, entryId };
    });

    const { partRowId, entryId } = save();
    const part = db.prepare(`SELECT ${PART_COLUMNS} FROM parts p WHERE p.id = ?`).get(partRowId);
    res.status(201).json({ part, entryId });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
