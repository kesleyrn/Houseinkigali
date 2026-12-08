import { createClient } from "@libsql/client";
import { put } from "@vercel/blob";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initializeDatabase } from "../lib/database.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(root, "..");
const sourcePath = path.join(projectRoot, "data.db");
const source = createClient({ url: "file:./data.db", intMode: "number" });

function rowsFor(result) {
  return result.rows;
}

function detectImageType(buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (buffer.subarray(0, 6).toString("ascii").startsWith("GIF8")) return "image/gif";
  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buffer.subarray(4, 12).toString("ascii").includes("ftypavif")) return "image/avif";
  return "";
}

async function ensureTargetIsEmpty(db) {
  for (const table of ["admins", "properties", "images", "bookings", "settings"]) {
    const result = await db.execute(`SELECT COUNT(*) AS count FROM ${table}`);
    if (Number(result.rows[0].count) > 0) {
      throw new Error(`Turso table "${table}" is not empty. Migration stopped to avoid overwriting data.`);
    }
  }
}

async function migrate() {
  await fs.access(sourcePath);
  if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
    throw new Error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN before running this migration.");
  }

  const db = await initializeDatabase();
  await ensureTargetIsEmpty(db);

  const admins = rowsFor(await source.execute("SELECT * FROM admins"));
  const properties = rowsFor(await source.execute("SELECT * FROM properties"));
  const images = rowsFor(await source.execute("SELECT * FROM images"));
  const bookings = rowsFor(await source.execute("SELECT * FROM bookings"));
  const settings = rowsFor(await source.execute("SELECT * FROM settings"));

  if (images.length > 0 && !process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error("Set BLOB_READ_WRITE_TOKEN to migrate the existing property photos.");
  }
  const imageFiles = [];
  for (const image of images) {
    const filename = path.basename(image.filename);
    const bytes = await fs.readFile(path.join(projectRoot, "uploads", filename));
    const contentType = detectImageType(bytes);
    if (!contentType) {
      throw new Error(`Could not identify the image type for uploads/${filename}.`);
    }
    imageFiles.push({ image, filename, bytes, contentType });
  }

  const migratedImages = [];
  for (const item of imageFiles) {
    const blob = await put(`properties/${item.filename}`, item.bytes, {
      access: "public",
      addRandomSuffix: true,
      contentType: item.contentType,
    });
    migratedImages.push({ ...item, url: blob.url });
  }

  const statements = [
    ...admins.map((admin) => ({
      sql: "INSERT INTO admins (id, name, email, password, created_at) VALUES (?, ?, ?, ?, ?)",
      args: [admin.id, admin.name, admin.email, admin.password, admin.created_at],
    })),
    ...properties.map((property) => ({
      sql: `INSERT INTO properties
        (id, title, description, price, location, city, type, for_sale_or_rent,
         available, beds, baths, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        property.id,
        property.title,
        property.description,
        property.price,
        property.location,
        property.city || "Kigali",
        property.type,
        property.for_sale_or_rent,
        property.available ?? 1,
        property.beds ?? 0,
        property.baths ?? 0,
        property.created_at,
      ],
    })),
    ...migratedImages.map(({ image, url }) => ({
      sql: "INSERT INTO images (id, property_id, filename, url) VALUES (?, ?, ?, ?)",
      args: [image.id, image.property_id, image.filename, url],
    })),
    ...bookings.map((booking) => ({
      sql: `INSERT INTO bookings
        (id, property_id, customer_name, customer_email, customer_phone, message, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        booking.id,
        booking.property_id,
        booking.customer_name,
        booking.customer_email,
        booking.customer_phone,
        booking.message,
        booking.status || "pending",
        booking.created_at,
      ],
    })),
    ...settings.map((setting) => ({
      sql: "INSERT INTO settings (key, value) VALUES (?, ?)",
      args: [setting.key, setting.value],
    })),
  ];
  if (statements.length > 0) {
    await db.batch(statements, "write");
  }

  console.log(
    `Migration complete: ${admins.length} admins, ${properties.length} properties, ` +
    `${images.length} photos, ${bookings.length} bookings, and ${settings.length} settings.`,
  );
}

migrate()
  .catch((error) => {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await source.close();
  });
