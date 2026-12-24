import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  deletePackingSlipById,
  exportWorkspaceBackup,
  getDraftForSupplier,
  getOrCreateUser,
  listMasterPartsForSupplier,
  listPackingSlips,
  listSuppliers,
  replaceMasterPartsForSupplier,
  saveDraftForSupplier,
  upsertPackingSlip,
  upsertSuppliersBulk,
  verifySupplierLogin,
} from './src/db/repository.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Ensure owner user row exists on every authenticated API call
  app.use('/api', requireAuth, async (req: AuthRequest, res, next) => {
    try {
      await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      next();
    } catch (error) {
      console.error('Failed to sync authenticated user:', error);
      res.status(500).json({ error: 'Unable to sync account. Please try again.' });
    }
  });

  // Suppliers list (never exposes pin_hash)
  app.get('/api/suppliers', async (req: AuthRequest, res) => {
    try {
      const rows = await listSuppliers(req.user!.uid);
      res.json({ suppliers: rows });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load suppliers';
      res.status(500).json({ error: message });
    }
  });

  // Verify Supplier / Admin Username + 4-Digit PIN
  app.post('/api/suppliers/verify-pin', async (req: AuthRequest, res) => {
    try {
      const { username, pin } = req.body ?? {};
      if (typeof username !== 'string' || typeof pin !== 'string') {
        res.status(400).json({ error: 'Username and 4-digit PIN are required.' });
        return;
      }
      const matched = await verifySupplierLogin(req.user!.uid, username, pin);
      if (!matched) {
        res.status(401).json({ error: 'Invalid Username or 4-digit PIN.' });
        return;
      }
      res.json({ supplier: matched });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login verification failed';
      res.status(500).json({ error: message });
    }
  });

  // Bulk upsert/sync supplier accounts
  app.put('/api/suppliers', async (req: AuthRequest, res) => {
    try {
      const { accounts } = req.body ?? {};
      if (!Array.isArray(accounts)) {
        res.status(400).json({ error: 'Invalid accounts payload.' });
        return;
      }
      const updated = await upsertSuppliersBulk(req.user!.uid, accounts);
      res.json({ suppliers: updated });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save suppliers';
      res.status(500).json({ error: message });
    }
  });

  // Master Parts for a specific supplierId
  app.get('/api/master-parts', async (req: AuthRequest, res) => {
    try {
      const supplierId = String(req.query.supplierId || '').trim();
      if (!supplierId) {
        res.status(400).json({ error: 'supplierId is required.' });
        return;
      }
      const parts = await listMasterPartsForSupplier(req.user!.uid, supplierId);
      res.json({ parts });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load master parts';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/master-parts', async (req: AuthRequest, res) => {
    try {
      const { supplierId, supplierUsername, parts } = req.body ?? {};
      if (typeof supplierId !== 'string' || !supplierId.trim() || !Array.isArray(parts)) {
        res.status(400).json({ error: 'Invalid master parts payload.' });
        return;
      }
      const saved = await replaceMasterPartsForSupplier(
        req.user!.uid,
        supplierId.trim(),
        String(supplierUsername || supplierId),
        parts
      );
      res.json({ parts: saved });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save master parts';
      res.status(500).json({ error: message });
    }
  });

  // Packing Slips (pass supplierId for supplier scope, omit for Admin all-slips view)
  app.get('/api/packing-slips', async (req: AuthRequest, res) => {
    try {
      const supplierId = req.query.supplierId ? String(req.query.supplierId).trim() : undefined;
      const slips = await listPackingSlips(req.user!.uid, supplierId || undefined);
      res.json({ slips });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load packing slips';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/packing-slips/:slipId', async (req: AuthRequest, res) => {
    try {
      const { supplierId, supplierUsername, slip } = req.body ?? {};
      if (!slip || typeof slip !== 'object' || typeof supplierId !== 'string') {
        res.status(400).json({ error: 'Invalid packing slip payload.' });
        return;
      }
      const saved = await upsertPackingSlip(
        req.user!.uid,
        supplierId.trim(),
        String(supplierUsername || supplierId),
        slip
      );
      res.json({ slip: saved });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save packing slip';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/packing-slips/:slipId', async (req: AuthRequest, res) => {
    try {
      const slipId = String(req.params.slipId || '').trim();
      if (!slipId) {
        res.status(400).json({ error: 'slipId is required.' });
        return;
      }
      await deletePackingSlipById(req.user!.uid, slipId);
      res.json({ ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete packing slip';
      res.status(500).json({ error: message });
    }
  });

  // Draft persistence per supplier
  app.get('/api/draft', async (req: AuthRequest, res) => {
    try {
      const supplierId = String(req.query.supplierId || '').trim();
      if (!supplierId) {
        res.status(400).json({ error: 'supplierId is required.' });
        return;
      }
      const draft = await getDraftForSupplier(req.user!.uid, supplierId);
      res.json({ draft });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load draft';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/draft', async (req: AuthRequest, res) => {
    try {
      const { supplierId, draft } = req.body ?? {};
      if (typeof supplierId !== 'string' || !supplierId.trim() || !draft) {
        res.status(400).json({ error: 'Invalid draft payload.' });
        return;
      }
      await saveDraftForSupplier(req.user!.uid, supplierId.trim(), draft);
      res.json({ ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save draft';
      res.status(500).json({ error: message });
    }
  });

  // Full Workspace Backup export
  app.get('/api/backup/export', async (req: AuthRequest, res) => {
    try {
      const backup = await exportWorkspaceBackup(req.user!.uid);
      res.json(backup);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to export backup';
      res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
