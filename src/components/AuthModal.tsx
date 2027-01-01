import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { Translations } from '../lib/i18n';
import {
  detectCambodiaCarrier,
  isValidEmailAddress,
  normalizeEmailInput,
  normalizePhoneE164,
  PROFILE_AVATAR_PRESETS,
  validatePasswordPair,
  type AuthAccountKind,
} from '../utils/authHelpers';
import {
  FlagCambodia,
  GoogleLogoSvg,
  OwnerBadge,
  SakuraLogoMark,
  TelegramLogoSvg,
  VerifiedBadge,
} from './BrandLogo';
import { SafeAvatar } from './SafeAvatar';

export interface MemberLoginPayload {
  provider: AuthAccountKind;
  uid?: string;
  displayName: string;
  handle: string;
  photoUrl?: string;
  sessionToken?: string;
  carrier?: string;
  verifiedRole?: 'admin' | 'verified' | null;
  restored?: {
    walletBalanceUsd?: number;
    transactions?: Array<{
      id: string;
      type: 'deposit' | 'purchase';
      method: 'khqr' | 'aba' | 'wallet';
      amountUsd: number;
      description: string;
      createdAt: string;
    }>;
    orders?: Array<Record<string, unknown>>;
  };
}

interface AuthModalProps {
  open: boolean;
  t: Translations;
  onClose: () => void;
  onMemberLogin: (payload: MemberLoginPayload) => Promise<void>;
  onAdminGoogleLogin?: () => Promise<void>;
}

interface CheckTgResult {
  username: string;
  displayName: string;
  avatarUrl: string;
  verifiedPublic: boolean;
  exists: boolean;
  botConfigured: boolean;
  botLinked: boolean;
  botUsername: string;
}

interface AuthApiUser {
  uid?: string;
  provider?: AuthAccountKind;
  displayName: string;
  handle: string;
  photoUrl?: string;
  walletBalanceUsd?: number;
  profileCompleted?: boolean;
  carrier?: string;
  verifiedRole?: 'admin' | 'verified' | null;
  isAdminEmail?: boolean;
}

interface PendingSession {
  provider: AuthAccountKind;
  token: string;
  user: AuthApiUser;
  transactions?: MemberLoginPayload['restored'] extends undefined ? never : NonNullable<MemberLoginPayload['restored']>['transactions'];
  orders?: Array<Record<string, unknown>>;
}

type EmailStep = 'email' | 'login' | 'register' | 'forgot_send' | 'forgot_verify';
type PhoneStep = 'phone' | 'otp';
type TelegramStep = 'username' | 'password' | 'otp';

async function compressImageToDataUrl(file: File): Promise<string> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image'));
      el.src = bitmapUrl;
    });

    const maxSide = 192;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const targetW = Math.max(48, Math.round(img.width * scale));
    const targetH = Math.max(48, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    // Center-crop square avatar for crisp circular display
    const srcSize = Math.min(img.width, img.height);
    const sx = Math.round((img.width - srcSize) / 2);
    const sy = Math.round((img.height - srcSize) / 2);
    ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, targetW, targetH);

    // Keep base64 payload comfortably under the server's 64kb JSON limit
    const attempts: Array<{ mime: string; q: number }> = [
      { mime: 'image/webp', q: 0.78 },
      { mime: 'image/jpeg', q: 0.74 },
      { mime: 'image/jpeg', q: 0.56 },
      { mime: 'image/jpeg', q: 0.4 },
    ];
    for (const attempt of attempts) {
      const url = canvas.toDataURL(attempt.mime, attempt.q);
      if (url.length <= 48_000) {
        return url;
      }
    }
    canvas.width = 128;
    canvas.height = 128;
    ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, 128, 128);
    return canvas.toDataURL('image/jpeg', 0.6);
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  t,
  onClose,
  onMemberLogin,
  onAdminGoogleLogin,
}) => {
  const [tab, setTab] = useState<AuthAccountKind>('email');
  const [setupMode, setSetupMode] = useState(false);
  const [pendingSession, setPendingSession] = useState<PendingSession | null>(null);

  // Email states
  const [emailStep, setEmailStep] = useState<EmailStep>('email');
  const [email, setEmail] = useState('');
  const [emailExists, setEmailExists] = useState(false);
  const [emailIsAdmin, setEmailIsAdmin] = useState(false);
  const [adminGoogleLoading, setAdminGoogleLoading] = useState(false);
  const [emailResetConfigured, setEmailResetConfigured] = useState(true);
  const [emailPassword, setEmailPassword] = useState('');
  const [emailConfirmPassword, setEmailConfirmPassword] = useState('');
  const [emailResetCode, setEmailResetCode] = useState('');
  const [emailNewPassword, setEmailNewPassword] = useState('');
  const [emailNewConfirm, setEmailNewConfirm] = useState('');

  // Phone states (strictly Cambodia +855)
  const [phoneStep, setPhoneStep] = useState<PhoneStep>('phone');
  const dialCode = '+855';
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneChannel, setPhoneChannel] = useState<'sms' | 'telegram'>('sms');
  const [phoneTgUsername, setPhoneTgUsername] = useState('');
  const [phonePretty, setPhonePretty] = useState('');
  const [phoneCarrierLabel, setPhoneCarrierLabel] = useState('');
  const [phoneSmsConfigured, setPhoneSmsConfigured] = useState<boolean | null>(null);
  const [phoneTgBotConfigured, setPhoneTgBotConfigured] = useState(false);
  const [phoneTgBotUsername, setPhoneTgBotUsername] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneNeedsBotStart, setPhoneNeedsBotStart] = useState(false);

  // Telegram states
  const [tgStep, setTgStep] = useState<TelegramStep>('username');
  const [handle, setHandle] = useState('');
  const [checkedAccount, setCheckedAccount] = useState<CheckTgResult | null>(null);
  const [tgPassword, setTgPassword] = useState('');
  const [tgConfirmPassword, setTgConfirmPassword] = useState('');
  const [tgOtp, setTgOtp] = useState('');
  const [needsBotStart, setNeedsBotStart] = useState(false);
  const [botUsernameOverride, setBotUsernameOverride] = useState('');
  const [checkingBot, setCheckingBot] = useState(false);

  // Profile Setup states (shared for new Email / Phone / Telegram accounts)
  const [setupName, setSetupName] = useState('');
  const [setupPhotoUrl, setSetupPhotoUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Shared UI states
  const [showPassword, setShowPassword] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isKm = t.nav.home === 'ទំព័រដើម';

  useEffect(() => {
    if (!open) return;
    setTab('email');
    setSetupMode(false);
    setPendingSession(null);

    setEmailStep('email');
    setEmail('');
    setEmailExists(false);
    setEmailIsAdmin(false);
    setAdminGoogleLoading(false);
    setEmailPassword('');
    setEmailConfirmPassword('');
    setEmailResetCode('');
    setEmailNewPassword('');
    setEmailNewConfirm('');

    setPhoneStep('phone');
    setPhoneInput('');
    setPhoneChannel('sms');
    setPhoneTgUsername('');
    setPhonePretty('');
    setPhoneCarrierLabel('');
    setPhoneOtp('');
    setPhoneNeedsBotStart(false);

    setTgStep('username');
    setCheckedAccount(null);
    setTgPassword('');
    setTgConfirmPassword('');
    setTgOtp('');
    setNeedsBotStart(false);
    setBotUsernameOverride('');

    setSetupName('');
    setSetupPhotoUrl('');
    setUploadingAvatar(false);

    setShowPassword(false);
    setResendCooldown(0);
    setInfoMsg(null);
    setErrorMsg(null);
    setLoading(false);

    // Fetch live server capabilities (never contains secrets)
    void fetch('/api/auth/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: {
        emailResetConfigured?: boolean;
        smsConfigured?: boolean;
        telegramBotConfigured?: boolean;
        telegramBotUsername?: string;
      } | null) => {
        if (!data) return;
        if (typeof data.emailResetConfigured === 'boolean') {
          setEmailResetConfigured(data.emailResetConfigured);
        }
        if (typeof data.smsConfigured === 'boolean') {
          setPhoneSmsConfigured(data.smsConfigured);
        }
        if (typeof data.telegramBotConfigured === 'boolean') {
          setPhoneTgBotConfigured(data.telegramBotConfigured);
        }
        if (data.telegramBotUsername) {
          setPhoneTgBotUsername(data.telegramBotUsername);
          setBotUsernameOverride(data.telegramBotUsername);
        }
      })
      .catch(() => {
        // ignore network hiccup
      });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const recheckBotLink = async (silent = false) => {
    if (!checkedAccount) return;
    if (!silent) {
      setCheckingBot(true);
      setErrorMsg(null);
    }
    try {
      const res = await fetch('/api/auth/telegram/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: checkedAccount.username }),
      });
      const data = (await res.json()) as Partial<CheckTgResult> & { ok?: boolean };
      if (!res.ok || !data.ok) return;
      if (data.botUsername) setBotUsernameOverride(data.botUsername);
      const linked = Boolean(data.botLinked);
      setCheckedAccount((prev) =>
        prev
          ? {
              ...prev,
              botLinked: linked,
              botUsername: data.botUsername || prev.botUsername,
              exists: typeof data.exists === 'boolean' ? data.exists : prev.exists,
            }
          : prev,
      );
      if (linked) {
        setNeedsBotStart(false);
        setErrorMsg(null);
        setInfoMsg(
          isKm
            ? 'បានភ្ជាប់ Bot រួចរាល់! សូមចុចប៊ូតុងខាងក្រោមដើម្បីទទួលកូដ 6 ខ្ទង់។'
            : 'Bot linked! Tap the button below to receive your 6-digit code.',
        );
      } else if (!silent) {
        setErrorMsg(
          isKm
            ? 'មិនទាន់ឃើញការចុច Start នៅលើ Bot ទេ។ សូមចុចបើក Bot ហើយចុច Start។'
            : 'We have not received /start from Telegram yet. Please open the Bot and tap Start.',
        );
      }
    } catch {
      // ignore transient check error
    } finally {
      if (!silent) setCheckingBot(false);
    }
  };

  useEffect(() => {
    if (!open || tab !== 'telegram' || tgStep !== 'password' || !checkedAccount || !needsBotStart) return;
    const poll = () => {
      void recheckBotLink(true);
    };
    const timer = window.setInterval(poll, 2500);
    window.addEventListener('focus', poll);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', poll);
    };
  }, [open, tab, tgStep, checkedAccount?.username, needsBotStart]);

  if (!open) return null;

  const liveCarrier = detectCambodiaCarrier(dialCode, phoneInput);
  const activeBotUsername = botUsernameOverride || checkedAccount?.botUsername || phoneTgBotUsername || '';
  const botStartUrl = activeBotUsername
    ? `https://t.me/${encodeURIComponent(activeBotUsername)}?start=verify`
    : '';
  const isTgRegister = checkedAccount ? !checkedAccount.exists : true;

  const finishLogin = async (session: PendingSession) => {
    await onMemberLogin({
      provider: session.provider,
      uid: session.user.uid,
      displayName: session.user.displayName,
      handle: session.user.handle,
      photoUrl: session.user.photoUrl,
      sessionToken: session.token,
      carrier: session.user.carrier,
      verifiedRole: session.user.verifiedRole ?? null,
      restored: {
        walletBalanceUsd: session.user.walletBalanceUsd,
        transactions: session.transactions,
        orders: session.orders,
      },
    });
    onClose();
  };

  const enterProfileSetupOrFinish = async (
    session: PendingSession,
    shouldSetup: boolean,
  ) => {
    if (shouldSetup) {
      setPendingSession(session);
      setSetupName(session.user.displayName || '');
      setSetupPhotoUrl(session.user.photoUrl || '');
      setErrorMsg(null);
      setInfoMsg(null);
      setSetupMode(true);
      return;
    }
    await finishLogin(session);
  };

  // ── EMAIL FLOW HANDLERS ──────────────────────────────────────────────────
  const handleCheckEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeEmailInput(email);
    if (!isValidEmailAddress(clean)) {
      setErrorMsg(
        isKm ? 'សូមបញ្ចូល Gmail ឬអ៊ីមែលឱ្យបានត្រឹមត្រូវ។' : 'Please enter a valid email address.',
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch('/api/auth/email/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        email?: string;
        exists?: boolean;
        isAdminEmail?: boolean;
        emailResetConfigured?: boolean;
        messageKm?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'ពិនិត្យអ៊ីមែលមិនបានសម្រេច។' : 'Could not verify email.'));
        return;
      }
      setEmail(data.email || clean);
      setEmailIsAdmin(Boolean(data.isAdminEmail));
      if (typeof data.emailResetConfigured === 'boolean') {
        setEmailResetConfigured(data.emailResetConfigured);
      }
      setEmailPassword('');
      setEmailConfirmPassword('');
      if (data.exists) {
        setEmailExists(true);
        setInfoMsg(
          data.isAdminEmail
            ? isKm
              ? 'ស្វាគមន៍ម្ចាស់វេបសាយ (Admin)! អ្នកអាចផ្ទៀងផ្ទាត់ Admin ដោយ Google ឬចូលដោយលេខសម្ងាត់ខាងក្រោម។'
              : 'Welcome back, Admin! Verify with Google below or sign in with your password.'
            : isKm
              ? 'Gmail នេះធ្លាប់បានចុះឈ្មោះពីមុនមកហើយ។ សូមបញ្ចូលលេខសម្ងាត់ចាស់របស់អ្នក ឬចុច "ភ្លេចលេខសម្ងាត់?"។'
              : 'This email is already registered. Enter your password or tap "Forgot password?".',
        );
        setEmailStep('login');
      } else if (data.isAdminEmail) {
        setEmailExists(false);
        setInfoMsg(
          isKm
            ? 'គណនី Gmail នេះជាគណនី Admin ផ្លូវការ! សូមចុច "ផ្ទៀងផ្ទាត់ Admin ដោយ Google" ដើម្បីចូលផ្ទាំងគ្រប់គ្រងភ្លាមៗ។'
            : 'Recognized Admin Gmail! Tap "Verify Admin with Google" below to open the Admin Panel.',
        );
        setEmailStep('register');
      } else {
        setEmailExists(false);
        setInfoMsg(
          isKm
            ? 'Gmail ថ្មី! សូមបង្កើតលេខសម្ងាត់ 2 ប្រអប់ រួចរៀបចំប្រូហ្វាលរបស់អ្នក។'
            : 'New email! Create your password twice to get started.',
        );
        setEmailStep('register');
      }
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validatePasswordPair(emailPassword, emailConfirmPassword, isKm);
    if (!check.ok) {
      setErrorMsg(check.message);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/email/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: emailPassword,
          confirmPassword: emailConfirmPassword,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        exists?: boolean;
        token?: string;
        isNewAccount?: boolean;
        user?: AuthApiUser;
        transactions?: PendingSession['transactions'];
        orders?: PendingSession['orders'];
        messageKm?: string;
        messageEn?: string;
      };
      if (res.status === 409 && data.exists) {
        setEmailExists(true);
        setEmailStep('login');
        setInfoMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'Gmail នេះធ្លាប់បានចុះឈ្មោះពីមុនមកហើយ។' : 'Email already registered.'));
        return;
      }
      if (!res.ok || !data.ok || !data.token || !data.user) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'ចុះឈ្មោះមិនបានសម្រេច។' : 'Registration failed.'));
        return;
      }
      await enterProfileSetupOrFinish(
        {
          provider: 'email',
          token: data.token,
          user: data.user,
          transactions: data.transactions,
          orders: data.orders,
        },
        true,
      );
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailPassword) {
      setErrorMsg(isKm ? 'សូមបញ្ចូលលេខសម្ងាត់។' : 'Please enter your password.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/email/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: emailPassword }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        isNewAccount?: boolean;
        user?: AuthApiUser;
        transactions?: PendingSession['transactions'];
        orders?: PendingSession['orders'];
        messageKm?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok || !data.token || !data.user) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'លេខសម្ងាត់មិនត្រឹមត្រូវ។' : 'Invalid password.'));
        return;
      }
      await enterProfileSetupOrFinish(
        {
          provider: 'email',
          token: data.token,
          user: data.user,
          transactions: data.transactions,
          orders: data.orders,
        },
        Boolean(data.isNewAccount),
      );
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendEmailReset = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch('/api/auth/email/forgot-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        needsEmailProvider?: boolean;
        cooldownSec?: number;
        retryAfterSec?: number;
        messageKm?: string;
        messageEn?: string;
      };
      if (data.retryAfterSec) setResendCooldown(data.retryAfterSec);
      if (data.needsEmailProvider) setEmailResetConfigured(false);
      if (!res.ok || !data.ok) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'ផ្ញើកូដមិនបានសម្រេច។' : 'Could not send reset code.'));
        return;
      }
      setResendCooldown(data.cooldownSec ?? 45);
      setEmailResetCode('');
      setInfoMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'បានផ្ញើកូដ 6 ខ្ទង់ទៅ Gmail!' : 'Reset code sent!'));
      setEmailStep('forgot_verify');
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmailReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = emailResetCode.replace(/\D/g, '');
    if (digits.length !== 6) {
      setErrorMsg(isKm ? 'សូមបញ្ចូលកូដ 6 ខ្ទង់ពី Gmail។' : 'Enter the 6-digit code from your email.');
      return;
    }
    const check = validatePasswordPair(emailNewPassword, emailNewConfirm, isKm);
    if (!check.ok) {
      setErrorMsg(check.message);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/email/forgot-reset', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          code: digits,
          newPassword: emailNewPassword,
          confirmPassword: emailNewConfirm,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        isNewAccount?: boolean;
        user?: AuthApiUser;
        transactions?: PendingSession['transactions'];
        orders?: PendingSession['orders'];
        messageKm?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok || !data.token || !data.user) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'ប្តូរលេខសម្ងាត់មិនបានសម្រេច។' : 'Could not reset password.'));
        return;
      }
      await enterProfileSetupOrFinish(
        {
          provider: 'email',
          token: data.token,
          user: data.user,
          transactions: data.transactions,
          orders: data.orders,
        },
        Boolean(data.isNewAccount),
      );
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  // ── PHONE FLOW HANDLERS ──────────────────────────────────────────────────
  const handleSendPhoneOtp = async (e?: React.FormEvent, overrideChannel?: 'sms' | 'telegram') => {
    if (e) e.preventDefault();
    const norm = normalizePhoneE164(dialCode, phoneInput);
    if (!norm.ok) {
      setErrorMsg(
        isKm
          ? 'សូមបញ្ចូលលេខទូរសព្ទឱ្យបានត្រឹមត្រូវ (ឧ. 012 345 678)។'
          : norm.error,
      );
      return;
    }
    const chosenChannel = overrideChannel ?? phoneChannel;
    if (chosenChannel === 'telegram' && phoneTgUsername.replace(/^@+/, '').trim().length < 3) {
      setErrorMsg(
        isKm
          ? 'សូមបញ្ចូល Telegram @username ដើម្បីទទួលកូដ OTP 6 ខ្ទង់។'
          : 'Enter your Telegram @username to receive the 6-digit code.',
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setPhoneNeedsBotStart(false);

    try {
      // Check carrier + server capability first
      const checkRes = await fetch('/api/auth/phone/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dialCode, phone: phoneInput }),
      });
      const checkData = (await checkRes.json()) as {
        ok?: boolean;
        prettyPhone?: string;
        carrier?: { label?: string };
        smsConfigured?: boolean;
        telegramBotConfigured?: boolean;
        telegramBotUsername?: string;
        messageKm?: string;
        messageEn?: string;
      };
      if (!checkRes.ok || !checkData.ok) {
        setErrorMsg((isKm ? checkData.messageKm : checkData.messageEn) ?? (isKm ? 'លេខទូរសព្ទមិនត្រឹមត្រូវ។' : 'Invalid phone number.'));
        return;
      }
      setPhonePretty(checkData.prettyPhone || norm.e164);
      setPhoneCarrierLabel(checkData.carrier?.label || liveCarrier.label);
      if (typeof checkData.smsConfigured === 'boolean') setPhoneSmsConfigured(checkData.smsConfigured);
      if (typeof checkData.telegramBotConfigured === 'boolean') setPhoneTgBotConfigured(checkData.telegramBotConfigured);
      if (checkData.telegramBotUsername) setPhoneTgBotUsername(checkData.telegramBotUsername);

      const res = await fetch('/api/auth/phone/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dialCode,
          phone: phoneInput,
          channel: chosenChannel,
          telegramUsername: chosenChannel === 'telegram' ? phoneTgUsername.trim() : undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        needsSmsProvider?: boolean;
        needsBotStart?: boolean;
        botUsername?: string;
        cooldownSec?: number;
        retryAfterSec?: number;
        telegramBotConfigured?: boolean;
        messageKm?: string;
        messageEn?: string;
      };
      if (data.botUsername) setPhoneTgBotUsername(data.botUsername);
      if (data.retryAfterSec) setResendCooldown(data.retryAfterSec);
      if (data.needsSmsProvider) {
        setPhoneSmsConfigured(false);
        if (data.telegramBotConfigured) {
          setPhoneTgBotConfigured(true);
          setPhoneChannel('telegram');
        }
      }
      if (data.needsBotStart) setPhoneNeedsBotStart(true);

      if (!res.ok || !data.ok) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'ផ្ញើកូដ OTP មិនបានសម្រេច។' : 'Could not send OTP.'));
        return;
      }
      setPhoneChannel(chosenChannel);
      setResendCooldown(data.cooldownSec ?? 45);
      setPhoneOtp('');
      setInfoMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'បានផ្ញើកូដ 6 ខ្ទង់!' : 'OTP sent!'));
      setPhoneStep('otp');
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phoneOtp.replace(/\D/g, '');
    if (digits.length !== 6) {
      setErrorMsg(isKm ? 'សូមបញ្ចូលកូដ 6 ខ្ទង់។' : 'Enter the 6-digit verification code.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/phone/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dialCode, phone: phoneInput, code: digits }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        isNewAccount?: boolean;
        user?: AuthApiUser;
        transactions?: PendingSession['transactions'];
        orders?: PendingSession['orders'];
        messageKm?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok || !data.token || !data.user) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'កូដមិនត្រឹមត្រូវ។' : 'Invalid code.'));
        return;
      }
      await enterProfileSetupOrFinish(
        {
          provider: 'phone',
          token: data.token,
          user: data.user,
          transactions: data.transactions,
          orders: data.orders,
        },
        Boolean(data.isNewAccount),
      );
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  // ── TELEGRAM FLOW HANDLERS ───────────────────────────────────────────────
  const handleCheckTgUsername = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const raw = handle.trim();
    if (!raw || raw.replace(/^@+/, '').length < 3) {
      setErrorMsg(
        isKm
          ? 'សូមបញ្ចូល Telegram @username ឱ្យបានត្រឹមត្រូវ (យ៉ាងតិច 3 តួ)។'
          : 'Enter a valid Telegram @username (at least 3 characters).',
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsBotStart(false);
    try {
      const res = await fetch('/api/auth/telegram/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: raw }),
      });
      const data = (await res.json()) as Partial<CheckTgResult> & {
        ok?: boolean;
        messageKm?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok || !data.username) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'មិនអាចពិនិត្យគណនីបានទេ។' : 'Could not check account.'));
        return;
      }
      const next: CheckTgResult = {
        username: data.username,
        displayName: data.displayName || data.username,
        avatarUrl: data.avatarUrl || '',
        verifiedPublic: Boolean(data.verifiedPublic),
        exists: Boolean(data.exists),
        botConfigured: Boolean(data.botConfigured),
        botLinked: Boolean(data.botLinked),
        botUsername: data.botUsername || '',
      };
      setHandle(next.username);
      setCheckedAccount(next);
      setNeedsBotStart(next.botConfigured && !next.botLinked);
      setBotUsernameOverride(next.botUsername);
      setTgPassword('');
      setTgConfirmPassword('');
      setTgStep('password');
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendTgOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!checkedAccount) return;
    if (tgPassword.length < 6) {
      setErrorMsg(isKm ? 'លេខសម្ងាត់ត្រូវមានយ៉ាងតិច 6 តួអក្សរ។' : 'Password must be at least 6 characters.');
      return;
    }
    if (isTgRegister && tgPassword !== tgConfirmPassword) {
      setErrorMsg(isKm ? 'លេខសម្ងាត់ទាំងពីរមិនដូចគ្នាទេ។' : 'Passwords do not match.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch('/api/auth/telegram/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: checkedAccount.username,
          mode: isTgRegister ? 'register' : 'login',
          password: tgPassword,
          confirmPassword: isTgRegister ? tgConfirmPassword : undefined,
          displayName: checkedAccount.displayName,
          photoUrl: checkedAccount.avatarUrl,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        needsBotStart?: boolean;
        botUsername?: string;
        cooldownSec?: number;
        retryAfterSec?: number;
        messageKm?: string;
        messageEn?: string;
      };
      if (data.botUsername) setBotUsernameOverride(data.botUsername);
      if (data.needsBotStart) setNeedsBotStart(true);
      if (data.retryAfterSec) setResendCooldown(data.retryAfterSec);
      if (!res.ok || !data.ok) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'ផ្ញើកូដផ្ទៀងផ្ទាត់មិនបានសម្រេច។' : 'Could not send OTP.'));
        return;
      }
      setNeedsBotStart(false);
      setResendCooldown(data.cooldownSec ?? 45);
      setTgOtp('');
      setInfoMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'បានផ្ញើកូដ 6 ខ្ទង់ទៅ Telegram!' : 'Sent OTP to Telegram!'));
      setTgStep('otp');
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTgOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkedAccount) return;
    const digits = tgOtp.replace(/\D/g, '');
    if (digits.length !== 6) {
      setErrorMsg(isKm ? 'សូមបញ្ចូលកូដ 6 ខ្ទង់ពី Telegram។' : 'Enter the 6-digit Telegram code.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/telegram/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: checkedAccount.username, code: digits }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        user?: AuthApiUser;
        transactions?: PendingSession['transactions'];
        orders?: PendingSession['orders'];
        messageKm?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok || !data.user || !data.token) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'កូដមិនត្រឹមត្រូវ។' : 'Invalid code.'));
        return;
      }
      await finishLogin({
        provider: 'telegram',
        token: data.token,
        user: { ...data.user, provider: 'telegram' },
        transactions: data.transactions,
        orders: data.orders,
      });
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  // ── PROFILE SETUP HANDLERS ───────────────────────────────────────────────
  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !pendingSession) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg(isKm ? 'សូមជ្រើសឯកសាររូបភាព (PNG, JPG, WebP)។' : 'Please select an image file.');
      return;
    }
    setUploadingAvatar(true);
    setErrorMsg(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const res = await fetch('/api/auth/avatar', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pendingSession.token}`,
        },
        body: JSON.stringify({ dataUrl }),
      });
      const data = (await res.json()) as { ok?: boolean; photoUrl?: string; error?: string };
      if (!res.ok || !data.ok || !data.photoUrl) {
        setErrorMsg(data.error || (isKm ? 'បង្ហោះរូបភាពមិនបានសម្រេច។' : 'Upload failed.'));
        return;
      }
      setSetupPhotoUrl(data.photoUrl);
    } catch {
      setErrorMsg(isKm ? 'មិនអាចរៀបចំរូបភាពបានទេ។ សូមសាករូបតូចជាងនេះ។' : 'Could not process image.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingSession) return;
    const cleanName = setupName.trim();
    if (cleanName.length < 2) {
      setErrorMsg(isKm ? 'សូមបញ្ចូលឈ្មោះយ៉ាងតិច 2 តួអក្សរ។' : 'Enter at least 2 characters.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/complete-profile', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pendingSession.token}`,
        },
        body: JSON.stringify({
          displayName: cleanName,
          photoUrl: setupPhotoUrl.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        user?: AuthApiUser;
        transactions?: PendingSession['transactions'];
        orders?: PendingSession['orders'];
        messageKm?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok || !data.user) {
        setErrorMsg((isKm ? data.messageKm : data.messageEn) ?? (isKm ? 'រក្សាទុកប្រូហ្វាលមិនបានសម្រេច។' : 'Could not save profile.'));
        return;
      }
      await finishLogin({
        provider: pendingSession.provider,
        token: pendingSession.token,
        user: data.user,
        transactions: data.transactions ?? pendingSession.transactions,
        orders: data.orders ?? pendingSession.orders,
      });
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const switchTab = (next: AuthAccountKind) => {
    setTab(next);
    setErrorMsg(null);
    setInfoMsg(null);
    setShowPassword(false);
  };

  const inputClass =
    'min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/80 px-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#1D63ED] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/20 dark:border-[#30364B] dark:bg-[#171A26] dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-[#60A5FA] dark:focus:bg-[#1B2030]';

  const primaryBtnClass =
    'flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1D63ED] via-[#2563EB] to-[#D81B68] px-5 text-sm font-extrabold text-white shadow-[0_10px_24px_-10px_rgba(29,99,237,0.65)] transition-all hover:brightness-105 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D63ED] disabled:opacity-55';

  const headingText = setupMode
    ? isKm
      ? 'រៀបចំប្រូហ្វាលរបស់អ្នក'
      : 'Set Up Your Profile'
    : isKm
      ? 'សូមស្វាគមន៍មកកាន់ SakuraTopup'
      : 'Welcome Back';

  const subHeadingText = setupMode
    ? isKm
      ? 'ដាក់រូបតំណាង និងឈ្មោះមុនចូលទិញទំនិញ'
      : 'Choose your photo and display name before entering'
    : isKm
      ? 'ចូលដោយ Gmail, លេខទូរសព្ទ ឬ Telegram'
      : 'Sign in with Email, Phone Number, or Telegram';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/48 p-3.5 backdrop-blur-[5px] sm:p-4 dark:bg-black/68"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="auth-modal-card"
        className="relative my-auto w-full max-w-[440px] rounded-[26px] border border-[#E2E8F0] bg-white px-5 py-6 shadow-[0_26px_68px_-20px_rgba(15,23,42,0.3)] sm:px-7 sm:py-8 dark:border-[#2B3044] dark:bg-[#141722] dark:shadow-[0_26px_68px_-16px_rgba(0,0,0,0.75)]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-[#EFF6FF] hover:text-[#1D63ED] dark:text-zinc-500 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {/* Brand header */}
        <div className="text-center">
          <SakuraLogoMark size={42} className="brand-logo-glow mx-auto mb-3" />
          <h2
            id="auth-modal-title"
            className="font-display text-xl font-extrabold tracking-tight text-[#1D4ED8] sm:text-2xl dark:text-[#60A5FA]"
          >
            {headingText}
          </h2>
          <p className="mt-1 text-[12.5px] font-medium text-slate-500 dark:text-zinc-400">
            {subHeadingText}
          </p>
        </div>

        {/* ── SHARED PROFILE SETUP STEP ───────────────────────────────────── */}
        {setupMode && pendingSession ? (
          <form onSubmit={handleCompleteProfile} className="mt-5 space-y-4" data-testid="auth-profile-setup-form">
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#DBEAFE] bg-gradient-to-br from-[#EFF6FF]/90 via-white to-[#FFF0F6]/80 p-4 dark:border-[#29354F] dark:from-[#1A243A] dark:via-[#171A26] dark:to-[#291726]">
              <div className="relative">
                <SafeAvatar
                  src={setupPhotoUrl}
                  alt={setupName || 'Member'}
                  className="h-20 w-20 rounded-full object-cover ring-3 ring-white shadow-md dark:ring-[#262B3D]"
                  fallback={
                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#1D63ED] to-[#D81B68] text-white shadow-md">
                      <User className="h-9 w-9" />
                    </div>
                  }
                />
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={isKm ? 'ជ្រើសរូបថត' : 'Upload photo'}
                  className="absolute -right-1 -bottom-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-[#1D63ED] text-white shadow-sm transition-transform hover:scale-105 disabled:opacity-60"
                >
                  {uploadingAvatar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleAvatarFileChange}
                />
              </div>

              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer text-xs font-bold text-[#1D63ED] hover:underline dark:text-[#60A5FA]"
              >
                {uploadingAvatar
                  ? isKm
                    ? 'កំពុងបង្ហោះរូបភាព...'
                    : 'Uploading...'
                  : isKm
                    ? 'ដាក់រូបពីទូរសព្ទ / កុំព្យូទ័រ'
                    : 'Upload photo from device'}
              </button>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                {PROFILE_AVATAR_PRESETS.map((preset) => {
                  const active = setupPhotoUrl === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`setup-avatar-preset-${preset.id}`}
                      onClick={() => setSetupPhotoUrl(preset.url)}
                      className={`h-10 w-10 cursor-pointer overflow-hidden rounded-full border-2 bg-slate-100 transition-transform hover:scale-105 dark:bg-[#1E2334] ${
                        active
                          ? 'border-[#1D63ED] ring-2 ring-[#1D63ED]/30'
                          : 'border-slate-200 dark:border-white/20'
                      }`}
                      title={preset.label}
                    >
                      <img src={preset.url} alt={preset.label} className="h-full w-full object-cover" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="setup-display-name"
                className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-zinc-200"
              >
                {isKm ? 'ឈ្មោះបង្ហាញក្នុងហាង *' : 'Display Name *'}
              </label>
              <input
                id="setup-display-name"
                data-testid="setup-name-input"
                type="text"
                autoFocus
                maxLength={80}
                value={setupName}
                onChange={(e) => {
                  setSetupName(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder={isKm ? 'ឧ. Sokha Gamer' : 'e.g. Sokha Gamer'}
                className={inputClass}
              />
            </div>

            {errorMsg && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              data-testid="setup-save-btn"
              disabled={loading || uploadingAvatar}
              className={primaryBtnClass}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{isKm ? 'រក្សាទុក & ចូលហាង' : 'Save & Enter Store'}</span>
            </button>
          </form>
        ) : (
          <div className="mt-5">
            {/* 3-tab selector: Email / Phone / Telegram (No Google button) */}
            <div
              role="tablist"
              aria-label={isKm ? 'វិធីចូលគណនី' : 'Sign in methods'}
              className="mb-5 grid grid-cols-3 gap-1 rounded-2xl border border-[#E2E8F0] bg-[#F1F5F9] p-1 dark:border-[#262B3D] dark:bg-[#1B1F2E]"
            >
              {[
                { id: 'email' as const, labelKm: 'Gmail', labelEn: 'Email', Icon: Mail },
                { id: 'phone' as const, labelKm: 'ទូរសព្ទ', labelEn: 'Phone', Icon: Smartphone },
                { id: 'telegram' as const, labelKm: 'Telegram', labelEn: 'Telegram', Icon: TelegramLogoSvg },
              ].map(({ id, labelKm, labelEn, Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`auth-tab-${id}`}
                    onClick={() => switchTab(id)}
                    className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition-colors duration-100 ${
                      active
                        ? 'bg-white text-[#1D4ED8] ring-1 ring-[#1D63ED]/20 shadow-[0_2px_8px_-2px_rgba(29,99,237,0.28)] dark:bg-[#121622] dark:text-[#60A5FA] dark:ring-[#60A5FA]/30'
                        : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{isKm ? labelKm : labelEn}</span>
                  </button>
                );
              })}
            </div>

            {/* ── TAB 1: GMAIL / EMAIL + PASSWORD + FORGOT PASSWORD ─────────── */}
            {tab === 'email' && (
              <div className="space-y-4">
                {emailStep !== 'email' && (
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setInfoMsg(null);
                        if (emailStep === 'forgot_verify') setEmailStep('forgot_send');
                        else if (emailStep === 'forgot_send') setEmailStep('login');
                        else setEmailStep('email');
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#1D63ED] hover:underline dark:text-[#60A5FA]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{isKm ? 'ត្រឡប់ក្រោយ' : 'Back'}</span>
                    </button>
                    <span className="truncate max-w-[200px] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      {email}
                    </span>
                  </div>
                )}

                {emailStep === 'email' && (
                  <form onSubmit={handleCheckEmail} className="space-y-4">
                    <div>
                      <label htmlFor="auth-email-input" className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-zinc-200">
                        {isKm ? 'អាសយដ្ឋាន Gmail / Email *' : 'Email / Gmail Address *'}
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#1D63ED] dark:text-[#60A5FA]" />
                        <input
                          id="auth-email-input"
                          data-testid="auth-email-input"
                          type="email"
                          autoFocus
                          autoComplete="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setErrorMsg(null);
                          }}
                          placeholder="example@gmail.com"
                          className={`${inputClass} pl-10`}
                        />
                      </div>
                    </div>

                    {errorMsg && (
                      <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                        {errorMsg}
                      </p>
                    )}

                    <button type="submit" disabled={loading} data-testid="auth-email-continue-btn" className={primaryBtnClass}>
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{isKm ? 'បន្ត' : 'Continue'}</span>
                    </button>
                  </form>
                )}

                {emailStep === 'register' && (
                  <form onSubmit={handleEmailRegister} className="space-y-3.5">
                    {emailIsAdmin && (
                      <div
                        data-testid="auth-admin-recognized-card"
                        className="space-y-2.5 rounded-2xl border border-[#3B82F6]/60 bg-gradient-to-br from-[#EFF6FF] via-white to-[#FFF0F6] p-3.5 dark:border-[#3B82F6]/40 dark:from-[#12203A] dark:via-[#171A26] dark:to-[#281523]"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <VerifiedBadge tone="blue" className="h-4.5 w-4.5" title="Verified Owner" />
                          <OwnerBadge />
                          <span className="text-xs font-extrabold text-[#1E40AF] dark:text-sky-200">
                            {isKm ? 'គណនីម្ចាស់វេបសាយផ្លូវការ' : 'Official Owner Account'}
                          </span>
                        </div>
                        <p className="text-[11.5px] font-medium leading-relaxed text-[#1E3A8A] dark:text-sky-100/90">
                          {isKm
                            ? 'Gmail នេះត្រូវបានស្គាល់ជាម្ចាស់វេបសាយរួចហើយ។ ចុចប៊ូតុងខាងក្រោមដើម្បីផ្ទៀងផ្ទាត់ Owner ដោយ Google ភ្លាមៗ!'
                            : 'This email is already authorized as a store owner. Verify with Google below to access the Admin Panel.'}
                        </p>
                        {onAdminGoogleLogin && (
                          <button
                            type="button"
                            data-testid="auth-admin-google-btn"
                            disabled={adminGoogleLoading || loading}
                            onClick={async () => {
                              setAdminGoogleLoading(true);
                              setErrorMsg(null);
                              try {
                                await onAdminGoogleLogin();
                                onClose();
                              } catch {
                                setErrorMsg(
                                  isKm
                                    ? 'ការផ្ទៀងផ្ទាត់ Google ត្រូវបានបោះបង់ ឬមានបញ្ហា។ សូមសាកម្តងទៀត។'
                                    : 'Google verification was cancelled or failed. Please try again.',
                                );
                              } finally {
                                setAdminGoogleLoading(false);
                              }
                            }}
                            className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#3B82F6]/65 bg-white px-4 text-xs font-extrabold text-[#1E3A8A] shadow-sm transition-all hover:bg-[#EFF6FF] disabled:opacity-60 dark:border-[#3B82F6]/50 dark:bg-[#1E2334] dark:text-white dark:hover:bg-[#1E2D4A]"
                          >
                            {adminGoogleLoading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <GoogleLogoSvg className="h-4 w-4" />
                            )}
                            <span>{isKm ? 'ផ្ទៀងផ្ទាត់ Admin ដោយ Google' : 'Verify Admin with Google'}</span>
                          </button>
                        )}
                      </div>
                    )}

                    {!emailIsAdmin && infoMsg && (
                      <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2.5 text-xs font-semibold text-[#1E40AF] dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                        {infoMsg}
                      </div>
                    )}

                    <div>
                      <label htmlFor="auth-reg-pw" className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-zinc-200">
                        {isKm ? 'បង្កើតលេខសម្ងាត់ (យ៉ាងតិច 6 តួ) *' : 'Create Password (min 6 chars) *'}
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#D81B68] dark:text-[#FF85B8]" />
                        <input
                          id="auth-reg-pw"
                          data-testid="auth-reg-password"
                          type={showPassword ? 'text' : 'password'}
                          autoFocus
                          autoComplete="new-password"
                          value={emailPassword}
                          onChange={(e) => {
                            setEmailPassword(e.target.value);
                            setErrorMsg(null);
                          }}
                          placeholder={isKm ? 'បញ្ចូលលេខសម្ងាត់...' : 'Enter password'}
                          className={`${inputClass} pl-10 pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="auth-reg-pw2" className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-zinc-200">
                        {isKm ? 'បញ្ជាក់លេខសម្ងាត់ម្តងទៀត *' : 'Confirm Password *'}
                      </label>
                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#D81B68] dark:text-[#FF85B8]" />
                        <input
                          id="auth-reg-pw2"
                          data-testid="auth-reg-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={emailConfirmPassword}
                          onChange={(e) => {
                            setEmailConfirmPassword(e.target.value);
                            setErrorMsg(null);
                          }}
                          placeholder={isKm ? 'វាយលេខសម្ងាត់ដដែលម្តងទៀត...' : 'Re-enter password'}
                          className={`${inputClass} pl-10`}
                        />
                      </div>
                    </div>

                    {errorMsg && (
                      <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                        {errorMsg}
                      </p>
                    )}

                    <button type="submit" disabled={loading} data-testid="auth-email-register-btn" className={primaryBtnClass}>
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{isKm ? 'បង្កើតគណនី & រៀបចំប្រូហ្វាល' : 'Create Account'}</span>
                    </button>
                  </form>
                )}

                {emailStep === 'login' && (
                  <form onSubmit={handleEmailLogin} className="space-y-3.5">
                    {emailIsAdmin && (
                      <div
                        data-testid="auth-admin-recognized-card"
                        className="space-y-2.5 rounded-2xl border border-[#3B82F6]/60 bg-gradient-to-br from-[#EFF6FF] via-white to-[#FFF0F6] p-3.5 dark:border-[#3B82F6]/40 dark:from-[#12203A] dark:via-[#171A26] dark:to-[#281523]"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <VerifiedBadge tone="blue" className="h-4.5 w-4.5" title="Verified Owner" />
                          <OwnerBadge />
                          <span className="text-xs font-extrabold text-[#1E40AF] dark:text-sky-200">
                            {isKm ? 'គណនីម្ចាស់វេបសាយផ្លូវការ' : 'Official Owner Account'}
                          </span>
                        </div>
                        {onAdminGoogleLogin && (
                          <button
                            type="button"
                            data-testid="auth-admin-google-btn"
                            disabled={adminGoogleLoading || loading}
                            onClick={async () => {
                              setAdminGoogleLoading(true);
                              setErrorMsg(null);
                              try {
                                await onAdminGoogleLogin();
                                onClose();
                              } catch {
                                setErrorMsg(
                                  isKm
                                    ? 'ការផ្ទៀងផ្ទាត់ Google ត្រូវបានបោះបង់ ឬមានបញ្ហា។ សូមសាកម្តងទៀត។'
                                    : 'Google verification was cancelled or failed. Please try again.',
                                );
                              } finally {
                                setAdminGoogleLoading(false);
                              }
                            }}
                            className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#3B82F6]/65 bg-white px-4 text-xs font-extrabold text-[#1E3A8A] shadow-sm transition-all hover:bg-[#EFF6FF] disabled:opacity-60 dark:border-[#3B82F6]/50 dark:bg-[#1E2334] dark:text-white dark:hover:bg-[#1E2D4A]"
                          >
                            {adminGoogleLoading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <GoogleLogoSvg className="h-4 w-4" />
                            )}
                            <span>{isKm ? 'ផ្ទៀងផ្ទាត់ Admin ដោយ Google' : 'Verify Admin with Google'}</span>
                          </button>
                        )}
                      </div>
                    )}

                    {emailExists && infoMsg && !emailIsAdmin && (
                      <div
                        data-testid="auth-email-exists-notice"
                        className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2.5 text-xs font-semibold leading-relaxed text-[#1E40AF] dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200"
                      >
                        {infoMsg}
                      </div>
                    )}

                    <div>
                      <label htmlFor="auth-login-pw" className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-zinc-200">
                        {isKm ? 'លេខសម្ងាត់ *' : 'Password *'}
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#1D63ED] dark:text-[#60A5FA]" />
                        <input
                          id="auth-login-pw"
                          data-testid="auth-login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoFocus
                          autoComplete="current-password"
                          value={emailPassword}
                          onChange={(e) => {
                            setEmailPassword(e.target.value);
                            setErrorMsg(null);
                          }}
                          placeholder={isKm ? 'បញ្ចូលលេខសម្ងាត់របស់អ្នក...' : 'Enter your password'}
                          className={`${inputClass} pl-10 pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      <div className="mt-1.5 text-right">
                        <button
                          type="button"
                          data-testid="auth-forgot-password-btn"
                          onClick={() => {
                            setErrorMsg(null);
                            setInfoMsg(null);
                            setEmailStep('forgot_send');
                          }}
                          className="cursor-pointer text-xs font-bold text-[#1D63ED] hover:underline dark:text-[#60A5FA]"
                        >
                          {isKm ? 'ភ្លេចលេខសម្ងាត់?' : 'Forgot password?'}
                        </button>
                      </div>
                    </div>

                    {errorMsg && (
                      <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                        {errorMsg}
                      </p>
                    )}

                    <button type="submit" disabled={loading} data-testid="auth-email-login-btn" className={primaryBtnClass}>
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{isKm ? 'ចូលគណនី' : 'Login'}</span>
                    </button>
                  </form>
                )}

                {emailStep === 'forgot_send' && (
                  <form onSubmit={handleSendEmailReset} className="space-y-3.5">
                    <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] p-3 text-xs leading-relaxed text-[#1E3A8A] dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                      {isKm
                        ? `យើងនឹងផ្ញើលេខកូដសុវត្ថិភាព 6 ខ្ទង់ទៅកាន់ ${email} ដើម្បីបង្កើតលេខសម្ងាត់ថ្មី។`
                        : `We will send a 6-digit security code to ${email} to reset your password.`}
                    </div>

                    {!emailResetConfigured && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        {isKm
                          ? 'សម្គាល់៖ ប្រព័ន្ធផ្ញើអ៊ីមែលមិនទាន់បានកំណត់ RESEND_API_KEY នៅលើ Server ទេ។ សូមម្ចាស់វេបសាយបន្ថែមក្នុង Secrets ដើម្បីផ្ញើកូដទៅ Gmail បាន។'
                          : 'Note: RESEND_API_KEY is not configured in server Secrets yet for real email delivery.'}
                      </div>
                    )}

                    {errorMsg && (
                      <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                        {errorMsg}
                      </p>
                    )}

                    <button type="submit" disabled={loading} className={primaryBtnClass}>
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{isKm ? 'ផ្ញើកូដ 6 ខ្ទង់ទៅ Gmail' : 'Send 6-digit Reset Code'}</span>
                    </button>
                  </form>
                )}

                {emailStep === 'forgot_verify' && (
                  <form onSubmit={handleVerifyEmailReset} className="space-y-3.5">
                    {infoMsg && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                        {infoMsg}
                      </div>
                    )}

                    <div>
                      <label htmlFor="auth-reset-code" className="mb-1 block text-xs font-bold text-slate-700 dark:text-zinc-200">
                        {isKm ? 'កូដ 6 ខ្ទង់ពី Gmail *' : '6-digit Code *'}
                      </label>
                      <input
                        id="auth-reset-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={emailResetCode}
                        onChange={(e) => setEmailResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="••••••"
                        className={`${inputClass} text-center font-mono text-xl font-bold tracking-[0.45em]`}
                      />
                    </div>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={emailNewPassword}
                      onChange={(e) => setEmailNewPassword(e.target.value)}
                      placeholder={isKm ? 'លេខសម្ងាត់ថ្មី (យ៉ាងតិច 6 តួ)' : 'New password (min 6 chars)'}
                      className={inputClass}
                    />
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={emailNewConfirm}
                      onChange={(e) => setEmailNewConfirm(e.target.value)}
                      placeholder={isKm ? 'បញ្ជាក់លេខសម្ងាត់ថ្មីម្តងទៀត' : 'Confirm new password'}
                      className={inputClass}
                    />

                    {errorMsg && (
                      <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                        {errorMsg}
                      </p>
                    )}

                    <button type="submit" disabled={loading} className={primaryBtnClass}>
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{isKm ? 'ប្តូរលេខសម្ងាត់ & ចូលគណនី' : 'Reset Password & Sign In'}</span>
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        disabled={loading || resendCooldown > 0}
                        onClick={() => void handleSendEmailReset()}
                        className="cursor-pointer text-xs font-bold text-[#1D63ED] hover:underline disabled:opacity-50"
                      >
                        {resendCooldown > 0
                          ? isKm
                            ? `ផ្ញើកូដម្តងទៀត (${resendCooldown}s)`
                            : `Resend (${resendCooldown}s)`
                          : isKm
                            ? 'ផ្ញើកូដម្តងទៀត'
                            : 'Resend code'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* ── TAB 2: PHONE NUMBER (ALL NETWORKS + SMS / TELEGRAM OTP) ───── */}
            {tab === 'phone' && (
              <div className="space-y-4">
                {phoneStep === 'phone' ? (
                  <form onSubmit={handleSendPhoneOtp} className="space-y-3.5">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label htmlFor="auth-phone-input" className="text-xs font-bold text-slate-700 dark:text-zinc-200">
                          {isKm ? 'លេខទូរសព្ទកម្ពុជា (+855) *' : 'Cambodia Phone Number (+855) *'}
                        </label>
                        {liveCarrier.label && (
                          <span
                            data-testid="phone-carrier-badge"
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-extrabold text-white"
                            style={{ backgroundColor: liveCarrier.colorHex }}
                          >
                            {liveCarrier.label}
                          </span>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <div
                          data-testid="phone-cambodia-prefix"
                          className="inline-flex min-h-[46px] shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-extrabold text-slate-800 dark:border-[#30364B] dark:bg-[#171A26] dark:text-zinc-100"
                          title={isKm ? 'ព្រះរាជាណាចក្រកម្ពុជា (+855)' : 'Cambodia (+855)'}
                        >
                          <FlagCambodia className="h-4 w-6" />
                          <span className="font-mono tracking-tight">+855</span>
                        </div>
                        <input
                          id="auth-phone-input"
                          data-testid="auth-phone-input"
                          type="tel"
                          inputMode="tel"
                          autoFocus
                          value={phoneInput}
                          onChange={(e) => {
                            setPhoneInput(e.target.value);
                            setErrorMsg(null);
                          }}
                          placeholder="012 345 678"
                          className={`${inputClass} flex-1 font-mono`}
                        />
                      </div>
                      <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                        {isKm
                          ? 'អនុញ្ញាតតែលេខខ្មែរ៖ Smart, Cellcard, Metfone, Seatel'
                          : 'Cambodia numbers only: Smart, Cellcard, Metfone, Seatel'}
                      </p>
                    </div>

                    {/* Delivery channel selector */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneChannel('sms');
                          setErrorMsg(null);
                        }}
                        className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-colors ${
                          phoneChannel === 'sms'
                            ? 'border-[#1D63ED] bg-[#EFF6FF] text-[#1D4ED8] dark:border-[#3B82F6] dark:bg-[#16233D] dark:text-[#60A5FA]'
                            : 'border-slate-200 bg-white text-slate-600 dark:border-[#2C3246] dark:bg-[#171A26] dark:text-zinc-300'
                        }`}
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        <span>SMS</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneChannel('telegram');
                          setErrorMsg(null);
                        }}
                        className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-colors ${
                          phoneChannel === 'telegram'
                            ? 'border-[#1D63ED] bg-[#EFF6FF] text-[#1D4ED8] dark:border-[#3B82F6] dark:bg-[#16233D] dark:text-[#60A5FA]'
                            : 'border-slate-200 bg-white text-slate-600 dark:border-[#2C3246] dark:bg-[#171A26] dark:text-zinc-300'
                        }`}
                      >
                        <TelegramLogoSvg className="h-3.5 w-3.5" />
                        <span>Telegram Bot</span>
                      </button>
                    </div>

                    {phoneChannel === 'sms' && phoneSmsConfigured === false && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11.5px] leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        {isKm
                          ? 'ប្រព័ន្ធ SMS មិនទាន់ភ្ជាប់ TWILIO/SMS_GATEWAY ទេ។ អ្នកអាចជ្រើសទទួលកូដតាម Telegram Bot ខាងលើបានភ្លាមៗ!'
                          : 'SMS gateway keys are not set yet. Switch to Telegram Bot above to receive OTP instantly!'}
                      </div>
                    )}

                    {phoneChannel === 'telegram' && (
                      <div>
                        <label htmlFor="phone-tg-user" className="mb-1 block text-xs font-bold text-slate-700 dark:text-zinc-200">
                          {isKm ? 'Telegram @username ដើម្បីទទួលកូដ *' : 'Telegram @username for OTP *'}
                        </label>
                        <input
                          id="phone-tg-user"
                          type="text"
                          value={phoneTgUsername}
                          onChange={(e) => {
                            setPhoneTgUsername(e.target.value);
                            setErrorMsg(null);
                          }}
                          placeholder="@your_username"
                          className={`${inputClass} font-mono`}
                        />
                        {!phoneTgBotConfigured && (
                          <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                            {isKm
                              ? 'សម្គាល់៖ TELEGRAM_BOT_TOKEN មិនទាន់បានកំណត់នៅលើ Server ទេ។'
                              : 'Note: TELEGRAM_BOT_TOKEN is not configured yet.'}
                          </p>
                        )}
                      </div>
                    )}

                    {phoneNeedsBotStart && botStartUrl && (
                      <a
                        href={botStartUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-3 text-xs font-bold text-white hover:brightness-105"
                      >
                        <TelegramLogoSvg className="h-4 w-4" />
                        <span>
                          {isKm ? `បើក Bot @${activeBotUsername} & ចុច Start` : `Open @${activeBotUsername} & tap Start`}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}

                    {errorMsg && (
                      <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                        {errorMsg}
                      </p>
                    )}

                    <button type="submit" disabled={loading} data-testid="auth-phone-send-btn" className={primaryBtnClass}>
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{isKm ? 'ផ្ញើកូដ OTP 6 ខ្ទង់' : 'Send 6-digit OTP'}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyPhoneOtp} className="space-y-3.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPhoneStep('phone');
                        setErrorMsg(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#1D63ED] hover:underline dark:text-[#60A5FA]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{phonePretty || phoneInput} {phoneCarrierLabel ? `· ${phoneCarrierLabel}` : ''}</span>
                    </button>

                    {infoMsg && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                        {infoMsg}
                      </div>
                    )}

                    <div>
                      <label htmlFor="phone-otp-code" className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-zinc-200">
                        {isKm ? 'កូដផ្ទៀងផ្ទាត់ 6 ខ្ទង់ *' : '6-digit verification code *'}
                      </label>
                      <input
                        id="phone-otp-code"
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        maxLength={6}
                        value={phoneOtp}
                        onChange={(e) => {
                          setPhoneOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                          setErrorMsg(null);
                        }}
                        placeholder="••••••"
                        className={`${inputClass} min-h-[52px] text-center font-mono text-2xl font-bold tracking-[0.45em]`}
                      />
                    </div>

                    {errorMsg && (
                      <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                        {errorMsg}
                      </p>
                    )}

                    <button type="submit" disabled={loading || phoneOtp.length !== 6} className={primaryBtnClass}>
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                      <span>{isKm ? 'ផ្ទៀងផ្ទាត់ & ចូលគណនី' : 'Verify & Sign In'}</span>
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        disabled={loading || resendCooldown > 0}
                        onClick={() => void handleSendPhoneOtp()}
                        className="cursor-pointer text-xs font-bold text-[#1D63ED] hover:underline disabled:opacity-50"
                      >
                        {resendCooldown > 0
                          ? isKm
                            ? `ផ្ញើកូដម្តងទៀត (${resendCooldown}s)`
                            : `Resend (${resendCooldown}s)`
                          : isKm
                            ? 'ផ្ញើកូដ OTP ម្តងទៀត'
                            : 'Resend OTP'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* ── TAB 3: TELEGRAM @USERNAME + PASSWORD + BOT OTP ────────────── */}
            {tab === 'telegram' && (
              <div className="space-y-4">
                {tgStep === 'username' && (
                  <form onSubmit={handleCheckTgUsername} className="space-y-4">
                    <div>
                      <label htmlFor="tg-handle" className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-zinc-200">
                        {isKm ? 'Telegram Username (@username)' : 'Telegram Username'}
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2">
                          <TelegramLogoSvg className="h-4.5 w-4.5" />
                        </span>
                        <input
                          id="tg-handle"
                          type="text"
                          value={handle}
                          onChange={(e) => {
                            setHandle(e.target.value);
                            setErrorMsg(null);
                          }}
                          placeholder="@your_username"
                          autoComplete="username"
                          className={`${inputClass} pl-10 font-mono`}
                        />
                      </div>
                    </div>

                    {errorMsg && (
                      <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                        {errorMsg}
                      </p>
                    )}

                    <button type="submit" disabled={loading} data-testid="auth-continue-btn" className={primaryBtnClass}>
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{isKm ? 'ចូលតាម Telegram' : 'Continue with Telegram'}</span>
                    </button>
                  </form>
                )}

                {tgStep === 'password' && checkedAccount && (
                  <form onSubmit={handleSendTgOtp} className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setTgStep('username');
                          setErrorMsg(null);
                          setInfoMsg(null);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#1D63ED] hover:underline dark:text-[#60A5FA]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>{isKm ? 'ត្រឡប់ក្រោយ' : 'Back'}</span>
                      </button>
                      <span className="text-[11px] font-semibold text-slate-400">2/3</span>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-sky-200 bg-sky-50/75 p-3 dark:border-sky-500/30 dark:bg-sky-500/10">
                      <SafeAvatar
                        src={checkedAccount.avatarUrl}
                        telegramHandle={checkedAccount.username}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white"
                        fallback={<TelegramLogoSvg className="h-9 w-9 shrink-0" />}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                          <span className="truncate">{checkedAccount.displayName}</span>
                          {checkedAccount.verifiedPublic && (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          )}
                        </div>
                        <div className="font-mono text-xs text-sky-700 dark:text-sky-300">
                          {checkedAccount.username} · {isTgRegister ? (isKm ? 'គណនីថ្មី' : 'New') : (isKm ? 'គណនីចាស់' : 'Existing')}
                        </div>
                      </div>
                    </div>

                    {!checkedAccount.botConfigured && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        {isKm
                          ? 'TELEGRAM_BOT_TOKEN មិនទាន់បានកំណត់នៅលើ Server ទេ។'
                          : 'TELEGRAM_BOT_TOKEN is not configured yet.'}
                      </div>
                    )}

                    {needsBotStart && (
                      <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                        <div className="font-bold">
                          {isKm ? 'បើក Bot ហើយចុច Start ដើម្បីទទួលកូដ OTP' : 'Open the Bot and tap Start for OTP'}
                        </div>
                        {botStartUrl && (
                          <a
                            href={botStartUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-[#229ED9] px-3 text-xs font-bold text-white"
                          >
                            <TelegramLogoSvg className="h-4 w-4" />
                            <span>{isKm ? `បើក @${activeBotUsername} & ចុច Start` : `Open @${activeBotUsername}`}</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={checkingBot}
                          onClick={() => void recheckBotLink(false)}
                          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 text-[11px] font-semibold text-sky-700 hover:underline dark:text-sky-300"
                        >
                          <RefreshCw className={`h-3 w-3 ${checkingBot ? 'animate-spin' : ''}`} />
                          <span>{isKm ? 'ពិនិត្យម្តងទៀត' : 'Check again'}</span>
                        </button>
                      </div>
                    )}

                    {infoMsg && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                        {infoMsg}
                      </div>
                    )}

                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#D81B68]" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={tgPassword}
                        onChange={(e) => setTgPassword(e.target.value)}
                        placeholder={isTgRegister ? (isKm ? 'បង្កើតលេខសម្ងាត់ (យ៉ាងតិច 6 តួ)' : 'Create password') : (isKm ? 'លេខសម្ងាត់' : 'Password')}
                        className={`${inputClass} pl-10 pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-slate-400"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>

                    {isTgRegister && (
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={tgConfirmPassword}
                        onChange={(e) => setTgConfirmPassword(e.target.value)}
                        placeholder={isKm ? 'បញ្ជាក់លេខសម្ងាត់ម្តងទៀត' : 'Confirm password'}
                        className={inputClass}
                      />
                    )}

                    {errorMsg && (
                      <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                        {errorMsg}
                      </p>
                    )}

                    <button type="submit" disabled={loading} className={primaryBtnClass}>
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                      <span>{isKm ? 'ផ្ញើកូដទៅ Telegram' : 'Send OTP to Telegram'}</span>
                    </button>
                  </form>
                )}

                {tgStep === 'otp' && checkedAccount && (
                  <form onSubmit={handleVerifyTgOtp} className="space-y-3.5">
                    <button
                      type="button"
                      onClick={() => {
                        setTgStep('password');
                        setErrorMsg(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#1D63ED] hover:underline dark:text-[#60A5FA]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{isKm ? 'ត្រឡប់ក្រោយ' : 'Back'}</span>
                    </button>

                    {infoMsg && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                        {infoMsg}
                      </div>
                    )}

                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      maxLength={6}
                      value={tgOtp}
                      onChange={(e) => setTgOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className={`${inputClass} min-h-[52px] text-center font-mono text-2xl font-bold tracking-[0.45em]`}
                    />

                    {errorMsg && (
                      <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                        {errorMsg}
                      </p>
                    )}

                    <button type="submit" disabled={loading || tgOtp.length !== 6} className={primaryBtnClass}>
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                      <span>{isKm ? 'ផ្ទៀងផ្ទាត់ & ចូលគណនី' : 'Verify & Sign In'}</span>
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        disabled={loading || resendCooldown > 0}
                        onClick={() => void handleSendTgOtp()}
                        className="cursor-pointer text-xs font-bold text-[#1D63ED] hover:underline disabled:opacity-50"
                      >
                        {resendCooldown > 0
                          ? isKm
                            ? `ផ្ញើកូដម្តងទៀត (${resendCooldown}s)`
                            : `Resend (${resendCooldown}s)`
                          : isKm
                            ? 'ផ្ញើកូដ OTP ម្តងទៀត'
                            : 'Resend OTP'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                {isKm
                  ? 'ទិន្នន័យគណនី និងកាបូបត្រូវបានការពារដោយសុវត្ថិភាពខ្ពស់'
                  : 'Your account & wallet are safely encrypted and protected'}
              </span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
