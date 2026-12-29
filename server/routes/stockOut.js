// const router = require('express').Router();
// const { db, PART_COLUMNS, HISTORY_PART_COLUMNS, toDate } = require('../db');

// router.get('/', (req, res) => {
//   try {
//     const rows = db
//       .prepare(
//         `SELECT so.id AS _id, ${HISTORY_PART_COLUMNS}, so.quantity AS quantity,
//                 so.date AS date, so.issued_to AS issuedTo, so.issued_for AS issuedFor
//          FROM stock_out so JOIN parts p ON p.id = so.part_id
//          ORDER BY so.date DESC, so.id DESC LIMIT 200`
//       )
//       .all();
//     res.json(rows);
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// router.post('/', (req, res) => {
//   try {
//     const { partId, quantity, date, issuedTo, issuedFor = '' } = req.body;
//     const qty = Number(quantity);

//     if (!partId || !issuedTo || !String(issuedTo).trim()) {
//       return res.status(400).json({ message: 'Part aur "issued to" zaroori hain' });
//     }
//     if (!Number.isInteger(qty) || qty <= 0) {
//       return res.status(400).json({ message: 'Quantity 0 se zyada poora number honi chahiye' });
//     }

//     // "PART-0007" -> 7
//     const m = /^PART-(\d+)$/.exec(String(partId));
//     if (!m) return res.status(400).json({ message: 'Part ID sahi nahi hai' });
//     const id = parseInt(m[1], 10);

//     const issue = db.transaction(() => {
//       // Stock tabhi kam hoga jab kafi quantity available ho
//       const upd = db
//         .prepare('UPDATE parts SET quantity = quantity - ? WHERE id = ? AND quantity >= ?')
//         .run(qty, id, qty);

//       if (upd.changes === 0) {
//         const exists = db.prepare('SELECT quantity FROM parts WHERE id = ?').get(id);
//         if (!exists) return { status: 404, message: 'Part nahi mila' };
//         return {
//           status: 400,
//           message: `Stock kam hai. Available: ${exists.quantity}, maangi gayi: ${qty}`,
//         };
//       }

//       const entryId = db
//         .prepare(
//           'INSERT INTO stock_out (part_id, quantity, date, issued_to, issued_for) VALUES (?, ?, ?, ?, ?)'
//         )
//         .run(id, qty, toDate(date), String(issuedTo).trim(), String(issuedFor).trim()).lastInsertRowid;
//       return { entryId };
//     });

//     const result = issue();
//     if (result.status) return res.status(result.status).json({ message: result.message });

//     const part = db.prepare(`SELECT ${PART_COLUMNS} FROM parts p WHERE p.id = ?`).get(id);
//     res.status(201).json({ part, entryId: result.entryId });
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

// Stock-out history
router.get('/', async (req, res) => {
  try {
    const result = await query(`
      SELECT
        so.id AS "_id",
        ${PART_ID('p')} AS "partId",
        p.part_name AS "partName",
        p.part_number AS "partNumber",
        p.category AS "category",
        so.quantity AS "quantity",
        TO_CHAR(so.date, 'YYYY-MM-DD') AS "date",
        so.issued_to AS "issuedTo",
        so.issued_for AS "issuedFor"
      FROM stock_out so
      JOIN parts p ON p.id = so.part_id
      ORDER BY so.date DESC, so.id DESC
      LIMIT 200
    `);

    res.json(result.rows);
  } catch (e) {
    console.error('Get stock-out history error:', e);
    res.status(500).json({ message: e.message });
  }
});

// Issue stock
router.post('/',requireAdmin, async (req, res) => {
  try {
    const {
      partId,
      quantity,
      date,
      issuedTo,
      issuedFor = '',
    } = req.body;

    const qty = Number(quantity);

    if (!partId || !issuedTo || !String(issuedTo).trim()) {
      return res.status(400).json({
        message: 'Part aur "issued to" zaroori hain',
      });
    }

    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({
        message: 'Quantity 0 se zyada poora number honi chahiye',
      });
    }

    // PART-0007 -> 7
    const m = /^PART-(\d+)$/.exec(String(partId));
    if (!m) {
      return res.status(400).json({
        message: 'Part ID sahi nahi hai',
      });
    }

    const id = parseInt(m[1], 10);

    const result = await withTransaction(async (client) => {
      // Stock tabhi kam hoga jab sufficient quantity available ho
      const updateResult = await client.query(
        `UPDATE parts
         SET quantity = quantity - $1
         WHERE id = $2 AND quantity >= $1
         RETURNING id, quantity`,
        [qty, id]
      );

      if (updateResult.rowCount === 0) {
        const exists = await client.query(
          'SELECT quantity FROM parts WHERE id = $1',
          [id]
        );

        if (exists.rowCount === 0) {
          return {
            status: 404,
            message: 'Part nahi mila',
          };
        }

        return {
          status: 400,
          message: `Stock kam hai. Available: ${exists.rows[0].quantity}, maangi gayi: ${qty}`,
        };
      }

      // Stock-out history save karo
      const entryResult = await client.query(
        `INSERT INTO stock_out
          (part_id, quantity, date, issued_to, issued_for)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          id,
          qty,
          toDate(date),
          String(issuedTo).trim(),
          String(issuedFor).trim(),
        ]
      );

      return {
        entryId: entryResult.rows[0].id,
      };
    });

    if (result.status) {
      return res.status(result.status).json({
        message: result.message,
      });
    }

    // Updated part details return karo
    const partResult = await query(
      `SELECT ${PART_COLUMNS}
       FROM parts p
       WHERE p.id = $1`,
      [id]
    );

    res.status(201).json({
      part: partResult.rows[0],
      entryId: result.entryId,
    });
  } catch (e) {
    console.error('Save stock-out error:', e);
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
