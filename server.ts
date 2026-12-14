import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

interface FirebaseAppletConfig {
  projectId: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = fs.existsSync(configPath)
  ? JSON.parse(fs.readFileSync(configPath, 'utf-8'))
  : { projectId: '' };

const OWNER_ADMIN_EMAIL = (process.env.OWNER_ADMIN_EMAIL || 'anilshawshaw24@gmail.com').toLowerCase();

const adminApp =
  firebaseConfig.projectId && firebaseConfig.projectId !== 'remixed-project-id'
    ? getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseConfig.projectId })
    : null;

const adminAuth = adminApp ? getAuth(adminApp) : null;

const modelsDir = path.resolve(process.cwd(), 'storage', 'models');
fs.mkdirSync(modelsDir, { recursive: true });

// In-memory active session tracking (avoids Firestore write-quota burn)
const activeSessions = new Map<string, number>();

function pruneSessions() {
  const cutoff = Date.now() - 45_000;
  for (const [sessionId, ts] of activeSessions.entries()) {
    if (ts < cutoff) activeSessions.delete(sessionId);
  }
}

interface AuthedRequest extends Request {
  ownerUid?: string;
  ownerEmail?: string;
}

async function requireOwnerAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!adminAuth) {
    res.status(503).json({ error: 'Firebase authentication is not configured on the server.' });
    return;
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    if (!decoded.email_verified || email !== OWNER_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Forbidden: Owner Admin privileges required.' });
      return;
    }
    req.ownerUid = decoded.uid;
    req.ownerEmail = email;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

const ALLOWED_EXTENSIONS = new Set(['.glb', '.gltf', '.fbx']);

function sanitizeFilename(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  const base = path
    .basename(originalName, ext)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48) || 'character';
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${base}_${stamp}_${rand}${ext}`;
}

function validateModelBuffer(ext: string, buffer: Buffer): string | null {
  if (buffer.length < 16) return 'Uploaded file is empty or too small.';
  if (ext === '.glb') {
    // GLB binary magic header: 'glTF' (0x46546C67)
    if (buffer.toString('ascii', 0, 4) !== 'glTF') {
      return 'Invalid GLB header: expected glTF binary magic bytes.';
    }
  } else if (ext === '.gltf') {
    try {
      const parsed = JSON.parse(buffer.toString('utf-8'));
      if (!parsed || typeof parsed !== 'object' || !parsed.asset) {
        return 'Invalid GLTF JSON: missing asset block.';
      }
    } catch {
      return 'Invalid GLTF file: malformed JSON.';
    }
  } else if (ext === '.fbx') {
    const head = buffer.toString('ascii', 0, 20);
    const isBinaryFbx = head.startsWith('Kaydara FBX Binary');
    const isAsciiFbx = buffer.toString('utf-8', 0, Math.min(256, buffer.length)).includes('FBXHeaderExtension');
    if (!isBinaryFbx && !isAsciiFbx) {
      return 'Invalid FBX file: unrecognized FBX header.';
    }
  }
  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB max
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('Only .glb, .gltf, and .fbx 3D model files are supported.'));
      return;
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ownerConfigured: Boolean(OWNER_ADMIN_EMAIL) });
  });

  app.post('/api/session/heartbeat', (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.slice(0, 64) : '';
    if (sessionId && /^[a-zA-Z0-9_-]+$/.test(sessionId)) {
      activeSessions.set(sessionId, Date.now());
    }
    pruneSessions();
    res.json({ activePlayers: Math.max(1, activeSessions.size) });
  });

  app.get('/api/stats/active', (_req, res) => {
    pruneSessions();
    res.json({ activePlayers: Math.max(1, activeSessions.size) });
  });

  // Protected Owner Admin routes
  app.get('/api/admin/verify', requireOwnerAdmin, (req: AuthedRequest, res) => {
    res.json({ authorized: true, email: req.ownerEmail, uid: req.ownerUid });
  });

  app.get('/api/admin/storage-stats', requireOwnerAdmin, (_req, res) => {
    pruneSessions();
    let totalBytes = 0;
    let fileCount = 0;
    if (fs.existsSync(modelsDir)) {
      for (const entry of fs.readdirSync(modelsDir)) {
        const full = path.join(modelsDir, entry);
        const stat = fs.statSync(full);
        if (stat.isFile()) {
          totalBytes += stat.size;
          fileCount += 1;
        }
      }
    }
    res.json({
      totalBytes,
      fileCount,
      activePlayers: Math.max(1, activeSessions.size),
    });
  });

  app.post('/api/admin/models/upload', requireOwnerAdmin, (req, res) => {
    upload.single('model')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No model file provided.' });
        return;
      }
      const ext = path.extname(file.originalname).toLowerCase();
      const validationError = validateModelBuffer(ext, file.buffer);
      if (validationError) {
        res.status(400).json({ error: validationError });
        return;
      }

      const safeFilename = sanitizeFilename(file.originalname);
      const targetPath = path.resolve(modelsDir, safeFilename);
      if (!targetPath.startsWith(modelsDir + path.sep)) {
        res.status(400).json({ error: 'Invalid target filename.' });
        return;
      }

      fs.writeFileSync(targetPath, file.buffer);
      res.json({
        filename: safeFilename,
        modelUrl: `/api/models/${safeFilename}`,
        fileSizeBytes: file.size,
        format: ext.slice(1),
      });
    });
  });

  app.delete('/api/admin/models/:filename', requireOwnerAdmin, (req, res) => {
    const raw = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(raw)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const resolved = path.resolve(modelsDir, raw);
    if (!resolved.startsWith(modelsDir + path.sep)) {
      res.status(403).json({ error: 'Forbidden path.' });
      return;
    }
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    res.json({ deleted: true });
  });

  // Public immutable model download endpoint with Content-Length for progress bars
  app.get('/api/models/:filename', (req, res) => {
    const raw = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(raw)) {
      res.status(400).json({ error: 'Invalid model filename.' });
      return;
    }
    const resolved = path.resolve(modelsDir, raw);
    if (!resolved.startsWith(modelsDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Model file not found.' });
      return;
    }
    const stat = fs.statSync(resolved);
    const ext = path.extname(raw).toLowerCase();
    const contentType =
      ext === '.glb'
        ? 'model/gltf-binary'
        : ext === '.gltf'
          ? 'model/gltf+json'
          : 'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(resolved).pipe(res);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Nexus District server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
