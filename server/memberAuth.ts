import crypto from 'crypto';
import type express from 'express';
import fs from 'fs';
import path from 'path';
import {
  defaultNameFromEmail,
  detectCambodiaCarrier,
  formatPhonePretty,
  isValidEmailAddress,
  normalizeEmailInput,
  normalizePhoneE164,
} from '../src/utils/authHelpers.ts';

export interface MemberAuthAccount {
  username: string;
  provider?: 'telegram' | 'email' | 'phone';
  email?: string;
  phoneE164?: string;
  carrier?: string;
  profileCompleted?: boolean;
  displayName: string;
  photoUrl: string;
  passwordSalt: string;
  passwordHash: string;
  walletBalanceUsd?: number;
  verifiedRole?: 'admin' | 'verified' | null;
  transactions?: Array<{
    id: string;
    type: 'deposit' | 'purchase';
    method: 'khqr' | 'aba' | 'wallet';
    amountUsd: number;
    description: string;
    createdAt: string;
  }>;
  orders?: Array<Record<string, unknown>>;
  claimedCashbackOrderIds?: string[];
  createdAtIso: string;
  updatedAtIso: string;
}

interface PendingCodeEntry {
  key: string;
  codeHash: string;
  expiresAt: number;
  createdAt: number;
  attempts: number;
  channel: 'email' | 'sms' | 'telegram';
  meta?: {
    e164?: string;
    carrier?: string;
  };
}

export interface RegisterMemberAuthDeps {
  app: express.Express;
  dataDir: string;
  accounts: Map<string, MemberAuthAccount>;
  tgChatLinks: Map<string, { username: string; chatId: string; firstName: string; updatedAtIso: string }>;
  saveStore: () => void;
  hashPasswordScrypt: (password: string, salt?: string) => { salt: string; hash: string };
  verifyPasswordScrypt: (password: string, salt: string, expectedHash: string) => boolean;
  hashOtpCode: (key: string, code: string) => string;
  safeEqualHex: (a: string, b: string) => boolean;
  createSessionToken: (accountKey: string) => string;
  setSessionCookie?: (req: express.Request, res: express.Response, token: string) => void;
  clearSessionCookie?: (req: express.Request, res: express.Response) => void;
  isAdminEmail?: (email: string) => boolean;
  verifySessionToken: (
    req: express.Request,
  ) => { ok: true; username: string } | { ok: false; status: number; error: string };
  isScopedRateLimited: (scope: string, req: express.Request, maxHits: number, windowMs: number) => boolean;
  hydrateAccountState: (account: MemberAuthAccount) => {
    walletBalanceUsd: number;
    transactions: Array<{
      id: string;
      type: 'deposit' | 'purchase';
      method: 'khqr' | 'aba' | 'wallet';
      amountUsd: number;
      description: string;
      createdAt: string;
    }>;
    orders: Array<Record<string, unknown>>;
  };
  getTelegramConfig: () => { token: string };
  getTelegramBotUsername: () => Promise<string>;
  telegramApiCall: (token: string, method: string, body: Record<string, unknown>) => Promise<{ ok?: boolean }>;
  syncTelegramBotUpdatesOnce: (token: string) => Promise<void>;
  escapeHtml: (raw: string) => string;
  recordSecurityAlert: (
    route: string,
    reason: string,
    req: express.Request,
    meta?: { actor?: string; detail?: string },
  ) => void;
}

const pendingResetCodes = new Map<string, PendingCodeEntry>();
const pendingPhoneOtps = new Map<string, PendingCodeEntry>();

function isEmailProviderConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function isSmsProviderConfigured(): boolean {
  const twilioReady = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_FROM_NUMBER?.trim(),
  );
  const webhookReady = Boolean(process.env.SMS_GATEWAY_URL?.trim());
  return twilioReady || webhookReady;
}

async function sendEmailCode(toEmail: string, code: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.AUTH_FROM_EMAIL?.trim() || 'SakuraTopup <onboarding@resend.dev>';
  if (!apiKey) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject: `SakuraTopup Verification Code: ${code}`,
        text: `Your SakuraTopup password reset code is: ${code}\n\nThis code expires in 5 minutes. If you did not request this, you can safely ignore this email.`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function sendSmsCode(e164: string, code: string): Promise<boolean> {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();
  const smsText = `SakuraTopup OTP: ${code}. Valid for 5 minutes. Do not share this code.`;

  if (sid && authToken && fromNumber) {
    try {
      const form = new URLSearchParams({
        To: e164,
        From: fromNumber,
        Body: smsText,
      });
      const authHeader = Buffer.from(`${sid}:${authToken}`).toString('base64');
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(8000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  const gatewayUrl = process.env.SMS_GATEWAY_URL?.trim();
  if (gatewayUrl && /^https:\/\//i.test(gatewayUrl)) {
    const gatewayToken = process.env.SMS_GATEWAY_TOKEN?.trim();
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (gatewayToken) headers.Authorization = `Bearer ${gatewayToken}`;
      const res = await fetch(gatewayUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ to: e164, message: smsText, code }),
        signal: AbortSignal.timeout(8000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  return false;
}

function detectImageExtensionFromMagic(buf: Buffer): { ext: 'png' | 'jpg' | 'webp'; mime: string } | null {
  if (buf.length < 12) return null;
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export function registerMemberAuthRoutes(deps: RegisterMemberAuthDeps): void {
  const {
    app,
    dataDir,
    accounts,
    tgChatLinks,
    saveStore,
    hashPasswordScrypt,
    verifyPasswordScrypt,
    hashOtpCode,
    safeEqualHex,
    createSessionToken,
    setSessionCookie,
    isAdminEmail,
    verifySessionToken,
    isScopedRateLimited,
    hydrateAccountState,
    getTelegramConfig,
    getTelegramBotUsername,
    telegramApiCall,
    syncTelegramBotUpdatesOnce,
    escapeHtml,
    recordSecurityAlert,
  } = deps;

  const avatarsDir = path.resolve(dataDir, 'avatars');

  const formatPublicUser = (account: MemberAuthAccount) => {
    const provider = account.provider ?? (account.username.startsWith('email:')
      ? 'email'
      : account.username.startsWith('phone:')
        ? 'phone'
        : 'telegram');
    const handle =
      provider === 'email'
        ? account.email || account.username.replace(/^email:/, '')
        : provider === 'phone'
          ? formatPhonePretty(account.phoneE164 || account.username.replace(/^phone:/, ''))
          : `@${account.username}`;
    const uid =
      provider === 'email'
        ? `em_${crypto.createHash('sha256').update(account.username).digest('hex').slice(0, 16)}`
        : provider === 'phone'
          ? `ph_${account.username.replace(/[^0-9]/g, '').slice(-15)}`
          : `tg_${account.username}`;
    const hydrated = hydrateAccountState(account);
    const adminMatch = provider === 'email' && Boolean(isAdminEmail?.(handle));
    const verifiedRole: 'admin' | 'verified' | null =
      account.verifiedRole ?? (adminMatch ? 'admin' : null);
    return {
      user: {
        uid,
        provider,
        displayName: account.displayName,
        handle,
        photoUrl: account.photoUrl,
        walletBalanceUsd: hydrated.walletBalanceUsd,
        profileCompleted: account.profileCompleted !== false,
        carrier: account.carrier,
        verifiedRole,
        isAdminEmail: adminMatch,
      },
      transactions: hydrated.transactions,
      orders: hydrated.orders,
    };
  };

  // Capability check (never exposes secrets)
  app.get('/api/auth/config', async (_req, res) => {
    const { token } = getTelegramConfig();
    const botUsername = token ? await getTelegramBotUsername().catch(() => '') : '';
    res.json({
      ok: true,
      emailResetConfigured: isEmailProviderConfigured(),
      smsConfigured: isSmsProviderConfigured(),
      telegramBotConfigured: Boolean(token),
      telegramBotUsername: botUsername,
    });
  });

  // Safe local avatar upload (client compresses to <= 45KB JPEG/WebP/PNG)
  app.post('/api/auth/avatar', (req, res) => {
    const authCheck = verifySessionToken(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    if (isScopedRateLimited('auth_avatar_upload', req, 15, 5 * 60 * 1000)) {
      res.status(429).json({ ok: false, error: 'Too many uploads. Please wait.' });
      return;
    }
    const account = accounts.get(authCheck.username);
    if (!account) {
      res.status(404).json({ ok: false, error: 'Account not found' });
      return;
    }
    const dataUrl = String(req.body?.dataUrl ?? '').trim();
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ ok: false, error: 'Invalid image format. Use PNG, JPEG, or WebP.' });
      return;
    }
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length < 32 || buf.length > 52 * 1024) {
      res.status(400).json({ ok: false, error: 'Image must be smaller than 50KB after compression.' });
      return;
    }
    const verified = detectImageExtensionFromMagic(buf);
    if (!verified) {
      res.status(400).json({ ok: false, error: 'Uploaded file is not a valid image.' });
      return;
    }
    try {
      fs.mkdirSync(avatarsDir, { recursive: true });
      const fileName = `${crypto.randomUUID()}.${verified.ext}`;
      const targetPath = path.resolve(avatarsDir, fileName);
      if (!targetPath.startsWith(avatarsDir + path.sep)) {
        res.status(400).json({ ok: false, error: 'Invalid path' });
        return;
      }
      fs.writeFileSync(targetPath, buf);
      const photoUrl = `/api/auth/avatar/${fileName}`;
      account.photoUrl = photoUrl;
      account.updatedAtIso = new Date().toISOString();
      accounts.set(account.username, account);
      saveStore();
      res.json({ ok: true, photoUrl });
    } catch (err) {
      console.error('Avatar upload error:', err);
      res.status(500).json({ ok: false, error: 'Could not save image.' });
    }
  });

  app.get('/api/auth/avatar/:filename', (req, res) => {
    const filename = String(req.params.filename ?? '').trim();
    if (!/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const targetPath = path.resolve(avatarsDir, filename);
    if (!targetPath.startsWith(avatarsDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(targetPath);
  });

  // ── 1. EMAIL / GMAIL AUTH ────────────────────────────────────────────────
  app.post('/api/auth/email/check', (req, res) => {
    if (isScopedRateLimited('email_check', req, 25, 5 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'ស្នើសុំច្រើនដងពេក។ សូមរង់ចាំបន្តិច។',
        messageEn: 'Too many requests. Please wait a moment.',
      });
      return;
    }
    const email = normalizeEmailInput(String(req.body?.email ?? ''));
    if (!isValidEmailAddress(email)) {
      res.status(400).json({
        ok: false,
        messageKm: 'សូមបញ្ចូលអ៊ីមែល (Gmail) ឱ្យបានត្រឹមត្រូវ។',
        messageEn: 'Please enter a valid email address.',
      });
      return;
    }
    const accountKey = `email:${email}`;
    const existing = accounts.get(accountKey);
    const adminMatch = Boolean(isAdminEmail?.(email));
    res.json({
      ok: true,
      email,
      exists: Boolean(existing),
      isAdminEmail: adminMatch,
      verifiedRole: existing?.verifiedRole ?? (adminMatch ? 'admin' : null),
      displayName: existing?.displayName ?? defaultNameFromEmail(email),
      photoUrl: existing?.photoUrl ?? '',
      emailResetConfigured: isEmailProviderConfigured(),
    });
  });

  app.post('/api/auth/email/register', (req, res) => {
    if (isScopedRateLimited('email_register', req, 10, 10 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'ស្នើសុំច្រើនដងពេក។ សូមរង់ចាំបន្តិច។',
        messageEn: 'Too many registration attempts. Please wait.',
      });
      return;
    }
    const email = normalizeEmailInput(String(req.body?.email ?? ''));
    const password = String(req.body?.password ?? '');
    const confirmPassword = String(req.body?.confirmPassword ?? '');

    if (!isValidEmailAddress(email)) {
      res.status(400).json({
        ok: false,
        messageKm: 'សូមបញ្ចូលអ៊ីមែល (Gmail) ឱ្យបានត្រឹមត្រូវ។',
        messageEn: 'Please enter a valid email address.',
      });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        ok: false,
        messageKm: 'លេខសម្ងាត់ត្រូវមានយ៉ាងតិច 6 តួអក្សរ។',
        messageEn: 'Password must be at least 6 characters.',
      });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({
        ok: false,
        messageKm: 'លេខសម្ងាត់ទាំងពីរមិនដូចគ្នាទេ។ សូមពិនិត្យឡើងវិញ។',
        messageEn: 'Password and confirm password do not match.',
      });
      return;
    }

    const accountKey = `email:${email}`;
    if (accounts.has(accountKey)) {
      res.status(409).json({
        ok: false,
        exists: true,
        messageKm: 'Gmail នេះធ្លាប់បានចុះឈ្មោះពីមុនមកហើយ។ សូមចូលដោយលេខសម្ងាត់ចាស់របស់អ្នក ឬចុចភ្លេចលេខសម្ងាត់។',
        messageEn: 'This email is already registered. Please sign in with your password or reset it.',
      });
      return;
    }

    const { salt, hash } = hashPasswordScrypt(password);
    const nowIso = new Date().toISOString();
    const adminMatch = Boolean(isAdminEmail?.(email));
    const account: MemberAuthAccount = {
      username: accountKey,
      provider: 'email',
      email,
      profileCompleted: false,
      displayName: defaultNameFromEmail(email),
      photoUrl: '',
      passwordSalt: salt,
      passwordHash: hash,
      walletBalanceUsd: 0,
      verifiedRole: adminMatch ? 'admin' : null,
      transactions: [],
      orders: [],
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    accounts.set(accountKey, account);
    saveStore();

    const token = createSessionToken(accountKey);
    setSessionCookie?.(req, res, token);
    const formatted = formatPublicUser(account);
    res.status(201).json({
      ok: true,
      token,
      isNewAccount: true,
      ...formatted,
    });
  });

  app.post('/api/auth/email/login', (req, res) => {
    if (isScopedRateLimited('email_login', req, 15, 5 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'សាកល្បងច្រើនដងពេក។ សូមរង់ចាំបន្តិច។',
        messageEn: 'Too many login attempts. Please wait.',
      });
      return;
    }
    const email = normalizeEmailInput(String(req.body?.email ?? ''));
    const password = String(req.body?.password ?? '');
    if (!isValidEmailAddress(email) || !password) {
      res.status(400).json({
        ok: false,
        messageKm: 'សូមបញ្ចូល Gmail និងលេខសម្ងាត់។',
        messageEn: 'Please enter your email and password.',
      });
      return;
    }
    const accountKey = `email:${email}`;
    const account = accounts.get(accountKey);
    if (!account) {
      res.status(404).json({
        ok: false,
        exists: false,
        messageKm: 'រកមិនឃើញ Gmail នេះទេ។ សូមបង្កើតគណនីថ្មី។',
        messageEn: 'No account found for this email. Please register first.',
      });
      return;
    }
    if (!verifyPasswordScrypt(password, account.passwordSalt, account.passwordHash)) {
      recordSecurityAlert('/api/auth/email/login', 'auth_wrong_password', req, { actor: email });
      res.status(401).json({
        ok: false,
        messageKm: 'លេខសម្ងាត់មិនត្រឹមត្រូវទេ។ បើភ្លេច សូមចុច "ភ្លេចលេខសម្ងាត់?" ដើម្បីទទួលកូដតាម Gmail។',
        messageEn: 'Incorrect password. Tap "Forgot password?" to receive a reset code.',
      });
      return;
    }
    const token = createSessionToken(accountKey);
    setSessionCookie?.(req, res, token);
    const formatted = formatPublicUser(account);
    res.json({
      ok: true,
      token,
      isNewAccount: account.profileCompleted === false,
      ...formatted,
    });
  });

  app.post('/api/auth/email/forgot-send', async (req, res) => {
    if (isScopedRateLimited('email_forgot_send', req, 6, 10 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'ស្នើសុំកូដច្រើនដងពេក។ សូមរង់ចាំ 10 នាទី។',
        messageEn: 'Too many reset code requests. Please wait 10 minutes.',
      });
      return;
    }
    const email = normalizeEmailInput(String(req.body?.email ?? ''));
    if (!isValidEmailAddress(email)) {
      res.status(400).json({
        ok: false,
        messageKm: 'សូមបញ្ចូលអ៊ីមែល (Gmail) ឱ្យបានត្រឹមត្រូវ។',
        messageEn: 'Please enter a valid email address.',
      });
      return;
    }
    const accountKey = `email:${email}`;
    const account = accounts.get(accountKey);
    if (!account) {
      res.status(404).json({
        ok: false,
        messageKm: 'រកមិនឃើញគណនី Gmail នេះក្នុងប្រព័ន្ធទេ។',
        messageEn: 'No registered account found with this email.',
      });
      return;
    }
    const previous = pendingResetCodes.get(accountKey);
    const now = Date.now();
    if (previous && now - previous.createdAt < 45 * 1000) {
      const waitSec = Math.ceil((45 * 1000 - (now - previous.createdAt)) / 1000);
      res.status(429).json({
        ok: false,
        retryAfterSec: waitSec,
        messageKm: `សូមរង់ចាំ ${waitSec} វិនាទី មុនផ្ញើកូដម្តងទៀត។`,
        messageEn: `Please wait ${waitSec}s before requesting another code.`,
      });
      return;
    }

    if (!isEmailProviderConfigured()) {
      res.status(503).json({
        ok: false,
        needsEmailProvider: true,
        messageKm: 'ប្រព័ន្ធផ្ញើកូដ Gmail មិនទាន់បានកំណត់ RESEND_API_KEY នៅលើ Server ទេ។ សូមម្ចាស់វេបសាយបន្ថែម RESEND_API_KEY ក្នុង Secrets ជាមុនសិន។',
        messageEn: 'Email delivery is not configured yet. Please add RESEND_API_KEY (and optional AUTH_FROM_EMAIL) in server Secrets.',
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    pendingResetCodes.set(accountKey, {
      key: accountKey,
      codeHash: hashOtpCode(accountKey, code),
      expiresAt: now + 5 * 60 * 1000,
      createdAt: now,
      attempts: 0,
      channel: 'email',
    });

    const sent = await sendEmailCode(email, code);
    if (!sent) {
      pendingResetCodes.delete(accountKey);
      res.status(502).json({
        ok: false,
        messageKm: 'មិនអាចផ្ញើកូដទៅ Gmail បានទេនៅពេលនេះ។ សូមសាកម្តងទៀត។',
        messageEn: 'Failed to send reset code email. Please try again.',
      });
      return;
    }

    res.json({
      ok: true,
      cooldownSec: 45,
      messageKm: `បានផ្ញើកូដ 6 ខ្ទង់ទៅកាន់ ${email} រួចរាល់!`,
      messageEn: `A 6-digit reset code was sent to ${email}!`,
    });
  });

  app.post('/api/auth/email/forgot-reset', (req, res) => {
    if (isScopedRateLimited('email_forgot_reset', req, 12, 5 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'សាកល្បងច្រើនដងពេក។ សូមរង់ចាំបន្តិច។',
        messageEn: 'Too many attempts. Please wait.',
      });
      return;
    }
    const email = normalizeEmailInput(String(req.body?.email ?? ''));
    const code = String(req.body?.code ?? '').replace(/\D/g, '').slice(0, 6);
    const newPassword = String(req.body?.newPassword ?? '');
    const confirmPassword = String(req.body?.confirmPassword ?? '');

    if (!isValidEmailAddress(email) || code.length !== 6) {
      res.status(400).json({
        ok: false,
        messageKm: 'សូមបញ្ចូល Gmail និងកូដ 6 ខ្ទង់ឱ្យបានគ្រប់។',
        messageEn: 'Enter your email and the full 6-digit reset code.',
      });
      return;
    }
    if (newPassword.length < 6 || newPassword !== confirmPassword) {
      res.status(400).json({
        ok: false,
        messageKm: 'លេខសម្ងាត់ថ្មីត្រូវមានយ៉ាងតិច 6 តួ និងដូចគ្នាទាំងពីរ។',
        messageEn: 'New password must be at least 6 characters and match confirmation.',
      });
      return;
    }

    const accountKey = `email:${email}`;
    const pending = pendingResetCodes.get(accountKey);
    if (!pending) {
      res.status(400).json({
        ok: false,
        messageKm: 'មិនមានកូដផ្លាស់ប្តូរទេ ឬកូដត្រូវបានប្រើរួចហើយ។',
        messageEn: 'No active reset code found or it was already used.',
      });
      return;
    }
    if (Date.now() > pending.expiresAt) {
      pendingResetCodes.delete(accountKey);
      res.status(400).json({
        ok: false,
        messageKm: 'កូដផុតកំណត់ហើយ (5 នាទី)។ សូមផ្ញើកូដថ្មី។',
        messageEn: 'Reset code expired. Please request a new one.',
      });
      return;
    }
    if (pending.attempts >= 5) {
      pendingResetCodes.delete(accountKey);
      res.status(429).json({
        ok: false,
        messageKm: 'បញ្ចូលកូដខុសច្រើនដងពេក។ សូមផ្ញើកូដថ្មី។',
        messageEn: 'Too many wrong attempts. Please request a new code.',
      });
      return;
    }
    if (!safeEqualHex(hashOtpCode(accountKey, code), pending.codeHash)) {
      pending.attempts += 1;
      res.status(401).json({
        ok: false,
        messageKm: `កូដមិនត្រឹមត្រូវទេ (នៅសល់ ${Math.max(0, 5 - pending.attempts)} ដង)។`,
        messageEn: `Invalid code (${Math.max(0, 5 - pending.attempts)} attempts left).`,
      });
      return;
    }

    pendingResetCodes.delete(accountKey);
    const account = accounts.get(accountKey);
    if (!account) {
      res.status(404).json({ ok: false, messageKm: 'រកមិនឃើញគណនីទេ។', messageEn: 'Account not found.' });
      return;
    }
    const { salt, hash } = hashPasswordScrypt(newPassword);
    account.passwordSalt = salt;
    account.passwordHash = hash;
    account.updatedAtIso = new Date().toISOString();
    accounts.set(accountKey, account);
    saveStore();

    const token = createSessionToken(accountKey);
    setSessionCookie?.(req, res, token);
    res.json({
      ok: true,
      token,
      isNewAccount: account.profileCompleted === false,
      ...formatPublicUser(account),
    });
  });

  // ── 2. PHONE NUMBER AUTH (All Networks + SMS / Telegram Bot OTP) ─────────
  app.post('/api/auth/phone/check', async (req, res) => {
    if (isScopedRateLimited('phone_check', req, 20, 5 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'ស្នើសុំច្រើនដងពេក។ សូមរង់ចាំបន្តិច។',
        messageEn: 'Too many requests. Please wait a moment.',
      });
      return;
    }
    const dialCode = String(req.body?.dialCode ?? '+855').trim();
    if (dialCode !== '+855' && dialCode !== '855') {
      res.status(400).json({
        ok: false,
        messageKm: 'អនុញ្ញាតតែលេខទូរសព្ទប្រទេសកម្ពុជា (+855) ប៉ុណ្ណោះ។',
        messageEn: 'Only Cambodia (+855) phone numbers are accepted.',
      });
      return;
    }
    const phone = String(req.body?.phone ?? '');
    const norm = normalizePhoneE164('+855', phone);
    if (!norm.ok) {
      res.status(400).json({
        ok: false,
        messageKm: 'សូមបញ្ចូលលេខទូរសព្ទកម្ពុជាឱ្យបានត្រឹមត្រូវ (ឧ. 012 345 678)។',
        messageEn: norm.error,
      });
      return;
    }
    const carrier = detectCambodiaCarrier(norm.dial, norm.localDigits);
    const accountKey = `phone:${norm.e164}`;
    const existing = accounts.get(accountKey);
    const { token } = getTelegramConfig();
    const botUsername = token ? await getTelegramBotUsername().catch(() => '') : '';

    res.json({
      ok: true,
      e164: norm.e164,
      prettyPhone: formatPhonePretty(norm.e164),
      carrier,
      exists: Boolean(existing),
      smsConfigured: isSmsProviderConfigured(),
      telegramBotConfigured: Boolean(token),
      telegramBotUsername: botUsername,
    });
  });

  app.post('/api/auth/phone/send-otp', async (req, res) => {
    if (isScopedRateLimited('phone_send_otp', req, 8, 10 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'ស្នើសុំកូដច្រើនដងពេក។ សូមរង់ចាំបន្តិច។',
        messageEn: 'Too many OTP requests. Please wait.',
      });
      return;
    }
    const dialCode = String(req.body?.dialCode ?? '+855').trim();
    if (dialCode !== '+855' && dialCode !== '855') {
      res.status(400).json({
        ok: false,
        messageKm: 'អនុញ្ញាតតែលេខទូរសព្ទប្រទេសកម្ពុជា (+855) ប៉ុណ្ណោះ។',
        messageEn: 'Only Cambodia (+855) phone numbers are accepted.',
      });
      return;
    }
    const phone = String(req.body?.phone ?? '');
    const channel = req.body?.channel === 'telegram' ? 'telegram' : 'sms';
    const rawTgHandle = String(req.body?.telegramUsername ?? '').trim().replace(/^@+/, '').toLowerCase();

    const norm = normalizePhoneE164('+855', phone);
    if (!norm.ok) {
      res.status(400).json({
        ok: false,
        messageKm: 'សូមបញ្ចូលលេខទូរសព្ទកម្ពុជាឱ្យបានត្រឹមត្រូវ (ឧ. 012 345 678)។',
        messageEn: norm.error,
      });
      return;
    }
    const carrier = detectCambodiaCarrier(norm.dial, norm.localDigits);
    const accountKey = `phone:${norm.e164}`;
    const previous = pendingPhoneOtps.get(accountKey);
    const now = Date.now();
    if (previous && now - previous.createdAt < 45 * 1000) {
      const waitSec = Math.ceil((45 * 1000 - (now - previous.createdAt)) / 1000);
      res.status(429).json({
        ok: false,
        retryAfterSec: waitSec,
        messageKm: `សូមរង់ចាំ ${waitSec} វិនាទី មុនផ្ញើកូដម្តងទៀត។`,
        messageEn: `Please wait ${waitSec}s before requesting another code.`,
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    pendingPhoneOtps.set(accountKey, {
      key: accountKey,
      codeHash: hashOtpCode(accountKey, code),
      expiresAt: now + 5 * 60 * 1000,
      createdAt: now,
      attempts: 0,
      channel,
      meta: { e164: norm.e164, carrier: carrier.label },
    });

    if (channel === 'telegram') {
      const { token } = getTelegramConfig();
      if (!token) {
        pendingPhoneOtps.delete(accountKey);
        res.status(503).json({
          ok: false,
          messageKm: 'Telegram Bot មិនទាន់បានកំណត់នៅលើ Server ទេ។',
          messageEn: 'Telegram Bot is not configured on the server yet.',
        });
        return;
      }
      if (!/^[a-z0-9_]{3,32}$/.test(rawTgHandle)) {
        pendingPhoneOtps.delete(accountKey);
        res.status(400).json({
          ok: false,
          messageKm: 'សូមបញ្ចូល Telegram @username ដើម្បីទទួលកូដ។',
          messageEn: 'Enter your Telegram @username to receive the code.',
        });
        return;
      }
      if (!tgChatLinks.has(rawTgHandle)) {
        await syncTelegramBotUpdatesOnce(token);
      }
      const linked = tgChatLinks.get(rawTgHandle);
      if (!linked) {
        pendingPhoneOtps.delete(accountKey);
        const botUsername = await getTelegramBotUsername().catch(() => '');
        res.status(409).json({
          ok: false,
          needsBotStart: true,
          botUsername,
          messageKm: botUsername
            ? `សូមបើក Bot @${botUsername} ហើយចុច Start ជាមុនសិន ដើម្បីទទួលកូដ។`
            : 'សូមបើក Telegram Bot ហើយចុច Start ជាមុនសិន។',
          messageEn: botUsername
            ? `Open @${botUsername} and tap Start first to receive the code.`
            : 'Open our Telegram Bot and tap Start first.',
        });
        return;
      }
      const sent = await telegramApiCall(token, 'sendMessage', {
        chat_id: linked.chatId,
        text: `📱 <b>លេខកូដចូលគណនីតាមទូរសព្ទ SakuraTopup</b>\n\nលេខទូរសព្ទ៖ <b>${escapeHtml(formatPhonePretty(norm.e164))}</b> (${escapeHtml(carrier.label)})\nកូដ OTP របស់អ្នក៖ <code>${code}</code>\n\n⏱ មានសុពលភាព 5 នាទី។`,
        parse_mode: 'HTML',
      });
      if (!sent.ok) {
        pendingPhoneOtps.delete(accountKey);
        res.status(502).json({
          ok: false,
          messageKm: 'ផ្ញើកូដទៅ Telegram មិនបានសម្រេច។ សូមសាកម្តងទៀត។',
          messageEn: 'Could not send code via Telegram.',
        });
        return;
      }
      res.json({
        ok: true,
        channel: 'telegram',
        cooldownSec: 45,
        messageKm: `បានផ្ញើកូដ 6 ខ្ទង់ទៅ Telegram @${rawTgHandle} សម្រាប់ ${formatPhonePretty(norm.e164)}!`,
        messageEn: `Sent 6-digit code to Telegram @${rawTgHandle}!`,
      });
      return;
    }

    // SMS channel
    if (!isSmsProviderConfigured()) {
      pendingPhoneOtps.delete(accountKey);
      const { token } = getTelegramConfig();
      const botUsername = token ? await getTelegramBotUsername().catch(() => '') : '';
      res.status(503).json({
        ok: false,
        needsSmsProvider: true,
        telegramBotConfigured: Boolean(token),
        telegramBotUsername: botUsername,
        messageKm: 'ប្រព័ន្ធផ្ញើសារ SMS មិនទាន់បានភ្ជាប់ TWILIO/SMS_GATEWAY ទេ។ អ្នកអាចជ្រើសទទួលកូដតាម Telegram Bot ភ្លាមៗ ឬបន្ថែម SMS API ក្នុង Secrets។',
        messageEn: 'SMS gateway is not configured yet (TWILIO_* or SMS_GATEWAY_URL). You can receive the code via Telegram Bot right now or add SMS keys in Secrets.',
      });
      return;
    }

    const smsSent = await sendSmsCode(norm.e164, code);
    if (!smsSent) {
      pendingPhoneOtps.delete(accountKey);
      res.status(502).json({
        ok: false,
        messageKm: 'ផ្ញើសារ SMS មិនបានសម្រេច។ សូមពិនិត្យលេខទូរសព្ទ ឬសាកទទួលតាម Telegram Bot។',
        messageEn: 'Could not deliver SMS. Double-check the number or use Telegram Bot.',
      });
      return;
    }

    res.json({
      ok: true,
      channel: 'sms',
      cooldownSec: 45,
      messageKm: `បានផ្ញើកូដ SMS 6 ខ្ទង់ទៅកាន់ ${formatPhonePretty(norm.e164)} (${carrier.label})!`,
      messageEn: `Sent 6-digit SMS code to ${formatPhonePretty(norm.e164)} (${carrier.label})!`,
    });
  });

  app.post('/api/auth/phone/verify', (req, res) => {
    if (isScopedRateLimited('phone_verify', req, 15, 5 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'សាកល្បងច្រើនដងពេក។ សូមរង់ចាំបន្តិច។',
        messageEn: 'Too many attempts. Please wait.',
      });
      return;
    }
    const dialCode = String(req.body?.dialCode ?? '+855').trim();
    if (dialCode !== '+855' && dialCode !== '855') {
      res.status(400).json({
        ok: false,
        messageKm: 'អនុញ្ញាតតែលេខទូរសព្ទប្រទេសកម្ពុជា (+855) ប៉ុណ្ណោះ។',
        messageEn: 'Only Cambodia (+855) phone numbers are accepted.',
      });
      return;
    }
    const phone = String(req.body?.phone ?? '');
    const code = String(req.body?.code ?? '').replace(/\D/g, '').slice(0, 6);
    const norm = normalizePhoneE164('+855', phone);
    if (!norm.ok || code.length !== 6) {
      res.status(400).json({
        ok: false,
        messageKm: 'សូមបញ្ចូលលេខទូរសព្ទកម្ពុជា និងកូដ 6 ខ្ទង់ឱ្យបានគ្រប់។',
        messageEn: 'Enter a valid Cambodia phone number and 6-digit code.',
      });
      return;
    }
    const accountKey = `phone:${norm.e164}`;
    const pending = pendingPhoneOtps.get(accountKey);
    if (!pending) {
      res.status(400).json({
        ok: false,
        messageKm: 'មិនមានកូដផ្ទៀងផ្ទាត់ទេ ឬកូដត្រូវបានប្រើរួចហើយ។',
        messageEn: 'No active code found or it was already used.',
      });
      return;
    }
    if (Date.now() > pending.expiresAt) {
      pendingPhoneOtps.delete(accountKey);
      res.status(400).json({
        ok: false,
        messageKm: 'កូដផុតកំណត់ហើយ (5 នាទី)។ សូមផ្ញើកូដថ្មី។',
        messageEn: 'Verification code expired. Request a new one.',
      });
      return;
    }
    if (pending.attempts >= 5) {
      pendingPhoneOtps.delete(accountKey);
      recordSecurityAlert('/api/auth/phone/verify', 'otp_brute_force', req, { actor: norm.e164 });
      res.status(429).json({
        ok: false,
        messageKm: 'បញ្ចូលកូដខុសច្រើនដងពេក។ សូមផ្ញើកូដថ្មី។',
        messageEn: 'Too many wrong attempts. Request a new code.',
      });
      return;
    }
    if (!safeEqualHex(hashOtpCode(accountKey, code), pending.codeHash)) {
      pending.attempts += 1;
      res.status(401).json({
        ok: false,
        messageKm: `កូដមិនត្រឹមត្រូវទេ (នៅសល់ ${Math.max(0, 5 - pending.attempts)} ដង)។`,
        messageEn: `Invalid code (${Math.max(0, 5 - pending.attempts)} attempts left).`,
      });
      return;
    }

    pendingPhoneOtps.delete(accountKey);
    const nowIso = new Date().toISOString();
    let account = accounts.get(accountKey);
    let isNewAccount = false;
    if (!account) {
      isNewAccount = true;
      const carrier = detectCambodiaCarrier(norm.dial, norm.localDigits);
      const randomSecret = hashPasswordScrypt(crypto.randomBytes(24).toString('hex'));
      account = {
        username: accountKey,
        provider: 'phone',
        phoneE164: norm.e164,
        carrier: carrier.label,
        profileCompleted: false,
        displayName: `Member ${norm.localDigits.slice(-4)}`,
        photoUrl: '',
        passwordSalt: randomSecret.salt,
        passwordHash: randomSecret.hash,
        walletBalanceUsd: 0,
        transactions: [],
        orders: [],
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      accounts.set(accountKey, account);
      saveStore();
    }

    const token = createSessionToken(accountKey);
    setSessionCookie?.(req, res, token);
    res.json({
      ok: true,
      token,
      isNewAccount: isNewAccount || account.profileCompleted === false,
      ...formatPublicUser(account),
    });
  });

  // ── 3. COMPLETE INITIAL PROFILE SETUP (Name + Avatar) ────────────────────
  app.post('/api/auth/complete-profile', (req, res) => {
    const authCheck = verifySessionToken(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const account = accounts.get(authCheck.username);
    if (!account) {
      res.status(404).json({ ok: false, error: 'Account not found' });
      return;
    }
    const cleanName = String(req.body?.displayName ?? '').trim().slice(0, 80);
    const cleanPhoto = String(req.body?.photoUrl ?? '').trim();
    if (cleanName.length < 2) {
      res.status(400).json({
        ok: false,
        messageKm: 'សូមបញ្ចូលឈ្មោះយ៉ាងតិច 2 តួអក្សរ។',
        messageEn: 'Display name must be at least 2 characters.',
      });
      return;
    }
    if (
      cleanPhoto &&
      (cleanPhoto.length > 500 ||
        (!/^https:\/\//i.test(cleanPhoto) &&
          !cleanPhoto.startsWith('/api/telegram/avatar/') &&
          !cleanPhoto.startsWith('/api/auth/avatar/') &&
          !cleanPhoto.startsWith('/assets/aistudio/')))
    ) {
      res.status(400).json({
        ok: false,
        messageKm: 'តំណរូបថតមិនត្រឹមត្រូវទេ។',
        messageEn: 'Invalid photo URL.',
      });
      return;
    }
    account.displayName = cleanName;
    if (cleanPhoto) account.photoUrl = cleanPhoto;
    account.profileCompleted = true;
    account.updatedAtIso = new Date().toISOString();
    accounts.set(account.username, account);
    saveStore();
    res.json({
      ok: true,
      ...formatPublicUser(account),
    });
  });
}
