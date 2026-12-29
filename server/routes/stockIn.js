// const router = require('express').Router();
// const { db, PART_COLUMNS, HISTORY_PART_COLUMNS, toDate } = require('../db');

// router.get('/', (req, res) => {
//   try {
//     const rows = db
//       .prepare(
//         `SELECT si.id AS _id, ${HISTORY_PART_COLUMNS}, si.quantity AS quantity,
//                 si.used_for AS usedFor, si.note AS note, si.date AS date
//          FROM stock_in si JOIN parts p ON p.id = si.part_id
//          ORDER BY si.date DESC, si.id DESC LIMIT 200`
//       )
//       .all();
//     res.json(rows);
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // Naya part number => naya part (PART-000X)
// // Pehle se maujood part number => usi part ka stock barh jata hai
// router.post('/', (req, res) => {
//   try {
//     const { partName, partNumber, category, quantity, usedFor = '', note = '', date } = req.body;
//     const qty = Number(quantity);

//     if (!partName || !partNumber || !category) {
//       return res.status(400).json({ message: 'Part name, part number aur category zaroori hain' });
//     }
//     if (!Number.isInteger(qty) || qty <= 0) {
//       return res.status(400).json({ message: 'Quantity 0 se zyada poora number honi chahiye' });
//     }

//     const pn = String(partNumber).trim().toUpperCase();
//     const used = String(usedFor).trim();
//     const nt = String(note).trim();

//     // transaction: ya to sab kuch save hoga, ya kuch bhi nahi
//     const save = db.transaction(() => {
//       const found = db.prepare('SELECT id FROM parts WHERE part_number = ?').get(pn);
//       let partRowId;

//       if (!found) {
//         partRowId = db
//           .prepare(
//             `INSERT INTO parts (part_number, part_name, category, used_for, note, quantity)
//              VALUES (?, ?, ?, ?, ?, ?)`
//           )
//           .run(pn, String(partName).trim(), String(category).trim(), used, nt, qty).lastInsertRowid;
//       } else {
//         partRowId = found.id;
//         db.prepare(
//           `UPDATE parts SET quantity = quantity + ?,
//              used_for = CASE WHEN ? <> '' THEN ? ELSE used_for END,
//              note     = CASE WHEN ? <> '' THEN ? ELSE note END
//            WHERE id = ?`
//         ).run(qty, used, used, nt, nt, partRowId);
//       }

//       const entryId = db
//         .prepare('INSERT INTO stock_in (part_id, quantity, used_for, note, date) VALUES (?, ?, ?, ?, ?)')
//         .run(partRowId, qty, used, nt, toDate(date)).lastInsertRowid;

//       return { partRowId, entryId };
//     });

//     const { partRowId, entryId } = save();
//     const part = db.prepare(`SELECT ${PART_COLUMNS} FROM parts p WHERE p.id = ?`).get(partRowId);
//     res.status(201).json({ part, entryId });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// module.exports = router;


const router = require('express').Router();
const { query, withTransaction, PART_ID, toDate } = require('../db.pg');
const { requireAdmin } = require('../middleware/auth');

// Part details response format
const PART_COLUMNS = `
  p.id AS "_id",
  ${PART_ID('p')} AS "partId",
  p.part_name AS "partName",
  p.part_number AS "partNumber",
  p.category AS "category",
  p.used_for AS "usedFor",
  p.note AS "note",
  p.quantity AS "quantity",
  p.description AS "description",
  p.location AS "location",
  p.supplier AS "supplier",
  p.created_at AS "createdAt",
  (
    SELECT i.id
    FROM part_images i
    WHERE i.part_id = p.id
    ORDER BY i.id
    LIMIT 1
  ) AS "coverImageId"
`;

// Stock-in history
router.get('/', async (req, res) => {
  try {
    const result = await query(`
      SELECT
        si.id AS "_id",
        ${PART_ID('p')} AS "partId",
        p.part_name AS "partName",
        p.part_number AS "partNumber",
        p.category AS "category",
        si.quantity AS "quantity",
        si.used_for AS "usedFor",
        si.note AS "note",
        TO_CHAR(si.date, 'YYYY-MM-DD') AS "date"
      FROM stock_in si
      JOIN parts p ON p.id = si.part_id
      ORDER BY si.date DESC, si.id DESC
      LIMIT 200
    `);

    res.json(result.rows);
  } catch (e) {
    console.error('Get stock-in history error:', e);
    res.status(500).json({ message: e.message });
  }
});

// Naya part number => naya part
// Existing part number => usi part ki quantity increase
router.post('/',requireAdmin, async (req, res) => {
  try {
    const {
      partName,
      partNumber,
      category,
      quantity,
      usedFor = '',
      note = '',
      date,
    } = req.body;

    const qty = Number(quantity);

    if (!partName || !partNumber || !category) {
      return res.status(400).json({
        message: 'Part name, part number aur category zaroori hain',
      });
    }

    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({
        message: 'Quantity 0 se zyada poora number honi chahiye',
      });
    }

    const pn = String(partNumber).trim().toUpperCase();
    const name = String(partName).trim();
    const cat = String(category).trim();
    const used = String(usedFor).trim();
    const nt = String(note).trim();
    const stockDate = toDate(date);

    const result = await withTransaction(async (client) => {
      // Part create karo, ya existing part ki quantity increase karo
      const partResult = await client.query(
        `INSERT INTO parts
          (part_number, part_name, category, used_for, note, quantity)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (part_number)
         DO UPDATE SET
           quantity = parts.quantity + EXCLUDED.quantity,
           used_for = CASE
             WHEN EXCLUDED.used_for <> '' THEN EXCLUDED.used_for
             ELSE parts.used_for
           END,
           note = CASE
             WHEN EXCLUDED.note <> '' THEN EXCLUDED.note
             ELSE parts.note
           END
         RETURNING id`,
        [pn, name, cat, used, nt, qty]
      );

      const partRowId = partResult.rows[0].id;

      // Stock-in history entry save karo
      const entryResult = await client.query(
        `INSERT INTO stock_in
          (part_id, quantity, used_for, note, date)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [partRowId, qty, used, nt, stockDate]
      );

      return {
        partRowId,
        entryId: entryResult.rows[0].id,
      };
    });

    // Updated part details return karo
    const partResult = await query(
      `SELECT ${PART_COLUMNS}
       FROM parts p
       WHERE p.id = $1`,
      [result.partRowId]
    );

    res.status(201).json({
      part: partResult.rows[0],
      entryId: result.entryId,
    });
  } catch (e) {
    console.error('Save stock-in error:', e);
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
