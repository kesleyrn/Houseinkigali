import { createClient } from "@libsql/client";
import { ApiError } from "./api-errors.js";

const globalForDatabase = globalThis;
let schemaPromise;

export function getDatabase() {
  if (globalForDatabase.houseInKigaliDatabase) {
    return globalForDatabase.houseInKigaliDatabase;
  }

  const url = process.env.TURSO_DATABASE_URL || (!process.env.VERCEL ? "file:./data.db" : "");
  if (!url) {
    throw new ApiError(503, "TURSO_DATABASE_URL is required for the Vercel deployment.");
  }

  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url.startsWith("file:") && !authToken) {
    throw new ApiError(503, "TURSO_AUTH_TOKEN is required to connect to the hosted database.");
  }

  globalForDatabase.houseInKigaliDatabase = createClient({
    url,
    ...(authToken ? { authToken } : {}),
    intMode: "number",
  });

  return globalForDatabase.houseInKigaliDatabase;
}

async function addMissingColumns(db, table, columns) {
  const result = await db.execute(`PRAGMA table_info(${table})`);
  const existing = new Set(result.rows.map((column) => column.name));

  for (const [name, definition] of columns) {
    if (!existing.has(name)) {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
    }
  }
}

async function createSchema(db) {
  await db.batch([
    `CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      email TEXT UNIQUE,
      password TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS admin_password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(admin_id) REFERENCES admins(id)
    )`,
    `CREATE TABLE IF NOT EXISTS properties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT,
      description TEXT,
      price REAL,
      location TEXT,
      city TEXT DEFAULT 'Kigali',
      type TEXT,
      for_sale_or_rent TEXT,
      available INTEGER DEFAULT 1,
      beds INTEGER DEFAULT 0,
      baths INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      property_id INTEGER,
      filename TEXT,
      url TEXT,
      FOREIGN KEY(property_id) REFERENCES properties(id)
    )`,
    `CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      property_id INTEGER,
      customer_name TEXT,
      customer_email TEXT,
      customer_phone TEXT,
      message TEXT,
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(property_id) REFERENCES properties(id)
    )`,
    `CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )`,
  ], "write");

  await addMissingColumns(db, "properties", [
    ["beds", "INTEGER DEFAULT 0"],
    ["baths", "INTEGER DEFAULT 0"],
    ["city", "TEXT DEFAULT 'Kigali'"],
  ]);
  await addMissingColumns(db, "images", [["url", "TEXT"]]);
  await addMissingColumns(db, "bookings", [["status", "TEXT DEFAULT 'pending'"]]);
}

export async function initializeDatabase() {
  const db = getDatabase();
  if (!schemaPromise) {
    schemaPromise = createSchema(db);
  }

  try {
    await schemaPromise;
  } catch (error) {
    schemaPromise = undefined;
    throw error;
  }

  return db;
}
