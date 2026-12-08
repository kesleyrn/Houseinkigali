import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import { handleUpload } from "@vercel/blob/client";
import { ApiError, handleApiError, json } from "./api-errors.js";
import { createAdminToken, ensureAdminAuthConfigured, requireAdmin } from "./admin-auth.js";
import { initializeDatabase } from "./database.js";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const allowedImageTypes = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON.");
  }
}

function requiredText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function numericValue(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function propertyIdFrom(value) {
  if (!/^\d+$/.test(String(value))) {
    throw new ApiError(400, "Invalid property ID.");
  }
  return Number(value);
}

function imageFilename(image) {
  if (image.pathname) {
    return path.posix.basename(image.pathname);
  }
  return path.posix.basename(new URL(image.url, "https://local.invalid").pathname);
}

function validateImages(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) {
    throw new ApiError(400, "Choose no more than 20 images.");
  }

  return value.map((image) => {
    if (!image || typeof image.url !== "string") {
      throw new ApiError(400, "A property image URL is invalid.");
    }

    const url = image.url.trim();
    const isLocalImage = !process.env.VERCEL && /^\/uploads\/[a-zA-Z0-9._-]+$/.test(url);
    if (!isLocalImage) {
      let parsedUrl;
      try {
        parsedUrl = new URL(url);
      } catch {
        throw new ApiError(400, "A property image URL is invalid.");
      }

      if (
        parsedUrl.protocol !== "https:" ||
        !parsedUrl.hostname.endsWith(".public.blob.vercel-storage.com")
      ) {
        throw new ApiError(400, "Property photos must be stored in Vercel Blob.");
      }
    }

    return {
      url,
      filename: typeof image.pathname === "string"
        ? path.posix.basename(image.pathname)
        : imageFilename({ url }),
    };
  });
}

async function addImages(db, propertyId, images) {
  for (const image of images) {
    await db.execute({
      sql: "INSERT INTO images (property_id, filename, url) VALUES (?, ?, ?)",
      args: [propertyId, image.filename, image.url],
    });
  }
}

async function attachImages(db, properties) {
  if (properties.length === 0) return [];

  const ids = properties.map((property) => property.id);
  const placeholders = ids.map(() => "?").join(",");
  const result = await db.execute({
    sql: `SELECT id, property_id, filename, url FROM images
      WHERE property_id IN (${placeholders}) ORDER BY id`,
    args: ids,
  });
  const imagesByProperty = new Map();
  for (const image of result.rows) {
    const images = imagesByProperty.get(image.property_id) || [];
    images.push({
      id: image.id,
      url: image.url || (image.filename ? `/uploads/${encodeURIComponent(image.filename)}` : ""),
    });
    imagesByProperty.set(image.property_id, images);
  }

  return properties.map((property) => ({
    ...property,
    images: imagesByProperty.get(property.id) || [],
  }));
}

async function withTransaction(db, action) {
  const transaction = await db.transaction("write");
  try {
    const result = await action(transaction);
    await transaction.commit();
    return result;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function signup(request, db) {
  ensureAdminAuthConfigured();
  const body = await readJson(request);
  const name = requiredText(body.name);
  const email = requiredText(body.email).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    throw new ApiError(400, "Email and password are required.");
  }
  if (password.length < 12) {
    throw new ApiError(400, "Use a password with at least 12 characters.");
  }

  const hashedPassword = bcrypt.hashSync(password, 10);
  const result = await db.execute({
    sql: `INSERT INTO admins (name, email, password)
      SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM admins)`,
    args: [name, email, hashedPassword],
  });
  if (result.rowsAffected === 0) {
    throw new ApiError(403, "Admin registration is closed.");
  }

  const admin = { id: Number(result.lastInsertRowid), email, name };
  return json({ token: createAdminToken(admin), admin });
}

async function login(request, db) {
  const body = await readJson(request);
  const email = requiredText(body.email).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    throw new ApiError(400, "Email and password are required.");
  }

  const result = await db.execute({
    sql: "SELECT id, email, name, password FROM admins WHERE email = ?",
    args: [email],
  });
  const adminRow = result.rows[0];
  if (!adminRow || !bcrypt.compareSync(password, adminRow.password)) {
    throw new ApiError(400, "Invalid credentials.");
  }

  const admin = { id: adminRow.id, email: adminRow.email, name: adminRow.name };
  return json({ token: createAdminToken(admin), admin });
}

async function requestPasswordReset(request, db) {
  const body = await readJson(request);
  const email = requiredText(body.email).toLowerCase();
  if (!email) {
    throw new ApiError(400, "Enter the email address for your admin account.");
  }
  if (!process.env.RESEND_API_KEY || !process.env.HOUSEINKIGALI_EMAIL_FROM) {
    throw new ApiError(503, "Password recovery email is not configured. Please contact the site administrator.");
  }

  const result = await db.execute({
    sql: "SELECT id FROM admins WHERE email = ?",
    args: [email],
  });
  const admin = result.rows[0];
  if (!admin) {
    return json({
      success: true,
      message: "If that email belongs to an admin, a recovery link will be sent.",
    });
  }

  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await db.execute({
    sql: `INSERT INTO admin_password_resets (admin_id, token_hash, expires_at)
      VALUES (?, ?, datetime('now', '+1 hour'))`,
    args: [admin.id, tokenHash],
  });

  const appUrl = (process.env.APP_URL || new URL(request.url).origin).replace(/\/+$/, "");
  const resetUrl = `${appUrl}/admin/reset-password?token=${encodeURIComponent(token)}`;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.HOUSEINKIGALI_EMAIL_FROM,
        to: [email],
        subject: "Reset your HouseInKigali admin password",
        text: `Use this link within one hour to reset your password: ${resetUrl}`,
      }),
    });
    if (!response.ok) {
      await db.execute({
        sql: "DELETE FROM admin_password_resets WHERE token_hash = ?",
        args: [tokenHash],
      });
      console.error("Password recovery email provider returned status", response.status);
      throw new ApiError(502, "Could not send the recovery email. Please try again later.");
    }
  } catch (error) {
    if (!(error instanceof ApiError)) {
      console.error("Password recovery email delivery failed:", error);
      await db.execute({
        sql: "DELETE FROM admin_password_resets WHERE token_hash = ?",
        args: [tokenHash],
      });
      throw new ApiError(502, "Could not send the recovery email. Please try again later.");
    }
    throw error;
  }

  return json({
    success: true,
    message: "If that email belongs to an admin, a recovery link will be sent.",
  });
}

async function resetPassword(request, db) {
  const body = await readJson(request);
  const token = typeof body.token === "string" ? body.token : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!token || !password) {
    throw new ApiError(400, "Recovery token and new password are required.");
  }
  if (password.length < 12) {
    throw new ApiError(400, "Use a password with at least 12 characters.");
  }

  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const result = await db.execute({
    sql: `SELECT admin_id FROM admin_password_resets
      WHERE token_hash = ? AND expires_at > CURRENT_TIMESTAMP`,
    args: [tokenHash],
  });
  const reset = result.rows[0];
  if (!reset) {
    throw new ApiError(400, "This recovery link is invalid or has expired.");
  }

  const hashedPassword = bcrypt.hashSync(password, 10);
  await db.batch([
    {
      sql: "UPDATE admins SET password = ? WHERE id = ?",
      args: [hashedPassword, reset.admin_id],
    },
    {
      sql: "DELETE FROM admin_password_resets WHERE admin_id = ?",
      args: [reset.admin_id],
    },
  ], "write");
  return json({ success: true });
}

async function getSettings(db) {
  const result = await db.execute("SELECT key, value FROM settings");
  const settings = Object.fromEntries(result.rows.map((row) => [row.key, row.value]));
  return json({
    contact_phone: settings.contact_phone || "+250 782 359 111",
    contact_email: settings.contact_email || "houseinkigali@gmail.com",
  });
}

async function saveSettings(request, db) {
  requireAdmin(request);
  const body = await readJson(request);
  await db.batch([
    {
      sql: "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      args: ["contact_phone", requiredText(body.contact_phone)],
    },
    {
      sql: "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      args: ["contact_email", requiredText(body.contact_email)],
    },
  ], "write");
  return json({ success: true });
}

function propertyValues(body) {
  const title = requiredText(body.title);
  const location = requiredText(body.location);
  const offerType = requiredText(body.for_sale_or_rent);
  if (!title || !location || !offerType) {
    throw new ApiError(400, "Title, location, and offer type are required.");
  }

  return {
    title,
    description: requiredText(body.description),
    price: numericValue(body.price),
    location,
    city: requiredText(body.city) || "Kigali",
    type: requiredText(body.type),
    offerType,
    beds: numericValue(body.beds),
    baths: numericValue(body.baths),
    available: body.available === "1" || body.available === "true" || body.available === 1 || body.available === true,
  };
}

async function createProperty(request, db, isPublic) {
  if (!isPublic) requireAdmin(request);
  const body = await readJson(request);
  const property = propertyValues(body);
  const images = validateImages(body.images);
  const result = await withTransaction(db, async (transaction) => {
    const insert = await transaction.execute({
      sql: `INSERT INTO properties
        (title, description, price, location, city, type, for_sale_or_rent, beds, baths, available)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        property.title,
        property.description,
        property.price,
        property.location,
        isPublic ? "Kigali" : property.city,
        property.type,
        property.offerType,
        isPublic ? 0 : property.beds,
        isPublic ? 0 : property.baths,
        isPublic ? 1 : Number(property.available),
      ],
    });
    const id = Number(insert.lastInsertRowid);
    await addImages(transaction, id, images);
    return id;
  });

  return json({ success: true, id: result });
}

async function updateProperty(request, db, idValue) {
  requireAdmin(request);
  const id = propertyIdFrom(idValue);
  const body = await readJson(request);
  const property = propertyValues(body);
  const images = validateImages(body.images);

  await withTransaction(db, async (transaction) => {
    const result = await transaction.execute({
      sql: `UPDATE properties SET title = ?, description = ?, price = ?, location = ?,
        city = ?, type = ?, for_sale_or_rent = ?, available = ?, beds = ?, baths = ?
        WHERE id = ?`,
      args: [
        property.title,
        property.description,
        property.price,
        property.location,
        property.city,
        property.type,
        property.offerType,
        Number(property.available),
        property.beds,
        property.baths,
        id,
      ],
    });
    if (result.rowsAffected === 0) {
      throw new ApiError(404, "Property not found.");
    }
    await addImages(transaction, id, images);
  });

  return json({ success: true });
}

async function listProperties(request, db) {
  const search = new URL(request.url).searchParams.get("search")?.trim() || "";
  const sql = search
    ? `SELECT * FROM properties WHERE
        instr(lower(title), lower(?)) > 0 OR instr(lower(location), lower(?)) > 0 OR
        instr(lower(type), lower(?)) > 0 OR instr(lower(for_sale_or_rent), lower(?)) > 0 OR
        instr(lower(city), lower(?)) > 0 ORDER BY created_at DESC`
    : "SELECT * FROM properties ORDER BY created_at DESC";
  const args = search ? [search, search, search, search, search] : [];
  const result = await db.execute({ sql, args });
  return json(await attachImages(db, result.rows));
}

async function getHomeProperties(db) {
  const result = await db.execute(`SELECT properties.*,
      (SELECT COUNT(*) FROM bookings WHERE bookings.property_id = properties.id) AS booking_count
    FROM properties
    ORDER BY booking_count DESC, created_at DESC`);
  const popular = result.rows.filter((property) => Number(property.booking_count) > 0).slice(0, 6);
  const popularIds = new Set(popular.map((property) => property.id));
  const recent = result.rows
    .filter((property) => Number(property.booking_count) === 0 && !popularIds.has(property.id))
    .slice(0, 6);
  const withImages = await attachImages(db, [...popular, ...recent]);
  const imagesById = new Map(withImages.map((property) => [property.id, property.images]));
  const publicProperty = ({ booking_count, ...property }) => ({
    ...property,
    images: imagesById.get(property.id) || [],
  });
  return json({
    popular: popular.map(publicProperty),
    recent: recent.map(publicProperty),
  });
}

async function getProperty(db, idValue) {
  const id = propertyIdFrom(idValue);
  const result = await db.execute({ sql: "SELECT * FROM properties WHERE id = ?", args: [id] });
  const property = result.rows[0];
  if (!property) throw new ApiError(404, "Property not found.");
  const [withImages] = await attachImages(db, [property]);
  return json(withImages);
}

async function createBooking(request, db) {
  const body = await readJson(request);
  const propertyId = propertyIdFrom(body.property_id);
  const customerName = requiredText(body.customer_name);
  const customerEmail = requiredText(body.customer_email);
  if (!customerName || !customerEmail) {
    throw new ApiError(400, "Name and email are required.");
  }

  const property = await db.execute({
    sql: "SELECT id FROM properties WHERE id = ?",
    args: [propertyId],
  });
  if (property.rows.length === 0) {
    throw new ApiError(404, "Property not found.");
  }

  const result = await db.execute({
    sql: `INSERT INTO bookings
      (property_id, customer_name, customer_email, customer_phone, message)
      VALUES (?, ?, ?, ?, ?)`,
    args: [
      propertyId,
      customerName,
      customerEmail,
      requiredText(body.customer_phone),
      requiredText(body.message),
    ],
  });
  return json({ success: true, id: Number(result.lastInsertRowid), status: "pending" });
}

async function listBookings(request, db) {
  requireAdmin(request);
  const result = await db.execute(`SELECT b.*, p.title, p.location, p.city,
      (SELECT url FROM images WHERE property_id = p.id ORDER BY id LIMIT 1) AS image_url,
      (SELECT filename FROM images WHERE property_id = p.id ORDER BY id LIMIT 1) AS image_filename
    FROM bookings b
    LEFT JOIN properties p ON p.id = b.property_id
    ORDER BY b.created_at DESC`);
  return json(result.rows.map((booking) => ({
    ...booking,
    image_url: booking.image_url ||
      (booking.image_filename ? `/uploads/${encodeURIComponent(booking.image_filename)}` : null),
  })));
}

async function confirmBooking(request, db, idValue) {
  requireAdmin(request);
  const id = propertyIdFrom(idValue);
  const result = await db.execute({
    sql: "SELECT property_id FROM bookings WHERE id = ?",
    args: [id],
  });
  const booking = result.rows[0];
  if (!booking) throw new ApiError(404, "Booking not found.");

  await db.batch([
    {
      sql: "UPDATE bookings SET status = ? WHERE id = ?",
      args: ["confirmed", id],
    },
    {
      sql: "UPDATE properties SET available = 0 WHERE id = ?",
      args: [booking.property_id],
    },
  ], "write");
  return json({ success: true });
}

async function deleteProperty(request, db, idValue) {
  requireAdmin(request);
  const id = propertyIdFrom(idValue);
  const result = await db.execute({ sql: "SELECT id FROM properties WHERE id = ?", args: [id] });
  if (result.rows.length === 0) throw new ApiError(404, "Property not found.");

  await db.batch([
    { sql: "DELETE FROM images WHERE property_id = ?", args: [id] },
    { sql: "DELETE FROM bookings WHERE property_id = ?", args: [id] },
    { sql: "DELETE FROM properties WHERE id = ?", args: [id] },
  ], "write");
  return json({ success: true });
}

async function handleImageUpload(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.startsWith("multipart/form-data") && !process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN) {
    const formData = await request.formData();
    const files = formData.getAll("files");
    if (files.length === 0 || files.length > 20) {
      throw new ApiError(400, "Choose between 1 and 20 images.");
    }

    const uploadDirectory = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadDirectory, { recursive: true });
    const uploaded = [];
    for (const file of files) {
      if (typeof file.arrayBuffer !== "function" || !allowedImageTypes.has(file.type)) {
        throw new ApiError(400, "Only JPEG, PNG, WebP, GIF, and AVIF images are allowed.");
      }
      if (file.size > MAX_IMAGE_SIZE) {
        throw new ApiError(400, "Each image must be 8 MB or smaller.");
      }
      const extension = path.extname(file.name).replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10);
      const filename = `${crypto.randomUUID()}${extension}`;
      await fs.writeFile(
        path.join(uploadDirectory, filename),
        Buffer.from(await file.arrayBuffer()),
        { flag: "wx" },
      );
      uploaded.push({ url: `/uploads/${filename}`, pathname: filename });
    }
    return json(uploaded);
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new ApiError(503, "Connect a Vercel Blob store with a read-write token to enable property photo uploads.");
  }

  const body = await readJson(request);
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith("properties/")) {
          throw new Error("Property photos must use the properties path.");
        }
        if (request.headers.has("authorization")) {
          requireAdmin(request);
        }
        return {
          allowedContentTypes: [...allowedImageTypes],
          maximumSizeInBytes: MAX_IMAGE_SIZE,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {},
    });
    return json(result);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("Vercel Blob upload token request failed:", error);
    throw new ApiError(400, error.message || "Unable to authorize this image upload.");
  }
}

const methods = {
  GET: async (request, db, parts) => {
    if (parts.length === 1 && parts[0] === "settings") return getSettings(db);
    if (parts.length === 1 && parts[0] === "properties") return listProperties(request, db);
    if (parts.length === 1 && parts[0] === "home-properties") return getHomeProperties(db);
    if (parts.length === 1 && parts[0] === "bookings") return listBookings(request, db);
    if (parts.length === 2 && parts[0] === "properties") return getProperty(db, parts[1]);
    throw new ApiError(404, "API endpoint not found.");
  },
  POST: async (request, db, parts) => {
    if (parts.length === 2 && parts[0] === "admin" && parts[1] === "signup") {
      return signup(request, db);
    }
    if (parts.length === 2 && parts[0] === "admin" && parts[1] === "login") return login(request, db);
    if (parts.length === 2 && parts[0] === "admin" && parts[1] === "forgot-password") {
      return requestPasswordReset(request, db);
    }
    if (parts.length === 2 && parts[0] === "admin" && parts[1] === "reset-password") {
      return resetPassword(request, db);
    }
    if (parts.length === 1 && parts[0] === "properties") return createProperty(request, db, false);
    if (parts.length === 2 && parts[0] === "properties" && parts[1] === "public") {
      return createProperty(request, db, true);
    }
    if (parts.length === 1 && parts[0] === "bookings") return createBooking(request, db);
    throw new ApiError(404, "API endpoint not found.");
  },
  PUT: async (request, db, parts) => {
    if (parts.length === 1 && parts[0] === "settings") return saveSettings(request, db);
    if (parts.length === 2 && parts[0] === "properties") {
      return updateProperty(request, db, parts[1]);
    }
    if (parts.length === 3 && parts[0] === "bookings" && parts[2] === "confirm") {
      return confirmBooking(request, db, parts[1]);
    }
    throw new ApiError(404, "API endpoint not found.");
  },
  DELETE: async (request, db, parts) => {
    if (parts.length === 2 && parts[0] === "properties") {
      return deleteProperty(request, db, parts[1]);
    }
    throw new ApiError(404, "API endpoint not found.");
  },
};

export async function handleApiRequest(request) {
  const parts = new URL(request.url).pathname.split("/").filter(Boolean).slice(1);
  try {
    if (parts.length === 1 && parts[0] === "blob-upload" && request.method === "GET") {
      if (process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN) {
        throw new ApiError(503, "Connect a Vercel Blob store with a read-write token to enable property photo uploads.");
      }
      return json({ mode: !process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN ? "local" : "blob" });
    }
    if (parts.length === 1 && parts[0] === "blob-upload" && request.method === "POST") {
      return await handleImageUpload(request);
    }
    if (parts.length === 1 && parts[0] === "blob-upload") {
      return json({ error: "Method not allowed." }, 405);
    }

    const handler = methods[request.method];
    if (!handler) return json({ error: "Method not allowed." }, 405);
    const db = await initializeDatabase();
    return await handler(request, db, parts);
  } catch (error) {
    return handleApiError(error);
  }
}
