import { jsPDF } from 'jspdf';
import { TransactionRecord, UserProfile } from '../types';

export function downloadTransactionReceiptPDF(tx: TransactionRecord, user: UserProfile) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(11, 16, 24);
  doc.rect(0, 0, pageWidth, 118, 'F');

  // Geometric Bank Emblem
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(2);
  doc.rect(44, 34, 32, 32);
  doc.setFillColor(245, 158, 11);
  doc.rect(52, 42, 16, 16, 'F');

  // Bank Title & Tagline
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('ISBANK GLOBAL', 88, 52);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('INTERNATIONAL PRIVATE & DIGITAL BANKING', 88, 68);
  doc.text('Warsaw · Frankfurt am Main · New Orleans | +90 533 879 81 54 · support@isbglobal.online', 44, 96);

  // Official Receipt Title
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('OFFICIAL TRANSACTION RECEIPT', 44, 156);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 44, 174);

  // Status Pill-free Box
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(44, 192, pageWidth - 88, 72, 6, 6, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(9);
  doc.text('TRANSACTION AMOUNT', 62, 214);
  doc.text('REFERENCE NUMBER', pageWidth - 220, 214);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  const sign = tx.direction === 'credit' ? '+' : tx.direction === 'debit' ? '-' : '';
  doc.text(`${sign}$${Number(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${tx.currency}`, 62, 242);

  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.text(tx.ref_id, pageWidth - 220, 240);

  // Ledger Rows
  const rows: Array<[string, string]> = [
    ['Account Holder', user.fullName],
    ['12-Digit Account Number', user.accountNumber || 'N/A'],
    ['Account Type', user.accountType],
    ['Transaction Type', tx.type.replace(/_/g, ' ').toUpperCase()],
    ['Counterparty / Biller', tx.counterparty],
    ['Description / Narration', tx.narration],
    ['Timestamp (UTC)', new Date(tx.created_at).toISOString()],
    ['Balance After Settlement', `$${Number(tx.balance_after).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
    ['Settlement Status', tx.status.toUpperCase()],
  ];

  let y = 296;
  rows.forEach(([label, value], idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(44, y - 16, pageWidth - 88, 28, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 56, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(value, pageWidth - 280);
    doc.text(wrapped[0] || '', 240, y);
    y += 30;
  });

  // Official Stamp Box
  y += 26;
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(1.5);
  doc.rect(44, y, 220, 56);
  doc.setTextColor(180, 83, 9);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('ISBANK GLOBAL · VERIFIED LEDGER', 58, y + 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('SWIFT: ISBGPLPWXXX · Electronic Seal', 58, y + 40);

  // Footer Offices
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text('Warsaw: ul. Marszalkowska 7/15, 00-380 Warsaw, Poland', 44, 770);
  doc.text('Frankfurt: Junghofstrasse, Frankfurt am Main, Germany  |  USA: New Orleans, Louisiana', 44, 784);
  doc.text('This electronically generated receipt is an official record of Isbank Global.', 44, 798);

  doc.save(`Isbank_Receipt_${tx.ref_id}.pdf`);
}

export function downloadAccountStatementPDF(
  transactions: TransactionRecord[],
  user: UserProfile,
  periodLabel: string
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(11, 16, 24);
  doc.rect(0, 0, pageWidth, 102, 'F');
  doc.setTextColor(245, 158, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('ISBANK GLOBAL — ACCOUNT STATEMENT', 44, 46);
  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Holder: ${user.fullName}  |  Account: ${user.accountNumber || 'N/A'}  |  Period: ${periodLabel}`, 44, 68);
  doc.text('ul. Marszalkowska 7/15, Warsaw · Junghofstrasse, Frankfurt · New Orleans, LA', 44, 84);

  const totalCredits = transactions
    .filter((t) => t.direction === 'credit')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalDebits = transactions
    .filter((t) => t.direction === 'debit')
    .reduce((acc, t) => acc + t.amount, 0);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Total Credits: $${totalCredits.toLocaleString(undefined, { minimumFractionDigits: 2 })}`, 44, 130);
  doc.text(`Total Debits: $${totalDebits.toLocaleString(undefined, { minimumFractionDigits: 2 })}`, 220, 130);
  doc.text(`Closing Main Balance: $${user.mainBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}`, 390, 130);

  // Table Headers
  let y = 160;
  doc.setFillColor(241, 245, 249);
  doc.rect(44, y - 14, pageWidth - 88, 22, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('DATE', 50, y);
  doc.text('REFERENCE', 122, y);
  doc.text('NARRATION', 214, y);
  doc.text('AMOUNT', pageWidth - 110, y);
  y += 22;

  doc.setFont('helvetica', 'normal');
  transactions.slice(0, 28).forEach((tx) => {
    if (y > 760) {
      doc.addPage();
      y = 56;
    }
    const dt = new Date(tx.created_at).toLocaleDateString();
    const amt = `${tx.direction === 'credit' ? '+' : tx.direction === 'debit' ? '-' : ''}$${tx.amount.toFixed(2)}`;
    const narr = tx.narration.length > 42 ? `${tx.narration.slice(0, 39)}...` : tx.narration;

    doc.setTextColor(51, 65, 85);
    doc.text(dt, 50, y);
    doc.setFont('courier', 'normal');
    doc.text(tx.ref_id, 122, y);
    doc.setFont('helvetica', 'normal');
    doc.text(narr, 214, y);
    doc.setFont('courier', 'bold');
    doc.text(amt, pageWidth - 110, y);
    doc.setFont('helvetica', 'normal');
    y += 20;
  });

  doc.save(`Isbank_Statement_${user.accountNumber || 'Account'}.pdf`);
}
