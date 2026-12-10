import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { db } from './db.ts';

interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
  category: 'approval' | 'password_reset' | 'card' | 'loan' | 'notification' | 'transaction';
}

function escapeHtml(str: string): string {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getResendClient() {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  return new Resend(key);
}

function getSmtpTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || 587);

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 6000,
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('Email provider timeout')), ms)),
  ]);
}

export async function dispatchEmail(
  payload: EmailPayload
): Promise<{ delivered: boolean; provider: 'resend' | 'smtp' | 'logged_only'; id: number }> {
  let delivered = false;
  let provider: 'resend' | 'smtp' | 'logged_only' = 'logged_only';

  const resend = getResendClient();
  const resendFrom = process.env.RESEND_FROM?.trim() || 'Isbank Global <support@isbglobal.online>';

  if (resend) {
    try {
      const result = await withTimeout(
        resend.emails.send({
          from: resendFrom,
          to: [payload.to],
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        }),
        6000
      );
      if (!result.error) {
        delivered = true;
        provider = 'resend';
      } else {
        console.error('Resend API error:', result.error);
      }
    } catch (err) {
      console.error('Resend dispatch failed:', err);
    }
  }

  if (!delivered) {
    const transporter = getSmtpTransporter();
    const smtpFrom = process.env.SMTP_FROM?.trim() || 'Isbank Global <support@isbglobal.online>';
    if (transporter) {
      try {
        await withTimeout(
          transporter.sendMail({
            from: smtpFrom,
            to: payload.to,
            subject: payload.subject,
            text: payload.text,
            html: payload.html,
          }),
          6000
        );
        delivered = true;
        provider = 'smtp';
      } catch (err) {
        console.error('SMTP delivery failed:', err);
      }
    }
  }

  const now = new Date().toISOString();
  let insertedId = 0;
  try {
    const result = db
      .prepare(
        `INSERT INTO emails (recipient_email, subject, body_text, body_html, category, delivered_smtp, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(payload.to.toLowerCase(), payload.subject, payload.text, payload.html, payload.category, delivered ? 1 : 0, now);
    insertedId = Number(result.lastInsertRowid);
  } catch (err) {
    console.error('Failed to persist email audit record:', err);
  }

  return {
    delivered,
    provider,
    id: insertedId,
  };
}

function wrapBrandedEmail(title: string, innerHtml: string): string {
  return `
  <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 620px; margin: 0 auto; background: #0b1018; color: #f1f5f9; border: 1px solid #1e293b; border-radius: 12px; overflow: hidden;">
    <div style="background: linear-gradient(135deg, #0f172a 0%, #172033 100%); padding: 26px 32px; border-bottom: 1px solid #334155;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td>
            <h1 style="margin: 0; font-size: 20px; color: #f59e0b; letter-spacing: 0.06em;">ISBANK GLOBAL</h1>
            <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">International Private &amp; Digital Banking · SWIFT: ISBGPLPWXXX</p>
          </td>
          <td style="text-align: right; font-size: 11px; color: #cbd5e1;">${escapeHtml(title)}</td>
        </tr>
      </table>
    </div>
    <div style="padding: 30px 32px;">
      ${innerHtml}
    </div>
    <div style="background: #070a0f; padding: 18px 32px; border-top: 1px solid #1e293b; font-size: 11px; color: #64748b; line-height: 1.6;">
      <strong style="color: #94a3b8;">Isbank Global Offices</strong><br/>
      Warsaw: ul. Marszałkowska 7/15, 00-380 Warsaw, POLAND · Frankfurt: Junghofstraße, Frankfurt am Main, Germany · USA: New Orleans, Louisiana<br/>
      Tel: +90 533 879 81 54 · Email: support@isbglobal.online
    </div>
  </div>`;
}

export function buildApprovalEmail(params: {
  fullName: string;
  email: string;
  accountNumber: string;
  accountType: string;
  country: string;
}) {
  const subject = `Isbank Global — Account Approved & Activated (${params.accountNumber})`;
  const text = `Dear ${params.fullName},

Congratulations! Your Isbank Global ${params.accountType} application has been approved.

Your Official Banking Credentials:
- Account Holder: ${params.fullName}
- 12-Digit Account Number: ${params.accountNumber}
- Account Type: ${params.accountType}
- SWIFT / BIC Code: ISBGPLPWXXX
- Jurisdiction: ${params.country}
- Registered Email: ${params.email}

You may now sign in to your Isbank Global Digital Banking Dashboard.

Isbank Global
ul. Marszałkowska 7/15, 00-380 Warsaw, POLAND | Junghofstraße, Frankfurt am Main, Germany | New Orleans, Louisiana, USA
+90 533 879 81 54 | support@isbglobal.online`;

  const html = wrapBrandedEmail(
    'ACCOUNT ACTIVATION',
    `
      <h2 style="margin-top: 0; font-size: 18px; color: #ffffff;">Welcome, ${escapeHtml(params.fullName)}</h2>
      <p style="line-height: 1.6; color: #cbd5e1; font-size: 14px;">
        Your application for an <strong>${escapeHtml(params.accountType)}</strong> account has been verified and approved by Isbank Global Compliance.
      </p>
      <div style="background: #111827; border: 1px solid #334155; border-radius: 8px; padding: 20px; margin: 22px 0;">
        <p style="margin: 0 0 8px; font-size: 11px; color: #94a3b8; text-transform: uppercase;">Assigned 12-Digit Account Number</p>
        <p style="margin: 0 0 16px; font-size: 24px; font-family: monospace; font-weight: 700; color: #f59e0b; letter-spacing: 2px;">${escapeHtml(params.accountNumber)}</p>
        <table style="width: 100%; font-size: 13px; color: #cbd5e1; border-collapse: collapse;">
          <tr><td style="padding: 4px 0; color: #94a3b8;">Account Type</td><td style="text-align: right; font-weight: 600;">${escapeHtml(params.accountType)}</td></tr>
          <tr><td style="padding: 4px 0; color: #94a3b8;">SWIFT / BIC</td><td style="text-align: right; font-family: monospace;">ISBGPLPWXXX</td></tr>
          <tr><td style="padding: 4px 0; color: #94a3b8;">Registered Email</td><td style="text-align: right;">${escapeHtml(params.email)}</td></tr>
        </table>
      </div>
      <p style="font-size: 13px; color: #94a3b8; line-height: 1.5;">
        Sign in to your Isbank Global dashboard with your registered email and password.
      </p>
    `
  );

  return { subject, text, html };
}

export function buildTransactionAlertEmail(params: {
  fullName: string;
  accountNumber: string | null;
  actionTitle: string;
  direction: 'credit' | 'debit' | 'swap';
  amount: number;
  currency: string;
  narration: string;
  counterparty: string;
  refId: string;
  balanceAfter: number;
  timestampIso: string;
}) {
  const sign = params.direction === 'credit' ? '+' : params.direction === 'debit' ? '-' : '';
  const formattedAmt = `${sign}$${params.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${params.currency}`;
  const formattedBal = `$${params.balanceAfter.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const formattedDate = new Date(params.timestampIso).toUTCString();

  const subject = `Isbank Global Alert — ${params.actionTitle} (${formattedAmt})`;
  const text = `Dear ${params.fullName},

This is an automated transaction alert from Isbank Global for your account ${params.accountNumber || 'N/A'}.

- Transaction: ${params.actionTitle}
- Amount: ${formattedAmt}
- Reference ID: ${params.refId}
- Counterparty / Desk: ${params.counterparty}
- Description / Narration: ${params.narration}
- Date & Time: ${formattedDate}
- Available Main Balance: ${formattedBal}

If you did not authorize this activity, contact support@isbglobal.online or +90 533 879 81 54 immediately.

Isbank Global`;

  const color = params.direction === 'credit' ? '#10b981' : params.direction === 'debit' ? '#f59e0b' : '#38bdf8';
  const html = wrapBrandedEmail(
    'TRANSACTION ALERT',
    `
      <h2 style="margin-top: 0; font-size: 17px; color: #ffffff;">${escapeHtml(params.actionTitle)}</h2>
      <p style="font-size: 13px; color: #cbd5e1; line-height: 1.6;">
        Dear ${escapeHtml(params.fullName)}, a ledger movement was recorded on your Isbank Global account (${escapeHtml(params.accountNumber || 'Active')}).
      </p>
      <div style="background: #111827; border: 1px solid #334155; border-radius: 8px; padding: 20px; margin: 20px 0;">
        <p style="margin: 0; font-size: 11px; color: #94a3b8; text-transform: uppercase;">Transaction Amount</p>
        <p style="margin: 6px 0 16px; font-size: 24px; font-family: monospace; font-weight: 700; color: ${color};">${escapeHtml(formattedAmt)}</p>
        <table style="width: 100%; font-size: 13px; color: #cbd5e1; border-collapse: collapse;">
          <tr><td style="padding: 5px 0; color: #94a3b8;">Reference ID</td><td style="text-align: right; font-family: monospace;">${escapeHtml(params.refId)}</td></tr>
          <tr><td style="padding: 5px 0; color: #94a3b8;">Counterparty</td><td style="text-align: right;">${escapeHtml(params.counterparty)}</td></tr>
          <tr><td style="padding: 5px 0; color: #94a3b8;">Description</td><td style="text-align: right;">${escapeHtml(params.narration)}</td></tr>
          <tr><td style="padding: 5px 0; color: #94a3b8;">Date &amp; Time</td><td style="text-align: right;">${escapeHtml(formattedDate)}</td></tr>
          <tr><td style="padding: 5px 0; color: #94a3b8;">Balance After</td><td style="text-align: right; font-weight: 700; color: #ffffff;">${escapeHtml(formattedBal)}</td></tr>
        </table>
      </div>
    `
  );

  return { subject, text, html };
}

export function buildAccountStatusEmail(params: {
  fullName: string;
  statusTitle: string;
  summary: string;
  reason?: string;
}) {
  const subject = `Isbank Global — ${params.statusTitle}`;
  const text = `Dear ${params.fullName},\n\n${params.summary}${params.reason ? `\n\nNote: ${params.reason}` : ''}\n\nIsbank Global Compliance Desk\n+90 533 879 81 54 · support@isbglobal.online`;
  const html = wrapBrandedEmail(
    'ACCOUNT NOTICE',
    `
      <h2 style="margin-top: 0; font-size: 18px; color: #ffffff;">${escapeHtml(params.statusTitle)}</h2>
      <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">Dear ${escapeHtml(params.fullName)},</p>
      <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">${escapeHtml(params.summary)}</p>
      ${
        params.reason
          ? `<div style="background: #111827; border: 1px solid #334155; border-radius: 8px; padding: 14px; margin-top: 16px; font-size: 13px; color: #f8fafc;"><strong>Compliance Note:</strong> ${escapeHtml(params.reason)}</div>`
          : ''
      }
    `
  );
  return { subject, text, html };
}
