import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { initDatabase, uploadsAvatarDir } from './server/db.ts';
import { seedSampleData } from './server/seed.ts';
import authRoutes from './server/routes/authRoutes.ts';
import studyRoutes from './server/routes/studyRoutes.ts';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

async function startServer() {
  initDatabase();
  seedSampleData();

  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Safe avatar file serving with path traversal confinement
  app.get('/api/uploads/avatars/:filename', (req, res) => {
    const rawName = path.basename(String(req.params.filename || ''));
    const resolved = path.resolve(uploadsAvatarDir, rawName);
    if (!resolved.startsWith(uploadsAvatarDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Không tìm thấy ảnh đại diện.' });
      return;
    }
    res.sendFile(resolved);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'StudyMate AI Backend' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/user', authRoutes);
  app.use('/api', studyRoutes);

  // API 404 fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Đường dẫn API không tồn tại.' });
  });

  // Global Express error handler for malformed JSON or unexpected errors
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Dữ liệu JSON gửi lên không đúng định dạng.' });
      return;
    }
    if (req.path.startsWith('/api')) {
      const msg = err instanceof Error ? err.message : 'Lỗi máy chủ nội bộ.';
      res.status(500).json({ error: msg });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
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

  app.listen(port, '0.0.0.0', () => {
    console.log(`StudyMate AI server running at http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StudyMate AI server:', err);
  process.exit(1);
});
