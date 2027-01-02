import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import { ChevronDown, ChevronUp, CloudCheck, LogIn, Send, Star, Trophy } from 'lucide-react';
import { IconChatWrite, IconReviewBubble, IconTrophyCup } from './DuolingoIcons';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { OwnerBadge } from './BrandLogo';
import { SafeAvatar } from './SafeAvatar';
import { formatUsd } from '../utils/storeLogic';
import {
  aggregateTopBuyers,
  computeAverageRating,
  mergeReviews,
  sanitizeReviewDraft,
  type CommunityPurchaseItem,
  type CommunityReviewItem,
  type LeaderboardRow,
} from '../utils/communityLogic';
import { SnowIceButton } from './SnowIceButton';

const REVIEW_COOLDOWN_KEY = 'sakura_review_last_submit_ms';
const REVIEW_COOLDOWN_MS = 10_000;
const INITIAL_REVIEWS_VISIBLE = 6;

function generateReviewId(): string {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `RV-${Date.now()}-${hex}`;
}

function toIsoString(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value;
  if (value && typeof value === 'object' && 'toDate' in value) {
    try {
      return (value as Timestamp).toDate().toISOString();
    } catch {
      // ignore
    }
  }
  return new Date().toISOString();
}

interface CommunityTrustSectionProps {
  isKm: boolean;
  snowEnabled?: boolean;
  defaultAuthor?: string;
  productTitles: string[];
  isGoogleSignedIn?: boolean;
  isOwner?: boolean;
  ownerPhotoUrl?: string;
  onRequestSignIn?: () => void;
  onToast?: (msg: string) => void;
}

export const CommunityTrustSection: React.FC<CommunityTrustSectionProps> = ({
  isKm,
  snowEnabled = true,
  defaultAuthor = '',
  productTitles,
  isGoogleSignedIn = false,
  isOwner = false,
  ownerPhotoUrl = '',
  onRequestSignIn,
  onToast,
}) => {
  const [tab, setTab] = useState<'reviews' | 'leaderboard'>('reviews');
  const [showAllReviews, setShowAllReviews] = useState(false);

  const [firestoreReviews, setFirestoreReviews] = useState<CommunityReviewItem[]>([]);
  const [serverReviews, setServerReviews] = useState<CommunityReviewItem[]>([]);
  const [firestorePurchases, setFirestorePurchases] = useState<CommunityPurchaseItem[]>([]);
  const [serverLeaderboard, setServerLeaderboard] = useState<LeaderboardRow[]>([]);

  const [showForm, setShowForm] = useState(false);
  const [author, setAuthor] = useState(defaultAuthor);
  const [productTitle, setProductTitle] = useState(productTitles[0] || 'Sakura TopUp');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [websiteHp, setWebsiteHp] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (defaultAuthor && !author) setAuthor(defaultAuthor);
  }, [defaultAuthor, author]);

  // Real-time durable sync for ALL public customer reviews from Firestore
  useEffect(() => {
    const reviewsQuery = query(
      collection(db, 'reviews'),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const unsubReviews = onSnapshot(
      reviewsQuery,
      (snap) => {
        const rows: CommunityReviewItem[] = [];
        for (const docSnap of snap.docs) {
          const d = docSnap.data() as Record<string, unknown>;
          const id = typeof d.id === 'string' ? d.id : docSnap.id;
          const revAuthor = typeof d.author === 'string' ? d.author.trim() : '';
          const revComment = typeof d.comment === 'string' ? d.comment.trim() : '';
          const revProduct =
            typeof d.productTitle === 'string' ? d.productTitle.trim() : 'Sakura TopUp';
          const revRating =
            typeof d.rating === 'number' && Number.isFinite(d.rating)
              ? Math.max(1, Math.min(5, Math.round(d.rating)))
              : 5;
          if (!revAuthor || !revComment) continue;
          rows.push({
            id,
            author: revAuthor,
            productTitle: revProduct || 'Sakura TopUp',
            rating: revRating,
            comment: revComment,
            createdAtIso: toIsoString(d.createdAt),
            isOwner: d.isOwner === true,
            ownerPhotoUrl: typeof d.ownerPhotoUrl === 'string' ? d.ownerPhotoUrl.trim() : undefined,
            source: 'firestore',
          });
        }
        setFirestoreReviews(rows);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'reviews');
        } catch {
          // structured error logged
        }
      },
    );

    const purchasesQuery = query(
      collection(db, 'communityPurchases'),
      orderBy('createdAt', 'desc'),
      limit(200),
    );
    const unsubPurchases = onSnapshot(
      purchasesQuery,
      (snap) => {
        const rows: CommunityPurchaseItem[] = [];
        for (const docSnap of snap.docs) {
          const d = docSnap.data() as Record<string, unknown>;
          const id = typeof d.id === 'string' ? d.id : docSnap.id;
          const buyerKey = typeof d.buyerKey === 'string' ? d.buyerKey : '';
          const maskedBuyer = typeof d.maskedBuyer === 'string' ? d.maskedBuyer : '';
          const totalUsd = typeof d.totalUsd === 'number' ? d.totalUsd : 0;
          const points =
            typeof d.points === 'number' && Number.isFinite(d.points)
              ? Math.max(0, Math.round(d.points))
              : Math.floor(Math.max(0, totalUsd) * 10);
          if (!id || !maskedBuyer || totalUsd <= 0) continue;
          rows.push({
            id,
            buyerKey,
            maskedBuyer,
            productTitle: typeof d.productTitle === 'string' ? d.productTitle : 'Sakura TopUp',
            packageLabel: typeof d.packageLabel === 'string' ? d.packageLabel : 'TopUp',
            totalUsd,
            points,
            createdAtIso: toIsoString(d.createdAt),
          });
        }
        setFirestorePurchases(rows);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'communityPurchases');
        } catch {
          // structured error logged
        }
      },
    );

    return () => {
      unsubReviews();
      unsubPurchases();
    };
  }, []);

  // Merge non-blocking legacy / Telegram / guest server backup entries
  const loadServerSupplement = useCallback(async () => {
    try {
      const [hRes, rRes] = await Promise.all([
        fetch('/api/community/highlights'),
        fetch('/api/reviews'),
      ]);
      if (hRes.ok) {
        const hData = (await hRes.json()) as { leaderboard?: LeaderboardRow[] };
        if (Array.isArray(hData.leaderboard)) setServerLeaderboard(hData.leaderboard);
      }
      if (rRes.ok) {
        const rData = (await rRes.json()) as { reviews?: CommunityReviewItem[] };
        if (Array.isArray(rData.reviews)) setServerReviews(rData.reviews);
      }
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    void loadServerSupplement();
  }, [loadServerSupplement]);

  const reviews = useMemo(
    () => mergeReviews(firestoreReviews, serverReviews, 100),
    [firestoreReviews, serverReviews],
  );
  const avgRating = useMemo(() => computeAverageRating(reviews), [reviews]);
  const visibleReviews = useMemo(
    () => (showAllReviews ? reviews : reviews.slice(0, INITIAL_REVIEWS_VISIBLE)),
    [reviews, showAllReviews],
  );
  const leaderboard = useMemo(
    () => aggregateTopBuyers(firestorePurchases, serverLeaderboard, 100),
    [firestorePurchases, serverLeaderboard],
  );

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const checked = sanitizeReviewDraft({ author, productTitle, rating, comment });
    if (!checked.ok) {
      onToast?.(
        checked.reason === 'contains_url'
          ? isKm
            ? 'មិនអនុញ្ញាតឱ្យដាក់ Link ក្នុងមតិយោបល់ទេ។'
            : 'Links are not allowed in customer reviews.'
          : isKm
            ? 'សូមបញ្ចូលឈ្មោះ (យ៉ាងតិច ២ តួ) និងមតិយោបល់ (យ៉ាងតិច ៤ តួ)។'
            : 'Please enter a name (2+ chars) and review comment (4+ chars).',
      );
      return;
    }

    try {
      const lastMs = Number(window.localStorage.getItem(REVIEW_COOLDOWN_KEY) || '0');
      if (Number.isFinite(lastMs) && Date.now() - lastMs < REVIEW_COOLDOWN_MS) {
        onToast?.(
          isKm
            ? 'សូមរង់ចាំបន្តិចមុននឹងផ្ញើមតិយោបល់ម្តងទៀត។'
            : 'Please wait a moment before posting another review.',
        );
        return;
      }
    } catch {
      // ignore storage errors
    }

    if (websiteHp.trim().length > 0) return;

    setSubmitting(true);
    const reviewId = generateReviewId();
    const { author: cleanAuthor, productTitle: cleanProduct, rating: cleanRating, comment: cleanComment } =
      checked.data;

    try {
      let savedToCloud = false;
      if (auth.currentUser) {
        const cleanOwnerPhoto = isOwner && ownerPhotoUrl ? ownerPhotoUrl.trim().slice(0, 500) : '';
        await setDoc(doc(db, 'reviews', reviewId), {
          id: reviewId,
          author: cleanAuthor,
          productTitle: cleanProduct,
          rating: cleanRating,
          comment: cleanComment,
          ...(isOwner
            ? {
                isOwner: true,
                ...(cleanOwnerPhoto ? { ownerPhotoUrl: cleanOwnerPhoto } : {}),
              }
            : {}),
          createdAt: serverTimestamp(),
        });
        savedToCloud = true;
      }

      // Mirror non-blocking to server backup (primary path for guests / Telegram-only users)
      const apiRes = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author: cleanAuthor,
          productTitle: cleanProduct,
          rating: cleanRating,
          comment: cleanComment,
          website: websiteHp,
        }),
      }).catch(() => null);

      if (!savedToCloud && (!apiRes || !apiRes.ok)) {
        const errData = (await apiRes?.json().catch(() => ({}))) as {
          messageKm?: string;
          messageEn?: string;
        } | undefined;
        onToast?.(
          isKm
            ? errData?.messageKm || 'សូមចូលគណនី Google ដើម្បីរក្សាទុកមតិយោបល់ជាអចិន្ត្រៃយ៍។'
            : errData?.messageEn || 'Please sign in with Google to save your review permanently.',
        );
        return;
      }

      try {
        window.localStorage.setItem(REVIEW_COOLDOWN_KEY, String(Date.now()));
      } catch {
        // ignore
      }

      if (!savedToCloud) {
        void loadServerSupplement();
      }

      setComment('');
      setRating(5);
      setShowForm(false);
      onToast?.(
        savedToCloud
          ? isKm
            ? 'អរគុណ! មតិយោបល់របស់អ្នកត្រូវបានរក្សាទុកជាអចិន្ត្រៃយ៍លើ Cloud រួចរាល់។'
            : 'Thanks! Your review is permanently saved to Cloud.'
          : isKm
            ? 'អរគុណ! បានទទួលមតិយោបល់ (ចូល Google ដើម្បីរក្សាទុកអចិន្ត្រៃយ៍លើ Cloud)។'
            : 'Review posted! Sign in with Google to guarantee permanent cloud storage.',
      );
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, `reviews/${reviewId}`);
      } catch {
        // logged structured error above
      }
      onToast?.(
        isKm
          ? 'មិនអាចរក្សាទុកមតិយោបល់បានទេ។ សូមព្យាយាមម្តងទៀត។'
          : 'Could not save review right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="reviews"
      aria-label={isKm ? 'តារាង Top-Up និងមតិយោបល់ភ្ញៀវ' : 'Leaderboard & Customer Reviews'}
      className="mx-auto max-w-[1360px] px-3 pb-10 sm:px-6"
    >
      <div className="card-hd-frost rounded-[24px] p-3.5 sm:rounded-[28px] sm:p-6">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <button
              type="button"
              data-testid="community-tab-reviews"
              onClick={() => setTab('reviews')}
              className={`${
                tab === 'reviews' ? 'btn-hd-red-sky' : 'btn-sakura-jelly'
              } inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-extrabold sm:px-4 sm:whitespace-nowrap`}
            >
              <IconReviewBubble className="h-5 w-5" />
              <span className="truncate">
                {isKm ? `មតិភ្ញៀវ (${reviews.length})` : `Reviews (${reviews.length})`}
              </span>
            </button>

            <button
              type="button"
              data-testid="community-tab-leaderboard"
              onClick={() => setTab('leaderboard')}
              className={`${
                tab === 'leaderboard'
                  ? 'btn-hd-sky-red'
                  : 'btn-hd-secondary text-[#0284C7] dark:text-sky-300'
              } inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-extrabold sm:px-4 sm:whitespace-nowrap`}
            >
              <IconTrophyCup className="h-5 w-5" />
              <span className="truncate">
                {isKm ? `កំពូលអ្នកទិញ (${leaderboard.length})` : `Top Buyers (${leaderboard.length})`}
              </span>
            </button>
          </div>

          {tab === 'reviews' && (
            <SnowIceButton
              size="sm"
              snowEnabled={snowEnabled}
              onClick={() => setShowForm((v) => !v)}
              className="w-full justify-center sm:w-auto"
            >
              <IconChatWrite className="h-5 w-5" />
              <span>{isKm ? 'ដាក់មតិយោបល់' : 'Write Review'}</span>
            </SnowIceButton>
          )}
        </div>

        {/* REVIEWS TAB */}
        {tab === 'reviews' && (
          <div className="mt-4">
            {reviews.length > 0 && avgRating > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-zinc-100">
                <span className="inline-flex items-center gap-1.5">
                  <Star className="h-3.5 w-3.5 fill-[#facc15] text-[#eab308]" />
                  <span className="font-display text-sm font-bold tabular-nums">
                    {avgRating.toFixed(1)}/5.0
                  </span>
                  <span className="text-[#475569] dark:text-zinc-400">
                    · {reviews.length} {isKm ? 'ការវាយតម្លៃ' : 'reviews'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <CloudCheck className="h-3 w-3" />
                  <span>{isKm ? 'រក្សាទុកអចិន្ត្រៃយ៍' : 'Synced live'}</span>
                </span>
              </div>
            )}

            {showForm && (
              <form
                onSubmit={(e) => void handleSubmitReview(e)}
                className="mb-4 space-y-3 rounded-2xl border border-[#7dd3fc] bg-white p-4 shadow-sm dark:border-[#1E4761] dark:bg-[#1B1B24]"
              >
                {!isGoogleSignedIn && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-semibold text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                    <span>
                      {isKm
                        ? 'ចូលគណនី Google ដើម្បីឱ្យមតិយោបល់រក្សាទុកអចិន្ត្រៃយ៍លើ Cloud និងមិនបាត់បង់!'
                        : 'Sign in with Google to save your review permanently on Cloud!'}
                    </span>
                    {onRequestSignIn && (
                      <button
                        type="button"
                        onClick={onRequestSignIn}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0284c7] px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-[#0369a1]"
                      >
                        <LogIn className="h-3 w-3" />
                        <span>{isKm ? 'ចូល Google' : 'Sign in'}</span>
                      </button>
                    )}
                  </div>
                )}

                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  value={websiteHp}
                  onChange={(e) => setWebsiteHp(e.target.value)}
                  className="pointer-events-none absolute -left-[9999px] h-0 w-0 opacity-0"
                />
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder={isKm ? 'ឈ្មោះរបស់អ្នក...' : 'Your name...'}
                    className="min-h-[40px] rounded-xl border border-[#bae6fd] bg-[#f8fcff] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#0284c7] focus:outline-none dark:border-[#2E3C4F] dark:bg-[#141720] dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                  <select
                    value={productTitle}
                    onChange={(e) => setProductTitle(e.target.value)}
                    className="min-h-[40px] rounded-xl border border-[#bae6fd] bg-[#f8fcff] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#0284c7] focus:outline-none dark:border-[#2E3C4F] dark:bg-[#141720] dark:text-zinc-100"
                  >
                    <option value="Sakura TopUp">Sakura TopUp</option>
                    {productTitles.slice(0, 12).map((title) => (
                      <option key={title} value={title}>
                        {title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[#475569] dark:text-zinc-300">
                    {isKm ? 'វាយតម្លៃ:' : 'Rating:'}
                  </span>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      aria-label={`${n} stars`}
                      className="cursor-pointer p-0.5"
                    >
                      <Star
                        className={`h-5 w-5 transition-colors ${
                          n <= rating
                            ? 'fill-[#facc15] text-[#eab308]'
                            : 'text-[#cbd5e1] dark:text-zinc-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>

                <textarea
                  required
                  minLength={4}
                  maxLength={280}
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={
                    isKm
                      ? 'ចែករំលែកបទពិសោធន៍ទិញទំនិញរបស់អ្នក...'
                      : 'Share your top-up experience...'
                  }
                  className="w-full rounded-xl border border-[#bae6fd] bg-[#f8fcff] p-3 text-xs text-[#0F172A] focus:border-[#0284c7] focus:outline-none dark:border-[#2E3C4F] dark:bg-[#141720] dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />

                <div className="flex justify-end">
                  <SnowIceButton type="submit" size="sm" snowEnabled={snowEnabled} disabled={submitting}>
                    <Send className="h-3.5 w-3.5 text-[#0284c7] dark:text-sky-300" />
                    <span>
                      {submitting
                        ? isKm
                          ? 'កំពុងផ្ញើ...'
                          : 'Posting...'
                        : isKm
                          ? 'ផ្ញើមតិយោបល់'
                          : 'Submit Review'}
                    </span>
                  </SnowIceButton>
                </div>
              </form>
            )}

            {reviews.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E8C6D6] bg-[#FFFFFF] p-6 text-center text-xs text-[#475569] dark:border-[#2C2C3A] dark:bg-[#1B1B24] dark:text-zinc-400">
                {isKm
                  ? 'មិនទាន់មានមតិយោបល់នៅឡើយទេ — ក្លាយជាអ្នកវាយតម្លៃដំបូងគេ!'
                  : 'No reviews yet — be the first to share your experience!'}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleReviews.map((rev) => (
                    <article
                      key={rev.id}
                      className={`rounded-2xl border p-3.5 transition-colors ${
                        rev.isOwner
                          ? 'border-[#F59E0B]/60 bg-gradient-to-br from-[#FFFBEB] via-[#EFF6FF] to-[#F5F3FF] shadow-[0_8px_24px_-14px_rgba(236,72,153,0.45)] dark:border-[#FBBF24]/50 dark:from-[#261D14] dark:via-[#271625] dark:to-[#1B1730]'
                          : 'border-[#F0D6E2] bg-[#FFFFFF] hover:border-[#E2B0C7] dark:border-[#2E2E3D] dark:bg-[#1B1B24] dark:hover:border-[#4A3248]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {rev.isOwner && rev.ownerPhotoUrl && (
                            <SafeAvatar
                              src={rev.ownerPhotoUrl}
                              alt={rev.author}
                              className="h-6 w-6 shrink-0 rounded-full object-cover ring-2 ring-[#F59E0B]/70"
                              fallback={null}
                            />
                          )}
                          <span className="truncate text-xs font-extrabold text-[#0F172A] dark:text-zinc-100">
                            {rev.author}
                          </span>
                          {rev.isOwner && (
                            <OwnerBadge className="px-1.5 py-0 text-[9px]" />
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`h-3 w-3 ${
                                i < rev.rating
                                  ? 'fill-[#facc15] text-[#eab308]'
                                  : 'text-[#e2e8f0] dark:text-zinc-700'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="mt-0.5 text-[10px] font-bold text-[#0284c7] dark:text-sky-400">
                        {rev.productTitle}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-zinc-300">
                        {rev.comment}
                      </p>
                    </article>
                  ))}
                </div>

                {reviews.length > INITIAL_REVIEWS_VISIBLE && (
                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setShowAllReviews((v) => !v)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E8C6D6] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition-colors hover:bg-[#F8FAFC] dark:border-[#2E2E3D] dark:bg-[#1B1B24] dark:text-zinc-300 dark:hover:bg-[#232330]"
                    >
                      {showAllReviews ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>{isKm ? 'បង្រួមវិញ' : 'Show less'}</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          <span>
                            {isKm
                              ? `មើលមតិទាំងអស់ (${reviews.length})`
                              : `Show all (${reviews.length})`}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* LEADERBOARD TAB */}
        {tab === 'leaderboard' && (
          <div className="mt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#64748b] dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                <span>
                  {isKm
                    ? 'រាល់ការទិញ $1 = 10 ពិន្ទុ · បង្ហាញអ្នកទិញទាំងអស់តាមលេខរៀង (លាក់ឈ្មោះឯកជន)'
                    : 'Every $1 spent = 10 pts · All buyers ranked in order (privacy masked)'}
                </span>
              </span>
              {leaderboard.length > 0 && (
                <span className="font-mono text-[11px] font-bold text-[#0052CC] dark:text-[#60A5FA]">
                  {isKm ? `សរុប ${leaderboard.length} នាក់` : `${leaderboard.length} buyers`}
                </span>
              )}
            </div>

            {leaderboard.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#fda4af] bg-white/80 p-6 text-center text-xs text-[#475569] dark:border-[#3D2E38] dark:bg-[#1B1B24] dark:text-zinc-400">
                {isKm
                  ? 'មិនទាន់មានទិន្នន័យកំពូលអ្នកទិញនៅឡើយទេ — រាល់ការទិញពិតប្រាកដនឹងបង្ហាញពិន្ទុ និងចំណាត់ថ្នាក់នៅទីនេះដោយស្វ័យប្រវត្តិ។'
                  : 'No leaderboard orders yet — real purchases will automatically appear here with points and rankings.'}
              </div>
            ) : (
              <div className="grid max-h-[540px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {leaderboard.map((row) => {
                  const badgeClass =
                    row.rank === 1
                      ? 'from-[#facc15] to-[#e11d48] text-white'
                      : row.rank === 2
                        ? 'from-[#7dd3fc] to-[#0284c7] text-white'
                        : row.rank === 3
                          ? 'from-[#fda4af] to-[#be123c] text-white'
                          : 'from-[#e2e8f0] to-[#cbd5e1] text-[#334155] dark:from-zinc-700 dark:to-zinc-600 dark:text-zinc-100';
                  return (
                    <div
                      key={`${row.rank}-${row.buyerKey || row.maskedBuyer}`}
                      data-testid={`leaderboard-row-${row.rank}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#bae6fd] bg-white/95 px-3.5 py-3 dark:border-[#243A4E] dark:bg-[#1B1B24]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br font-display text-xs font-extrabold ${badgeClass}`}
                        >
                          #{row.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-mono text-xs font-extrabold text-[#0F172A] dark:text-zinc-100">
                            {row.maskedBuyer}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-[#64748b] dark:text-zinc-400">
                            <span>
                              {row.orderCount} {isKm ? 'កុម្ម៉ង់' : 'orders'}
                            </span>
                            <span>·</span>
                            <span className="font-bold text-amber-600 dark:text-amber-400">
                              {row.points.toLocaleString()} {isKm ? 'ពិន្ទុ' : 'pts'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 whitespace-nowrap font-display text-sm font-extrabold tabular-nums text-[#e11d48] dark:text-rose-400">
                        {formatUsd(row.totalUsd)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
