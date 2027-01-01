import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Eye,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { computeBadgeDocId, normalizeBadgeIdentifier } from '../utils/authHelpers';
import {
  AdminCrownBadge,
  FlagCambodia,
  OwnerBadge,
  TelegramLogoSvg,
  VerifiedBadge,
} from './BrandLogo';
import { SafeAvatar } from './SafeAvatar';

export interface AdminMemberRecord {
  key: string;
  uid: string;
  provider: 'email' | 'phone' | 'telegram';
  displayName: string;
  handle: string;
  photoUrl: string;
  carrier: string;
  walletBalanceUsd: number;
  verifiedRole: 'admin' | 'verified' | null;
  isAdminEmail: boolean;
  ordersCount: number;
  createdAtIso: string;
  updatedAtIso: string;
}

interface AdminStatsPayload {
  onlineNow: number;
  todayVisitors: number;
  totalVisits: number;
  totalMembers: number;
  verifiedCount: number;
  adminBadgeCount: number;
  persistentDiskConfigured?: boolean;
}

interface AdminMembersTabProps {
  isKm: boolean;
  adminEmail: string;
  adminWalletBalanceUsd?: number;
  onAdminSetOwnWallet?: (amountUsd: number, mode: 'add' | 'set') => Promise<number>;
  onToast?: (msg: string) => void;
}

const TEST_PRESETS = [100, 500, 1000, 5000, 10000] as const;

export const AdminMembersTab: React.FC<AdminMembersTabProps> = ({
  isKm,
  adminEmail,
  adminWalletBalanceUsd = 0,
  onAdminSetOwnWallet,
  onToast,
}) => {
  const [stats, setStats] = useState<AdminStatsPayload | null>(null);
  const [members, setMembers] = useState<AdminMemberRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Account verification form
  const [verifyTarget, setVerifyTarget] = useState('');
  const [verifying, setVerifying] = useState(false);

  // Test wallet balance form (up to $10,000)
  const [creditScope, setCreditScope] = useState<'own_admin' | 'member'>('own_admin');
  const [creditTarget, setCreditTarget] = useState('');
  const [creditMode, setCreditMode] = useState<'set' | 'add'>('set');
  const [creditAmount, setCreditAmount] = useState('10000');
  const [crediting, setCrediting] = useState(false);

  const getAuthHeaders = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error(isKm ? 'សូមផ្ទៀងផ្ទាត់ Admin ម្តងទៀត។' : 'Please re-authenticate as Admin.');
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  }, [isKm]);

  const loadAll = useCallback(
    async (queryOverride?: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const headers = await getAuthHeaders();
        const q = (queryOverride ?? searchQuery).trim();
        const [statsRes, membersRes] = await Promise.all([
          fetch('/api/admin/stats', { headers }),
          fetch(`/api/admin/members${q ? `?q=${encodeURIComponent(q)}` : ''}`, { headers }),
        ]);
        const statsData = (await statsRes.json()) as { ok?: boolean; error?: string } & Partial<AdminStatsPayload>;
        const membersData = (await membersRes.json()) as {
          ok?: boolean;
          error?: string;
          members?: AdminMemberRecord[];
        };
        if (!statsRes.ok || !statsData.ok) {
          throw new Error(statsData.error || 'Could not load stats');
        }
        if (!membersRes.ok || !membersData.ok) {
          throw new Error(membersData.error || 'Could not load members');
        }
        setStats({
          onlineNow: Number(statsData.onlineNow ?? 0),
          todayVisitors: Number(statsData.todayVisitors ?? 0),
          totalVisits: Number(statsData.totalVisits ?? 0),
          totalMembers: Number(statsData.totalMembers ?? 0),
          verifiedCount: Number(statsData.verifiedCount ?? 0),
          adminBadgeCount: Number(statsData.adminBadgeCount ?? 0),
          persistentDiskConfigured: statsData.persistentDiskConfigured !== false,
        });
        setMembers(Array.isArray(membersData.members) ? membersData.members : []);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        setLoading(false);
      }
    },
    [getAuthHeaders, searchQuery],
  );

  useEffect(() => {
    void loadAll('');
    const timer = window.setInterval(() => {
      void loadAll();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [loadAll]);

  const handleAssignRole = async (target: string, role: 'admin' | 'verified' | null) => {
    const clean = target.trim();
    if (!clean) {
      setErrorMsg(
        isKm
          ? 'សូមបញ្ចូលឈ្មោះ Gmail លេខទូរសព្ទ ឬ @username។'
          : 'Please enter a name, email, phone, or @username.',
      );
      return;
    }
    setVerifying(true);
    setErrorMsg(null);
    const persistCloudBadge = async (identifiers: string[], nextRole: 'admin' | 'verified' | null) => {
      const seen = new Set<string>();
      for (const raw of identifiers) {
        const docId = await computeBadgeDocId(raw);
        if (!docId || seen.has(docId)) continue;
        seen.add(docId);
        const ref = doc(db, 'verifiedBadges', docId);
        if (nextRole) {
          await setDoc(ref, { id: docId, role: nextRole, updatedAt: serverTimestamp() });
        } else {
          await deleteDoc(ref);
        }
      }
    };

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/members/verify', {
        method: 'POST',
        headers,
        body: JSON.stringify({ target: clean, role }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        member?: AdminMemberRecord;
      };
      const isDirectHandle =
        (clean.includes('@') && clean.includes('.')) ||
        clean.startsWith('@') ||
        /^\+?\d{7,15}$/.test(clean.replace(/[\s-]/g, '')) ||
        clean.startsWith('email:') ||
        clean.startsWith('phone:') ||
        clean.startsWith('tg:');

      if (!res.ok || !data.ok || !data.member) {
        // Still allow permanently verifying Google-only users in Firestore when an exact email/phone/@handle is entered
        if (res.status === 404 && isDirectHandle && auth.currentUser) {
          await persistCloudBadge([clean], role);
          setVerifyTarget('');
          const normalized = normalizeBadgeIdentifier(clean);
          onToast?.(
            isKm
              ? `បានរក្សាទុកសញ្ញាផ្ទៀងផ្ទាត់អចិន្ត្រៃយ៍លើ Cloud សម្រាប់ ${normalized} រួចរាល់!`
              : `Saved permanent Cloud badge for ${normalized}!`,
          );
          return;
        }
        setErrorMsg(data.error || 'Could not update verification badge.');
        return;
      }

      // Mirror permanently into Firestore so badges survive Render restarts forever
      try {
        await persistCloudBadge([clean, data.member.handle, data.member.key], role);
      } catch (cloudErr) {
        console.warn('Could not mirror badge to Firestore:', cloudErr);
      }

      setMembers((prev) => {
        const exists = prev.some((m) => m.key === data.member!.key);
        if (!exists) return [data.member!, ...prev];
        return prev.map((m) => (m.key === data.member!.key ? data.member! : m));
      });
      setVerifyTarget('');
      const roleLabel =
        role === 'admin'
          ? isKm
            ? 'សញ្ញា Admin (មកុដ)'
            : 'Admin Crown Badge'
          : role === 'verified'
            ? isKm
              ? 'សញ្ញា Verified (ខៀវ)'
              : 'Verified Blue Badge'
            : isKm
              ? 'ដកសញ្ញាផ្ទៀងផ្ទាត់'
              : 'Removed badge';
      onToast?.(
        isKm
          ? `បានកំណត់ ${roleLabel} ជូន ${data.member.displayName} រួចរាល់!`
          : `Updated ${data.member.displayName}: ${roleLabel}`,
      );
      void loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setVerifying(false);
    }
  };

  const handleTestCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(creditAmount);
    if (!Number.isFinite(num) || num < 0 || num > 10000 || (creditMode === 'add' && num <= 0)) {
      setErrorMsg(
        isKm
          ? 'សូមបញ្ចូលចំនួនទឹកប្រាក់តេស្តចន្លោះ $0 ដល់ $10,000 ប៉ុណ្ណោះ។'
          : 'Enter a valid test amount between $0 and $10,000.',
      );
      return;
    }

    setCrediting(true);
    setErrorMsg(null);
    try {
      if (creditScope === 'own_admin') {
        if (!onAdminSetOwnWallet) {
          throw new Error(isKm ? 'មិនអាចកែប្រែកាបូប Admin បានទេ។' : 'Admin wallet handler unavailable.');
        }
        const nextBal = await onAdminSetOwnWallet(num, creditMode);
        onToast?.(
          isKm
            ? `បានកំណត់ប្រាក់តេស្តកាបូប Admin ទៅ $${nextBal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}!`
            : `Admin test wallet updated to $${nextBal.toFixed(2)}!`,
        );
        return;
      }

      const cleanTarget = creditTarget.trim();
      if (!cleanTarget) {
        setErrorMsg(
          isKm
            ? 'សូមជ្រើសសមាជិក ឬបញ្ចូលឈ្មោះ Gmail / លេខទូរសព្ទ / @username។'
            : 'Select a member or enter their name/email/phone/@username.',
        );
        return;
      }
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/members/test-credit', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          target: cleanTarget,
          amountUsd: num,
          mode: creditMode,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        member?: AdminMemberRecord;
        walletBalanceUsd?: number;
      };
      if (!res.ok || !data.ok || !data.member) {
        setErrorMsg(data.error || 'Could not update test wallet.');
        return;
      }
      setMembers((prev) => prev.map((m) => (m.key === data.member!.key ? data.member! : m)));
      onToast?.(
        isKm
          ? `បានកំណត់ប្រាក់តេស្ត $${Number(data.walletBalanceUsd ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ជូន ${data.member.displayName}!`
          : `Updated ${data.member.displayName}'s test wallet to $${Number(data.walletBalanceUsd ?? 0).toFixed(2)}!`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Test credit failed');
    } finally {
      setCrediting(false);
    }
  };

  const renderProviderChip = (m: AdminMemberRecord) => {
    if (m.provider === 'phone') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
          <FlagCambodia className="h-3 w-4" />
          <span>{m.carrier || 'Cambodia'}</span>
        </span>
      );
    }
    if (m.provider === 'telegram') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
          <TelegramLogoSvg className="h-3 w-3" />
          <span>Telegram</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
        <Mail className="h-3 w-3" />
        <span>Gmail</span>
      </span>
    );
  };

  return (
    <div className="mt-6 space-y-5" data-testid="admin-members-tab">
      {/* 1. Live Website Visitor Stats */}
      <div className="rounded-[26px] border border-[#E2E8F0] bg-white p-4 shadow-[0_12px_30px_-20px_rgba(15,23,42,0.16)] sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1D63ED] to-[#0EA5E9] text-white shadow-sm">
              <Activity className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-extrabold text-[#0F172A] sm:text-base">
                {isKm ? 'ស្ថិតិអ្នកចូលទស្សនាវេបសាយ (Live)' : 'Live Website Visitor Stats'}
              </h2>
              <p className="text-[11px] font-medium text-slate-500">
                {isKm ? 'ទិន្នន័យពិតពី Server — ធ្វើបច្ចុប្បន្នភាពរៀងរាល់ 30 វិនាទី' : 'Real server stats · refreshes every 30s'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll()}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isKm ? 'ផ្ទុកឡើងវិញ' : 'Refresh'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{isKm ? 'កំពុងអនឡាញ' : 'Online Now'}</span>
            </div>
            <div className="mt-1 font-display text-2xl font-black text-emerald-900 tabular-nums" data-testid="stat-online-now">
              {stats ? stats.onlineNow : '—'}
            </div>
          </div>

          <div className="rounded-2xl border border-sky-200 bg-sky-50/75 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-700">
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span>{isKm ? 'អ្នកចូលថ្ងៃនេះ' : 'Today Visitors'}</span>
            </div>
            <div className="mt-1 font-display text-2xl font-black text-sky-900 tabular-nums" data-testid="stat-today-visitors">
              {stats ? stats.todayVisitors : '—'}
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/75 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-700">
              <Activity className="h-3.5 w-3.5 shrink-0" />
              <span>{isKm ? 'ចូលមើលសរុប' : 'Total Visits'}</span>
            </div>
            <div className="mt-1 font-display text-2xl font-black text-indigo-900 tabular-nums" data-testid="stat-total-visits">
              {stats ? stats.totalVisits : '—'}
            </div>
          </div>

          <div className="rounded-2xl border border-pink-200 bg-pink-50/75 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-pink-700">
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span>{isKm ? 'សមាជិកចុះឈ្មោះ' : 'Members'}</span>
            </div>
            <div className="mt-1 font-display text-2xl font-black text-pink-900 tabular-nums" data-testid="stat-total-members">
              {stats ? stats.totalMembers : '—'}
            </div>
          </div>

          <div className="col-span-2 rounded-2xl border border-violet-200 bg-violet-50/75 p-3 sm:col-span-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-violet-800">
              <AdminCrownBadge className="h-3.5 w-3.5" />
              <span>{isKm ? 'បានផ្ទៀងផ្ទាត់' : 'Verified / Admin'}</span>
            </div>
            <div className="mt-1 font-display text-2xl font-black text-violet-900 tabular-nums">
              {stats ? stats.verifiedCount : '—'}
            </div>
          </div>
        </div>
      </div>

      {stats?.persistentDiskConfigured === false && (
        <div
          data-testid="persistent-disk-warning"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-extrabold">
              {isKm
                ? 'សំខាន់សម្រាប់ Server Render៖ មិនទាន់បានភ្ជាប់ Persistent Disk ទេ'
                : 'Render Storage Notice: No Persistent Disk configured'}
            </p>
            <p className="mt-0.5 font-medium text-amber-900/90">
              {isKm
                ? 'សញ្ញា Verified / Admin ឥឡូវត្រូវបានរក្សាទុកអចិន្ត្រៃយ៍លើ Cloud (Firestore) ហើយ! ប៉ុន្តែសម្រាប់កាបូបលុយសមាជិក Email/ទូរសព្ទ/Telegram សូមភ្ជាប់ Render Persistent Disk (/var/data) និងដាក់ env: PERSISTENT_DATA_DIR=/var/data + SESSION_SECRET ដើម្បីកុំឱ្យទឹកប្រាក់ត្រឡប់ទៅដើមពេល Server Restart។'
                : 'Verified / Admin badges are now permanently stored in Firestore. For Email/Phone/Telegram wallets to survive restarts, mount a Persistent Disk (/var/data) and set PERSISTENT_DATA_DIR=/var/data and SESSION_SECRET.'}
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer rounded-lg p-1 hover:bg-red-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 2. Side-by-side: Account Verification & Test Wallet up to $10,000 */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Account Verification Card */}
        <div className="rounded-[26px] border border-[#E2E8F0] bg-white p-4 shadow-[0_12px_30px_-20px_rgba(15,23,42,0.16)] sm:p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#E11D48] text-white shadow-sm">
              <BadgeCheck className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-extrabold text-[#0F172A] sm:text-base">
                {isKm ? 'ផ្ទៀងផ្ទាត់គណនី & សញ្ញា Admin' : 'Verify Account & Admin Badges'}
              </h3>
              <p className="text-[11px] font-medium text-slate-500">
                {isKm
                  ? 'ដាក់ឈ្មោះ ឬ Gmail ដើម្បីផ្តល់សញ្ញាផ្លូវការពិតៗ (គ្មាន Emoji)'
                  : 'Enter a name or handle to assign real vector badges'}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <input
              type="text"
              data-testid="admin-verify-input"
              value={verifyTarget}
              onChange={(e) => setVerifyTarget(e.target.value)}
              placeholder={isKm ? 'ឈ្មោះ, Gmail, លេខទូរសព្ទ ឬ @username' : 'Name, email, phone, or @username'}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#1D63ED] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/20"
            />

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                disabled={verifying}
                data-testid="admin-grant-verified-btn"
                onClick={() => void handleAssignRole(verifyTarget, 'verified')}
                className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 text-xs font-extrabold text-sky-800 transition-colors hover:bg-sky-100 disabled:opacity-60"
              >
                <VerifiedBadge tone="blue" className="h-4 w-4" />
                <span>{isKm ? 'ផ្ទៀងផ្ទាត់' : 'Verified'}</span>
              </button>

              <button
                type="button"
                disabled={verifying}
                data-testid="admin-grant-admin-btn"
                onClick={() => void handleAssignRole(verifyTarget, 'admin')}
                className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-gradient-to-r from-sky-50 via-violet-50 to-pink-50 px-3 text-xs font-extrabold text-violet-900 transition-colors hover:from-sky-100 hover:via-violet-100 hover:to-pink-100 disabled:opacity-60"
              >
                <AdminCrownBadge className="h-4 w-4" />
                <span>{isKm ? 'Admin មកុដ' : 'Admin Crown'}</span>
              </button>

              <button
                type="button"
                disabled={verifying}
                onClick={() => void handleAssignRole(verifyTarget, null)}
                className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
              >
                <X className="h-3.5 w-3.5" />
                <span>{isKm ? 'ដកសញ្ញា' : 'Remove'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600">
              <OwnerBadge />
              <span>= {isKm ? 'ម្ចាស់វេបសាយ (ខៀវ)' : 'Owner'}</span>
              <span className="mx-1 text-slate-300">|</span>
              <span className="inline-flex items-center gap-1 font-bold text-violet-800">
                <AdminCrownBadge className="h-3.5 w-3.5" />
                <span>{isKm ? 'Admin (មកុដ)' : 'Admin'}</span>
              </span>
              <span className="mx-1 text-slate-300">|</span>
              <span className="inline-flex items-center gap-1 font-bold text-sky-700">
                <VerifiedBadge tone="blue" className="h-3.5 w-3.5" />
                <span>Verified</span>
              </span>
            </div>
          </div>
        </div>

        {/* Admin Test Wallet Balance Card (up to $10,000) */}
        <form
          onSubmit={handleTestCredit}
          className="rounded-[26px] border border-[#E2E8F0] bg-white p-4 shadow-[0_12px_30px_-20px_rgba(15,23,42,0.16)] sm:p-5"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1D63ED] to-[#D81B68] text-white shadow-sm">
              <Wallet className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-extrabold text-[#0F172A] sm:text-base">
                {isKm ? 'លុយតេស្តកាបូប (រហូតដល់ $10,000)' : 'Test Wallet Balance (up to $10,000)'}
              </h3>
              <p className="text-[11px] font-medium text-slate-500">
                {isKm ? 'សម្រាប់តែ Admin តេស្តប្រព័ន្ធទិញទំនិញប៉ុណ្ណោះ' : 'Strictly for Admin store testing'}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {/* Target switch */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setCreditScope('own_admin')}
                className={`min-h-[36px] cursor-pointer rounded-lg text-xs font-extrabold transition-colors ${
                  creditScope === 'own_admin'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isKm ? 'កាបូប Admin ខ្ញុំ' : 'My Admin Wallet'}
              </button>
              <button
                type="button"
                onClick={() => setCreditScope('member')}
                className={`min-h-[36px] cursor-pointer rounded-lg text-xs font-extrabold transition-colors ${
                  creditScope === 'member'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isKm ? 'កាបូបសមាជិក' : 'Member Wallet'}
              </button>
            </div>

            {creditScope === 'own_admin' ? (
              <div className="flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2 text-xs">
                <span className="truncate font-semibold text-blue-800">{adminEmail}</span>
                <span className="shrink-0 font-display text-sm font-black text-blue-950 tabular-nums">
                  ${adminWalletBalanceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            ) : (
              <input
                type="text"
                data-testid="admin-credit-target"
                value={creditTarget}
                onChange={(e) => setCreditTarget(e.target.value)}
                placeholder={isKm ? 'ឈ្មោះ, Gmail, លេខទូរសព្ទ ឬ @username' : 'Name, email, phone, or @username'}
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#1D63ED] focus:bg-white focus:outline-none"
              />
            )}

            {/* Quick presets up to $10,000 */}
            <div className="grid grid-cols-5 gap-1.5">
              {TEST_PRESETS.map((amt) => {
                const active = Number(creditAmount) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    data-testid={`admin-test-preset-${amt}`}
                    onClick={() => setCreditAmount(String(amt))}
                    className={`min-h-[34px] cursor-pointer rounded-lg border text-[11px] font-extrabold tabular-nums transition-colors ${
                      active
                        ? 'border-[#1D63ED] bg-[#1D63ED] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    ${amt >= 1000 ? `${amt / 1000}K` : amt}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-black text-slate-400">
                  $
                </span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step="0.01"
                  data-testid="admin-test-amount-input"
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-7 pr-3 font-display text-sm font-black text-slate-900 tabular-nums focus:border-[#1D63ED] focus:bg-white focus:outline-none"
                />
              </div>

              <select
                value={creditMode}
                onChange={(e) => setCreditMode(e.target.value === 'add' ? 'add' : 'set')}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-extrabold text-slate-800 focus:border-[#1D63ED] focus:outline-none"
              >
                <option value="set">{isKm ? 'កំណត់ =' : 'Set ='}</option>
                <option value="add">{isKm ? 'បន្ថែម +' : 'Add +'}</option>
              </select>

              <button
                type="submit"
                disabled={crediting}
                data-testid="admin-apply-test-credit-btn"
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1D63ED] to-[#D81B68] px-4 text-xs font-extrabold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-60"
              >
                {crediting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                <span>{isKm ? 'អនុវត្ត' : 'Apply'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* 3. Registered Members List */}
      <div className="rounded-[26px] border border-[#E2E8F0] bg-white p-4 shadow-[0_12px_30px_-20px_rgba(15,23,42,0.16)] sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-[#1D63ED]" />
            <h3 className="font-display text-sm font-extrabold text-[#0F172A] sm:text-base">
              {isKm ? `បញ្ជីសមាជិកទាំងអស់ (${members.length})` : `Registered Members (${members.length})`}
            </h3>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadAll(searchQuery);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isKm ? 'ស្វែងរកឈ្មោះ / Gmail / លេខ...' : 'Search name / email / phone...'}
                className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:border-[#1D63ED] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="min-h-[38px] cursor-pointer rounded-xl bg-[#1D63ED] px-3.5 text-xs font-bold text-white hover:brightness-105"
            >
              {isKm ? 'រក' : 'Go'}
            </button>
          </form>
        </div>

        {members.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs font-semibold text-slate-500">
            {loading
              ? isKm
                ? 'កំពុងទាញយកបញ្ជីសមាជិក...'
                : 'Loading members...'
              : isKm
                ? 'មិនទាន់មានសមាជិកត្រូវនឹងការស្វែងរកទេ។'
                : 'No matching members found yet.'}
          </div>
        ) : (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {members.map((m) => (
              <div
                key={m.key}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-slate-50/50 p-3.5 transition-colors hover:border-blue-200 hover:bg-white"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <SafeAvatar
                    src={m.photoUrl}
                    telegramHandle={m.provider === 'telegram' ? m.handle : null}
                    alt={m.displayName}
                    className={`h-10 w-10 shrink-0 rounded-full object-cover ${
                      m.isAdminEmail
                        ? 'ring-2 ring-blue-500'
                        : m.verifiedRole === 'admin'
                          ? 'ring-2 ring-violet-500'
                          : m.verifiedRole === 'verified'
                            ? 'ring-2 ring-sky-400'
                            : 'ring-1 ring-slate-200'
                    }`}
                    fallback={
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1D63ED] to-[#D81B68] text-xs font-black text-white">
                        {(m.displayName[0] || 'M').toUpperCase()}
                      </span>
                    }
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-display text-sm font-extrabold text-slate-900">
                        {m.displayName}
                      </span>
                      {m.isAdminEmail ? (
                        <VerifiedBadge tone="blue" className="h-4 w-4" title="Verified Owner" />
                      ) : m.verifiedRole === 'admin' ? (
                        <AdminCrownBadge className="h-4.5 w-4.5" title="Verified Admin" />
                      ) : m.verifiedRole === 'verified' ? (
                        <VerifiedBadge tone="blue" className="h-4 w-4" title="Verified Account" />
                      ) : null}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <span className="truncate max-w-[170px]">{m.handle}</span>
                      {renderProviderChip(m)}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div className="font-display text-sm font-black text-[#1D4ED8] tabular-nums">
                      ${m.walletBalanceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-400">
                      {m.ordersCount} {isKm ? 'កុម្ម៉ង់' : 'orders'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2.5">
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void handleAssignRole(m.key, m.verifiedRole === 'verified' ? null : 'verified')}
                    className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                      m.verifiedRole === 'verified'
                        ? 'border-sky-300 bg-sky-100 text-sky-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-sky-50'
                    }`}
                  >
                    <VerifiedBadge tone="blue" className="h-3.5 w-3.5" />
                    <span>{m.verifiedRole === 'verified' ? (isKm ? 'ដកខៀវ' : 'Unverify') : isKm ? 'ដាក់ខៀវ' : 'Verify'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void handleAssignRole(m.key, m.verifiedRole === 'admin' ? null : 'admin')}
                    className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                      m.verifiedRole === 'admin'
                        ? 'border-violet-300 bg-violet-100 text-violet-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-violet-50'
                    }`}
                  >
                    <AdminCrownBadge className="h-3.5 w-3.5" />
                    <span>{m.verifiedRole === 'admin' ? (isKm ? 'ដក Admin' : 'Remove Admin') : (isKm ? 'មកុដ Admin' : 'Admin')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCreditScope('member');
                      setCreditTarget(m.handle || m.key);
                      setVerifyTarget(m.handle || m.key);
                    }}
                    className="ml-auto inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-pink-200 bg-pink-50 px-2.5 text-[11px] font-extrabold text-[#B31253] hover:bg-pink-100"
                  >
                    <Wallet className="h-3 w-3" />
                    <span>{isKm ? 'ដាក់លុយតេស្ត' : 'Test $'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
