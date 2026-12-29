// const router = require('express').Router();
// const { db } = require('../db');

// // ---------- chhote helpers ----------
// // Transaction ke andar error phenkne ke liye: phenkte hi transaction wapis (rollback) ho jati hai
// class HttpError extends Error {
//   constructor(status, message) { super(message); this.status = status; }
// }
// const sendError = (res, e) =>
//   res.status(e instanceof HttpError ? e.status : 500).json({ message: e.message });

// const L = (ml) => ml / 1000; // ml -> litres
// const clean = (v) => String(v ?? '').trim();
// const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s + 'T00:00:00'));
// const escapeLike = (s) => `%${String(s).replace(/[\\%_]/g, (m) => '\\' + m)}%`;

// // Litres (jaise 2.5) -> ml (2500). Galat ho to null
// const parseQtyMl = (v) => {
//   const q = Number(v);
//   if (!Number.isFinite(q) || q <= 0) return null;
//   const ml = Math.round(q * 1000);
//   return ml >= 1 && ml <= 1e9 ? ml : null;
// };
// const QTY_MSG = 'Quantity litres mein 0 se zyada honi chahiye (jaise 2.5)';

// const today = () => {
//   const d = new Date();
//   const pad = (n) => String(n).padStart(2, '0');
//   return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// };

// // issue mein se ab tak wapis aaya hua oil
// const RETURNED_ML = `(SELECT COALESCE(SUM(r.quantity_ml), 0) FROM oil_returns r WHERE r.issue_id = i.id)`;

// // Ek oil type ka maujooda stock = stock in + wapis aaya - issue hua
// const stockMl = (oilId) =>
//   db.prepare(
//     `SELECT
//        COALESCE((SELECT SUM(quantity_ml) FROM oil_stock_in WHERE oil_id = @id), 0)
//      + COALESCE((SELECT SUM(r.quantity_ml) FROM oil_returns r JOIN oil_issues i ON i.id = r.issue_id WHERE i.oil_id = @id), 0)
//      - COALESCE((SELECT SUM(quantity_ml) FROM oil_issues WHERE oil_id = @id), 0) AS ml`
//   ).get({ id: oilId }).ml;

// // Date filter (from / to) jo kayi list mein use hota hai
// function dateFilter(query, column, where, params) {
//   const { from, to } = query;
//   if (from) { if (!isDate(from)) return 'from date YYYY-MM-DD format mein dein'; where.push(`${column} >= ?`); params.push(from); }
//   if (to) { if (!isDate(to)) return 'to date YYYY-MM-DD format mein dein'; where.push(`${column} <= ?`); params.push(to); }
//   return null;
// }

// function queryIssues(where, params, limit = 1000) {
//   const sql = `
//     SELECT i.id AS id, 'ISS-' || printf('%04d', i.id) AS issueNo, i.date AS date,
//            t.id AS oilId, t.name AS oil, i.category AS category, i.quantity_ml AS quantity_ml,
//            ${RETURNED_ML} AS returned_ml,
//            i.approved_by AS approvedBy, i.issued_for AS issuedFor, i.issued_to AS issuedTo,
//            i.issued_by AS issuedBy, i.note AS note, i.created_at AS createdAt, i.updated_at AS updatedAt
//     FROM oil_issues i JOIN oils t ON t.id = i.oil_id
//     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
//     ORDER BY i.date DESC, i.id DESC LIMIT ${limit}`;
//   return db.prepare(sql).all(...params).map((r) => {
//     const { quantity_ml, returned_ml, ...rest } = r;
//     return {
//       ...rest,
//       quantity: L(quantity_ml),
//       returned: L(returned_ml),
//       netUsed: L(quantity_ml - returned_ml), // issue - wapis = istemal / abhi tak bahar
//       returnable: L(quantity_ml - returned_ml),
//     };
//   });
// }

// // ---------- oil types + stock ----------
// // GET /api/oil/types
// router.get('/types', (req, res) => {
//   try {
//     const rows = db
//       .prepare(
//         `SELECT t.id, t.name,
//                 COALESCE(si.ml, 0) AS received_ml, COALESCE(iss.ml, 0) AS issued_ml, COALESCE(ret.ml, 0) AS returned_ml
//          FROM oils t
//          LEFT JOIN (SELECT oil_id, SUM(quantity_ml) AS ml FROM oil_stock_in GROUP BY oil_id) si ON si.oil_id = t.id
//          LEFT JOIN (SELECT oil_id, SUM(quantity_ml) AS ml FROM oil_issues GROUP BY oil_id) iss ON iss.oil_id = t.id
//          LEFT JOIN (SELECT i.oil_id AS oil_id, SUM(r.quantity_ml) AS ml
//                     FROM oil_returns r JOIN oil_issues i ON i.id = r.issue_id GROUP BY i.oil_id) ret ON ret.oil_id = t.id
//          ORDER BY t.id`
//       )
//       .all();
//     res.json(
//       rows.map((r) => ({
//         id: r.id,
//         name: r.name,
//         received: L(r.received_ml),
//         issued: L(r.issued_ml),
//         returned: L(r.returned_ml),
//         netUsed: L(r.issued_ml - r.returned_ml),
//         stock: L(r.received_ml + r.returned_ml - r.issued_ml),
//       }))
//     );
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // GET /api/oil/suggestions -> naam / crane / category ki purani values (autocomplete ke liye)
// router.get('/suggestions', (req, res) => {
//   try {
//     const list = (sql) =>
//       db.prepare(`SELECT v FROM (${sql}) WHERE v <> '' GROUP BY v COLLATE NOCASE ORDER BY v COLLATE NOCASE`).all().map((r) => r.v);

//     res.json({
//       people: list(`SELECT approved_by AS v FROM oil_issues UNION ALL SELECT issued_to FROM oil_issues
//                     UNION ALL SELECT issued_by FROM oil_issues UNION ALL SELECT received_by FROM oil_returns
//                     UNION ALL SELECT entered_by FROM oil_stock_in`),
//       cranes: list('SELECT issued_for AS v FROM oil_issues'),
//       categories: list('SELECT category AS v FROM oil_issues'),
//       suppliers: list('SELECT supplier AS v FROM oil_stock_in'),
//     });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // ---------- ISSUES ----------
// // GET /api/oil/issues?from=&to=&oilId=&search=&open=1
// router.get('/issues', (req, res) => {
//   try {
//     const { oilId, search, open } = req.query;
//     const where = [];
//     const params = [];

//     const err = dateFilter(req.query, 'i.date', where, params);
//     if (err) return res.status(400).json({ message: err });

//     if (oilId) { where.push('i.oil_id = ?'); params.push(Number(oilId)); }
//     if (search) {
//       const like = escapeLike(search);
//       where.push(`(i.issued_for LIKE ? ESCAPE '\\' OR i.issued_to LIKE ? ESCAPE '\\' OR i.issued_by LIKE ? ESCAPE '\\'
//                    OR i.approved_by LIKE ? ESCAPE '\\' OR i.category LIKE ? ESCAPE '\\'
//                    OR ('ISS-' || printf('%04d', i.id)) LIKE ? ESCAPE '\\')`);
//       params.push(like, like, like, like, like, like);
//     }
//     if (open === '1') where.push(`i.quantity_ml > ${RETURNED_ML}`); // jin mein se abhi oil wapis ho sakta hai
//     if (req.query.pending === '1') where.push(`i.issued_for = ''`); // jin mein crane abhi batana baaki hai

//     res.json(queryIssues(where, params));
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // POST /api/oil/issues
// router.post('/issues', (req, res) => {
//   try {
//     const b = req.body;
//     const ml = parseQtyMl(b.quantity);
//     const approvedBy = clean(b.approvedBy);
//     const issuedFor = clean(b.issuedFor);
//     const issuedTo = clean(b.issuedTo);
//     const issuedBy = clean(b.issuedBy);

//     if (!ml) return res.status(400).json({ message: QTY_MSG });
//     // Issued For (crane) optional hai: kayi baar crane baad mein pata chalta hai, tab update kar sakte hain
//     if (!approvedBy || !issuedTo || !issuedBy) {
//       return res.status(400).json({ message: 'Approved By, Issued To aur Issued By zaroori hain' });
//     }
//     if (b.date && !isDate(b.date)) return res.status(400).json({ message: 'Date sahi nahi hai' });

//     const oil = db.prepare('SELECT id, name FROM oils WHERE id = ?').get(Number(b.oilId));
//     if (!oil) return res.status(400).json({ message: 'Oil chunein' });

//     const run = db.transaction(() => {
//       const stock = stockMl(oil.id);
//       if (ml > stock) {
//         return {
//           status: 400,
//           message: `${oil.name} ka stock kam hai. Available: ${L(stock)} L, maangi gayi: ${L(ml)} L. Pehle "Receive Stock" mein stock add karein.`,
//         };
//       }
//       const id = db
//         .prepare(
//           `INSERT INTO oil_issues (oil_id, category, quantity_ml, date, approved_by, issued_for, issued_to, issued_by, note)
//            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
//         )
//         .run(oil.id, clean(b.category), ml, b.date || today(), approvedBy, issuedFor, issuedTo, issuedBy, clean(b.note))
//         .lastInsertRowid;
//       return { id: Number(id), stockAfter: stock - ml };
//     });

//     const r = run();
//     if (r.status) return res.status(r.status).json({ message: r.message });
//     res.status(201).json({ issue: queryIssues(['i.id = ?'], [r.id])[0], stockAfter: L(r.stockAfter) });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // DELETE /api/oil/issues/5  (us issue ke returns bhi delete ho jate hain)
// router.delete('/issues/:id', (req, res) => {
//   try {
//     const id = Number(req.params.id);
//     const run = db.transaction(() => {
//       if (!db.prepare('SELECT id FROM oil_issues WHERE id = ?').get(id)) return null;
//       const delLog = db.prepare('DELETE FROM oil_edit_log WHERE record_type = ? AND record_id = ?');
//       db.prepare('SELECT id FROM oil_returns WHERE issue_id = ?').all(id).forEach((r) => delLog.run('return', r.id));
//       delLog.run('issue', id);
//       const returns = db.prepare('DELETE FROM oil_returns WHERE issue_id = ?').run(id).changes;
//       db.prepare('DELETE FROM oil_issues WHERE id = ?').run(id);
//       return { returnsDeleted: returns };
//     });
//     const r = run();
//     if (!r) return res.status(404).json({ message: 'Issue nahi mila' });
//     res.json({ deleted: id, ...r });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // ---------- RETURNS ----------
// // GET /api/oil/returns?from=&to=
// router.get('/returns', (req, res) => {
//   try {
//     const where = [];
//     const params = [];
//     const err = dateFilter(req.query, 'r.date', where, params);
//     if (err) return res.status(400).json({ message: err });

//     const rows = db
//       .prepare(
//         `SELECT r.id AS id, 'RET-' || printf('%04d', r.id) AS returnNo, r.date AS date, r.quantity_ml AS quantity_ml,
//                 r.received_by AS receivedBy, r.note AS note, r.created_at AS createdAt, r.updated_at AS updatedAt,
//                 i.id AS issueId, 'ISS-' || printf('%04d', i.id) AS issueNo, i.date AS issueDate,
//                 t.name AS oil, i.category AS category, i.issued_for AS issuedFor, i.issued_to AS issuedTo
//          FROM oil_returns r JOIN oil_issues i ON i.id = r.issue_id JOIN oils t ON t.id = i.oil_id
//          ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
//          ORDER BY r.date DESC, r.id DESC LIMIT 1000`
//       )
//       .all(...params);
//     res.json(rows.map(({ quantity_ml, ...rest }) => ({ ...rest, quantity: L(quantity_ml) })));
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // POST /api/oil/returns  { issueId, quantity, date, receivedBy, note }
// router.post('/returns', (req, res) => {
//   try {
//     const b = req.body;
//     const ml = parseQtyMl(b.quantity);
//     const receivedBy = clean(b.receivedBy);

//     if (!ml) return res.status(400).json({ message: QTY_MSG });
//     if (!receivedBy) return res.status(400).json({ message: 'Received By (kis ne wapis liya) zaroori hai' });
//     if (b.date && !isDate(b.date)) return res.status(400).json({ message: 'Date sahi nahi hai' });

//     const issueId = Number(b.issueId);
//     const run = db.transaction(() => {
//       const issue = db.prepare('SELECT id, date, quantity_ml FROM oil_issues WHERE id = ?').get(issueId);
//       if (!issue) return { status: 404, message: 'Issue nahi mila' };

//       const date = b.date || today();
//       if (date < issue.date) {
//         return { status: 400, message: 'Return ki date issue ki date se pehle nahi ho sakti' };
//       }

//       const returned = db.prepare('SELECT COALESCE(SUM(quantity_ml), 0) AS ml FROM oil_returns WHERE issue_id = ?').get(issueId).ml;
//       const returnable = issue.quantity_ml - returned;
//       if (ml > returnable) {
//         const no = `ISS-${String(issueId).padStart(4, '0')}`;
//         return {
//           status: 400,
//           message:
//             returnable === 0
//               ? `${no} ka poora oil (${L(issue.quantity_ml)} L) pehle hi wapis ho chuka hai`
//               : `${no} mein se sirf ${L(returnable)} L wapis liya ja sakta hai (issue: ${L(issue.quantity_ml)} L, pehle wapis: ${L(returned)} L)`,
//         };
//       }
//       const id = db
//         .prepare('INSERT INTO oil_returns (issue_id, quantity_ml, date, received_by, note) VALUES (?, ?, ?, ?, ?)')
//         .run(issueId, ml, date, receivedBy, clean(b.note)).lastInsertRowid;
//       return { id: Number(id) };
//     });

//     const r = run();
//     if (r.status) return res.status(r.status).json({ message: r.message });
//     res.status(201).json({ id: r.id, issue: queryIssues(['i.id = ?'], [issueId])[0] });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // DELETE /api/oil/returns/3  (stock minus ho jaye to roka jata hai)
// router.delete('/returns/:id', (req, res) => {
//   try {
//     const id = Number(req.params.id);
//     const run = db.transaction(() => {
//       const ret = db
//         .prepare('SELECT r.id, r.quantity_ml, i.oil_id FROM oil_returns r JOIN oil_issues i ON i.id = r.issue_id WHERE r.id = ?')
//         .get(id);
//       if (!ret) return { status: 404, message: 'Return nahi mila' };
//       if (stockMl(ret.oil_id) - ret.quantity_ml < 0) {
//         return { status: 400, message: 'Ye return delete karne se stock minus ho jayega (wo oil pehle hi issue ho chuka hai)' };
//       }
//       db.prepare('DELETE FROM oil_returns WHERE id = ?').run(id);
//       db.prepare('DELETE FROM oil_edit_log WHERE record_type = ? AND record_id = ?').run('return', id);
//       return { ok: true };
//     });
//     const r = run();
//     if (r.status) return res.status(r.status).json({ message: r.message });
//     res.json({ deleted: id });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // ---------- STOCK IN (oil receive) ----------
// // GET /api/oil/stock-in?from=&to=
// router.get('/stock-in', (req, res) => {
//   try {
//     const where = [];
//     const params = [];
//     const err = dateFilter(req.query, 's.date', where, params);
//     if (err) return res.status(400).json({ message: err });

//     const rows = db
//       .prepare(
//         `SELECT s.id AS id, s.date AS date, t.id AS oilId, t.name AS oil, s.quantity_ml AS quantity_ml,
//                 s.entered_by AS receivedBy, s.supplier AS supplier, s.note AS note, s.created_at AS createdAt, s.updated_at AS updatedAt
//          FROM oil_stock_in s JOIN oils t ON t.id = s.oil_id
//          ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
//          ORDER BY s.date DESC, s.id DESC LIMIT 1000`
//       )
//       .all(...params);
//     res.json(rows.map(({ quantity_ml, ...rest }) => ({ ...rest, quantity: L(quantity_ml) })));
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // POST /api/oil/stock-in  { oilId, quantity, date, receivedBy, supplier, note }
// router.post('/stock-in', (req, res) => {
//   try {
//     const b = req.body;
//     const ml = parseQtyMl(b.quantity);
//     const receivedBy = clean(b.receivedBy);

//     if (!ml) return res.status(400).json({ message: QTY_MSG });
//     if (!receivedBy) return res.status(400).json({ message: 'Received By zaroori hai' });
//     if (b.date && !isDate(b.date)) return res.status(400).json({ message: 'Date sahi nahi hai' });

//     const oil = db.prepare('SELECT id, name FROM oils WHERE id = ?').get(Number(b.oilId));
//     if (!oil) return res.status(400).json({ message: 'Oil chunein' });

//     const id = db
//       .prepare('INSERT INTO oil_stock_in (oil_id, quantity_ml, date, entered_by, supplier, note) VALUES (?, ?, ?, ?, ?, ?)')
//       .run(oil.id, ml, b.date || today(), receivedBy, clean(b.supplier), clean(b.note)).lastInsertRowid;

//     res.status(201).json({ id: Number(id), oil: oil.name, stock: L(stockMl(oil.id)) });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // DELETE /api/oil/stock-in/2  (stock minus ho jaye to roka jata hai)
// router.delete('/stock-in/:id', (req, res) => {
//   try {
//     const id = Number(req.params.id);
//     const run = db.transaction(() => {
//       const row = db.prepare('SELECT id, oil_id, quantity_ml FROM oil_stock_in WHERE id = ?').get(id);
//       if (!row) return { status: 404, message: 'Entry nahi mili' };
//       if (stockMl(row.oil_id) - row.quantity_ml < 0) {
//         return { status: 400, message: 'Ye entry delete karne se stock minus ho jayega (is stock mein se oil issue ho chuka hai)' };
//       }
//       db.prepare('DELETE FROM oil_stock_in WHERE id = ?').run(id);
//       db.prepare('DELETE FROM oil_edit_log WHERE record_type = ? AND record_id = ?').run('stockin', id);
//       return { ok: true };
//     });
//     const r = run();
//     if (r.status) return res.status(r.status).json({ message: r.message });
//     res.json({ deleted: id });
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // ---------- REPORT: crane ke hisaab se ----------
// // GET /api/oil/by-crane?from=&to=&oilId=
// // Net used = issue - wapis. Date filter issue ki date par lagta hai.
// router.get('/by-crane', (req, res) => {
//   try {
//     const where = [];
//     const params = [];
//     const err = dateFilter(req.query, 'i.date', where, params);
//     if (err) return res.status(400).json({ message: err });
//     if (req.query.oilId) { where.push('i.oil_id = ?'); params.push(Number(req.query.oilId)); }

//     const rows = db
//       .prepare(
//         `SELECT crane, oilId, oil, SUM(q) AS issued_ml, SUM(r) AS returned_ml
//          FROM (
//            SELECT i.issued_for AS crane, t.id AS oilId, t.name AS oil, i.quantity_ml AS q, ${RETURNED_ML} AS r
//            FROM oil_issues i JOIN oils t ON t.id = i.oil_id
//            ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
//          )
//          GROUP BY crane COLLATE NOCASE, oilId
//          ORDER BY crane COLLATE NOCASE, oilId`
//       )
//       .all(...params);

//     res.json(
//       rows.map((r) => ({
//         crane: r.crane,
//         oilId: r.oilId,
//         oil: r.oil,
//         issued: L(r.issued_ml),
//         returned: L(r.returned_ml),
//         netUsed: L(r.issued_ml - r.returned_ml),
//       }))
//     );
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// // ---------- UPDATE (edit) ----------
// // Sirf wahi fields bhejein jo badalni hain; baaki jaisi hain waisi rehti hain.
// // Har edit ke baad stock minus nahi hona chahiye, warna poora edit wapis (rollback) ho jata hai.

// const oilName = (id) => (db.prepare('SELECT name FROM oils WHERE id = ?').get(id) || {}).name || '';

// // [label, purani value, nayi value] ki list se sirf badli hui cheezein nikalna
// function diff(pairs) {
//   const out = {};
//   for (const [label, a, b] of pairs) if (String(a) !== String(b)) out[label] = [a, b];
//   return out;
// }

// function logChange(type, id, changes) {
//   db.prepare('INSERT INTO oil_edit_log (record_type, record_id, changes) VALUES (?, ?, ?)').run(type, id, JSON.stringify(changes));
// }

// // Edit ke baad kisi bhi oil ka stock minus ho gaya to rollback
// function assertStockOk(oilIds) {
//   for (const oid of new Set(oilIds)) {
//     const st = stockMl(oid);
//     if (st < 0) {
//       throw new HttpError(400, `Is badlav se ${oilName(oid)} ka stock ${L(st)} L (minus) ho jayega. Pehle "Receive Stock" mein stock add karein, ya quantity kam karein.`);
//     }
//   }
// }

// // PUT /api/oil/issues/5   (kuch bhi: date, oilId, category, quantity, approvedBy, issuedFor, issuedTo, issuedBy, note)
// router.put('/issues/:id', (req, res) => {
//   try {
//     const id = Number(req.params.id);
//     const b = req.body || {};
//     const run = db.transaction(() => {
//       const cur = db.prepare('SELECT * FROM oil_issues WHERE id = ?').get(id);
//       if (!cur) throw new HttpError(404, 'Issue nahi mila');

//       const pick = (key, curVal) => (b[key] === undefined ? curVal : clean(b[key]));
//       const next = {
//         date: pick('date', cur.date),
//         oil_id: b.oilId === undefined ? cur.oil_id : Number(b.oilId),
//         category: pick('category', cur.category),
//         quantity_ml: b.quantity === undefined ? cur.quantity_ml : parseQtyMl(b.quantity),
//         approved_by: pick('approvedBy', cur.approved_by),
//         issued_for: pick('issuedFor', cur.issued_for),
//         issued_to: pick('issuedTo', cur.issued_to),
//         issued_by: pick('issuedBy', cur.issued_by),
//         note: pick('note', cur.note),
//       };

//       if (!db.prepare('SELECT id FROM oils WHERE id = ?').get(next.oil_id)) throw new HttpError(400, 'Oil chunein');
//       if (!next.quantity_ml) throw new HttpError(400, QTY_MSG);
//       if (!isDate(next.date)) throw new HttpError(400, 'Date sahi nahi hai');
//       if (!next.approved_by || !next.issued_to || !next.issued_by) {
//         throw new HttpError(400, 'Approved By, Issued To aur Issued By khali nahi ho sakte');
//       }

//       const ret = db.prepare('SELECT COALESCE(SUM(quantity_ml), 0) AS ml, MIN(date) AS firstDate FROM oil_returns WHERE issue_id = ?').get(id);
//       if (next.quantity_ml < ret.ml) {
//         throw new HttpError(400, `Is issue mein se ${L(ret.ml)} L pehle hi wapis aa chuka hai, quantity us se kam nahi ho sakti`);
//       }
//       if (ret.firstDate && next.date > ret.firstDate) {
//         throw new HttpError(400, `Issue ki date pehle return (${ret.firstDate}) ke baad ki nahi ho sakti`);
//       }

//       const changes = diff([
//         ['Date', cur.date, next.date],
//         ['Oil', oilName(cur.oil_id), oilName(next.oil_id)],
//         ['Category', cur.category, next.category],
//         ['Quantity (L)', L(cur.quantity_ml), L(next.quantity_ml)],
//         ['Approved By', cur.approved_by, next.approved_by],
//         ['Issued For', cur.issued_for, next.issued_for],
//         ['Issued To', cur.issued_to, next.issued_to],
//         ['Issued By', cur.issued_by, next.issued_by],
//         ['Note', cur.note, next.note],
//       ]);
//       if (!Object.keys(changes).length) return { changed: false };

//       db.prepare(
//         `UPDATE oil_issues SET date = ?, oil_id = ?, category = ?, quantity_ml = ?, approved_by = ?,
//                 issued_for = ?, issued_to = ?, issued_by = ?, note = ?, updated_at = datetime('now')
//          WHERE id = ?`
//       ).run(next.date, next.oil_id, next.category, next.quantity_ml, next.approved_by,
//             next.issued_for, next.issued_to, next.issued_by, next.note, id);

//       assertStockOk([cur.oil_id, next.oil_id]);
//       logChange('issue', id, changes);
//       return { changed: true };
//     });

//     const r = run();
//     res.json({ issue: queryIssues(['i.id = ?'], [id])[0], changed: r.changed });
//   } catch (e) {
//     sendError(res, e);
//   }
// });

// // PUT /api/oil/returns/3   (date, quantity, receivedBy, note)
// router.put('/returns/:id', (req, res) => {
//   try {
//     const id = Number(req.params.id);
//     const b = req.body || {};
//     const run = db.transaction(() => {
//       const cur = db
//         .prepare(
//           `SELECT r.*, i.quantity_ml AS issue_ml, i.date AS issue_date, i.oil_id AS oil_id,
//                   'ISS-' || printf('%04d', i.id) AS issueNo
//            FROM oil_returns r JOIN oil_issues i ON i.id = r.issue_id WHERE r.id = ?`
//         )
//         .get(id);
//       if (!cur) throw new HttpError(404, 'Return nahi mila');

//       const next = {
//         date: b.date === undefined ? cur.date : clean(b.date),
//         quantity_ml: b.quantity === undefined ? cur.quantity_ml : parseQtyMl(b.quantity),
//         received_by: b.receivedBy === undefined ? cur.received_by : clean(b.receivedBy),
//         note: b.note === undefined ? cur.note : clean(b.note),
//       };

//       if (!next.quantity_ml) throw new HttpError(400, QTY_MSG);
//       if (!next.received_by) throw new HttpError(400, 'Received By zaroori hai');
//       if (!isDate(next.date)) throw new HttpError(400, 'Date sahi nahi hai');
//       if (next.date < cur.issue_date) throw new HttpError(400, 'Return ki date issue ki date se pehle nahi ho sakti');

//       const others = db.prepare('SELECT COALESCE(SUM(quantity_ml), 0) AS ml FROM oil_returns WHERE issue_id = ? AND id <> ?').get(cur.issue_id, id).ml;
//       const maxMl = cur.issue_ml - others;
//       if (next.quantity_ml > maxMl) {
//         throw new HttpError(400, `${cur.issueNo} mein se is return ki quantity zyada se zyada ${L(maxMl)} L ho sakti hai`);
//       }

//       const changes = diff([
//         ['Date', cur.date, next.date],
//         ['Quantity (L)', L(cur.quantity_ml), L(next.quantity_ml)],
//         ['Received By', cur.received_by, next.received_by],
//         ['Note', cur.note, next.note],
//       ]);
//       if (!Object.keys(changes).length) return { changed: false };

//       db.prepare(`UPDATE oil_returns SET date = ?, quantity_ml = ?, received_by = ?, note = ?, updated_at = datetime('now') WHERE id = ?`)
//         .run(next.date, next.quantity_ml, next.received_by, next.note, id);

//       assertStockOk([cur.oil_id]);
//       logChange('return', id, changes);
//       return { changed: true };
//     });
//     res.json({ id, ...run() });
//   } catch (e) {
//     sendError(res, e);
//   }
// });

// // PUT /api/oil/stock-in/2   (date, oilId, quantity, receivedBy, supplier, note)
// router.put('/stock-in/:id', (req, res) => {
//   try {
//     const id = Number(req.params.id);
//     const b = req.body || {};
//     const run = db.transaction(() => {
//       const cur = db.prepare('SELECT * FROM oil_stock_in WHERE id = ?').get(id);
//       if (!cur) throw new HttpError(404, 'Entry nahi mili');

//       const pick = (key, curVal) => (b[key] === undefined ? curVal : clean(b[key]));
//       const next = {
//         date: pick('date', cur.date),
//         oil_id: b.oilId === undefined ? cur.oil_id : Number(b.oilId),
//         quantity_ml: b.quantity === undefined ? cur.quantity_ml : parseQtyMl(b.quantity),
//         entered_by: pick('receivedBy', cur.entered_by),
//         supplier: pick('supplier', cur.supplier),
//         note: pick('note', cur.note),
//       };

//       if (!db.prepare('SELECT id FROM oils WHERE id = ?').get(next.oil_id)) throw new HttpError(400, 'Oil chunein');
//       if (!next.quantity_ml) throw new HttpError(400, QTY_MSG);
//       if (!next.entered_by) throw new HttpError(400, 'Received By zaroori hai');
//       if (!isDate(next.date)) throw new HttpError(400, 'Date sahi nahi hai');

//       const changes = diff([
//         ['Date', cur.date, next.date],
//         ['Oil', oilName(cur.oil_id), oilName(next.oil_id)],
//         ['Quantity (L)', L(cur.quantity_ml), L(next.quantity_ml)],
//         ['Received By', cur.entered_by, next.entered_by],
//         ['Supplier', cur.supplier, next.supplier],
//         ['Note', cur.note, next.note],
//       ]);
//       if (!Object.keys(changes).length) return { changed: false };

//       db.prepare(
//         `UPDATE oil_stock_in SET date = ?, oil_id = ?, quantity_ml = ?, entered_by = ?, supplier = ?, note = ?,
//                 updated_at = datetime('now') WHERE id = ?`
//       ).run(next.date, next.oil_id, next.quantity_ml, next.entered_by, next.supplier, next.note, id);

//       assertStockOk([cur.oil_id, next.oil_id]);
//       logChange('stockin', id, changes);
//       return { changed: true };
//     });
//     res.json({ id, ...run() });
//   } catch (e) {
//     sendError(res, e);
//   }
// });

// // GET /api/oil/log?type=issue|return|stockin&id=5  -> is entry mein kab kya badla
// router.get('/log', (req, res) => {
//   try {
//     const { type, id } = req.query;
//     if (!['issue', 'return', 'stockin'].includes(type)) return res.status(400).json({ message: 'type galat hai' });
//     const rows = db
//       .prepare('SELECT id, changes, changed_at AS changedAt FROM oil_edit_log WHERE record_type = ? AND record_id = ? ORDER BY id DESC LIMIT 20')
//       .all(type, Number(id));
//     res.json(rows.map((r) => ({ id: r.id, changedAt: r.changedAt, changes: JSON.parse(r.changes) })));
//   } catch (e) {
//     res.status(500).json({ message: e.message });
//   }
// });

// module.exports = router;



const router = require('express').Router();
const { query, withTransaction } = require('../db.pg');
const { requireAdmin } = require('../middleware/auth');

// ---------- HELPERS ----------

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const sendError = (res, e) => {
  console.error('Oil route error:', e);
  res.status(e instanceof HttpError ? e.status : 500).json({
    message: e.message,
  });
};

const L = (ml) => Number(ml || 0) / 1000;
const clean = (v) => String(v ?? '').trim();

const isDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};

const escapeLike = (s) =>
  `%${String(s).replace(/[\\%_]/g, (m) => '\\' + m)}%`;

const parseQtyMl = (v) => {
  const q = Number(v);
  if (!Number.isFinite(q) || q <= 0) return null;
  const ml = Math.round(q * 1000);
  return ml >= 1 && ml <= 1e9 ? ml : null;
};

const QTY_MSG =
  'Quantity litres mein 0 se zyada honi chahiye (jaise 2.5)';

const today = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const RETURNED_ML = `
  (SELECT COALESCE(SUM(r.quantity_ml), 0)
   FROM oil_returns r
   WHERE r.issue_id = i.id)
`;

// PostgreSQL query executor: normal pool ya transaction client
const stockMl = async (executor, oilId) => {
  const result = await executor.query(
    `SELECT
       COALESCE(
         (SELECT SUM(quantity_ml)
          FROM oil_stock_in WHERE oil_id = $1), 0
       )
       +
       COALESCE(
         (SELECT SUM(r.quantity_ml)
          FROM oil_returns r
          JOIN oil_issues i ON i.id = r.issue_id
          WHERE i.oil_id = $1), 0
       )
       -
       COALESCE(
         (SELECT SUM(quantity_ml)
          FROM oil_issues WHERE oil_id = $1), 0
       ) AS ml`,
    [oilId]
  );

  return Number(result.rows[0].ml);
};

function dateFilter(reqQuery, column, where, params) {
  const { from, to } = reqQuery;

  if (from) {
    if (!isDate(from)) return 'from date YYYY-MM-DD format mein dein';
    params.push(from);
    where.push(`${column} >= $${params.length}`);
  }

  if (to) {
    if (!isDate(to)) return 'to date YYYY-MM-DD format mein dein';
    params.push(to);
    where.push(`${column} <= $${params.length}`);
  }

  return null;
}

// ---------- ISSUE LIST HELPER ----------

async function queryIssues(where = [], params = [], limit = 1000, executor = { query }) {
  const sql = `
    SELECT
      i.id AS id,
      'ISS-' || LPAD(i.id::text, 4, '0') AS "issueNo",
      i.date AS date,
      t.id AS "oilId",
      t.name AS oil,
      i.category AS category,
      i.quantity_ml AS quantity_ml,
      ${RETURNED_ML} AS returned_ml,
      i.approved_by AS "approvedBy",
      i.issued_for AS "issuedFor",
      i.issued_to AS "issuedTo",
      i.issued_by AS "issuedBy",
      i.note AS note,
      i.created_at AS "createdAt",
      i.updated_at AS "updatedAt"
    FROM oil_issues i
    JOIN oils t ON t.id = i.oil_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY i.date DESC, i.id DESC
    LIMIT ${limit}
  `;

  const result = await executor.query(sql, params);

  return result.rows.map((r) => {
    const { quantity_ml, returned_ml, ...rest } = r;
    const quantity = Number(quantity_ml);
    const returned = Number(returned_ml);

    return {
      ...rest,
      quantity: L(quantity),
      returned: L(returned),
      netUsed: L(quantity - returned),
      returnable: L(quantity - returned),
    };
  });
}

// ---------- OIL TYPES + STOCK ----------

// GET /api/oil/types
router.get('/types', async (req, res) => {
  try {
    const result = await query(`
      SELECT
        t.id,
        t.name,
        COALESCE(si.ml, 0) AS received_ml,
        COALESCE(iss.ml, 0) AS issued_ml,
        COALESCE(ret.ml, 0) AS returned_ml
      FROM oils t
      LEFT JOIN (
        SELECT oil_id, SUM(quantity_ml) AS ml
        FROM oil_stock_in
        GROUP BY oil_id
      ) si ON si.oil_id = t.id
      LEFT JOIN (
        SELECT oil_id, SUM(quantity_ml) AS ml
        FROM oil_issues
        GROUP BY oil_id
      ) iss ON iss.oil_id = t.id
      LEFT JOIN (
        SELECT i.oil_id, SUM(r.quantity_ml) AS ml
        FROM oil_returns r
        JOIN oil_issues i ON i.id = r.issue_id
        GROUP BY i.oil_id
      ) ret ON ret.oil_id = t.id
      ORDER BY t.id
    `);

    res.json(result.rows.map((r) => {
      const received = Number(r.received_ml);
      const issued = Number(r.issued_ml);
      const returned = Number(r.returned_ml);

      return {
        id: r.id,
        name: r.name,
        received: L(received),
        issued: L(issued),
        returned: L(returned),
        netUsed: L(issued - returned),
        stock: L(received + returned - issued),
      };
    }));
  } catch (e) {
    sendError(res, e);
  }
});

// ---------- SUGGESTIONS ----------

// GET /api/oil/suggestions
router.get('/suggestions', async (req, res) => {
  try {
    const getList = async (sql) => {
      const result = await query(`
        SELECT DISTINCT v
        FROM (${sql}) AS values_list
        WHERE v IS NOT NULL AND v <> ''
        ORDER BY v
      `);

      return result.rows.map((r) => r.v);
    };

    const [people, cranes, categories, suppliers] = await Promise.all([
      getList(`
        SELECT approved_by AS v FROM oil_issues
        UNION ALL SELECT issued_to FROM oil_issues
        UNION ALL SELECT issued_by FROM oil_issues
        UNION ALL SELECT received_by FROM oil_returns
        UNION ALL SELECT entered_by FROM oil_stock_in
      `),
      getList('SELECT issued_for AS v FROM oil_issues'),
      getList('SELECT category AS v FROM oil_issues'),
      getList('SELECT supplier AS v FROM oil_stock_in'),
    ]);

    res.json({ people, cranes, categories, suppliers });
  } catch (e) {
    sendError(res, e);
  }
});

// ---------- ISSUES ----------

// GET /api/oil/issues?from=&to=&oilId=&search=&open=1
router.get('/issues', async (req, res) => {
  try {
    const { oilId, search, open } = req.query;
    const where = [];
    const params = [];

    const err = dateFilter(req.query, 'i.date', where, params);
    if (err) return res.status(400).json({ message: err });

    if (oilId) {
      params.push(Number(oilId));
      where.push(`i.oil_id = $${params.length}`);
    }

    if (search) {
      const like = escapeLike(search);
      const conditions = [
        'i.issued_for',
        'i.issued_to',
        'i.issued_by',
        'i.approved_by',
        'i.category',
      ].map((field) => {
        params.push(like);
        return `${field} ILIKE $${params.length} ESCAPE E'\\\\'`;
      });

      params.push(like);
      conditions.push(
        `'ISS-' || LPAD(i.id::text, 4, '0') ILIKE $${params.length} ESCAPE E'\\\\'`
      );

      where.push(`(${conditions.join(' OR ')})`);
    }

    if (open === '1') {
      where.push(`i.quantity_ml > ${RETURNED_ML}`);
    }

    if (req.query.pending === '1') {
      where.push(`i.issued_for = ''`);
    }

    res.json(await queryIssues(where, params));
  } catch (e) {
    sendError(res, e);
  }
});

// POST /api/oil/issues
router.post('/issues', requireAdmin, async (req, res) => {
  try {
    const b = req.body;
    const ml = parseQtyMl(b.quantity);

    const approvedBy = clean(b.approvedBy);
    const issuedFor = clean(b.issuedFor);
    const issuedTo = clean(b.issuedTo);
    const issuedBy = clean(b.issuedBy);

    if (!ml) return res.status(400).json({ message: QTY_MSG });

    if (!approvedBy || !issuedTo || !issuedBy) {
      return res.status(400).json({
        message: 'Approved By, Issued To aur Issued By zaroori hain',
      });
    }

    if (b.date && !isDate(b.date)) {
      return res.status(400).json({ message: 'Date sahi nahi hai' });
    }

    const oilId = Number(b.oilId);

    const result = await withTransaction(async (client) => {
      const oilResult = await client.query(
        'SELECT id, name FROM oils WHERE id = $1',
        [oilId]
      );

      const oil = oilResult.rows[0];
      if (!oil) throw new HttpError(400, 'Oil chunein');

      const stock = await stockMl(client, oil.id);

      if (ml > stock) {
        throw new HttpError(
          400,
          `${oil.name} ka stock kam hai. Available: ${L(stock)} L, maangi gayi: ${L(ml)} L. Pehle "Receive Stock" mein stock add karein.`
        );
      }

      const inserted = await client.query(
        `INSERT INTO oil_issues
          (oil_id, category, quantity_ml, date, approved_by,
           issued_for, issued_to, issued_by, note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         RETURNING id`,
        [
          oil.id,
          clean(b.category),
          ml,
          b.date || today(),
          approvedBy,
          issuedFor,
          issuedTo,
          issuedBy,
          clean(b.note),
        ]
      );

      return {
        id: Number(inserted.rows[0].id),
        stockAfter: stock - ml,
      };
    });

    const issues = await queryIssues(['i.id = $1'], [result.id]);

    res.status(201).json({
      issue: issues[0],
      stockAfter: L(result.stockAfter),
    });
  } catch (e) {
    sendError(res, e);
  }
});

// DELETE /api/oil/issues/:id
router.delete('/issues/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Issue ID sahi nahi hai');
    }

    const result = await withTransaction(async (client) => {
      const exists = await client.query(
        'SELECT id FROM oil_issues WHERE id = $1',
        [id]
      );

      if (!exists.rowCount) return null;

      const returns = await client.query(
        'SELECT id FROM oil_returns WHERE issue_id = $1',
        [id]
      );

      for (const r of returns.rows) {
        await client.query(
          `DELETE FROM oil_edit_log
           WHERE record_type = 'return' AND record_id = $1`,
          [r.id]
        );
      }

      await client.query(
        `DELETE FROM oil_edit_log
         WHERE record_type = 'issue' AND record_id = $1`,
        [id]
      );

      const deletedReturns = await client.query(
        'DELETE FROM oil_returns WHERE issue_id = $1',
        [id]
      );

      await client.query(
        'DELETE FROM oil_issues WHERE id = $1',
        [id]
      );

      return { returnsDeleted: deletedReturns.rowCount };
    });

    if (!result) {
      return res.status(404).json({ message: 'Issue nahi mila' });
    }

    res.json({ deleted: id, ...result });
  } catch (e) {
    sendError(res, e);
  }
});

// ---------- RETURNS ----------

// GET /api/oil/returns
router.get('/returns', async (req, res) => {
  try {
    const where = [];
    const params = [];

    const err = dateFilter(req.query, 'r.date', where, params);
    if (err) return res.status(400).json({ message: err });

    const result = await query(
      `SELECT
        r.id AS id,
        'RET-' || LPAD(r.id::text, 4, '0') AS "returnNo",
        r.date AS date,
        r.quantity_ml AS quantity_ml,
        r.received_by AS "receivedBy",
        r.note AS note,
        r.created_at AS "createdAt",
        r.updated_at AS "updatedAt",
        i.id AS "issueId",
        'ISS-' || LPAD(i.id::text, 4, '0') AS "issueNo",
        i.date AS "issueDate",
        t.name AS oil,
        i.category AS category,
        i.issued_for AS "issuedFor",
        i.issued_to AS "issuedTo"
       FROM oil_returns r
       JOIN oil_issues i ON i.id = r.issue_id
       JOIN oils t ON t.id = i.oil_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY r.date DESC, r.id DESC
       LIMIT 1000`,
      params
    );

    res.json(result.rows.map(({ quantity_ml, ...rest }) => ({
      ...rest,
      quantity: L(quantity_ml),
    })));
  } catch (e) {
    sendError(res, e);
  }
});

// POST /api/oil/returns
router.post('/returns', requireAdmin, async (req, res) => {
  try {
    const b = req.body;
    const ml = parseQtyMl(b.quantity);
    const receivedBy = clean(b.receivedBy);

    if (!ml) return res.status(400).json({ message: QTY_MSG });

    if (!receivedBy) {
      return res.status(400).json({
        message: 'Received By (kis ne wapis liya) zaroori hai',
      });
    }

    if (b.date && !isDate(b.date)) {
      return res.status(400).json({ message: 'Date sahi nahi hai' });
    }

    const issueId = Number(b.issueId);

    const result = await withTransaction(async (client) => {
      const issueResult = await client.query(
        'SELECT id, date, quantity_ml FROM oil_issues WHERE id = $1',
        [issueId]
      );

      const issue = issueResult.rows[0];
      if (!issue) throw new HttpError(404, 'Issue nahi mila');

      const date = b.date || today();

      if (date < issue.date.toISOString().slice(0, 10) && issue.date instanceof Date) {
        throw new HttpError(400, 'Return ki date issue ki date se pehle nahi ho sakti');
      }

      const returnedResult = await client.query(
        `SELECT COALESCE(SUM(quantity_ml), 0) AS ml
         FROM oil_returns WHERE issue_id = $1`,
        [issueId]
      );

      const returned = Number(returnedResult.rows[0].ml);
      const returnable = Number(issue.quantity_ml) - returned;

      if (ml > returnable) {
        const no = `ISS-${String(issueId).padStart(4, '0')}`;

        throw new HttpError(
          400,
          returnable === 0
            ? `${no} ka poora oil (${L(issue.quantity_ml)} L) pehle hi wapis ho chuka hai`
            : `${no} mein se sirf ${L(returnable)} L wapis liya ja sakta hai (issue: ${L(issue.quantity_ml)} L, pehle wapis: ${L(returned)} L)`
        );
      }

      const inserted = await client.query(
        `INSERT INTO oil_returns
          (issue_id, quantity_ml, date, received_by, note)
         VALUES ($1,$2,$3,$4,$5)
         RETURNING id`,
        [issueId, ml, date, receivedBy, clean(b.note)]
      );

      return { id: Number(inserted.rows[0].id) };
    });

    const issues = await queryIssues(['i.id = $1'], [issueId]);

    res.status(201).json({
      id: result.id,
      issue: issues[0],
    });
  } catch (e) {
    sendError(res, e);
  }
});

// DELETE /api/oil/returns/:id
router.delete('/returns/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);

    const result = await withTransaction(async (client) => {
      const retResult = await client.query(
        `SELECT r.id, r.quantity_ml, i.oil_id
         FROM oil_returns r
         JOIN oil_issues i ON i.id = r.issue_id
         WHERE r.id = $1`,
        [id]
      );

      const ret = retResult.rows[0];

      if (!ret) throw new HttpError(404, 'Return nahi mila');

      const stock = await stockMl(client, ret.oil_id);

      if (stock - Number(ret.quantity_ml) < 0) {
        throw new HttpError(
          400,
          'Ye return delete karne se stock minus ho jayega (wo oil pehle hi issue ho chuka hai)'
        );
      }

      await client.query('DELETE FROM oil_returns WHERE id = $1', [id]);

      await client.query(
        `DELETE FROM oil_edit_log
         WHERE record_type = 'return' AND record_id = $1`,
        [id]
      );

      return true;
    });

    res.json({ deleted: id });
  } catch (e) {
    sendError(res, e);
  }
});

// ---------- OIL STOCK IN ----------

// GET /api/oil/stock-in
router.get('/stock-in', async (req, res) => {
  try {
    const where = [];
    const params = [];

    const err = dateFilter(req.query, 's.date', where, params);
    if (err) return res.status(400).json({ message: err });

    const result = await query(
      `SELECT
        s.id AS id,
        s.date AS date,
        t.id AS "oilId",
        t.name AS oil,
        s.quantity_ml AS quantity_ml,
        s.entered_by AS "receivedBy",
        s.supplier AS supplier,
        s.note AS note,
        s.created_at AS "createdAt",
        s.updated_at AS "updatedAt"
       FROM oil_stock_in s
       JOIN oils t ON t.id = s.oil_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY s.date DESC, s.id DESC
       LIMIT 1000`,
      params
    );

    res.json(result.rows.map(({ quantity_ml, ...rest }) => ({
      ...rest,
      quantity: L(quantity_ml),
    })));
  } catch (e) {
    sendError(res, e);
  }
});

// POST /api/oil/stock-in
router.post('/stock-in', requireAdmin, async (req, res) => {
  try {
    const b = req.body;
    const ml = parseQtyMl(b.quantity);
    const receivedBy = clean(b.receivedBy);

    if (!ml) return res.status(400).json({ message: QTY_MSG });

    if (!receivedBy) {
      return res.status(400).json({
        message: 'Received By zaroori hai',
      });
    }

    if (b.date && !isDate(b.date)) {
      return res.status(400).json({ message: 'Date sahi nahi hai' });
    }

    const result = await withTransaction(async (client) => {
      const oilResult = await client.query(
        'SELECT id, name FROM oils WHERE id = $1',
        [Number(b.oilId)]
      );

      const oil = oilResult.rows[0];
      if (!oil) throw new HttpError(400, 'Oil chunein');

      const inserted = await client.query(
        `INSERT INTO oil_stock_in
          (oil_id, quantity_ml, date, entered_by, supplier, note)
         VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING id`,
        [
          oil.id,
          ml,
          b.date || today(),
          receivedBy,
          clean(b.supplier),
          clean(b.note),
        ]
      );

      const stock = await stockMl(client, oil.id);

      return {
        id: Number(inserted.rows[0].id),
        oil: oil.name,
        stock: L(stock),
      };
    });

    res.status(201).json(result);
  } catch (e) {
    sendError(res, e);
  }
});

// DELETE /api/oil/stock-in/:id
router.delete('/stock-in/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);

    await withTransaction(async (client) => {
      const rowResult = await client.query(
        'SELECT id, oil_id, quantity_ml FROM oil_stock_in WHERE id = $1',
        [id]
      );

      const row = rowResult.rows[0];
      if (!row) throw new HttpError(404, 'Entry nahi mili');

      const stock = await stockMl(client, row.oil_id);

      if (stock - Number(row.quantity_ml) < 0) {
        throw new HttpError(
          400,
          'Ye entry delete karne se stock minus ho jayega (is stock mein se oil issue ho chuka hai)'
        );
      }

      await client.query('DELETE FROM oil_stock_in WHERE id = $1', [id]);

      await client.query(
        `DELETE FROM oil_edit_log
         WHERE record_type = 'stockin' AND record_id = $1`,
        [id]
      );
    });

    res.json({ deleted: id });
  } catch (e) {
    sendError(res, e);
  }
});

// ---------- REPORT: BY CRANE ----------

// GET /api/oil/by-crane
router.get('/by-crane', async (req, res) => {
  try {
    const where = [];
    const params = [];

    const err = dateFilter(req.query, 'i.date', where, params);
    if (err) return res.status(400).json({ message: err });

    if (req.query.oilId) {
      params.push(Number(req.query.oilId));
      where.push(`i.oil_id = $${params.length}`);
    }

    const result = await query(
      `SELECT
        crane,
        "oilId",
        oil,
        SUM(q) AS issued_ml,
        SUM(r) AS returned_ml
       FROM (
         SELECT
           i.issued_for AS crane,
           t.id AS "oilId",
           t.name AS oil,
           i.quantity_ml AS q,
           ${RETURNED_ML} AS r
         FROM oil_issues i
         JOIN oils t ON t.id = i.oil_id
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ) AS crane_data
       GROUP BY LOWER(crane), crane, "oilId", oil
       ORDER BY LOWER(crane), "oilId"`,
      params
    );

    res.json(result.rows.map((r) => {
      const issued = Number(r.issued_ml);
      const returned = Number(r.returned_ml);

      return {
        crane: r.crane,
        oilId: r.oilId,
        oil: r.oil,
        issued: L(issued),
        returned: L(returned),
        netUsed: L(issued - returned),
      };
    }));
  } catch (e) {
    sendError(res, e);
  }
});

// ---------- EDIT HELPERS ----------

const oilName = async (executor, id) => {
  const result = await executor.query(
    'SELECT name FROM oils WHERE id = $1',
    [id]
  );

  return result.rows[0]?.name || '';
};

function diff(pairs) {
  const out = {};

  for (const [label, oldValue, newValue] of pairs) {
    if (String(oldValue ?? '') !== String(newValue ?? '')) {
      out[label] = [oldValue, newValue];
    }
  }

  return out;
}

async function logChange(client, type, id, changes) {
  await client.query(
    `INSERT INTO oil_edit_log
      (record_type, record_id, changes)
     VALUES ($1,$2,$3::jsonb)`,
    [type, id, JSON.stringify(changes)]
  );
}

async function assertStockOk(client, oilIds) {
  for (const oid of new Set(oilIds)) {
    const stock = await stockMl(client, oid);

    if (stock < 0) {
      const name = await oilName(client, oid);

      throw new HttpError(
        400,
        `Is badlav se ${name} ka stock ${L(stock)} L (minus) ho jayega. Pehle "Receive Stock" mein stock add karein, ya quantity kam karein.`
      );
    }
  }
}

// ---------- EDIT ISSUE ----------

// PUT /api/oil/issues/:id
router.put('/issues/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const b = req.body || {};

    const changed = await withTransaction(async (client) => {
      const currentResult = await client.query(
        'SELECT * FROM oil_issues WHERE id = $1',
        [id]
      );

      const cur = currentResult.rows[0];
      if (!cur) throw new HttpError(404, 'Issue nahi mila');

      const pick = (key, value) =>
        b[key] === undefined ? value : clean(b[key]);

      const next = {
        date: pick('date', cur.date),
        oil_id: b.oilId === undefined ? cur.oil_id : Number(b.oilId),
        category: pick('category', cur.category),
        quantity_ml: b.quantity === undefined
          ? Number(cur.quantity_ml)
          : parseQtyMl(b.quantity),
        approved_by: pick('approvedBy', cur.approved_by),
        issued_for: pick('issuedFor', cur.issued_for),
        issued_to: pick('issuedTo', cur.issued_to),
        issued_by: pick('issuedBy', cur.issued_by),
        note: pick('note', cur.note),
      };

      if (!isDate(next.date)) throw new HttpError(400, 'Date sahi nahi hai');
      if (!next.quantity_ml) throw new HttpError(400, QTY_MSG);

      const oilExists = await client.query(
        'SELECT id FROM oils WHERE id = $1',
        [next.oil_id]
      );

      if (!oilExists.rowCount) throw new HttpError(400, 'Oil chunein');

      if (!next.approved_by || !next.issued_to || !next.issued_by) {
        throw new HttpError(
          400,
          'Approved By, Issued To aur Issued By khali nahi ho sakte'
        );
      }

      const returnsResult = await client.query(
        `SELECT
           COALESCE(SUM(quantity_ml), 0) AS ml,
           MIN(date) AS "firstDate"
         FROM oil_returns
         WHERE issue_id = $1`,
        [id]
      );

      const returned = Number(returnsResult.rows[0].ml);
      const firstDate = returnsResult.rows[0].firstDate;

      if (next.quantity_ml < returned) {
        throw new HttpError(
          400,
          `Is issue mein se ${L(returned)} L pehle hi wapis aa chuka hai, quantity us se kam nahi ho sakti`
        );
      }

      if (firstDate && next.date > String(firstDate).slice(0, 10)) {
        throw new HttpError(
          400,
          `Issue ki date pehle return (${firstDate}) ke baad ki nahi ho sakti`
        );
      }

      const oldOilName = await oilName(client, cur.oil_id);
      const newOilName = await oilName(client, next.oil_id);

      const changes = diff([
        ['Date', String(cur.date).slice(0, 10), next.date],
        ['Oil', oldOilName, newOilName],
        ['Category', cur.category, next.category],
        ['Quantity (L)', L(cur.quantity_ml), L(next.quantity_ml)],
        ['Approved By', cur.approved_by, next.approved_by],
        ['Issued For', cur.issued_for, next.issued_for],
        ['Issued To', cur.issued_to, next.issued_to],
        ['Issued By', cur.issued_by, next.issued_by],
        ['Note', cur.note, next.note],
      ]);

      if (!Object.keys(changes).length) return false;

      await client.query(
        `UPDATE oil_issues
         SET date = $1,
             oil_id = $2,
             category = $3,
             quantity_ml = $4,
             approved_by = $5,
             issued_for = $6,
             issued_to = $7,
             issued_by = $8,
             note = $9,
             updated_at = NOW()
         WHERE id = $10`,
        [
          next.date,
          next.oil_id,
          next.category,
          next.quantity_ml,
          next.approved_by,
          next.issued_for,
          next.issued_to,
          next.issued_by,
          next.note,
          id,
        ]
      );

      await assertStockOk(client, [cur.oil_id, next.oil_id]);
      await logChange(client, 'issue', id, changes);

      return true;
    });

    const issues = await queryIssues(['i.id = $1'], [id]);

    res.json({
      issue: issues[0],
      changed,
    });
  } catch (e) {
    sendError(res, e);
  }
});

// ---------- EDIT RETURN ----------

// PUT /api/oil/returns/:id
router.put('/returns/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const b = req.body || {};

    const result = await withTransaction(async (client) => {
      const currentResult = await client.query(
        `SELECT
           r.*,
           i.quantity_ml AS issue_ml,
           i.date AS issue_date,
           i.oil_id AS oil_id,
           'ISS-' || LPAD(i.id::text, 4, '0') AS "issueNo"
         FROM oil_returns r
         JOIN oil_issues i ON i.id = r.issue_id
         WHERE r.id = $1`,
        [id]
      );

      const cur = currentResult.rows[0];
      if (!cur) throw new HttpError(404, 'Return nahi mila');

      const next = {
        date: b.date === undefined ? String(cur.date).slice(0, 10) : clean(b.date),
        quantity_ml: b.quantity === undefined
          ? Number(cur.quantity_ml)
          : parseQtyMl(b.quantity),
        received_by: b.receivedBy === undefined
          ? cur.received_by
          : clean(b.receivedBy),
        note: b.note === undefined ? cur.note : clean(b.note),
      };

      if (!next.quantity_ml) throw new HttpError(400, QTY_MSG);
      if (!next.received_by) {
        throw new HttpError(400, 'Received By zaroori hai');
      }
      if (!isDate(next.date)) {
        throw new HttpError(400, 'Date sahi nahi hai');
      }

      if (next.date < String(cur.issue_date).slice(0, 10)) {
        throw new HttpError(
          400,
          'Return ki date issue ki date se pehle nahi ho sakti'
        );
      }

      const othersResult = await client.query(
        `SELECT COALESCE(SUM(quantity_ml), 0) AS ml
         FROM oil_returns
         WHERE issue_id = (
           SELECT issue_id FROM oil_returns WHERE id = $1
         )
         AND id <> $1`,
        [id]
      );

      const others = Number(othersResult.rows[0].ml);
      const maxMl = Number(cur.issue_ml) - others;

      if (next.quantity_ml > maxMl) {
        throw new HttpError(
          400,
          `${cur.issueNo} mein se is return ki quantity zyada se zyada ${L(maxMl)} L ho sakti hai`
        );
      }

      const changes = diff([
        ['Date', String(cur.date).slice(0, 10), next.date],
        ['Quantity (L)', L(cur.quantity_ml), L(next.quantity_ml)],
        ['Received By', cur.received_by, next.received_by],
        ['Note', cur.note, next.note],
      ]);

      if (!Object.keys(changes).length) {
        return { changed: false };
      }

      await client.query(
        `UPDATE oil_returns
         SET date = $1,
             quantity_ml = $2,
             received_by = $3,
             note = $4,
             updated_at = NOW()
         WHERE id = $5`,
        [
          next.date,
          next.quantity_ml,
          next.received_by,
          next.note,
          id,
        ]
      );

      await assertStockOk(client, [cur.oil_id]);
      await logChange(client, 'return', id, changes);

      return { changed: true };
    });

    res.json({ id, ...result });
  } catch (e) {
    sendError(res, e);
  }
});

// ---------- EDIT STOCK IN ----------

// PUT /api/oil/stock-in/:id
router.put('/stock-in/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const b = req.body || {};

    const result = await withTransaction(async (client) => {
      const currentResult = await client.query(
        'SELECT * FROM oil_stock_in WHERE id = $1',
        [id]
      );

      const cur = currentResult.rows[0];
      if (!cur) throw new HttpError(404, 'Entry nahi mili');

      const pick = (key, value) =>
        b[key] === undefined ? value : clean(b[key]);

      const next = {
        date: pick('date', cur.date),
        oil_id: b.oilId === undefined ? cur.oil_id : Number(b.oilId),
        quantity_ml: b.quantity === undefined
          ? Number(cur.quantity_ml)
          : parseQtyMl(b.quantity),
        entered_by: pick('receivedBy', cur.entered_by),
        supplier: pick('supplier', cur.supplier),
        note: pick('note', cur.note),
      };

      if (!isDate(next.date)) throw new HttpError(400, 'Date sahi nahi hai');
      if (!next.quantity_ml) throw new HttpError(400, QTY_MSG);
      if (!next.entered_by) {
        throw new HttpError(400, 'Received By zaroori hai');
      }

      const oilExists = await client.query(
        'SELECT id FROM oils WHERE id = $1',
        [next.oil_id]
      );

      if (!oilExists.rowCount) throw new HttpError(400, 'Oil chunein');

      const oldOilName = await oilName(client, cur.oil_id);
      const newOilName = await oilName(client, next.oil_id);

      const changes = diff([
        ['Date', String(cur.date).slice(0, 10), next.date],
        ['Oil', oldOilName, newOilName],
        ['Quantity (L)', L(cur.quantity_ml), L(next.quantity_ml)],
        ['Received By', cur.entered_by, next.entered_by],
        ['Supplier', cur.supplier, next.supplier],
        ['Note', cur.note, next.note],
      ]);

      if (!Object.keys(changes).length) {
        return { changed: false };
      }

      await client.query(
        `UPDATE oil_stock_in
         SET date = $1,
             oil_id = $2,
             quantity_ml = $3,
             entered_by = $4,
             supplier = $5,
             note = $6,
             updated_at = NOW()
         WHERE id = $7`,
        [
          next.date,
          next.oil_id,
          next.quantity_ml,
          next.entered_by,
          next.supplier,
          next.note,
          id,
        ]
      );

      await assertStockOk(client, [cur.oil_id, next.oil_id]);
      await logChange(client, 'stockin', id, changes);

      return { changed: true };
    });

    res.json({ id, ...result });
  } catch (e) {
    sendError(res, e);
  }
});

// ---------- EDIT HISTORY ----------

// GET /api/oil/log?type=issue|return|stockin&id=5
router.get('/log', async (req, res) => {
  try {
    const { type, id } = req.query;

    if (!['issue', 'return', 'stockin'].includes(type)) {
      return res.status(400).json({ message: 'type galat hai' });
    }

    const recordId = Number(id);

    if (!Number.isInteger(recordId) || recordId <= 0) {
      return res.status(400).json({ message: 'ID galat hai' });
    }

    const result = await query(
      `SELECT
         id,
         changes,
         changed_at AS "changedAt"
       FROM oil_edit_log
       WHERE record_type = $1 AND record_id = $2
       ORDER BY id DESC
       LIMIT 20`,
      [type, recordId]
    );

    // PostgreSQL JSONB automatically JavaScript object return karta hai
    res.json(result.rows);
  } catch (e) {
    sendError(res, e);
  }
});



// ---------- MONTHLY OIL SUMMARY ----------

// GET /api/oil/summary?month=2026-12
router.get('/summary', async (req, res) => {
  try {
    const month = String(req.query.month || '');

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({
        message: 'Month YYYY-MM format mein dein (example: 2026-12)',
      });
    }

    const startDate = `${month}-01`;

    const [year, monthNumber] = month.split('-').map(Number);
    const nextMonthDate = new Date(Date.UTC(year, monthNumber, 1));
    const endDate = nextMonthDate.toISOString().slice(0, 10);

    const result = await query(
      `
      SELECT
        t.id AS "oilId",
        t.name AS oil,

        -- Selected month se pehle ka stock
        (
          COALESCE((
            SELECT SUM(s.quantity_ml)
            FROM oil_stock_in s
            WHERE s.oil_id = t.id
              AND s.date < $1
          ), 0)
          +
          COALESCE((
            SELECT SUM(r.quantity_ml)
            FROM oil_returns r
            JOIN oil_issues i ON i.id = r.issue_id
            WHERE i.oil_id = t.id
              AND r.date < $1
          ), 0)
          -
          COALESCE((
            SELECT SUM(i.quantity_ml)
            FROM oil_issues i
            WHERE i.oil_id = t.id
              AND i.date < $1
          ), 0)
        ) AS opening_ml,

        -- Selected month mein received stock
        COALESCE((
          SELECT SUM(s.quantity_ml)
          FROM oil_stock_in s
          WHERE s.oil_id = t.id
            AND s.date >= $1 AND s.date < $2
        ), 0) AS received_ml,

        -- Selected month mein issued oil
        COALESCE((
          SELECT SUM(i.quantity_ml)
          FROM oil_issues i
          WHERE i.oil_id = t.id
            AND i.date >= $1 AND i.date < $2
        ), 0) AS issued_ml,

        -- Selected month mein returned oil
        COALESCE((
          SELECT SUM(r.quantity_ml)
          FROM oil_returns r
          JOIN oil_issues i ON i.id = r.issue_id
          WHERE i.oil_id = t.id
            AND r.date >= $1 AND r.date < $2
        ), 0) AS returned_ml

      FROM oils t
      ORDER BY t.id
      `,
      [startDate, endDate]
    );

    res.json(result.rows.map((r) => {
      const opening = Number(r.opening_ml);
      const received = Number(r.received_ml);
      const issued = Number(r.issued_ml);
      const returned = Number(r.returned_ml);

      return {
        oilId: r.oilId,
        oil: r.oil,
        opening: L(opening),
        received: L(received),
        issued: L(issued),
        returned: L(returned),
        netUsed: L(issued - returned),
        closing: L(opening + received + returned - issued),
      };
    }));
  } catch (e) {
    sendError(res, e);
  }
});

module.exports = router;
