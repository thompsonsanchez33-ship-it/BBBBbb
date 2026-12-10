import { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  MessageSquare,
  Send,
  Shield,
  Users,
  Landmark,
  CreditCard,
  Mail,
  DollarSign,
  RefreshCw,
  Download,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Trash2,
  Eye,
  ArrowLeft,
  Lock,
  FileText,
  LogOut,
} from 'lucide-react';
import {
  CardRecord,
  ChatMessage,
  ClearanceSection,
  EmailMessage,
  LoanRecord,
  TransactionRecord,
  UserProfile,
} from '../types';
import { BankLogo } from './BankLogo';
import { ReceiptModal } from './ReceiptModal';
import { downloadAccountStatementPDF } from '../utils/pdfGenerator';

interface AdminUserRow {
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
  id_document_data: string | null;
  profile_picture_data: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  account_number: string | null;
  main_balance: number;
  crypto_balances: string;
  clearance_enabled: number;
  clearance_codes_json: string;
  created_at: string;
  approved_at: string | null;
}

interface AdminPanelProps {
  onBackHome: () => void;
}

const DEFAULT_CLEARANCE_SECTIONS: ClearanceSection[] = [
  { label: 'IMF Clearance Code', code: '1048' },
  { label: 'COT Tax Clearance', code: '2094' },
  { label: 'Anti-Money Laundering Pin', code: '3381' },
  { label: 'Central Bank Authorization', code: '4920' },
];

function toUserProfile(row: AdminUserRow): UserProfile {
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
    mainBalance: Number(row.main_balance || 0),
    cryptoBalances: cryptoHoldings,
    clearanceEnabled: Boolean(row.clearance_enabled),
    createdAt: row.created_at,
    approvedAt: row.approved_at,
  };
}

function getLocalDatetimeInputValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
}

export function AdminPanel({ onBackHome }: AdminPanelProps) {
  const [adminToken, setAdminToken] = useState<string>('');
  const [adminUsernameLabel, setAdminUsernameLabel] = useState<string>('');
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [resendConfigured, setResendConfigured] = useState(false);

  // Login / First-run claim state (never hardcoded credentials)
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<'pending' | 'users' | 'loans_cards' | 'chat' | 'security_emails'>('pending');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [cards, setCards] = useState<CardRecord[]>([]);
  const [emails, setEmails] = useState<EmailMessage[]>([]);
  const [chats, setChats] = useState<ChatMessage[]>([]);

  const [openingDepositMap, setOpeningDepositMap] = useState<Record<number, string>>({});
  const [selectedChatUserId, setSelectedChatUserId] = useState<number | null>(null);
  const [chatReply, setChatReply] = useState('');
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [zipBusy, setZipBusy] = useState(false);
  const [zipFallbackUrl, setZipFallbackUrl] = useState('');

  // Full User Profile Inspector State
  const [inspectedUserId, setInspectedUserId] = useState<number | null>(null);
  const [inspectedUser, setInspectedUser] = useState<AdminUserRow | null>(null);
  const [inspectedTransactions, setInspectedTransactions] = useState<TransactionRecord[]>([]);
  const [inspectedLoans, setInspectedLoans] = useState<LoanRecord[]>([]);
  const [inspectedCards, setInspectedCards] = useState<CardRecord[]>([]);
  const [inspectorBusy, setInspectorBusy] = useState(false);
  const [selectedReceiptTx, setSelectedReceiptTx] = useState<TransactionRecord | null>(null);

  // 8-Field Transfer Clearance Configurator (ON/OFF + 4 labels + 4 digit codes)
  const [clearanceEnabled, setClearanceEnabled] = useState(false);
  const [clearanceCodes, setClearanceCodes] = useState<ClearanceSection[]>(DEFAULT_CLEARANCE_SECTIONS);

  // Admin Credit / Debit with Custom Date & Time
  const [txDirection, setTxDirection] = useState<'credit' | 'debit'>('credit');
  const [txAmount, setTxAmount] = useState('');
  const [txNarration, setTxNarration] = useState('');
  const [txCounterparty, setTxCounterparty] = useState('Isbank Global Treasury');
  const [txCustomDateTime, setTxCustomDateTime] = useState(getLocalDatetimeInputValue());

  // Admin Change Password Form
  const [currAdminPwd, setCurrAdminPwd] = useState('');
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminPwd, setNewAdminPwd] = useState('');

  useEffect(() => {
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((d) => {
        setConfigured(Boolean(d.configured));
        setResendConfigured(Boolean(d.resendConfigured));
      })
      .catch(() => {})
      .finally(() => setStatusLoading(false));
  }, []);

  const notify = (type: 'ok' | 'err', text: string) => setActionMsg({ type, text });

  const loadOverview = useCallback(async (token: string) => {
    const res = await fetch('/api/admin/overview', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
      setLoans(data.loans || []);
      setCards(data.cards || []);
      setEmails(data.emails || []);
      setChats(data.chats || []);
      if (typeof data.resendConfigured === 'boolean') {
        setResendConfigured(data.resendConfigured);
      }
    }
  }, []);

  const loadUserDetails = useCallback(async (token: string, userId: number) => {
    setInspectorBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/details`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setInspectedUser(data.user);
        setInspectedTransactions(data.transactions || []);
        setInspectedLoans(data.loans || []);
        setInspectedCards(data.cards || []);
        setClearanceEnabled(Boolean(data.user?.clearance_enabled));
        if (Array.isArray(data.clearanceCodes) && data.clearanceCodes.length === 4) {
          setClearanceCodes(data.clearanceCodes);
        } else {
          setClearanceCodes(DEFAULT_CLEARANCE_SECTIONS);
        }
      }
    } finally {
      setInspectorBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!adminToken) return;
    loadOverview(adminToken);
    const interval = setInterval(() => loadOverview(adminToken), 6000);
    return () => clearInterval(interval);
  }, [adminToken, loadOverview]);

  const handleClaimOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const endpoint = configured ? '/api/admin/login' : '/api/admin/claim';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
      } else {
        setAdminToken(data.token);
        setAdminUsernameLabel(data.username || username.trim());
        setNewAdminUsername(data.username || username.trim());
        setConfigured(true);
        setPassword('');
      }
    } catch {
      setAuthError('Network error.');
    } finally {
      setAuthBusy(false);
    }
  };

  const approveUser = async (userId: number) => {
    const openingDeposit = Number(openingDepositMap[userId] || 1000);
    const res = await fetch(`/api/admin/users/${userId}/approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ openingDeposit }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(
        'ok',
        `Approved account #${userId}. Assigned 12-digit ID ${data.accountNumber} (${data.provider} email ${
          data.emailDelivered ? 'delivered' : 'logged'
        }).`
      );
      loadOverview(adminToken);
      if (inspectedUserId === userId) loadUserDetails(adminToken, userId);
    } else {
      notify('err', data.error || 'Could not approve user.');
    }
  };

  const rejectUser = async (userId: number) => {
    const res = await fetch(`/api/admin/users/${userId}/reject`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ reason: 'KYC verification did not meet compliance standards.' }),
    });
    if (res.ok) {
      notify('ok', `Application #${userId} declined & automated email dispatched.`);
      loadOverview(adminToken);
      if (inspectedUserId === userId) loadUserDetails(adminToken, userId);
    }
  };

  const toggleSuspendUser = async (userId: number, suspend: boolean) => {
    const res = await fetch(`/api/admin/users/${userId}/suspend`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ suspend }),
    });
    if (res.ok) {
      notify('ok', `Account #${userId} ${suspend ? 'suspended' : 'reactivated'} & email alert sent.`);
      loadOverview(adminToken);
      if (inspectedUserId === userId) loadUserDetails(adminToken, userId);
    }
  };

  const deleteUserAccount = async (userId: number, fullName: string) => {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      notify('ok', `Deleted user account "${fullName}" (#${userId}) & sent closure email.`);
      if (inspectedUserId === userId) {
        setInspectedUserId(null);
        setInspectedUser(null);
      }
      loadOverview(adminToken);
    } else {
      const data = await res.json().catch(() => ({}));
      notify('err', data.error || 'Failed to delete user.');
    }
  };

  const saveClearanceConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedUserId) return;
    const res = await fetch(`/api/admin/users/${inspectedUserId}/clearance`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ clearanceEnabled, clearanceCodes }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(
        'ok',
        `Saved 4-step transfer clearance codes (${clearanceEnabled ? 'ENABLED' : 'DISABLED'}) for this account.`
      );
      loadUserDetails(adminToken, inspectedUserId);
      loadOverview(adminToken);
    } else {
      notify('err', data.error || 'Could not update clearance configuration.');
    }
  };

  const submitAdminTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedUserId) return;
    const res = await fetch(`/api/admin/users/${inspectedUserId}/transaction`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        direction: txDirection,
        amount: Number(txAmount),
        narration: txNarration,
        counterparty: txCounterparty,
        customDateTime: txCustomDateTime ? new Date(txCustomDateTime).toISOString() : undefined,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(
        'ok',
        `Posted ${txDirection.toUpperCase()} of $${Number(txAmount).toLocaleString()} (Ref: ${
          data.refId
        }) with custom date/time & sent email alert.`
      );
      setTxAmount('');
      setTxNarration('');
      loadUserDetails(adminToken, inspectedUserId);
      loadOverview(adminToken);
    } else {
      notify('err', data.error || 'Failed to post transaction.');
    }
  };

  const decideLoan = async (loanId: number, decision: 'approved' | 'rejected') => {
    const res = await fetch(`/api/admin/loans/${loanId}/decision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      notify('ok', `Loan #${loanId} marked ${decision} & applicant emailed.`);
      loadOverview(adminToken);
      if (inspectedUserId) loadUserDetails(adminToken, inspectedUserId);
    }
  };

  const decideCard = async (cardId: number, decision: 'approved' | 'declined') => {
    const res = await fetch(`/api/admin/cards/${cardId}/decision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      notify('ok', `Card #${cardId} ${decision} & applicant emailed.`);
      loadOverview(adminToken);
      if (inspectedUserId) loadUserDetails(adminToken, inspectedUserId);
    }
  };

  const sendChatReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatUserId || !chatReply.trim()) return;
    const res = await fetch(`/api/admin/chat/${selectedChatUserId}/reply`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ message: chatReply }),
    });
    if (res.ok) {
      setChatReply('');
      loadOverview(adminToken);
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        currentPassword: currAdminPwd,
        newUsername: newAdminUsername.trim(),
        newPassword: newAdminPwd,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setAdminUsernameLabel(data.username);
      setCurrAdminPwd('');
      setNewAdminPwd('');
      notify('ok', 'Admin username and password updated successfully.');
    } else {
      notify('err', data.error || 'Could not change admin credentials.');
    }
  };

  const handleDownloadSourceZip = async () => {
    setZipBusy(true);
    setZipFallbackUrl('');
    try {
      const ticketRes = await fetch('/api/admin/export-source-ticket', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (ticketRes.ok) {
        const ticketData = await ticketRes.json();
        if (ticketData.ticket) {
          setZipFallbackUrl(`/api/admin/export-source-zip?ticket=${encodeURIComponent(ticketData.ticket)}`);
        }
      }

      const res = await fetch('/api/admin/export-source-zip', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        notify('err', 'Failed to export Render source ZIP. Please refresh and sign in again.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'isbank-global-render-source.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15_000);
      notify(
        'ok',
        'Source ZIP packaged (isbank-global-render-source.zip). If your browser did not save it automatically, click Save ZIP File next to this message.'
      );
    } catch {
      notify('err', 'Network error while packaging Render source ZIP. Please retry.');
    } finally {
      setZipBusy(false);
    }
  };

  if (!adminToken) {
    return (
      <div className="min-h-screen bg-[#080B10] text-slate-100 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D121B] p-8 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BankLogo size={26} />
              <span className="font-display text-lg font-bold">Isbank Admin Portal</span>
            </div>
            <span className="text-[11px] font-mono text-slate-400">/admin/</span>
          </div>

          {statusLoading ? (
            <p className="text-sm text-slate-400">Checking admin security status...</p>
          ) : (
            <form onSubmit={handleClaimOrLogin} className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-800 bg-slate-900/70 text-xs text-slate-300">
                <Shield className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  {configured
                    ? 'Enter your Admin Username and Password to manage accounts, clearance codes, loans, cards, and customer support.'
                    : 'First-run Admin Setup: Configure your Admin Username and Password (min 6 chars) to claim this console.'}
                </span>
              </div>

              {authError && (
                <div className="p-3 rounded-lg bg-red-950/60 border border-red-900/70 text-xs text-red-200">
                  {authError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Admin Username</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter admin username"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {configured ? 'Admin Password' : 'Create Admin Password'}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors"
              >
                {authBusy ? 'Authenticating...' : configured ? 'Sign In to Admin Console' : 'Claim & Activate Admin'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const pendingUsers = users.filter((u) => u.status === 'pending');
  const managedUsers = users.filter((u) => u.status !== 'pending');

  // Group chat threads by user_id
  const chatUsersMap = new Map<number, { userId: number; name: string; email: string; messages: ChatMessage[] }>();
  users
    .filter((u) => u.status === 'approved')
    .forEach((u) => {
      chatUsersMap.set(u.id, { userId: u.id, name: u.full_name, email: u.email, messages: [] });
    });
  chats.forEach((c) => {
    if (!chatUsersMap.has(c.user_id)) {
      chatUsersMap.set(c.user_id, {
        userId: c.user_id,
        name: c.full_name || `User #${c.user_id}`,
        email: c.email || '',
        messages: [],
      });
    }
    chatUsersMap.get(c.user_id)!.messages.push(c);
  });
  const chatThreads = Array.from(chatUsersMap.values());
  const activeThread = chatThreads.find((t) => t.userId === selectedChatUserId) || chatThreads[0] || null;

  return (
    <div className="min-h-screen bg-[#080B10] text-slate-100">
      <header className="border-b border-slate-800 bg-[#0B1018]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BankLogo size={24} />
            <div>
              <span className="font-display font-bold text-white">Isbank Global — Admin Console</span>
              <span className="ml-3 text-xs text-slate-400 font-mono">
                {adminUsernameLabel || 'Admin'} · Resend: {resendConfigured ? 'Active' : 'Configure RESEND_API_KEY'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadSourceZip}
              disabled={zipBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
            >
              <Download className="w-3.5 h-3.5" />
              {zipBusy ? 'Packaging...' : 'Download Render Source (.zip)'}
            </button>
            <button
              type="button"
              onClick={() => {
                loadOverview(adminToken);
                if (inspectedUserId) loadUserDetails(adminToken, inspectedUserId);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminToken('');
                onBackHome();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-red-300 hover:bg-red-950/40"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
        {actionMsg && (
          <div
            className={`px-4 py-3 rounded-lg border text-sm flex flex-wrap items-center justify-between gap-3 ${
              actionMsg.type === 'ok'
                ? 'border-emerald-900 bg-emerald-950/60 text-emerald-200'
                : 'border-red-900 bg-red-950/60 text-red-200'
            }`}
          >
            <span>{actionMsg.text}</span>
            <div className="flex items-center gap-3 shrink-0">
              {zipFallbackUrl && (
                <a
                  href={zipFallbackUrl}
                  download="isbank-global-render-source.zip"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1 rounded bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
                >
                  Save ZIP File
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setActionMsg(null);
                  setZipFallbackUrl('');
                }}
                className="text-xs underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* FULL USER PROFILE INSPECTOR VIEW */}
        {inspectedUserId && inspectedUser ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <button
                type="button"
                onClick={() => {
                  setInspectedUserId(null);
                  setInspectedUser(null);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to All Accounts
              </button>
              <div className="flex flex-wrap items-center gap-2">
                {inspectedUser.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => approveUser(inspectedUser.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve / Activate
                  </button>
                )}
                {inspectedUser.status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => toggleSuspendUser(inspectedUser.id, true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-700 text-amber-300 text-xs font-semibold hover:bg-amber-950/40"
                  >
                    <PauseCircle className="w-3.5 h-3.5" />
                    Suspend Account
                  </button>
                )}
                {inspectedUser.status === 'suspended' && (
                  <button
                    type="button"
                    onClick={() => toggleSuspendUser(inspectedUser.id, false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    Reactivate Account
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => deleteUserAccount(inspectedUser.id, inspectedUser.full_name)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Account
                </button>
              </div>
            </div>

            {inspectorBusy && <p className="text-xs text-slate-400">Refreshing customer record...</p>}

            {/* Customer Profile & KYC Summary */}
            <div className="rounded-xl border border-slate-800 bg-[#0D121B] p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div className="flex items-center gap-4">
                    {inspectedUser.profile_picture_data ? (
                      <img
                        src={inspectedUser.profile_picture_data}
                        alt={inspectedUser.full_name}
                        className="w-14 h-14 rounded-full object-cover border border-amber-500"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-full bg-slate-800 flex items-center justify-center font-bold text-amber-400">
                        {inspectedUser.full_name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h2 className="font-display text-xl font-bold text-white">{inspectedUser.full_name}</h2>
                      <p className="text-xs text-slate-400">
                        {inspectedUser.email} · {inspectedUser.account_type}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400">12-Digit Account ID</p>
                    <p className="font-mono-tabular text-lg font-bold text-amber-400">
                      {inspectedUser.account_number || 'Not Assigned'}
                    </p>
                    <p className="text-xs uppercase font-semibold text-emerald-400">Status: {inspectedUser.status}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                    <span className="text-slate-500 block">Main Balance</span>
                    <span className="font-mono-tabular text-base font-bold text-white">
                      ${inspectedUser.main_balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                    <span className="text-slate-500 block">Nationality</span>
                    <span className="text-slate-200">{inspectedUser.nationality}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                    <span className="text-slate-500 block">Phone / Age</span>
                    <span className="text-slate-200">
                      {inspectedUser.cell_num} · {inspectedUser.age} yrs
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                    <span className="text-slate-500 block">Occupation</span>
                    <span className="text-slate-200">{inspectedUser.occupation}</span>
                  </div>
                </div>
                <p className="text-xs text-slate-400">
                  Address: {inspectedUser.house_address}, {inspectedUser.city}, {inspectedUser.state}, {inspectedUser.country}
                </p>
              </div>

              <div className="lg:col-span-4">
                <p className="text-xs text-slate-400 mb-2">Uploaded KYC ID Document</p>
                {inspectedUser.id_document_data ? (
                  <img
                    src={inspectedUser.id_document_data}
                    alt="Customer ID"
                    className="w-full h-44 object-cover rounded-lg border border-slate-700 bg-slate-950"
                  />
                ) : (
                  <div className="w-full h-44 rounded-lg border border-slate-800 bg-slate-950 flex items-center justify-center text-xs text-slate-500">
                    No ID attached
                  </div>
                )}
              </div>
            </div>

            {/* Credit/Debit with Custom Date & Time + 4-Step Clearance Codes Configurator */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Credit / Debit Custom Date & Time */}
              <form
                onSubmit={submitAdminTransaction}
                className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-amber-400" />
                    <h3 className="font-display text-base font-semibold">Credit / Debit with Custom Date</h3>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-900 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setTxDirection('credit')}
                    className={`py-2 rounded-md text-xs font-semibold ${
                      txDirection === 'credit' ? 'bg-emerald-600 text-white' : 'text-slate-300'
                    }`}
                  >
                    Credit (+)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxDirection('debit')}
                    className={`py-2 rounded-md text-xs font-semibold ${
                      txDirection === 'debit' ? 'bg-red-600 text-white' : 'text-slate-300'
                    }`}
                  >
                    Debit (-)
                  </button>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Amount (USD)</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="2500.00"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Desired Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={txCustomDateTime}
                    onChange={(e) => setTxCustomDateTime(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 font-mono text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Counterparty / Desk</label>
                  <input
                    type="text"
                    required
                    value={txCounterparty}
                    onChange={(e) => setTxCounterparty(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Transaction Description / Narration</label>
                  <input
                    type="text"
                    required
                    value={txNarration}
                    onChange={(e) => setTxNarration(e.target.value)}
                    placeholder="e.g. Wire Settlement / Treasury Fee"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
                >
                  Post {txDirection === 'credit' ? 'Credit' : 'Debit'} &amp; Dispatch Resend Alert
                </button>
              </form>

              {/* 8-Input Transfer Clearance Security Code Configurator (ON / OFF) */}
              <form
                onSubmit={saveClearanceConfig}
                className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-400" />
                    <div>
                      <h3 className="font-display text-base font-semibold">
                        4-Step Transfer Clearance Security Codes
                      </h3>
                      <p className="text-xs text-slate-400">
                        4 descriptions + 4 digit codes required sequentially during transfers
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setClearanceEnabled((prev) => !prev)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      clearanceEnabled
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    Clearance Codes: {clearanceEnabled ? 'ON (Required)' : 'OFF (Optional)'}
                  </button>
                </div>

                <div className="space-y-3">
                  {clearanceCodes.map((section, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center p-3 rounded-lg bg-slate-950/70 border border-slate-800"
                    >
                      <div className="sm:col-span-7">
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Section {idx + 1} Write-up / Description
                        </label>
                        <input
                          type="text"
                          required
                          value={section.label}
                          onChange={(e) => {
                            const val = e.target.value;
                            setClearanceCodes((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                            );
                          }}
                          placeholder={`Code ${idx + 1} description (e.g. IMF Clearance Code)`}
                          className="w-full px-3 py-2 rounded border border-slate-700 bg-slate-900 text-xs text-white"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Section {idx + 1} Number Code
                        </label>
                        <input
                          type="text"
                          required
                          value={section.code}
                          onChange={(e) => {
                            const val = e.target.value;
                            setClearanceCodes((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, code: val } : item))
                            );
                          }}
                          placeholder="e.g. 4820"
                          className="w-full px-3 py-2 rounded border border-slate-700 bg-slate-900 font-mono-tabular text-xs text-amber-400"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
                >
                  Save 4-Step Clearance Settings
                </button>
              </form>
            </div>

            {/* Full User Transaction History & Statement Export */}
            <div className="rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-400" />
                  <h3 className="font-display text-base font-semibold">
                    Account History &amp; Statements ({inspectedTransactions.length} entries)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadAccountStatementPDF(
                      inspectedTransactions,
                      toUserProfile(inspectedUser),
                      'Admin Audit Statement'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 text-xs font-medium text-amber-400 hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Statement (PDF)
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3">Date &amp; Time</th>
                      <th className="py-2.5 px-3">Reference</th>
                      <th className="py-2.5 px-3">Description / Counterparty</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3 text-right">Balance After</th>
                      <th className="py-2.5 px-3 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {inspectedTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-900/40">
                        <td className="py-2.5 px-3 font-mono-tabular text-slate-300">
                          {new Date(tx.created_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular text-amber-400">{tx.ref_id}</td>
                        <td className="py-2.5 px-3">
                          <p className="text-white font-medium">{tx.narration}</p>
                          <p className="text-slate-400">{tx.counterparty}</p>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold">
                          <span className={tx.direction === 'credit' ? 'text-emerald-400' : 'text-slate-200'}>
                            {tx.direction === 'credit' ? '+' : tx.direction === 'debit' ? '-' : ''}$
                            {tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-300">
                          ${tx.balance_after.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedReceiptTx(tx)}
                            className="px-2.5 py-1 rounded border border-slate-700 text-amber-400 hover:bg-slate-800"
                          >
                            Receipt / PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                    {inspectedTransactions.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">
                          No transactions recorded for this user yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {(inspectedLoans.length > 0 || inspectedCards.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-800 text-xs">
                  <div>
                    <p className="font-semibold text-slate-300 mb-2">User Loans ({inspectedLoans.length})</p>
                    {inspectedLoans.map((l) => (
                      <div key={l.id} className="p-2.5 rounded bg-slate-950 border border-slate-800 mb-2 flex justify-between">
                        <span>{l.loan_option} (${l.amount.toLocaleString()})</span>
                        <span className="uppercase text-amber-400">{l.status}</span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-300 mb-2">User Cards ({inspectedCards.length})</p>
                    {inspectedCards.map((c) => (
                      <div key={c.id} className="p-2.5 rounded bg-slate-950 border border-slate-800 mb-2 flex justify-between">
                        <span>{c.card_tier} (•••• {c.card_number.slice(-4)})</span>
                        <span className="uppercase text-amber-400">{c.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Segmented Admin Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-4">
              <button
                type="button"
                onClick={() => setTab('pending')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'pending' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                Pending Applications ({pendingUsers.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('users')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'users' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <Users className="w-4 h-4" />
                All Accounts &amp; Clearance ({managedUsers.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('loans_cards')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'loans_cards' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <Landmark className="w-4 h-4" />
                Loans &amp; Cards ({loans.length + cards.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('chat')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'chat' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                Customer Instant Chat ({chats.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('security_emails')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'security_emails'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <KeyRound className="w-4 h-4" />
                Admin Security &amp; Resend Emails
              </button>
            </div>

            {/* Tab 1: Pending Applications */}
            {tab === 'pending' && (
              <div className="space-y-4">
                {pendingUsers.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-[#0D121B] p-10 text-center text-sm text-slate-400">
                    No pending account applications right now.
                  </div>
                ) : (
                  pendingUsers.map((app) => (
                    <div
                      key={app.id}
                      className="rounded-xl border border-slate-800 bg-[#0D121B] p-6 grid grid-cols-1 lg:grid-cols-12 gap-6"
                    >
                      <div className="lg:col-span-8 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-display text-lg font-semibold text-white">{app.full_name}</h3>
                            <p className="text-xs text-amber-400">
                              {app.account_type} · Applied {new Date(app.created_at).toLocaleString()}
                            </p>
                          </div>
                          <span className="text-xs font-mono text-slate-400">{app.email}</span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-950/60 border border-slate-800/80 rounded-lg p-4">
                          <div>
                            <span className="text-slate-500 block">Nationality</span>
                            <span className="text-slate-200">{app.nationality}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Location</span>
                            <span className="text-slate-200">
                              {app.city}, {app.state}, {app.country}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Address</span>
                            <span className="text-slate-200">{app.house_address}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Cell Number</span>
                            <span className="text-slate-200 font-mono-tabular">{app.cell_num}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Age / Occupation</span>
                            <span className="text-slate-200">
                              {app.age} yrs · {app.occupation}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          <div className="flex items-center gap-2">
                            <label className="text-xs text-slate-400">Opening Credit ($):</label>
                            <input
                              type="number"
                              min="0"
                              placeholder="1000"
                              value={openingDepositMap[app.id] ?? '1000'}
                              onChange={(e) => setOpeningDepositMap((p) => ({ ...p, [app.id]: e.target.value }))}
                              className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-xs text-white"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => approveUser(app.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 transition-colors"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Approve &amp; Send 12-Digit Account Email
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectUser(app.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-800 text-red-300 text-xs font-medium hover:bg-red-950/60 transition-colors"
                          >
                            <XCircle className="w-4 h-4" />
                            Decline
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteUserAccount(app.id, app.full_name)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 text-slate-300 text-xs hover:bg-red-950/40 hover:text-red-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>

                      <div className="lg:col-span-4 flex flex-col">
                        <p className="text-xs text-slate-400 mb-2">Uploaded Photo / Valid ID</p>
                        {app.id_document_data ? (
                          <img
                            src={app.id_document_data}
                            alt={`ID document for ${app.full_name}`}
                            className="w-full h-48 object-cover rounded-lg border border-slate-700 bg-slate-950"
                          />
                        ) : (
                          <div className="w-full h-48 rounded-lg border border-slate-800 bg-slate-950 flex items-center justify-center text-xs text-slate-500">
                            No ID image
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 2: All Accounts Management */}
            {tab === 'users' && (
              <div className="rounded-xl border border-slate-800 bg-[#0D121B] overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 text-xs text-slate-400 bg-slate-950/50">
                    <tr>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">12-Digit Account</th>
                      <th className="py-3 px-4">Status / Clearance</th>
                      <th className="py-3 px-4 text-right">Main Balance</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {managedUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-900/40">
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-white">{u.full_name}</p>
                          <p className="text-xs text-slate-400">{u.email}</p>
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-amber-400">
                          {u.account_number || 'Unassigned'}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span
                            className={`uppercase font-semibold ${
                              u.status === 'approved'
                                ? 'text-emerald-400'
                                : u.status === 'suspended'
                                ? 'text-amber-400'
                                : 'text-red-400'
                            }`}
                          >
                            {u.status}
                          </span>
                          <span className="block text-[11px] text-slate-400 mt-0.5">
                            4-Step Codes: {u.clearance_enabled ? 'ON' : 'OFF'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-white">
                          ${u.main_balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setInspectedUserId(u.id);
                                loadUserDetails(adminToken, u.id);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Inspect Profile
                            </button>
                            {u.status === 'approved' ? (
                              <button
                                type="button"
                                onClick={() => toggleSuspendUser(u.id, true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-amber-700 text-amber-300 text-xs hover:bg-amber-950/40"
                              >
                                <PauseCircle className="w-3.5 h-3.5" />
                                Suspend
                              </button>
                            ) : u.status === 'suspended' ? (
                              <button
                                type="button"
                                onClick={() => toggleSuspendUser(u.id, false)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600 text-white text-xs hover:bg-emerald-500"
                              >
                                <PlayCircle className="w-3.5 h-3.5" />
                                Activate
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => approveUser(u.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600 text-white text-xs hover:bg-emerald-500"
                              >
                                Approve
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteUserAccount(u.id, u.full_name)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-red-800 text-red-300 text-xs hover:bg-red-950/50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {managedUsers.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 text-sm">
                          No processed user accounts yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Tab 3: Loans & Cards (Both Approve & Decline!) */}
            {tab === 'loans_cards' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-slate-800 bg-[#0D121B] p-5 space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                    <Landmark className="w-4 h-4 text-amber-400" />
                    <h3 className="font-display text-base font-semibold">Loan Applications</h3>
                  </div>
                  <div className="space-y-3">
                    {loans.map((l) => (
                      <div key={l.id} className="p-4 rounded-lg border border-slate-800 bg-slate-950/60 space-y-2">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-sm font-semibold text-white">{l.applicant_name}</p>
                            <p className="text-xs text-slate-400">
                              {l.loan_option} · {l.applicant_email}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-sm font-bold text-amber-400">
                            ${l.amount.toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300">
                          Purpose: {l.purpose} ({l.tenure_months} mo @ {l.interest_rate}%)
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs uppercase font-medium text-slate-400">Status: {l.status}</span>
                          {l.status === 'pending' && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => decideLoan(l.id, 'approved')}
                                className="px-3 py-1 rounded bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                              >
                                Approve &amp; Disburse
                              </button>
                              <button
                                type="button"
                                onClick={() => decideLoan(l.id, 'rejected')}
                                className="px-3 py-1 rounded border border-red-800 text-red-300 text-xs hover:bg-red-950/50"
                              >
                                Decline
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {loans.length === 0 && <p className="text-xs text-slate-500">No loan applications submitted.</p>}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0D121B] p-5 space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                    <CreditCard className="w-4 h-4 text-amber-400" />
                    <h3 className="font-display text-base font-semibold">Credit Card Applications</h3>
                  </div>
                  <div className="space-y-3">
                    {cards.map((c) => (
                      <div key={c.id} className="p-4 rounded-lg border border-slate-800 bg-slate-950/60 space-y-2">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-sm font-semibold text-white">{c.applicant_name}</p>
                            <p className="text-xs text-slate-400">
                              {c.card_tier} · {c.applicant_email}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-xs text-slate-300">•••• {c.card_number.slice(-4)}</span>
                        </div>
                        <p className="text-xs text-slate-400">Ship to: {c.delivery_address}</p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs uppercase font-medium text-slate-400">Status: {c.status}</span>
                          {c.status === 'pending' && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => decideCard(c.id, 'approved')}
                                className="px-3 py-1 rounded bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                              >
                                Approve &amp; Activate
                              </button>
                              <button
                                type="button"
                                onClick={() => decideCard(c.id, 'declined')}
                                className="px-3 py-1 rounded border border-red-800 text-red-300 text-xs hover:bg-red-950/50"
                              >
                                Decline
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {cards.length === 0 && <p className="text-xs text-slate-500">No card requests yet.</p>}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Customer Instant Chat Desk */}
            {tab === 'chat' && (
              <div className="rounded-xl border border-slate-800 bg-[#0D121B] grid grid-cols-1 md:grid-cols-12 min-h-[460px] overflow-hidden">
                <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-800 divide-y divide-slate-800/70 overflow-y-auto">
                  {chatThreads.length === 0 ? (
                    <div className="p-6 text-xs text-slate-500">No active customer chats yet.</div>
                  ) : (
                    chatThreads.map((t) => (
                      <button
                        key={t.userId}
                        type="button"
                        onClick={() => setSelectedChatUserId(t.userId)}
                        className={`w-full text-left p-4 transition-colors ${
                          activeThread?.userId === t.userId ? 'bg-slate-800/80' : 'hover:bg-slate-900/60'
                        }`}
                      >
                        <p className="text-sm font-semibold text-white">{t.name}</p>
                        <p className="text-xs text-slate-400">{t.email}</p>
                        <p className="text-xs text-amber-400 mt-1">
                          {t.messages.length} message{t.messages.length === 1 ? '' : 's'}
                        </p>
                      </button>
                    ))
                  )}
                </div>

                <div className="md:col-span-8 flex flex-col justify-between bg-[#090D14]">
                  {activeThread ? (
                    <>
                      <div className="px-5 py-3.5 border-b border-slate-800">
                        <p className="text-sm font-semibold text-white">{activeThread.name}</p>
                        <p className="text-xs text-slate-400">{activeThread.email}</p>
                      </div>
                      <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[340px]">
                        {activeThread.messages.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No messages in this thread yet. Send a welcome note below.
                          </p>
                        ) : (
                          activeThread.messages.map((m) => (
                            <div
                              key={m.id}
                              className={`max-w-[78%] rounded-lg px-4 py-2.5 text-sm ${
                                m.sender_role === 'admin'
                                  ? 'ml-auto bg-amber-500 text-slate-950 font-medium'
                                  : 'bg-slate-800 text-slate-100'
                              }`}
                            >
                              <p>{m.message}</p>
                              <p
                                className={`text-[10px] mt-1 ${
                                  m.sender_role === 'admin' ? 'text-slate-800' : 'text-slate-400'
                                }`}
                              >
                                {m.sender_role === 'admin' ? 'Admin Support' : activeThread.name} ·{' '}
                                {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                      <form
                        onSubmit={(e) => {
                          if (!selectedChatUserId && activeThread) {
                            setSelectedChatUserId(activeThread.userId);
                          }
                          sendChatReply(e);
                        }}
                        className="p-4 border-t border-slate-800 flex gap-2"
                      >
                        <input
                          type="text"
                          value={chatReply}
                          onChange={(e) => {
                            if (!selectedChatUserId && activeThread) setSelectedChatUserId(activeThread.userId);
                            setChatReply(e.target.value);
                          }}
                          placeholder="Reply to customer..."
                          className="flex-1 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:border-amber-500"
                        />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Send Reply
                        </button>
                      </form>
                    </>
                  ) : (
                    <div className="p-8 text-sm text-slate-500">Select a customer thread.</div>
                  )}
                </div>
              </div>
            )}

            {/* Tab 5: Admin Security, Password Changing, Render ZIP & Resend Email Logs */}
            {tab === 'security_emails' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 space-y-6">
                  <form
                    onSubmit={handleChangeAdminPassword}
                    className="rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4"
                  >
                    <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                      <KeyRound className="w-4 h-4 text-amber-400" />
                      <h3 className="font-display text-base font-semibold">Change Admin Username &amp; Password</h3>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Current Admin Password</label>
                      <input
                        type="password"
                        required
                        value={currAdminPwd}
                        onChange={(e) => setCurrAdminPwd(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">New Admin Username</label>
                      <input
                        type="text"
                        required
                        minLength={4}
                        value={newAdminUsername}
                        onChange={(e) => setNewAdminUsername(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">New Admin Password (min 6 chars)</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newAdminPwd}
                        onChange={(e) => setNewAdminPwd(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
                    >
                      Update Admin Credentials
                    </button>
                  </form>

                  <div className="rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-3">
                    <h3 className="font-display text-base font-semibold text-white">
                      Render.com Deployment &amp; Resend Status
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Resend API status:{' '}
                      <strong className={resendConfigured ? 'text-emerald-400' : 'text-amber-400'}>
                        {resendConfigured ? 'Connected & Delivering Live Alerts' : 'Set RESEND_API_KEY in Render Environment'}
                      </strong>
                    </p>
                    <button
                      type="button"
                      onClick={handleDownloadSourceZip}
                      disabled={zipBusy}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-amber-500/60 bg-amber-500/10 text-amber-300 text-xs font-semibold hover:bg-amber-500/20"
                    >
                      <Download className="w-4 h-4" />
                      {zipBusy ? 'Building Source ZIP...' : 'Download Full Render Source (.zip)'}
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-7 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-amber-400" />
                      <h3 className="font-display text-base font-semibold">Automated Resend Email Dispatch Log</h3>
                    </div>
                    <span className="text-xs text-slate-400">{emails.length} recent alerts</span>
                  </div>
                  {emails.map((em) => (
                    <div key={em.id} className="rounded-xl border border-slate-800 bg-[#0D121B] p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-amber-400">{em.subject}</span>
                        <span className="text-slate-400">
                          To: {em.recipient_email} · {em.delivered_smtp ? 'Delivered (Resend/SMTP)' : 'Logged'} ·{' '}
                          {new Date(em.created_at).toLocaleString()}
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-xs text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg p-3">
                        {em.body_text}
                      </pre>
                    </div>
                  ))}
                  {emails.length === 0 && (
                    <p className="text-sm text-slate-400">No system emails dispatched yet.</p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {inspectedUser && (
        <ReceiptModal
          tx={selectedReceiptTx}
          user={toUserProfile(inspectedUser)}
          onClose={() => setSelectedReceiptTx(null)}
        />
      )}
    </div>
  );
}
