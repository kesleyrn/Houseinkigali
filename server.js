const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const next = require('next');

const app = express();
app.use(express.json({ limit: '1mb' }));

const PUBLIC_DIR = path.join(__dirname);
app.use('/images', express.static(path.join(PUBLIC_DIR, 'images'), { index: false }));
app.get('/index.html', (req, res) => res.redirect(301, '/'));
for (const page of ['about', 'contact', 'services', 'submit-property']) {
  app.get('/' + page + '.html', (req, res) => res.redirect(301, '/' + page));
}
app.get('/property-single.html', (req, res) => {
  const id = String(req.query.id || '');
  if (!/^\d+$/.test(id)) return res.redirect(301, '/');
  res.redirect(301, `/property/${id}`);
});
for (const page of ['login', 'signup', 'dashboard', 'properties', 'bookings', 'forgot-password', 'reset-password']) {
  app.get('/admin/' + page + '.html', (req, res) => {
    const destination = page === 'dashboard' ? '/admin' : '/admin/' + page;
    res.redirect(301, destination + req.url.slice(req.path.length));
  });
}

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);
// keep original filename with timestamp to preserve extensions and avoid collisions
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '';
    const name = path.basename(file.originalname, ext).replace(/[^a-z0-9\-]/gi, '_');
    cb(null, Date.now() + '_' + name + ext);
  }
});
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'data.db');
const db = new sqlite3.Database(DB_FILE);

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.JWT_SECRET) {
  console.warn('JWT_SECRET is not configured. Admin sessions will be invalidated when the server restarts.');
}
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.HOUSEINKIGALI_EMAIL_FROM;
const APP_URL = (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, '');
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed.'));
    }
    cb(null, true);
  }
});

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT UNIQUE,
    password TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS admin_password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(admin_id) REFERENCES admins(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS properties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    description TEXT,
    price REAL,
    location TEXT,    city TEXT,    type TEXT,
    for_sale_or_rent TEXT,
    available INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER,
    filename TEXT,
    FOREIGN KEY(property_id) REFERENCES properties(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER,
    customer_name TEXT,
    customer_email TEXT,
    customer_phone TEXT,
    message TEXT,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(property_id) REFERENCES properties(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  )`);
  db.all('PRAGMA table_info(properties)', [], (err, cols) => {
    if (!err && cols) {
      const names = cols.map(c => c.name);
      if (!names.includes('beds')) {
        db.run('ALTER TABLE properties ADD COLUMN beds INTEGER DEFAULT 0');
      }
      if (!names.includes('baths')) {
        db.run('ALTER TABLE properties ADD COLUMN baths INTEGER DEFAULT 0');
      }
      if (!names.includes('city')) {
        db.run("ALTER TABLE properties ADD COLUMN city TEXT DEFAULT 'Kigali'");
      }
    }
  });
  db.all('PRAGMA table_info(bookings)', [], (err, cols) => {
    if (!err && cols) {
      const names = cols.map(c => c.name);
      if (!names.includes('status')) {
        db.run("ALTER TABLE bookings ADD COLUMN status TEXT DEFAULT 'pending'");
      }
    }
  });
});

function generateToken(admin) {
  return jwt.sign({ id: admin.id, email: admin.email }, JWT_SECRET, { expiresIn: '8h' });
}

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: 'Missing Authorization' });
  const parts = auth.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return res.status(401).json({ error: 'Invalid Authorization' });
  const token = parts[1];
  try {
    const data = jwt.verify(token, JWT_SECRET);
    req.admin = data;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// Admin signup
app.post('/api/admin/signup', (req, res) => {
  const { name, email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  if (password.length < 12) return res.status(400).json({ error: 'Use a password with at least 12 characters.' });
  const hashed = bcrypt.hashSync(password, 10);
  const normalizedEmail = String(email).trim().toLowerCase();
  const stmt = db.prepare(`INSERT INTO admins (name,email,password)
    SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM admins)`);
  stmt.run(name || '', normalizedEmail, hashed, function (err) {
    if (err) return res.status(400).json({ error: 'Unable to create admin account.' });
    if (this.changes === 0) return res.status(403).json({ error: 'Admin registration is closed.' });
    const admin = { id: this.lastID, email: normalizedEmail };
    const token = generateToken(admin);
    res.json({ token, admin });
  });
});

// Admin login
app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  db.get('SELECT * FROM admins WHERE email = ?', [String(email).trim().toLowerCase()], (err, row) => {
    if (err) return res.status(500).json({ error: 'Unable to sign in right now.' });
    if (!row) return res.status(400).json({ error: 'Invalid credentials.' });
    if (!bcrypt.compareSync(password, row.password)) return res.status(400).json({ error: 'Invalid credentials' });
    const token = generateToken(row);
    res.json({ token, admin: { id: row.id, email: row.email, name: row.name } });
  });
});

app.post('/api/admin/forgot-password', (req, res) => {
    const email = String((req.body || {}).email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ error: 'Enter the email address for your admin account.' });
    if (!RESEND_API_KEY || !EMAIL_FROM) {
      return res.status(503).json({ error: 'Password recovery email is not configured. Please contact the site administrator.' });
    }
    db.get('SELECT id FROM admins WHERE email = ?', [email], async (err, admin) => {
      if (err) return res.status(500).json({ error: 'Unable to process the recovery request.' });
      if (!admin) return res.json({ success: true, message: 'If that email belongs to an admin, a recovery link will be sent.' });
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      db.run(
        `INSERT INTO admin_password_resets (admin_id, token_hash, expires_at)
         VALUES (?, ?, datetime('now', '+1 hour'))`,
        [admin.id, tokenHash],
        async (insertError) => {
          if (insertError) return res.status(500).json({ error: 'Unable to create a recovery link.' });
          const resetUrl = `${APP_URL}/admin/reset-password?token=${encodeURIComponent(token)}`;
          try {
            const response = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${RESEND_API_KEY}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                from: EMAIL_FROM,
                to: [email],
                subject: 'Reset your HouseInKigali admin password',
                text: `Use this link within one hour to reset your password: ${resetUrl}`
              })
            });
            if (!response.ok) {
              db.run('DELETE FROM admin_password_resets WHERE token_hash = ?', [tokenHash]);
              console.error('Password recovery email provider returned status', response.status);
              return res.status(502).json({ error: 'Could not send the recovery email. Please try again later.' });
            }
            res.json({ success: true, message: 'If that email belongs to an admin, a recovery link will be sent.' });
          } catch (sendError) {
            db.run('DELETE FROM admin_password_resets WHERE token_hash = ?', [tokenHash]);
            console.error('Password recovery email delivery failed:', sendError.message);
            res.status(502).json({ error: 'Could not send the recovery email. Please try again later.' });
          }
        }
      );
    });
  });

app.post('/api/admin/reset-password', (req, res) => {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || typeof password !== 'string' || !token || !password) {
      return res.status(400).json({ error: 'Recovery token and new password are required.' });
    }
    if (password.length < 12) return res.status(400).json({ error: 'Use a password with at least 12 characters.' });
    const tokenHash = crypto.createHash('sha256').update(String(token)).digest('hex');
    db.get(
      `SELECT admin_id FROM admin_password_resets
       WHERE token_hash = ? AND expires_at > CURRENT_TIMESTAMP`,
      [tokenHash],
      (err, reset) => {
        if (err) return res.status(500).json({ error: 'Unable to reset the password.' });
        if (!reset) return res.status(400).json({ error: 'This recovery link is invalid or has expired.' });
        const hashedPassword = bcrypt.hashSync(password, 10);
        db.run('UPDATE admins SET password = ? WHERE id = ?', [hashedPassword, reset.admin_id], (updateError) => {
          if (updateError) return res.status(500).json({ error: 'Unable to save the new password.' });
          db.run('DELETE FROM admin_password_resets WHERE admin_id = ?', [reset.admin_id], (deleteError) => {
            if (deleteError) return res.status(500).json({ error: 'Password was changed, but recovery links could not be cleared.' });
            res.json({ success: true });
        });
      }
    );
  });
});

app.get('/api/settings', (req, res) => {
  db.all('SELECT key, value FROM settings', [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Unable to load site settings.' });
    const data = rows.reduce((acc, item) => {
      acc[item.key] = item.value;
      return acc;
    }, {});
    res.json({
      contact_phone: data.contact_phone || '+250 782 359 111',
      contact_email: data.contact_email || 'houseinkigali@gmail.com'
    });
  });
});

app.put('/api/settings', authMiddleware, (req, res) => {
  const { contact_phone, contact_email } = req.body;
  db.serialize(() => {
    const stmt = db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
    stmt.run('contact_phone', contact_phone || '');
    stmt.run('contact_email', contact_email || '');
    stmt.finalize((err) => {
      if (err) return res.status(500).json({ error: 'DB error' });
      res.json({ success: true });
    });
  });
});

// Create property (admin)
app.post('/api/properties', authMiddleware, upload.array('images', 20), (req, res) => {
  const { title, description, price, location, city, type, for_sale_or_rent, beds, baths, available } = req.body;
  if (!title || !location || !for_sale_or_rent) {
    return res.status(400).json({ error: 'Title, location, and offer type are required.' });
  }
  const isAvailable = available === '1' || available === 'true' || available === 1;
  const stmt = db.prepare('INSERT INTO properties (title,description,price,location,city,type,for_sale_or_rent,beds,baths,available) VALUES (?,?,?,?,?,?,?,?,?,?)');
  stmt.run(title, description, price || 0, location, city, type, for_sale_or_rent, beds || 0, baths || 0, isAvailable ? 1 : 0, function (err) {
    if (err) return res.status(500).json({ error: 'DB error' });
    const propertyId = this.lastID;
    const files = req.files || [];
    const imgStmt = db.prepare('INSERT INTO images (property_id,filename) VALUES (?,?)');
    files.forEach(f => imgStmt.run(propertyId, path.basename(f.filename || f.path || f.originalname)));
    imgStmt.finalize(() => {
      res.json({ success: true, id: propertyId });
    });
  });
});

// Update property (admin)
app.put('/api/properties/:id', authMiddleware, upload.array('images', 20), (req, res) => {
  const id = req.params.id;
  const { title, description, price, location, city, type, for_sale_or_rent, available, beds, baths } = req.body;
  const isAvailable = available === '1' || available === 'true' || available === 1;
  db.run('UPDATE properties SET title=?,description=?,price=?,location=?,city=?,type=?,for_sale_or_rent=?,available=?,beds=?,baths=? WHERE id=?', [title, description, price, location, city, type, for_sale_or_rent, isAvailable ? 1 : 0, beds || 0, baths || 0, id], function (err) {
    if (err) return res.status(500).json({ error: 'DB error' });
    if (this.changes === 0) return res.status(404).json({ error: 'Property not found.' });
    const files = req.files || [];
    if (files.length === 0) return res.json({ success: true });
    const imgStmt = db.prepare('INSERT INTO images (property_id,filename) VALUES (?,?)');
    files.forEach(f => imgStmt.run(id, path.basename(f.filename || f.path || f.originalname)));
    imgStmt.finalize(() => res.json({ success: true }));
  });
});

// Delete property (admin)
app.delete('/api/properties/:id', authMiddleware, (req, res) => {
  const id = req.params.id;
  db.run('DELETE FROM images WHERE property_id = ?', [id]);
  db.run('DELETE FROM bookings WHERE property_id = ?', [id]);
  db.run('DELETE FROM properties WHERE id = ?', [id], function (err) {
    if (err) return res.status(500).json({ error: 'DB error' });
    res.json({ success: true });
  });
});

function attachPropertyImages(properties, callback) {
  const ids = properties.map(property => property.id);
  if (ids.length === 0) return callback(null, []);

  const placeholders = ids.map(() => '?').join(',');
  db.all(`SELECT * FROM images WHERE property_id IN (${placeholders}) ORDER BY id`, ids, (err, images) => {
    if (err) return callback(err);
    const imagesByProperty = new Map();
    images.forEach(image => {
      if (!imagesByProperty.has(image.property_id)) imagesByProperty.set(image.property_id, []);
      imagesByProperty.get(image.property_id).push({ id: image.id, url: '/uploads/' + image.filename });
    });
    callback(null, properties.map(property => ({
      ...property,
      images: imagesByProperty.get(property.id) || []
    })));
  });
}

// List properties (public)
app.get('/api/properties', (req, res) => {
  const search = req.query.search ? String(req.query.search).trim() : null;
  const sql = search
    ? 'SELECT * FROM properties WHERE instr(lower(title), lower(?)) > 0 OR instr(lower(location), lower(?)) > 0 OR instr(lower(type), lower(?)) > 0 OR instr(lower(for_sale_or_rent), lower(?)) > 0 OR instr(lower(city), lower(?)) > 0 ORDER BY created_at DESC'
    : 'SELECT * FROM properties ORDER BY created_at DESC';
  const params = search ? [search, search, search, search, search] : [];

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: 'DB error' });
    attachPropertyImages(rows, (imageError, properties) => {
      if (imageError) return res.status(500).json({ error: 'Unable to load property images.' });
      res.json(properties);
    });
  });
});

app.get('/api/home-properties', (req, res) => {
  db.all(
    `SELECT properties.*,
       (SELECT COUNT(*) FROM bookings WHERE bookings.property_id = properties.id) AS booking_count
     FROM properties
     ORDER BY booking_count DESC, created_at DESC`,
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ error: 'Unable to load homepage properties.' });
      const popular = rows.filter(property => property.booking_count > 0).slice(0, 6);
      const popularIds = new Set(popular.map(property => property.id));
      const recent = rows
        .filter(property => property.booking_count === 0 && !popularIds.has(property.id))
        .slice(0, 6);
      attachPropertyImages([...popular, ...recent], (imageError, properties) => {
        if (imageError) return res.status(500).json({ error: 'Unable to load homepage property images.' });
        const imagesById = new Map(properties.map(property => [property.id, property.images]));
        const withoutPopularityCount = property => {
          const { booking_count, ...publicProperty } = property;
          return { ...publicProperty, images: imagesById.get(property.id) || [] };
        };
        res.json({
          popular: popular.map(withoutPopularityCount),
          recent: recent.map(withoutPopularityCount)
        });
      });
    }
  );
});

// Get property by id
app.get('/api/properties/:id', (req, res) => {
  const id = req.params.id;
  db.get('SELECT * FROM properties WHERE id = ?', [id], (err, prop) => {
    if (err) return res.status(500).json({ error: 'Unable to load property details.' });
    if (!prop) return res.status(404).json({ error: 'Property not found.' });
    db.all('SELECT id,filename FROM images WHERE property_id = ?', [id], (err2, imgs) => {
      if (err2) return res.status(500).json({ error: 'Unable to load property images.' });
      prop.images = imgs.map(i => ({ id: i.id, url: '/uploads/' + i.filename }));
      res.json(prop);
    });
  });
});

// Serve image by image record id for clearer linking: /images/:id
app.get('/images/:id', (req, res) => {
  const id = req.params.id;
  db.get('SELECT filename FROM images WHERE id = ?', [id], (err, row) => {
    if (err || !row) return res.status(404).send('Not found');
    const filePath = path.join(UPLOAD_DIR, row.filename);
    if (!fs.existsSync(filePath)) return res.status(404).send('Not found');
    res.sendFile(filePath);
  });
});

// Create booking (public)
app.post('/api/bookings', (req, res) => {
  const { property_id, customer_name, customer_email, customer_phone, message } = req.body;
  if (!property_id || !customer_name || !customer_email) return res.status(400).json({ error: 'Missing fields' });
  const stmt = db.prepare('INSERT INTO bookings (property_id,customer_name,customer_email,customer_phone,message) VALUES (?,?,?,?,?)');
  stmt.run(property_id, customer_name, customer_email, customer_phone || '', message || '', function (err) {
    if (err) return res.status(500).json({ error: 'DB error' });
    res.json({ success: true, id: this.lastID, status: 'pending' });
  });
});

app.put('/api/bookings/:id/confirm', authMiddleware, (req, res) => {
  const id = req.params.id;
  db.get('SELECT property_id FROM bookings WHERE id = ?', [id], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Booking not found' });
    db.run('UPDATE bookings SET status = ? WHERE id = ?', ['confirmed', id], function (err2) {
      if (err2) return res.status(500).json({ error: 'DB error' });
      db.run('UPDATE properties SET available = 0 WHERE id = ?', [row.property_id], function (err3) {
        if (err3) return res.status(500).json({ error: 'DB error' });
        res.json({ success: true });
      });
    });
  });
});

// Public property submission (no auth)
app.post('/api/properties/public', upload.array('images', 20), (req, res) => {
  const { title, description, price, location, type, for_sale_or_rent } = req.body;
  if (!title || !location || !for_sale_or_rent) {
    return res.status(400).json({ error: 'Title, location, and offer type are required.' });
  }
  const stmt = db.prepare('INSERT INTO properties (title,description,price,location,type,for_sale_or_rent) VALUES (?,?,?,?,?,?)');
  stmt.run(title, description, price || 0, location, type, for_sale_or_rent, function (err) {
    if (err) return res.status(500).json({ error: 'DB error' });
    const propertyId = this.lastID;
    const files = req.files || [];
    const imgStmt = db.prepare('INSERT INTO images (property_id,filename) VALUES (?,?)');
    files.forEach(f => imgStmt.run(propertyId, path.basename(f.filename || f.path || f.originalname)));
    imgStmt.finalize(() => {
      res.json({ success: true, id: propertyId });
    });
  });
});

// Admin: list bookings
app.get('/api/bookings', authMiddleware, (req, res) => {
  db.all(`SELECT b.*, p.title, p.location, p.city,
    (SELECT id FROM images WHERE property_id = p.id ORDER BY id LIMIT 1) AS image_id,
    (SELECT filename FROM images WHERE property_id = p.id ORDER BY id LIMIT 1) AS image_filename
    FROM bookings b
    LEFT JOIN properties p ON p.id = b.property_id
    ORDER BY b.created_at DESC`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'DB error' });
    res.json(rows);
  });
});

// Serve uploaded images
app.use('/uploads', express.static(UPLOAD_DIR));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Each image must be 8 MB or smaller.' : 'Upload no more than 20 images.' });
  }
  if (err.message === 'Only image files are allowed.') return res.status(400).json({ error: err.message });
  console.error('Request failed:', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

const PORT = process.env.PORT || 3000;
const nextApp = next({ dev: process.env.NODE_ENV !== 'production' });
const nextHandler = nextApp.getRequestHandler();

nextApp.prepare().then(() => {
  app.all('*', (req, res) => nextHandler(req, res));
  app.listen(PORT, () => console.log('HouseInKigali listening on port', PORT));
}).catch((error) => {
  console.error('Unable to start Next.js:', error);
  process.exit(1);
});
