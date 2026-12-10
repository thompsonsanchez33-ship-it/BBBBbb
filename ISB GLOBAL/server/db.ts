import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const currentDir = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(currentDir, '..');

const fallbackDataDir = path.resolve(projectRoot, 'data');
let dataDir = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : fallbackDataDir;

try {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.accessSync(dataDir, fs.constants.W_OK);
} catch (err) {
  console.warn(`DATA_DIR "${dataDir}" is not writable (${err instanceof Error ? err.message : 'permission error'}). Falling back to "${fallbackDataDir}".`);
  dataDir = fallbackDataDir;
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

const dbPath = path.join(dataDir, 'isbank.db');
export const db = new DatabaseSync(dbPath);

export const DEFAULT_CLEARANCE_CODES = [
  { label: 'IMF Clearance Code', code: '1048' },
  { label: 'COT Tax Clearance', code: '2094' },
  { label: 'Anti-Money Laundering Pin', code: '3381' },
  { label: 'Central Bank Authorization', code: '4920' },
];

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS system_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    nationality TEXT NOT NULL,
    country TEXT NOT NULL,
    state TEXT NOT NULL,
    city TEXT NOT NULL,
    house_address TEXT NOT NULL,
    cell_num TEXT NOT NULL,
    age INTEGER NOT NULL,
    occupation TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    account_type TEXT NOT NULL,
    id_document_data TEXT,
    profile_picture_data TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    account_number TEXT UNIQUE,
    main_balance REAL NOT NULL DEFAULT 0,
    crypto_balances TEXT NOT NULL DEFAULT '{"BTC":0,"ETH":0,"SOL":0,"USDT":0,"BNB":0}',
    clearance_enabled INTEGER NOT NULL DEFAULT 0,
    clearance_codes_json TEXT NOT NULL DEFAULT '[{"label":"IMF Clearance Code","code":"1048"},{"label":"COT Tax Clearance","code":"2094"},{"label":"Anti-Money Laundering Pin","code":"3381"},{"label":"Central Bank Authorization","code":"4920"}]',
    created_at TEXT NOT NULL,
    approved_at TEXT
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER,
    role TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    code TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS pending_transfers (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    payload_json TEXT NOT NULL,
    current_step INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    ref_id TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    direction TEXT NOT NULL,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    narration TEXT NOT NULL,
    counterparty TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    balance_after REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'completed',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    applicant_name TEXT NOT NULL,
    applicant_email TEXT NOT NULL,
    card_tier TEXT NOT NULL,
    card_number TEXT NOT NULL,
    expiry TEXT NOT NULL,
    cvv TEXT NOT NULL,
    delivery_address TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    credit_limit REAL NOT NULL DEFAULT 25000,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS loans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    applicant_name TEXT NOT NULL,
    applicant_email TEXT NOT NULL,
    loan_option TEXT NOT NULL,
    amount REAL NOT NULL,
    tenure_months INTEGER NOT NULL,
    interest_rate REAL NOT NULL,
    monthly_payment REAL NOT NULL,
    purpose TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS savings_vaults (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan_name TEXT NOT NULL,
    interest_rate REAL NOT NULL,
    term_months INTEGER NOT NULL,
    principal REAL NOT NULL,
    accrued_interest REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS crypto_investments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    asset TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    apy REAL NOT NULL,
    amount_asset REAL NOT NULL,
    usd_value_at_entry REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    sender_role TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipient_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    body_text TEXT NOT NULL,
    body_html TEXT NOT NULL,
    category TEXT NOT NULL,
    delivered_smtp INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
`);

// Safe migrations for pre-existing databases
const userCols = db.prepare("PRAGMA table_info('users')").all() as Array<{ name: string }>;
const colNames = new Set(userCols.map((c) => c.name));
if (!colNames.has('clearance_enabled')) {
  db.exec('ALTER TABLE users ADD COLUMN clearance_enabled INTEGER NOT NULL DEFAULT 0;');
}
if (!colNames.has('clearance_codes_json')) {
  db.exec(
    `ALTER TABLE users ADD COLUMN clearance_codes_json TEXT NOT NULL DEFAULT '${JSON.stringify(DEFAULT_CLEARANCE_CODES)}';`
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generate12DigitAccountNumber(): string {
  for (let i = 0; i < 20; i++) {
    const prefix = '4082';
    const rest = String(crypto.randomInt(10000000, 99999999));
    const candidate = `${prefix}${rest}`;
    const existing = db.prepare('SELECT id FROM users WHERE account_number = ?').get(candidate);
    if (!existing) return candidate;
  }
  return `4082${Date.now().toString().slice(-8)}`;
}

export function generateCardNumber(tier: string): string {
  const binMap: Record<string, string> = {
    'Obsidian Metal': '5412',
    'Sovereign Gold': '4916',
    EuroPlatinum: '4532',
    'Emerald Virtual': '5289',
  };
  const bin = binMap[tier] || '4532';
  const g2 = String(crypto.randomInt(1000, 9999));
  const g3 = String(crypto.randomInt(1000, 9999));
  const g4 = String(crypto.randomInt(1000, 9999));
  return `${bin} ${g2} ${g3} ${g4}`;
}

export function generateRefId(prefix = 'ISB'): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  const ts = Date.now().toString().slice(-6);
  return `${prefix}-${ts}-${rand}`;
}
