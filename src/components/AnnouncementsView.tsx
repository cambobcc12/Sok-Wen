import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Eye,
  Heart,
  ImagePlus,
  Link2,
  Loader2,
  Megaphone,
  MessageCircle,
  Pencil,
  Pin,
  Play,
  Plus,
  Send,
  Share2,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ANNOUNCEMENT_LIMITS,
  ANNOUNCEMENT_TAGS,
  formatAnnouncementTime,
  generateAnnouncementId,
  generateCommentId,
  getTagMeta,
  isSafeImageUrl,
  parseSafeVideoEmbed,
  type AnnouncementComment,
  type AnnouncementMedia,
  type AnnouncementPost,
  type AnnouncementTag,
} from '../utils/announcements';
import type { UserProfileData } from '../utils/storeLogic';
import { OwnerBadge } from './BrandLogo';
import { SafeAvatar } from './SafeAvatar';
import { RichAiContent } from './RichAiContent';

interface AnnouncementsViewProps {
  isKm: boolean;
  user: UserProfileData | null;
  isAdmin: boolean;
  initialPostId?: string | null;
  initialComposerOpen?: boolean;
  onBack: () => void;
  onOpenLogin: () => void;
  onToast: (message: string) => void;
  onPostCountChange?: (count: number) => void;
  onClearInitialPost?: () => void;
}

/** Optimize an uploaded post image to crisp HD WebP within Firestore per-doc size limits. */
function optimizePostImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const original = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1280;
        const maxBytes = ANNOUNCEMENT_LIMITS.MAX_IMAGE_DATA_URL;
        const safeOriginalType =
          file.type === 'image/webp' || file.type === 'image/png' || file.type === 'image/jpeg';
        if (safeOriginalType && img.width <= maxWidth && original.length <= maxBytes) {
          resolve(original);
          return;
        }

        const testCanvas = document.createElement('canvas');
        const supportsWebp = testCanvas.toDataURL('image/webp').startsWith('data:image/webp');
        const mime = supportsWebp ? 'image/webp' : 'image/jpeg';

        const renderAt = (w: number, q: number): string => {
          const ratio = w / Math.max(1, img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w));
          canvas.height = Math.max(1, Math.round(img.height * ratio));
          const ctx = canvas.getContext('2d');
          if (!ctx) return original;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          if (mime === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL(mime, q);
        };

        let targetW = Math.min(maxWidth, img.width);
        let best = original;
        const qualities = [0.88, 0.82, 0.76, 0.7, 0.62];
        for (let pass = 0; pass < 4; pass += 1) {
          for (const q of qualities) {
            const candidate = renderAt(targetW, q);
            best = candidate;
            if (candidate.length <= maxBytes) {
              resolve(candidate);
              return;
            }
          }
          targetW = Math.max(480, Math.round(targetW * 0.82));
        }
        resolve(best);
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = original;
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function docToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function mapDocToPost(id: string, data: Record<string, unknown>): AnnouncementPost {
  const rawMedia = Array.isArray(data.media) ? data.media : [];
  const media: AnnouncementMedia[] = rawMedia
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      type: item.type === 'video' ? ('video' as const) : ('image' as const),
      url: String(item.url ?? '').trim(),
      caption: typeof item.caption === 'string' && item.caption.trim() ? item.caption.trim() : undefined,
    }))
    .filter((item) => (item.type === 'video' ? Boolean(parseSafeVideoEmbed(item.url)) : isSafeImageUrl(item.url)))
    .slice(0, ANNOUNCEMENT_LIMITS.MAX_MEDIA);

  const tagStr = String(data.tag ?? 'news');
  const tag: AnnouncementTag = ANNOUNCEMENT_TAGS.some((t) => t.id === tagStr)
    ? (tagStr as AnnouncementTag)
    : 'news';

  return {
    id,
    title: String(data.title ?? '').trim() || 'Untitled',
    body: typeof data.body === 'string' ? data.body : '',
    tag,
    pinned: Boolean(data.pinned),
    media,
    authorName: String(data.authorName ?? 'Sakura Owner').trim() || 'Sakura Owner',
    authorPhotoUrl: typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl : '',
    authorRole: 'owner',
    likeCount: Math.max(0, Number(data.likeCount ?? 0)),
    commentCount: Math.max(0, Number(data.commentCount ?? 0)),
    shareCount: Math.max(0, Number(data.shareCount ?? 0)),
    createdAtIso: docToIso(data.createdAt),
    updatedAtIso: docToIso(data.updatedAt),
  };
}

const MediaRenderer: React.FC<{
  media: AnnouncementMedia[];
  fullPage?: boolean;
  onZoomImage?: (url: string) => void;
}> = ({ media, fullPage = false, onZoomImage }) => {
  if (media.length === 0) return null;

  return (
    <div
      className={
        media.length === 1
          ? 'space-y-3'
          : fullPage
            ? 'grid grid-cols-1 gap-3 sm:grid-cols-2'
            : 'grid grid-cols-2 gap-2'
      }
    >
      {media.map((item, idx) => {
        if (item.type === 'video') {
          const video = parseSafeVideoEmbed(item.url);
          if (!video) return null;
          if (video.kind === 'youtube' || video.kind === 'vimeo') {
            return (
              <div
                key={`vid-${idx}`}
                className={`overflow-hidden rounded-2xl border border-[#EAC0D4] bg-black shadow-xs dark:border-[#2E2E42] ${
                  media.length > 1 ? 'sm:col-span-2' : ''
                }`}
              >
                <div className="aspect-video w-full">
                  <iframe
                    src={video.embedUrl}
                    title={item.caption || 'Video'}
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="h-full w-full border-0"
                  />
                </div>
                {item.caption && (
                  <p className="bg-[#FFF9FB] px-3 py-2 text-xs text-[#6E455C] dark:bg-[#191923] dark:text-zinc-300">
                    {item.caption}
                  </p>
                )}
              </div>
            );
          }
          if (video.kind === 'direct') {
            return (
              <div
                key={`vid-${idx}`}
                className={`overflow-hidden rounded-2xl border border-[#EAC0D4] bg-black shadow-xs dark:border-[#2E2E42] ${
                  media.length > 1 ? 'sm:col-span-2' : ''
                }`}
              >
                <video
                  src={video.srcUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="max-h-[540px] w-full bg-black object-contain"
                />
                {item.caption && (
                  <p className="bg-[#FFF9FB] px-3 py-2 text-xs text-[#6E455C] dark:bg-[#191923] dark:text-zinc-300">
                    {item.caption}
                  </p>
                )}
              </div>
            );
          }
          return (
            <a
              key={`vid-${idx}`}
              href={video.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs font-bold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE] dark:border-blue-700/40 dark:bg-blue-950/35 dark:text-blue-300"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white">
                  <Play className="h-4 w-4 fill-current" />
                </span>
                <span className="truncate">{item.caption || video.originalUrl}</span>
              </span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>
          );
        }

        if (!isSafeImageUrl(item.url)) return null;
        return (
          <figure
            key={`img-${idx}`}
            className="overflow-hidden rounded-2xl border border-[#F0D5E2] bg-[#FAF7F9] dark:border-[#2A2A3B] dark:bg-[#14141C]"
          >
            <button
              type="button"
              onClick={(e) => {
                if (onZoomImage) {
                  e.stopPropagation();
                  onZoomImage(item.url);
                }
              }}
              className={`block w-full overflow-hidden ${onZoomImage ? 'cursor-zoom-in' : 'cursor-pointer'}`}
            >
              <img
                src={item.url}
                alt={item.caption || 'Announcement media'}
                loading={fullPage ? 'eager' : 'lazy'}
                referrerPolicy="no-referrer"
                className={
                  fullPage
                    ? 'max-h-[680px] w-full object-contain bg-[#FAF7F9] dark:bg-[#12121A]'
                    : media.length === 1
                      ? 'max-h-[420px] w-full object-cover'
                      : 'aspect-[4/3] w-full object-cover'
                }
              />
            </button>
            {item.caption && (
              <figcaption className="px-3 py-1.5 text-[11px] font-medium text-[#6E455C] dark:text-zinc-400">
                {item.caption}
              </figcaption>
            )}
          </figure>
        );
      })}
    </div>
  );
};

const QUICK_INSERT_TOKENS: Array<{ label: string; insert: string; title: string }> = [
  { label: '1️⃣', insert: '1️⃣ ', title: 'Number 1' },
  { label: '2️⃣', insert: '2️⃣ ', title: 'Number 2' },
  { label: '3️⃣', insert: '3️⃣ ', title: 'Number 3' },
  { label: '🔥', insert: '🔥 ', title: 'Fire' },
  { label: '✅', insert: '✅ ', title: 'Check' },
  { label: '⚠️', insert: '⚠️ ', title: 'Warning' },
  { label: '🎁', insert: '🎁 ', title: 'Gift' },
  { label: '∑', insert: '∑ ', title: 'Sum symbol' },
  { label: '√', insert: '√', title: 'Square root' },
  { label: '±', insert: '±', title: 'Plus-minus' },
  { label: '≠', insert: '≠', title: 'Not equal' },
  { label: '⇒', insert: '⇒ ', title: 'Implies arrow' },
  { label: 'π', insert: 'π', title: 'Pi' },
  { label: 'x²', insert: 'x²', title: 'Squared' },
  { label: '$$…$$', insert: '\n$$\n\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\n$$\n', title: 'Math Formula Block' },
  { label: 'Table', insert: '\n| ចំណុច | តម្លៃ |\n| --- | --- |\n| កញ្ចប់ A | $1.00 |\n', title: 'Table' },
];

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({
  isKm,
  user,
  isAdmin,
  initialPostId,
  initialComposerOpen = false,
  onBack,
  onOpenLogin,
  onToast,
  onPostCountChange,
  onClearInitialPost,
}) => {
  const [posts, setPosts] = useState<AnnouncementPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [tagFilter, setTagFilter] = useState<'all' | AnnouncementTag>('all');
  const [activePostId, setActivePostId] = useState<string | null>(initialPostId ?? null);
  const [likedPostIds, setLikedPostIds] = useState<Record<string, boolean>>({});
  const [likingId, setLikingId] = useState<string | null>(null);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  // Full-page reader comments state
  const [comments, setComments] = useState<AnnouncementComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  // Full-page Admin composer state
  const [composerOpen, setComposerOpen] = useState(initialComposerOpen && isAdmin);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftTag, setDraftTag] = useState<AnnouncementTag>('promo');
  const [draftPinned, setDraftPinned] = useState(false);
  const [draftMedia, setDraftMedia] = useState<AnnouncementMedia[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [mediaCaptionInput, setMediaCaptionInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingPost, setSavingPost] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Keep activePostId synced when deep-linked
  useEffect(() => {
    if (initialPostId) {
      setActivePostId(initialPostId);
      setComposerOpen(false);
    }
  }, [initialPostId]);

  // Real-time feed subscription (bounded to 30 posts for quota efficiency)
  useEffect(() => {
    setLoading(true);
    const q = query(
      collection(db, 'announcements'),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) =>
          mapDocToPost(d.id, d.data() as Record<string, unknown>),
        );
        items.sort((a, b) => {
          if (Boolean(a.pinned) !== Boolean(b.pinned)) {
            return a.pinned ? -1 : 1;
          }
          return Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso);
        });
        setPosts(items);
        setLoading(false);
        onPostCountChange?.(items.length);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'announcements');
      },
    );
    return () => unsub();
  }, [onPostCountChange]);

  // Sync whether the signed-in user liked each visible post (one-time get per post, no listeners)
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid || posts.length === 0) {
      setLikedPostIds({});
      return;
    }
    let cancelled = false;
    void (async () => {
      const next: Record<string, boolean> = {};
      await Promise.all(
        posts.slice(0, 30).map(async (p) => {
          try {
            const snap = await getDoc(doc(db, 'announcements', p.id, 'likes', uid));
            if (snap.exists()) next[p.id] = true;
          } catch {
            // ignore single-item check errors
          }
        }),
      );
      if (!cancelled) setLikedPostIds(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, posts.length]);

  const activePost = useMemo(
    () => (activePostId ? posts.find((p) => p.id === activePostId) ?? null : null),
    [posts, activePostId],
  );

  // Real-time comments for the single currently opened full-page post only
  useEffect(() => {
    if (!activePostId) {
      setComments([]);
      return;
    }
    setCommentsLoading(true);
    const q = query(
      collection(db, 'announcements', activePostId, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(80),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: AnnouncementComment[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            postId: activePostId,
            authorUid: String(data.authorUid ?? ''),
            authorName: String(data.authorName ?? 'User'),
            authorPhotoUrl: typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl : '',
            isOwner: Boolean(data.isOwner),
            text: typeof data.text === 'string' ? data.text : '',
            createdAtIso: docToIso(data.createdAt),
          };
        });
        setComments(list);
        setCommentsLoading(false);
      },
      (err) => {
        setCommentsLoading(false);
        handleFirestoreError(err, OperationType.LIST, `announcements/${activePostId}/comments`);
      },
    );
    return () => unsub();
  }, [activePostId]);

  const filteredPosts = useMemo(() => {
    if (tagFilter === 'all') return posts;
    return posts.filter((p) => p.tag === tagFilter);
  }, [posts, tagFilter]);

  const openFullPost = useCallback((postId: string) => {
    setActivePostId(postId);
    setComposerOpen(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('post', postId);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const closeFullPost = useCallback(() => {
    setActivePostId(null);
    onClearInitialPost?.();
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('post');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [onClearInitialPost]);

  const openNewComposer = () => {
    setEditingPostId(null);
    setDraftTitle('');
    setDraftBody('');
    setDraftTag('promo');
    setDraftPinned(false);
    setDraftMedia([]);
    setImageUrlInput('');
    setVideoUrlInput('');
    setMediaCaptionInput('');
    setPreviewMode(false);
    setComposerError(null);
    setActivePostId(null);
    setComposerOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditComposer = (post: AnnouncementPost) => {
    setEditingPostId(post.id);
    setDraftTitle(post.title);
    setDraftBody(post.body);
    setDraftTag(post.tag);
    setDraftPinned(Boolean(post.pinned));
    setDraftMedia(post.media.map((m) => ({ ...m })));
    setImageUrlInput('');
    setVideoUrlInput('');
    setMediaCaptionInput('');
    setPreviewMode(false);
    setComposerError(null);
    setComposerOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleLike = async (post: AnnouncementPost) => {
    const uid = auth.currentUser?.uid;
    if (!user || !uid) {
      onToast(isKm ? 'សូមចូលគណនីជាមុនដើម្បីចុចបេះដូង។' : 'Please sign in to like posts.');
      onOpenLogin();
      return;
    }
    if (likingId === post.id) return;
    setLikingId(post.id);
    const alreadyLiked = Boolean(likedPostIds[post.id]);
    // Optimistic UI update
    setLikedPostIds((prev) => ({ ...prev, [post.id]: !alreadyLiked }));
    try {
      const batch = writeBatch(db);
      const likeRef = doc(db, 'announcements', post.id, 'likes', uid);
      const postRef = doc(db, 'announcements', post.id);
      if (alreadyLiked) {
        batch.delete(likeRef);
        batch.update(postRef, { likeCount: increment(-1) });
      } else {
        batch.set(likeRef, { userId: uid, createdAt: serverTimestamp() });
        batch.update(postRef, { likeCount: increment(1) });
      }
      await batch.commit();
    } catch (err) {
      setLikedPostIds((prev) => ({ ...prev, [post.id]: alreadyLiked }));
      onToast(isKm ? 'មិនអាចចុចបេះដូងបានទេ។ សូមសាកម្តងទៀត។' : 'Could not update like. Please retry.');
      console.error('Like error:', err);
    } finally {
      setLikingId(null);
    }
  };

  const handleSharePost = async (post: AnnouncementPost) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?post=${encodeURIComponent(post.id)}`;
    let shared = false;
    try {
      if (navigator.share) {
        await navigator.share({
          title: post.title,
          text: `${post.title} — Sakura TopUp`,
          url: shareUrl,
        });
        shared = true;
      }
    } catch {
      // User cancelled native share sheet or unsupported
    }
    if (!shared) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        onToast(isKm ? 'បានចម្លងលីងព័ត៌មានរួចរាល់!' : 'Post link copied!');
      } catch {
        onToast(shareUrl);
      }
    }
    if (auth.currentUser) {
      try {
        await updateDoc(doc(db, 'announcements', post.id), { shareCount: increment(1) });
      } catch {
        // non-blocking counter increment
      }
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePost) return;
    const uid = auth.currentUser?.uid;
    if (!user || !uid) {
      onToast(isKm ? 'សូមចូលគណនីដើម្បីបញ្ចេញមតិ។' : 'Please sign in to comment.');
      onOpenLogin();
      return;
    }
    const clean = commentText.trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_COMMENT);
    if (!clean) return;
    setSubmittingComment(true);
    try {
      const commentId = generateCommentId();
      const batch = writeBatch(db);
      const commentRef = doc(db, 'announcements', activePost.id, 'comments', commentId);
      const postRef = doc(db, 'announcements', activePost.id);
      batch.set(commentRef, {
        id: commentId,
        postId: activePost.id,
        authorUid: uid,
        authorName: user.displayName.trim().slice(0, 80) || 'Member',
        authorPhotoUrl: (user.photoUrl ?? '').trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_AUTHOR_PHOTO),
        isOwner: isAdmin,
        text: clean,
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, { commentCount: increment(1) });
      await batch.commit();
      setCommentText('');
      onToast(isKm ? 'បានផ្ញើមតិរួចរាល់!' : 'Comment posted!');
    } catch (err) {
      onToast(isKm ? 'មិនអាចផ្ញើមតិបានទេ។ សូមសាកម្តងទៀត។' : 'Could not post comment.');
      console.error('Comment submit error:', err);
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (comment: AnnouncementComment) => {
    if (!activePost) return;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'announcements', activePost.id, 'comments', comment.id));
      batch.update(doc(db, 'announcements', activePost.id), { commentCount: increment(-1) });
      await batch.commit();
      onToast(isKm ? 'បានលុបមតិ។' : 'Comment deleted.');
    } catch (err) {
      onToast(isKm ? 'មិនអាចលុបមតិបានទេ។' : 'Could not delete comment.');
      console.error('Delete comment error:', err);
    }
  };

  const handleUploadImageFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setComposerError(null);
    setUploadingImage(true);
    try {
      const remaining = ANNOUNCEMENT_LIMITS.MAX_MEDIA - draftMedia.length;
      if (remaining <= 0) {
        setComposerError(
          isKm
            ? `អាចភ្ជាប់រូប/វីដេអូបានអតិបរមា ${ANNOUNCEMENT_LIMITS.MAX_MEDIA}។`
            : `Maximum ${ANNOUNCEMENT_LIMITS.MAX_MEDIA} media items per post.`,
        );
        return;
      }
      const nextAdded: AnnouncementMedia[] = [];
      let totalBytes = draftMedia.reduce((acc, m) => acc + m.url.length, 0);
      for (const file of files.slice(0, remaining)) {
        const dataUrl = await optimizePostImage(file);
        if (totalBytes + dataUrl.length > ANNOUNCEMENT_LIMITS.MAX_DOC_MEDIA_TOTAL) {
          setComposerError(
            isKm
              ? 'ទំហំរូបភាពសរុបជិតពេញដែនកំណត់ 1MB។ សូមលុបរូបខ្លះ ឬប្រើ Link រូបភាព។'
              : 'Total image size nears the 1MB post limit. Remove one or use an image URL.',
          );
          break;
        }
        totalBytes += dataUrl.length;
        nextAdded.push({ type: 'image', url: dataUrl });
      }
      if (nextAdded.length > 0) {
        setDraftMedia((prev) => [...prev, ...nextAdded]);
      }
    } catch {
      setComposerError(
        isKm ? 'មិនអាចដំណើរការរូបភាពបានទេ។' : 'Could not process image file.',
      );
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleAddImageUrl = () => {
    setComposerError(null);
    const trimmed = imageUrlInput.trim();
    if (!isSafeImageUrl(trimmed) || !/^https:\/\//i.test(trimmed)) {
      setComposerError(isKm ? 'សូមដាក់លីងរូបភាព https:// ត្រឹមត្រូវ។' : 'Enter a valid https:// image URL.');
      return;
    }
    if (draftMedia.length >= ANNOUNCEMENT_LIMITS.MAX_MEDIA) {
      setComposerError(
        isKm
          ? `អាចភ្ជាប់បានអតិបរមា ${ANNOUNCEMENT_LIMITS.MAX_MEDIA}។`
          : `Maximum ${ANNOUNCEMENT_LIMITS.MAX_MEDIA} media items.`,
      );
      return;
    }
    setDraftMedia((prev) => [
      ...prev,
      {
        type: 'image',
        url: trimmed.slice(0, ANNOUNCEMENT_LIMITS.MAX_URL),
        caption: mediaCaptionInput.trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_CAPTION) || undefined,
      },
    ]);
    setImageUrlInput('');
    setMediaCaptionInput('');
  };

  const handleAddVideoUrl = () => {
    setComposerError(null);
    const trimmed = videoUrlInput.trim();
    const parsed = parseSafeVideoEmbed(trimmed);
    if (!parsed) {
      setComposerError(
        isKm
          ? 'សូមដាក់លីងវីដេអូ https:// ត្រឹមត្រូវ (YouTube, Vimeo, ឬ .mp4/.webm)។'
          : 'Enter a valid https:// video URL (YouTube, Vimeo, or .mp4/.webm).',
      );
      return;
    }
    if (draftMedia.length >= ANNOUNCEMENT_LIMITS.MAX_MEDIA) {
      setComposerError(
        isKm
          ? `អាចភ្ជាប់បានអតិបរមា ${ANNOUNCEMENT_LIMITS.MAX_MEDIA}។`
          : `Maximum ${ANNOUNCEMENT_LIMITS.MAX_MEDIA} media items.`,
      );
      return;
    }
    setDraftMedia((prev) => [
      ...prev,
      {
        type: 'video',
        url: parsed.originalUrl.slice(0, ANNOUNCEMENT_LIMITS.MAX_URL),
        caption: mediaCaptionInput.trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_CAPTION) || undefined,
      },
    ]);
    setVideoUrlInput('');
    setMediaCaptionInput('');
  };

  const handleInsertToken = (token: string) => {
    const el = bodyTextareaRef.current;
    if (!el) {
      setDraftBody((prev) => prev + token);
      return;
    }
    const start = el.selectionStart ?? draftBody.length;
    const end = el.selectionEnd ?? draftBody.length;
    const next = draftBody.slice(0, start) + token + draftBody.slice(end);
    setDraftBody(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !user) return;
    setComposerError(null);
    const cleanTitle = draftTitle.trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_TITLE);
    const cleanBody = draftBody.slice(0, ANNOUNCEMENT_LIMITS.MAX_BODY);
    if (!cleanTitle) {
      setComposerError(isKm ? 'សូមបញ្ចូលចំណងជើងព័ត៌មាន។' : 'Please enter a headline.');
      return;
    }
    if (!cleanBody.trim() && draftMedia.length === 0) {
      setComposerError(
        isKm ? 'សូមសរសេរអត្ថបទ ឬភ្ជាប់រូបភាព/វីដេអូយ៉ាងតិច ១។' : 'Add text or at least one image/video.',
      );
      return;
    }

    const totalMediaSize = draftMedia.reduce((sum, m) => sum + m.url.length, 0);
    if (totalMediaSize > ANNOUNCEMENT_LIMITS.MAX_DOC_MEDIA_TOTAL) {
      setComposerError(
        isKm ? 'ទំហំរូបភាពសរុបធំពេក សូមលុបរូបខ្លះចេញ។' : 'Combined image size is too large. Remove an image.',
      );
      return;
    }

    setSavingPost(true);
    try {
      const sanitizedMedia = draftMedia.slice(0, ANNOUNCEMENT_LIMITS.MAX_MEDIA).map((m) =>
        m.caption ? { type: m.type, url: m.url, caption: m.caption.slice(0, ANNOUNCEMENT_LIMITS.MAX_CAPTION) } : { type: m.type, url: m.url },
      );
      const authorName = user.displayName.trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_AUTHOR_NAME) || 'Sakura Owner';
      const authorPhotoUrl = (user.photoUrl ?? '').trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_AUTHOR_PHOTO);

      if (editingPostId) {
        const postRef = doc(db, 'announcements', editingPostId);
        await updateDoc(postRef, {
          title: cleanTitle,
          body: cleanBody,
          tag: draftTag,
          pinned: draftPinned,
          media: sanitizedMedia,
          authorName,
          authorPhotoUrl,
          updatedAt: serverTimestamp(),
        });
        onToast(isKm ? 'បានកែប្រែព័ត៌មានរួចរាល់!' : 'Post updated!');
        setComposerOpen(false);
        openFullPost(editingPostId);
      } else {
        const postId = generateAnnouncementId();
        await setDoc(doc(db, 'announcements', postId), {
          id: postId,
          title: cleanTitle,
          body: cleanBody,
          tag: draftTag,
          pinned: draftPinned,
          media: sanitizedMedia,
          authorName,
          authorPhotoUrl,
          authorRole: 'owner',
          likeCount: 0,
          commentCount: 0,
          shareCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onToast(isKm ? 'បានផុសព័ត៌មានថ្មីរួចរាល់!' : 'Announcement published!');
        setComposerOpen(false);
        openFullPost(postId);
      }
    } catch (err) {
      setComposerError(
        isKm ? 'មិនអាចរក្សាទុកព័ត៌មានបានទេ។ សូមពិនិត្យសិទ្ធិ Admin ឬទំហំរូប។' : 'Could not publish post.',
      );
      console.error('Publish post error:', err);
    } finally {
      setSavingPost(false);
    }
  };

  const handleDeletePost = async (post: AnnouncementPost) => {
    if (!isAdmin) return;
    try {
      // Best-effort remove comments subcollection docs before deleting parent
      const cmts = await getDocs(query(collection(db, 'announcements', post.id, 'comments'), limit(100)));
      await Promise.all(cmts.docs.map((d) => deleteDoc(d.ref)));
      await deleteDoc(doc(db, 'announcements', post.id));
      onToast(isKm ? 'បានលុបព័ត៌មាន។' : 'Post deleted.');
      if (activePostId === post.id) closeFullPost();
    } catch (err) {
      onToast(isKm ? 'មិនអាចលុបព័ត៌មានបានទេ។' : 'Could not delete post.');
      console.error('Delete post error:', err);
    }
  };

  // ── Full-page Admin Composer View ────────────────────────────────────────────
  if (composerOpen && isAdmin) {
    return (
      <section
        data-testid="announcement-composer"
        className="mx-auto min-h-[75vh] w-full max-w-4xl px-3 py-5 sm:px-6 sm:py-8"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setComposerOpen(false)}
            className="btn-glass-top inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-bold text-[#7D1844] dark:text-pink-200"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>{isKm ? 'ត្រឡប់ទៅផ្ទាំងព័ត៌មាន' : 'Back to News'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewMode((v) => !v)}
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-2xl px-4 text-xs font-bold ${
                previewMode ? 'btn-hd-primary text-white' : 'btn-hd-secondary text-[#7D1844]'
              }`}
            >
              <Eye className="h-4 w-4 shrink-0" />
              <span>{previewMode ? (isKm ? 'កំពុងមើលសាក' : 'Previewing') : isKm ? 'មើលសាក (Preview)' : 'Preview'}</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            void handlePublishPost(e);
          }}
          className="rounded-[26px] border border-[#F3C4D8] bg-white p-4 shadow-sm sm:p-7 dark:border-[#2C2C3C] dark:bg-[#16161F]"
        >
          <div className="mb-5 flex items-center gap-3 border-b border-[#F5DCE7] pb-4 dark:border-[#272737]">
            <SafeAvatar
              src={user?.photoUrl}
              alt={user?.displayName || 'Owner'}
              className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-[#F59E0B]"
              fallback={
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FFF0F6] text-[#C9145C]">
                  <Megaphone className="h-5 w-5" />
                </div>
              }
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate font-display text-sm font-black text-[#2A1121] dark:text-white">
                  {user?.displayName || 'Sakura Owner'}
                </span>
                <OwnerBadge />
              </div>
              <p className="text-[11px] text-[#6E455C] dark:text-zinc-400">
                {editingPostId
                  ? isKm ? 'កែប្រែព័ត៌មាន / ប្រកាស' : 'Edit announcement'
                  : isKm ? 'បង្កើតការផ្សព្វផ្សាយថ្មី (គាំទ្រ Paste ពី AI ពេញលេញ)' : 'Create post (full AI paste support)'}
              </p>
            </div>
          </div>

          {composerError && (
            <div className="mb-4 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs font-bold text-[#B91C1C] dark:border-red-500/40 dark:bg-red-950/35 dark:text-red-300">
              {composerError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <label className="mb-1.5 block text-xs font-bold text-[#5C3147] dark:text-zinc-300">
                {isKm ? 'ចំណងជើងព័ត៌មាន *' : 'Headline *'}
              </label>
              <input
                type="text"
                required
                maxLength={ANNOUNCEMENT_LIMITS.MAX_TITLE}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder={isKm ? 'ឧ. 🔥 ប្រូម៉ូសិនពិសេសចុងសប្ដាហ៍!' : 'e.g. Weekend Special Promo!'}
                className="min-h-[44px] w-full rounded-2xl border border-[#EAC0D4] bg-[#FFFBFD] px-4 text-sm font-bold text-[#2A1121] focus:border-[#D81B68] focus:outline-none focus:ring-2 focus:ring-[#D81B68]/20 dark:border-[#323244] dark:bg-[#1D1D28] dark:text-white"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1.5 block text-xs font-bold text-[#5C3147] dark:text-zinc-300">
                {isKm ? 'ប្រភេទ' : 'Tag'}
              </label>
              <select
                value={draftTag}
                onChange={(e) => setDraftTag(e.target.value as AnnouncementTag)}
                className="min-h-[44px] w-full rounded-2xl border border-[#EAC0D4] bg-white px-3 text-sm font-semibold text-[#2A1121] dark:border-[#323244] dark:bg-[#1D1D28] dark:text-white"
              >
                {ANNOUNCEMENT_TAGS.map((tg) => (
                  <option key={tg.id} value={tg.id}>
                    {isKm ? tg.labelKm : tg.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#5C3147] dark:text-zinc-300">
                {isKm
                  ? 'ខ្លឹមសារ (អាច Copy/Paste ផ្ទាល់ពី AI ទាំង Emoji, លេខ, តារាង និងរូបមន្តគណិតវិទ្យា)'
                  : 'Body (Paste directly from AI — emojis, numbers, tables & math preserved)'}
              </label>
              <span className="text-[11px] font-semibold tabular-nums text-[#8E6A7D] dark:text-zinc-400">
                {draftBody.length} / {ANNOUNCEMENT_LIMITS.MAX_BODY}
              </span>
            </div>

            {/* Quick insert bar for colored emoji digits, icons & math formulas */}
            {!previewMode && (
              <div className="no-scrollbar mb-2 flex items-center gap-1 overflow-x-auto rounded-2xl border border-[#F2D2E0] bg-[#FFF8FB] p-1.5 dark:border-[#2C2C3E] dark:bg-[#1C1C28]">
                {QUICK_INSERT_TOKENS.map((tk) => (
                  <button
                    key={tk.label}
                    type="button"
                    title={tk.title}
                    onClick={() => handleInsertToken(tk.insert)}
                    className="shrink-0 cursor-pointer rounded-xl border border-transparent px-2 py-1 text-xs font-bold text-[#5C3147] transition-colors hover:border-[#EAC0D4] hover:bg-white dark:text-zinc-200 dark:hover:border-[#3A3A50] dark:hover:bg-[#272736]"
                  >
                    {tk.label}
                  </button>
                ))}
              </div>
            )}

            {previewMode ? (
              <div className="min-h-[240px] rounded-2xl border border-[#EAC0D4] bg-[#FFFBFD] p-4 sm:p-6 dark:border-[#323244] dark:bg-[#14141C]">
                {draftBody.trim() ? (
                  <RichAiContent content={draftBody} />
                ) : (
                  <p className="text-sm text-[#8E6A7D] dark:text-zinc-500">
                    {isKm ? 'មិនទាន់មានអត្ថបទសម្រាប់មើលសាកទេ។' : 'Nothing to preview yet.'}
                  </p>
                )}
                {draftMedia.length > 0 && (
                  <div className="mt-4">
                    <MediaRenderer media={draftMedia} fullPage />
                  </div>
                )}
              </div>
            ) : (
              <textarea
                ref={bodyTextareaRef}
                rows={10}
                maxLength={ANNOUNCEMENT_LIMITS.MAX_BODY}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                placeholder={
                  isKm
                    ? 'Paste អត្ថបទពី ChatGPT / Gemini / Claude នៅទីនេះ...\n\nឧទាហរណ៍:\n1️⃣ សមីការដឺក្រេទី 2៖ \\[ x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} \\]\n2️⃣ សញ្ញាគណិតវិទ្យា៖ ∑, √, π, ±, ≠, ≤, ≥, →, ⇒, ∞\n3️⃣ តម្លៃពិសេស $5.00 - $12.99 🔥'
                    : 'Paste directly from AI here...\n\nExample:\n1️⃣ Formula: \\[ x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} \\]\n2️⃣ Symbols: ∑, √, π, ±, ≠, ≤, ≥, →, ⇒, ∞\n3️⃣ Price: $5.00 - $12.99 🔥'
                }
                className="w-full rounded-2xl border border-[#EAC0D4] bg-[#FFFBFD] p-4 font-sans text-sm leading-relaxed text-[#2A1121] focus:border-[#D81B68] focus:outline-none focus:ring-2 focus:ring-[#D81B68]/20 dark:border-[#323244] dark:bg-[#1D1D28] dark:text-zinc-100"
              />
            )}
          </div>

          {/* Media attachment section */}
          <div className="mt-5 space-y-3 rounded-2xl border border-[#F2D2E0] bg-[#FFF9FB] p-4 dark:border-[#2C2C3E] dark:bg-[#1A1A26]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#2A1121] dark:text-white">
                {isKm
                  ? `រូបភាព និង វីដេអូ (${draftMedia.length}/${ANNOUNCEMENT_LIMITS.MAX_MEDIA})`
                  : `Photos & Videos (${draftMedia.length}/${ANNOUNCEMENT_LIMITS.MAX_MEDIA})`}
              </span>
              <label className="btn-hd-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#7D1844]">
                {uploadingImage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                <span>{isKm ? 'Upload រូប HD' : 'Upload HD Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => {
                    void handleUploadImageFiles(e);
                  }}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="https://... (Image URL)"
                  className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[#EAC0D4] bg-white px-3 text-xs dark:border-[#343448] dark:bg-[#14141C] dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="btn-hd-secondary shrink-0 cursor-pointer rounded-xl px-3 text-xs font-bold text-[#7D1844]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={videoUrlInput}
                  onChange={(e) => setVideoUrlInput(e.target.value)}
                  placeholder={isKm ? 'លីងវីដេអូ YouTube / Vimeo / .mp4' : 'YouTube / Vimeo / .mp4 URL'}
                  className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[#EAC0D4] bg-white px-3 text-xs dark:border-[#343448] dark:bg-[#14141C] dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddVideoUrl}
                  className="btn-hd-secondary shrink-0 cursor-pointer rounded-xl px-3 text-xs font-bold text-[#7D1844]"
                >
                  <Video className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <input
              type="text"
              maxLength={ANNOUNCEMENT_LIMITS.MAX_CAPTION}
              value={mediaCaptionInput}
              onChange={(e) => setMediaCaptionInput(e.target.value)}
              placeholder={isKm ? 'ចំណងជើងតូចលើរូប/វីដេអូ (មិនបាច់ដាក់ក៏បាន)' : 'Optional caption for next URL attachment'}
              className="min-h-[36px] w-full rounded-xl border border-[#EAC0D4] bg-white px-3 text-xs dark:border-[#343448] dark:bg-[#14141C] dark:text-white"
            />

            {draftMedia.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {draftMedia.map((m, idx) => (
                  <div
                    key={`draft-m-${idx}`}
                    className="group relative overflow-hidden rounded-xl border border-[#EAC0D4] bg-white dark:border-[#343448] dark:bg-[#14141C]"
                  >
                    {m.type === 'image' ? (
                      <img src={m.url} alt="" className="aspect-[4/3] w-full object-cover" />
                    ) : (
                      <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1 bg-[#EFF6FF] p-2 text-center text-[10px] font-bold text-[#1D4ED8] dark:bg-blue-950/40 dark:text-blue-300">
                        <Video className="h-6 w-6" />
                        <span className="line-clamp-2 break-all">{m.url}</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setDraftMedia((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove media"
                      className="absolute top-1.5 right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white hover:bg-[#DC2626]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#5C3147] dark:text-zinc-300">
              <input
                type="checkbox"
                checked={draftPinned}
                onChange={(e) => setDraftPinned(e.target.checked)}
                className="h-4 w-4 accent-[#D81B68]"
              />
              <Pin className="h-3.5 w-3.5 text-[#D81B68]" />
              <span>{isKm ? 'ខ្ទាស់នៅខាងលើបំផុត (Pin to top)' : 'Pin to top'}</span>
            </label>

            <button
              type="submit"
              disabled={savingPost}
              className="btn-hd-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl px-6 text-sm font-extrabold text-white disabled:opacity-60"
            >
              {savingPost ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>
                {editingPostId
                  ? isKm ? 'រក្សាទុកការកែប្រែ' : 'Save Changes'
                  : isKm ? 'ផុសផ្សព្វផ្សាយឥឡូវនេះ' : 'Publish Now'}
              </span>
            </button>
          </div>
        </form>
      </section>
    );
  }

  // ── Full-page Post Reader View (zero cramped popup!) ─────────────────────────
  if (activePost) {
    const tagMeta = getTagMeta(activePost.tag);
    const liked = Boolean(likedPostIds[activePost.id]);

    return (
      <section
        data-testid="announcement-reader"
        className="mx-auto min-h-[80vh] w-full max-w-4xl px-3 py-5 sm:px-6 sm:py-8"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={closeFullPost}
            className="btn-glass-top inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-bold text-[#7D1844] dark:text-pink-200"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>{isKm ? 'ត្រឡប់ទៅព័ត៌មានទាំងអស់' : 'All Announcements'}</span>
          </button>

          {isAdmin && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditComposer(activePost)}
                className="btn-hd-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#7D1844]"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>{isKm ? 'កែប្រែ' : 'Edit'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleDeletePost(activePost);
                }}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-red-500/40 dark:bg-red-950/35 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isKm ? 'លុប' : 'Delete'}</span>
              </button>
            </div>
          )}
        </div>

        <article className="overflow-hidden rounded-[26px] border border-[#F3C4D8] bg-white p-4 shadow-sm sm:rounded-[30px] sm:p-8 dark:border-[#2B2B3C] dark:bg-[#15151E]">
          {/* Author header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F5DCE7] pb-4 dark:border-[#252536]">
            <div className="flex min-w-0 items-center gap-3">
              <SafeAvatar
                src={activePost.authorPhotoUrl}
                alt={activePost.authorName}
                className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-[#F59E0B]"
                fallback={
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FFF0F6] text-[#C9145C]">
                    <Megaphone className="h-5 w-5" />
                  </div>
                }
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-display text-sm font-black text-[#2A1121] sm:text-base dark:text-white">
                    {activePost.authorName}
                  </span>
                  <OwnerBadge />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#7D566A] dark:text-zinc-400">
                  <span>{formatAnnouncementTime(activePost.createdAtIso, isKm)}</span>
                  {activePost.pinned && (
                    <span className="inline-flex items-center gap-1 font-bold text-[#D81B68] dark:text-[#FF85B8]">
                      <Pin className="h-3 w-3" />
                      <span>{isKm ? 'ខ្ទាស់' : 'Pinned'}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <span className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-extrabold ${tagMeta.badgeClass}`}>
              {isKm ? tagMeta.labelKm : tagMeta.labelEn}
            </span>
          </div>

          {/* Full title */}
          <h1 className="mt-5 font-display text-xl font-black leading-[1.35] tracking-tight text-[#2A1121] sm:text-3xl dark:text-white">
            {activePost.title}
          </h1>

          {/* Full rich AI-safe body */}
          {activePost.body.trim() && (
            <div className="mt-5">
              <RichAiContent content={activePost.body} />
            </div>
          )}

          {/* Full media gallery / playable video */}
          {activePost.media.length > 0 && (
            <div className="mt-6">
              <MediaRenderer
                media={activePost.media}
                fullPage
                onZoomImage={(url) => setZoomImageUrl(url)}
              />
            </div>
          )}

          {/* Engagement bar: Heart, Comment count, Share */}
          <div className="mt-7 flex flex-wrap items-center gap-2.5 border-t border-[#F5DCE7] pt-4 dark:border-[#252536]">
            <button
              type="button"
              data-testid="reader-like-btn"
              onClick={() => {
                void handleToggleLike(activePost);
              }}
              className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl border px-4 text-xs font-extrabold transition-all active:scale-95 ${
                liked
                  ? 'border-[#FDA4AF] bg-[#FFF1F2] text-[#E11D48] dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300'
                  : 'border-[#E8CEDB] bg-[#FFFBFD] text-[#5C3147] hover:border-[#F8B4CE] hover:text-[#E11D48] dark:border-[#2F2F42] dark:bg-[#1D1D28] dark:text-zinc-200'
              }`}
            >
              <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
              <span>{isKm ? 'ចូលចិត្ត' : 'Like'}</span>
              <span className="tabular-nums">{activePost.likeCount}</span>
            </button>

            <a
              href="#post-comments"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border border-[#E8CEDB] bg-[#FFFBFD] px-4 text-xs font-extrabold text-[#5C3147] transition-colors hover:border-[#C7D2FE] hover:text-[#1D4ED8] dark:border-[#2F2F42] dark:bg-[#1D1D28] dark:text-zinc-200"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{isKm ? 'មតិ' : 'Comments'}</span>
              <span className="tabular-nums">{comments.length || activePost.commentCount}</span>
            </a>

            <button
              type="button"
              data-testid="reader-share-btn"
              onClick={() => {
                void handleSharePost(activePost);
              }}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl border border-[#E8CEDB] bg-[#FFFBFD] px-4 text-xs font-extrabold text-[#5C3147] transition-colors hover:border-[#7DD3FC] hover:text-[#0284C7] dark:border-[#2F2F42] dark:bg-[#1D1D28] dark:text-zinc-200"
            >
              <Share2 className="h-4 w-4" />
              <span>{isKm ? 'ចែករំលែក' : 'Share'}</span>
              <span className="tabular-nums">{activePost.shareCount}</span>
            </button>
          </div>
        </article>

        {/* Full-page Comments Section */}
        <div
          id="post-comments"
          className="mt-6 rounded-[26px] border border-[#F3C4D8] bg-white p-4 shadow-sm sm:rounded-[30px] sm:p-7 dark:border-[#2B2B3C] dark:bg-[#15151E]"
        >
          <h2 className="font-display text-base font-black text-[#2A1121] sm:text-lg dark:text-white">
            {isKm ? `មតិយោបល់ (${comments.length})` : `Comments (${comments.length})`}
          </h2>

          <form
            onSubmit={(e) => {
              void handleSubmitComment(e);
            }}
            className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-end"
          >
            <textarea
              rows={2}
              maxLength={ANNOUNCEMENT_LIMITS.MAX_COMMENT}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={
                user
                  ? isKm ? 'សរសេរមតិយោបល់របស់អ្នកនៅទីនេះ...' : 'Write your comment...'
                  : isKm ? 'ចូលគណនីដើម្បីបញ្ចេញមតិ...' : 'Sign in to write a comment...'
              }
              onFocus={() => {
                if (!user) onOpenLogin();
              }}
              className="min-h-[54px] flex-1 rounded-2xl border border-[#EAC0D4] bg-[#FFFBFD] px-4 py-3 text-sm text-[#2A1121] focus:border-[#D81B68] focus:outline-none focus:ring-2 focus:ring-[#D81B68]/20 dark:border-[#323244] dark:bg-[#1D1D28] dark:text-white"
            />
            <button
              type="submit"
              disabled={submittingComment || !commentText.trim()}
              className="btn-hd-primary inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 text-xs font-extrabold text-white disabled:opacity-50"
            >
              {submittingComment ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{isKm ? 'ផ្ញើមតិ' : 'Send'}</span>
            </button>
          </form>

          {commentsLoading ? (
            <div className="mt-5 flex items-center justify-center py-6 text-xs text-[#8E6A7D]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              <span>{isKm ? 'កំពុងទាញមតិ...' : 'Loading comments...'}</span>
            </div>
          ) : comments.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-[#EAC0D4] py-8 text-center text-xs font-semibold text-[#8E6A7D] dark:border-[#2F2F42] dark:text-zinc-400">
              {isKm ? 'មិនទាន់មានមតិនៅឡើយទេ។ សូមជាអ្នកបញ្ចេញមតិដំបូង!' : 'No comments yet. Be the first!'}
            </p>
          ) : (
            <div className="mt-5 space-y-3">
              {comments.map((cmt) => {
                const canDelete = isAdmin || (auth.currentUser?.uid && cmt.authorUid === auth.currentUser.uid);
                return (
                  <div
                    key={cmt.id}
                    className={`rounded-2xl border p-3.5 sm:p-4 ${
                      cmt.isOwner
                        ? 'border-[#F59E0B]/55 bg-gradient-to-br from-[#FFFBEB] via-[#FFF0F6] to-[#F5F3FF] dark:border-[#F59E0B]/40 dark:from-[#261E10] dark:via-[#231422] dark:to-[#1A152C]'
                        : 'border-[#F2DCE6] bg-[#FFFBFD] dark:border-[#282839] dark:bg-[#1B1B26]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SafeAvatar
                          src={cmt.authorPhotoUrl}
                          alt={cmt.authorName}
                          className={`h-8 w-8 shrink-0 rounded-full object-cover ${
                            cmt.isOwner ? 'ring-2 ring-[#F59E0B]' : 'ring-1 ring-[#EAC0D4]'
                          }`}
                          fallback={
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-black text-[#C9145C]">
                              {cmt.authorName.slice(0, 1).toUpperCase()}
                            </div>
                          }
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-extrabold text-[#2A1121] dark:text-white">
                              {cmt.authorName}
                            </span>
                            {cmt.isOwner && <OwnerBadge className="px-1.5 py-0 text-[9px]" />}
                          </div>
                          <span className="text-[10.5px] text-[#8E6A7D] dark:text-zinc-400">
                            {formatAnnouncementTime(cmt.createdAtIso, isKm)}
                          </span>
                        </div>
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            void handleDeleteComment(cmt);
                          }}
                          aria-label={isKm ? 'លុបមតិ' : 'Delete comment'}
                          className="cursor-pointer rounded-lg p-1.5 text-[#9B1C1C] hover:bg-[#FEE2E2] dark:text-rose-400 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <p className="mt-2 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[#35202C] dark:text-zinc-200">
                      {cmt.text}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Full-screen image zoom viewer */}
        {zoomImageUrl && (
          <div
            onClick={() => setZoomImageUrl(null)}
            className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-black/90 p-3"
          >
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              aria-label="Close"
              className="absolute top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={zoomImageUrl}
              alt=""
              className="max-h-[92vh] max-w-[96vw] rounded-xl object-contain"
            />
          </div>
        )}
      </section>
    );
  }

  // ── Full-page Feed View ──────────────────────────────────────────────────────
  return (
    <section
      data-testid="announcements-feed"
      className="mx-auto min-h-[75vh] w-full max-w-4xl px-3 py-5 sm:px-6 sm:py-8"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="btn-glass-top inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-bold text-[#7D1844] dark:text-pink-200"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>{isKm ? 'ត្រឡប់ទៅហាង' : 'Back to Store'}</span>
        </button>

        {isAdmin && (
          <button
            type="button"
            data-testid="new-announcement-btn"
            onClick={openNewComposer}
            className="btn-hd-primary inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-extrabold text-white"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>{isKm ? 'ផុសព័ត៌មានថ្មី' : 'New Post'}</span>
          </button>
        )}
      </div>

      {/* Hero Header */}
      <div className="rounded-[26px] border border-[#F3C4D8] bg-gradient-to-br from-[#FFF0F6] via-[#FCE7F3] to-[#EDE9FE] p-5 sm:p-7 dark:border-[#34243A] dark:from-[#211420] dark:via-[#1E1626] dark:to-[#18182C]">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-[#D81B68] shadow-sm dark:bg-[#2A1B2B] dark:text-[#FF85B8]">
            <Megaphone className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-black text-[#2A1121] sm:text-2xl dark:text-white">
              {isKm ? 'ផ្សព្វផ្សាយ & ព័ត៌មាន' : 'News & Announcements'}
            </h1>
            <p className="mt-0.5 text-xs text-[#6E455C] sm:text-sm dark:text-zinc-300">
              {isKm
                ? 'ប្រកាសប្រូម៉ូសិន អាប់ដេតថ្មីៗ និងការណែនាំផ្លូវការពីម្ចាស់ហាង។'
                : 'Official promos, store updates, and guides straight from the owner.'}
            </p>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setTagFilter('all')}
            className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors ${
              tagFilter === 'all'
                ? 'bg-[#D81B68] text-white'
                : 'bg-white/80 text-[#5C3147] hover:bg-white dark:bg-[#1E1E2B] dark:text-zinc-300'
            }`}
          >
            {isKm ? `ទាំងអស់ (${posts.length})` : `All (${posts.length})`}
          </button>
          {ANNOUNCEMENT_TAGS.map((tg) => (
            <button
              key={tg.id}
              type="button"
              onClick={() => setTagFilter(tg.id)}
              className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors ${
                tagFilter === tg.id
                  ? 'bg-[#D81B68] text-white'
                  : 'bg-white/80 text-[#5C3147] hover:bg-white dark:bg-[#1E1E2B] dark:text-zinc-300'
              }`}
            >
              {isKm ? tg.labelKm : tg.labelEn}
            </button>
          ))}
        </div>
      </div>

      {/* Posts list */}
      <div className="mt-5 space-y-4">
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="h-52 animate-pulse rounded-[26px] border border-[#EFEFEF] bg-zinc-100 dark:border-[#242433] dark:bg-[#191923]"
              />
            ))}
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="rounded-[26px] border border-dashed border-[#EAC0D4] bg-white px-6 py-14 text-center dark:border-[#2D2D3E] dark:bg-[#15151E]">
            <Megaphone className="mx-auto h-9 w-9 text-[#D81B68]/60" />
            <h2 className="mt-3 font-display text-base font-extrabold text-[#2A1121] dark:text-white">
              {isKm ? 'មិនទាន់មានព័ត៌មាននៅឡើយទេ' : 'No announcements yet'}
            </h2>
            <p className="mt-1 text-xs text-[#7D566A] dark:text-zinc-400">
              {isAdmin
                ? isKm ? 'ចុចប៊ូតុង "ផុសព័ត៌មានថ្មី" ខាងលើដើម្បីចាប់ផ្ដើម!' : 'Tap "New Post" above to publish your first update!'
                : isKm ? 'សូមត្រឡប់មកពិនិត្យម្តងទៀតពេលក្រោយ។' : 'Check back soon for promos and updates.'}
            </p>
          </div>
        ) : (
          filteredPosts.map((post) => {
            const tagMeta = getTagMeta(post.tag);
            const liked = Boolean(likedPostIds[post.id]);
            return (
              <article
                key={post.id}
                data-testid={`announcement-card-${post.id}`}
                className={`overflow-hidden rounded-[24px] border bg-white p-4 shadow-xs transition-colors sm:p-6 dark:bg-[#15151E] ${
                  post.pinned
                    ? 'border-[#F59E0B]/60 dark:border-[#F59E0B]/40'
                    : 'border-[#F2D2E0] hover:border-[#E7A8C4] dark:border-[#272738]'
                }`}
              >
                {/* Author bar */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <SafeAvatar
                      src={post.authorPhotoUrl}
                      alt={post.authorName}
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-[#F59E0B]"
                      fallback={
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFF0F6] text-[#C9145C]">
                          <Megaphone className="h-4.5 w-4.5" />
                        </div>
                      }
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-display text-xs font-black text-[#2A1121] sm:text-sm dark:text-white">
                          {post.authorName}
                        </span>
                        <OwnerBadge className="px-1.5 py-0 text-[9px]" />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8E6A7D] dark:text-zinc-400">
                        <span>{formatAnnouncementTime(post.createdAtIso, isKm)}</span>
                        {post.pinned && (
                          <span className="inline-flex items-center gap-0.5 font-bold text-[#D97706] dark:text-amber-400">
                            <Pin className="h-3 w-3" />
                            <span>{isKm ? 'ខ្ទាស់' : 'Pinned'}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${tagMeta.badgeClass}`}>
                    {isKm ? tagMeta.labelKm : tagMeta.labelEn}
                  </span>
                </div>

                {/* Clickable full-page reader trigger */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => openFullPost(post.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openFullPost(post.id);
                    }
                  }}
                  className="mt-3.5 cursor-pointer text-left"
                >
                  <h2 className="font-display text-base font-black leading-[1.35] text-[#2A1121] hover:text-[#D81B68] sm:text-xl dark:text-white dark:hover:text-[#FF85B8]">
                    {post.title}
                  </h2>

                  {post.body.trim() && (
                    <div className="mt-2 line-clamp-5 overflow-hidden">
                      <RichAiContent content={post.body} compact />
                    </div>
                  )}
                </div>

                {post.media.length > 0 && (
                  <div className="mt-3.5" onClick={() => openFullPost(post.id)}>
                    <MediaRenderer media={post.media.slice(0, 2)} />
                  </div>
                )}

                {/* Engagement row */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F5DCE7] pt-3 dark:border-[#242434]">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void handleToggleLike(post);
                      }}
                      className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition-all active:scale-95 ${
                        liked
                          ? 'border-[#FDA4AF] bg-[#FFF1F2] text-[#E11D48] dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300'
                          : 'border-[#F0D5E2] bg-[#FFFBFD] text-[#5C3147] hover:text-[#E11D48] dark:border-[#2D2D3F] dark:bg-[#1C1C27] dark:text-zinc-300'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${liked ? 'fill-current' : ''}`} />
                      <span className="tabular-nums">{post.likeCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openFullPost(post.id)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#F0D5E2] bg-[#FFFBFD] px-3 text-xs font-extrabold text-[#5C3147] hover:text-[#1D4ED8] dark:border-[#2D2D3F] dark:bg-[#1C1C27] dark:text-zinc-300"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span className="tabular-nums">{post.commentCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void handleSharePost(post);
                      }}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#F0D5E2] bg-[#FFFBFD] px-3 text-xs font-extrabold text-[#5C3147] hover:text-[#0284C7] dark:border-[#2D2D3F] dark:bg-[#1C1C27] dark:text-zinc-300"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span className="tabular-nums">{post.shareCount}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => openFullPost(post.id)}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl bg-[#FFF0F6] px-3 text-xs font-extrabold text-[#C9145C] hover:bg-[#FFE0EC] dark:bg-[#2B1726] dark:text-[#FF85B8]"
                  >
                    <span>{isKm ? 'អានពេញមួយផ្ទាំង' : 'Read full post'}</span>
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
};
