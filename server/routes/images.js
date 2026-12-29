// const router = require('express').Router();
// const { db } = require('../db');

// // GET /api/images/12  -> photo dikhana
// router.get('/:id', (req, res) => {
//   try {
//     const row = db.prepare('SELECT mime, data FROM part_images WHERE id = ?').get(Number(req.params.id));
//     if (!row) return res.status(404).end();
//     res.set({
//       'Content-Type': row.mime,
//       'Cache-Control': 'public, max-age=31536000, immutable', // photo kabhi badalti nahi, sirf delete hoti hai
//       'X-Content-Type-Options': 'nosniff',
//     });
//     res.send(row.data);
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // DELETE /api/images/12  -> photo delete karna
// router.delete('/:id', (req, res) => {
//   try {
//     const r = db.prepare('DELETE FROM part_images WHERE id = ?').run(Number(req.params.id));
//     if (r.changes === 0) return res.status(404).json({ message: 'Photo nahi mili' });
//     res.json({ deleted: Number(req.params.id) });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// module.exports = router;



const router = require('express').Router();
const { query } = require('../db.pg');
const { requireAdmin } = require('../middleware/auth');

// GET /api/images/12
// Part image display
router.get('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).end();
    }

    const result = await query(
      'SELECT mime, data FROM part_images WHERE id = $1',
      [id]
    );

    const row = result.rows[0];

    if (!row) {
      return res.status(404).end();
    }

    res.set({
      'Content-Type': row.mime,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });

    res.send(row.data);

  } catch (e) {
    console.error('Get image error:', e);
    res.status(500).json({ message: e.message });
  }
});

// DELETE /api/images/12
// Part image delete
router.delete('/:id',requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: 'Photo ID sahi nahi hai',
      });
    }

    const result = await query(
      'DELETE FROM part_images WHERE id = $1 RETURNING id',
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: 'Photo nahi mili',
      });
    }

    res.json({
      deleted: id,
    });

  } catch (e) {
    console.error('Delete image error:', e);
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
