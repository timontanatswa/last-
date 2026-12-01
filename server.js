const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const SRC_DIR = path.join(ROOT, 'src');
const IMAGES_DIR = path.join(SRC_DIR, 'images');
const DATA_FILE = path.join(SRC_DIR, 'data.json');
const KEY_FILE = path.join(SRC_DIR, '.portal-key');
const PORTAL_DIR = path.join(ROOT, 'p', 'q1dzlL4A5wI1QvEIupCfHQ');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_JSON_BYTES = 7 * 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
};

function ensureStorage() {
  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  if (!fs.existsSync(KEY_FILE)) {
    const token = crypto.randomBytes(16).toString('base64url');
    fs.writeFileSync(KEY_FILE, token + '\n', { encoding: 'utf8', mode: 0o600 });
  }
}

function getPortalKey() {
  ensureStorage();
  return fs.readFileSync(KEY_FILE, 'utf8').trim();
}

function setPortalKey(newKey) {
  fs.writeFileSync(KEY_FILE, newKey + '\n', { encoding: 'utf8', mode: 0o600 });
}

function isValidToken(candidate) {
  if (!candidate || typeof candidate !== 'string') return false;
  const actual = getPortalKey();
  const a = Buffer.from(candidate);
  const b = Buffer.from(actual);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function readData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeData(nextData) {
  const clean = {
    headlineTop: String(nextData.headlineTop || 'Good').slice(0, 24),
    headlineBottom: String(nextData.headlineBottom || 'Luck').slice(0, 24),
    name: String(nextData.name || 'Champ').slice(0, 40),
    exam: String(nextData.exam || 'Final Exam').slice(0, 50),
    when: String(nextData.when || 'Tomorrow').slice(0, 40),
    buttonText: String(nextData.buttonText || 'Open your letter ♡').slice(0, 50),
    photo: typeof nextData.photo === 'string' && /^src\/images\/[a-zA-Z0-9._-]+$/.test(nextData.photo)
      ? nextData.photo
      : '',
    coverText: String(nextData.coverText || 'Good\nLuck!').slice(0, 60),
    backLead: String(nextData.backLead || 'You’ve').slice(0, 30),
    backText: String(nextData.backText || 'got this.').slice(0, 200),
    letterParagraphs: Array.isArray(nextData.letterParagraphs)
      ? nextData.letterParagraphs.map(p => String(p).slice(0, 1000)).filter(Boolean).slice(0, 20)
      : [],
    signature: String(nextData.signature || 'Go get it! ♡ Your biggest fan').slice(0, 80),
    theme: ['auto', 'light', 'dark'].includes(nextData.theme) ? nextData.theme : 'auto'
  };
  fs.writeFileSync(DATA_FILE, JSON.stringify(clean, null, 2) + '\n', 'utf8');
  return clean;
}

function listImages() {
  ensureStorage();
  const allowed = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
  return fs.readdirSync(IMAGES_DIR, { withFileTypes: true })
    .filter(d => d.isFile() && allowed.has(path.extname(d.name).toLowerCase()))
    .map(d => {
      const stat = fs.statSync(path.join(IMAGES_DIR, d.name));
      return {
        name: d.name,
        path: `src/images/${d.name}`,
        size: stat.size,
        mtime: stat.mtimeMs
      };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

function detectImageExtension(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') return '.gif';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return '.webp';
  return null;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function sendFile(res, filePath, cacheControl = 'no-cache', extraHeaders = {}) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const data = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': cacheControl,
    'Content-Length': data.length,
    ...extraHeaders
  });
  res.end(data);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > MAX_JSON_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendNotFound(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  // Public front-page routes
  if (req.method === 'GET') {
    if (pathname === '/' || pathname === '/index.html') {
      return sendFile(res, path.join(ROOT, 'index.html'));
    }
    if (pathname === '/good-luck-exam.html') {
      return sendFile(res, path.join(ROOT, 'good-luck-exam.html'));
    }
    if (pathname === '/style.css') {
      return sendFile(res, path.join(ROOT, 'style.css'));
    }
    if (pathname === '/script.js') {
      return sendFile(res, path.join(ROOT, 'script.js'));
    }
    if (pathname === '/src/data.json') {
      return sendFile(res, DATA_FILE, 'no-store');
    }
    if (pathname.startsWith('/src/images/')) {
      const filename = path.basename(pathname);
      if (pathname !== `/src/images/${filename}` || filename.startsWith('.')) {
        return sendNotFound(res);
      }
      const imgPath = path.join(IMAGES_DIR, filename);
      if (!fs.existsSync(imgPath) || !fs.statSync(imgPath).isFile()) {
        return sendNotFound(res);
      }
      return sendFile(res, imgPath, 'public, max-age=3600');
    }
  }

  // Unique-link portal routes: /p/<token>/ (and legacy /portal/<token> redirect)
  const portalMatch = pathname.match(/^\/(?:p|portal)\/([^/]+)(\/.*)?$/);
  if (portalMatch && req.method === 'GET') {
    const token = portalMatch[1];
    const sub = portalMatch[2] || '';
    if (!isValidToken(token)) return sendNotFound(res);

    if (pathname.startsWith('/portal/') || sub === '') {
      res.writeHead(302, { Location: `/p/${token}/` });
      return res.end();
    }
    if (sub === '/' || sub === '/index.html') {
      return sendFile(res, path.join(PORTAL_DIR, 'index.html'), 'no-store', {
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow'
      });
    }
    if (sub === '/portal.css') {
      return sendFile(res, path.join(PORTAL_DIR, 'portal.css'), 'no-store');
    }
    if (sub === '/portal.js') {
      return sendFile(res, path.join(PORTAL_DIR, 'portal.js'), 'no-store');
    }
    return sendNotFound(res);
  }

  // Unique-link portal API routes: /api/portal/<token>/...
  const apiMatch = pathname.match(/^\/api\/portal\/([^/]+)(\/.*)$/);
  if (apiMatch) {
    const token = apiMatch[1];
    const action = apiMatch[2];
    if (!isValidToken(token)) return sendJson(res, 403, { error: 'Forbidden' });

    try {
      if (req.method === 'GET' && action === '/state') {
        return sendJson(res, 200, {
          data: readData(),
          images: listImages()
        });
      }

      if (req.method === 'PUT' && action === '/data') {
        const body = await readJsonBody(req);
        const saved = writeData(body);
        return sendJson(res, 200, { data: saved });
      }

      if (req.method === 'POST' && action === '/upload') {
        const body = await readJsonBody(req);
        const rawB64 = String(body.dataBase64 || '');
        const buf = Buffer.from(rawB64, 'base64');
        if (!buf.length || buf.length > MAX_UPLOAD_BYTES) {
          return sendJson(res, 400, { error: 'Image must be between 1 byte and 5 MB.' });
        }
        const ext = detectImageExtension(buf);
        if (!ext) {
          return sendJson(res, 400, { error: 'Unsupported image format. Use PNG, JPG, WEBP, or GIF.' });
        }
        const safeBase = path.basename(String(body.filename || 'photo'), path.extname(String(body.filename || '')))
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 32) || 'photo';
        const finalName = `${safeBase}-${Date.now()}${ext}`;
        const destPath = path.join(IMAGES_DIR, finalName);
        fs.writeFileSync(destPath, buf);

        const relPath = `src/images/${finalName}`;
        let nextData = readData();
        if (body.setAsActive !== false) {
          nextData = writeData({ ...nextData, photo: relPath });
        }
        return sendJson(res, 201, {
          file: finalName,
          path: relPath,
          data: nextData,
          images: listImages()
        });
      }

      if (req.method === 'DELETE' && action.startsWith('/images/')) {
        const filename = path.basename(action.slice('/images/'.length));
        if (!filename || filename.startsWith('.') || action !== `/images/${filename}`) {
          return sendJson(res, 400, { error: 'Invalid filename' });
        }
        const target = path.join(IMAGES_DIR, filename);
        if (fs.existsSync(target) && fs.statSync(target).isFile()) {
          fs.unlinkSync(target);
        }
        let nextData = readData();
        if (nextData.photo === `src/images/${filename}`) {
          nextData = writeData({ ...nextData, photo: '' });
        }
        return sendJson(res, 200, {
          data: nextData,
          images: listImages()
        });
      }

      if (req.method === 'POST' && action === '/regenerate') {
        const nextToken = crypto.randomBytes(16).toString('base64url');
        setPortalKey(nextToken);
        console.log(`Portal link rotated -> http://localhost:${PORT}/p/${nextToken}/`);
        return sendJson(res, 200, {
          token: nextToken,
          urlPath: `/p/${nextToken}/`
        });
      }
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Bad request' });
    }
  }

  return sendNotFound(res);
});

ensureStorage();
server.listen(PORT, HOST, () => {
  const token = getPortalKey();
  console.log('');
  console.log('Good Luck Site running:');
  console.log(`  Front page : http://localhost:${PORT}/`);
  console.log(`  Edit portal: http://localhost:${PORT}/p/${token}/`);
  console.log(`  Images dir : ${IMAGES_DIR}`);
  console.log('');
});
