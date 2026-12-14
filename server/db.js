const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Database ki file: server/data/inventory.db (khud ban jati hai)
const dbPath = process.env.DB_PATH || path.join(__dirname, 'data', 'inventory.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

// Tables sirf pehli baar banti hain
db.exec(`
  CREATE TABLE IF NOT EXISTS parts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,   -- PART-0001 ka number yahin se aata hai
    part_number  TEXT NOT NULL UNIQUE,
    part_name    TEXT NOT NULL,
    category     TEXT NOT NULL,
    used_for     TEXT NOT NULL DEFAULT '',
    note         TEXT NOT NULL DEFAULT '',
    quantity     INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    description  TEXT NOT NULL DEFAULT '',
    location     TEXT NOT NULL DEFAULT '',
    supplier     TEXT NOT NULL DEFAULT '',
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS stock_in (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    part_id     INTEGER NOT NULL REFERENCES parts(id),
    quantity    INTEGER NOT NULL CHECK (quantity > 0),
    used_for    TEXT NOT NULL DEFAULT '',
    note        TEXT NOT NULL DEFAULT '',
    date        TEXT NOT NULL,                        -- YYYY-MM-DD
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS stock_out (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    part_id     INTEGER NOT NULL REFERENCES parts(id),
    quantity    INTEGER NOT NULL CHECK (quantity > 0),
    date        TEXT NOT NULL,                        -- YYYY-MM-DD
    issued_to   TEXT NOT NULL,
    issued_for  TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Part ki photos database ke andar hi save hoti hain (BLOB),
  -- is liye backup ke liye sirf inventory.db file kaafi hai
  CREATE TABLE IF NOT EXISTS part_images (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    part_id     INTEGER NOT NULL REFERENCES parts(id) ON DELETE CASCADE,
    mime        TEXT NOT NULL,
    data        BLOB NOT NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Purane database ko upgrade karna (data safe rehta hai)
function addColumnIfMissing(table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}
addColumnIfMissing('parts', 'description', "TEXT NOT NULL DEFAULT ''");
addColumnIfMissing('parts', 'location', "TEXT NOT NULL DEFAULT ''");
addColumnIfMissing('parts', 'supplier', "TEXT NOT NULL DEFAULT ''");

// ---------------- Oil management ----------------
// Quantity database mein millilitre (poora number) mein save hoti hai, taake 0.1 + 0.2 jaisi
// decimal ki galtiyan na aayein. API / screen par litres dikhte hain.
db.exec(`
  CREATE TABLE IF NOT EXISTS oils (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,
    sort_order  INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS oil_stock_in (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    oil_id       INTEGER NOT NULL REFERENCES oils(id),
    quantity_ml  INTEGER NOT NULL CHECK (quantity_ml > 0),
    date         TEXT NOT NULL,                        -- YYYY-MM-DD
    entered_by   TEXT NOT NULL DEFAULT '',
    note         TEXT NOT NULL DEFAULT '',
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS oil_issues (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    oil_id       INTEGER NOT NULL REFERENCES oils(id),
    category     TEXT NOT NULL DEFAULT '',
    quantity_ml  INTEGER NOT NULL CHECK (quantity_ml > 0),
    date         TEXT NOT NULL,                        -- YYYY-MM-DD
    approved_by  TEXT NOT NULL,
    issued_for   TEXT NOT NULL,                        -- crane
    issued_to    TEXT NOT NULL,
    issued_by    TEXT NOT NULL,
    note         TEXT NOT NULL DEFAULT '',
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Return hamesha kisi issue se juda hota hai
  CREATE TABLE IF NOT EXISTS oil_returns (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    issue_id     INTEGER NOT NULL REFERENCES oil_issues(id),
    quantity_ml  INTEGER NOT NULL CHECK (quantity_ml > 0),
    date         TEXT NOT NULL,                        -- YYYY-MM-DD
    received_by  TEXT NOT NULL,
    note         TEXT NOT NULL DEFAULT '',
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Naya oil type chahiye to bas yahan list ke aakhir mein naam jod dein aur server dobara chalayein.
// Purane oils aur unka data waisa hi rehta hai (INSERT OR IGNORE).
const OIL_NAMES = ['Engine Oil', 'Hydraulic Oil', 'Gear Oil', 'Brake Oil', 'ATF Oil', 'Coolant'];
const insertOil = db.prepare('INSERT OR IGNORE INTO oils (name, sort_order) VALUES (?, ?)');
OIL_NAMES.forEach((name, i) => insertOil.run(name, i + 1));

// Supplier ka column (purane oil_stock_in table mein nahi tha). Purana data safe rehta hai.
// "entered_by" = stock kis ne receive kiya (screen par "Received By").
addColumnIfMissing('oil_stock_in', 'supplier', "TEXT NOT NULL DEFAULT ''");

// Edit karne par "kab badla" yaad rakhne ke liye
addColumnIfMissing('oil_issues', 'updated_at', 'TEXT');
addColumnIfMissing('oil_returns', 'updated_at', 'TEXT');
addColumnIfMissing('oil_stock_in', 'updated_at', 'TEXT');

// Har edit ka record: kis entry mein kya badla (purani -> nayi value). Is se pata rehta hai ke
// "approved by" jaisi cheez baad mein kab aur kaise badli.
db.exec(`
  CREATE TABLE IF NOT EXISTS oil_edit_log (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    record_type  TEXT NOT NULL,                       -- issue / return / stockin
    record_id    INTEGER NOT NULL,
    changes      TEXT NOT NULL,                       -- JSON: { "Issued For": ["", "Crane 3"] }
    changed_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_oil_edit_log_rec ON oil_edit_log(record_type, record_id);
`);

// Index: data bahut bada ho jaye (hazaron parts, lakhon entries) tab bhi screens tez rahein.
// "IF NOT EXISTS" hai, to purane database par bhi bina data chhede lag jate hain.
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_part_images_part   ON part_images(part_id);
  CREATE INDEX IF NOT EXISTS idx_stock_in_part      ON stock_in(part_id);
  CREATE INDEX IF NOT EXISTS idx_stock_in_date      ON stock_in(date);
  CREATE INDEX IF NOT EXISTS idx_stock_out_part     ON stock_out(part_id);
  CREATE INDEX IF NOT EXISTS idx_stock_out_date     ON stock_out(date);
  CREATE INDEX IF NOT EXISTS idx_oil_issues_oil     ON oil_issues(oil_id);
  CREATE INDEX IF NOT EXISTS idx_oil_issues_date    ON oil_issues(date);
  CREATE INDEX IF NOT EXISTS idx_oil_returns_issue  ON oil_returns(issue_id);
  CREATE INDEX IF NOT EXISTS idx_oil_stock_in_oil   ON oil_stock_in(oil_id);
`);

// PART-0001 jaisi ID, parts.id se banti hai
const PART_ID = (alias) => `'PART-' || printf('%04d', ${alias}.id)`;

// Frontend ko jo naam chahiye (camelCase), wohi columns yahan se milte hain
const PART_COLUMNS = `
  p.id AS _id, ${PART_ID('p')} AS partId, p.part_name AS partName, p.part_number AS partNumber,
  p.category AS category, p.used_for AS usedFor, p.note AS note, p.quantity AS quantity,
  p.description AS description, p.location AS location, p.supplier AS supplier,
  p.created_at AS createdAt,
  (SELECT i.id FROM part_images i WHERE i.part_id = p.id ORDER BY i.id LIMIT 1) AS coverImageId`;

const HISTORY_PART_COLUMNS = `
  ${PART_ID('p')} AS partId, p.part_name AS partName, p.part_number AS partNumber, p.category AS category`;

// Aaj ki tareekh computer ke local time ke hisaab se (UTC se nahi)
const localToday = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const toDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : localToday());

module.exports = { db, PART_ID, PART_COLUMNS, HISTORY_PART_COLUMNS, toDate };
