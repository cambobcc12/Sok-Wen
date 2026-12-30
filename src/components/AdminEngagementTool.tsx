import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Heart,
  Info,
  Loader2,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ANNOUNCEMENT_LIMITS,
  formatAnnouncementTime,
  generateCommentId,
  getTagMeta,
  type AnnouncementComment,
  type AnnouncementPost,
  type AnnouncementTag,
} from '../utils/announcements';
import {
  COMMUNITY_PERSONAS,
  formatCompactCount,
  generatePresetComments,
  TONE_LABELS,
  type CommentPresetTone,
  type PresetCommentDraft,
} from '../utils/communityPresets';
import { SafeAvatar } from './SafeAvatar';

interface AdminEngagementToolProps {
  isKm: boolean;
  onToast: (message: string) => void;
  onOpenAnnouncements?: () => void;
}

const HEART_PRESETS = [25, 50, 100, 250, 500, 1000];

function docToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export const AdminEngagementTool: React.FC<AdminEngagementToolProps> = ({
  isKm,
  onToast,
  onOpenAnnouncements,
}) => {
  const [posts, setPosts] = useState<AnnouncementPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [selectedPostId, setSelectedPostId] = useState<string>('');
  const [customHeartTarget, setCustomHeartTarget] = useState<string>('');
  const [boostingHearts, setBoostingHearts] = useState(false);

  // Preset/community comment generator state
  const [tone, setTone] = useState<CommentPresetTone>('mixed');
  const [draftCount, setDraftCount] = useState<number>(3);
  const [drafts, setDrafts] = useState<PresetCommentDraft[]>(() =>
    generatePresetComments('mixed', 3, 2026),
  );
  const [publishingDrafts, setPublishingDrafts] = useState(false);

  // Existing comments management for selected post
  const [existingComments, setExistingComments] = useState<AnnouncementComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);

  // Load announcements list
  useEffect(() => {
    setLoadingPosts(true);
    const q = query(
      collection(db, 'announcements'),
      orderBy('createdAt', 'desc'),
      limit(40),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: AnnouncementPost[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            title: String(data.title ?? 'Untitled'),
            body: typeof data.body === 'string' ? data.body : '',
            tag: (String(data.tag ?? 'news') as AnnouncementTag),
            pinned: Boolean(data.pinned),
            media: [],
            authorName: String(data.authorName ?? 'Owner'),
            authorPhotoUrl: typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl : '',
            authorRole: 'owner',
            likeCount: Math.max(0, Number(data.likeCount ?? 0)),
            commentCount: Math.max(0, Number(data.commentCount ?? 0)),
            shareCount: Math.max(0, Number(data.shareCount ?? 0)),
            createdAtIso: docToIso(data.createdAt),
            updatedAtIso: docToIso(data.updatedAt),
          };
        });
        setPosts(list);
        setLoadingPosts(false);
        setSelectedPostId((prev) =>
          prev && list.some((p) => p.id === prev) ? prev : list[0]?.id ?? '',
        );
      },
      (err) => {
        setLoadingPosts(false);
        handleFirestoreError(err, OperationType.LIST, 'announcements');
      },
    );
    return () => unsub();
  }, []);

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId) ?? null,
    [posts, selectedPostId],
  );

  // Load existing comments for the selected post
  useEffect(() => {
    if (!selectedPostId) {
      setExistingComments([]);
      return;
    }
    setCommentsLoading(true);
    const q = query(
      collection(db, 'announcements', selectedPostId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(60),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: AnnouncementComment[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            postId: selectedPostId,
            authorUid: String(data.authorUid ?? ''),
            authorName: String(data.authorName ?? 'Member'),
            authorPhotoUrl: typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl : '',
            isOwner: Boolean(data.isOwner),
            isSample: Boolean(data.isSample),
            parentId: typeof data.parentId === 'string' ? data.parentId : undefined,
            replyToName: typeof data.replyToName === 'string' ? data.replyToName : undefined,
            likeCount: Math.max(0, Number(data.likeCount ?? 0)),
            text: typeof data.text === 'string' ? data.text : '',
            createdAtIso: docToIso(data.createdAt),
          };
        });
        setExistingComments(list);
        setCommentsLoading(false);
      },
      (err) => {
        setCommentsLoading(false);
        handleFirestoreError(
          err,
          OperationType.LIST,
          `announcements/${selectedPostId}/comments`,
        );
      },
    );
    return () => unsub();
  }, [selectedPostId]);

  const handleSetHearts = async (nextCount: number) => {
    if (!selectedPost || boostingHearts) return;
    const clamped = Math.max(0, Math.min(10000000, Math.floor(nextCount)));
    setBoostingHearts(true);
    try {
      await updateDoc(doc(db, 'announcements', selectedPost.id), {
        likeCount: clamped,
        updatedAt: serverTimestamp(),
      });
      setCustomHeartTarget('');
      onToast(
        isKm
          ? `បានកំណត់បេះដូងទៅ ${formatCompactCount(clamped)} រួចរាល់!`
          : `Updated post hearts to ${formatCompactCount(clamped)}.`,
      );
    } catch (err) {
      onToast(isKm ? 'មិនអាចកំណត់បេះដូងបានទេ។' : 'Failed to update hearts.');
      console.error('Admin heart boost error:', err);
    } finally {
      setBoostingHearts(false);
    }
  };

  const handleRegenerateDrafts = (nextTone: CommentPresetTone = tone, nextQty: number = draftCount) => {
    setTone(nextTone);
    setDraftCount(nextQty);
    setDrafts(generatePresetComments(nextTone, nextQty, Date.now() + Math.floor(Math.random() * 10000)));
  };

  const handleUpdateDraft = (id: string, patch: Partial<PresetCommentDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const handleCycleAvatar = (id: string, currentUrl: string) => {
    const idx = COMMUNITY_PERSONAS.findIndex((p) => p.avatar === currentUrl);
    const next = COMMUNITY_PERSONAS[(idx + 1) % COMMUNITY_PERSONAS.length];
    handleUpdateDraft(id, { authorPhotoUrl: next.avatar, authorName: next.name });
  };

  const handlePublishDrafts = async () => {
    if (!selectedPost || publishingDrafts) return;
    const uid = auth.currentUser?.uid;
    if (!uid) {
      onToast(isKm ? 'សូមចូលគណនី Admin ជាមុន។' : 'Please sign in as admin first.');
      return;
    }
    const validDrafts = drafts.filter((d) => d.authorName.trim() && d.text.trim());
    if (validDrafts.length === 0) {
      onToast(
        isKm
          ? 'សូមបញ្ចូលឈ្មោះ និងសារយ៉ាងតិច ១ មតិ។'
          : 'Please fill in at least one comment name and text.',
      );
      return;
    }

    setPublishingDrafts(true);
    try {
      const batch = writeBatch(db);
      for (const d of validDrafts) {
        const cmtId = generateCommentId();
        const cmtRef = doc(db, 'announcements', selectedPost.id, 'comments', cmtId);
        batch.set(cmtRef, {
          id: cmtId,
          postId: selectedPost.id,
          authorUid: uid,
          authorName: d.authorName.trim().slice(0, 80),
          authorPhotoUrl: d.authorPhotoUrl.trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_AUTHOR_PHOTO),
          isOwner: false,
          isSample: true,
          likeCount: Math.max(0, Math.min(1000000, Math.floor(Number(d.likeCount) || 0))),
          text: d.text.trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_COMMENT),
          createdAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'announcements', selectedPost.id), {
        commentCount: increment(validDrafts.length),
      });
      await batch.commit();

      onToast(
        isKm
          ? `បានបង្ហោះមតិ ${validDrafts.length} រួចរាល់!`
          : `Published ${validDrafts.length} comments!`,
      );
      handleRegenerateDrafts(tone, draftCount);
    } catch (err) {
      onToast(isKm ? 'មិនអាចបង្ហោះមតិបានទេ។' : 'Failed to publish comments.');
      console.error('Publish draft comments error:', err);
    } finally {
      setPublishingDrafts(false);
    }
  };

  const handleBoostCommentHearts = async (cmt: AnnouncementComment, delta: number) => {
    if (!selectedPost) return;
    try {
      await updateDoc(doc(db, 'announcements', selectedPost.id, 'comments', cmt.id), {
        likeCount: Math.max(0, Math.min(1000000, (cmt.likeCount ?? 0) + delta)),
      });
      onToast(isKm ? `បានបន្ថែម +${delta} បេះដូងលើមតិ!` : `Added +${delta} hearts.`);
    } catch (err) {
      onToast(isKm ? 'មិនអាចបន្ថែមបេះដូងបានទេ។' : 'Could not update comment hearts.');
      console.error('Boost comment hearts error:', err);
    }
  };

  const handleDeleteComment = async (cmt: AnnouncementComment) => {
    if (!selectedPost) return;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'announcements', selectedPost.id, 'comments', cmt.id));
      batch.update(doc(db, 'announcements', selectedPost.id), {
        commentCount: increment(-1),
      });
      await batch.commit();
      onToast(isKm ? 'បានលុបមតិ។' : 'Comment deleted.');
    } catch (err) {
      onToast(isKm ? 'មិនអាចលុបមតិបានទេ។' : 'Could not delete comment.');
      console.error('Delete comment error:', err);
    }
  };

  return (
    <div className="mt-6 space-y-5">
      {/* Friendly honest recommendation note */}
      <div className="rounded-[24px] border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-xs leading-relaxed text-[#1E3A8A] dark:border-blue-500/35 dark:bg-blue-950/35 dark:text-blue-200">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-blue-300" />
          <div>
            <div className="font-bold">
              {isKm
                ? 'គន្លឹះកសាងទំនុកចិត្តរយៈពេលវែង'
                : 'Tip for lasting customer trust'}
            </div>
            <p className="mt-0.5 opacity-90">
              {isKm
                ? 'ឧបករណ៍នេះជួយឱ្យអត្ថបទថ្មីមើលទៅរស់រវើក និងទាក់ទាញការចូលអាន។ ដើម្បីឱ្យអតិថិជនជឿជាក់រយៈពេលវែង សូមរួមបញ្ចូលជាមួយការបញ្ចេញមតិ និងបទពិសោធន៍ពិតពីអតិថិជនផងដែរ។'
                : 'Use these starter controls to keep new posts lively and readable. For lasting credibility, pair them with genuine feedback and real customer stories.'}
            </p>
          </div>
        </div>
      </div>

      {/* Post Picker */}
      <div className="rounded-[26px] border border-[#F3C4D8] bg-white p-5 sm:p-6 dark:border-[#2A2A3B] dark:bg-[#15151E]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF0F6] text-[#D81B68] dark:bg-[#2B1726] dark:text-[#FF85B8]">
              <Megaphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#2A1121] dark:text-white">
                {isKm ? 'គ្រប់គ្រងបេះដូង & មតិអត្ថបទ' : 'Post Hearts & Comment Manager'}
              </h2>
              <p className="text-xs text-[#6E455C] dark:text-zinc-400">
                {isKm
                  ? 'ជ្រើសអត្ថបទមួយដើម្បីកែបេះដូង បង្កើតមតិចម្រុះ ឬគ្រប់គ្រងមតិដែលមានស្រាប់។'
                  : 'Select an announcement to adjust hearts, draft community comments, or manage live replies.'}
              </p>
            </div>
          </div>

          {onOpenAnnouncements && (
            <button
              type="button"
              onClick={onOpenAnnouncements}
              className="btn-glass-top inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#7D1844] dark:text-pink-200"
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span>{isKm ? 'ទៅទំព័រផ្សព្វផ្សាយ' : 'Open Feed'}</span>
            </button>
          )}
        </div>

        {loadingPosts ? (
          <div className="mt-5 flex items-center gap-2 text-xs text-[#7B4D66] dark:text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{isKm ? 'កំពុងទាញអត្ថបទ...' : 'Loading posts...'}</span>
          </div>
        ) : posts.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#EAC0D4] p-8 text-center text-xs text-[#7B4D66] dark:border-[#303044] dark:text-zinc-400">
            {isKm
              ? 'មិនទាន់មានអត្ថបទផុសនៅឡើយទេ។ សូមបង្កើតអត្ថបទដំបូងនៅទំព័រ "ផ្សព្វផ្សាយ"!'
              : 'No announcements found yet. Create your first post in News!'}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => {
              const active = post.id === selectedPostId;
              const tagMeta = getTagMeta(post.tag);
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setSelectedPostId(post.id)}
                  className={`cursor-pointer rounded-2xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-[#D81B68] bg-[#FFF0F6] shadow-xs dark:border-[#FF5B9E] dark:bg-[#2B1726]'
                      : 'border-[#F2DCE6] bg-[#FFFBFD] hover:border-[#E5A9C4] dark:border-[#2A2A3B] dark:bg-[#1B1B27]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${tagMeta.badgeClass}`}>
                      {isKm ? tagMeta.labelKm : tagMeta.labelEn}
                    </span>
                    <span className="text-[10px] text-[#8E6A7D] dark:text-zinc-400">
                      {formatAnnouncementTime(post.createdAtIso, isKm)}
                    </span>
                  </div>
                  <div className="mt-2 line-clamp-2 text-xs font-extrabold text-[#2A1121] dark:text-white">
                    {post.title}
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-[11px] font-bold text-[#6E455C] dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1 text-[#E11D48] dark:text-rose-400">
                      <Heart className="h-3.5 w-3.5 fill-current" />
                      {formatCompactCount(post.likeCount)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="h-3.5 w-3.5" />
                      {formatCompactCount(post.commentCount)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {selectedPost && (
        <>
          {/* Heart Counter Booster */}
          <div className="rounded-[26px] border border-[#F3C4D8] bg-white p-5 sm:p-6 dark:border-[#2A2A3B] dark:bg-[#15151E]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF1F2] text-[#E11D48] dark:bg-rose-950/50 dark:text-rose-400">
                  <Heart className="h-5 w-5 fill-current" />
                </span>
                <div>
                  <h3 className="font-display text-base font-extrabold text-[#2A1121] dark:text-white">
                    {isKm ? 'បន្ថែម / កំណត់ចំនួនបេះដូង' : 'Adjust Post Hearts'}
                  </h3>
                  <p className="text-xs text-[#6E455C] dark:text-zinc-400">
                    {isKm ? 'អត្ថបទ៖' : 'Post:'}{' '}
                    <span className="font-bold text-[#2A1121] dark:text-zinc-200">
                      {selectedPost.title}
                    </span>
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#FDA4AF] bg-[#FFF1F2] px-4 py-2 text-right dark:border-rose-500/40 dark:bg-rose-950/40">
                <div className="text-[10px] font-bold text-[#BE123C] dark:text-rose-300">
                  {isKm ? 'បេះដូងបច្ចុប្បន្ន' : 'Current Hearts'}
                </div>
                <div className="font-display text-xl font-black tabular-nums text-[#E11D48] dark:text-rose-300">
                  {selectedPost.likeCount.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {HEART_PRESETS.map((add) => (
                <button
                  key={add}
                  type="button"
                  disabled={boostingHearts}
                  onClick={() => void handleSetHearts(selectedPost.likeCount + add)}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border border-[#FBCFE8] bg-[#FFF0F6] px-3.5 text-xs font-extrabold text-[#C9145C] transition-colors hover:bg-[#FFE0ED] disabled:opacity-50 dark:border-pink-500/35 dark:bg-pink-950/40 dark:text-pink-300 dark:hover:bg-pink-950/60"
                >
                  <Heart className="h-3.5 w-3.5 fill-current" />
                  <span>+{add >= 1000 ? `${add / 1000}K` : add}</span>
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseInt(customHeartTarget, 10);
                if (!Number.isNaN(parsed) && parsed >= 0) {
                  void handleSetHearts(parsed);
                }
              }}
              className="mt-4 flex flex-wrap items-center gap-2.5"
            >
              <input
                type="number"
                min={0}
                max={10000000}
                value={customHeartTarget}
                onChange={(e) => setCustomHeartTarget(e.target.value)}
                placeholder={isKm ? 'កំណត់លេខបេះដូងផ្ទាល់ (ឧ. 350)' : 'Exact heart count (e.g. 350)'}
                className="min-h-[42px] w-full max-w-xs rounded-xl border border-[#EAC0D4] bg-[#FFFBFD] px-3.5 text-sm font-bold tabular-nums text-[#2A1121] focus:border-[#D81B68] focus:outline-none dark:border-[#303044] dark:bg-[#1C1C28] dark:text-white"
              />
              <button
                type="submit"
                disabled={boostingHearts || customHeartTarget.trim() === ''}
                className="btn-hd-primary inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold text-white disabled:opacity-50"
              >
                {boostingHearts ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Heart className="h-3.5 w-3.5 fill-current" />
                )}
                <span>{isKm ? 'កំណត់ចំនួន' : 'Set Exact'}</span>
              </button>
            </form>
          </div>

          {/* Preset / Community Comment Generator */}
          <div className="rounded-[26px] border border-[#F3C4D8] bg-white p-5 sm:p-6 dark:border-[#2A2A3B] dark:bg-[#15151E]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F5F3FF] text-[#6D28D9] dark:bg-violet-950/50 dark:text-violet-300">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-base font-extrabold text-[#2A1121] dark:text-white">
                    {isKm ? 'បង្កើតមតិយោបល់ស្វ័យប្រវត្តិ (Editable)' : 'Preset Comment Generator'}
                  </h3>
                  <p className="text-xs text-[#6E455C] dark:text-zinc-400">
                    {isKm
                      ? 'បង្កើតឈ្មោះ រូបភាព និងសារខុសៗគ្នា — បងអាចកែមុននឹងចុចបង្ហោះ។'
                      : 'Generates diverse names, avatars, and comments you can edit before publishing.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleRegenerateDrafts(tone, draftCount)}
                className="btn-glass-top inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#6D28D9] dark:text-violet-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{isKm ? 'បង្កើតឈុតថ្មី' : 'Regenerate'}</span>
              </button>
            </div>

            {/* Tone + Quantity selector */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(TONE_LABELS) as CommentPresetTone[]).map((tKey) => {
                  const meta = TONE_LABELS[tKey];
                  const active = tone === tKey;
                  return (
                    <button
                      key={tKey}
                      type="button"
                      onClick={() => handleRegenerateDrafts(tKey, draftCount)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                        active
                          ? 'border-[#D81B68] bg-[#D81B68] text-white'
                          : 'border-[#EBD2DE] bg-[#FFFBFD] text-[#5C3147] hover:border-[#D81B68]/50 dark:border-[#2E2E42] dark:bg-[#1C1C28] dark:text-zinc-300'
                      }`}
                    >
                      <span>{meta.emoji}</span>
                      <span>{isKm ? meta.km : meta.en}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs font-bold text-[#5C3147] dark:text-zinc-300">
                <span>{isKm ? 'ចំនួន៖' : 'Count:'}</span>
                {[1, 3, 5, 8, 10].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => handleRegenerateDrafts(tone, qty)}
                    className={`h-8 w-8 cursor-pointer rounded-lg border font-display text-xs font-extrabold ${
                      draftCount === qty
                        ? 'border-[#D81B68] bg-[#FFF0F6] text-[#C9145C] dark:border-[#FF5B9E] dark:bg-[#2B1726] dark:text-[#FF85B8]'
                        : 'border-[#EBD2DE] bg-white text-[#5C3147] dark:border-[#2E2E42] dark:bg-[#1C1C28] dark:text-zinc-300'
                    }`}
                  >
                    {qty}
                  </button>
                ))}
              </div>
            </div>

            {/* Editable draft rows */}
            <div className="mt-4 space-y-2.5">
              {drafts.map((d, idx) => (
                <div
                  key={d.id}
                  className="flex flex-col gap-2.5 rounded-2xl border border-[#F2DCE6] bg-[#FFFBFD] p-3 sm:flex-row sm:items-start dark:border-[#2A2A3B] dark:bg-[#1C1C28]"
                >
                  <button
                    type="button"
                    title={isKm ? 'ចុចប្ដូររូប & ឈ្មោះ' : 'Click to swap persona'}
                    onClick={() => handleCycleAvatar(d.id, d.authorPhotoUrl)}
                    className="shrink-0 cursor-pointer self-start rounded-full transition-transform hover:scale-105"
                  >
                    <SafeAvatar
                      src={d.authorPhotoUrl}
                      alt={d.authorName}
                      className="h-10 w-10 rounded-full object-cover ring-2 ring-[#EAC0D4] dark:ring-white/15"
                      fallback={
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FFF0F6] text-xs font-black text-[#C9145C]">
                          {idx + 1}
                        </div>
                      }
                    />
                  </button>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={80}
                        value={d.authorName}
                        onChange={(e) => handleUpdateDraft(d.id, { authorName: e.target.value })}
                        placeholder={isKm ? 'ឈ្មោះអ្នកខមមិន' : 'Display name'}
                        className="min-h-[34px] flex-1 rounded-xl border border-[#EBC7D9] bg-white px-3 text-xs font-bold text-[#2A1121] focus:border-[#D81B68] focus:outline-none dark:border-[#303044] dark:bg-[#14141D] dark:text-white"
                      />
                      <div className="flex items-center gap-1 rounded-xl border border-[#FBCFE8] bg-white px-2.5 py-1 dark:border-rose-500/30 dark:bg-[#14141D]">
                        <Heart className="h-3.5 w-3.5 fill-[#FE2C55] text-[#FE2C55]" />
                        <input
                          type="number"
                          min={0}
                          max={10000}
                          value={d.likeCount}
                          onChange={(e) =>
                            handleUpdateDraft(d.id, {
                              likeCount: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                            })
                          }
                          aria-label="Initial comment likes"
                          className="w-12 bg-transparent text-xs font-bold tabular-nums text-[#2A1121] focus:outline-none dark:text-white"
                        />
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      maxLength={ANNOUNCEMENT_LIMITS.MAX_COMMENT}
                      value={d.text}
                      onChange={(e) => handleUpdateDraft(d.id, { text: e.target.value })}
                      placeholder={
                        isKm ? 'សរសេរ ឬកែសារមតិយោបល់នៅទីនេះ...' : 'Write or edit comment text...'
                      }
                      className="w-full rounded-xl border border-[#EBC7D9] bg-white px-3 py-2 text-xs leading-relaxed text-[#2A1121] focus:border-[#D81B68] focus:outline-none dark:border-[#303044] dark:bg-[#14141D] dark:text-zinc-100"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={publishingDrafts}
                onClick={() => void handlePublishDrafts()}
                className="btn-hd-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl px-6 text-xs font-extrabold text-white disabled:opacity-55"
              >
                {publishingDrafts ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>
                  {isKm
                    ? `បង្ហោះមតិទាំង ${drafts.filter((d) => d.text.trim()).length} ចូលអត្ថបទ`
                    : `Publish ${drafts.filter((d) => d.text.trim()).length} Comments`}
                </span>
              </button>
            </div>
          </div>

          {/* Existing Comments Management */}
          <div className="rounded-[26px] border border-[#F3C4D8] bg-white p-5 sm:p-6 dark:border-[#2A2A3B] dark:bg-[#15151E]">
            <h3 className="font-display text-base font-extrabold text-[#2A1121] dark:text-white">
              {isKm
                ? `មតិដែលមានស្រាប់ (${existingComments.length})`
                : `Existing Comments (${existingComments.length})`}
            </h3>

            {commentsLoading ? (
              <div className="mt-4 flex items-center gap-2 text-xs text-[#7B4D66] dark:text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isKm ? 'កំពុងទាញ...' : 'Loading...'}</span>
              </div>
            ) : existingComments.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-[#EAC0D4] py-6 text-center text-xs text-[#7B4D66] dark:border-[#303044] dark:text-zinc-400">
                {isKm ? 'មិនទាន់មានមតិលើអត្ថបទនេះទេ។' : 'No comments on this post yet.'}
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {existingComments.map((cmt) => (
                  <div
                    key={cmt.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#F2DCE6] bg-[#FFFBFD] p-3 dark:border-[#2A2A3B] dark:bg-[#1C1C28]"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <SafeAvatar
                        src={cmt.authorPhotoUrl}
                        alt={cmt.authorName}
                        className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#EAC0D4]"
                        fallback={
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFF0F6] text-[10px] font-black text-[#C9145C]">
                            {cmt.authorName.slice(0, 1).toUpperCase()}
                          </div>
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-extrabold text-[#2A1121] dark:text-white">
                            {cmt.authorName}
                          </span>
                          {cmt.isSample && (
                            <span className="rounded-md bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                              preset
                            </span>
                          )}
                          <span className="text-[10px] text-[#8E6A7D] dark:text-zinc-400">
                            {formatAnnouncementTime(cmt.createdAtIso, isKm)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-[#4A2E3D] dark:text-zinc-300">
                          {cmt.text}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFF1F2] px-2 py-1 text-[11px] font-extrabold text-[#E11D48] dark:bg-rose-950/50 dark:text-rose-300">
                        <Heart className="h-3 w-3 fill-current" />
                        {formatCompactCount(cmt.likeCount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleBoostCommentHearts(cmt, 10)}
                        className="cursor-pointer rounded-lg border border-[#FBCFE8] bg-white px-2 py-1 text-[10px] font-extrabold text-[#C9145C] hover:bg-[#FFF0F6] dark:border-pink-500/35 dark:bg-[#14141D] dark:text-pink-300"
                      >
                        +10
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBoostCommentHearts(cmt, 50)}
                        className="cursor-pointer rounded-lg border border-[#FBCFE8] bg-white px-2 py-1 text-[10px] font-extrabold text-[#C9145C] hover:bg-[#FFF0F6] dark:border-pink-500/35 dark:bg-[#14141D] dark:text-pink-300"
                      >
                        +50
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteComment(cmt)}
                        aria-label={isKm ? 'លុបមតិ' : 'Delete comment'}
                        className="cursor-pointer rounded-lg p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2] dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
