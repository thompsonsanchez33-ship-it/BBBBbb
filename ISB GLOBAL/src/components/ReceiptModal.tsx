import { X, Download, ShieldCheck, Trash2 } from 'lucide-react';
import { TransactionRecord, UserProfile } from '../types';
import { BankLogo } from './BankLogo';
import { downloadTransactionReceiptPDF } from '../utils/pdfGenerator';

interface ReceiptModalProps {
  tx: TransactionRecord | null;
  user: UserProfile;
  onClose: () => void;
  onDelete?: (id: number) => void;
}

export function ReceiptModal({ tx, user, onClose, onDelete }: ReceiptModalProps) {
  if (!tx) return null;

  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(tx.metadata_json || '{}');
  } catch {
    metadata = {};
  }

  const sign = tx.direction === 'credit' ? '+' : tx.direction === 'debit' ? '-' : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-xl border border-slate-700 bg-white text-slate-900 shadow-2xl overflow-hidden my-6">
        {/* Bank Branded Header */}
        <div className="bg-[#0B1018] text-white px-6 py-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <BankLogo size={26} />
              <span className="font-display text-lg font-bold tracking-tight">ISBANK GLOBAL</span>
            </div>
            <p className="text-xs text-slate-400">
              ul. Marszałkowska 7/15, Warsaw · Junghofstraße, Frankfurt · New Orleans, LA
            </p>
            <p className="text-xs text-slate-400">+90 533 879 81 54 · support@isbglobal.online</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close receipt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Receipt Summary */}
        <div className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs font-medium text-slate-500">Official Transaction Receipt</p>
              <p className="font-mono-tabular text-2xl font-bold text-slate-900 mt-0.5">
                {sign}${Number(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                <span className="text-sm font-medium text-slate-600">{tx.currency}</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Reference Number</p>
              <p className="font-mono-tabular text-sm font-semibold text-slate-900 mt-0.5">{tx.ref_id}</p>
            </div>
          </div>

          <dl className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Account Holder</dt>
              <dd className="font-medium text-slate-900 text-right">{user.fullName}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">12-Digit Account</dt>
              <dd className="font-mono-tabular font-medium text-slate-900 text-right">{user.accountNumber}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Transaction Type</dt>
              <dd className="font-medium text-slate-900 capitalize text-right">{tx.type.replace(/_/g, ' ')}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Counterparty / Biller</dt>
              <dd className="font-medium text-slate-900 text-right">{tx.counterparty}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Narration / Description</dt>
              <dd className="font-medium text-slate-900 text-right max-w-xs">{tx.narration}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Settlement Date</dt>
              <dd className="font-mono-tabular text-slate-800 text-right">
                {new Date(tx.created_at).toLocaleString()}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Balance After</dt>
              <dd className="font-mono-tabular font-semibold text-slate-900 text-right">
                ${Number(tx.balance_after).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </dd>
            </div>
            {Object.keys(metadata).length > 0 && (
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Routing Metadata</dt>
                <dd className="font-mono text-xs text-slate-700 text-right max-w-xs break-all">
                  {Object.entries(metadata)
                    .map(([k, v]) => `${k}: ${String(v)}`)
                    .join(' · ')}
                </dd>
              </div>
            )}
          </dl>

          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 flex items-center gap-3 text-xs text-amber-900">
            <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0" />
            <span>Verified by Isbank Global Ledger · Electronic Authentication Seal ({tx.status.toUpperCase()})</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {onDelete ? (
              <button
                type="button"
                onClick={() => onDelete(tx.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Entry
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => downloadTransactionReceiptPDF(tx, user)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1018] text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                Download Receipt (PDF)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
