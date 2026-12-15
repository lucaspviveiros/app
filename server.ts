import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createSeedData } from './src/data/seedCaixinha.ts';
import {
  evaluateMemberStatus,
  normalizeMemberStatus,
  roundCurrency,
} from './src/lib/calculations.ts';
import type {
  CaixinhaConfig,
  CaixinhaExpense,
  CaixinhaMember,
  MemberEntry,
  MemberStatus,
  MonthSummary,
} from './src/types/caixinha.ts';

interface AdminCredentialRecord {
  username: 'ADM';
  salt: string;
  hash: string;
  claimedAt: string;
}

interface PersistedDatabase {
  version: number;
  adminAuth: AdminCredentialRecord | null;
  config: CaixinhaConfig;
  members: CaixinhaMember[];
  summaries: Record<string, MonthSummary>;
  expenses: CaixinhaExpense[];
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'caixinha-db.json');
const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_MONTH_RE = /^20[0-9]{2}-(0[1-9]|1[0-2])$/;

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const sseClients = new Set<Response>();

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function safeEqualStrings(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function verifyScryptPassword(password: string, record: AdminCredentialRecord): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signAdminToken(): string {
  const payload = {
    sub: 'ADM',
    role: 'adm',
    exp: Date.now() + TOKEN_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyAdminToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    return (
      decoded.sub === 'ADM' &&
      decoded.role === 'adm' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function loadOrCreateDatabase(): PersistedDatabase {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
      if (parsed && parsed.config && Array.isArray(parsed.members)) {
        return {
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          adminAuth: parsed.adminAuth ?? null,
          config: parsed.config,
          members: parsed.members,
          summaries: parsed.summaries ?? {},
          expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
        };
      }
    } catch (err) {
      console.error('Failed to read database file, falling back to seed:', err);
    }
  }

  const seeded = createSeedData('server-adm');
  const initialDb: PersistedDatabase = {
    version: 1,
    adminAuth: null,
    config: seeded.config,
    members: seeded.members,
    summaries: seeded.summaries,
    expenses: seeded.expenses,
  };
  saveDatabaseToDisk(initialDb);
  return initialDb;
}

function saveDatabaseToDisk(db: PersistedDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${DB_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE);
}

let db = loadOrCreateDatabase();

function broadcastUpdate(): void {
  const payload = `data: ${JSON.stringify({ type: 'updated', version: db.version })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function commitDbMutation(): void {
  db.version += 1;
  saveDatabaseToDisk(db);
  broadcastUpdate();
}

function getLatestTwoActiveMonths(members: CaixinhaMember[]): {
  currentMonthKey: string;
  previousMonthKey: string | null;
} {
  const activeMonthKeys = new Set<string>();
  for (const m of members) {
    for (const [mk, entry] of Object.entries(m.entries)) {
      if (entry.kind === 'pg' || (entry.kind === 'value' && (entry.amount ?? 0) > 0)) {
        activeMonthKeys.add(mk);
      }
    }
  }
  const sorted = Array.from(activeMonthKeys).sort();
  if (sorted.length === 0) {
    return { currentMonthKey: '2026-12', previousMonthKey: '2026-11' };
  }
  const currentMonthKey = sorted[sorted.length - 1];
  const [yStr, mStr] = currentMonthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const prevY = m === 1 ? y - 1 : y;
  const prevM = m === 1 ? 12 : m - 1;
  return {
    currentMonthKey,
    previousMonthKey: `${prevY}-${String(prevM).padStart(2, '0')}`,
  };
}

function sanitizeDataForClient(isAdmin: boolean) {
  return {
    version: db.version,
    isAdmin,
    config: db.config,
    members: db.members.map((m) => ({
      id: m.id,
      ownerId: isAdmin ? m.ownerId : 'viewer',
      caixinhaId: m.caixinhaId,
      // Strictly strip PII member names when caller is not authenticated as ADM
      name: isAdmin ? m.name : '',
      matricula: m.matricula,
      order: m.order,
      status: normalizeMemberStatus(m.status),
      entries: m.entries,
    })),
    summaries: db.summaries,
    expenses: db.expenses,
  };
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record || record.resetAt <= now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  record.count += 1;
  return record.count > 20;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!verifyAdminToken(req.headers.authorization)) {
    res.status(401).json({ error: 'Acesso restrito ao usuário ADM.' });
    return;
  }
  next();
}

function parseValidEntry(raw: unknown): MemberEntry | null | 'invalid' {
  if (raw === null) return null;
  if (!raw || typeof raw !== 'object') return 'invalid';
  const candidate = raw as { kind?: unknown; amount?: unknown };
  if (candidate.kind === 'value') {
    if (typeof candidate.amount !== 'number' || !Number.isFinite(candidate.amount)) {
      return 'invalid';
    }
    return { kind: 'value', amount: roundCurrency(candidate.amount) };
  }
  if (
    candidate.kind === 'pg' ||
    candidate.kind === 'x' ||
    candidate.kind === 'xx' ||
    candidate.kind === 'inactive'
  ) {
    return { kind: candidate.kind };
  }
  return 'invalid';
}

function isValidStatus(raw: unknown): raw is MemberStatus {
  return raw === 'active' || raw === 'not_contributed' || raw === 'dismissed';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/auth/status', (req, res) => {
    const envConfigured = Boolean(getEnvPasscode());
    const passwordClaimed = Boolean(db.adminAuth);
    const isAdmin = verifyAdminToken(req.headers.authorization);
    res.json({
      envConfigured,
      passwordClaimed,
      isAdmin,
      usernameHint: 'ADM',
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const envPasscode = getEnvPasscode();
    if (envPasscode || db.adminAuth) {
      res.status(409).json({
        error: 'A senha do usuário ADM já foi configurada.',
      });
      return;
    }

    const body = (req.body || {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim().toUpperCase() : '';
    const password = typeof body.password === 'string' ? body.password.trim() : '';

    if (username !== 'ADM') {
      res.status(400).json({ error: 'O usuário administrativo deve ser ADM.' });
      return;
    }
    if (password.length < 4 || password.length > 64) {
      res.status(400).json({ error: 'A senha deve ter entre 4 e 64 caracteres.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);
    db.adminAuth = {
      username: 'ADM',
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    saveDatabaseToDisk(db);

    const token = signAdminToken();
    res.json({ token, role: 'adm', username: 'ADM' });
  });

  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde 1 minuto e tente novamente.' });
      return;
    }

    const envPasscode = getEnvPasscode();
    if (!envPasscode && !db.adminAuth) {
      res.status(409).json({
        error: 'Senha do ADM ainda não configurada.',
        needsSetup: true,
      });
      return;
    }

    const body = (req.body || {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim().toUpperCase() : '';
    const password = typeof body.password === 'string' ? body.password.trim() : '';

    if (username !== 'ADM' || !password) {
      res.status(401).json({ error: 'Usuário ou senha inválidos.' });
      return;
    }

    const valid = envPasscode
      ? safeEqualStrings(password, envPasscode)
      : Boolean(db.adminAuth && verifyScryptPassword(password, db.adminAuth));

    if (!valid) {
      res.status(401).json({ error: 'Usuário ou senha inválidos.' });
      return;
    }

    const token = signAdminToken();
    res.json({ token, role: 'adm', username: 'ADM' });
  });

  app.get('/api/caixinha', (req, res) => {
    const isAdmin = verifyAdminToken(req.headers.authorization);
    res.setHeader('Cache-Control', 'no-store');
    res.json(sanitizeDataForClient(isAdmin));
  });

  app.get('/api/caixinha/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify({ type: 'connected', version: db.version })}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  app.put('/api/caixinha/config', requireAdmin, (req, res) => {
    const body = (req.body || {}) as { initialBalance?: unknown; name?: unknown };
    if (body.initialBalance !== undefined) {
      if (typeof body.initialBalance !== 'number' || !Number.isFinite(body.initialBalance)) {
        res.status(400).json({ error: 'Saldo inicial inválido.' });
        return;
      }
      db.config = {
        ...db.config,
        initialBalance: roundCurrency(body.initialBalance),
      };
    }
    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100) {
        res.status(400).json({ error: 'Nome da Caixinha inválido.' });
        return;
      }
      db.config = {
        ...db.config,
        name: body.name.trim().slice(0, 100),
      };
    }
    commitDbMutation();
    res.json(sanitizeDataForClient(true));
  });

  app.put('/api/caixinha/members/:memberId/cell', requireAdmin, (req, res) => {
    const { memberId } = req.params;
    if (!VALID_ID_RE.test(memberId)) {
      res.status(400).json({ error: 'Identificador de integrante inválido.' });
      return;
    }

    const body = (req.body || {}) as { monthKey?: unknown; entry?: unknown };
    if (typeof body.monthKey !== 'string' || !VALID_MONTH_RE.test(body.monthKey)) {
      res.status(400).json({ error: 'Mês de referência inválido.' });
      return;
    }

    const parsedEntry = parseValidEntry(body.entry);
    if (parsedEntry === 'invalid') {
      res.status(400).json({ error: 'Valor de lançamento inválido.' });
      return;
    }

    const target = db.members.find((m) => m.id === memberId);
    if (!target) {
      res.status(404).json({ error: 'Integrante não encontrado.' });
      return;
    }

    const nextEntries = { ...target.entries };
    if (parsedEntry === null) {
      delete nextEntries[body.monthKey];
    } else {
      nextEntries[body.monthKey] = parsedEntry;
    }

    const updatedMembers = db.members.map((m) =>
      m.id === memberId ? { ...m, entries: nextEntries } : m
    );
    const { currentMonthKey, previousMonthKey } = getLatestTwoActiveMonths(updatedMembers);
    let nextStatus = target.status;
    if (
      target.status !== 'dismissed' &&
      (body.monthKey === currentMonthKey || body.monthKey === previousMonthKey)
    ) {
      nextStatus = evaluateMemberStatus(
        { status: target.status, entries: nextEntries },
        currentMonthKey,
        previousMonthKey
      );
    }

    db.members = db.members.map((m) =>
      m.id === memberId ? { ...m, entries: nextEntries, status: nextStatus } : m
    );
    commitDbMutation();
    res.json(sanitizeDataForClient(true));
  });

  app.patch('/api/caixinha/members/:memberId/status', requireAdmin, (req, res) => {
    const { memberId } = req.params;
    if (!VALID_ID_RE.test(memberId)) {
      res.status(400).json({ error: 'Identificador de integrante inválido.' });
      return;
    }

    const body = (req.body || {}) as { status?: unknown };
    if (!isValidStatus(body.status)) {
      res.status(400).json({ error: 'Situação inválida.' });
      return;
    }

    const exists = db.members.some((m) => m.id === memberId);
    if (!exists) {
      res.status(404).json({ error: 'Integrante não encontrado.' });
      return;
    }

    db.members = db.members.map((m) =>
      m.id === memberId ? { ...m, status: body.status as MemberStatus } : m
    );
    commitDbMutation();
    res.json(sanitizeDataForClient(true));
  });

  app.post('/api/caixinha/members', requireAdmin, (req, res) => {
    const body = (req.body || {}) as {
      name?: unknown;
      matricula?: unknown;
      status?: unknown;
    };
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const matricula =
      typeof body.matricula === 'string' ? body.matricula.trim().slice(0, 30) : '';
    const status = isValidStatus(body.status) ? body.status : 'active';

    if (!name) {
      res.status(400).json({ error: 'Nome do integrante é obrigatório.' });
      return;
    }

    const maxOrder = db.members.reduce((acc, m) => Math.max(acc, m.order), 0);
    const newMember: CaixinhaMember = {
      id: `m_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      ownerId: 'server-adm',
      caixinhaId: db.config.id,
      name,
      matricula,
      order: maxOrder + 1,
      status,
      entries: {},
    };
    db.members = [...db.members, newMember];
    commitDbMutation();
    res.status(201).json(sanitizeDataForClient(true));
  });

  app.put('/api/caixinha/members/:memberId', requireAdmin, (req, res) => {
    const { memberId } = req.params;
    if (!VALID_ID_RE.test(memberId)) {
      res.status(400).json({ error: 'Identificador de integrante inválido.' });
      return;
    }

    const body = (req.body || {}) as {
      name?: unknown;
      matricula?: unknown;
      status?: unknown;
    };
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const matricula =
      typeof body.matricula === 'string' ? body.matricula.trim().slice(0, 30) : '';
    const status = isValidStatus(body.status) ? body.status : 'active';

    if (!name) {
      res.status(400).json({ error: 'Nome do integrante é obrigatório.' });
      return;
    }

    const exists = db.members.some((m) => m.id === memberId);
    if (!exists) {
      res.status(404).json({ error: 'Integrante não encontrado.' });
      return;
    }

    db.members = db.members.map((m) =>
      m.id === memberId ? { ...m, name, matricula, status } : m
    );
    commitDbMutation();
    res.json(sanitizeDataForClient(true));
  });

  app.delete('/api/caixinha/members/:memberId', requireAdmin, (req, res) => {
    const { memberId } = req.params;
    if (!VALID_ID_RE.test(memberId)) {
      res.status(400).json({ error: 'Identificador de integrante inválido.' });
      return;
    }
    db.members = db.members.filter((m) => m.id !== memberId);
    commitDbMutation();
    res.json(sanitizeDataForClient(true));
  });

  app.put('/api/caixinha/summaries/:monthKey', requireAdmin, (req, res) => {
    const { monthKey } = req.params;
    if (!VALID_MONTH_RE.test(monthKey)) {
      res.status(400).json({ error: 'Mês inválido.' });
      return;
    }

    const body = (req.body || {}) as { extras?: unknown; juros?: unknown; notes?: unknown };
    const existing = db.summaries[monthKey];

    let nextExtras = existing?.extras ?? 0;
    if (body.extras !== undefined) {
      if (typeof body.extras !== 'number' || !Number.isFinite(body.extras)) {
        res.status(400).json({ error: 'Valor de Extras inválido.' });
        return;
      }
      nextExtras = roundCurrency(body.extras);
    }

    let nextJuros = existing?.juros ?? 0;
    if (body.juros !== undefined) {
      if (typeof body.juros !== 'number' || !Number.isFinite(body.juros)) {
        res.status(400).json({ error: 'Valor de Juros inválido.' });
        return;
      }
      nextJuros = roundCurrency(body.juros);
    }

    const nextNotes =
      typeof body.notes === 'string'
        ? body.notes.slice(0, 300)
        : (existing?.notes ?? '').slice(0, 300);

    db.summaries = {
      ...db.summaries,
      [monthKey]: {
        id: monthKey,
        ownerId: 'server-adm',
        caixinhaId: db.config.id,
        monthKey,
        extras: nextExtras,
        juros: nextJuros,
        ...(existing?.previousBalanceOverride !== undefined
          ? { previousBalanceOverride: existing.previousBalanceOverride }
          : {}),
        notes: nextNotes,
      },
    };
    commitDbMutation();
    res.json(sanitizeDataForClient(true));
  });

  app.post('/api/caixinha/expenses', requireAdmin, (req, res) => {
    const body = (req.body || {}) as {
      monthKey?: unknown;
      description?: unknown;
      amount?: unknown;
      category?: unknown;
    };
    if (typeof body.monthKey !== 'string' || !VALID_MONTH_RE.test(body.monthKey)) {
      res.status(400).json({ error: 'Mês do gasto inválido.' });
      return;
    }
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 140) : '';
    const category =
      typeof body.category === 'string' ? body.category.trim().slice(0, 40) : 'Geral';
    if (!description) {
      res.status(400).json({ error: 'Descrição do gasto é obrigatória.' });
      return;
    }
    if (typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount <= 0) {
      res.status(400).json({ error: 'Valor do gasto inválido.' });
      return;
    }

    const expense: CaixinhaExpense = {
      id: `exp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      ownerId: 'server-adm',
      caixinhaId: db.config.id,
      monthKey: body.monthKey,
      description,
      amount: roundCurrency(body.amount),
      category: category || 'Geral',
    };

    db.expenses = [...db.expenses, expense];
    commitDbMutation();
    res.status(201).json(sanitizeDataForClient(true));
  });

  app.put('/api/caixinha/expenses/:expenseId', requireAdmin, (req, res) => {
    const { expenseId } = req.params;
    if (!VALID_ID_RE.test(expenseId)) {
      res.status(400).json({ error: 'Identificador de gasto inválido.' });
      return;
    }
    const target = db.expenses.find((e) => e.id === expenseId);
    if (!target) {
      res.status(404).json({ error: 'Gasto não encontrado.' });
      return;
    }

    const body = (req.body || {}) as {
      monthKey?: unknown;
      description?: unknown;
      amount?: unknown;
      category?: unknown;
    };

    const nextMonth =
      typeof body.monthKey === 'string' && VALID_MONTH_RE.test(body.monthKey)
        ? body.monthKey
        : target.monthKey;
    const nextDesc =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim().slice(0, 140)
        : target.description;
    const nextCat =
      typeof body.category === 'string' && body.category.trim()
        ? body.category.trim().slice(0, 40)
        : target.category;
    let nextAmount = target.amount;
    if (body.amount !== undefined) {
      if (typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount <= 0) {
        res.status(400).json({ error: 'Valor do gasto inválido.' });
        return;
      }
      nextAmount = roundCurrency(body.amount);
    }

    db.expenses = db.expenses.map((e) =>
      e.id === expenseId
        ? { ...e, monthKey: nextMonth, description: nextDesc, category: nextCat, amount: nextAmount }
        : e
    );
    commitDbMutation();
    res.json(sanitizeDataForClient(true));
  });

  app.delete('/api/caixinha/expenses/:expenseId', requireAdmin, (req, res) => {
    const { expenseId } = req.params;
    if (!VALID_ID_RE.test(expenseId)) {
      res.status(400).json({ error: 'Identificador de gasto inválido.' });
      return;
    }
    db.expenses = db.expenses.filter((e) => e.id !== expenseId);
    commitDbMutation();
    res.json(sanitizeDataForClient(true));
  });

  app.post('/api/caixinha/restore-seed', requireAdmin, (_req, res) => {
    const seeded = createSeedData('server-adm');
    db.config = seeded.config;
    db.members = seeded.members;
    db.summaries = seeded.summaries;
    db.expenses = seeded.expenses;
    commitDbMutation();
    res.json(sanitizeDataForClient(true));
  });

  app.post('/api/caixinha/import-snapshot', requireAdmin, (req, res) => {
    const body = (req.body || {}) as {
      config?: CaixinhaConfig;
      members?: CaixinhaMember[];
      summaries?: Record<string, MonthSummary>;
      expenses?: CaixinhaExpense[];
    };
    if (!body.config || !Array.isArray(body.members) || !Array.isArray(body.expenses)) {
      res.status(400).json({ error: 'Snapshot inválido.' });
      return;
    }
    db.config = {
      id: VALID_ID_RE.test(body.config.id) ? body.config.id : db.config.id,
      ownerId: 'server-adm',
      name: String(body.config.name || db.config.name).slice(0, 100),
      initialBalance: Number(body.config.initialBalance ?? db.config.initialBalance),
      startMonth: VALID_MONTH_RE.test(body.config.startMonth)
        ? body.config.startMonth
        : db.config.startMonth,
    };
    db.members = body.members.map((m, idx) => ({
      id: VALID_ID_RE.test(m.id) ? m.id : `m_${idx + 1}`,
      ownerId: 'server-adm',
      caixinhaId: db.config.id,
      name: String(m.name || '').trim().slice(0, 80),
      matricula: String(m.matricula || '').trim().slice(0, 30),
      order: Number(m.order ?? idx + 1),
      status: normalizeMemberStatus(m.status),
      entries: m.entries ?? {},
    }));
    db.summaries = body.summaries && typeof body.summaries === 'object' ? body.summaries : {};
    db.expenses = body.expenses.map((e, idx) => ({
      id: VALID_ID_RE.test(e.id) ? e.id : `exp_${idx + 1}`,
      ownerId: 'server-adm',
      caixinhaId: db.config.id,
      monthKey: VALID_MONTH_RE.test(e.monthKey) ? e.monthKey : '2025-09',
      description: String(e.description || 'Gasto').trim().slice(0, 140),
      amount: roundCurrency(Number(e.amount ?? 0)),
      category: String(e.category || 'Geral').trim().slice(0, 40),
    }));
    commitDbMutation();
    res.json(sanitizeDataForClient(true));
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Caixinha Oeste RJ4 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
