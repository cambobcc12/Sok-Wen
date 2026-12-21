import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquarePlus, Send, Star, Trophy } from 'lucide-react';
import { formatUsd } from '../utils/storeLogic';
import { SnowIceButton } from './SnowIceButton';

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
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (defaultAuthor && !author) setAuthor(defaultAuthor);
  }, [defaultAuthor, author]);

  const loadData = useCallback(async () => {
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
        const rData = (await rRes.json()) as {
          reviews?: ReviewItem[];
          averageRating?: number;
        };
        if (Array.isArray(rData.reviews)) setReviews(rData.reviews);
        if (typeof rData.averageRating === 'number') setAvgRating(rData.averageRating);
      }
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ author, productTitle, rating, comment }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        review?: ReviewItem;
        messageKm?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok) {
        onToast?.(
          (isKm ? data.messageKm : data.messageEn) ||
            (isKm ? 'មិនអាចផ្ញើមតិបានទេ។' : 'Could not submit review.'),
        );
        return;
      }
      if (data.review) {
        setReviews((prev) => [data.review!, ...prev]);
      }
      setComment('');
      setRating(5);
      setShowForm(false);
      onToast?.(isKm ? 'អរគុណសម្រាប់ការវាយតម្លៃ!' : 'Thanks for your review!');
      void loadData();
    } catch {
      onToast?.(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label={isKm ? 'តារាង Top-Up និងមតិយោបល់ភ្ញៀវ' : 'Leaderboard & Customer Reviews'}
      className="mx-auto max-w-[1200px] px-3 pb-8 sm:px-6"
    >
      <div className="card-hd-frost rounded-[28px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('reviews')}
              className={`${
                tab === 'reviews' ? 'btn-hd-red-sky' : 'btn-hd-secondary text-[#0369a1]'
              } inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold whitespace-nowrap`}
            >
              <Star className="h-3.5 w-3.5" />
              <span>
                {isKm
                  ? `មតិយោបល់ភ្ញៀវ (${reviews.length})`
                  : `Reviews (${reviews.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('leaderboard')}
              className={`${
                tab === 'leaderboard' ? 'btn-hd-sky-red' : 'btn-hd-secondary text-[#9f1239]'
              } inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold whitespace-nowrap`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>{isKm ? 'តារាង Top-Up កំពូល' : 'Top Buyers'}</span>
            </button>
          </div>

          {tab === 'reviews' && (
            <SnowIceButton size="sm" snowEnabled={snowEnabled} onClick={() => setShowForm((v) => !v)}>
              <MessageSquarePlus className="h-3.5 w-3.5 text-[#e11d48]" />
              <span>{isKm ? 'ដាក់មតិយោបល់' : 'Write Review'}</span>
            </SnowIceButton>
          )}
        </div>

        {/* REVIEWS TAB */}
        {tab === 'reviews' && (
          <div className="mt-4">
            {reviews.length > 0 && avgRating > 0 && (
              <div className="mb-3 inline-flex items-center gap-2 rounded-xl border border-[#7dd3fc]/70 bg-white px-3 py-1.5 text-xs font-bold text-[#0c4a6e]">
                <Star className="h-3.5 w-3.5 fill-[#facc15] text-[#eab308]" />
                <span className="font-display text-sm tabular-nums">{avgRating.toFixed(1)}/5.0</span>
                <span className="text-[#64748b]">
                  ({reviews.length} {isKm ? 'ការវាយតម្លៃ' : 'reviews'})
                </span>
              </div>
            )}

            {showForm && (
              <form
                onSubmit={(e) => void handleSubmitReview(e)}
                className="mb-4 space-y-3 rounded-2xl border border-[#7dd3fc] bg-white p-4 shadow-sm"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder={isKm ? 'ឈ្មោះរបស់អ្នក...' : 'Your name...'}
                    className="min-h-[40px] rounded-xl border border-[#bae6fd] bg-[#f8fcff] px-3 text-xs font-semibold text-[#2A1121] focus:border-[#0284c7] focus:outline-none"
                  />
                  <select
                    value={productTitle}
                    onChange={(e) => setProductTitle(e.target.value)}
                    className="min-h-[40px] rounded-xl border border-[#bae6fd] bg-[#f8fcff] px-3 text-xs font-semibold text-[#2A1121] focus:border-[#0284c7] focus:outline-none"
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
              <div className="rounded-2xl border border-dashed border-[#7dd3fc] bg-white/80 p-6 text-center text-xs text-[#475569]">
                {isKm
                  ? 'មិនទាន់មានមតិយោបល់នៅឡើយទេ — ក្លាយជាអ្នកវាយតម្លៃដំបូងគេ!'
                  : 'No reviews yet — be the first to share your experience!'}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {reviews.slice(0, 6).map((rev) => (
                  <article
                    key={rev.id}
                    className="rounded-2xl border border-[#bae6fd] bg-white/95 p-3.5 shadow-xs"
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
