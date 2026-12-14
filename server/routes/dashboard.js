const router = require('express').Router();
const { db, PART_COLUMNS, HISTORY_PART_COLUMNS } = require('../db');

const LOW_STOCK_LIMIT = 5; // is se kam ya barabar quantity => low stock

router.get('/', (req, res) => {
  try {
    const totalParts = db.prepare('SELECT COUNT(*) AS n FROM parts').get().n;
    const totalQuantity = db.prepare('SELECT COALESCE(SUM(quantity), 0) AS n FROM parts').get().n;

    const lowStock = db
      .prepare(
        `SELECT ${PART_COLUMNS} FROM parts p WHERE p.quantity <= ? ORDER BY p.quantity, p.id LIMIT 20`
      )
      .all(LOW_STOCK_LIMIT);

    const recentIn = db
      .prepare(
        `SELECT si.id AS _id, ${HISTORY_PART_COLUMNS}, si.quantity AS quantity, si.date AS date
         FROM stock_in si JOIN parts p ON p.id = si.part_id
         ORDER BY si.date DESC, si.id DESC LIMIT 5`
      )
      .all();

    const recentOut = db
      .prepare(
        `SELECT so.id AS _id, ${HISTORY_PART_COLUMNS}, so.quantity AS quantity, so.date AS date,
                so.issued_to AS issuedTo
         FROM stock_out so JOIN parts p ON p.id = so.part_id
         ORDER BY so.date DESC, so.id DESC LIMIT 5`
      )
      .all();

    res.json({ totalParts, totalQuantity, lowStockLimit: LOW_STOCK_LIMIT, lowStock, recentIn, recentOut });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
