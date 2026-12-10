import { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Send,
  PlusCircle,
  ArrowDownToLine,
  Zap,
  CreditCard,
  Bitcoin,
  PiggyBank,
  Landmark,
  History,
  FileText,
  MessageSquare,
  Settings,
  LogOut,
  Copy,
  Check,
  Trash2,
  Eye,
  EyeOff,
  Download,
  Globe,
  Upload,
  Menu,
  X,
  ShieldCheck,
  CheckCircle2,
  Lock,
  ArrowRight,
} from 'lucide-react';
import {
  CARD_TIERS,
  CardRecord,
  CardTierId,
  ChatMessage,
  CryptoAssetRate,
  CryptoInvestment,
  LOAN_OPTIONS,
  LoanRecord,
  SAVINGS_PLANS,
  SavingsVault,
  TransactionRecord,
  UserProfile,
} from '../types';
import { LANGUAGES, LanguageCode, useTranslation } from '../i18n/translations';
import { BankLogo } from './BankLogo';
import { ThreeCardPreview } from './ThreeCardPreview';
import { ReceiptModal } from './ReceiptModal';
import { downloadAccountStatementPDF } from '../utils/pdfGenerator';
import { compressImageToDataUrl } from '../utils/imageCompress';

type DashboardTab =
  | 'overview'
  | 'transfer'
  | 'add_money'
  | 'withdraw'
  | 'utilities'
  | 'cards'
  | 'crypto'
  | 'savings'
  | 'loans'
  | 'history'
  | 'statement'
  | 'chat'
  | 'settings';

interface UserDashboardProps {
  token: string;
  initialUser: UserProfile;
  rates: CryptoAssetRate[];
  onSignOut: () => void;
}

const ELECTRICITY_PROVIDERS = [
  'PGE Energetyka (Poland)',
  'EnBW Energie (Germany)',
  'Entergy New Orleans (USA)',
  'Bosphorus Enerji (Turkey)',
  'ConEdison New York (USA)',
];

const TV_PROVIDERS = [
  'Canal+ / Polsat Box',
  'Sky Deutschland',
  'Comcast Xfinity TV',
  'Turkcell TV+',
  'DirecTV Global',
];

const CRYPTO_INVEST_PLANS = [
  { asset: 'BTC', planName: 'Bitcoin Institutional Reserve', apy: 4.8 },
  { asset: 'ETH', planName: 'Ethereum Validator Staking', apy: 5.4 },
  { asset: 'SOL', planName: 'Solana Liquid Staking', apy: 7.2 },
  { asset: 'USDT', planName: 'Tether Treasury Liquidity', apy: 6.5 },
  { asset: 'BNB', planName: 'BNB Sovereign Vault', apy: 6.1 },
];

export function UserDashboard({ token, initialUser, rates: initialRates, onSignOut }: UserDashboardProps) {
  const { lang, setLang, t } = useTranslation();

  const [tab, setTab] = useState<DashboardTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<UserProfile>(initialUser);
  const [rates, setRates] = useState<CryptoAssetRate[]>(initialRates);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [cards, setCards] = useState<CardRecord[]>([]);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [vaults, setVaults] = useState<SavingsVault[]>([]);
  const [investments, setInvestments] = useState<CryptoInvestment[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [copiedAcct, setCopiedAcct] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [selectedReceiptTx, setSelectedReceiptTx] = useState<TransactionRecord | null>(null);

  // Transfer State & 4-Step Clearance Flow
  const [transferMode, setTransferMode] = useState<'local' | 'international'>('local');
  const [recipientName, setRecipientName] = useState('');
  const [recipientAccount, setRecipientAccount] = useState('');
  const [bankName, setBankName] = useState('');
  const [routingOrSwift, setRoutingOrSwift] = useState('');
  const [transferCountry, setTransferCountry] = useState('Poland');
  const [transferCurrency, setTransferCurrency] = useState('USD');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNarration, setTransferNarration] = useState('');
  const [pendingClearance, setPendingClearance] = useState<{
    transferToken: string;
    stepIndex: number;
    stepLabel: string;
    totalSteps: number;
    recipientSummary: string;
    amount: number;
    currency: string;
    narration: string;
  } | null>(null);
  const [clearanceCodeInput, setClearanceCodeInput] = useState('');
  const [completedTransferTx, setCompletedTransferTx] = useState<TransactionRecord | null>(null);

  // Add Money State
  const [addAmount, setAddAmount] = useState('');
  const [addMethod, setAddMethod] = useState('Bank Wire Deposit');
  const [addNarration, setAddNarration] = useState('');

  // Withdraw State
  const [withdrawMode, setWithdrawMode] = useState<'bank' | 'crypto'>('bank');
  const [withdrawSourceAsset, setWithdrawSourceAsset] = useState('USD');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawDest, setWithdrawDest] = useState('');
  const [withdrawBankNet, setWithdrawBankNet] = useState('');
  const [withdrawNarration, setWithdrawNarration] = useState('');

  // Utilities State
  const [utilCategory, setUtilCategory] = useState<'electricity' | 'tv_cable'>('electricity');
  const [utilProvider, setUtilProvider] = useState(ELECTRICITY_PROVIDERS[0]);
  const [utilSubscriber, setUtilSubscriber] = useState('');
  const [utilAmount, setUtilAmount] = useState('');
  const [utilNarration, setUtilNarration] = useState('');

  // Cards Order State
  const [orderCardTier, setOrderCardTier] = useState<CardTierId>('Obsidian Metal');
  const [orderCardName, setOrderCardName] = useState(initialUser.fullName);
  const [orderDeliveryAddr, setOrderDeliveryAddr] = useState(
    `${initialUser.houseAddress}, ${initialUser.city}, ${initialUser.country}`
  );
  const [revealedCardIds, setRevealedCardIds] = useState<Record<number, boolean>>({});

  // Crypto Swap & Invest State
  const [swapFrom, setSwapFrom] = useState('USD');
  const [swapTo, setSwapTo] = useState('BTC');
  const [swapAmount, setSwapAmount] = useState('');
  const [swapNarration, setSwapNarration] = useState('');
  const [investPlanIdx, setInvestPlanIdx] = useState(0);
  const [investAmount, setInvestAmount] = useState('');

  // Savings State
  const [savingsPlanIdx, setSavingsPlanIdx] = useState(0);
  const [savingsAmount, setSavingsAmount] = useState('');
  const [savingsNarration, setSavingsNarration] = useState('');

  // Loan State
  const [loanOptionId, setLoanOptionId] = useState(LOAN_OPTIONS[0].id);
  const [loanAmount, setLoanAmount] = useState('25000');
  const [loanTenure, setLoanTenure] = useState(36);
  const [loanPurpose, setLoanPurpose] = useState('');

  // History & Statement State
  const [historySearch, setHistorySearch] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState('all');
  const [selectedTxIds, setSelectedTxIds] = useState<number[]>([]);
  const [statementFilter, setStatementFilter] = useState<'all' | 'credit' | 'debit'>('all');

  // Chat State
  const [chatInput, setChatInput] = useState('');

  // Settings State
  const [setCell, setSetCell] = useState(initialUser.cellNum);
  const [setAddr, setSetAddr] = useState(initialUser.houseAddress);
  const [setCity, setSetCity] = useState(initialUser.city);
  const [setStateVal, setSetStateVal] = useState(initialUser.state);
  const [setOccupation, setSetOccupation] = useState(initialUser.occupation);
  const [setAvatarPreview, setSetAvatarPreview] = useState<string | null>(initialUser.profilePictureData);
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');

  const [busy, setBusy] = useState(false);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  const refreshAll = useCallback(async () => {
    try {
      const [meRes, txRes, cardRes, loanRes, savRes, invRes, chatRes] = await Promise.all([
        fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/transactions', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/cards', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/loans', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/savings', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/crypto/investments', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/chat', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (meRes.ok) {
        const d = await meRes.json();
        setUser(d.user);
        if (d.rates) setRates(d.rates);
      }
      if (txRes.ok) setTransactions((await txRes.json()).transactions || []);
      if (cardRes.ok) setCards((await cardRes.json()).cards || []);
      if (loanRes.ok) setLoans((await loanRes.json()).loans || []);
      if (savRes.ok) setVaults((await savRes.json()).vaults || []);
      if (invRes.ok) setInvestments((await invRes.json()).investments || []);
      if (chatRes.ok) setChatMessages((await chatRes.json()).messages || []);
    } catch {
      // ignore transient poll error
    }
  }, [token]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Poll instant chat every 4s when chat tab is active
  useEffect(() => {
    if (tab !== 'chat') return;
    const id = setInterval(async () => {
      const res = await fetch('/api/chat', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        setChatMessages(data.messages || []);
      }
    }, 4000);
    return () => clearInterval(id);
  }, [tab, token]);

  const priceOf = (sym: string) => {
    if (sym === 'USD') return 1;
    return rates.find((r) => r.symbol === sym)?.priceUsd || 0;
  };

  const totalCryptoUsd = Object.entries(user.cryptoBalances || {}).reduce((sum, [sym, qty]) => {
    return sum + Number(qty || 0) * priceOf(sym);
  }, 0);

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
  };

  const parseJsonSafe = async (res: Response): Promise<Record<string, any>> => {
    const text = await res.text();
    try {
      return JSON.parse(text) as Record<string, any>;
    } catch {
      return {
        error:
          res.status === 413
            ? 'Uploaded image is too large for the server. Please select a smaller image.'
            : `Server returned status ${res.status}. Please retry.`,
      };
    }
  };

  const handleCopyAccount = () => {
    if (!user.accountNumber) return;
    navigator.clipboard?.writeText(user.accountNumber);
    setCopiedAcct(true);
    setTimeout(() => setCopiedAcct(false), 1800);
  };

  const submitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    setCompletedTransferTx(null);
    try {
      const res = await fetch('/api/banking/transfer', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          transferMode,
          recipientName,
          recipientAccount,
          bankName,
          routingOrSwift,
          country: transferMode === 'international' ? transferCountry : user.country,
          currency: transferCurrency,
          amount: Number(transferAmount),
          narration: transferNarration,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        notify('err', data.error || 'Could not initiate transfer.');
      } else if (data.requiresClearance) {
        setPendingClearance({
          transferToken: data.transferToken,
          stepIndex: Number(data.stepIndex || 0),
          stepLabel: String(data.stepLabel || 'Transfer Clearance Verification'),
          totalSteps: Number(data.totalSteps || 4),
          recipientSummary: `${recipientName} (${bankName})`,
          amount: Number(transferAmount),
          currency: transferCurrency,
          narration: transferNarration,
        });
        setClearanceCodeInput('');
        notify('ok', `Clearance required: Step 1 of ${data.totalSteps || 4} initialized.`);
      } else {
        notify('ok', `Transfer completed (Ref: ${data.refId}).`);
        setRecipientName('');
        setRecipientAccount('');
        setBankName('');
        setRoutingOrSwift('');
        setTransferAmount('');
        setTransferNarration('');
        refreshAll();
        if (data.transaction) {
          setCompletedTransferTx(data.transaction);
          setSelectedReceiptTx(data.transaction);
        }
      }
    } catch {
      notify('err', 'Connection error initiating transfer. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const submitClearanceStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingClearance) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/banking/transfer/verify-step', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          transferToken: pendingClearance.transferToken,
          code: clearanceCodeInput.trim(),
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        notify('err', data.error || 'Verification code rejected.');
      } else if (!data.completed) {
        const verifiedStepNum = pendingClearance.stepIndex + 1;
        setPendingClearance((prev) =>
          prev
            ? {
                ...prev,
                stepIndex: Number(data.stepIndex),
                stepLabel: String(data.stepLabel),
                totalSteps: Number(data.totalSteps || 4),
              }
            : null
        );
        setClearanceCodeInput('');
        notify(
          'ok',
          `Security step ${verifiedStepNum} of ${data.totalSteps || 4} verified. Redirecting to ${data.stepLabel}...`
        );
      } else {
        setPendingClearance(null);
        setClearanceCodeInput('');
        setRecipientName('');
        setRecipientAccount('');
        setBankName('');
        setRoutingOrSwift('');
        setTransferAmount('');
        setTransferNarration('');
        notify('ok', `All 4 clearance verifications passed. Transfer completed (Ref: ${data.refId}).`);
        refreshAll();
        if (data.transaction) {
          setCompletedTransferTx(data.transaction);
          setSelectedReceiptTx(data.transaction);
        }
      }
    } catch {
      notify('err', 'Connection error verifying clearance step. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const submitAddMoney = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/banking/add-money', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          amount: Number(addAmount),
          method: addMethod,
          narration: addNarration,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) notify('err', data.error || 'Deposit failed.');
      else {
        notify('ok', `Funds added successfully (Ref: ${data.refId}).`);
        setAddAmount('');
        setAddNarration('');
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error processing deposit. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const submitWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/banking/withdraw', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          withdrawMode,
          sourceAsset: withdrawMode === 'crypto' ? withdrawSourceAsset : 'USD',
          amount: Number(withdrawAmount),
          destination: withdrawDest,
          bankOrNetwork: withdrawBankNet,
          narration: withdrawNarration,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) notify('err', data.error || 'Withdrawal failed.');
      else {
        notify('ok', `Withdrawal processed (Ref: ${data.refId}).`);
        setWithdrawAmount('');
        setWithdrawDest('');
        setWithdrawBankNet('');
        setWithdrawNarration('');
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error processing withdrawal. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const submitUtility = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/banking/utilities', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          category: utilCategory,
          provider: utilProvider,
          subscriberNumber: utilSubscriber,
          amount: Number(utilAmount),
          narration: utilNarration,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) notify('err', data.error || 'Utility payment failed.');
      else {
        notify('ok', `Bill payment confirmed (Ref: ${data.refId}).`);
        setUtilSubscriber('');
        setUtilAmount('');
        setUtilNarration('');
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error paying utility bill. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const submitCardOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/cards/order', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          cardTier: orderCardTier,
          cardholderName: orderCardName,
          deliveryAddress: orderDeliveryAddr,
          narration: `Card Order: ${orderCardTier}`,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) notify('err', data.error || 'Card request failed.');
      else {
        notify('ok', `${orderCardTier} card request submitted for Admin approval & activation!`);
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error submitting card request. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const toggleFreezeCard = async (cardId: number) => {
    try {
      const res = await fetch(`/api/cards/${cardId}/toggle-freeze`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) refreshAll();
    } catch {
      notify('err', 'Connection error updating card status.');
    }
  };

  const submitCryptoSwap = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/crypto/swap', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          fromAsset: swapFrom,
          toAsset: swapTo,
          fromAmount: Number(swapAmount),
          narration: swapNarration,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) notify('err', data.error || 'Swap failed.');
      else {
        notify('ok', `Swap settled! Received ${data.receivedAmount} ${swapTo} (Ref: ${data.refId}).`);
        setSwapAmount('');
        setSwapNarration('');
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error settling crypto swap. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const submitCryptoInvest = async (e: React.FormEvent) => {
    e.preventDefault();
    const plan = CRYPTO_INVEST_PLANS[investPlanIdx];
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/crypto/invest', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          asset: plan.asset,
          planName: plan.planName,
          apy: plan.apy,
          amountAsset: Number(investAmount),
          narration: `Crypto Yield Stake: ${plan.planName}`,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) notify('err', data.error || 'Crypto allocation failed.');
      else {
        notify('ok', `Allocated ${investAmount} ${plan.asset} into ${plan.planName}.`);
        setInvestAmount('');
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error creating crypto investment. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const redeemInvestment = async (id: number) => {
    try {
      const res = await fetch(`/api/crypto/invest/${id}/redeem`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        notify('ok', 'Crypto staking position redeemed with accrued yield.');
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error redeeming investment.');
    }
  };

  const submitSavings = async (e: React.FormEvent) => {
    e.preventDefault();
    const plan = SAVINGS_PLANS[savingsPlanIdx];
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/savings/create', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          planName: plan.name,
          interestRate: plan.rate,
          termMonths: plan.termMonths,
          amount: Number(savingsAmount),
          narration: savingsNarration || `Savings Vault: ${plan.name} (${plan.rate}% APY)`,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) notify('err', data.error || 'Savings vault creation failed.');
      else {
        notify('ok', `Opened ${plan.name} vault (Ref: ${data.refId}).`);
        setSavingsAmount('');
        setSavingsNarration('');
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error opening savings vault. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const withdrawSavings = async (vaultId: number) => {
    try {
      const res = await fetch(`/api/savings/${vaultId}/withdraw`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafe(res);
      if (res.ok) {
        notify('ok', `Withdrew $${Number(data.payout).toLocaleString()} (principal + interest) to main balance.`);
        refreshAll();
      } else {
        notify('err', data.error || 'Could not withdraw savings vault.');
      }
    } catch {
      notify('err', 'Connection error withdrawing savings vault.');
    }
  };

  const submitLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const opt = LOAN_OPTIONS.find((l) => l.id === loanOptionId) || LOAN_OPTIONS[0];
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/loans/apply', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          loanOption: opt.id,
          amount: Number(loanAmount),
          tenureMonths: loanTenure,
          interestRate: opt.rate,
          purpose: loanPurpose,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) notify('err', data.error || 'Could not submit loan request.');
      else {
        notify('ok', `Loan application (${opt.id}) submitted for Admin approval & disbursement.`);
        setLoanPurpose('');
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error submitting loan request. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const deleteSelectedTransactions = async (idsToDelete: number[]) => {
    if (idsToDelete.length === 0) return;
    try {
      const res = await fetch('/api/transactions', {
        method: 'DELETE',
        headers: authHeaders,
        body: JSON.stringify({ ids: idsToDelete }),
      });
      if (res.ok) {
        setSelectedTxIds((prev) => prev.filter((id) => !idsToDelete.includes(id)));
        setSelectedReceiptTx(null);
        notify('ok', `Deleted ${idsToDelete.length} transaction record(s).`);
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error deleting transactions.');
    }
  };

  const sendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ message: chatInput }),
      });
      if (res.ok) {
        setChatInput('');
        refreshAll();
      }
    } catch {
      notify('err', 'Connection error sending message.');
    }
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 640, 220_000);
      setSetAvatarPreview(compressed);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Profile picture must be PNG, JPEG, or WebP.');
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          cellNum: setCell,
          houseAddress: setAddr,
          city: setCity,
          state: setStateVal,
          occupation: setOccupation,
          profilePictureData: setAvatarPreview,
          currentPassword: currPwd || undefined,
          newPassword: newPwd || undefined,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) notify('err', data.error || 'Could not update settings.');
      else {
        setUser(data.user);
        setCurrPwd('');
        setNewPwd('');
        notify('ok', 'Account settings & profile picture updated.');
      }
    } catch {
      notify('err', 'Connection error saving account settings. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const navItems: Array<{ id: DashboardTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: t('dashboardOverview'), icon: LayoutDashboard },
    { id: 'transfer', label: t('dashboardTransfer'), icon: Send },
    { id: 'add_money', label: t('dashboardAddMoney'), icon: PlusCircle },
    { id: 'withdraw', label: t('dashboardWithdraw'), icon: ArrowDownToLine },
    { id: 'utilities', label: t('dashboardUtilities'), icon: Zap },
    { id: 'cards', label: t('dashboardCards'), icon: CreditCard },
    { id: 'crypto', label: t('dashboardCrypto'), icon: Bitcoin },
    { id: 'savings', label: t('dashboardSavings'), icon: PiggyBank },
    { id: 'loans', label: t('dashboardLoans'), icon: Landmark },
    { id: 'history', label: t('dashboardHistory'), icon: History },
    { id: 'statement', label: t('dashboardStatement'), icon: FileText },
    { id: 'chat', label: t('dashboardChat'), icon: MessageSquare },
    { id: 'settings', label: t('dashboardSettings'), icon: Settings },
  ];

  const filteredTransactions = transactions.filter((tx) => {
    const matchesType = historyTypeFilter === 'all' || tx.type === historyTypeFilter;
    const q = historySearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      tx.ref_id.toLowerCase().includes(q) ||
      tx.narration.toLowerCase().includes(q) ||
      tx.counterparty.toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  const statementTransactions = transactions.filter((tx) => {
    if (statementFilter === 'all') return true;
    return tx.direction === statementFilter;
  });

  const swapFromPrice = priceOf(swapFrom);
  const swapToPrice = priceOf(swapTo);
  const swapPreviewOut =
    Number(swapAmount) > 0 && swapFromPrice > 0 && swapToPrice > 0
      ? (Number(swapAmount) * swapFromPrice) / swapToPrice
      : 0;

  return (
    <div className="min-h-screen bg-[#080B10] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 border-r border-slate-800 bg-[#0B1018] shrink-0">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-800">
          <BankLogo size={24} />
          <span className="font-display font-bold text-white tracking-tight">Isbank Global</span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setFeedback(null);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium text-red-300 hover:bg-red-950/50 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{t('signOut')}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#0B1018] border-r border-slate-800 flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
              <span className="font-display font-bold text-white">Isbank Global</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium ${
                      tab === item.id ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={onSignOut}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-red-300"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('signOut')}</span>
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Dashboard Header */}
        <header className="border-b border-slate-800 bg-[#0B1018] px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-700 text-slate-300"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <p className="text-xs text-slate-400">{t('accountNumberLabel')}</p>
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-sm font-bold text-amber-400 tracking-wider">
                  {user.accountNumber}
                </span>
                <button
                  type="button"
                  onClick={handleCopyAccount}
                  className="text-slate-400 hover:text-white"
                  title="Copy 12-digit account number"
                >
                  {copiedAcct ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <div className="text-right hidden sm:block">
              <p className="text-[11px] text-slate-400">{t('mainBalanceLabel')}</p>
              <p className="font-mono-tabular text-sm font-bold text-white">
                ${user.mainBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <div className="text-right hidden sm:block">
              <p className="text-[11px] text-slate-400">{t('cryptoBalanceLabel')}</p>
              <p className="font-mono-tabular text-sm font-bold text-emerald-400">
                ${totalCryptoUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>

            <div className="inline-flex items-center gap-1.5 border border-slate-700 rounded-lg px-2 py-1 bg-slate-900">
              <Globe className="w-3.5 h-3.5 text-amber-400" />
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as LanguageCode)}
                className="bg-transparent text-xs text-slate-200 focus:outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-slate-900">
                    {l.native}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2.5">
              {user.profilePictureData ? (
                <img
                  src={user.profilePictureData}
                  alt={user.fullName}
                  className="w-9 h-9 rounded-full object-cover border border-amber-500/60"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-amber-400">
                  {user.fullName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="hidden md:block">
                <p className="text-xs font-semibold text-white leading-tight">{user.fullName}</p>
                <p className="text-[11px] text-slate-400 leading-tight">{user.accountType}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Dashboard Body */}
        <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
          {feedback && (
            <div
              className={`px-4 py-3 rounded-lg border text-sm flex items-center justify-between ${
                feedback.type === 'ok'
                  ? 'border-emerald-900 bg-emerald-950/60 text-emerald-200'
                  : 'border-red-900 bg-red-950/60 text-red-200'
              }`}
            >
              <span>{feedback.text}</span>
              <button type="button" onClick={() => setFeedback(null)} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="rounded-xl border border-slate-800 bg-[#0D121B] p-6">
                  <p className="text-xs text-slate-400">{t('mainBalanceLabel')}</p>
                  <p className="font-mono-tabular text-3xl font-bold text-white mt-2">
                    ${user.mainBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-xs text-slate-500 mt-3">
                    Account #{user.accountNumber} · {user.accountType}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0D121B] p-6">
                  <p className="text-xs text-slate-400">{t('cryptoBalanceLabel')}</p>
                  <p className="font-mono-tabular text-3xl font-bold text-emerald-400 mt-2">
                    ${totalCryptoUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <div className="flex flex-wrap gap-3 mt-3 text-xs font-mono-tabular text-slate-300">
                    {Object.entries(user.cryptoBalances || {}).map(([sym, qty]) => (
                      <span key={sym}>
                        {sym}: {Number(qty || 0).toFixed(4)}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0D121B] p-6 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-slate-400">Active Products</p>
                    <p className="font-mono-tabular text-2xl font-bold text-amber-400 mt-2">
                      {cards.length} Cards · {vaults.filter((v) => v.status === 'active').length} Vaults
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-3">
                    <button
                      type="button"
                      onClick={() => setTab('transfer')}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold"
                    >
                      Send Money
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('add_money')}
                      className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                    >
                      Add Money
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('crypto')}
                      className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                    >
                      Swap Crypto
                    </button>
                  </div>
                </div>
              </div>

              {/* Recent Transactions */}
              <div className="rounded-xl border border-slate-800 bg-[#0D121B] overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold text-white">Recent Activity</h3>
                  <button
                    type="button"
                    onClick={() => setTab('history')}
                    className="text-xs text-amber-400 hover:underline"
                  >
                    Full History &amp; Receipts
                  </button>
                </div>
                <div className="divide-y divide-slate-800/70">
                  {transactions.slice(0, 6).map((tx) => (
                    <div
                      key={tx.id}
                      onClick={() => setSelectedReceiptTx(tx)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setSelectedReceiptTx(tx);
                      }}
                      className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-900/50 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{tx.narration}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {tx.counterparty} · {tx.ref_id} · {new Date(tx.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <span
                        className={`font-mono-tabular text-sm font-semibold whitespace-nowrap ${
                          tx.direction === 'credit'
                            ? 'text-emerald-400'
                            : tx.direction === 'debit'
                            ? 'text-slate-200'
                            : 'text-amber-400'
                        }`}
                      >
                        {tx.direction === 'credit' ? '+' : tx.direction === 'debit' ? '-' : ''}$
                        {tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                  {transactions.length === 0 && (
                    <div className="px-6 py-10 text-center text-sm text-slate-500">
                      No transactions yet. Use Add Money or Crypto Swap to begin.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TRANSFER (LOCAL & INTERNATIONAL + 4-STEP CLEARANCE REDIRECTION FLOW) */}
          {tab === 'transfer' && (
            <div className="max-w-2xl rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-5">
              {pendingClearance ? (
                <div className="space-y-6">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
                        <Lock className="w-5 h-5 text-amber-400" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
                          Transfer Clearance Security — Step {pendingClearance.stepIndex + 1} of {pendingClearance.totalSteps}
                        </p>
                        <h2 className="font-display text-xl font-bold text-white mt-0.5">
                          {pendingClearance.stepLabel}
                        </h2>
                      </div>
                    </div>
                  </div>

                  {/* 4-Step Sequential Progress Bar */}
                  <div className="grid grid-cols-4 gap-2">
                    {[0, 1, 2, 3].map((idx) => {
                      const done = idx < pendingClearance.stepIndex;
                      const current = idx === pendingClearance.stepIndex;
                      return (
                        <div
                          key={idx}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium flex items-center justify-between ${
                            done
                              ? 'border-emerald-700 bg-emerald-950/60 text-emerald-300'
                              : current
                              ? 'border-amber-500 bg-amber-500/10 text-amber-300'
                              : 'border-slate-800 bg-slate-950 text-slate-500'
                          }`}
                        >
                          <span>Code {idx + 1}</span>
                          {done ? <Check className="w-3.5 h-3.5" /> : <span>{current ? 'Active' : 'Wait'}</span>}
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-4 text-xs text-slate-300 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Beneficiary:</span>
                      <span className="font-medium text-white">{pendingClearance.recipientSummary}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Transfer Amount:</span>
                      <span className="font-mono-tabular font-semibold text-amber-400">
                        ${pendingClearance.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} ({pendingClearance.currency})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Narration:</span>
                      <span className="text-slate-200">{pendingClearance.narration}</span>
                    </div>
                  </div>

                  <form onSubmit={submitClearanceStep} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Enter Digits for <strong className="text-amber-400">{pendingClearance.stepLabel}</strong>
                      </label>
                      <input
                        key={`clearance-step-${pendingClearance.stepIndex}`}
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        required
                        value={clearanceCodeInput}
                        onChange={(e) => setClearanceCodeInput(e.target.value)}
                        placeholder={`Enter verification digits for ${pendingClearance.stepLabel}`}
                        className="w-full px-4 py-3 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-base tracking-widest text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingClearance(null);
                          setClearanceCodeInput('');
                          setFeedback(null);
                        }}
                        className="px-4 py-2.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800"
                      >
                        Cancel Transfer
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        {busy
                          ? 'Verifying...'
                          : pendingClearance.stepIndex < pendingClearance.totalSteps - 1
                          ? `Verify & Proceed to Step ${pendingClearance.stepIndex + 2}`
                          : 'Complete Transfer & Generate Receipt'}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                </div>
              ) : completedTransferTx ? (
                <div className="py-6 text-center space-y-5">
                  <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">Transfer Executed Successfully</h2>
                    <p className="text-sm text-slate-400 mt-1">
                      Reference: <span className="font-mono-tabular text-amber-400">{completedTransferTx.ref_id}</span> ·{' '}
                      Amount: <span className="font-mono-tabular text-white font-semibold">${completedTransferTx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedReceiptTx(completedTransferTx)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                    >
                      <FileText className="w-4 h-4" />
                      View Customized Receipt &amp; PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompletedTransferTx(null)}
                      className="px-5 py-2.5 rounded-lg border border-slate-700 text-sm font-medium text-slate-200 hover:bg-slate-800"
                    >
                      New Transfer
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                    <div>
                      <h2 className="font-display text-xl font-semibold">Transfer Funds</h2>
                      {user.clearanceEnabled && (
                        <p className="text-xs text-amber-400 mt-0.5">
                          4-Step Transfer Clearance Security Codes Active
                        </p>
                      )}
                    </div>
                    <div className="flex gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setTransferMode('local')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                          transferMode === 'local' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                        }`}
                      >
                        Local Transfer
                      </button>
                      <button
                        type="button"
                        onClick={() => setTransferMode('international')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                          transferMode === 'international' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                        }`}
                      >
                        International Wire
                      </button>
                    </div>
                  </div>

                  <form onSubmit={submitTransfer} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Recipient Full Name</label>
                        <input
                          type="text"
                          required
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Recipient Account / IBAN (or 12-Digit Isbank ID)</label>
                        <input
                          type="text"
                          required
                          value={recipientAccount}
                          onChange={(e) => setRecipientAccount(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Recipient Bank Name</label>
                        <input
                          type="text"
                          required
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">
                          {transferMode === 'international' ? 'SWIFT / BIC Code' : 'Routing / Sort Code'}
                        </label>
                        <input
                          type="text"
                          required={transferMode === 'international'}
                          value={routingOrSwift}
                          onChange={(e) => setRoutingOrSwift(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono text-sm text-white"
                        />
                      </div>
                      {transferMode === 'international' && (
                        <>
                          <div>
                            <label className="block text-xs text-slate-300 mb-1">Destination Country</label>
                            <input
                              type="text"
                              required
                              value={transferCountry}
                              onChange={(e) => setTransferCountry(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-slate-300 mb-1">Settlement Currency</label>
                            <select
                              value={transferCurrency}
                              onChange={(e) => setTransferCurrency(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                            >
                              <option value="USD">USD ($)</option>
                              <option value="EUR">EUR (€)</option>
                              <option value="PLN">PLN (zł)</option>
                              <option value="GBP">GBP (£)</option>
                            </select>
                          </div>
                        </>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        Amount (USD){transferMode === 'international' ? ' — $15 SWIFT Wire Fee Applies' : ' — Zero Local Fee'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        required
                        value={transferAmount}
                        onChange={(e) => setTransferAmount(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-sm text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">{t('narrationLabel')}</label>
                      <input
                        type="text"
                        required
                        value={transferNarration}
                        onChange={(e) => setTransferNarration(e.target.value)}
                        placeholder="e.g. Invoice #402 settlement"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                    >
                      {busy ? 'Executing...' : `Send ${transferMode === 'international' ? 'International Wire' : 'Local Transfer'}`}
                    </button>
                  </form>
                </>
              )}
            </div>
          )}

          {/* ADD MONEY */}
          {tab === 'add_money' && (
            <div className="max-w-xl rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-5">
              <h2 className="font-display text-xl font-semibold border-b border-slate-800 pb-4">Add Money to Account</h2>
              <form onSubmit={submitAddMoney} className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Funding Method</label>
                  <select
                    value={addMethod}
                    onChange={(e) => setAddMethod(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  >
                    <option value="Bank Wire Deposit">Bank Wire Deposit (SWIFT / SEPA)</option>
                    <option value="External Debit / Credit Card">External Debit / Credit Card</option>
                    <option value="Crypto Liquidity Settlement">Crypto Liquidity Settlement</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Deposit Amount (USD)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={addAmount}
                    onChange={(e) => setAddAmount(e.target.value)}
                    placeholder="2500.00"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">{t('narrationLabel')}</label>
                  <input
                    type="text"
                    required
                    value={addNarration}
                    onChange={(e) => setAddNarration(e.target.value)}
                    placeholder="e.g. Monthly capital funding"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                >
                  {busy ? 'Processing...' : 'Deposit Funds'}
                </button>
              </form>
            </div>
          )}

          {/* WITHDRAW TO CRYPTO OR SPECIFIC ACCOUNT */}
          {tab === 'withdraw' && (
            <div className="max-w-xl rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <h2 className="font-display text-xl font-semibold">Withdraw Funds</h2>
                <div className="flex gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setWithdrawMode('bank')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                      withdrawMode === 'bank' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    Specific Bank Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setWithdrawMode('crypto')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                      withdrawMode === 'crypto' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    Crypto Wallet
                  </button>
                </div>
              </div>

              <form onSubmit={submitWithdraw} className="space-y-4">
                {withdrawMode === 'crypto' && (
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Source Balance</label>
                    <select
                      value={withdrawSourceAsset}
                      onChange={(e) => setWithdrawSourceAsset(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                    >
                      <option value="USD">Main USD Balance (${user.mainBalance.toFixed(2)})</option>
                      {Object.entries(user.cryptoBalances || {}).map(([sym, qty]) => (
                        <option key={sym} value={sym}>
                          {sym} Holding ({Number(qty || 0).toFixed(6)} {sym})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    {withdrawMode === 'crypto' ? 'Blockchain Network (e.g. Bitcoin, ERC-20, Solana, TRC-20)' : 'Destination Bank Name & Routing'}
                  </label>
                  <input
                    type="text"
                    required
                    value={withdrawBankNet}
                    onChange={(e) => setWithdrawBankNet(e.target.value)}
                    placeholder={withdrawMode === 'crypto' ? 'e.g. ERC-20 Ethereum Mainnet' : 'e.g. Deutsche Bank Frankfurt'}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    {withdrawMode === 'crypto' ? 'Destination Wallet Address' : 'Specific Account / IBAN Number'}
                  </label>
                  <input
                    type="text"
                    required
                    value={withdrawDest}
                    onChange={(e) => setWithdrawDest(e.target.value)}
                    placeholder={withdrawMode === 'crypto' ? '0x... or bc1q...' : 'DE89 3704 0044 ...'}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Amount ({withdrawMode === 'crypto' ? withdrawSourceAsset : 'USD'})
                  </label>
                  <input
                    type="number"
                    min="0.0001"
                    step="any"
                    required
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">{t('narrationLabel')}</label>
                  <input
                    type="text"
                    required
                    value={withdrawNarration}
                    onChange={(e) => setWithdrawNarration(e.target.value)}
                    placeholder="e.g. Cold storage custody payout"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                >
                  {busy ? 'Processing...' : 'Confirm Withdrawal'}
                </button>
              </form>
            </div>
          )}

          {/* ELECTRICITY & TV CABLE PAYMENT */}
          {tab === 'utilities' && (
            <div className="max-w-xl rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <h2 className="font-display text-xl font-semibold">Electricity &amp; TV Cable Payment</h2>
                <div className="flex gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setUtilCategory('electricity');
                      setUtilProvider(ELECTRICITY_PROVIDERS[0]);
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                      utilCategory === 'electricity' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    Electricity
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUtilCategory('tv_cable');
                      setUtilProvider(TV_PROVIDERS[0]);
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                      utilCategory === 'tv_cable' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    TV Cable
                  </button>
                </div>
              </div>

              <form onSubmit={submitUtility} className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Utility Provider</label>
                  <select
                    value={utilProvider}
                    onChange={(e) => setUtilProvider(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  >
                    {(utilCategory === 'electricity' ? ELECTRICITY_PROVIDERS : TV_PROVIDERS).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    {utilCategory === 'electricity' ? 'Electricity Meter Number' : 'TV Smartcard / Subscriber ID'}
                  </label>
                  <input
                    type="text"
                    required
                    value={utilSubscriber}
                    onChange={(e) => setUtilSubscriber(e.target.value)}
                    placeholder={utilCategory === 'electricity' ? 'MTR-8839201' : 'CBL-5520194'}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Bill Amount (USD)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={utilAmount}
                    onChange={(e) => setUtilAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">{t('narrationLabel')}</label>
                  <input
                    type="text"
                    required
                    value={utilNarration}
                    onChange={(e) => setUtilNarration(e.target.value)}
                    placeholder="e.g. December apartment electricity bill"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                >
                  {busy ? 'Paying Bill...' : 'Pay Utility Bill'}
                </button>
              </form>
            </div>
          )}

          {/* 3D CARDS ORDER & MANAGEMENT */}
          {tab === 'cards' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-6 space-y-4">
                  <ThreeCardPreview
                    tier={orderCardTier}
                    holderName={orderCardName || user.fullName}
                    heightClass="h-[310px]"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    {CARD_TIERS.map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setOrderCardTier(tier.id)}
                        className={`p-3.5 rounded-lg border text-left transition-colors ${
                          orderCardTier === tier.id
                            ? 'border-amber-500 bg-slate-900'
                            : 'border-slate-800 bg-[#0D121B] hover:border-slate-700'
                        }`}
                      >
                        <p className="text-sm font-semibold text-white">{tier.id}</p>
                        <p className="text-xs text-amber-400 font-mono-tabular mt-0.5">Limit {tier.limit}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={submitCardOrder} className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4">
                  <h2 className="font-display text-lg font-semibold border-b border-slate-800 pb-3">
                    Order 3D Card — {orderCardTier}
                  </h2>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Embossed Cardholder Name</label>
                    <input
                      type="text"
                      required
                      value={orderCardName}
                      onChange={(e) => setOrderCardName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Courier Delivery Address</label>
                    <input
                      type="text"
                      required
                      value={orderDeliveryAddr}
                      onChange={(e) => setOrderDeliveryAddr(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                  >
                    {busy ? 'Issuing Card...' : `Order ${orderCardTier} Card`}
                  </button>
                </form>
              </div>

              <div className="space-y-3">
                <h3 className="font-display text-base font-semibold text-white">Your Issued Cards</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {cards.map((c) => {
                    const revealed = revealedCardIds[c.id];
                    return (
                      <div key={c.id} className="rounded-xl border border-slate-800 bg-[#0D121B] p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-display font-semibold text-white">{c.card_tier}</p>
                            <p className="text-xs text-slate-400">{c.applicant_name}</p>
                          </div>
                          <span className={`text-xs font-semibold uppercase ${c.status === 'active' ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {c.status}
                          </span>
                        </div>
                        <p className="font-mono-tabular text-base text-slate-100 tracking-wider">
                          {revealed ? c.card_number : `•••• •••• •••• ${c.card_number.slice(-4)}`}
                        </p>
                        <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800">
                          <span>Exp: {c.expiry} · CVV: {revealed ? c.cvv : '•••'}</span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setRevealedCardIds((p) => ({ ...p, [c.id]: !p[c.id] }))}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 text-slate-200 hover:bg-slate-800"
                            >
                              {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              {revealed ? 'Hide' : 'Details'}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFreezeCard(c.id)}
                              className="px-2.5 py-1 rounded border border-slate-700 text-amber-400 hover:bg-slate-800"
                            >
                              {c.status === 'frozen' ? 'Unfreeze' : 'Freeze'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {cards.length === 0 && (
                    <p className="text-sm text-slate-500">No cards ordered yet. Select a 3D card above to issue yours.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* CRYPTO SWAP / TRADE / INVEST */}
          {tab === 'crypto' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form onSubmit={submitCryptoSwap} className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4">
                  <h2 className="font-display text-lg font-semibold border-b border-slate-800 pb-3">
                    Crypto Swap &amp; Trade Desk
                  </h2>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">From Asset</label>
                      <select
                        value={swapFrom}
                        onChange={(e) => setSwapFrom(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                      >
                        {['USD', 'BTC', 'ETH', 'SOL', 'USDT', 'BNB'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">To Asset</label>
                      <select
                        value={swapTo}
                        onChange={(e) => setSwapTo(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                      >
                        {['BTC', 'ETH', 'SOL', 'USDT', 'BNB', 'USD'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Amount ({swapFrom})</label>
                    <input
                      type="number"
                      min="0.0001"
                      step="any"
                      required
                      value={swapAmount}
                      onChange={(e) => setSwapAmount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-sm text-white"
                    />
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs flex justify-between">
                    <span className="text-slate-400">Estimated Output:</span>
                    <span className="font-mono-tabular font-semibold text-amber-400">
                      {swapTo === 'USD' ? `$${swapPreviewOut.toFixed(2)}` : `${swapPreviewOut.toFixed(6)} ${swapTo}`}
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">{t('narrationLabel')}</label>
                    <input
                      type="text"
                      value={swapNarration}
                      onChange={(e) => setSwapNarration(e.target.value)}
                      placeholder="Optional trade note"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                  >
                    {busy ? 'Settling...' : 'Execute Instant Swap'}
                  </button>
                </form>

                <form onSubmit={submitCryptoInvest} className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4">
                  <h2 className="font-display text-lg font-semibold border-b border-slate-800 pb-3">
                    Crypto Yield &amp; Staking Investments
                  </h2>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Select Yield Plan</label>
                    <select
                      value={investPlanIdx}
                      onChange={(e) => setInvestPlanIdx(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                    >
                      {CRYPTO_INVEST_PLANS.map((p, i) => (
                        <option key={p.planName} value={i}>
                          {p.planName} ({p.asset}) — {p.apy}% APY
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Stake Quantity ({CRYPTO_INVEST_PLANS[investPlanIdx].asset}) — Available:{' '}
                      {(user.cryptoBalances?.[CRYPTO_INVEST_PLANS[investPlanIdx].asset] || 0).toFixed(6)}
                    </label>
                    <input
                      type="number"
                      min="0.00001"
                      step="any"
                      required
                      value={investAmount}
                      onChange={(e) => setInvestAmount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-sm text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500"
                  >
                    {busy ? 'Allocating...' : 'Allocate to Yield Plan'}
                  </button>

                  {investments.length > 0 && (
                    <div className="pt-3 border-t border-slate-800 space-y-2 max-h-48 overflow-y-auto">
                      {investments.map((inv) => (
                        <div key={inv.id} className="flex items-center justify-between text-xs p-2.5 rounded bg-slate-950 border border-slate-800">
                          <div>
                            <p className="font-semibold text-white">{inv.plan_name}</p>
                            <p className="text-slate-400 font-mono-tabular">
                              {inv.amount_asset} {inv.asset} · {inv.apy}% APY · {inv.status}
                            </p>
                          </div>
                          {inv.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => redeemInvestment(inv.id)}
                              className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-semibold"
                            >
                              Redeem
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </form>
              </div>
            </div>
          )}

          {/* SAVINGS PER INTEREST RATE */}
          {tab === 'savings' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form onSubmit={submitSavings} className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold border-b border-slate-800 pb-3">
                  Open Savings Vault
                </h2>
                <div className="space-y-2">
                  {SAVINGS_PLANS.map((p, idx) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => setSavingsPlanIdx(idx)}
                      className={`w-full p-3.5 rounded-lg border text-left transition-colors ${
                        savingsPlanIdx === idx ? 'border-amber-500 bg-slate-900' : 'border-slate-800 bg-slate-950/60'
                      }`}
                    >
                      <div className="flex justify-between">
                        <span className="text-sm font-semibold text-white">{p.name}</span>
                        <span className="font-mono-tabular text-sm font-bold text-amber-400">{p.rate}% APY</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{p.description}</p>
                    </button>
                  ))}
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Principal Amount (USD)</label>
                  <input
                    type="number"
                    min="10"
                    step="0.01"
                    required
                    value={savingsAmount}
                    onChange={(e) => setSavingsAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">{t('narrationLabel')}</label>
                  <input
                    type="text"
                    value={savingsNarration}
                    onChange={(e) => setSavingsNarration(e.target.value)}
                    placeholder="e.g. Q4 treasury reserve"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                >
                  {busy ? 'Opening Vault...' : 'Deposit into Savings Vault'}
                </button>
              </form>

              <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4">
                <h3 className="font-display text-lg font-semibold border-b border-slate-800 pb-3">Your Savings Vaults</h3>
                <div className="space-y-3">
                  {vaults.map((v) => (
                    <div key={v.id} className="p-4 rounded-lg border border-slate-800 bg-slate-950/60 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-white">{v.plan_name} ({v.interest_rate}% APY)</p>
                        <p className="text-xs text-slate-400 font-mono-tabular mt-1">
                          Principal: ${v.principal.toLocaleString()} · Accrued Interest: +${v.accrued_interest.toFixed(2)} · {v.status.toUpperCase()}
                        </p>
                      </div>
                      {v.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => withdrawSavings(v.id)}
                          className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold whitespace-nowrap"
                        >
                          Withdraw Payout
                        </button>
                      )}
                    </div>
                  ))}
                  {vaults.length === 0 && (
                    <p className="text-sm text-slate-500">No savings vaults opened yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* LOANS PER OPTION */}
          {tab === 'loans' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form onSubmit={submitLoan} className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold border-b border-slate-800 pb-3">
                  Apply for Loan Facility
                </h2>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Loan Option</label>
                  <select
                    value={loanOptionId}
                    onChange={(e) => setLoanOptionId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  >
                    {LOAN_OPTIONS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.id} ({l.rate}% APR · Max ${l.maxAmount.toLocaleString()})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Requested Amount (USD)</label>
                  <input
                    type="number"
                    min="1000"
                    required
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Tenure (Months)</label>
                  <select
                    value={loanTenure}
                    onChange={(e) => setLoanTenure(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  >
                    {[12, 24, 36, 48, 60, 120].map((m) => (
                      <option key={m} value={m}>{m} Months</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Purpose / Narration</label>
                  <input
                    type="text"
                    required
                    value={loanPurpose}
                    onChange={(e) => setLoanPurpose(e.target.value)}
                    placeholder="e.g. Working capital expansion"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                >
                  {busy ? 'Submitting...' : 'Submit Loan Application'}
                </button>
              </form>

              <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4">
                <h3 className="font-display text-lg font-semibold border-b border-slate-800 pb-3">Your Loan Applications</h3>
                <div className="space-y-3">
                  {loans.map((l) => (
                    <div key={l.id} className="p-4 rounded-lg border border-slate-800 bg-slate-950/60 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-white">{l.loan_option}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{l.purpose}</p>
                        <p className="text-xs font-mono-tabular text-slate-300 mt-1">
                          ${l.amount.toLocaleString()} · {l.tenure_months} mo · ${l.monthly_payment}/mo
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold uppercase ${
                          l.status === 'approved' ? 'text-emerald-400' : l.status === 'rejected' ? 'text-red-400' : 'text-amber-400'
                        }`}
                      >
                        {l.status}
                      </span>
                    </div>
                  ))}
                  {loans.length === 0 && <p className="text-sm text-slate-500">No loan applications yet.</p>}
                </div>
              </div>
            </div>
          )}

          {/* TRANSACTION HISTORY FULL VIEW + CUSTOMIZED RECEIPT + PDF + BULK DELETE */}
          {tab === 'history' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0D121B] p-4">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search reference ID, narration, or counterparty..."
                    className="flex-1 min-w-[220px] px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-white"
                  />
                  <select
                    value={historyTypeFilter}
                    onChange={(e) => setHistoryTypeFilter(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-white"
                  >
                    <option value="all">All Types</option>
                    <option value="transfer_local">Local Transfers</option>
                    <option value="transfer_intl">International Wires</option>
                    <option value="add_money">Deposits</option>
                    <option value="withdraw_bank">Bank Withdrawals</option>
                    <option value="withdraw_crypto">Crypto Withdrawals</option>
                    <option value="utility_electricity">Electricity Bills</option>
                    <option value="utility_tv">TV Cable Bills</option>
                    <option value="crypto_swap">Crypto Swaps</option>
                    <option value="savings_deposit">Savings Deposits</option>
                  </select>
                </div>

                {selectedTxIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => deleteSelectedTransactions(selectedTxIds)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Selected ({selectedTxIds.length})
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0D121B] overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 text-xs text-slate-400 bg-slate-950/60">
                    <tr>
                      <th className="py-3 px-4 w-10">
                        <input
                          type="checkbox"
                          checked={
                            filteredTransactions.length > 0 &&
                            selectedTxIds.length === filteredTransactions.length
                          }
                          onChange={(e) => {
                            if (e.target.checked) setSelectedTxIds(filteredTransactions.map((t) => t.id));
                            else setSelectedTxIds([]);
                          }}
                        />
                      </th>
                      <th className="py-3 px-4">Date &amp; Ref</th>
                      <th className="py-3 px-4">Narration &amp; Counterparty</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-right">Receipt / View</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-900/40">
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={selectedTxIds.includes(tx.id)}
                            onChange={(e) => {
                              if (e.target.checked) setSelectedTxIds((p) => [...p, tx.id]);
                              else setSelectedTxIds((p) => p.filter((x) => x !== tx.id));
                            }}
                          />
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono-tabular text-xs text-amber-400">{tx.ref_id}</p>
                          <p className="text-[11px] text-slate-400">{new Date(tx.created_at).toLocaleString()}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-white text-sm">{tx.narration}</p>
                          <p className="text-xs text-slate-400">
                            {tx.counterparty} · {tx.type.replace(/_/g, ' ')}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold whitespace-nowrap">
                          <span className={tx.direction === 'credit' ? 'text-emerald-400' : 'text-slate-100'}>
                            {tx.direction === 'credit' ? '+' : tx.direction === 'debit' ? '-' : ''}$
                            {tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedReceiptTx(tx)}
                            className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-amber-400 hover:bg-slate-800 whitespace-nowrap"
                          >
                            View &amp; PDF Receipt
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredTransactions.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                          No matching transactions found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ACCOUNT STATEMENT */}
          {tab === 'statement' && (
            <div className="rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="font-display text-xl font-semibold">Official Account Statement</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {user.fullName} · Account #{user.accountNumber}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={statementFilter}
                    onChange={(e) => setStatementFilter(e.target.value as typeof statementFilter)}
                    className="px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-white"
                  >
                    <option value="all">All Entries</option>
                    <option value="credit">Credits Only</option>
                    <option value="debit">Debits Only</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => downloadAccountStatementPDF(statementTransactions, user, 'Full Ledger Statement')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
                  >
                    <Download className="w-4 h-4" />
                    Download Statement (PDF)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div className="p-4 rounded-lg bg-slate-950 border border-slate-800">
                  <p className="text-xs text-slate-400">Total Credits</p>
                  <p className="font-mono-tabular text-lg font-bold text-emerald-400 mt-1">
                    +$
                    {statementTransactions
                      .filter((t) => t.direction === 'credit')
                      .reduce((s, t) => s + t.amount, 0)
                      .toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="p-4 rounded-lg bg-slate-950 border border-slate-800">
                  <p className="text-xs text-slate-400">Total Debits</p>
                  <p className="font-mono-tabular text-lg font-bold text-slate-200 mt-1">
                    -$
                    {statementTransactions
                      .filter((t) => t.direction === 'debit')
                      .reduce((s, t) => s + t.amount, 0)
                      .toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="p-4 rounded-lg bg-slate-950 border border-slate-800">
                  <p className="text-xs text-slate-400">Closing Main Balance</p>
                  <p className="font-mono-tabular text-lg font-bold text-amber-400 mt-1">
                    ${user.mainBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Reference</th>
                      <th className="py-2.5 px-3">Narration</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3 text-right">Balance After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {statementTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 px-3 font-mono-tabular text-slate-400">
                          {new Date(tx.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular text-amber-400">{tx.ref_id}</td>
                        <td className="py-2.5 px-3 text-slate-200">{tx.narration}</td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular">
                          {tx.direction === 'credit' ? '+' : tx.direction === 'debit' ? '-' : ''}$
                          {tx.amount.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-300">
                          ${tx.balance_after.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* INSTANT CHAT WITH ADMIN PANEL */}
          {tab === 'chat' && (
            <div className="max-w-3xl rounded-xl border border-slate-800 bg-[#0D121B] overflow-hidden flex flex-col h-[540px]">
              <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold">Instant Support Chat</h2>
                  <p className="text-xs text-slate-400">Direct encrypted desk · Replies arrive live from Admin Support</p>
                </div>
                <span className="text-xs text-slate-400">+90 533 879 81 54</span>
              </div>

              <div className="flex-1 p-6 space-y-3 overflow-y-auto bg-[#090D14]">
                {chatMessages.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center mt-12">
                    Send a message below to connect directly with an Isbank Global Private Banking officer.
                  </p>
                ) : (
                  chatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[78%] rounded-lg px-4 py-2.5 text-sm ${
                        m.sender_role === 'user'
                          ? 'ml-auto bg-amber-500 text-slate-950 font-medium'
                          : 'bg-slate-800 text-slate-100'
                      }`}
                    >
                      <p>{m.message}</p>
                      <p className={`text-[10px] mt-1 ${m.sender_role === 'user' ? 'text-slate-800' : 'text-slate-400'}`}>
                        {m.sender_role === 'user' ? 'You' : 'Isbank Admin Desk'} ·{' '}
                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={sendChatMessage} className="p-4 border-t border-slate-800 flex gap-2 bg-[#0D121B]">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Write a message to support..."
                  className="flex-1 px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </div>
          )}

          {/* SETTINGS & PROFILE PICTURE UPLOAD */}
          {tab === 'settings' && (
            <form onSubmit={saveSettings} className="max-w-2xl rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-5">
              <h2 className="font-display text-xl font-semibold border-b border-slate-800 pb-3">
                Account Settings &amp; Profile Picture
              </h2>

              <div className="flex flex-wrap items-center gap-5">
                {setAvatarPreview ? (
                  <img
                    src={setAvatarPreview}
                    alt="Profile avatar preview"
                    className="w-20 h-20 rounded-full object-cover border-2 border-amber-500"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-lg font-bold text-amber-400">
                    {user.fullName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:border-amber-500 cursor-pointer">
                    <Upload className="w-4 h-4 text-amber-400" />
                    Upload Profile Picture
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                    />
                  </label>
                  <p className="text-xs text-slate-500 mt-1.5">PNG, JPEG, or WebP up to 2MB</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Cell Number</label>
                  <input
                    type="text"
                    value={setCell}
                    onChange={(e) => setSetCell(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Occupation</label>
                  <input
                    type="text"
                    value={setOccupation}
                    onChange={(e) => setSetOccupation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    value={setCity}
                    onChange={(e) => setSetCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">State / Province</label>
                  <input
                    type="text"
                    value={setStateVal}
                    onChange={(e) => setSetStateVal(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">House Address</label>
                <input
                  type="text"
                  value={setAddr}
                  onChange={(e) => setSetAddr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Current Password (only if changing)</label>
                  <input
                    type="password"
                    value={currPwd}
                    onChange={(e) => setCurrPwd(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">New Password</label>
                  <input
                    type="password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
              >
                {busy ? 'Saving...' : 'Save Settings'}
              </button>
            </form>
          )}
        </main>
      </div>

      {/* Customized Receipt & Transaction Detail Modal */}
      <ReceiptModal
        tx={selectedReceiptTx}
        user={user}
        onClose={() => setSelectedReceiptTx(null)}
        onDelete={(id) => deleteSelectedTransactions([id])}
      />
    </div>
  );
}
