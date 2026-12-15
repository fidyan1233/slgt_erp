// const router = require('express').Router();
// const { db, PART_COLUMNS, HISTORY_PART_COLUMNS } = require('../db');

// const LOW_STOCK_LIMIT = 5; // is se kam ya barabar quantity => low stock

// router.get('/', (req, res) => {
//   try {
//     const totalParts = db.prepare('SELECT COUNT(*) AS n FROM parts').get().n;
//     const totalQuantity = db.prepare('SELECT COALESCE(SUM(quantity), 0) AS n FROM parts').get().n;

//     const lowStock = db
//       .prepare(
//         `SELECT ${PART_COLUMNS} FROM parts p WHERE p.quantity <= ? ORDER BY p.quantity, p.id LIMIT 20`
//       )
//       .all(LOW_STOCK_LIMIT);

//     const recentIn = db
//       .prepare(
//         `SELECT si.id AS _id, ${HISTORY_PART_COLUMNS}, si.quantity AS quantity, si.date AS date
//          FROM stock_in si JOIN parts p ON p.id = si.part_id
//          ORDER BY si.date DESC, si.id DESC LIMIT 5`
//       )
//       .all();

//     const recentOut = db
//       .prepare(
//         `SELECT so.id AS _id, ${HISTORY_PART_COLUMNS}, so.quantity AS quantity, so.date AS date,
//                 so.issued_to AS issuedTo
//          FROM stock_out so JOIN parts p ON p.id = so.part_id
//          ORDER BY so.date DESC, so.id DESC LIMIT 5`
//       )
//       .all();

//     res.json({ totalParts, totalQuantity, lowStockLimit: LOW_STOCK_LIMIT, lowStock, recentIn, recentOut });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// module.exports = router;



const router = require('express').Router();
const { query, PART_ID } = require('../db.pg');

const LOW_STOCK_LIMIT = 5;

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

router.get('/', async (req, res) => {
  try {
    // Total parts
    const totalPartsResult = await query(
      'SELECT COUNT(*) AS n FROM parts'
    );

    // Total available quantity
    const totalQuantityResult = await query(
      'SELECT COALESCE(SUM(quantity), 0) AS n FROM parts'
    );

    // Low stock parts
    const lowStockResult = await query(
      `SELECT ${PART_COLUMNS}
       FROM parts p
       WHERE p.quantity <= $1
       ORDER BY p.quantity, p.id
       LIMIT 20`,
      [LOW_STOCK_LIMIT]
    );

    // Recent stock-in
    const recentInResult = await query(`
      SELECT
        si.id AS "_id",
        ${PART_ID('p')} AS "partId",
        p.part_name AS "partName",
        p.part_number AS "partNumber",
        p.category AS "category",
        si.quantity AS "quantity",
        TO_CHAR(si.date, 'YYYY-MM-DD') AS "date"
      FROM stock_in si
      JOIN parts p ON p.id = si.part_id
      ORDER BY si.date DESC, si.id DESC
      LIMIT 5
    `);

    // Recent stock-out
    const recentOutResult = await query(`
      SELECT
        so.id AS "_id",
        ${PART_ID('p')} AS "partId",
        p.part_name AS "partName",
        p.part_number AS "partNumber",
        p.category AS "category",
        so.quantity AS "quantity",
        TO_CHAR(so.date, 'YYYY-MM-DD') AS "date",
        so.issued_to AS "issuedTo"
      FROM stock_out so
      JOIN parts p ON p.id = so.part_id
      ORDER BY so.date DESC, so.id DESC
      LIMIT 5
    `);

    res.json({
      totalParts: Number(totalPartsResult.rows[0].n),
      totalQuantity: Number(totalQuantityResult.rows[0].n),
      lowStockLimit: LOW_STOCK_LIMIT,
      lowStock: lowStockResult.rows,
      recentIn: recentInResult.rows,
      recentOut: recentOutResult.rows,
    });

  } catch (e) {
    console.error('Dashboard error:', e);
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;

