// const express = require('express');
// const router = express.Router();
// const { db, PART_ID, PART_COLUMNS } = require('../db');

// const MAX_IMAGES = 10;

// // "PART-0007" -> 7
// const parsePartId = (s) => {
//   const m = /^PART-(\d+)$/.exec(String(s));
//   return m ? parseInt(m[1], 10) : null;
// };

// // GET /api/parts?search=bolt&category=Fasteners
// router.get('/', (req, res) => {
//   try {
//     const { search, category } = req.query;
//     const where = [];
//     const params = [];

//     if (category) {
//       where.push('p.category = ?');
//       params.push(category);
//     }
//     if (search) {
//       const like = `%${String(search).replace(/[\\%_]/g, (m) => '\\' + m)}%`;
//       where.push(`(${PART_ID('p')} LIKE ? ESCAPE '\\'
//         OR p.part_name LIKE ? ESCAPE '\\'
//         OR p.part_number LIKE ? ESCAPE '\\'
//         OR p.category LIKE ? ESCAPE '\\'
//         OR p.used_for LIKE ? ESCAPE '\\'
//         OR p.location LIKE ? ESCAPE '\\'
//         OR p.supplier LIKE ? ESCAPE '\\')`);
//       params.push(like, like, like, like, like, like, like);
//     }

//     const sql = `SELECT ${PART_COLUMNS} FROM parts p
//                  ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
//                  ORDER BY p.id`;
//     res.json(db.prepare(sql).all(...params));
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// router.get('/categories', (req, res) => {
//   try {
//     const rows = db.prepare('SELECT DISTINCT category FROM parts ORDER BY category').all();
//     res.json(rows.map((r) => r.category));
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // GET /api/parts/PART-0001  -> part ki poori details + photos + history
// router.get('/:partId', (req, res) => {
//   try {
//     const id = parsePartId(req.params.partId);
//     if (!id) return res.status(400).json({ message: 'Part ID sahi nahi hai' });

//     const part = db.prepare(`SELECT ${PART_COLUMNS} FROM parts p WHERE p.id = ?`).get(id);
//     if (!part) return res.status(404).json({ message: 'Part nahi mila' });

//     const images = db.prepare('SELECT id FROM part_images WHERE part_id = ? ORDER BY id').all(id);

//     const stockIn = db
//       .prepare(
//         `SELECT id AS _id, date, quantity, used_for AS usedFor, note
//          FROM stock_in WHERE part_id = ? ORDER BY date DESC, id DESC LIMIT 100`
//       )
//       .all(id);

//     const stockOut = db
//       .prepare(
//         `SELECT id AS _id, date, quantity, issued_to AS issuedTo, issued_for AS issuedFor
//          FROM stock_out WHERE part_id = ? ORDER BY date DESC, id DESC LIMIT 100`
//       )
//       .all(id);

//     const totals = db
//       .prepare(
//         `SELECT (SELECT COALESCE(SUM(quantity), 0) FROM stock_in  WHERE part_id = ?) AS totalIn,
//                 (SELECT COALESCE(SUM(quantity), 0) FROM stock_out WHERE part_id = ?) AS totalOut`
//       )
//       .get(id, id);

//     res.json({ part, images, stockIn, stockOut, totals });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // POST /api/parts/PART-0001/images  (body = image file, Content-Type = image/jpeg etc.)
// const rawImage = express.raw({
//   type: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
//   limit: '4mb',
// });

// router.post('/:partId/images', rawImage, (req, res) => {
//   try {
//     const id = parsePartId(req.params.partId);
//     if (!id) return res.status(400).json({ message: 'Part ID sahi nahi hai' });

//     if (!db.prepare('SELECT id FROM parts WHERE id = ?').get(id)) {
//       return res.status(404).json({ message: 'Part nahi mila' });
//     }
//     if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
//       return res.status(415).json({ message: 'Sirf JPG, PNG, WEBP ya GIF photo bhejein' });
//     }

//     const count = db.prepare('SELECT COUNT(*) AS n FROM part_images WHERE part_id = ?').get(id).n;
//     if (count >= MAX_IMAGES) {
//       return res.status(400).json({ message: `Ek part ki max ${MAX_IMAGES} photos ho sakti hain` });
//     }

//     const mime = String(req.headers['content-type']).split(';')[0].trim();
//     const info = db
//       .prepare('INSERT INTO part_images (part_id, mime, data) VALUES (?, ?, ?)')
//       .run(id, mime, req.body);

//     res.status(201).json({ id: Number(info.lastInsertRowid) });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // PUT /api/parts/PART-0001  -> part ki details edit karna
// // Quantity yahan se nahi badalti (wo Stock In / Stock Out se badalti hai)
// router.put('/:partId', (req, res) => {
//   try {
//     const id = parsePartId(req.params.partId);
//     if (!id) return res.status(400).json({ message: 'Part ID sahi nahi hai' });

//     const {
//       partName, partNumber, category,
//       usedFor = '', note = '', description = '', location = '', supplier = '',
//     } = req.body;

//     if (!partName || !String(partName).trim() || !partNumber || !String(partNumber).trim() ||
//         !category || !String(category).trim()) {
//       return res.status(400).json({ message: 'Part name, part number aur category zaroori hain' });
//     }

//     const pn = String(partNumber).trim().toUpperCase();

//     const clash = db.prepare('SELECT id FROM parts WHERE part_number = ? AND id <> ?').get(pn, id);
//     if (clash) {
//       return res.status(409).json({
//         message: `Part number ${pn} pehle se PART-${String(clash.id).padStart(4, '0')} ka hai`,
//       });
//     }

//     const t = (v) => String(v).trim();
//     const result = db
//       .prepare(
//         `UPDATE parts SET part_name = ?, part_number = ?, category = ?, used_for = ?, note = ?,
//                           description = ?, location = ?, supplier = ?
//          WHERE id = ?`
//       )
//       .run(t(partName), pn, t(category), t(usedFor), t(note), t(description), t(location), t(supplier), id);

//     if (result.changes === 0) return res.status(404).json({ message: 'Part nahi mila' });

//     const part = db.prepare(`SELECT ${PART_COLUMNS} FROM parts p WHERE p.id = ?`).get(id);
//     res.json({ part });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // DELETE /api/parts/PART-0001  -> part, uski photos aur Stock In / Stock Out history delete
// router.delete('/:partId', (req, res) => {
//   try {
//     const id = parsePartId(req.params.partId);
//     if (!id) return res.status(400).json({ message: 'Part ID sahi nahi hai' });

//     const remove = db.transaction(() => {
//       const exists = db.prepare('SELECT id FROM parts WHERE id = ?').get(id);
//       if (!exists) return null;
//       const stockIn = db.prepare('DELETE FROM stock_in WHERE part_id = ?').run(id).changes;
//       const stockOut = db.prepare('DELETE FROM stock_out WHERE part_id = ?').run(id).changes;
//       const images = db.prepare('DELETE FROM part_images WHERE part_id = ?').run(id).changes;
//       db.prepare('DELETE FROM parts WHERE id = ?').run(id);
//       return { stockInDeleted: stockIn, stockOutDeleted: stockOut, imagesDeleted: images };
//     });

//     const result = remove();
//     if (!result) return res.status(404).json({ message: 'Part nahi mila' });
//     res.json({ deleted: req.params.partId, ...result });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// module.exports = router;


const { requireAdmin } = require('../middleware/auth');


const express = require('express');
const router = express.Router();

const { query, withTransaction, PART_ID } = require('../db.pg');

const MAX_IMAGES = 10;

// PART-0007 -> 7
const parsePartId = (s) => {
  const m = /^PART-(\d+)$/.exec(String(s));
  return m ? parseInt(m[1], 10) : null;
};

// Same response structure as old SQLite version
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

// GET /api/parts?search=bolt&category=Fasteners
router.get('/', async (req, res) => {
  try {
    const { search, category } = req.query;

    const where = [];
    const params = [];

    if (category) {
      params.push(category);
      where.push(`p.category = $${params.length}`);
    }

    if (search) {
      const like = `%${String(search).replace(/[\\%_]/g, (m) => '\\' + m)}%`;

      const searchConditions = [];

      const fields = [
        `${PART_ID('p')}`,
        'p.part_name',
        'p.part_number',
        'p.category',
        'p.used_for',
        'p.location',
        'p.supplier',
      ];

      for (const field of fields) {
        params.push(like);
        searchConditions.push(
          `${field} ILIKE $${params.length} ESCAPE '\\'`
        );
      }

      where.push(`(${searchConditions.join(' OR ')})`);
    }

    const sql = `
      SELECT ${PART_COLUMNS}
      FROM parts p
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY p.id
    `;

    const result = await query(sql, params);

    res.json(result.rows);
  } catch (e) {
    console.error('Get parts error:', e);
    res.status(500).json({ message: e.message });
  }
});

// GET /api/parts/categories
router.get('/categories', async (req, res) => {
  try {
    const result = await query(`
      SELECT DISTINCT category
      FROM parts
      ORDER BY category
    `);

    res.json(result.rows.map((r) => r.category));
  } catch (e) {
    console.error('Get categories error:', e);
    res.status(500).json({ message: e.message });
  }
});

// GET /api/parts/PART-0001
router.get('/:partId', async (req, res) => {
  try {
    const id = parsePartId(req.params.partId);

    if (!id) {
      return res.status(400).json({ message: 'Part ID sahi nahi hai' });
    }

    const partResult = await query(
      `SELECT ${PART_COLUMNS} FROM parts p WHERE p.id = $1`,
      [id]
    );

    const part = partResult.rows[0];

    if (!part) {
      return res.status(404).json({ message: 'Part nahi mila' });
    }

    const imagesResult = await query(
      `SELECT id FROM part_images WHERE part_id = $1 ORDER BY id`,
      [id]
    );

    const stockInResult = await query(
      `SELECT
         id AS "_id",
         date,
         quantity,
         used_for AS "usedFor",
         note
       FROM stock_in
       WHERE part_id = $1
       ORDER BY date DESC, id DESC
       LIMIT 100`,
      [id]
    );

    const stockOutResult = await query(
      `SELECT
         id AS "_id",
         date,
         quantity,
         issued_to AS "issuedTo",
         issued_for AS "issuedFor"
       FROM stock_out
       WHERE part_id = $1
       ORDER BY date DESC, id DESC
       LIMIT 100`,
      [id]
    );

    const totalsResult = await query(
      `SELECT
         (SELECT COALESCE(SUM(quantity), 0)
          FROM stock_in WHERE part_id = $1) AS "totalIn",
         (SELECT COALESCE(SUM(quantity), 0)
          FROM stock_out WHERE part_id = $1) AS "totalOut"`,
      [id]
    );

    res.json({
      part,
      images: imagesResult.rows,
      stockIn: stockInResult.rows,
      stockOut: stockOutResult.rows,
      totals: totalsResult.rows[0],
    });
  } catch (e) {
    console.error('Get part details error:', e);
    res.status(500).json({ message: e.message });
  }
});

// POST /api/parts/PART-0001/images
const rawImage = express.raw({
  type: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  limit: '4mb',
});

router.post('/:partId/images', requireAdmin, rawImage, async (req, res) => {
  try {
    const id = parsePartId(req.params.partId);

    if (!id) {
      return res.status(400).json({ message: 'Part ID sahi nahi hai' });
    }

    const partResult = await query(
      'SELECT id FROM parts WHERE id = $1',
      [id]
    );

    if (!partResult.rows.length) {
      return res.status(404).json({ message: 'Part nahi mila' });
    }

    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(415).json({
        message: 'Sirf JPG, PNG, WEBP ya GIF photo bhejein',
      });
    }

    const countResult = await query(
      'SELECT COUNT(*) AS n FROM part_images WHERE part_id = $1',
      [id]
    );

    const count = Number(countResult.rows[0].n);

    if (count >= MAX_IMAGES) {
      return res.status(400).json({
        message: `Ek part ki max ${MAX_IMAGES} photos ho sakti hain`,
      });
    }

    const mime = String(req.headers['content-type'])
      .split(';')[0]
      .trim();

    const result = await query(
      `INSERT INTO part_images (part_id, mime, data)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [id, mime, req.body]
    );

    res.status(201).json({
      id: Number(result.rows[0].id),
    });
  } catch (e) {
    console.error('Upload part image error:', e);
    res.status(500).json({ message: e.message });
  }
});

// PUT /api/parts/PART-0001
router.put('/:partId', requireAdmin, async (req, res) => {
  try {
    const id = parsePartId(req.params.partId);

    if (!id) {
      return res.status(400).json({ message: 'Part ID sahi nahi hai' });
    }

    const {
      partName,
      partNumber,
      category,
      usedFor = '',
      note = '',
      description = '',
      location = '',
      supplier = '',
    } = req.body;

    if (
      !partName || !String(partName).trim() ||
      !partNumber || !String(partNumber).trim() ||
      !category || !String(category).trim()
    ) {
      return res.status(400).json({
        message: 'Part name, part number aur category zaroori hain',
      });
    }

    const pn = String(partNumber).trim().toUpperCase();

    const clashResult = await query(
      'SELECT id FROM parts WHERE part_number = $1 AND id <> $2',
      [pn, id]
    );

    if (clashResult.rows.length) {
      const clashId = clashResult.rows[0].id;

      return res.status(409).json({
        message: `Part number ${pn} pehle se PART-${String(clashId).padStart(4, '0')} ka hai`,
      });
    }

    const t = (v) => String(v).trim();

    const updateResult = await query(
      `UPDATE parts
       SET part_name = $1,
           part_number = $2,
           category = $3,
           used_for = $4,
           note = $5,
           description = $6,
           location = $7,
           supplier = $8
       WHERE id = $9`,
      [
        t(partName),
        pn,
        t(category),
        t(usedFor),
        t(note),
        t(description),
        t(location),
        t(supplier),
        id,
      ]
    );

    if (updateResult.rowCount === 0) {
      return res.status(404).json({ message: 'Part nahi mila' });
    }

    const partResult = await query(
      `SELECT ${PART_COLUMNS} FROM parts p WHERE p.id = $1`,
      [id]
    );

    res.json({ part: partResult.rows[0] });
  } catch (e) {
    console.error('Update part error:', e);
    res.status(500).json({ message: e.message });
  }
});

// DELETE /api/parts/PART-0001
router.delete('/:partId', requireAdmin, async (req, res) => {
  try {
    const id = parsePartId(req.params.partId);

    if (!id) {
      return res.status(400).json({ message: 'Part ID sahi nahi hai' });
    }

    const result = await withTransaction(async (client) => {
      const exists = await client.query(
        'SELECT id FROM parts WHERE id = $1',
        [id]
      );

      if (!exists.rows.length) return null;

      const stockIn = await client.query(
        'DELETE FROM stock_in WHERE part_id = $1',
        [id]
      );

      const stockOut = await client.query(
        'DELETE FROM stock_out WHERE part_id = $1',
        [id]
      );

      const images = await client.query(
        'DELETE FROM part_images WHERE part_id = $1',
        [id]
      );

      await client.query(
        'DELETE FROM parts WHERE id = $1',
        [id]
      );

      return {
        stockInDeleted: stockIn.rowCount,
        stockOutDeleted: stockOut.rowCount,
        imagesDeleted: images.rowCount,
      };
    });

    if (!result) {
      return res.status(404).json({ message: 'Part nahi mila' });
    }

    res.json({
      deleted: req.params.partId,
      ...result,
    });
  } catch (e) {
    console.error('Delete part error:', e);
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
