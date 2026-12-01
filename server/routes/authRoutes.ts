import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import {
  addNotification,
  db,
  uploadsAvatarDir,
} from '../db.ts';
import {
  type AuthenticatedRequest,
  hashPassword,
  requireAuth,
  sanitizeUser,
  signToken,
  verifyPassword,
} from '../auth.ts';

const router = Router();

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      cb(new Error('Chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WEBP (tối đa 2MB).'));
      return;
    }
    cb(null, true);
  },
});

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

router.post('/register', (req, res) => {
  const fullName = String(req.body?.fullName ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const studentId = String(req.body?.studentId ?? '').trim();
  const major = String(req.body?.major ?? 'Công nghệ thông tin').trim() || 'Công nghệ thông tin';
  const university = String(req.body?.university ?? 'Đại học Công nghệ').trim() || 'Đại học Công nghệ';

  if (!fullName || fullName.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập họ và tên hợp lệ (tối thiểu 2 ký tự).' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (full_name, email, password_hash, student_id, major, university)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(fullName, email, passwordHash, studentId, major, university);

  const userId = Number(result.lastInsertRowid);
  addNotification(
    userId,
    'Tạo tài khoản thành công',
    `Chào mừng ${fullName} đến với StudyMate AI. Dữ liệu học tập của bạn được bảo vệ riêng tư theo tài khoản.`
  );

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
  const user = sanitizeUser(row);
  const token = signToken(user.id, user.email);

  res.status(201).json({ token, user });
});

router.post('/login', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!email || !password) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ email và mật khẩu.' });
    return;
  }

  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as Record<string, unknown> | undefined;
  if (!row || !verifyPassword(password, String(row.password_hash ?? ''))) {
    res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
    return;
  }

  const user = sanitizeUser(row);
  const token = signToken(user.id, user.email);
  res.json({ token, user });
});

router.post('/forgot-password', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Vui lòng nhập địa chỉ email hợp lệ.' });
    return;
  }

  const userRow = db.prepare('SELECT id, full_name FROM users WHERE email = ?').get(email) as
    | { id: number; full_name: string }
    | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản nào gắn với email này.' });
    return;
  }

  const resetCode = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  db.prepare('UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0').run(userRow.id);
  db.prepare(
    `INSERT INTO password_resets (user_id, reset_code, expires_at) VALUES (?, ?, ?)`
  ).run(userRow.id, resetCode, expiresAt);

  res.json({
    message: 'Mã xác nhận đặt lại mật khẩu đã được khởi tạo (hiệu lực 15 phút).',
    localVerificationCode: resetCode,
  });
});

router.post('/reset-password', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const code = String(req.body?.code ?? '').trim();
  const newPassword = String(req.body?.newPassword ?? '');

  if (!isValidEmail(email) || !code || newPassword.length < 6) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ email, mã xác nhận và mật khẩu mới (>= 6 ký tự).' });
    return;
  }

  const userRow = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
  if (!userRow) {
    res.status(404).json({ error: 'Tài khoản không tồn tại.' });
    return;
  }

  const resetRow = db
    .prepare(
      `SELECT id, expires_at FROM password_resets
       WHERE user_id = ? AND reset_code = ? AND used = 0
       ORDER BY id DESC LIMIT 1`
    )
    .get(userRow.id, code) as { id: number; expires_at: string } | undefined;

  if (!resetRow) {
    res.status(400).json({ error: 'Mã xác nhận không đúng hoặc đã được sử dụng.' });
    return;
  }

  if (new Date(resetRow.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Mã xác nhận đã hết hạn. Vui lòng yêu cầu mã mới.' });
    return;
  }

  const nextHash = hashPassword(newPassword);
  db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(nextHash, userRow.id);
  db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);

  res.json({ message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập với mật khẩu mới.' });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

router.put('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const fullName = String(req.body?.fullName ?? req.user!.full_name).trim();
  const studentId = String(req.body?.studentId ?? req.user!.student_id).trim();
  const major = String(req.body?.major ?? req.user!.major).trim();
  const university = String(req.body?.university ?? req.user!.university).trim();
  const preferredLanguage =
    req.body?.preferredLanguage === 'en' || req.body?.preferredLanguage === 'vi'
      ? req.body.preferredLanguage
      : req.user!.preferred_language;
  const themePreference =
    req.body?.themePreference === 'dark' || req.body?.themePreference === 'light'
      ? req.body.themePreference
      : req.user!.theme_preference;

  let avatarUrl = req.user!.avatar_url;
  if (typeof req.body?.avatarUrl === 'string') {
    const candidate = req.body.avatarUrl.trim();
    if (candidate === '' || candidate.startsWith('/api/uploads/avatars/') || candidate.startsWith('preset:')) {
      avatarUrl = candidate;
    }
  }

  if (!fullName || fullName.length < 2) {
    res.status(400).json({ error: 'Họ và tên phải có ít nhất 2 ký tự.' });
    return;
  }

  db.prepare(
    `UPDATE users
     SET full_name = ?, student_id = ?, major = ?, university = ?, preferred_language = ?, theme_preference = ?, avatar_url = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(fullName, studentId, major, university, preferredLanguage, themePreference, avatarUrl, userId);

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
  res.json({ user: sanitizeUser(row), message: 'Cập nhật hồ sơ cá nhân thành công.' });
});

router.put('/password', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newPassword = String(req.body?.newPassword ?? '');

  if (!currentPassword || newPassword.length < 6) {
    res.status(400).json({ error: 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới (>= 6 ký tự).' });
    return;
  }

  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId) as { password_hash: string } | undefined;
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Mật khẩu hiện tại không chính xác.' });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(newPassword),
    userId
  );
  addNotification(userId, 'Đổi mật khẩu thành công', 'Mật khẩu tài khoản StudyMate AI của bạn đã được cập nhật.');
  res.json({ message: 'Đổi mật khẩu thành công.' });
});

router.post('/avatar', requireAuth, (req: AuthenticatedRequest, res) => {
  avatarUpload.single('avatar')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Tải ảnh đại diện thất bại.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Vui lòng chọn tệp ảnh PNG, JPG hoặc WEBP.' });
      return;
    }

    const ext =
      req.file.mimetype === 'image/png' ? '.png' : req.file.mimetype === 'image/webp' ? '.webp' : '.jpg';
    const filename = `avatar_${req.user!.id}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
    const resolvedTarget = path.resolve(uploadsAvatarDir, filename);

    if (!resolvedTarget.startsWith(uploadsAvatarDir + path.sep)) {
      res.status(400).json({ error: 'Đường dẫn tệp không hợp lệ.' });
      return;
    }

    fs.writeFileSync(resolvedTarget, req.file.buffer);
    const avatarUrl = `/api/uploads/avatars/${filename}`;

    db.prepare(`UPDATE users SET avatar_url = ?, updated_at = datetime('now') WHERE id = ?`).run(
      avatarUrl,
      req.user!.id
    );

    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
    res.json({ user: sanitizeUser(row), avatarUrl, message: 'Cập nhật ảnh đại diện thành công.' });
  });
});

router.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT id, title, message, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20')
    .all(req.user!.id);
  res.json({ notifications: rows });
});

router.put('/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ success: true });
});

router.put('/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, req.user!.id);
  res.json({ success: true });
});

export default router;
