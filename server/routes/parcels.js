const router = require('express').Router();
const express = require('express');
const {
    query,
    withTransaction,
    toDate,
} = require('../db.pg');
const { requireAdmin } = require('../middleware/auth');

const MAX_IMAGE_SIZE = '4mb';
const MAX_DOCUMENT_SIZE = '10mb';

const IMAGE_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
];

const DOCUMENT_TYPES = [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
];

const parseId = (value) => {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const rawImage = express.raw({
    type: IMAGE_TYPES,
    limit: MAX_IMAGE_SIZE,
});

const rawDocument = express.raw({
    type: DOCUMENT_TYPES,
    limit: MAX_DOCUMENT_SIZE,
});

// GET /api/parcels
router.get('/', async (req, res) => {
    try {
        const search = String(req.query.search || '').trim();

        const params = [];
        let where = '';

        if (search) {
            params.push(`%${search}%`);
            where = `
        WHERE
          p.sender ILIKE $1 OR
          p.courier ILIKE $1 OR
          p.tracking_number ILIKE $1 OR
          CAST(p.id AS TEXT) ILIKE $1
      `;
        }

        const result = await query(`
      SELECT
        p.id,
        'PCL-' || LPAD(p.id::text, 4, '0') AS "parcelId",
        TO_CHAR(p.received_date, 'YYYY-MM-DD') AS "receivedDate",
        p.sender,
        p.courier,
        p.tracking_number AS "trackingNumber",
        p.received_by AS "receivedBy",
        p.remarks,
        p.created_at AS "createdAt",
        (SELECT COUNT(*) FROM parcel_items i
         WHERE i.parcel_id = p.id) AS "itemCount",
        (SELECT COUNT(*) FROM parcel_documents d
         WHERE d.parcel_id = p.id) AS "documentCount"
      FROM parcels p
      ${where}
      ORDER BY p.received_date DESC, p.id DESC
    `, params);

        res.json(result.rows);
    } catch (e) {
        console.error('Get parcels error:', e);
        res.status(500).json({ message: e.message });
    }
});


// GET /api/parcels/:id
router.get('/:id', async (req, res) => {
    try {
        const id = parseId(req.params.id);

        if (!id) {
            return res.status(400).json({ message: 'Parcel ID invalid hai' });
        }

        const parcelResult = await query(`
      SELECT
        id,
        'PCL-' || LPAD(id::text, 4, '0') AS "parcelId",
        TO_CHAR(received_date, 'YYYY-MM-DD') AS "receivedDate",
        sender,
        courier,
        tracking_number AS "trackingNumber",
        received_by AS "receivedBy",
        remarks,
        created_at AS "createdAt"
      FROM parcels
      WHERE id = $1
    `, [id]);

        if (!parcelResult.rows.length) {
            return res.status(404).json({ message: 'Parcel nahi mila' });
        }

        const boxesResult = await query(`
      SELECT
        b.id,
        b.tracking_label AS "trackingLabel",

        COALESCE(
          (
            SELECT JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', i.id,
                'itemName', i.item_name,
                'partNumber', i.part_number,
                'quantity', i.quantity,
                'description', i.description,
                'images', COALESCE(
                  (
                    SELECT JSON_AGG(img.id ORDER BY img.id)
                    FROM parcel_item_images img
                    WHERE img.parcel_item_id = i.id
                  ),
                  '[]'::json
                )
              )
              ORDER BY i.id
            )
            FROM parcel_items i
            WHERE i.box_id = b.id
          ),
          '[]'::json
        ) AS items,

        COALESCE(
          (
            SELECT JSON_AGG(img.id ORDER BY img.id)
            FROM parcel_box_images img
            WHERE img.box_id = b.id
          ),
          '[]'::json
        ) AS "labelImages"

      FROM parcel_boxes b
      WHERE b.parcel_id = $1
      ORDER BY b.id
    `, [id]);

        const documentsResult = await query(`
      SELECT
        id,
        document_name AS "documentName",
        document_type AS "documentType",
        file_name AS "fileName",
        mime,
        created_at AS "createdAt"
      FROM parcel_documents
      WHERE parcel_id = $1
      ORDER BY id DESC
    `, [id]);

        res.json({
            parcel: parcelResult.rows[0],
            boxes: boxesResult.rows,
            documents: documentsResult.rows,
        });

    } catch (e) {
        console.error('Get parcel details error:', e);
        res.status(500).json({ message: e.message });
    }
});

// POST /api/parcels
router.post('/', requireAdmin, async (req, res) => {
    try {
        const {
            receivedDate,
            sender = '',
            courier = '',
            trackingNumber = '',
            receivedBy = '',
            remarks = '',
            boxes,
            items = [],
        } = req.body;

        // Backward compatibility:
        // Old frontend items ko ek default box mein save karega.
        const parcelBoxes = Array.isArray(boxes)
            ? boxes
            : [{ trackingLabel: '', items }];

        if (!Array.isArray(parcelBoxes) || parcelBoxes.length === 0) {
            return res.status(400).json({
                message: 'Kam se kam ek box add karein',
            });
        }

        for (const box of parcelBoxes) {
            if (!Array.isArray(box.items) || box.items.length === 0) {
                return res.status(400).json({
                    message: 'Har box mein kam se kam ek part hona chahiye',
                });
            }

            for (const item of box.items) {
                if (!String(item.itemName || '').trim()) {
                    return res.status(400).json({
                        message: 'Har item ka naam zaroori hai',
                    });
                }

                const qty = Number(item.quantity);

                if (!Number.isInteger(qty) || qty <= 0) {
                    return res.status(400).json({
                        message: 'Item quantity valid honi chahiye',
                    });
                }
            }
        }

        const result = await withTransaction(async (client) => {
            const parcelResult = await client.query(`
        INSERT INTO parcels
          (received_date, sender, courier, tracking_number, received_by, remarks)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
      `, [
                toDate(receivedDate),
                String(sender).trim(),
                String(courier).trim(),
                String(trackingNumber).trim(),
                String(receivedBy).trim(),
                String(remarks).trim(),
            ]);

            const parcelId = parcelResult.rows[0].id;

            const savedBoxes = [];

            for (const box of parcelBoxes) {
                const boxResult = await client.query(`
          INSERT INTO parcel_boxes
            (parcel_id, tracking_label)
          VALUES ($1, $2)
          RETURNING id
        `, [
                    parcelId,
                    String(box.trackingLabel || '').trim(),
                ]);

                const boxId = boxResult.rows[0].id;
                const savedItems = [];

                for (const item of box.items) {
                    const itemResult = await client.query(`
            INSERT INTO parcel_items
              (parcel_id, box_id, item_name, part_number, quantity, description)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id
          `, [
                        parcelId,
                        boxId,
                        String(item.itemName).trim(),
                        String(item.partNumber || '').trim(),
                        Number(item.quantity),
                        String(item.description || '').trim(),
                    ]);

                    savedItems.push(itemResult.rows[0].id);
                }

                savedBoxes.push({
                    boxId,
                    itemIds: savedItems,
                });
            }

            return { parcelId, savedBoxes };
        });

        res.status(201).json({
            message: 'Parcel successfully save hua',
            id: result.parcelId,
            parcelId: `PCL-${String(result.parcelId).padStart(4, '0')}`,
            boxes: result.savedBoxes,
        });

    } catch (e) {
        console.error('Create parcel error:', e);
        res.status(500).json({ message: e.message });
    }
});


// PUT /api/parcels/:id — Full parcel update
router.put('/:id', requireAdmin, async (req, res) => {
    try {
        const parcelId = parseId(req.params.id);

        if (!parcelId) {
            return res.status(400).json({ message: 'Parcel ID invalid hai' });
        }

        const {
            receivedDate,
            sender = '',
            courier = '',
            trackingNumber = '',
            receivedBy = '',
            remarks = '',
            boxes,
        } = req.body;

        if (!receivedDate) {
            return res.status(400).json({ message: 'Received date zaroori hai' });
        }

        if (!Array.isArray(boxes) || boxes.length === 0) {
            return res.status(400).json({ message: 'Kam se kam ek box zaroori hai' });
        }

        // Validate boxes and parts
        for (const box of boxes) {
            if (!Array.isArray(box.items) || box.items.length === 0) {
                return res.status(400).json({
                    message: 'Har box mein kam se kam ek part hona chahiye',
                });
            }

            for (const item of box.items) {
                if (!String(item.itemName || '').trim()) {
                    return res.status(400).json({
                        message: 'Har item ka naam zaroori hai',
                    });
                }

                const qty = Number(item.quantity);

                if (!Number.isInteger(qty) || qty <= 0) {
                    return res.status(400).json({
                        message: 'Item quantity valid honi chahiye',
                    });
                }
            }
        }

        // Check that supplied IDs are valid and do not repeat
        const submittedBoxIds = [];
        const submittedItemIds = [];

        for (const box of boxes) {
            if (box.id !== undefined && box.id !== null && box.id !== '') {
                const boxId = parseId(box.id);

                if (!boxId || submittedBoxIds.includes(boxId)) {
                    return res.status(400).json({ message: 'Box ID invalid ya duplicate hai' });
                }

                submittedBoxIds.push(boxId);
            }

            for (const item of box.items) {
                if (item.id !== undefined && item.id !== null && item.id !== '') {
                    const itemId = parseId(item.id);

                    if (!itemId || submittedItemIds.includes(itemId)) {
                        return res.status(400).json({ message: 'Part ID invalid ya duplicate hai' });
                    }

                    submittedItemIds.push(itemId);
                }
            }
        }

        const result = await withTransaction(async (client) => {
            const parcelCheck = await client.query(
                'SELECT id FROM parcels WHERE id = $1 FOR UPDATE',
                [parcelId]
            );

            if (!parcelCheck.rowCount) {
                const error = new Error('Parcel nahi mila');
                error.status = 404;
                throw error;
            }

            // Verify all existing box IDs belong to this parcel
            if (submittedBoxIds.length) {
                const checkBoxes = await client.query(
                    `SELECT id FROM parcel_boxes
           WHERE parcel_id = $1 AND id = ANY($2::bigint[])`,
                    [parcelId, submittedBoxIds]
                );

                if (checkBoxes.rowCount !== submittedBoxIds.length) {
                    const error = new Error('Kisi box ka ID is parcel se match nahi karta');
                    error.status = 400;
                    throw error;
                }
            }

            // Verify all existing part IDs belong to this parcel
            if (submittedItemIds.length) {
                const checkItems = await client.query(
                    `SELECT id FROM parcel_items
           WHERE parcel_id = $1 AND id = ANY($2::bigint[])`,
                    [parcelId, submittedItemIds]
                );

                if (checkItems.rowCount !== submittedItemIds.length) {
                    const error = new Error('Kisi part ka ID is parcel se match nahi karta');
                    error.status = 400;
                    throw error;
                }
            }

            // Update parcel header
            await client.query(`
        UPDATE parcels
        SET received_date = $1,
            sender = $2,
            courier = $3,
            tracking_number = $4,
            received_by = $5,
            remarks = $6,
            updated_at = NOW()
        WHERE id = $7
      `, [
                toDate(receivedDate),
                String(sender).trim(),
                String(courier).trim(),
                String(trackingNumber).trim(),
                String(receivedBy).trim(),
                String(remarks).trim(),
                parcelId,
            ]);

            const savedBoxes = [];
            const retainedBoxIds = [];
            const retainedItemIds = [];

            // Create/update boxes and their parts
            for (const box of boxes) {
                let boxId;

                if (box.id) {
                    const updatedBox = await client.query(`
            UPDATE parcel_boxes
            SET tracking_label = $1
            WHERE id = $2 AND parcel_id = $3
            RETURNING id
          `, [
                        String(box.trackingLabel || '').trim(),
                        parseId(box.id),
                        parcelId,
                    ]);

                    boxId = updatedBox.rows[0].id;
                } else {
                    const newBox = await client.query(`
            INSERT INTO parcel_boxes (parcel_id, tracking_label)
            VALUES ($1, $2)
            RETURNING id
          `, [
                        parcelId,
                        String(box.trackingLabel || '').trim(),
                    ]);

                    boxId = newBox.rows[0].id;
                }
                retainedBoxIds.push(Number(boxId));
                const savedItemIds = [];

                for (const item of box.items) {
                    if (item.id) {
                        const updatedItem = await client.query(`
              UPDATE parcel_items
              SET box_id = $1,
                  item_name = $2,
                  part_number = $3,
                  quantity = $4,
                  description = $5
              WHERE id = $6 AND parcel_id = $7
              RETURNING id
            `, [
                            boxId,
                            String(item.itemName).trim(),
                            String(item.partNumber || '').trim(),
                            Number(item.quantity),
                            String(item.description || '').trim(),
                            parseId(item.id),
                            parcelId,
                        ]);

                        savedItemIds.push(updatedItem.rows[0].id);
                        retainedItemIds.push(Number(updatedItem.rows[0].id));
                    } else {
                        const newItem = await client.query(`
              INSERT INTO parcel_items
                (parcel_id, box_id, item_name, part_number, quantity, description)
              VALUES ($1, $2, $3, $4, $5, $6)
              RETURNING id
            `, [
                            parcelId,
                            boxId,
                            String(item.itemName).trim(),
                            String(item.partNumber || '').trim(),
                            Number(item.quantity),
                            String(item.description || '').trim(),
                        ]);

                        savedItemIds.push(newItem.rows[0].id);
                        retainedItemIds.push(Number(newItem.rows[0].id));
                    }
                }

                savedBoxes.push({
                    boxId,
                    itemIds: savedItemIds,
                });
            }

            // Remove parts omitted from the submitted form.
            // Existing parts that were moved to another box are retained.
            // Delete only parts removed from the submitted form
            if (retainedItemIds.length) {
                await client.query(`
    DELETE FROM parcel_items
    WHERE parcel_id = $1
      AND NOT (id = ANY($2::bigint[]))
  `, [parcelId, retainedItemIds]);
            } else {
                await client.query(
                    'DELETE FROM parcel_items WHERE parcel_id = $1',
                    [parcelId]
                );
            }

            // Delete only boxes removed from the submitted form
            if (retainedBoxIds.length) {
                await client.query(`
    DELETE FROM parcel_boxes
    WHERE parcel_id = $1
      AND NOT (id = ANY($2::bigint[]))
  `, [parcelId, retainedBoxIds]);
            } else {
                await client.query(
                    'DELETE FROM parcel_boxes WHERE parcel_id = $1',
                    [parcelId]
                );
            }

            return savedBoxes;
        });

        res.json({
            message: 'Parcel successfully update ho gaya',
            boxes: result,
        });

    } catch (e) {
        console.error('Update parcel error:', e);
        res.status(e.status || 500).json({ message: e.message });
    }
});


// ---------- ADD ITEM TO BOX ----------

// POST /api/parcels/:id/boxes/:boxId/items
router.post('/:id/boxes/:boxId/items', requireAdmin, async (req, res, next) => {
    try {
        const parcelId = parseId(req.params.id);
        const boxId = parseId(req.params.boxId);

        if (!parcelId || !boxId) {
            return res.status(400).json({ message: 'Invalid parcel or box ID' });
        }

        const { itemName, partNumber, quantity, description } = req.body;

        if (!itemName || !String(itemName).trim()) {
            return res.status(400).json({ message: 'Part name is required' });
        }

        const qty = Number(quantity);

        if (!Number.isInteger(qty) || qty <= 0) {
            return res.status(400).json({ message: 'Valid quantity is required' });
        }

        const boxResult = await query(
            `SELECT id FROM parcel_boxes
       WHERE id = $1 AND parcel_id = $2`,
            [boxId, parcelId]
        );

        if (!boxResult.rows.length) {
            return res.status(404).json({ message: 'Box not found in this parcel' });
        }

        const result = await query(
            `INSERT INTO parcel_items
       (parcel_id, box_id, item_name, part_number, quantity, description)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
            [
                parcelId,
                boxId,
                String(itemName).trim(),
                partNumber || null,
                qty,
                description || null,
            ]
        );

        res.status(201).json({
            message: 'Part added successfully',
            itemId: result.rows[0].id,
        });
    } catch (error) {
        next(error);
    }
});


// ---------- LEGACY ADD ITEM ROUTE ----------
// Old frontend compatibility.
// If boxId is provided, item is added to that box.
// Otherwise, a default box is created if needed.

router.post('/:id/items', requireAdmin, async (req, res, next) => {
    try {
        const parcelId = parseId(req.params.id);

        if (!parcelId) {
            return res.status(400).json({ message: 'Invalid parcel ID' });
        }

        const { itemName, partNumber, quantity, description, boxId } = req.body;

        if (!itemName || !String(itemName).trim()) {
            return res.status(400).json({ message: 'Part name is required' });
        }

        const qty = Number(quantity);

        if (!Number.isInteger(qty) || qty <= 0) {
            return res.status(400).json({ message: 'Valid quantity is required' });
        }

        let selectedBoxId = parseId(boxId);

        if (selectedBoxId) {
            const boxResult = await query(
                `SELECT id FROM parcel_boxes
         WHERE id = $1 AND parcel_id = $2`,
                [selectedBoxId, parcelId]
            );

            if (!boxResult.rows.length) {
                return res.status(404).json({ message: 'Box not found in this parcel' });
            }
        } else {
            const existingBox = await query(
                `SELECT id FROM parcel_boxes
         WHERE parcel_id = $1
         ORDER BY id ASC LIMIT 1`,
                [parcelId]
            );

            if (existingBox.rows.length) {
                selectedBoxId = existingBox.rows[0].id;
            } else {
                const newBox = await query(
                    `INSERT INTO parcel_boxes (parcel_id, tracking_label)
           VALUES ($1, $2) RETURNING id`,
                    [parcelId, 'Unassigned Box']
                );

                selectedBoxId = newBox.rows[0].id;
            }
        }

        const result = await query(
            `INSERT INTO parcel_items
       (parcel_id, box_id, item_name, part_number, quantity, description)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
            [
                parcelId,
                selectedBoxId,
                String(itemName).trim(),
                partNumber || null,
                qty,
                description || null,
            ]
        );

        res.status(201).json({
            message: 'Part added successfully',
            itemId: result.rows[0].id,
            boxId: selectedBoxId,
        });
    } catch (error) {
        next(error);
    }
});


// ---------- UPLOAD PART IMAGE ----------

// POST /api/parcels/:id/items/:itemId/images
router.post(
    '/:id/items/:itemId/images',
    requireAdmin,
    rawImage,
    async (req, res, next) => {
        try {
            const parcelId = parseId(req.params.id);
            const itemId = parseId(req.params.itemId);

            if (!parcelId || !itemId) {
                return res.status(400).json({ message: 'Invalid parcel or item ID' });
            }

            if (!req.body || !req.body.length) {
                return res.status(400).json({ message: 'Image is required' });
            }

            const itemResult = await query(
                `SELECT id FROM parcel_items
         WHERE id = $1 AND parcel_id = $2 AND box_id IS NOT NULL`,
                [itemId, parcelId]
            );

            if (!itemResult.rows.length) {
                return res.status(404).json({ message: 'Part not found in this parcel' });
            }

            const mime = req.headers['content-type'];

            if (!IMAGE_TYPES.includes(mime)) {
                return res.status(400).json({ message: 'Unsupported image type' });
            }

            const result = await query(
                `INSERT INTO parcel_item_images (parcel_item_id, mime, data)
         VALUES ($1, $2, $3)
         RETURNING id`,
                [itemId, mime, req.body]
            );

            res.status(201).json({
                message: 'Part image uploaded successfully',
                imageId: result.rows[0].id,
            });
        } catch (error) {
            next(error);
        }
    }
);


// ---------- UPLOAD BOX LABEL IMAGE ----------

// POST /api/parcels/:id/boxes/:boxId/images
router.post(
    '/:id/boxes/:boxId/images',
    requireAdmin,
    rawImage,
    async (req, res, next) => {
        try {
            const parcelId = parseId(req.params.id);
            const boxId = parseId(req.params.boxId);

            if (!parcelId || !boxId) {
                return res.status(400).json({ message: 'Invalid parcel or box ID' });
            }

            if (!req.body || !req.body.length) {
                return res.status(400).json({ message: 'Label image is required' });
            }

            const boxResult = await query(
                `SELECT id FROM parcel_boxes
         WHERE id = $1 AND parcel_id = $2`,
                [boxId, parcelId]
            );

            if (!boxResult.rows.length) {
                return res.status(404).json({ message: 'Box not found in this parcel' });
            }

            const mime = req.headers['content-type'];

            if (!IMAGE_TYPES.includes(mime)) {
                return res.status(400).json({ message: 'Unsupported image type' });
            }

            const result = await query(
                `INSERT INTO parcel_box_images (box_id, mime, data)
         VALUES ($1, $2, $3)
         RETURNING id`,
                [boxId, mime, req.body]
            );

            res.status(201).json({
                message: 'Box label image uploaded successfully',
                imageId: result.rows[0].id,
            });
        } catch (error) {
            next(error);
        }
    }
);


// ---------- GET BOX LABEL IMAGE ----------

// GET /api/parcels/box-images/:imageId
router.get('/box-images/:imageId', async (req, res, next) => {
    try {
        const imageId = parseId(req.params.imageId);

        if (!imageId) {
            return res.status(400).json({ message: 'Invalid image ID' });
        }

        const result = await query(
            `SELECT mime, data FROM parcel_box_images WHERE id = $1`,
            [imageId]
        );

        if (!result.rows.length) {
            return res.status(404).json({ message: 'Image not found' });
        }

        res.setHeader('Content-Type', result.rows[0].mime);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(result.rows[0].data);
    } catch (error) {
        next(error);
    }
});
;

// GET /api/parcels/item-images/:imageId
router.get('/item-images/:imageId', async (req, res) => {
    try {
        const id = parseId(req.params.imageId);
        if (!id) return res.status(400).end();

        const result = await query(
            'SELECT mime, data FROM parcel_item_images WHERE id = $1',
            [id]
        );

        if (!result.rowCount) return res.status(404).end();

        res.set({
            'Content-Type': result.rows[0].mime,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, max-age=3600',
        });

        res.send(result.rows[0].data);
    } catch (e) {
        console.error('Get parcel image error:', e);
        res.status(500).end();
    }
});
// Delete box tracking label image (Admin only)
router.delete('/box-images/:imageId', requireAdmin, async (req, res, next) => {
  try {
    const imageId = parseId(req.params.imageId);

    if (!imageId) {
      return res.status(400).json({ message: 'Invalid image ID' });
    }

    const result = await query(
      'DELETE FROM parcel_box_images WHERE id = $1 RETURNING id',
      [imageId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: 'Box image not found' });
    }

    res.json({ message: 'Box image deleted successfully' });
  } catch (err) {
    next(err);
  }
});

// Delete part image (Admin only)
router.delete('/item-images/:imageId', requireAdmin, async (req, res, next) => {
  try {
    const imageId = parseId(req.params.imageId);

    if (!imageId) {
      return res.status(400).json({ message: 'Invalid image ID' });
    }

    const result = await query(
      'DELETE FROM parcel_item_images WHERE id = $1 RETURNING id',
      [imageId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: 'Part image not found' });
    }

    res.json({ message: 'Part image deleted successfully' });
  } catch (err) {
    next(err);
  }
});
// POST /api/parcels/:id/documents
// Metadata query: documentName, documentType, fileName
router.post('/:id/documents', requireAdmin, rawDocument, async (req, res) => {
    try {
        const parcelId = parseId(req.params.id);

        if (!parcelId) {
            return res.status(400).json({ message: 'Parcel ID invalid hai' });
        }

        if (!Buffer.isBuffer(req.body) || !req.body.length) {
            return res.status(415).json({ message: 'Valid PDF ya document photo upload karein' });
        }

        const documentName = String(req.query.documentName || '').trim();
        const documentType = String(req.query.documentType || '').trim();
        const fileName = String(req.query.fileName || 'document').trim();

        if (!documentName) {
            return res.status(400).json({ message: 'Document name zaroori hai' });
        }

        const mime = String(req.headers['content-type']).split(';')[0].trim();

        const result = await query(`
      INSERT INTO parcel_documents
        (parcel_id, document_name, document_type, file_name, mime, data)
      SELECT $1, $2, $3, $4, $5, $6
      WHERE EXISTS (SELECT 1 FROM parcels WHERE id = $1)
      RETURNING id
    `, [
            parcelId,
            documentName,
            documentType,
            fileName.replace(/[\\/\r\n"]/g, '_').slice(0, 255),
            mime,
            req.body,
        ]);

        if (!result.rowCount) {
            return res.status(404).json({ message: 'Parcel nahi mila' });
        }

        res.status(201).json({ id: result.rows[0].id });
    } catch (e) {
        console.error('Upload parcel document error:', e);
        res.status(500).json({ message: e.message });
    }
});

// GET /api/parcels/documents/:documentId
router.get('/documents/:documentId', async (req, res) => {
    try {
        const id = parseId(req.params.documentId);
        if (!id) return res.status(400).end();

        const result = await query(`
      SELECT file_name, mime, data
      FROM parcel_documents
      WHERE id = $1
    `, [id]);

        if (!result.rowCount) return res.status(404).end();

        const doc = result.rows[0];
        const safeName = doc.file_name.replace(/["\r\n]/g, '_');

        res.set({
            'Content-Type': doc.mime,
            'Content-Disposition': `inline; filename="${safeName}"`,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, no-store',
        });

        res.send(doc.data);
    } catch (e) {
        console.error('Get parcel document error:', e);
        res.status(500).end();
    }
});

// DELETE /api/parcels/documents/:documentId
router.delete('/documents/:documentId', requireAdmin, async (req, res) => {
    try {
        const id = parseId(req.params.documentId);
        if (!id) {
            return res.status(400).json({ message: 'Document ID invalid hai' });
        }

        const result = await query(
            'DELETE FROM parcel_documents WHERE id = $1 RETURNING id',
            [id]
        );

        if (!result.rowCount) {
            return res.status(404).json({ message: 'Document nahi mila' });
        }

        res.json({ deleted: id });
    } catch (e) {
        console.error('Delete parcel document error:', e);
        res.status(500).json({ message: e.message });
    }
});

// DELETE /api/parcels/:id
router.delete('/:id', requireAdmin, async (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) {
            return res.status(400).json({ message: 'Parcel ID invalid hai' });
        }

        const result = await query(
            'DELETE FROM parcels WHERE id = $1 RETURNING id',
            [id]
        );

        if (!result.rowCount) {
            return res.status(404).json({ message: 'Parcel nahi mila' });
        }

        res.json({ deleted: id });
    } catch (e) {
        console.error('Delete parcel error:', e);
        res.status(500).json({ message: e.message });
    }
});

module.exports = router;
