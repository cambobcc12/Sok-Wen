import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import { Send, Star } from 'lucide-react';
import { IconChatWrite, IconReviewBubble, IconTrophyCup } from './DuolingoIcons';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatUsd } from '../utils/storeLogic';
import { SnowIceButton } from './SnowIceButton';

const REVIEW_COOLDOWN_KEY = 'sakura_review_last_submit_ms';
const REVIEW_COOLDOWN_MS = 10_000;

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

interface LeaderboardRow {
  rank: number;
  maskedBuyer: string;
  orderCount: number;
  totalUsd: number;
}

interface ReviewItem {
  id: string;
  author: string;
  productTitle: string;
  rating: number;
  comment: string;
  createdAtIso: string;
}

interface CommunityTrustSectionProps {
  isKm: boolean;
  snowEnabled?: boolean;
  defaultAuthor?: string;
  productTitles: string[];
  onToast?: (msg: string) => void;
}

export const CommunityTrustSection: React.FC<CommunityTrustSectionProps> = ({
  isKm,
  snowEnabled = true,
  defaultAuthor = '',
  productTitles,
  onToast,
}) => {
  const [tab, setTab] = useState<'reviews' | 'leaderboard'>('reviews');
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [avgRating, setAvgRating] = useState(0);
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

  const loadData = useCallback(async () => {
    const mergedMap = new Map<string, ReviewItem>();

    // 1. Primary durable source: Firebase Firestore /reviews
    try {
      const q = query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(40));
      const snap = await getDocs(q);
      for (const docSnap of snap.docs) {
        const d = docSnap.data() as Record<string, unknown>;
        const id = typeof d.id === 'string' ? d.id : docSnap.id;
        const revAuthor = typeof d.author === 'string' ? d.author.trim() : '';
        const revComment = typeof d.comment === 'string' ? d.comment.trim() : '';
        const revProduct = typeof d.productTitle === 'string' ? d.productTitle.trim() : 'Sakura TopUp';
        const revRating =
          typeof d.rating === 'number' && Number.isFinite(d.rating)
            ? Math.max(1, Math.min(5, Math.round(d.rating)))
            : 5;
        if (!revAuthor || !revComment) continue;
        const item: ReviewItem = {
          id,
          author: revAuthor,
          productTitle: revProduct || 'Sakura TopUp',
          rating: revRating,
          comment: revComment,
          createdAtIso: toIsoString(d.createdAt),
        };
        mergedMap.set(id, item);
      }
    } catch (err) {
      console.error('Could not load Firestore reviews:', err);
    }

    // 2. Non-blocking leaderboard + legacy API review merge
    try {
      const [hRes, rRes] = await Promise.all([
        fetch('/api/community/highlights'),
        fetch('/api/reviews'),
      ]);
      if (hRes.ok) {
        const hData = (await hRes.json()) as { leaderboard?: LeaderboardRow[] };
        if (Array.isArray(hData.leaderboard)) setLeaderboard(hData.leaderboard);
      }
      if (rRes.ok) {
        const rData = (await rRes.json()) as { reviews?: ReviewItem[] };
        if (Array.isArray(rData.reviews)) {
          const existingFingerprints = new Set(
            Array.from(mergedMap.values()).map(
              (r) => `${r.author.toLowerCase()}::${r.comment.trim().toLowerCase()}`,
            ),
          );
          for (const legacy of rData.reviews) {
            if (!legacy?.id || !legacy.author || !legacy.comment) continue;
            const fp = `${legacy.author.toLowerCase()}::${legacy.comment.trim().toLowerCase()}`;
            if (!mergedMap.has(legacy.id) && !existingFingerprints.has(fp)) {
              mergedMap.set(legacy.id, legacy);
              existingFingerprints.add(fp);
            }
          }
        }
      }
    } catch {
      // non-blocking
    }

    const ordered = Array.from(mergedMap.values())
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
      .slice(0, 40);
    setReviews(ordered);
    if (ordered.length > 0) {
      const avg =
        Math.round((ordered.reduce((sum, r) => sum + r.rating, 0) / ordered.length) * 10) / 10;
      setAvgRating(avg);
    } else {
      setAvgRating(0);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanAuthor = author.trim().slice(0, 40);
    const cleanProduct = (productTitle.trim() || 'Sakura TopUp').slice(0, 80);
    const cleanComment = comment.trim().slice(0, 280);
    const cleanRating = Math.max(1, Math.min(5, Math.round(rating)));

    if (cleanAuthor.length < 2 || cleanComment.length < 4) {
      onToast?.(
        isKm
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

    if (websiteHp.trim().length > 0) {
      return;
    }

    if (/(?:https?:\/\/|www\.|t\.me\/|telegram\.me\/|bit\.ly\/)/i.test(`${cleanAuthor} ${cleanComment}`)) {
      onToast?.(
        isKm
          ? 'មិនអនុញ្ញាតឱ្យដាក់ Link ក្នុងមតិយោបល់ទេ។'
          : 'Links are not allowed in customer reviews.',
      );
      return;
    }

    setSubmitting(true);
    const reviewId = generateReviewId();
    const optimisticReview: ReviewItem = {
      id: reviewId,
      author: cleanAuthor,
      productTitle: cleanProduct,
      rating: cleanRating,
      comment: cleanComment,
      createdAtIso: new Date().toISOString(),
    };

    try {
      let saved = false;
      if (auth.currentUser) {
        await setDoc(doc(db, 'reviews', reviewId), {
          id: reviewId,
          author: cleanAuthor,
          productTitle: cleanProduct,
          rating: cleanRating,
          comment: cleanComment,
          createdAt: serverTimestamp(),
        });
        saved = true;
      }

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
      });

      if (!saved && !apiRes.ok) {
        const errData = (await apiRes.json().catch(() => ({}))) as {
          messageKm?: string;
          messageEn?: string;
        };
        onToast?.(
          isKm
            ? errData.messageKm || 'មិនអាចរក្សាទុកមតិយោបល់បានទេ។ សូមរង់ចាំបន្តិច។'
            : errData.messageEn || 'Could not save review right now.',
        );
        return;
      }

      try {
        window.localStorage.setItem(REVIEW_COOLDOWN_KEY, String(Date.now()));
      } catch {
        // ignore
      }

      setReviews((prev) => {
        const next = [optimisticReview, ...prev.filter((r) => r.id !== reviewId)].slice(0, 40);
        const avg = Math.round((next.reduce((sum, r) => sum + r.rating, 0) / next.length) * 10) / 10;
        setAvgRating(avg);
        return next;
      });
      setComment('');
      setRating(5);
      setShowForm(false);
      onToast?.(isKm ? 'អរគុណ! មតិយោបល់របស់អ្នកត្រូវបានរក្សាទុកជាអចិន្ត្រៃយ៍។' : 'Thanks! Your review has been saved.');
      void loadData();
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
              onClick={() => setTab('reviews')}
              className={`${
                tab === 'reviews' ? 'btn-hd-red-sky' : 'btn-sakura-jelly'
              } inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-extrabold sm:px-4 sm:whitespace-nowrap`}
            >
              <IconReviewBubble className="h-5 w-5" />
              <span className="truncate">
                {isKm
                  ? `មតិភ្ញៀវ (${reviews.length})`
                  : `Reviews (${reviews.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('leaderboard')}
              className={`${
                tab === 'leaderboard' ? 'btn-hd-sky-red' : 'btn-hd-secondary text-[#0284C7]'
              } inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-extrabold sm:px-4 sm:whitespace-nowrap`}
            >
              <IconTrophyCup className="h-5 w-5" />
              <span className="truncate">{isKm ? 'Top Buyers' : 'Top Buyers'}</span>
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
              <div className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A1121] dark:text-zinc-100">
                <Star className="h-3.5 w-3.5 fill-[#facc15] text-[#eab308]" />
                <span className="font-display text-sm font-bold tabular-nums">{avgRating.toFixed(1)}/5.0</span>
                <span className="text-[#6E455C] dark:text-zinc-400">
                  · {reviews.length} {isKm ? 'ការវាយតម្លៃ' : 'reviews'}
                </span>
              </div>
            )}

            {showForm && (
              <form
                onSubmit={(e) => void handleSubmitReview(e)}
                className="mb-4 space-y-3 rounded-2xl border border-[#7dd3fc] bg-white p-4 shadow-sm dark:border-[#1E4761] dark:bg-[#1B1B24]"
              >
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
                    className="min-h-[40px] rounded-xl border border-[#bae6fd] bg-[#f8fcff] px-3 text-xs font-semibold text-[#2A1121] focus:border-[#0284c7] focus:outline-none dark:border-[#2E3C4F] dark:bg-[#141720] dark:text-zinc-100"
                  />
                  <select
                    value={productTitle}
                    onChange={(e) => setProductTitle(e.target.value)}
                    className="min-h-[40px] rounded-xl border border-[#bae6fd] bg-[#f8fcff] px-3 text-xs font-semibold text-[#2A1121] focus:border-[#0284c7] focus:outline-none dark:border-[#2E3C4F] dark:bg-[#141720] dark:text-zinc-100"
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
                  <span className="text-xs font-bold text-[#475569]">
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
                          n <= rating ? 'fill-[#facc15] text-[#eab308]' : 'text-[#cbd5e1]'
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
                  className="w-full rounded-xl border border-[#bae6fd] bg-[#f8fcff] p-3 text-xs text-[#2A1121] focus:border-[#0284c7] focus:outline-none"
                />

                <div className="flex justify-end">
                  <SnowIceButton type="submit" size="sm" snowEnabled={snowEnabled} disabled={submitting}>
                    <Send className="h-3.5 w-3.5 text-[#0284c7]" />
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
              <div className="rounded-2xl border border-dashed border-[#E8C6D6] bg-[#FFFBFD] p-6 text-center text-xs text-[#6E455C] dark:border-[#2C2C3A] dark:bg-[#1B1B24] dark:text-zinc-400">

                {isKm
                  ? 'មិនទាន់មានមតិយោបល់នៅឡើយទេ — ក្លាយជាអ្នកវាយតម្លៃដំបូងគេ!'
                  : 'No reviews yet — be the first to share your experience!'}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {reviews.slice(0, 6).map((rev) => (
                  <article
                    key={rev.id}
                    className="rounded-2xl border border-[#F0D6E2] bg-[#FFFBFD] p-3.5 transition-colors hover:border-[#E2B0C7]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-extrabold text-[#2A1121]">
                        {rev.author}
                      </span>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3 w-3 ${
                              i < rev.rating ? 'fill-[#facc15] text-[#eab308]' : 'text-[#e2e8f0]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="mt-0.5 text-[10px] font-bold text-[#0284c7]">
                      {rev.productTitle}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">{rev.comment}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* LEADERBOARD TAB */}
        {tab === 'leaderboard' && (
          <div className="mt-4">
            {leaderboard.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#fda4af] bg-white/80 p-6 text-center text-xs text-[#6E455C]">
                {isKm
                  ? 'មិនទាន់មានទិន្នន័យ Top Buyers នៅឡើយទេ — រាល់ការទិញពិតប្រាកដនឹងបង្ហាញនៅទីនេះដោយលាក់ឈ្មោះឯកជន។'
                  : 'No leaderboard orders yet — real purchases will appear here with masked privacy.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {leaderboard.map((row) => {
                  const badgeClass =
                    row.rank === 1
                      ? 'from-[#facc15] to-[#e11d48] text-white'
                      : row.rank === 2
                        ? 'from-[#7dd3fc] to-[#0284c7] text-white'
                        : row.rank === 3
                          ? 'from-[#fda4af] to-[#be123c] text-white'
                          : 'from-[#e2e8f0] to-[#cbd5e1] text-[#334155]';
                  return (
                    <div
                      key={`${row.rank}-${row.maskedBuyer}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#bae6fd] bg-white/95 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br font-display text-xs font-extrabold ${badgeClass}`}
                        >
                          #{row.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-mono text-xs font-extrabold text-[#2A1121]">
                            {row.maskedBuyer}
                          </div>
                          <div className="text-[10px] font-semibold text-[#64748b]">
                            {row.orderCount} {isKm ? 'កុម្ម៉ង់' : 'orders'}
                          </div>
                        </div>
                      </div>
                      <span className="font-display text-sm font-extrabold tabular-nums text-[#e11d48]">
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
