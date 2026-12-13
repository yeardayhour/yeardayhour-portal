import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_TEXT_LENGTH = 100_000;
const MAX_FILE_BYTES = 500 * 1024 * 1024; // 500MB matching Nginx client_max_body_size

const EXPIRY_PRESETS = {
  '10m': 10 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
};

function generateCode(existingMap) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i += 1) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    if (!existingMap.has(code)) return code;
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

function hashSecret(secret) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifySecret(secret, stored) {
  if (!stored || typeof stored !== 'string' || !stored.startsWith('scrypt:')) return false;
  const parts = stored.split(':');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const derivedBuf = crypto.scryptSync(secret, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function sanitizeDownloadFilename(name) {
  const base = path.basename(String(name || 'file')).replace(/[\r\n"\\]/g, '_').trim();
  return base || 'download';
}

export function createDropRouter({ dataDir, publicDir } = {}) {
  const resolvedDataDir = path.resolve(dataDir || path.join(__dirname, 'data'));
  const uploadsDir = path.resolve(resolvedDataDir, 'uploads');
  const indexFile = path.resolve(resolvedDataDir, 'drops.json');
  const resolvedPublicDir = path.resolve(publicDir || path.join(__dirname, 'public'));

  fs.mkdirSync(uploadsDir, { recursive: true });

  const drops = new Map();

  function loadDrops() {
    try {
      if (!fs.existsSync(indexFile)) {
        fs.writeFileSync(indexFile, JSON.stringify([]), 'utf-8');
        return;
      }
      const list = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));
      if (Array.isArray(list)) {
        for (const item of list) {
          if (item && item.code) drops.set(item.code, item);
        }
      }
    } catch (err) {
      console.error('[Drop] Failed to load drops index:', err);
    }
  }

  function saveDrops() {
    try {
      const list = Array.from(drops.values());
      fs.writeFileSync(indexFile, JSON.stringify(list, null, 2), 'utf-8');
    } catch (err) {
      console.error('[Drop] Failed to save drops index:', err);
    }
  }

  function deleteDropRecord(code) {
    const item = drops.get(code);
    if (!item) return false;
    if (item.kind === 'file' && item.storedName) {
      const targetPath = path.resolve(uploadsDir, path.basename(item.storedName));
      if (targetPath.startsWith(uploadsDir + path.sep) && fs.existsSync(targetPath)) {
        try {
          fs.unlinkSync(targetPath);
        } catch (err) {
          console.error('[Drop] Failed to unlink file:', err);
        }
      }
    }
    drops.delete(code);
    return true;
  }

  function pruneExpired() {
    const now = Date.now();
    let changed = false;
    for (const [code, item] of drops.entries()) {
      const expiredByTime = typeof item.expiresAt === 'number' && now >= item.expiresAt;
      const expiredByViews = typeof item.maxDownloads === 'number' && item.maxDownloads > 0 && item.downloads >= item.maxDownloads;
      if (expiredByTime || expiredByViews) {
        deleteDropRecord(code);
        changed = true;
      }
    }
    if (changed) saveDrops();
  }

  loadDrops();
  pruneExpired();
  const cleanupTimer = setInterval(pruneExpired, 60_000);
  if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, _file, cb) => cb(null, `${crypto.randomUUID()}.bin`),
  });

  const upload = multer({
    storage,
    limits: { fileSize: MAX_FILE_BYTES },
  });

  const router = express.Router();
  router.use(cors());
  router.use(express.json({ limit: '256kb' }));

  router.get('/api/health', (_req, res) => {
    pruneExpired();
    res.json({ ok: true, activeDrops: drops.size });
  });

  // Create Text Drop
  router.post('/api/drops/text', (req, res) => {
    pruneExpired();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 80) : '';
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    const expiryKey = EXPIRY_PRESETS[req.body?.expiry] ? req.body.expiry : '1h';
    const maxDownloadsRaw = Number(req.body?.maxDownloads || 0);
    const maxDownloads = [0, 1, 5].includes(maxDownloadsRaw) ? maxDownloadsRaw : 0;
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';

    if (!text.trim()) {
      return res.status(400).json({ error: '공유할 텍스트나 링크를 입력해 주세요.' });
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return res.status(400).json({ error: `텍스트는 최대 ${MAX_TEXT_LENGTH.toLocaleString()}자까지 지원합니다.` });
    }
    if (passcode.length > 32) {
      return res.status(400).json({ error: '비밀번호는 32자 이하로 입력해 주세요.' });
    }

    const code = generateCode(drops);
    const now = Date.now();
    const ownerToken = crypto.randomBytes(16).toString('hex');

    const record = {
      code,
      kind: 'text',
      title: title || '텍스트 메모',
      text,
      sizeBytes: Buffer.byteLength(text, 'utf-8'),
      createdAt: now,
      expiresAt: now + EXPIRY_PRESETS[expiryKey],
      expiryLabel: expiryKey,
      maxDownloads,
      downloads: 0,
      passcodeHash: passcode ? hashSecret(passcode) : null,
      ownerTokenHash: hashSecret(ownerToken),
    };

    drops.set(code, record);
    saveDrops();

    return res.status(201).json({
      code,
      kind: record.kind,
      title: record.title,
      sizeBytes: record.sizeBytes,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      maxDownloads: record.maxDownloads,
      hasPasscode: Boolean(record.passcodeHash),
      ownerToken,
    });
  });

  // Create File Drop
  router.post('/api/drops/file', (req, res) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: '파일 크기는 최대 500MB까지 업로드할 수 있습니다.' });
        }
        return res.status(400).json({ error: '파일 업로드 처리 중 오류가 발생했습니다.' });
      }

      pruneExpired();

      if (!req.file) {
        return res.status(400).json({ error: '업로드할 파일을 선택해 주세요.' });
      }

      const expiryKey = EXPIRY_PRESETS[req.body?.expiry] ? req.body.expiry : '1h';
      const maxDownloadsRaw = Number(req.body?.maxDownloads || 0);
      const maxDownloads = [0, 1, 5].includes(maxDownloadsRaw) ? maxDownloadsRaw : 0;
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 80) : '';

      if (passcode.length > 32) {
        const uploadedPath = path.resolve(uploadsDir, path.basename(req.file.filename));
        if (uploadedPath.startsWith(uploadsDir + path.sep) && fs.existsSync(uploadedPath)) {
          fs.unlinkSync(uploadedPath);
        }
        return res.status(400).json({ error: '비밀번호는 32자 이하로 입력해 주세요.' });
      }

      // Fix UTF-8 filename encoding from multer
      let originalName = req.file.originalname || 'file';
      try {
        originalName = Buffer.from(originalName, 'latin1').toString('utf8');
      } catch (_e) {}
      const cleanName = sanitizeDownloadFilename(originalName);

      const code = generateCode(drops);
      const now = Date.now();
      const ownerToken = crypto.randomBytes(16).toString('hex');

      const record = {
        code,
        kind: 'file',
        title: title || cleanName,
        originalName: cleanName,
        mimeType: req.file.mimetype || 'application/octet-stream',
        storedName: req.file.filename,
        sizeBytes: req.file.size,
        createdAt: now,
        expiresAt: now + EXPIRY_PRESETS[expiryKey],
        expiryLabel: expiryKey,
        maxDownloads,
        downloads: 0,
        passcodeHash: passcode ? hashSecret(passcode) : null,
        ownerTokenHash: hashSecret(ownerToken),
      };

      drops.set(code, record);
      saveDrops();

      return res.status(201).json({
        code,
        kind: record.kind,
        title: record.title,
        originalName: record.originalName,
        sizeBytes: record.sizeBytes,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        maxDownloads: record.maxDownloads,
        hasPasscode: Boolean(record.passcodeHash),
        ownerToken,
      });
    });
  });

  // Get Drop Metadata (without consuming view count or exposing protected text)
  router.get('/api/drops/:code', (req, res) => {
    pruneExpired();
    const code = String(req.params.code || '').trim().toUpperCase();
    const item = drops.get(code);
    if (!item) {
      return res.status(404).json({ error: '만료되었거나 존재하지 않는 코드입니다.' });
    }

    return res.json({
      code: item.code,
      kind: item.kind,
      title: item.title,
      originalName: item.originalName || null,
      mimeType: item.mimeType || null,
      sizeBytes: item.sizeBytes,
      createdAt: item.createdAt,
      expiresAt: item.expiresAt,
      maxDownloads: item.maxDownloads,
      downloads: item.downloads,
      requiresPasscode: Boolean(item.passcodeHash),
    });
  });

  // Unlock / Read Text Drop (or authorize file download)
  router.post('/api/drops/:code/open', (req, res) => {
    pruneExpired();
    const code = String(req.params.code || '').trim().toUpperCase();
    const item = drops.get(code);
    if (!item) {
      return res.status(404).json({ error: '만료되었거나 존재하지 않는 코드입니다.' });
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (item.passcodeHash && !verifySecret(passcode, item.passcodeHash)) {
      return res.status(401).json({ error: '비밀번호가 일치하지 않습니다.' });
    }

    if (item.kind === 'text') {
      item.downloads += 1;
      const exhausted = item.maxDownloads > 0 && item.downloads >= item.maxDownloads;
      const payload = {
        code: item.code,
        kind: item.kind,
        title: item.title,
        text: item.text,
        sizeBytes: item.sizeBytes,
        createdAt: item.createdAt,
        expiresAt: item.expiresAt,
        maxDownloads: item.maxDownloads,
        downloads: item.downloads,
        burnedAfterOpen: exhausted,
      };
      if (exhausted) {
        deleteDropRecord(code);
      }
      saveDrops();
      return res.json(payload);
    }

    // For files, return a short-lived signed download token if passcode protected
    const downloadToken = crypto.randomBytes(16).toString('hex');
    item.pendingTokenHash = hashSecret(downloadToken);
    item.pendingTokenExp = Date.now() + 5 * 60 * 1000;
    saveDrops();

    return res.json({
      code: item.code,
      kind: item.kind,
      title: item.title,
      originalName: item.originalName,
      sizeBytes: item.sizeBytes,
      createdAt: item.createdAt,
      expiresAt: item.expiresAt,
      maxDownloads: item.maxDownloads,
      downloads: item.downloads,
      downloadToken,
    });
  });

  // Download File Drop
  router.get('/api/drops/:code/file', (req, res) => {
    pruneExpired();
    const code = String(req.params.code || '').trim().toUpperCase();
    const item = drops.get(code);
    if (!item || item.kind !== 'file') {
      return res.status(404).json({ error: '만료되었거나 존재하지 않는 파일입니다.' });
    }

    if (item.passcodeHash) {
      const token = typeof req.query?.token === 'string' ? req.query.token : '';
      const validToken =
        token &&
        item.pendingTokenExp &&
        Date.now() <= item.pendingTokenExp &&
        verifySecret(token, item.pendingTokenHash);
      if (!validToken) {
        return res.status(401).json({ error: '비밀번호 확인 후 다운로드할 수 있습니다.' });
      }
    }

    const filePath = path.resolve(uploadsDir, path.basename(item.storedName));
    if (!filePath.startsWith(uploadsDir + path.sep) || !fs.existsSync(filePath)) {
      deleteDropRecord(code);
      saveDrops();
      return res.status(404).json({ error: '파일을 찾을 수 없습니다.' });
    }

    item.downloads += 1;
    const exhausted = item.maxDownloads > 0 && item.downloads >= item.maxDownloads;

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(item.originalName)}`
    );
    res.setHeader('Content-Type', 'application/octet-stream');

    res.sendFile(filePath, (sendErr) => {
      if (!sendErr && exhausted) {
        deleteDropRecord(code);
        saveDrops();
      } else if (!sendErr) {
        saveDrops();
      }
    });
  });

  // Delete Drop manually (via ownerToken or passcode)
  router.delete('/api/drops/:code', (req, res) => {
    pruneExpired();
    const code = String(req.params.code || '').trim().toUpperCase();
    const item = drops.get(code);
    if (!item) {
      return res.status(404).json({ error: '이미 만료되었거나 존재하지 않는 드롭입니다.' });
    }

    const ownerToken = typeof req.body?.ownerToken === 'string' ? req.body.ownerToken : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';

    const isOwner = ownerToken && verifySecret(ownerToken, item.ownerTokenHash);
    const hasValidPasscode = item.passcodeHash && passcode && verifySecret(passcode, item.passcodeHash);

    if (!isOwner && !hasValidPasscode) {
      return res.status(403).json({ error: '삭제 권한이 없습니다.' });
    }

    deleteDropRecord(code);
    saveDrops();
    return res.json({ success: true });
  });

  router.use(express.static(resolvedPublicDir));
  router.get('*', (_req, res) => {
    res.sendFile(path.join(resolvedPublicDir, 'index.html'));
  });

  return router;
}
