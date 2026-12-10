export type AssetSymbol = 'USD' | 'BTC' | 'ETH' | 'SOL' | 'USDT' | 'BNB' | 'XRP';

export interface CryptoAssetRate {
  symbol: 'BTC' | 'ETH' | 'SOL' | 'USDT' | 'BNB' | 'XRP';
  name: string;
  priceUsd: number;
  change24h: number;
}

export interface ClearanceSection {
  label: string;
  code: string;
}

export interface UserProfile {
  id: number;
  fullName: string;
  nationality: string;
  country: string;
  state: string;
  city: string;
  houseAddress: string;
  cellNum: string;
  age: number;
  occupation: string;
  email: string;
  accountType: string;
  profilePictureData: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  accountNumber: string | null;
  mainBalance: number;
  cryptoBalances: Record<string, number>;
  clearanceEnabled?: boolean;
  createdAt: string;
  approvedAt: string | null;
}

export interface TransactionRecord {
  id: number;
  user_id: number;
  ref_id: string;
  type: string;
  direction: 'credit' | 'debit' | 'swap';
  amount: number;
  currency: string;
  narration: string;
  counterparty: string;
  metadata_json: string;
  balance_after: number;
  status: string;
  created_at: string;
}

export interface CardRecord {
  id: number;
  user_id: number | null;
  applicant_name: string;
  applicant_email: string;
  card_tier: CardTierId;
  card_number: string;
  expiry: string;
  cvv: string;
  delivery_address: string;
  status: 'pending' | 'active' | 'frozen';
  credit_limit: number;
  created_at: string;
}

export type CardTierId = 'Obsidian Metal' | 'Sovereign Gold' | 'EuroPlatinum' | 'Emerald Virtual';

export interface LoanRecord {
  id: number;
  user_id: number | null;
  applicant_name: string;
  applicant_email: string;
  loan_option: string;
  amount: number;
  tenure_months: number;
  interest_rate: number;
  monthly_payment: number;
  purpose: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface SavingsVault {
  id: number;
  user_id: number;
  plan_name: string;
  interest_rate: number;
  term_months: number;
  principal: number;
  accrued_interest: number;
  status: 'active' | 'withdrawn';
  created_at: string;
}

export interface CryptoInvestment {
  id: number;
  user_id: number;
  asset: string;
  plan_name: string;
  apy: number;
  amount_asset: number;
  usd_value_at_entry: number;
  status: 'active' | 'redeemed';
  created_at: string;
}

export interface ChatMessage {
  id: number;
  user_id: number;
  sender_role: 'user' | 'admin';
  message: string;
  created_at: string;
  full_name?: string;
  email?: string;
  account_number?: string | null;
}

export interface EmailMessage {
  id: number;
  recipient_email: string;
  subject: string;
  body_text: string;
  body_html: string;
  category: string;
  delivered_smtp: number;
  created_at: string;
}

export const CARD_TIERS: Array<{
  id: CardTierId;
  tagline: string;
  limit: string;
  annualFee: string;
  cashback: string;
  material: string;
  accentHex: string;
  metalColor: string;
}> = [
  {
    id: 'Obsidian Metal',
    tagline: 'Private Wealth · 28g Tungsten-Steel Core',
    limit: '$100,000',
    annualFee: '$450 / yr',
    cashback: '3.5% Global & Lounge Key',
    material: 'Anodized Brushed Obsidian',
    accentHex: '#f59e0b',
    metalColor: '#141923',
  },
  {
    id: 'Sovereign Gold',
    tagline: 'Premier Rewards · 24K Gold PVD Finish',
    limit: '$50,000',
    annualFee: '$195 / yr',
    cashback: '2.5% Dining & FX Zero-Fee',
    material: 'Brushed Sovereign Gold',
    accentHex: '#d97706',
    metalColor: '#9c7830',
  },
  {
    id: 'EuroPlatinum',
    tagline: 'Cross-Border SEPA & US Wire Companion',
    limit: '$25,000',
    annualFee: '$85 / yr',
    cashback: '1.8% Travel & Multi-Currency',
    material: 'Satin Aerospace Titanium',
    accentHex: '#94a3b8',
    metalColor: '#64748b',
  },
  {
    id: 'Emerald Virtual',
    tagline: 'Instant Crypto-Backed Settlement Card',
    limit: '$15,000',
    annualFee: '$0 / yr',
    cashback: '2.0% Instant Crypto Rewards',
    material: 'Frosted Emerald Glass',
    accentHex: '#10b981',
    metalColor: '#065f46',
  },
];

export const LOAN_OPTIONS = [
  {
    id: 'Personal Premier Loan',
    rate: 6.9,
    maxAmount: 150000,
    termOptions: [12, 24, 36, 48, 60],
    summary: 'Unsecured personal liquidity with fixed monthly repayments and same-day disbursement after approval.',
  },
  {
    id: 'Global Property Mortgage',
    rate: 4.2,
    maxAmount: 2500000,
    termOptions: [60, 120, 180, 240, 360],
    summary: 'Cross-border residential and commercial real estate financing across Europe and North America.',
  },
  {
    id: 'Business Expansion Credit',
    rate: 5.8,
    maxAmount: 750000,
    termOptions: [12, 24, 36, 48, 60],
    summary: 'Working capital and trade finance facility tailored for growing international enterprises.',
  },
  {
    id: 'Crypto-Collateralized Credit Line',
    rate: 5.1,
    maxAmount: 500000,
    termOptions: [6, 12, 24, 36],
    summary: 'Unlock USD liquidity against digital asset holdings without triggering a taxable crypto sale.',
  },
];

export const SAVINGS_PLANS = [
  { name: 'Flexible Liquid Vault', rate: 4.25, termMonths: 0, description: 'Instant liquidity with daily interest accrual and zero withdrawal penalties.' },
  { name: '6-Month Fixed Treasury', rate: 6.8, termMonths: 6, description: 'Locked 6-month institutional reserve backed by European sovereign notes.' },
  { name: '12-Month Sovereign Bond', rate: 8.5, termMonths: 12, description: 'Annual fixed-rate yield vault tailored for wealth preservation.' },
  { name: '24-Month Private Reserve', rate: 10.4, termMonths: 24, description: 'Maximum institutional APY for multi-year capital growth.' },
];
