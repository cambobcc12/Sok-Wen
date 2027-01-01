import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  AlertCircle,
  Heart,
  Image as ImageIcon,
  Info,
  Loader2,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Video,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ANNOUNCEMENT_LIMITS,
  formatAnnouncementTime,
  generateCommentId,
  getTagMeta,
  type AnnouncementComment,
  type AnnouncementMedia,
  type AnnouncementPost,
  type AnnouncementTag,
} from '../utils/announcements';
import {
  buildVariedAvatarUrl,
  computeNaturalCommentLikes,
  formatCompactCount,
} from '../utils/communityPresets';
import { SafeAvatar } from './SafeAvatar';

interface AdminEngagementToolProps {
  isKm: boolean;
  onToast: (message: string) => void;
  onOpenAnnouncements?: () => void;
}

type AiVibeKey = 'funny_personal' | 'mixed' | 'praise' | 'questions';
type AiLangKey = 'bilingual' | 'km' | 'en';

interface GeneratedDraftRow {
  id: string;
  authorName: string;
  authorPhotoUrl: string;
  text: string;
  likeCount: number;
  language: 'km' | 'en';
  tone: 'funny' | 'personal' | 'praise' | 'question' | 'custom';
}

const HEART_PRESETS = [100, 500, 1000, 5000, 10000];
const COMMENT_COUNT_PRESETS = [10, 25, 50, 100, 200, 300, 400];
const AI_CHUNK_SIZE = 25;
const FIRESTORE_BATCH_SIZE = 80;

const VIBE_OPTIONS: Array<{ id: AiVibeKey; km: string; en: string; emoji: string }> = [
  { id: 'funny_personal', km: 'កំប្លែង & ផ្ទាល់ខ្លួន', en: 'Funny & Personal', emoji: '😂' },
  { id: 'mixed', km: 'ចម្រុះធម្មជាតិ', en: 'Natural Mix', emoji: '✨' },
  { id: 'praise', km: 'សរសើរ & គាំទ្រ', en: 'Supportive', emoji: '❤️' },
  { id: 'questions', km: 'សំណួរចង់ដឹង', en: 'Questions', emoji: '❓' },
];

const LANG_OPTIONS: Array<{ id: AiLangKey; km: string; en: string }> = [
  { id: 'bilingual', km: 'ខ្មែរ + English (ចម្រុះ)', en: 'Khmer + English' },
  { id: 'km', km: 'ខ្មែរសុទ្ធ', en: 'Khmer Only' },
  { id: 'en', km: 'English Only', en: 'English Only' },
];

function docToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function parseMediaList(raw: unknown): AnnouncementMedia[] {
  if (!Array.isArray(raw)) return [];
  const out: AnnouncementMedia[] = [];
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const type = rec.type === 'video' ? 'video' : 'image';
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    if (!url) continue;
    out.push({
      type,
      url,
      caption: typeof rec.caption === 'string' ? rec.caption.trim() : undefined,
    });
  }
  return out;
}

function makeUniqueCommentId(index: number): string {
  return `${generateCommentId()}_${index.toString(36)}`.slice(0, 60);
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

  // AI contextual comment generation state
  const [vibe, setVibe] = useState<AiVibeKey>('funny_personal');
  const [language, setLanguage] = useState<AiLangKey>('bilingual');
  const [targetCount, setTargetCount] = useState<number>(50);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [genProgress, setGenProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [genError, setGenError] = useState<string>('');
  const [lastUsedImage, setLastUsedImage] = useState(false);
  const cancelGenRef = useRef(false);

  // Draft list + preview toggle (keeps 400 rows snappy)
  const [drafts, setDrafts] = useState<GeneratedDraftRow[]>([]);
  const [showAllDrafts, setShowAllDrafts] = useState(false);
  const [publishingDrafts, setPublishingDrafts] = useState(false);
  const [publishProgress, setPublishProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

  // Existing comments management for selected post
  const [existingComments, setExistingComments] = useState<AnnouncementComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [deletingAllSamples, setDeletingAllSamples] = useState(false);

  // Load announcements list (including media so AI sees post image/video context!)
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
            tag: String(data.tag ?? 'news') as AnnouncementTag,
            pinned: Boolean(data.pinned),
            media: parseMediaList(data.media),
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

  // Load existing comments for selected post (up to 150 so we avoid repeating them!)
  useEffect(() => {
    if (!selectedPostId) {
      setExistingComments([]);
      return;
    }
    setCommentsLoading(true);
    setGenError('');
    const q = query(
      collection(db, 'announcements', selectedPostId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(150),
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

  const draftStats = useMemo(() => {
    let km = 0;
    let en = 0;
    let funny = 0;
    for (const d of drafts) {
      if (d.language === 'km') km += 1;
      else en += 1;
      if (d.tone === 'funny') funny += 1;
    }
    return { km, en, funny };
  }, [drafts]);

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

  const handleSelectPost = (postId: string) => {
    if (postId === selectedPostId) return;
    cancelGenRef.current = true;
    setSelectedPostId(postId);
    setDrafts([]);
    setShowAllDrafts(false);
    setGenError('');
    setLastUsedImage(false);
  };

  const handleGenerateWithAi = async () => {
    if (!selectedPost || generatingAi) return;
    const idToken = (await auth.currentUser?.getIdToken()) ?? '';
    if (!idToken) {
      onToast(isKm ? 'សូមចូលគណនី Admin ជាមុន។' : 'Please sign in as admin first.');
      return;
    }

    const total = Math.max(1, Math.min(400, Math.floor(targetCount)));
    cancelGenRef.current = false;
    setGeneratingAi(true);
    setGenError('');
    setGenProgress({ done: 0, total });
    setDrafts([]);
    setShowAllDrafts(false);
    setLastUsedImage(false);

    const firstInlineImage = selectedPost.media.find(
      (m) => m.type === 'image' && /^data:image\/(webp|png|jpeg|jpg|gif);base64,/i.test(m.url),
    );
    const hasVideo = selectedPost.media.some((m) => m.type === 'video');
    const mediaCaptions = selectedPost.media
      .map((m) => m.caption?.trim() || '')
      .filter(Boolean);

    const collected: GeneratedDraftRow[] = [];
    const avoidTexts: string[] = existingComments
      .map((c) => c.text.slice(0, 120))
      .filter(Boolean)
      .slice(0, 45);
    const seenKeys = new Set<string>(
      avoidTexts.map((t) => t.toLowerCase().replace(/\s+/g, '')),
    );

    const salt = Date.now();
    let batchIdx = 1;
    let emptyStreak = 0;

    try {
      while (collected.length < total && !cancelGenRef.current && batchIdx <= 24) {
        const remaining = total - collected.length;
        const askCount = Math.min(AI_CHUNK_SIZE, remaining);

        const resp = await fetch('/api/admin/generate-comments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            title: selectedPost.title,
            body: selectedPost.body.slice(0, 4000),
            tag: selectedPost.tag,
            mediaCaptions,
            hasVideo,
            imageDataUrl: batchIdx === 1 || batchIdx % 3 === 0 ? firstInlineImage?.url : undefined,
            count: askCount,
            vibe,
            language,
            avoidTexts: avoidTexts.slice(-85),
            batchIndex: batchIdx,
          }),
        });

        const payload = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          usedImage?: boolean;
          comments?: Array<{
            authorName: string;
            text: string;
            language: 'km' | 'en';
            tone: 'funny' | 'personal' | 'praise' | 'question';
          }>;
        };

        if (!resp.ok || !payload.ok) {
          throw new Error(payload.error || `AI request failed (${resp.status})`);
        }

        if (payload.usedImage) setLastUsedImage(true);

        const items = Array.isArray(payload.comments) ? payload.comments : [];
        let addedThisBatch = 0;

        for (const item of items) {
          if (collected.length >= total) break;
          const normKey = item.text.toLowerCase().replace(/\s+/g, '').trim();
          if (!normKey || seenKeys.has(normKey)) continue;
          seenKeys.add(normKey);
          avoidTexts.push(item.text.slice(0, 120));

          const globalIdx = collected.length;
          collected.push({
            id: `ai_${salt.toString(36)}_${globalIdx}`,
            authorName: item.authorName,
            authorPhotoUrl: buildVariedAvatarUrl(item.authorName, globalIdx, salt),
            text: item.text,
            likeCount: computeNaturalCommentLikes(globalIdx, total, item.tone),
            language: item.language,
            tone: item.tone,
          });
          addedThisBatch += 1;
        }

        // Update UI incrementally so admin sees fresh comments streaming in!
        setDrafts([...collected]);
        setGenProgress({ done: collected.length, total });

        if (addedThisBatch === 0) {
          emptyStreak += 1;
          if (emptyStreak >= 2) break;
        } else {
          emptyStreak = 0;
        }
        batchIdx += 1;
      }

      if (collected.length > 0) {
        onToast(
          isKm
            ? `AI បានបង្កើតមតិថ្មីៗមិនជាន់គ្នា ${collected.length} រួចរាល់!`
            : `AI generated ${collected.length} unique comments!`,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate comments with AI.';
      setGenError(msg);
      onToast(isKm ? 'មានបញ្ហាក្នុងការបង្កើតមតិដោយ AI' : 'AI generation error');
      console.error('AI comment generation error:', err);
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleAddManualDraft = () => {
    const salt = Date.now();
    const idx = drafts.length;
    setDrafts((prev) => [
      {
        id: `manual_${salt.toString(36)}_${idx}`,
        authorName: isKm ? 'សមាជិក Sakura' : 'Sakura Member',
        authorPhotoUrl: buildVariedAvatarUrl('Member', idx, salt),
        text: '',
        likeCount: Math.floor(Math.random() * 18) + 2,
        language: isKm ? 'km' : 'en',
        tone: 'custom',
      },
      ...prev,
    ]);
  };

  const handleUpdateDraft = (id: string, patch: Partial<GeneratedDraftRow>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const handleRemoveDraft = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
  };

  const handleShuffleAvatar = (id: string, name: string, idx: number) => {
    const salt = Date.now() + Math.floor(Math.random() * 9999);
    handleUpdateDraft(id, { authorPhotoUrl: buildVariedAvatarUrl(name, idx, salt) });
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
          ? 'សូមបង្កើត ឬបញ្ចូលសារយ៉ាងតិច ១ មតិ។'
          : 'Generate or enter at least one comment first.',
      );
      return;
    }

    setPublishingDrafts(true);
    setPublishProgress({ done: 0, total: validDrafts.length });
    let publishedCount = 0;

    try {
      for (let start = 0; start < validDrafts.length; start += FIRESTORE_BATCH_SIZE) {
        const chunk = validDrafts.slice(start, start + FIRESTORE_BATCH_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((d, idx) => {
          const cmtId = makeUniqueCommentId(start + idx);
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
        });
        batch.update(doc(db, 'announcements', selectedPost.id), {
          commentCount: increment(chunk.length),
        });
        await batch.commit();
        publishedCount += chunk.length;
        setPublishProgress({ done: publishedCount, total: validDrafts.length });
      }

      onToast(
        isKm
          ? `បានបង្ហោះមតិថ្មីៗ ${publishedCount} ចូលអត្ថបទជោគជ័យ!`
          : `Published ${publishedCount} comments successfully!`,
      );
      setDrafts([]);
      setShowAllDrafts(false);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : '';
      onToast(
        isKm
          ? `មិនអាចបង្ហោះមតិបានទេ${publishedCount > 0 ? ` (បានចូល ${publishedCount})` : ''}។`
          : `Could not publish comments${errMsg ? `: ${errMsg}` : '.'}`,
      );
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
      if (selectedPost.commentCount > 0) {
        batch.update(doc(db, 'announcements', selectedPost.id), {
          commentCount: increment(-1),
        });
      }
      await batch.commit();
      onToast(isKm ? 'បានលុបមតិ។' : 'Comment deleted.');
    } catch (err) {
      onToast(isKm ? 'មិនអាចលុបមតិបានទេ។' : 'Could not delete comment.');
      console.error('Delete comment error:', err);
    }
  };

  const handleClearAiCommentsOnPost = async () => {
    if (!selectedPost || deletingAllSamples) return;
    const samples = existingComments.filter((c) => c.isSample);
    if (samples.length === 0) return;
    setDeletingAllSamples(true);
    try {
      let removed = 0;
      for (let start = 0; start < samples.length; start += FIRESTORE_BATCH_SIZE) {
        const chunk = samples.slice(start, start + FIRESTORE_BATCH_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((c) => {
          batch.delete(doc(db, 'announcements', selectedPost.id, 'comments', c.id));
        });
        const nextCount = Math.max(0, selectedPost.commentCount - removed - chunk.length);
        batch.update(doc(db, 'announcements', selectedPost.id), {
          commentCount: nextCount,
        });
        await batch.commit();
        removed += chunk.length;
      }
      onToast(
        isKm ? `បានសម្អាតមតិ AI ${removed} ចេញពីផុសនេះ។` : `Cleared ${removed} generated comments.`,
      );
    } catch (err) {
      onToast(isKm ? 'មិនអាចសម្អាតមតិបានទេ។' : 'Could not clear comments.');
      console.error('Clear sample comments error:', err);
    } finally {
      setDeletingAllSamples(false);
    }
  };

  const displayedDrafts = showAllDrafts ? drafts : drafts.slice(0, 25);
  const sampleCountOnPost = existingComments.filter((c) => c.isSample).length;

  return (
    <div className="mt-6 space-y-5">
      {/* Friendly guidance note */}
      <div className="rounded-[24px] border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-xs leading-relaxed text-[#1E3A8A] dark:border-blue-500/35 dark:bg-blue-950/35 dark:text-blue-200">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-blue-300" />
          <div>
            <div className="font-bold">
              {isKm ? 'AI បង្កើតមតិថ្មីតាមផុស & រូបភាពនីមួយៗ' : 'Context-Aware AI Comments'}
            </div>
            <p className="mt-0.5 opacity-90">
              {isKm
                ? 'រាល់ពេលបងចុចលើផុសណាមួយ AI នឹងអានអត្ថបទ និងរូបភាព/វីដេអូនៃផុសនោះ ដើម្បីបង្កើតមតិកំប្លែង ផ្ទាល់ខ្លួន ចម្រុះភាសាខ្មែរ និងអង់គ្លេស ដោយមិនជាន់មតិគ្នាឡើយ។'
                : 'Each time you select a post, AI reads its text and attached image/video context to write fresh, non-repetitive Khmer and English comments.'}
            </p>
          </div>
        </div>
      </div>

      {/* Post Picker with thumbnails */}
      <div className="rounded-[26px] border border-[#E5E7EB] bg-white p-5 sm:p-6 dark:border-[#2A2A3B] dark:bg-[#15151E]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0052CC] dark:bg-[#2B1726] dark:text-[#60A5FA]">
              <Megaphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#0F172A] dark:text-white">
                {isKm ? 'ជ្រើសផុសដើម្បីបង្កើតមតិ AI & បេះដូង' : 'Pick a Post for AI Comments & Hearts'}
              </h2>
              <p className="text-xs text-[#475569] dark:text-zinc-400">
                {isKm
                  ? 'ចុចលើផុសណាមួយដើម្បីកែបេះដូង ឬឱ្យ AI បង្កើតមតិ 50–400 មិនជាន់គ្នា។'
                  : 'Select any post to adjust hearts or generate 50–400 unique contextual comments.'}
              </p>
            </div>
          </div>

          {onOpenAnnouncements && (
            <button
              type="button"
              onClick={onOpenAnnouncements}
              className="btn-glass-top inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#1E3A8A] dark:text-blue-200"
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span>{isKm ? 'ទៅទំព័រផ្សព្វផ្សាយ' : 'Open Feed'}</span>
            </button>
          )}
        </div>

        {loadingPosts ? (
          <div className="mt-5 flex items-center gap-2 text-xs text-[#64748B] dark:text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{isKm ? 'កំពុងទាញអត្ថបទ...' : 'Loading posts...'}</span>
          </div>
        ) : posts.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-[#64748B] dark:border-[#303044] dark:text-zinc-400">
            {isKm
              ? 'មិនទាន់មានអត្ថបទផុសនៅឡើយទេ។ សូមបង្កើតអត្ថបទដំបូងនៅទំព័រ "ផ្សព្វផ្សាយ"!'
              : 'No announcements found yet. Create your first post in News!'}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => {
              const active = post.id === selectedPostId;
              const tagMeta = getTagMeta(post.tag);
              const thumbImg = post.media.find((m) => m.type === 'image')?.url;
              const hasVid = post.media.some((m) => m.type === 'video');
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => handleSelectPost(post.id)}
                  className={`flex cursor-pointer gap-3 rounded-2xl border p-3 text-left transition-all ${
                    active
                      ? 'border-[#0052CC] bg-[#EFF6FF] shadow-xs dark:border-[#FF5B9E] dark:bg-[#2B1726]'
                      : 'border-[#F2DCE6] bg-[#FFFFFF] hover:border-[#E5A9C4] dark:border-[#2A2A3B] dark:bg-[#1B1B27]'
                  }`}
                >
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#F0D5E2] bg-[#FAF4F7] dark:border-[#2E2E42] dark:bg-[#13131B]">
                    {thumbImg ? (
                      <img src={thumbImg} alt="" className="h-full w-full object-contain" />
                    ) : hasVid ? (
                      <div className="flex h-full w-full items-center justify-center text-[#2563EB]">
                        <Video className="h-6 w-6" />
                      </div>
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#C98DA9]">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${tagMeta.badgeClass}`}>
                        {isKm ? tagMeta.labelKm : tagMeta.labelEn}
                      </span>
                      <span className="truncate text-[10px] text-[#64748B] dark:text-zinc-400">
                        {formatAnnouncementTime(post.createdAtIso, isKm)}
                      </span>
                    </div>
                    <div className="mt-1 line-clamp-2 text-xs font-extrabold text-[#0F172A] dark:text-white">
                      {post.title}
                    </div>
                    <div className="mt-1.5 flex items-center gap-3 text-[11px] font-bold text-[#475569] dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1 text-[#E11D48] dark:text-rose-400">
                        <Heart className="h-3 w-3 fill-current" />
                        {formatCompactCount(post.likeCount)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="h-3 w-3" />
                        {formatCompactCount(post.commentCount)}
                      </span>
                    </div>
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
          <div className="rounded-[26px] border border-[#E5E7EB] bg-white p-5 sm:p-6 dark:border-[#2A2A3B] dark:bg-[#15151E]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF1F2] text-[#E11D48] dark:bg-rose-950/50 dark:text-rose-400">
                  <Heart className="h-5 w-5 fill-current" />
                </span>
                <div>
                  <h3 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white">
                    {isKm ? 'បន្ថែម / កំណត់ចំនួនបេះដូងផុស' : 'Adjust Post Hearts'}
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-zinc-400">
                    {isKm ? 'ផុស៖' : 'Post:'}{' '}
                    <span className="font-bold text-[#0F172A] dark:text-zinc-200">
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
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border border-[#FBCFE8] bg-[#EFF6FF] px-3.5 text-xs font-extrabold text-[#0052CC] transition-colors hover:bg-[#FFE0ED] disabled:opacity-50 dark:border-blue-500/35 dark:bg-pink-950/40 dark:text-blue-300 dark:hover:bg-pink-950/60"
                >
                  <Heart className="h-3.5 w-3.5 fill-current" />
                  <span>+{formatCompactCount(add)}</span>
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
                placeholder={isKm ? 'កំណត់លេខបេះដូងផ្ទាល់ (ឧ. 12500)' : 'Exact heart count (e.g. 12500)'}
                className="min-h-[42px] w-full max-w-xs rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-sm font-bold tabular-nums text-[#0F172A] focus:border-[#0052CC] focus:outline-none dark:border-[#303044] dark:bg-[#1C1C28] dark:text-white"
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

          {/* AI Context-Aware Comment Generator */}
          <div className="rounded-[26px] border border-[#DDD6FE] bg-white p-5 sm:p-6 dark:border-violet-500/35 dark:bg-[#15151E]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#0052CC] text-white shadow-sm">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white">
                    {isKm
                      ? 'AI បង្កើតមតិកំប្លែង & ផ្ទាល់ខ្លួន (មិនជាន់គ្នា)'
                      : 'AI Contextual Comment Generator'}
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-zinc-400">
                    {isKm
                      ? 'អានអត្ថបទ និងរូបភាព/វីដេអូផុសផ្ទាល់ · ឈ្មោះ & រូបប្រូហ្វាល់ចម្រុះ · 50–400 មតិ'
                      : 'Reads post text & media · Unique avatars & names · 50–400 varied comments'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddManualDraft}
                className="btn-glass-top inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#334155] dark:text-zinc-200"
              >
                <span>+ {isKm ? 'បន្ថែមមតិផ្ទាល់ខ្លួន' : 'Add manual'}</span>
              </button>
            </div>

            {/* Vibe selector */}
            <div className="mt-4 space-y-3">
              <div>
                <div className="mb-1.5 text-[11px] font-bold text-[#475569] dark:text-zinc-400">
                  {isKm ? 'ស្ទីលមតិយោបល់' : 'Comment Vibe'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {VIBE_OPTIONS.map((opt) => {
                    const active = vibe === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setVibe(opt.id)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                          active
                            ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                            : 'border-[#E2D8F2] bg-[#FAF8FF] text-[#4C1D95] hover:border-[#7C3AED]/50 dark:border-[#2E2E42] dark:bg-[#1C1C28] dark:text-zinc-300'
                        }`}
                      >
                        <span>{opt.emoji}</span>
                        <span>{isKm ? opt.km : opt.en}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Language selector */}
              <div>
                <div className="mb-1.5 text-[11px] font-bold text-[#475569] dark:text-zinc-400">
                  {isKm ? 'ភាសាអ្នកខមមិន' : 'Languages'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {LANG_OPTIONS.map((opt) => {
                    const active = language === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLanguage(opt.id)}
                        className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                          active
                            ? 'border-[#0052CC] bg-[#0052CC] text-white'
                            : 'border-[#EBD2DE] bg-[#FFFFFF] text-[#334155] hover:border-[#0052CC]/50 dark:border-[#2E2E42] dark:bg-[#1C1C28] dark:text-zinc-300'
                        }`}
                      >
                        {isKm ? opt.km : opt.en}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Large Quantity selector (10..400) */}
              <div>
                <div className="mb-1.5 text-[11px] font-bold text-[#475569] dark:text-zinc-400">
                  {isKm ? 'ចំនួនមតិដែលចង់ឱ្យ AI បង្កើត (រហូតដល់ 400)' : 'Number of AI Comments (up to 400)'}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {COMMENT_COUNT_PRESETS.map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      onClick={() => setTargetCount(qty)}
                      className={`min-h-[36px] cursor-pointer rounded-xl border px-3 font-display text-xs font-extrabold transition-colors ${
                        targetCount === qty
                          ? 'border-[#0052CC] bg-[#EFF6FF] text-[#0052CC] dark:border-[#FF5B9E] dark:bg-[#2B1726] dark:text-[#60A5FA]'
                          : 'border-[#EBD2DE] bg-white text-[#334155] dark:border-[#2E2E42] dark:bg-[#1C1C28] dark:text-zinc-300'
                      }`}
                    >
                      {qty}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={400}
                    value={targetCount}
                    onChange={(e) => {
                      const val = parseInt(e.target.value || '10', 10);
                      setTargetCount(Math.max(1, Math.min(400, Number.isNaN(val) ? 10 : val)));
                    }}
                    aria-label="Custom AI comment count"
                    className="min-h-[36px] w-20 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 text-center text-xs font-extrabold tabular-nums text-[#0F172A] focus:border-[#0052CC] focus:outline-none dark:border-[#303044] dark:bg-[#1C1C28] dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {!generatingAi ? (
                <button
                  type="button"
                  data-testid="ai-generate-comments-btn"
                  onClick={() => void handleGenerateWithAi()}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl bg-gradient-to-r from-[#7C3AED] via-[#B81674] to-[#0052CC] px-6 text-xs font-extrabold text-white shadow-md transition-transform active:scale-[0.98]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {isKm
                      ? `ឱ្យ AI បង្កើត ${targetCount} មតិឥឡូវនេះ`
                      : `Generate ${targetCount} Comments with AI`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    cancelGenRef.current = true;
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl border border-rose-400 bg-rose-50 px-5 text-xs font-extrabold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>{isKm ? 'បញ្ឈប់' : 'Stop'}</span>
                </button>
              )}

              {drafts.length > 0 && !generatingAi && (
                <button
                  type="button"
                  onClick={() => void handleGenerateWithAi()}
                  className="btn-glass-top inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-2xl px-4 text-xs font-bold text-[#6D28D9] dark:text-violet-300"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{isKm ? 'បង្កើតឈុតថ្មីផ្សេងទៀត' : 'Generate Fresh Set'}</span>
                </button>
              )}
            </div>

            {/* Live AI generation progress */}
            {generatingAi && (
              <div className="mt-4 rounded-2xl border border-violet-200 bg-violet-50/70 p-3.5 dark:border-violet-500/35 dark:bg-violet-950/30">
                <div className="flex items-center justify-between text-xs font-bold text-violet-900 dark:text-violet-200">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {isKm
                        ? `កំពុងឱ្យ AI អានផុស & បង្កើតមតិ... (${genProgress.done}/${genProgress.total})`
                        : `Generating unique comments... (${genProgress.done}/${genProgress.total})`}
                    </span>
                  </span>
                  <span className="tabular-nums">
                    {genProgress.total > 0
                      ? `${Math.round((genProgress.done / genProgress.total) * 100)}%`
                      : '0%'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-violet-200/80 dark:bg-violet-900/50">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#EC4899] transition-all duration-300"
                    style={{
                      width: `${genProgress.total > 0 ? Math.min(100, (genProgress.done / genProgress.total) * 100) : 5}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Honest AI error banner */}
            {genError && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{genError}</span>
              </div>
            )}

            {/* Summary & Publish bar */}
            {drafts.length > 0 && (
              <>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F2DCE6] bg-[#F8FAFC] px-4 py-3 dark:border-[#2E2E42] dark:bg-[#1C1C28]">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#4A263A] dark:text-zinc-200">
                    <span className="font-display text-sm font-black text-[#0052CC] dark:text-[#60A5FA]">
                      {drafts.length} {isKm ? 'មតិត្រៀមបង្ហោះ' : 'drafts ready'}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[10px] dark:bg-[#14141D]">
                      🇰🇭 {draftStats.km}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[10px] dark:bg-[#14141D]">
                      EN {draftStats.en}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[10px] dark:bg-[#14141D]">
                      😂 {draftStats.funny}
                    </span>
                    {lastUsedImage && (
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {isKm ? 'បានវិភាគរូបភាពផុស' : 'Image analyzed'}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="publish-ai-comments-btn"
                    disabled={publishingDrafts || generatingAi}
                    onClick={() => void handlePublishDrafts()}
                    className="btn-hd-primary inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-6 text-xs font-extrabold text-white disabled:opacity-55"
                  >
                    {publishingDrafts ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>
                      {publishingDrafts
                        ? `${isKm ? 'កំពុងបង្ហោះ' : 'Publishing'} ${publishProgress.done}/${publishProgress.total}`
                        : isKm
                          ? `បង្ហោះមតិទាំង ${drafts.filter((d) => d.text.trim()).length} ចូលផុស`
                          : `Publish ${drafts.filter((d) => d.text.trim()).length} Comments`}
                    </span>
                  </button>
                </div>

                {/* Editable draft rows (windowed to 25 by default so 400 rows stay fast) */}
                <div className="mt-3 space-y-2.5">
                  {displayedDrafts.map((d, idx) => (
                    <div
                      key={d.id}
                      className="flex flex-col gap-2.5 rounded-2xl border border-[#F2DCE6] bg-[#FFFFFF] p-3 sm:flex-row sm:items-start dark:border-[#2A2A3B] dark:bg-[#1C1C28]"
                    >
                      <button
                        type="button"
                        title={isKm ? 'ចុចប្ដូររូបប្រូហ្វាល់' : 'Click to randomize avatar'}
                        onClick={() => handleShuffleAvatar(d.id, d.authorName, idx)}
                        className="shrink-0 cursor-pointer self-start rounded-full transition-transform hover:scale-105"
                      >
                        <SafeAvatar
                          src={d.authorPhotoUrl}
                          alt={d.authorName}
                          className="h-10 w-10 rounded-full object-cover ring-2 ring-[#E2E8F0] dark:ring-white/15"
                          fallback={
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-black text-[#0052CC]">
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
                            className="min-h-[34px] min-w-[140px] flex-1 rounded-xl border border-[#EBC7D9] bg-white px-3 text-xs font-bold text-[#0F172A] focus:border-[#0052CC] focus:outline-none dark:border-[#303044] dark:bg-[#14141D] dark:text-white"
                          />
                          <span className="rounded-md bg-[#F5F3FF] px-2 py-1 text-[10px] font-bold text-[#6D28D9] dark:bg-violet-950/50 dark:text-violet-300">
                            {d.language === 'km' ? 'KM' : 'EN'} · {d.tone}
                          </span>
                          <div className="flex items-center gap-1 rounded-xl border border-[#FBCFE8] bg-white px-2.5 py-1 dark:border-rose-500/30 dark:bg-[#14141D]">
                            <Heart className="h-3.5 w-3.5 fill-[#FE2C55] text-[#FE2C55]" />
                            <input
                              type="number"
                              min={0}
                              max={100000}
                              value={d.likeCount}
                              onChange={(e) =>
                                handleUpdateDraft(d.id, {
                                  likeCount: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                                })
                              }
                              aria-label="Initial comment likes"
                              className="w-12 bg-transparent text-xs font-bold tabular-nums text-[#0F172A] focus:outline-none dark:text-white"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveDraft(d.id)}
                            aria-label="Remove draft"
                            className="cursor-pointer rounded-lg p-1.5 text-[#B91C1C]/80 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <textarea
                          rows={2}
                          maxLength={ANNOUNCEMENT_LIMITS.MAX_COMMENT}
                          value={d.text}
                          onChange={(e) => handleUpdateDraft(d.id, { text: e.target.value })}
                          placeholder={
                            isKm ? 'សរសេរ ឬកែសារមតិយោបល់នៅទីនេះ...' : 'Write or edit comment text...'
                          }
                          className="w-full rounded-xl border border-[#EBC7D9] bg-white px-3 py-2 text-xs leading-relaxed text-[#0F172A] focus:border-[#0052CC] focus:outline-none dark:border-[#303044] dark:bg-[#14141D] dark:text-zinc-100"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {drafts.length > 25 && (
                  <div className="mt-3 text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllDrafts((prev) => !prev)}
                      className="cursor-pointer rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-xs font-extrabold text-[#0052CC] hover:bg-[#EFF6FF] dark:border-[#303044] dark:bg-[#1C1C28] dark:text-[#60A5FA]"
                    >
                      {showAllDrafts
                        ? isKm ? 'បង្រួមបង្ហាញតែ 25 មតិដំបូង' : 'Show first 25 only'
                        : isKm
                          ? `បង្ហាញមតិទាំងអស់ (${drafts.length})`
                          : `Show all ${drafts.length} drafts`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Existing Comments Management */}
          <div className="rounded-[26px] border border-[#E5E7EB] bg-white p-5 sm:p-6 dark:border-[#2A2A3B] dark:bg-[#15151E]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white">
                {isKm
                  ? `មតិដែលមានស្រាប់ (${selectedPost.commentCount} · កំពុងបង្ហាញ ${existingComments.length})`
                  : `Existing Comments (${selectedPost.commentCount} total · showing ${existingComments.length})`}
              </h3>

              {sampleCountOnPost > 0 && (
                <button
                  type="button"
                  disabled={deletingAllSamples}
                  onClick={() => void handleClearAiCommentsOnPost()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {deletingAllSamples ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isKm
                      ? `លុបមតិ AI (${sampleCountOnPost})`
                      : `Clear AI comments (${sampleCountOnPost})`}
                  </span>
                </button>
              )}
            </div>

            {commentsLoading ? (
              <div className="mt-4 flex items-center gap-2 text-xs text-[#64748B] dark:text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isKm ? 'កំពុងទាញ...' : 'Loading...'}</span>
              </div>
            ) : existingComments.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-[#E2E8F0] py-6 text-center text-xs text-[#64748B] dark:border-[#303044] dark:text-zinc-400">
                {isKm ? 'មិនទាន់មានមតិលើអត្ថបទនេះទេ។' : 'No comments on this post yet.'}
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {existingComments.slice(0, 60).map((cmt) => (
                  <div
                    key={cmt.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#F2DCE6] bg-[#FFFFFF] p-3 dark:border-[#2A2A3B] dark:bg-[#1C1C28]"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <SafeAvatar
                        src={cmt.authorPhotoUrl}
                        alt={cmt.authorName}
                        className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#E2E8F0]"
                        fallback={
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[10px] font-black text-[#0052CC]">
                            {cmt.authorName.slice(0, 1).toUpperCase()}
                          </div>
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-extrabold text-[#0F172A] dark:text-white">
                            {cmt.authorName}
                          </span>
                          {cmt.isSample && (
                            <span className="rounded-md bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                              AI
                            </span>
                          )}
                          <span className="text-[10px] text-[#64748B] dark:text-zinc-400">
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
                        onClick={() => void handleBoostCommentHearts(cmt, 25)}
                        className="cursor-pointer rounded-lg border border-[#FBCFE8] bg-white px-2 py-1 text-[10px] font-extrabold text-[#0052CC] hover:bg-[#EFF6FF] dark:border-blue-500/35 dark:bg-[#14141D] dark:text-blue-300"
                      >
                        +25
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBoostCommentHearts(cmt, 100)}
                        className="cursor-pointer rounded-lg border border-[#FBCFE8] bg-white px-2 py-1 text-[10px] font-extrabold text-[#0052CC] hover:bg-[#EFF6FF] dark:border-blue-500/35 dark:bg-[#14141D] dark:text-blue-300"
                      >
                        +100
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
