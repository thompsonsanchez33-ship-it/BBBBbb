import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import {
  db,
  DEFAULT_CLEARANCE_CODES,
  hashPassword,
  verifyPassword,
  generate12DigitAccountNumber,
  generateCardNumber,
  generateRefId,
} from './server/db.ts';
import {
  dispatchEmail,
  buildApprovalEmail,
  buildTransactionAlertEmail,
  buildAccountStatusEmail,
} from './server/email.ts';

const PORT = Number(process.env.PORT || 3000);
const APP_ROOT = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));

interface ClearanceSection {
  label: string;
  code: string;
}

interface AuthUser {
  id: number;
  full_name: string;
  nationality: string;
  country: string;
  state: string;
  city: string;
  house_address: string;
  cell_num: string;
  age: number;
  occupation: string;
  email: string;
  account_type: string;
  profile_picture_data: string | null;
  status: string;
  account_number: string | null;
  main_balance: number;
  crypto_balances: string;
  clearance_enabled: number;
  clearance_codes_json: string;
  created_at: string;
  approved_at: string | null;
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
  authRole?: 'user' | 'admin';
  authToken?: string;
}

export interface CryptoAssetRate {
  symbol: 'BTC' | 'ETH' | 'SOL' | 'USDT' | 'BNB' | 'XRP';
  name: string;
  priceUsd: number;
  change24h: number;
}

const FALLBACK_RATES: CryptoAssetRate[] = [
  { symbol: 'BTC', name: 'Bitcoin', priceUsd: 96420.5, change24h: 2.84 },
  { symbol: 'ETH', name: 'Ethereum', priceUsd: 3485.2, change24h: 1.92 },
  { symbol: 'SOL', name: 'Solana', priceUsd: 214.65, change24h: 4.35 },
  { symbol: 'USDT', name: 'Tether USD', priceUsd: 1.0, change24h: 0.01 },
  { symbol: 'BNB', name: 'BNB', priceUsd: 694.4, change24h: 1.47 },
  { symbol: 'XRP', name: 'Ripple', priceUsd: 2.38, change24h: -0.64 },
];

let ratesCache: { data: CryptoAssetRate[]; fetchedAt: number } = {
  data: FALLBACK_RATES,
  fetchedAt: 0,
};

async function getCryptoRates(): Promise<CryptoAssetRate[]> {
  const now = Date.now();
  if (now - ratesCache.fetchedAt < 60_000 && ratesCache.fetchedAt > 0) {
    return ratesCache.data;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,tether,binancecoin,ripple&vs_currencies=usd&include_24hr_change=true',
      { signal: controller.signal }
    );
    clearTimeout(timeout);

    if (!res.ok) throw new Error(`CoinGecko status ${res.status}`);
    const json = (await res.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;

    const mapped: CryptoAssetRate[] = [
      {
        symbol: 'BTC',
        name: 'Bitcoin',
        priceUsd: Number(json.bitcoin?.usd || FALLBACK_RATES[0].priceUsd),
        change24h: Number((json.bitcoin?.usd_24h_change ?? FALLBACK_RATES[0].change24h).toFixed(2)),
      },
      {
        symbol: 'ETH',
        name: 'Ethereum',
        priceUsd: Number(json.ethereum?.usd || FALLBACK_RATES[1].priceUsd),
        change24h: Number((json.ethereum?.usd_24h_change ?? FALLBACK_RATES[1].change24h).toFixed(2)),
      },
      {
        symbol: 'SOL',
        name: 'Solana',
        priceUsd: Number(json.solana?.usd || FALLBACK_RATES[2].priceUsd),
        change24h: Number((json.solana?.usd_24h_change ?? FALLBACK_RATES[2].change24h).toFixed(2)),
      },
      {
        symbol: 'USDT',
        name: 'Tether USD',
        priceUsd: Number(json.tether?.usd || 1.0),
        change24h: Number((json.tether?.usd_24h_change ?? 0.01).toFixed(2)),
      },
      {
        symbol: 'BNB',
        name: 'BNB',
        priceUsd: Number(json.binancecoin?.usd || FALLBACK_RATES[4].priceUsd),
        change24h: Number((json.binancecoin?.usd_24h_change ?? FALLBACK_RATES[4].change24h).toFixed(2)),
      },
      {
        symbol: 'XRP',
        name: 'Ripple',
        priceUsd: Number(json.ripple?.usd || FALLBACK_RATES[5].priceUsd),
        change24h: Number((json.ripple?.usd_24h_change ?? FALLBACK_RATES[5].change24h).toFixed(2)),
      },
    ];

    ratesCache = { data: mapped, fetchedAt: now };
    return mapped;
  } catch {
    ratesCache = { data: ratesCache.data, fetchedAt: now - 30_000 };
    return ratesCache.data;
  }
}

function validateImageDataUrl(dataUrl: unknown): string | null {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) return null;
  const trimmed = dataUrl.trim();
  const match = /^data:image\/(png|jpeg|jpg|webp)(?:;[^;,]+)*;base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const base64Body = match[2].replace(/\s+/g, '');
  if (!base64Body || base64Body.length > 12_000_000) return null;
  return `data:image/${mime};base64,${base64Body}`;
}

function parseClearanceCodes(jsonStr: string | null | undefined): ClearanceSection[] {
  try {
    const parsed = JSON.parse(jsonStr || '[]');
    if (Array.isArray(parsed) && parsed.length === 4) {
      return parsed.map((item, idx) => ({
        label: String(item?.label || DEFAULT_CLEARANCE_CODES[idx].label),
        code: String(item?.code || DEFAULT_CLEARANCE_CODES[idx].code),
      }));
    }
  } catch {
    // ignore
  }
  return DEFAULT_CLEARANCE_CODES;
}

function sanitizeUser(row: AuthUser) {
  let cryptoHoldings: Record<string, number> = { BTC: 0, ETH: 0, SOL: 0, USDT: 0, BNB: 0 };
  try {
    cryptoHoldings = JSON.parse(row.crypto_balances || '{}');
  } catch {
    cryptoHoldings = { BTC: 0, ETH: 0, SOL: 0, USDT: 0, BNB: 0 };
  }
  return {
    id: row.id,
    fullName: row.full_name,
    nationality: row.nationality,
    country: row.country,
    state: row.state,
    city: row.city,
    houseAddress: row.house_address,
    cellNum: row.cell_num,
    age: row.age,
    occupation: row.occupation,
    email: row.email,
    accountType: row.account_type,
    profilePictureData: row.profile_picture_data,
    status: row.status,
    accountNumber: row.account_number,
    mainBalance: Number(row.main_balance.toFixed(2)),
    cryptoBalances: cryptoHoldings,
    clearanceEnabled: Boolean(row.clearance_enabled),
    createdAt: row.created_at,
    approvedAt: row.approved_at,
  };
}

function createSession(userId: number | null, role: 'user' | 'admin'): string {
  const token = crypto.randomBytes(48).toString('hex');
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  db.prepare('INSERT INTO sessions (token, user_id, role, expires_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    role,
    expiresAt
  );
  return token;
}

function requireUserAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const session = db
    .prepare('SELECT token, user_id, role, expires_at FROM sessions WHERE token = ?')
    .get(token) as { token: string; user_id: number | null; role: string; expires_at: number } | undefined;

  if (!session || session.expires_at < Date.now() || session.role !== 'user' || !session.user_id) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  const user = db
    .prepare(
      `SELECT id, full_name, nationality, country, state, city, house_address, cell_num, age, occupation, email,
              account_type, profile_picture_data, status, account_number, main_balance, crypto_balances,
              clearance_enabled, clearance_codes_json, created_at, approved_at
       FROM users WHERE id = ?`
    )
    .get(session.user_id) as AuthUser | undefined;

  if (!user || user.status !== 'approved') {
    res.status(403).json({ error: 'Account is not active for banking access.' });
    return;
  }

  req.authUser = user;
  req.authRole = 'user';
  req.authToken = token;
  next();
}

function requireAdminAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }

  const session = db
    .prepare('SELECT token, role, expires_at FROM sessions WHERE token = ?')
    .get(token) as { token: string; role: string; expires_at: number } | undefined;

  if (!session || session.expires_at < Date.now() || session.role !== 'admin') {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }

  req.authRole = 'admin';
  req.authToken = token;
  next();
}

function timingSafeEqualString(a: string, b: string): boolean {
  const h1 = crypto.createHash('sha256').update(a).digest();
  const h2 = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(h1, h2);
}

function getAdminConfig() {
  const envUser = process.env.ADMIN_USERNAME?.trim() || '';
  const envPass = process.env.ADMIN_PASSWORD?.trim() || '';
  const dbUserRow = db.prepare("SELECT value FROM system_config WHERE key = 'admin_username'").get() as
    | { value: string }
    | undefined;
  const dbPassRow = db.prepare("SELECT value FROM system_config WHERE key = 'admin_password_hash'").get() as
    | { value: string }
    | undefined;

  return {
    envUser,
    envPass,
    dbUser: dbUserRow?.value || '',
    dbPassHash: dbPassRow?.value || '',
    configured: Boolean((envUser && envPass) || (dbUserRow?.value && dbPassRow?.value)),
  };
}

function executeTransferAtomic(params: {
  user: AuthUser;
  transferMode: 'local' | 'international';
  recipientName: string;
  recipientAccount: string;
  bankName: string;
  routingOrSwift: string;
  country: string;
  currency: string;
  amount: number;
  narration: string;
}) {
  const mode = params.transferMode === 'international' ? 'transfer_intl' : 'transfer_local';
  const fee = params.transferMode === 'international' ? 15 : 0;
  const totalDebit = Number((params.amount + fee).toFixed(2));
  const refId = generateRefId(params.transferMode === 'international' ? 'INT' : 'LOC');
  const now = new Date().toISOString();

  let newBalance = 0;
  let internalRecipientInfo: { email: string; fullName: string; accountNumber: string | null; newBal: number } | null = null;
  let txRecord: unknown = null;

  db.exec('BEGIN IMMEDIATE');
  try {
    const fresh = db.prepare('SELECT main_balance FROM users WHERE id = ?').get(params.user.id) as { main_balance: number };
    if (fresh.main_balance < totalDebit) {
      db.exec('ROLLBACK');
      throw new Error(`Insufficient balance. Need $${totalDebit.toLocaleString()} (including $${fee} wire fee).`);
    }

    newBalance = Number((fresh.main_balance - totalDebit).toFixed(2));
    db.prepare('UPDATE users SET main_balance = ? WHERE id = ?').run(newBalance, params.user.id);

    const insertRes = db
      .prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, ?, 'debit', ?, ?, ?, ?, ?, ?, 'completed', ?)`
      )
      .run(
        params.user.id,
        refId,
        mode,
        totalDebit,
        params.currency || 'USD',
        params.narration.trim(),
        `${params.recipientName.trim()} (${params.bankName.trim()})`,
        JSON.stringify({
          transferMode: params.transferMode,
          recipientName: params.recipientName.trim(),
          recipientAccount: params.recipientAccount.trim(),
          bankName: params.bankName.trim(),
          routingOrSwift: params.routingOrSwift.trim(),
          country: params.country.trim(),
          principalAmount: params.amount,
          wireFee: fee,
        }),
        newBalance,
        now
      );

    txRecord = db.prepare('SELECT * FROM transactions WHERE id = ?').get(Number(insertRes.lastInsertRowid));

    const internalRecipient = db
      .prepare("SELECT id, email, account_number, main_balance, full_name FROM users WHERE account_number = ? AND status = 'approved' AND id != ?")
      .get(params.recipientAccount.trim(), params.user.id) as
      | { id: number; email: string; account_number: string | null; main_balance: number; full_name: string }
      | undefined;

    if (internalRecipient) {
      const recNewBalance = Number((internalRecipient.main_balance + params.amount).toFixed(2));
      db.prepare('UPDATE users SET main_balance = ? WHERE id = ?').run(recNewBalance, internalRecipient.id);
      db.prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, ?, 'credit', ?, 'USD', ?, ?, ?, ?, 'completed', ?)`
      ).run(
        internalRecipient.id,
        `${refId}-RCV`,
        mode,
        params.amount,
        params.narration.trim(),
        `${params.user.full_name} (Acct ${params.user.account_number})`,
        JSON.stringify({ senderAccount: params.user.account_number }),
        recNewBalance,
        now
      );
      internalRecipientInfo = {
        email: internalRecipient.email,
        fullName: internalRecipient.full_name,
        accountNumber: internalRecipient.account_number,
        newBal: recNewBalance,
      };
    }

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // already rolled back
    }
    throw err;
  }

  return { refId, fee, totalDebit, newBalance, now, txRecord, internalRecipientInfo };
}

async function addDirectoryToZip(zip: JSZip, dirPath: string, zipFolderPath: string) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const customDataFolder = process.env.DATA_DIR?.trim() ? path.basename(path.resolve(process.env.DATA_DIR.trim())) : '';
  const excluded = new Set([
    'node_modules',
    'dist',
    'data',
    '.git',
    '.env',
    'server.js',
    'bun.lock',
    'bun.lockb',
    '.DS_Store',
    'ISBANK GLOBAL',
    ...(customDataFolder ? [customDataFolder] : []),
  ]);

  for (const entry of entries) {
    if (excluded.has(entry.name)) continue;
    if (/\.(db|db-wal|db-shm)$/i.test(entry.name)) continue;
    const fullPath = path.join(dirPath, entry.name);
    const relPath = zipFolderPath ? `${zipFolderPath}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      await addDirectoryToZip(zip, fullPath, relPath);
    } else if (entry.isFile()) {
      const content = fs.readFileSync(fullPath);
      zip.file(relPath, content);
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Render Health Check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'Isbank Global', timestamp: new Date().toISOString() });
  });

  // --- Crypto Market Rates ---
  app.get('/api/crypto/rates', async (_req, res) => {
    const rates = await getCryptoRates();
    res.json({ rates, updatedAt: new Date().toISOString() });
  });

  // --- Public Registration & Authentication ---
  app.post('/api/auth/register', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const fullName = String(body.fullName || '').trim();
      const nationality = String(body.nationality || '').trim();
      const country = String(body.country || '').trim();
      const state = String(body.state || '').trim();
      const city = String(body.city || '').trim();
      const houseAddress = String(body.houseAddress || '').trim();
      const cellNum = String(body.cellNum || '').trim();
      const occupation = String(body.occupation || '').trim();
      const normalizedEmail = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const accountType = String(body.accountType || '').trim();
      const parsedAge = Number(body.age);
      const rawIdDocument = body.idDocumentData ?? body.id_document_data;

      if (
        !fullName ||
        !nationality ||
        !country ||
        !state ||
        !city ||
        !houseAddress ||
        !cellNum ||
        !occupation ||
        !normalizedEmail ||
        !password ||
        !accountType
      ) {
        res.status(400).json({ error: 'All registration fields are required.' });
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }

      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }

      if (!Number.isFinite(parsedAge) || parsedAge < 18 || parsedAge > 120) {
        res.status(400).json({ error: 'Applicant must be at least 18 years old.' });
        return;
      }

      const validIdImage = validateImageDataUrl(rawIdDocument);
      if (!validIdImage) {
        res.status(400).json({ error: 'Please upload a valid photo or ID image (PNG, JPEG, or WebP).' });
        return;
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
      if (existing) {
        res.status(409).json({ error: 'An account application with this email already exists.' });
        return;
      }

      const passwordHash = hashPassword(password);
      const now = new Date().toISOString();
      const initialCrypto = JSON.stringify({ BTC: 0, ETH: 0, SOL: 0, USDT: 0, BNB: 0 });

      const result = db
        .prepare(
          `INSERT INTO users (
            full_name, nationality, country, state, city, house_address, cell_num, age, occupation,
            email, password_hash, account_type, id_document_data, status, main_balance, crypto_balances, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)`
        )
        .run(
          fullName,
          nationality,
          country,
          state,
          city,
          houseAddress,
          cellNum,
          parsedAge,
          occupation,
          normalizedEmail,
          passwordHash,
          accountType,
          validIdImage,
          initialCrypto,
          now
        );

      const statusMail = buildAccountStatusEmail({
        fullName,
        statusTitle: 'Application Received (Pending Review)',
        summary: `We have received your ${accountType} application. Our compliance team is reviewing your submitted identity document. Once approved, your 12-digit account number and activation confirmation will be sent directly to your email.`,
      });

      try {
        await dispatchEmail({
          to: normalizedEmail,
          subject: statusMail.subject,
          text: statusMail.text,
          html: statusMail.html,
          category: 'notification',
        });
      } catch (emailErr) {
        console.error('Non-fatal registration email dispatch warning:', emailErr);
      }

      res.status(201).json({
        applicationId: Number(result.lastInsertRowid),
        status: 'pending',
        email: normalizedEmail,
        message: 'Application submitted successfully. Once approved, your 12-digit account details will be sent to your email address.',
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Failed to submit application. Please retry.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = db
      .prepare(
        `SELECT id, full_name, nationality, country, state, city, house_address, cell_num, age, occupation, email,
                password_hash, account_type, profile_picture_data, status, account_number, main_balance, crypto_balances,
                clearance_enabled, clearance_codes_json, created_at, approved_at
         FROM users WHERE email = ?`
      )
      .get(normalizedEmail) as (AuthUser & { password_hash: string }) | undefined;

    if (!user || !verifyPassword(String(password), user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.status === 'pending') {
      res.status(403).json({
        code: 'PENDING_APPROVAL',
        error: 'Your application is awaiting Admin approval. Your 12-digit account details will arrive in your email once approved.',
      });
      return;
    }

    if (user.status === 'suspended') {
      res.status(403).json({
        code: 'SUSPENDED',
        error: 'Your account is currently suspended. Contact support@isbglobal.online for assistance.',
      });
      return;
    }

    if (user.status === 'rejected') {
      res.status(403).json({
        code: 'REJECTED',
        error: 'Your application was declined by Compliance. Contact support@isbglobal.online.',
      });
      return;
    }

    const token = createSession(user.id, 'user');
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireUserAuth, async (req: AuthedRequest, res) => {
    const rates = await getCryptoRates();
    res.json({ user: sanitizeUser(req.authUser!), rates });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const { email } = req.body || {};
    if (!email) {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = db.prepare('SELECT id, full_name FROM users WHERE email = ?').get(normalizedEmail) as
      | { id: number; full_name: string }
      | undefined;

    if (user) {
      const code = String(crypto.randomInt(100000, 999999));
      const expiresAt = Date.now() + 15 * 60 * 1000;
      db.prepare('INSERT INTO password_resets (email, code, expires_at, used) VALUES (?, ?, ?, 0)').run(
        normalizedEmail,
        code,
        expiresAt
      );

      const mail = buildAccountStatusEmail({
        fullName: user.full_name,
        statusTitle: `Password Reset Activation Code (${code})`,
        summary: `Use the 6-digit activation code ${code} to reset and activate your new password. This code expires in 15 minutes.`,
      });

      await dispatchEmail({
        to: normalizedEmail,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        category: 'password_reset',
      });
    }

    res.json({
      ok: true,
      message: 'If an account matches this email, a 6-digit password activation code has been dispatched to your email address.',
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const { email, code, newPassword } = req.body || {};
    if (!email || !code || !newPassword) {
      res.status(400).json({ error: 'Email, activation code, and new password are required.' });
      return;
    }

    if (String(newPassword).length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const record = db
      .prepare(
        `SELECT id, expires_at, used FROM password_resets
         WHERE email = ? AND code = ? ORDER BY id DESC LIMIT 1`
      )
      .get(normalizedEmail, String(code).trim()) as { id: number; expires_at: number; used: number } | undefined;

    if (!record || record.used === 1 || record.expires_at < Date.now()) {
      res.status(400).json({ error: 'Invalid or expired activation code.' });
      return;
    }

    const newHash = hashPassword(String(newPassword));
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE users SET password_hash = ? WHERE email = ?').run(newHash, normalizedEmail);
      db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(record.id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ ok: true, message: 'New password activated successfully. You can now sign in.' });
  });

  // --- Public Homepage Card & Loan Applications ---
  app.post('/api/public/card-apply', async (req, res) => {
    const { fullName, email, cardTier, deliveryAddress } = req.body || {};
    if (!fullName || !email || !cardTier || !deliveryAddress) {
      res.status(400).json({ error: 'Full name, email, card option, and delivery address are required.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail) as
      | { id: number }
      | undefined;

    const cardNumber = generateCardNumber(String(cardTier));
    const expiry = '09/30';
    const cvv = String(crypto.randomInt(100, 999));
    const now = new Date().toISOString();

    const limitMap: Record<string, number> = {
      'Obsidian Metal': 100000,
      'Sovereign Gold': 50000,
      EuroPlatinum: 25000,
      'Emerald Virtual': 15000,
    };

    const result = db
      .prepare(
        `INSERT INTO cards (user_id, applicant_name, applicant_email, card_tier, card_number, expiry, cvv, delivery_address, status, credit_limit, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(
        existingUser ? existingUser.id : null,
        String(fullName).trim(),
        normalizedEmail,
        String(cardTier).trim(),
        cardNumber,
        expiry,
        cvv,
        String(deliveryAddress).trim(),
        limitMap[String(cardTier)] || 25000,
        now
      );

    const mail = buildAccountStatusEmail({
      fullName: String(fullName).trim(),
      statusTitle: `${String(cardTier)} Card Application Received`,
      summary: `Your application for the Isbank Global ${String(cardTier)} Credit Card has been queued for approval. Delivery address: ${String(deliveryAddress).trim()}.`,
    });

    await dispatchEmail({
      to: normalizedEmail,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      category: 'card',
    });

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      message: `Your ${String(cardTier)} card application has been submitted. A confirmation alert has been sent to your email.`,
    });
  });

  app.post('/api/public/loan-apply', async (req, res) => {
    const { fullName, email, loanOption, amount, tenureMonths, interestRate, purpose } = req.body || {};
    if (!fullName || !email || !loanOption || !amount || !tenureMonths || !purpose) {
      res.status(400).json({ error: 'All loan application fields are required.' });
      return;
    }

    const principal = Number(amount);
    const months = Number(tenureMonths);
    const rate = Number(interestRate || 6.5);
    if (!Number.isFinite(principal) || principal <= 0 || !Number.isFinite(months) || months <= 0) {
      res.status(400).json({ error: 'Invalid loan amount or tenure.' });
      return;
    }

    const monthlyRate = rate / 100 / 12;
    const monthlyPayment =
      monthlyRate === 0
        ? principal / months
        : (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) / (Math.pow(1 + monthlyRate, months) - 1);

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail) as
      | { id: number }
      | undefined;

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO loans (user_id, applicant_name, applicant_email, loan_option, amount, tenure_months, interest_rate, monthly_payment, purpose, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
      )
      .run(
        existingUser ? existingUser.id : null,
        String(fullName).trim(),
        normalizedEmail,
        String(loanOption).trim(),
        principal,
        months,
        rate,
        Number(monthlyPayment.toFixed(2)),
        String(purpose).trim(),
        now
      );

    const mail = buildAccountStatusEmail({
      fullName: String(fullName).trim(),
      statusTitle: `${String(loanOption)} Application Received`,
      summary: `We received your ${String(loanOption)} application for $${principal.toLocaleString()} over ${months} months (${rate}% APR). Estimated monthly payment: $${monthlyPayment.toFixed(2)}.`,
    });

    await dispatchEmail({
      to: normalizedEmail,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      category: 'loan',
    });

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      monthlyPayment: Number(monthlyPayment.toFixed(2)),
      message: 'Loan application submitted for underwriting review. Confirmation sent to your email.',
    });
  });

  // --- Authenticated User Banking Operations ---
  app.post('/api/banking/add-money', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { amount, method, narration } = req.body || {};
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0 || numAmount > 10_000_000) {
      res.status(400).json({ error: 'Enter a valid deposit amount between $1 and $10,000,000.' });
      return;
    }

    const cleanNarration = String(narration || '').trim() || `Account funding via ${String(method || 'Wire Deposit')}`;
    const cleanMethod = String(method || 'Bank Wire').trim();
    const refId = generateRefId('DEP');
    const now = new Date().toISOString();

    let newBalance = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      const fresh = db.prepare('SELECT main_balance FROM users WHERE id = ?').get(user.id) as { main_balance: number };
      newBalance = Number((fresh.main_balance + numAmount).toFixed(2));
      db.prepare('UPDATE users SET main_balance = ? WHERE id = ?').run(newBalance, user.id);
      db.prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, 'add_money', 'credit', ?, 'USD', ?, ?, ?, ?, 'completed', ?)`
      ).run(
        user.id,
        refId,
        numAmount,
        cleanNarration,
        cleanMethod,
        JSON.stringify({ method: cleanMethod }),
        newBalance,
        now
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Deposit failed.' });
      return;
    }

    const alert = buildTransactionAlertEmail({
      fullName: user.full_name,
      accountNumber: user.account_number,
      actionTitle: 'Account Funding Credit',
      direction: 'credit',
      amount: numAmount,
      currency: 'USD',
      narration: cleanNarration,
      counterparty: cleanMethod,
      refId,
      balanceAfter: newBalance,
      timestampIso: now,
    });
    await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

    res.json({ refId, newBalance });
  });

  // Transfer Initiation (supports immediate or 4-stage sequential clearance security codes!)
  app.post('/api/banking/transfer', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const {
      transferMode,
      recipientName,
      recipientAccount,
      bankName,
      routingOrSwift,
      country,
      currency,
      amount,
      narration,
    } = req.body || {};

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      res.status(400).json({ error: 'Enter a valid transfer amount.' });
      return;
    }
    if (!recipientName || !recipientAccount || !bankName || !narration) {
      res.status(400).json({ error: 'Recipient details and transaction narration are required.' });
      return;
    }

    const mode: 'local' | 'international' = transferMode === 'international' ? 'international' : 'local';
    const fee = mode === 'international' ? 15 : 0;
    const totalDebit = Number((numAmount + fee).toFixed(2));

    const fresh = db.prepare('SELECT main_balance FROM users WHERE id = ?').get(user.id) as { main_balance: number };
    if (fresh.main_balance < totalDebit) {
      res.status(400).json({ error: `Insufficient balance. Need $${totalDebit.toLocaleString()} (including $${fee} wire fee).` });
      return;
    }

    const transferPayload = {
      transferMode: mode,
      recipientName: String(recipientName).trim(),
      recipientAccount: String(recipientAccount).trim(),
      bankName: String(bankName).trim(),
      routingOrSwift: String(routingOrSwift || '').trim(),
      country: String(country || user.country).trim(),
      currency: String(currency || 'USD'),
      amount: numAmount,
      narration: String(narration).trim(),
    };

    if (user.clearance_enabled === 1) {
      const codes = parseClearanceCodes(user.clearance_codes_json);
      const transferToken = crypto.randomBytes(24).toString('hex');
      const now = new Date().toISOString();
      const expiresAt = Date.now() + 20 * 60 * 1000;

      db.prepare(
        `INSERT INTO pending_transfers (token, user_id, payload_json, current_step, status, expires_at, created_at)
         VALUES (?, ?, ?, 0, 'pending', ?, ?)`
      ).run(transferToken, user.id, JSON.stringify(transferPayload), expiresAt, now);

      res.json({
        requiresClearance: true,
        transferToken,
        stepIndex: 0,
        stepLabel: codes[0].label,
        totalSteps: 4,
      });
      return;
    }

    try {
      const result = executeTransferAtomic({ user, ...transferPayload });

      const alert = buildTransactionAlertEmail({
        fullName: user.full_name,
        accountNumber: user.account_number,
        actionTitle: mode === 'international' ? 'International Wire Debit' : 'Local Transfer Debit',
        direction: 'debit',
        amount: result.totalDebit,
        currency: transferPayload.currency,
        narration: transferPayload.narration,
        counterparty: `${transferPayload.recipientName} (${transferPayload.bankName})`,
        refId: result.refId,
        balanceAfter: result.newBalance,
        timestampIso: result.now,
      });
      await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

      if (result.internalRecipientInfo) {
        const recAlert = buildTransactionAlertEmail({
          fullName: result.internalRecipientInfo.fullName,
          accountNumber: result.internalRecipientInfo.accountNumber,
          actionTitle: 'Incoming Transfer Credit',
          direction: 'credit',
          amount: transferPayload.amount,
          currency: 'USD',
          narration: transferPayload.narration,
          counterparty: `${user.full_name} (${user.account_number})`,
          refId: `${result.refId}-RCV`,
          balanceAfter: result.internalRecipientInfo.newBal,
          timestampIso: result.now,
        });
        await dispatchEmail({
          to: result.internalRecipientInfo.email,
          subject: recAlert.subject,
          text: recAlert.text,
          html: recAlert.html,
          category: 'transaction',
        });
      }

      res.json({
        requiresClearance: false,
        refId: result.refId,
        newBalance: result.newBalance,
        fee: result.fee,
        transaction: result.txRecord,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Transfer execution failed.' });
    }
  });

  // Verify 1 of 4 sequential clearance code steps
  app.post('/api/banking/transfer/verify-step', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { transferToken, code } = req.body || {};

    if (!transferToken || !code) {
      res.status(400).json({ error: 'Transfer token and security code digits are required.' });
      return;
    }

    const pending = db
      .prepare("SELECT * FROM pending_transfers WHERE token = ? AND user_id = ? AND status = 'pending'")
      .get(String(transferToken), user.id) as
      | { token: string; payload_json: string; current_step: number; expires_at: number }
      | undefined;

    if (!pending || pending.expires_at < Date.now()) {
      res.status(404).json({ error: 'Transfer authorization session expired. Please initiate transfer again.' });
      return;
    }

    const codes = parseClearanceCodes(user.clearance_codes_json);
    const currentStep = pending.current_step;
    const expectedSection = codes[currentStep];

    if (!expectedSection || !timingSafeEqualString(String(code).trim(), expectedSection.code.trim())) {
      res.status(400).json({ error: `Invalid digits for "${expectedSection?.label || 'Security Step'}". Please verify and try again.` });
      return;
    }

    if (currentStep < 3) {
      const nextStep = currentStep + 1;
      db.prepare('UPDATE pending_transfers SET current_step = ? WHERE token = ?').run(nextStep, pending.token);
      res.json({
        completed: false,
        stepIndex: nextStep,
        stepLabel: codes[nextStep].label,
        totalSteps: 4,
      });
      return;
    }

    // All 4 clearance steps verified -> Complete transfer and generate receipt!
    try {
      const payload = JSON.parse(pending.payload_json);
      const result = executeTransferAtomic({ user, ...payload });
      db.prepare("UPDATE pending_transfers SET status = 'completed', current_step = 4 WHERE token = ?").run(pending.token);

      const alert = buildTransactionAlertEmail({
        fullName: user.full_name,
        accountNumber: user.account_number,
        actionTitle: payload.transferMode === 'international' ? 'International Wire Debit' : 'Local Transfer Debit',
        direction: 'debit',
        amount: result.totalDebit,
        currency: payload.currency || 'USD',
        narration: payload.narration,
        counterparty: `${payload.recipientName} (${payload.bankName})`,
        refId: result.refId,
        balanceAfter: result.newBalance,
        timestampIso: result.now,
      });
      await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

      if (result.internalRecipientInfo) {
        const recAlert = buildTransactionAlertEmail({
          fullName: result.internalRecipientInfo.fullName,
          accountNumber: result.internalRecipientInfo.accountNumber,
          actionTitle: 'Incoming Transfer Credit',
          direction: 'credit',
          amount: payload.amount,
          currency: 'USD',
          narration: payload.narration,
          counterparty: `${user.full_name} (${user.account_number})`,
          refId: `${result.refId}-RCV`,
          balanceAfter: result.internalRecipientInfo.newBal,
          timestampIso: result.now,
        });
        await dispatchEmail({
          to: result.internalRecipientInfo.email,
          subject: recAlert.subject,
          text: recAlert.text,
          html: recAlert.html,
          category: 'transaction',
        });
      }

      res.json({
        completed: true,
        refId: result.refId,
        newBalance: result.newBalance,
        transaction: result.txRecord,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Transfer completion failed.' });
    }
  });

  app.post('/api/banking/withdraw', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { withdrawMode, sourceAsset, amount, destination, bankOrNetwork, narration } = req.body || {};
    const numAmount = Number(amount);

    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      res.status(400).json({ error: 'Enter a valid withdrawal amount.' });
      return;
    }
    if (!destination || !bankOrNetwork || !narration) {
      res.status(400).json({ error: 'Destination details and narration are required.' });
      return;
    }

    const rates = await getCryptoRates();
    const refId = generateRefId('WDR');
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      const fresh = db.prepare('SELECT main_balance, crypto_balances FROM users WHERE id = ?').get(user.id) as {
        main_balance: number;
        crypto_balances: string;
      };
      const cryptoMap: Record<string, number> = JSON.parse(fresh.crypto_balances || '{}');

      if (withdrawMode === 'crypto' && sourceAsset && sourceAsset !== 'USD') {
        const assetSym = String(sourceAsset).toUpperCase();
        const currentHolding = Number(cryptoMap[assetSym] || 0);
        if (currentHolding < numAmount) {
          db.exec('ROLLBACK');
          res.status(400).json({ error: `Insufficient ${assetSym} balance.` });
          return;
        }
        cryptoMap[assetSym] = Number((currentHolding - numAmount).toFixed(8));
        const rateObj = rates.find((r) => r.symbol === assetSym);
        const usdApprox = Number((numAmount * (rateObj?.priceUsd || 1)).toFixed(2));
        const counterparty = `${String(bankOrNetwork).trim()} · ${String(destination).trim().slice(0, 18)}...`;

        db.prepare('UPDATE users SET crypto_balances = ? WHERE id = ?').run(JSON.stringify(cryptoMap), user.id);
        db.prepare(
          `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
           VALUES (?, ?, 'withdraw_crypto', 'debit', ?, ?, ?, ?, ?, ?, 'completed', ?)`
        ).run(
          user.id,
          refId,
          usdApprox,
          assetSym,
          String(narration).trim(),
          counterparty,
          JSON.stringify({ asset: assetSym, assetAmount: numAmount, network: bankOrNetwork, walletAddress: destination }),
          fresh.main_balance,
          now
        );

        db.exec('COMMIT');

        const alert = buildTransactionAlertEmail({
          fullName: user.full_name,
          accountNumber: user.account_number,
          actionTitle: `Crypto Withdrawal (${assetSym})`,
          direction: 'debit',
          amount: usdApprox,
          currency: assetSym,
          narration: String(narration).trim(),
          counterparty,
          refId,
          balanceAfter: fresh.main_balance,
          timestampIso: now,
        });
        await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

        res.json({ refId, newBalance: fresh.main_balance, cryptoBalances: cryptoMap });
        return;
      }

      if (fresh.main_balance < numAmount) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Insufficient main account balance.' });
        return;
      }

      const newBalance = Number((fresh.main_balance - numAmount).toFixed(2));
      const counterparty = `${String(bankOrNetwork).trim()} · ${String(destination).trim()}`;
      db.prepare('UPDATE users SET main_balance = ? WHERE id = ?').run(newBalance, user.id);
      db.prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, ?, 'debit', ?, 'USD', ?, ?, ?, ?, 'completed', ?)`
      ).run(
        user.id,
        refId,
        withdrawMode === 'crypto' ? 'withdraw_crypto' : 'withdraw_bank',
        numAmount,
        String(narration).trim(),
        counterparty,
        JSON.stringify({ withdrawMode, destination, bankOrNetwork }),
        newBalance,
        now
      );

      db.exec('COMMIT');

      const alert = buildTransactionAlertEmail({
        fullName: user.full_name,
        accountNumber: user.account_number,
        actionTitle: withdrawMode === 'crypto' ? 'Crypto Payout Withdrawal' : 'External Bank Withdrawal',
        direction: 'debit',
        amount: numAmount,
        currency: 'USD',
        narration: String(narration).trim(),
        counterparty,
        refId,
        balanceAfter: newBalance,
        timestampIso: now,
      });
      await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

      res.json({ refId, newBalance, cryptoBalances: cryptoMap });
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Withdrawal failed.' });
    }
  });

  app.post('/api/banking/utilities', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { category, provider, subscriberNumber, amount, narration } = req.body || {};
    const numAmount = Number(amount);

    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      res.status(400).json({ error: 'Enter a valid bill payment amount.' });
      return;
    }
    if (!provider || !subscriberNumber || !narration) {
      res.status(400).json({ error: 'Provider, meter/smartcard number, and narration are required.' });
      return;
    }

    const txType = category === 'tv_cable' ? 'utility_tv' : 'utility_electricity';
    const refId = generateRefId(category === 'tv_cable' ? 'CBL' : 'ELC');
    const now = new Date().toISOString();
    const counterparty = `${String(provider).trim()} (${String(subscriberNumber).trim()})`;
    let newBalance = 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      const fresh = db.prepare('SELECT main_balance FROM users WHERE id = ?').get(user.id) as { main_balance: number };
      if (fresh.main_balance < numAmount) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Insufficient balance for utility payment.' });
        return;
      }

      newBalance = Number((fresh.main_balance - numAmount).toFixed(2));
      db.prepare('UPDATE users SET main_balance = ? WHERE id = ?').run(newBalance, user.id);
      db.prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, ?, 'debit', ?, 'USD', ?, ?, ?, ?, 'completed', ?)`
      ).run(
        user.id,
        refId,
        txType,
        numAmount,
        String(narration).trim(),
        counterparty,
        JSON.stringify({ category, provider, subscriberNumber }),
        newBalance,
        now
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Utility payment failed.' });
      return;
    }

    const alert = buildTransactionAlertEmail({
      fullName: user.full_name,
      accountNumber: user.account_number,
      actionTitle: category === 'tv_cable' ? 'TV Cable Bill Payment' : 'Electricity Utility Payment',
      direction: 'debit',
      amount: numAmount,
      currency: 'USD',
      narration: String(narration).trim(),
      counterparty,
      refId,
      balanceAfter: newBalance,
      timestampIso: now,
    });
    await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

    res.json({ refId, newBalance });
  });

  // --- Crypto Swap & Invest ---
  app.post('/api/crypto/swap', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { fromAsset, toAsset, fromAmount, narration } = req.body || {};
    const amountIn = Number(fromAmount);
    const src = String(fromAsset || '').toUpperCase();
    const dst = String(toAsset || '').toUpperCase();

    if (!Number.isFinite(amountIn) || amountIn <= 0 || !src || !dst || src === dst) {
      res.status(400).json({ error: 'Select two distinct assets and a valid amount.' });
      return;
    }

    const rates = await getCryptoRates();
    const priceOf = (sym: string) => {
      if (sym === 'USD') return 1;
      return rates.find((r) => r.symbol === sym)?.priceUsd || 0;
    };

    const srcPrice = priceOf(src);
    const dstPrice = priceOf(dst);
    if (srcPrice <= 0 || dstPrice <= 0) {
      res.status(400).json({ error: 'Unsupported swap pair.' });
      return;
    }

    const usdValue = amountIn * srcPrice;
    const amountOut = dst === 'USD' ? Number(usdValue.toFixed(2)) : Number((usdValue / dstPrice).toFixed(8));
    const cleanNarration = String(narration || '').trim() || `Crypto Swap ${amountIn} ${src} -> ${amountOut} ${dst}`;
    const refId = generateRefId('SWP');
    const now = new Date().toISOString();

    let mainBal = 0;
    let cryptoMap: Record<string, number> = {};

    db.exec('BEGIN IMMEDIATE');
    try {
      const fresh = db.prepare('SELECT main_balance, crypto_balances FROM users WHERE id = ?').get(user.id) as {
        main_balance: number;
        crypto_balances: string;
      };
      mainBal = fresh.main_balance;
      cryptoMap = JSON.parse(fresh.crypto_balances || '{}');

      if (src === 'USD') {
        if (mainBal < amountIn) {
          db.exec('ROLLBACK');
          res.status(400).json({ error: 'Insufficient USD main balance for swap.' });
          return;
        }
        mainBal = Number((mainBal - amountIn).toFixed(2));
      } else {
        if ((cryptoMap[src] || 0) < amountIn) {
          db.exec('ROLLBACK');
          res.status(400).json({ error: `Insufficient ${src} balance for swap.` });
          return;
        }
        cryptoMap[src] = Number(((cryptoMap[src] || 0) - amountIn).toFixed(8));
      }

      if (dst === 'USD') {
        mainBal = Number((mainBal + amountOut).toFixed(2));
      } else {
        cryptoMap[dst] = Number(((cryptoMap[dst] || 0) + amountOut).toFixed(8));
      }

      db.prepare('UPDATE users SET main_balance = ?, crypto_balances = ? WHERE id = ?').run(
        mainBal,
        JSON.stringify(cryptoMap),
        user.id
      );

      db.prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, 'crypto_swap', ?, ?, 'USD', ?, ?, ?, ?, 'completed', ?)`
      ).run(
        user.id,
        refId,
        dst === 'USD' ? 'credit' : src === 'USD' ? 'debit' : 'swap',
        Number(usdValue.toFixed(2)),
        cleanNarration,
        `${src} → ${dst} Desk`,
        JSON.stringify({ fromAsset: src, toAsset: dst, fromAmount: amountIn, toAmount: amountOut, rateUsd: dstPrice }),
        mainBal,
        now
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Crypto swap failed.' });
      return;
    }

    const alert = buildTransactionAlertEmail({
      fullName: user.full_name,
      accountNumber: user.account_number,
      actionTitle: `Crypto Exchange (${src} to ${dst})`,
      direction: dst === 'USD' ? 'credit' : src === 'USD' ? 'debit' : 'swap',
      amount: Number(usdValue.toFixed(2)),
      currency: 'USD',
      narration: cleanNarration,
      counterparty: `${src} → ${dst} Desk`,
      refId,
      balanceAfter: mainBal,
      timestampIso: now,
    });
    await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

    res.json({ refId, mainBalance: mainBal, cryptoBalances: cryptoMap, receivedAmount: amountOut });
  });

  app.get('/api/crypto/investments', requireUserAuth, (req: AuthedRequest, res) => {
    const investments = db
      .prepare('SELECT * FROM crypto_investments WHERE user_id = ? ORDER BY id DESC')
      .all(req.authUser!.id);
    res.json({ investments });
  });

  app.post('/api/crypto/invest', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { asset, planName, apy, amountAsset, narration } = req.body || {};
    const sym = String(asset || '').toUpperCase();
    const qty = Number(amountAsset);
    const annualYield = Number(apy || 5.5);

    if (!sym || !Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({ error: 'Enter a valid crypto quantity to allocate.' });
      return;
    }

    const rates = await getCryptoRates();
    const rate = rates.find((r) => r.symbol === sym)?.priceUsd || 1;
    const usdEntry = Number((qty * rate).toFixed(2));
    const refId = generateRefId('INV');
    const now = new Date().toISOString();

    let invId = 0;
    let cryptoMap: Record<string, number> = {};
    let mainBal = 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      const fresh = db.prepare('SELECT main_balance, crypto_balances FROM users WHERE id = ?').get(user.id) as {
        main_balance: number;
        crypto_balances: string;
      };
      mainBal = fresh.main_balance;
      cryptoMap = JSON.parse(fresh.crypto_balances || '{}');
      if ((cryptoMap[sym] || 0) < qty) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: `Insufficient ${sym} balance. Swap USD to ${sym} first.` });
        return;
      }

      cryptoMap[sym] = Number(((cryptoMap[sym] || 0) - qty).toFixed(8));
      db.prepare('UPDATE users SET crypto_balances = ? WHERE id = ?').run(JSON.stringify(cryptoMap), user.id);

      const invResult = db
        .prepare(
          `INSERT INTO crypto_investments (user_id, asset, plan_name, apy, amount_asset, usd_value_at_entry, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`
        )
        .run(user.id, sym, String(planName || `${sym} Yield Vault`), annualYield, qty, usdEntry, now);
      invId = Number(invResult.lastInsertRowid);

      db.prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, 'crypto_invest', 'swap', ?, ?, ?, ?, ?, ?, 'completed', ?)`
      ).run(
        user.id,
        refId,
        usdEntry,
        sym,
        String(narration || '').trim() || `Staked ${qty} ${sym} in ${planName}`,
        `${planName} (${annualYield}% APY)`,
        JSON.stringify({ asset: sym, amountAsset: qty, apy: annualYield }),
        mainBal,
        now
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Crypto investment failed.' });
      return;
    }

    const alert = buildTransactionAlertEmail({
      fullName: user.full_name,
      accountNumber: user.account_number,
      actionTitle: `Crypto Staking Allocation (${sym})`,
      direction: 'swap',
      amount: usdEntry,
      currency: sym,
      narration: String(narration || '').trim() || `Staked ${qty} ${sym} in ${planName}`,
      counterparty: `${planName} (${annualYield}% APY)`,
      refId,
      balanceAfter: mainBal,
      timestampIso: now,
    });
    await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

    res.json({ id: invId, cryptoBalances: cryptoMap, refId });
  });

  app.post('/api/crypto/invest/:id/redeem', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const invId = Number(req.params.id);
    const rates = await getCryptoRates();
    const now = new Date().toISOString();

    let cryptoMap: Record<string, number> = {};
    let refId = generateRefId('RDM');
    let mainBal = 0;
    let usdVal = 0;
    let invName = '';
    let invAsset = '';
    let totalReturn = 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      const inv = db
        .prepare("SELECT * FROM crypto_investments WHERE id = ? AND user_id = ? AND status = 'active'")
        .get(invId, user.id) as
        | { id: number; asset: string; plan_name: string; apy: number; amount_asset: number }
        | undefined;

      if (!inv) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Active crypto investment not found.' });
        return;
      }

      invName = inv.plan_name;
      invAsset = inv.asset;
      const bonusAsset = Number((inv.amount_asset * (inv.apy / 100 / 12)).toFixed(8));
      totalReturn = Number((inv.amount_asset + bonusAsset).toFixed(8));

      const fresh = db.prepare('SELECT main_balance, crypto_balances FROM users WHERE id = ?').get(user.id) as {
        main_balance: number;
        crypto_balances: string;
      };
      mainBal = fresh.main_balance;
      cryptoMap = JSON.parse(fresh.crypto_balances || '{}');
      cryptoMap[inv.asset] = Number(((cryptoMap[inv.asset] || 0) + totalReturn).toFixed(8));

      db.prepare('UPDATE users SET crypto_balances = ? WHERE id = ?').run(JSON.stringify(cryptoMap), user.id);
      db.prepare("UPDATE crypto_investments SET status = 'redeemed' WHERE id = ?").run(invId);

      const rate = rates.find((r) => r.symbol === inv.asset)?.priceUsd || 1;
      usdVal = Number((totalReturn * rate).toFixed(2));
      db.prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, 'crypto_invest', 'credit', ?, ?, ?, ?, ?, ?, 'completed', ?)`
      ).run(
        user.id,
        refId,
        usdVal,
        inv.asset,
        `Redeemed ${totalReturn} ${inv.asset} (incl. yield) from ${inv.plan_name}`,
        inv.plan_name,
        JSON.stringify({ returnedAsset: totalReturn, bonusAsset }),
        mainBal,
        now
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Redemption failed.' });
      return;
    }

    const alert = buildTransactionAlertEmail({
      fullName: user.full_name,
      accountNumber: user.account_number,
      actionTitle: `Crypto Yield Redeemed (${invAsset})`,
      direction: 'credit',
      amount: usdVal,
      currency: invAsset,
      narration: `Redeemed ${totalReturn} ${invAsset} from ${invName}`,
      counterparty: invName,
      refId,
      balanceAfter: mainBal,
      timestampIso: now,
    });
    await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

    res.json({ cryptoBalances: cryptoMap, refId });
  });

  // --- Savings Vaults per Interest Rate ---
  app.get('/api/savings', requireUserAuth, (req: AuthedRequest, res) => {
    const vaults = db
      .prepare('SELECT * FROM savings_vaults WHERE user_id = ? ORDER BY id DESC')
      .all(req.authUser!.id);
    res.json({ vaults });
  });

  app.post('/api/savings/create', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { planName, interestRate, termMonths, amount, narration } = req.body || {};
    const numAmount = Number(amount);
    const rate = Number(interestRate);
    const term = Number(termMonths || 0);

    if (!planName || !Number.isFinite(numAmount) || numAmount <= 0 || !Number.isFinite(rate)) {
      res.status(400).json({ error: 'Valid savings plan and amount are required.' });
      return;
    }

    const refId = generateRefId('SAV');
    const now = new Date().toISOString();
    const cleanNarr = String(narration || '').trim() || `Savings deposit into ${planName} (${rate}% APY)`;
    let newBalance = 0;
    let vaultId = 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      const fresh = db.prepare('SELECT main_balance FROM users WHERE id = ?').get(user.id) as { main_balance: number };
      if (fresh.main_balance < numAmount) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Insufficient main balance for savings deposit.' });
        return;
      }

      newBalance = Number((fresh.main_balance - numAmount).toFixed(2));
      db.prepare('UPDATE users SET main_balance = ? WHERE id = ?').run(newBalance, user.id);

      const projectedMonthlyInterest = Number(((numAmount * (rate / 100)) / 12).toFixed(2));
      const vaultRes = db
        .prepare(
          `INSERT INTO savings_vaults (user_id, plan_name, interest_rate, term_months, principal, accrued_interest, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`
        )
        .run(user.id, String(planName), rate, term, numAmount, projectedMonthlyInterest, now);
      vaultId = Number(vaultRes.lastInsertRowid);

      db.prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, 'savings_deposit', 'debit', ?, 'USD', ?, ?, ?, ?, 'completed', ?)`
      ).run(
        user.id,
        refId,
        numAmount,
        cleanNarr,
        `${planName} Vault`,
        JSON.stringify({ planName, interestRate: rate, termMonths: term }),
        newBalance,
        now
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Failed to open savings vault.' });
      return;
    }

    const alert = buildTransactionAlertEmail({
      fullName: user.full_name,
      accountNumber: user.account_number,
      actionTitle: 'Savings Vault Allocation',
      direction: 'debit',
      amount: numAmount,
      currency: 'USD',
      narration: cleanNarr,
      counterparty: `${planName} Vault`,
      refId,
      balanceAfter: newBalance,
      timestampIso: now,
    });
    await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

    res.json({ id: vaultId, newBalance, refId });
  });

  app.post('/api/savings/:id/withdraw', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const vaultId = Number(req.params.id);
    const refId = generateRefId('SVW');
    const now = new Date().toISOString();

    let newBalance = 0;
    let payout = 0;
    let planName = '';

    db.exec('BEGIN IMMEDIATE');
    try {
      const vault = db
        .prepare("SELECT * FROM savings_vaults WHERE id = ? AND user_id = ? AND status = 'active'")
        .get(vaultId, user.id) as
        | { id: number; plan_name: string; principal: number; accrued_interest: number }
        | undefined;

      if (!vault) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Active savings vault not found.' });
        return;
      }

      planName = vault.plan_name;
      payout = Number((vault.principal + vault.accrued_interest).toFixed(2));
      const fresh = db.prepare('SELECT main_balance FROM users WHERE id = ?').get(user.id) as { main_balance: number };
      newBalance = Number((fresh.main_balance + payout).toFixed(2));

      db.prepare('UPDATE users SET main_balance = ? WHERE id = ?').run(newBalance, user.id);
      db.prepare("UPDATE savings_vaults SET status = 'withdrawn' WHERE id = ?").run(vaultId);

      db.prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, 'savings_withdraw', 'credit', ?, 'USD', ?, ?, ?, ?, 'completed', ?)`
      ).run(
        user.id,
        refId,
        payout,
        `Vault closure payout from ${vault.plan_name} (Principal + Interest)`,
        vault.plan_name,
        JSON.stringify({ principal: vault.principal, interestEarned: vault.accrued_interest }),
        newBalance,
        now
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Savings withdrawal failed.' });
      return;
    }

    const alert = buildTransactionAlertEmail({
      fullName: user.full_name,
      accountNumber: user.account_number,
      actionTitle: 'Savings Vault Payout Credit',
      direction: 'credit',
      amount: payout,
      currency: 'USD',
      narration: `Vault closure payout from ${planName}`,
      counterparty: planName,
      refId,
      balanceAfter: newBalance,
      timestampIso: now,
    });
    await dispatchEmail({ to: user.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

    res.json({ newBalance, payout, refId });
  });

  // --- Cards Order & Management ---
  app.get('/api/cards', requireUserAuth, (req: AuthedRequest, res) => {
    const cards = db
      .prepare('SELECT * FROM cards WHERE user_id = ? OR applicant_email = ? ORDER BY id DESC')
      .all(req.authUser!.id, req.authUser!.email);
    res.json({ cards });
  });

  app.post('/api/cards/order', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { cardTier, cardholderName, deliveryAddress, narration } = req.body || {};
    if (!cardTier || !deliveryAddress) {
      res.status(400).json({ error: 'Card option and delivery address are required.' });
      return;
    }

    const limitMap: Record<string, number> = {
      'Obsidian Metal': 100000,
      'Sovereign Gold': 50000,
      EuroPlatinum: 25000,
      'Emerald Virtual': 15000,
    };

    const cardNumber = generateCardNumber(String(cardTier));
    const expiry = '09/30';
    const cvv = String(crypto.randomInt(100, 999));
    const now = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO cards (user_id, applicant_name, applicant_email, card_tier, card_number, expiry, cvv, delivery_address, status, credit_limit, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(
        user.id,
        String(cardholderName || user.full_name).trim(),
        user.email,
        String(cardTier),
        cardNumber,
        expiry,
        cvv,
        String(deliveryAddress).trim(),
        limitMap[String(cardTier)] || 25000,
        now
      );

    const refId = generateRefId('CRD');
    db.prepare(
      `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
       VALUES (?, ?, 'card_fee', 'debit', 0, 'USD', ?, ?, ?, ?, 'completed', ?)`
    ).run(
      user.id,
      refId,
      String(narration || '').trim() || `Card Request: ${String(cardTier)}`,
      `Isbank Card Desk (${String(cardTier)})`,
      JSON.stringify({ cardTier, last4: cardNumber.slice(-4) }),
      user.main_balance,
      now
    );

    const mail = buildAccountStatusEmail({
      fullName: user.full_name,
      statusTitle: `${String(cardTier)} Card Order Submitted`,
      summary: `Your ${String(cardTier)} card order (ending in ${cardNumber.slice(-4)}) has been queued for Admin approval and dispatch to ${String(deliveryAddress).trim()}.`,
    });
    await dispatchEmail({ to: user.email, subject: mail.subject, text: mail.text, html: mail.html, category: 'card' });

    res.status(201).json({
      card: db.prepare('SELECT * FROM cards WHERE id = ?').get(Number(result.lastInsertRowid)),
    });
  });

  app.patch('/api/cards/:id/toggle-freeze', requireUserAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const cardId = Number(req.params.id);
    const card = db
      .prepare('SELECT * FROM cards WHERE id = ? AND (user_id = ? OR applicant_email = ?)')
      .get(cardId, user.id, user.email) as { id: number; status: string } | undefined;

    if (!card || card.status === 'pending') {
      res.status(404).json({ error: 'Active card not found.' });
      return;
    }

    const nextStatus = card.status === 'frozen' ? 'active' : 'frozen';
    db.prepare('UPDATE cards SET status = ? WHERE id = ?').run(nextStatus, cardId);
    res.json({ status: nextStatus });
  });

  // --- User Loans ---
  app.get('/api/loans', requireUserAuth, (req: AuthedRequest, res) => {
    const loans = db
      .prepare('SELECT * FROM loans WHERE user_id = ? OR applicant_email = ? ORDER BY id DESC')
      .all(req.authUser!.id, req.authUser!.email);
    res.json({ loans });
  });

  app.post('/api/loans/apply', requireUserAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { loanOption, amount, tenureMonths, interestRate, purpose } = req.body || {};
    const principal = Number(amount);
    const months = Number(tenureMonths);
    const rate = Number(interestRate || 6.5);

    if (!loanOption || !Number.isFinite(principal) || principal <= 0 || !Number.isFinite(months) || months <= 0 || !purpose) {
      res.status(400).json({ error: 'All loan details and purpose narration are required.' });
      return;
    }

    const monthlyRate = rate / 100 / 12;
    const monthlyPayment =
      monthlyRate === 0
        ? principal / months
        : (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) / (Math.pow(1 + monthlyRate, months) - 1);

    const result = db
      .prepare(
        `INSERT INTO loans (user_id, applicant_name, applicant_email, loan_option, amount, tenure_months, interest_rate, monthly_payment, purpose, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
      )
      .run(
        user.id,
        user.full_name,
        user.email,
        String(loanOption),
        principal,
        months,
        rate,
        Number(monthlyPayment.toFixed(2)),
        String(purpose).trim(),
        new Date().toISOString()
      );

    const mail = buildAccountStatusEmail({
      fullName: user.full_name,
      statusTitle: `${String(loanOption)} Application Submitted`,
      summary: `Your loan request for $${principal.toLocaleString()} (${months} months @ ${rate}% APR) has been submitted for Admin underwriting approval.`,
    });
    await dispatchEmail({ to: user.email, subject: mail.subject, text: mail.text, html: mail.html, category: 'loan' });

    res.status(201).json({
      loan: db.prepare('SELECT * FROM loans WHERE id = ?').get(Number(result.lastInsertRowid)),
    });
  });

  // --- Transactions History & Bulk Delete ---
  app.get('/api/transactions', requireUserAuth, (req: AuthedRequest, res) => {
    const txs = db
      .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 250')
      .all(req.authUser!.id);
    res.json({ transactions: txs });
  });

  app.delete('/api/transactions', requireUserAuth, (req: AuthedRequest, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isFinite) : [];
    if (ids.length === 0) {
      res.status(400).json({ error: 'Select at least one transaction to delete.' });
      return;
    }

    const placeholders = ids.map(() => '?').join(',');
    const stmt = db.prepare(`DELETE FROM transactions WHERE user_id = ? AND id IN (${placeholders})`);
    const result = stmt.run(req.authUser!.id, ...ids);
    res.json({ deletedCount: Number(result.changes) });
  });

  // --- Profile Settings & Avatar Upload ---
  app.put('/api/user/profile', requireUserAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { cellNum, houseAddress, city, state, occupation, profilePictureData, currentPassword, newPassword } =
      req.body || {};

    let avatarToSave = user.profile_picture_data;
    if (profilePictureData !== undefined) {
      if (profilePictureData === null || profilePictureData === '') {
        avatarToSave = null;
      } else {
        const validated = validateImageDataUrl(profilePictureData);
        if (!validated) {
          res.status(400).json({ error: 'Profile picture must be a valid PNG, JPEG, or WebP image under 2.5MB.' });
          return;
        }
        avatarToSave = validated;
      }
    }

    if (newPassword) {
      if (String(newPassword).length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      const pwdRow = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as { password_hash: string };
      if (!currentPassword || !verifyPassword(String(currentPassword), pwdRow.password_hash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(newPassword)), user.id);
    }

    db.prepare(
      `UPDATE users SET cell_num = ?, house_address = ?, city = ?, state = ?, occupation = ?, profile_picture_data = ?
       WHERE id = ?`
    ).run(
      String(cellNum || user.cell_num).trim(),
      String(houseAddress || user.house_address).trim(),
      String(city || user.city).trim(),
      String(state || user.state).trim(),
      String(occupation || user.occupation).trim(),
      avatarToSave,
      user.id
    );

    const updated = db
      .prepare(
        `SELECT id, full_name, nationality, country, state, city, house_address, cell_num, age, occupation, email,
                account_type, profile_picture_data, status, account_number, main_balance, crypto_balances,
                clearance_enabled, clearance_codes_json, created_at, approved_at
         FROM users WHERE id = ?`
      )
      .get(user.id) as unknown as AuthUser;

    res.json({ user: sanitizeUser(updated) });
  });

  // --- Instant Chat (User Side) ---
  app.get('/api/chat', requireUserAuth, (req: AuthedRequest, res) => {
    const messages = db
      .prepare('SELECT id, user_id, sender_role, message, created_at FROM chat_messages WHERE user_id = ? ORDER BY id ASC LIMIT 200')
      .all(req.authUser!.id);
    res.json({ messages });
  });

  app.post('/api/chat', requireUserAuth, (req: AuthedRequest, res) => {
    const text = String(req.body?.message || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const now = new Date().toISOString();
    const result = db
      .prepare("INSERT INTO chat_messages (user_id, sender_role, message, created_at) VALUES (?, 'user', ?, ?)")
      .run(req.authUser!.id, text, now);

    res.status(201).json({
      message: {
        id: Number(result.lastInsertRowid),
        user_id: req.authUser!.id,
        sender_role: 'user',
        message: text,
        created_at: now,
      },
    });
  });

  // --- Admin Standalone Authentication & Password Changing ---
  app.get('/api/admin/status', (_req, res) => {
    const cfg = getAdminConfig();
    res.json({
      configured: cfg.configured,
      envManaged: Boolean(cfg.envUser && cfg.envPass && !cfg.dbPassHash),
      resendConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const cfg = getAdminConfig();
    if (cfg.configured) {
      res.status(409).json({ error: 'Admin credentials are already configured. Please sign in.' });
      return;
    }

    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (username.length < 4 || password.length < 6) {
      res.status(400).json({ error: 'Admin username (min 4 chars) and password (min 6 chars) are required.' });
      return;
    }

    const hash = hashPassword(password);
    db.prepare("INSERT OR REPLACE INTO system_config (key, value) VALUES ('admin_username', ?)").run(username);
    db.prepare("INSERT OR REPLACE INTO system_config (key, value) VALUES ('admin_password_hash', ?)").run(hash);
    const token = createSession(null, 'admin');
    res.json({ token, username });
  });

  app.post('/api/admin/login', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (!username || !password) {
      res.status(400).json({ error: 'Admin username and password are required.' });
      return;
    }

    const cfg = getAdminConfig();

    // If DB credentials exist (from claim or admin password change), verify against DB first
    if (cfg.dbUser && cfg.dbPassHash) {
      if (!timingSafeEqualString(username, cfg.dbUser) || !verifyPassword(password, cfg.dbPassHash)) {
        res.status(401).json({ error: 'Invalid admin username or password.' });
        return;
      }
      const token = createSession(null, 'admin');
      res.json({ token, username: cfg.dbUser });
      return;
    }

    // Fallback to environment-configured admin credentials
    if (cfg.envUser && cfg.envPass) {
      if (!timingSafeEqualString(username, cfg.envUser) || !timingSafeEqualString(password, cfg.envPass)) {
        res.status(401).json({ error: 'Invalid admin username or password.' });
        return;
      }
      const token = createSession(null, 'admin');
      res.json({ token, username: cfg.envUser });
      return;
    }

    res.status(401).json({ error: 'Admin credentials are not configured yet.' });
  });

  app.post('/api/admin/change-password', requireAdminAuth, (req, res) => {
    const { currentPassword, newUsername, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      res.status(400).json({ error: 'Current password and new password (min 6 chars) are required.' });
      return;
    }

    const cfg = getAdminConfig();
    let verified = false;
    if (cfg.dbPassHash) {
      verified = verifyPassword(String(currentPassword), cfg.dbPassHash);
    } else if (cfg.envPass) {
      verified = timingSafeEqualString(String(currentPassword), cfg.envPass);
    }

    if (!verified) {
      res.status(401).json({ error: 'Current admin password is incorrect.' });
      return;
    }

    const targetUsername = String(newUsername || cfg.dbUser || cfg.envUser || 'admin').trim();
    const newHash = hashPassword(String(newPassword));
    db.prepare("INSERT OR REPLACE INTO system_config (key, value) VALUES ('admin_username', ?)").run(targetUsername);
    db.prepare("INSERT OR REPLACE INTO system_config (key, value) VALUES ('admin_password_hash', ?)").run(newHash);

    res.json({ ok: true, username: targetUsername, message: 'Admin credentials updated successfully.' });
  });

  // --- Admin Overview & Full User Profile Inspector ---
  app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
    const users = db
      .prepare(
        `SELECT id, full_name, nationality, country, state, city, house_address, cell_num, age, occupation, email,
                account_type, id_document_data, profile_picture_data, status, account_number, main_balance, crypto_balances,
                clearance_enabled, clearance_codes_json, created_at, approved_at
         FROM users ORDER BY id DESC`
      )
      .all();

    const loans = db.prepare('SELECT * FROM loans ORDER BY id DESC').all();
    const cards = db.prepare('SELECT * FROM cards ORDER BY id DESC').all();
    const emails = db.prepare('SELECT * FROM emails ORDER BY id DESC LIMIT 80').all();
    const chats = db
      .prepare(
        `SELECT cm.id, cm.user_id, cm.sender_role, cm.message, cm.created_at, u.full_name, u.email, u.account_number
         FROM chat_messages cm
         JOIN users u ON u.id = cm.user_id
         ORDER BY cm.id ASC`
      )
      .all();

    res.json({
      users,
      loans,
      cards,
      emails,
      chats,
      resendConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
    });
  });

  app.get('/api/admin/users/:id/details', requireAdminAuth, (req, res) => {
    const userId = Number(req.params.id);
    const user = db
      .prepare(
        `SELECT id, full_name, nationality, country, state, city, house_address, cell_num, age, occupation, email,
                account_type, id_document_data, profile_picture_data, status, account_number, main_balance, crypto_balances,
                clearance_enabled, clearance_codes_json, created_at, approved_at
         FROM users WHERE id = ?`
      )
      .get(userId) as AuthUser | undefined;

    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const transactions = db
      .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 250')
      .all(userId);
    const loans = db.prepare('SELECT * FROM loans WHERE user_id = ? OR applicant_email = ? ORDER BY id DESC').all(userId, user.email);
    const cards = db.prepare('SELECT * FROM cards WHERE user_id = ? OR applicant_email = ? ORDER BY id DESC').all(userId, user.email);
    const vaults = db.prepare('SELECT * FROM savings_vaults WHERE user_id = ? ORDER BY id DESC').all(userId);

    res.json({
      user,
      clearanceCodes: parseClearanceCodes(user.clearance_codes_json),
      transactions,
      loans,
      cards,
      vaults,
    });
  });

  app.put('/api/admin/users/:id/clearance', requireAdminAuth, (req, res) => {
    const userId = Number(req.params.id);
    const { clearanceEnabled, clearanceCodes } = req.body || {};

    if (!Array.isArray(clearanceCodes) || clearanceCodes.length !== 4) {
      res.status(400).json({ error: 'Exactly 4 clearance sections (4 labels + 4 digit codes) are required.' });
      return;
    }

    const sanitizedCodes = clearanceCodes.map((c: { label?: string; code?: string }, idx: number) => ({
      label: String(c?.label || DEFAULT_CLEARANCE_CODES[idx].label).trim(),
      code: String(c?.code || '').trim(),
    }));

    if (clearanceEnabled && sanitizedCodes.some((c) => !c.label || !c.code)) {
      res.status(400).json({ error: 'Fill in all 4 descriptions and all 4 digit codes before enabling clearance codes.' });
      return;
    }

    db.prepare('UPDATE users SET clearance_enabled = ?, clearance_codes_json = ? WHERE id = ?').run(
      clearanceEnabled ? 1 : 0,
      JSON.stringify(sanitizedCodes),
      userId
    );

    res.json({ ok: true, clearanceEnabled: Boolean(clearanceEnabled), clearanceCodes: sanitizedCodes });
  });

  app.post('/api/admin/users/:id/approve', requireAdminAuth, async (req, res) => {
    const userId = Number(req.params.id);
    const openingDeposit = Number(req.body?.openingDeposit || 0);

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as AuthUser | undefined;
    if (!user) {
      res.status(404).json({ error: 'Applicant not found.' });
      return;
    }

    const accountNumber = user.account_number || generate12DigitAccountNumber();
    const now = new Date().toISOString();
    const initialBal = Number.isFinite(openingDeposit) && openingDeposit > 0 ? Number(openingDeposit.toFixed(2)) : 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare("UPDATE users SET status = 'approved', account_number = ?, approved_at = COALESCE(approved_at, ?), main_balance = main_balance + ? WHERE id = ?").run(
        accountNumber,
        now,
        initialBal,
        userId
      );

      if (initialBal > 0) {
        const updatedUser = db.prepare('SELECT main_balance FROM users WHERE id = ?').get(userId) as { main_balance: number };
        db.prepare(
          `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
           VALUES (?, ?, 'admin_credit', 'credit', ?, 'USD', 'Initial approved account opening balance', 'Isbank Global Treasury', '{}', ?, 'completed', ?)`
        ).run(userId, generateRefId('OPN'), initialBal, updatedUser.main_balance, now);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Approval failed.' });
      return;
    }

    const emailDoc = buildApprovalEmail({
      fullName: user.full_name,
      email: user.email,
      accountNumber,
      accountType: user.account_type,
      country: user.country,
    });

    const emailResult = await dispatchEmail({
      to: user.email,
      subject: emailDoc.subject,
      text: emailDoc.text,
      html: emailDoc.html,
      category: 'approval',
    });

    res.json({
      ok: true,
      accountNumber,
      emailDelivered: emailResult.delivered,
      provider: emailResult.provider,
    });
  });

  app.post('/api/admin/users/:id/reject', requireAdminAuth, async (req, res) => {
    const userId = Number(req.params.id);
    const reason = String(req.body?.reason || 'Compliance verification requirements were not met.');
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as AuthUser | undefined;
    if (!user) {
      res.status(404).json({ error: 'Applicant not found.' });
      return;
    }

    db.prepare("UPDATE users SET status = 'rejected' WHERE id = ?").run(userId);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);

    const mail = buildAccountStatusEmail({
      fullName: user.full_name,
      statusTitle: 'Application Declined',
      summary: 'Your Isbank Global account application was declined following compliance review.',
      reason,
    });
    await dispatchEmail({ to: user.email, subject: mail.subject, text: mail.text, html: mail.html, category: 'notification' });

    res.json({ ok: true });
  });

  app.post('/api/admin/users/:id/suspend', requireAdminAuth, async (req, res) => {
    const userId = Number(req.params.id);
    const suspend = req.body?.suspend !== false;
    const reason = String(req.body?.reason || (suspend ? 'Temporary compliance review hold placed on account.' : 'Account access fully restored.'));

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as AuthUser | undefined;
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const nextStatus = suspend ? 'suspended' : 'approved';
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(nextStatus, userId);
    if (suspend) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    }

    const mail = buildAccountStatusEmail({
      fullName: user.full_name,
      statusTitle: suspend ? 'Account Suspended' : 'Account Reactivated',
      summary: suspend
        ? `Your Isbank Global account (${user.account_number || user.email}) has been temporarily suspended.`
        : `Your Isbank Global account (${user.account_number || user.email}) has been reactivated for full access.`,
      reason,
    });
    await dispatchEmail({ to: user.email, subject: mail.subject, text: mail.text, html: mail.html, category: 'notification' });

    res.json({ ok: true, status: nextStatus });
  });

  app.delete('/api/admin/users/:id', requireAdminAuth, async (req, res) => {
    const userId = Number(req.params.id);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as AuthUser | undefined;
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM cards WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM loans WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Failed to delete user account.' });
      return;
    }

    const mail = buildAccountStatusEmail({
      fullName: user.full_name,
      statusTitle: 'Account Permanently Closed & Deleted',
      summary: `Your Isbank Global account (${user.account_number || user.email}) has been permanently deleted by administration.`,
    });
    await dispatchEmail({ to: user.email, subject: mail.subject, text: mail.text, html: mail.html, category: 'notification' });

    res.json({ ok: true });
  });

  // Admin Credit / Debit with ANY desired Date & Time
  app.post('/api/admin/users/:id/transaction', requireAdminAuth, async (req, res) => {
    const userId = Number(req.params.id);
    const { direction, amount, narration, counterparty, customDateTime } = req.body || {};
    const numAmount = Number(amount);

    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      res.status(400).json({ error: 'Enter a positive transaction amount.' });
      return;
    }
    if (!narration || !String(narration).trim()) {
      res.status(400).json({ error: 'Transaction description / narration is required.' });
      return;
    }

    const txDirection: 'credit' | 'debit' = direction === 'debit' ? 'debit' : 'credit';
    let timestampIso = new Date().toISOString();
    if (customDateTime && String(customDateTime).trim()) {
      const parsed = new Date(String(customDateTime));
      if (Number.isNaN(parsed.getTime())) {
        res.status(400).json({ error: 'Invalid date/time provided.' });
        return;
      }
      timestampIso = parsed.toISOString();
    }

    const cleanNarr = String(narration).trim();
    const cleanCounterparty = String(counterparty || 'Isbank Global Treasury').trim();
    const refId = generateRefId(txDirection === 'credit' ? 'CRD' : 'DBT');

    let newBalance = 0;
    let userRow: AuthUser | undefined;

    db.exec('BEGIN IMMEDIATE');
    try {
      userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as AuthUser | undefined;
      if (!userRow) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      if (txDirection === 'debit' && userRow.main_balance < numAmount) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: `Cannot debit $${numAmount.toLocaleString()}; current balance is $${userRow.main_balance.toLocaleString()}.` });
        return;
      }

      newBalance =
        txDirection === 'credit'
          ? Number((userRow.main_balance + numAmount).toFixed(2))
          : Number((userRow.main_balance - numAmount).toFixed(2));

      db.prepare('UPDATE users SET main_balance = ? WHERE id = ?').run(newBalance, userId);
      db.prepare(
        `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, 'completed', ?)`
      ).run(
        userId,
        refId,
        txDirection === 'credit' ? 'admin_credit' : 'admin_debit',
        txDirection,
        numAmount,
        cleanNarr,
        cleanCounterparty,
        JSON.stringify({ postedByAdmin: true, customDateTime: timestampIso }),
        newBalance,
        timestampIso
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Admin transaction failed.' });
      return;
    }

    const alert = buildTransactionAlertEmail({
      fullName: userRow.full_name,
      accountNumber: userRow.account_number,
      actionTitle: txDirection === 'credit' ? 'Account Credit Alert' : 'Account Debit Alert',
      direction: txDirection,
      amount: numAmount,
      currency: 'USD',
      narration: cleanNarr,
      counterparty: cleanCounterparty,
      refId,
      balanceAfter: newBalance,
      timestampIso,
    });
    await dispatchEmail({ to: userRow.email, subject: alert.subject, text: alert.text, html: alert.html, category: 'transaction' });

    res.json({ ok: true, refId, newBalance, timestampIso });
  });

  app.post('/api/admin/loans/:id/decision', requireAdminAuth, async (req, res) => {
    const loanId = Number(req.params.id);
    const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';

    const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(loanId) as
      | {
          id: number;
          user_id: number | null;
          applicant_name: string;
          applicant_email: string;
          loan_option: string;
          amount: number;
          status: string;
        }
      | undefined;

    if (!loan || loan.status !== 'pending') {
      res.status(404).json({ error: 'Pending loan not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE loans SET status = ? WHERE id = ?').run(decision, loanId);

      if (decision === 'approved' && loan.user_id) {
        const user = db.prepare("SELECT id, main_balance FROM users WHERE id = ? AND status = 'approved'").get(loan.user_id) as
          | { id: number; main_balance: number }
          | undefined;
        if (user) {
          const newBal = Number((user.main_balance + loan.amount).toFixed(2));
          db.prepare('UPDATE users SET main_balance = ? WHERE id = ?').run(newBal, user.id);
          db.prepare(
            `INSERT INTO transactions (user_id, ref_id, type, direction, amount, currency, narration, counterparty, metadata_json, balance_after, status, created_at)
             VALUES (?, ?, 'loan_disbursement', 'credit', ?, 'USD', ?, ?, '{}', ?, 'completed', ?)`
          ).run(
            user.id,
            generateRefId('LON'),
            loan.amount,
            `Loan Disbursement: ${loan.loan_option}`,
            'Isbank Global Credit Desk',
            newBal,
            now
          );
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(err);
      res.status(500).json({ error: 'Loan decision failed.' });
      return;
    }

    const mail = buildAccountStatusEmail({
      fullName: loan.applicant_name,
      statusTitle: `Loan Application ${decision === 'approved' ? 'Approved & Disbursed' : 'Declined'}`,
      summary:
        decision === 'approved'
          ? `Your ${loan.loan_option} request for $${loan.amount.toLocaleString()} has been approved and disbursed.`
          : `Your ${loan.loan_option} request for $${loan.amount.toLocaleString()} was declined following underwriting review.`,
    });
    await dispatchEmail({ to: loan.applicant_email, subject: mail.subject, text: mail.text, html: mail.html, category: 'loan' });

    res.json({ ok: true, status: decision });
  });

  app.post('/api/admin/cards/:id/decision', requireAdminAuth, async (req, res) => {
    const cardId = Number(req.params.id);
    const decision = req.body?.decision === 'declined' ? 'declined' : 'approved';
    const card = db.prepare('SELECT * FROM cards WHERE id = ?').get(cardId) as
      | { id: number; applicant_email: string; applicant_name: string; card_tier: string; card_number: string }
      | undefined;
    if (!card) {
      res.status(404).json({ error: 'Card request not found.' });
      return;
    }

    const nextStatus = decision === 'approved' ? 'active' : 'frozen';
    db.prepare('UPDATE cards SET status = ? WHERE id = ?').run(nextStatus, cardId);

    const mail = buildAccountStatusEmail({
      fullName: card.applicant_name,
      statusTitle: `${card.card_tier} Card ${decision === 'approved' ? 'Approved & Activated' : 'Declined'}`,
      summary:
        decision === 'approved'
          ? `Your ${card.card_tier} card ending in ${card.card_number.slice(-4)} has been approved and activated.`
          : `Your ${card.card_tier} card request ending in ${card.card_number.slice(-4)} was declined by Card Issuance Compliance.`,
    });
    await dispatchEmail({ to: card.applicant_email, subject: mail.subject, text: mail.text, html: mail.html, category: 'card' });

    res.json({ ok: true, status: nextStatus });
  });

  app.post('/api/admin/chat/:userId/reply', requireAdminAuth, (req, res) => {
    const userId = Number(req.params.userId);
    const text = String(req.body?.message || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Reply message cannot be empty.' });
      return;
    }

    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
    if (!user) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const now = new Date().toISOString();
    const result = db
      .prepare("INSERT INTO chat_messages (user_id, sender_role, message, created_at) VALUES (?, 'admin', ?, ?)")
      .run(userId, text, now);

    res.status(201).json({
      message: {
        id: Number(result.lastInsertRowid),
        user_id: userId,
        sender_role: 'admin',
        message: text,
        created_at: now,
      },
    });
  });

  // Short-lived download tickets for native browser/iframe ZIP downloads
  const zipDownloadTickets = new Map<string, number>();

  app.post('/api/admin/export-source-ticket', requireAdminAuth, (_req, res) => {
    const now = Date.now();
    for (const [k, exp] of zipDownloadTickets.entries()) {
      if (exp < now) zipDownloadTickets.delete(k);
    }
    const ticket = crypto.randomBytes(24).toString('hex');
    zipDownloadTickets.set(ticket, now + 120_000);
    res.json({ ticket });
  });

  // Export Complete Render-Ready Source ZIP
  app.get('/api/admin/export-source-zip', async (req, res) => {
    const ticket = typeof req.query.ticket === 'string' ? req.query.ticket.trim() : '';
    let authorized = false;

    if (ticket) {
      const exp = zipDownloadTickets.get(ticket);
      if (exp && exp >= Date.now()) {
        authorized = true;
      }
    }

    if (!authorized) {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (token) {
        const session = db
          .prepare('SELECT token, role, expires_at FROM sessions WHERE token = ?')
          .get(token) as { token: string; role: string; expires_at: number } | undefined;
        if (session && session.expires_at >= Date.now() && session.role === 'admin') {
          authorized = true;
        }
      }
    }

    if (!authorized) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }

    try {
      const zip = new JSZip();
      await addDirectoryToZip(zip, APP_ROOT, '');
      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 1 },
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Content-Disposition', 'attachment; filename="isbank-global-render-source.zip"');
      res.send(buffer);
    } catch (err) {
      console.error('ZIP export failed:', err);
      res.status(500).json({ error: 'Failed to package source ZIP.' });
    }
  });

  // Catch unknown API routes as JSON instead of returning index.html
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // --- Vite / Static Frontend Serving (handles /, /admin, /admin/, etc.) ---
  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
  if (!isProd) {
    const vite = await createViteServer({
      root: APP_ROOT,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(APP_ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  // Ensure API errors (such as oversized payloads or malformed JSON) always return JSON
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const status = err.status || (err.type === 'entity.too.large' ? 413 : 500);
    res.status(status).json({
      error:
        status === 413
          ? 'Uploaded image payload is too large. Please choose a smaller image.'
          : err.message || 'Internal server error.',
    });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Isbank Global server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
