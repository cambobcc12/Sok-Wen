import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  Heart,
  Loader2,
  MessageCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ANNOUNCEMENT_LIMITS,
  formatAnnouncementTime,
  generateCommentId,
  mergeAnnouncementComments,
  type AnnouncementComment,
  type AnnouncementPost,
} from '../utils/announcements';
import { formatCompactCount } from '../utils/communityPresets';
import type { UserProfileData } from '../utils/storeLogic';
import { AdminCrownBadge, OwnerBadge } from './BrandLogo';
import { SafeAvatar } from './SafeAvatar';

interface CommentDrawerProps {
  post: AnnouncementPost | null;
  open: boolean;
  isKm: boolean;
  user: UserProfileData | null;
  isAdmin: boolean;
  onClose: () => void;
  onOpenLogin: () => void;
  onToast: (message: string) => void;
}

function docToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export const CommentDrawer: React.FC<CommentDrawerProps> = ({
  post,
  open,
  isKm,
  user,
  isAdmin,
  onClose,
  onOpenLogin,
  onToast,
}) => {
  const [firestoreComments, setFirestoreComments] = useState<AnnouncementComment[]>([]);
  const [serverComments, setServerComments] = useState<AnnouncementComment[]>([]);
  const [serverActorUid, setServerActorUid] = useState<string | null>(null);
  const [displayLimit, setDisplayLimit] = useState(200);
  const [loading, setLoading] = useState(false);
  const [sortMode, setSortMode] = useState<'top' | 'new'>('top');
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [likingId, setLikingId] = useState<string | null>(null);
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [replyTarget, setReplyTarget] = useState<{
    parentId: string;
    replyToName: string;
  } | null>(null);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Escape to close & lock body scroll while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  // Real-time Firestore comments stream + authenticated server member comments stream
  useEffect(() => {
    if (!open || !post?.id) {
      setFirestoreComments([]);
      setServerComments([]);
      setServerActorUid(null);
      setReplyTarget(null);
      setDisplayLimit(200);
      return;
    }
    const postId = post.id;
    let cancelled = false;
    setLoading(true);
    const q = query(
      collection(db, 'announcements', postId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(displayLimit),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: AnnouncementComment[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            postId,
            authorUid: String(data.authorUid ?? ''),
            authorName: String(data.authorName ?? 'Member'),
            authorPhotoUrl: typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl : '',
            isOwner: Boolean(data.isOwner),
            isSample: Boolean(data.isSample),
            parentId: typeof data.parentId === 'string' && data.parentId ? data.parentId : undefined,
            replyToName:
              typeof data.replyToName === 'string' && data.replyToName
                ? data.replyToName
                : undefined,
            likeCount: Math.max(0, Number(data.likeCount ?? 0)),
            text: typeof data.text === 'string' ? data.text : '',
            createdAtIso: docToIso(data.createdAt),
          };
        });
        setFirestoreComments(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, `announcements/${postId}/comments`);
      },
    );

    void (async () => {
      try {
        const headers: Record<string, string> = {};
        if (auth.currentUser) {
          const tok = await auth.currentUser.getIdToken().catch(() => '');
          if (tok) headers.Authorization = `Bearer ${tok}`;
        }
        const res = await fetch(`/api/announcements/${encodeURIComponent(postId)}/engagement`, {
          credentials: 'include',
          headers,
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          ok?: boolean;
          actorUid?: string | null;
          comments?: AnnouncementComment[];
          likedCommentIds?: string[];
        };
        if (!data.ok || cancelled) return;
        setServerActorUid(data.actorUid ?? null);
        setServerComments(Array.isArray(data.comments) ? data.comments : []);
        if (Array.isArray(data.likedCommentIds) && data.likedCommentIds.length > 0) {
          setLikedIds((prev) => {
            const next = { ...prev };
            for (const id of data.likedCommentIds!) next[id] = true;
            return next;
          });
        }
      } catch {
        // non-blocking supplement
      }
    })();

    return () => {
      cancelled = true;
      unsub();
    };
  }, [open, post?.id, displayLimit, user?.uid]);

  const comments = useMemo(
    () => mergeAnnouncementComments(firestoreComments, serverComments),
    [firestoreComments, serverComments],
  );

  // Sync per-comment like markers for Firebase-authenticated user (one-time get per comment)
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!open || !post?.id || !uid || firestoreComments.length === 0) {
      if (!user) setLikedIds({});
      return;
    }
    let cancelled = false;
    const postId = post.id;
    void (async () => {
      const next: Record<string, boolean> = {};
      await Promise.all(
        firestoreComments.slice(0, 80).map(async (c) => {
          try {
            const snap = await getDoc(
              doc(db, 'announcements', postId, 'comments', c.id, 'likes', uid),
            );
            if (snap.exists()) next[c.id] = true;
          } catch {
            // ignore individual lookup errors
          }
        }),
      );
      if (!cancelled) setLikedIds((prev) => ({ ...prev, ...next }));
    })();
    return () => {
      cancelled = true;
    };
  }, [open, post?.id, user?.uid, firestoreComments.length]);

  // Group into top-level comments and replies keyed by root parentId
  const { rootComments, repliesByParent } = useMemo(() => {
    const roots: AnnouncementComment[] = [];
    const map: Record<string, AnnouncementComment[]> = {};
    const validIds = new Set(comments.map((c) => c.id));

    for (const c of comments) {
      if (c.parentId && validIds.has(c.parentId)) {
        if (!map[c.parentId]) map[c.parentId] = [];
        map[c.parentId].push(c);
      } else {
        roots.push(c);
      }
    }

    const sortedRoots = [...roots].sort((a, b) => {
      if (sortMode === 'top') {
        const diff = (b.likeCount ?? 0) - (a.likeCount ?? 0);
        if (diff !== 0) return diff;
      }
      return Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso);
    });

    return { rootComments: sortedRoots, repliesByParent: map };
  }, [comments, sortMode]);

  const handleToggleCommentLike = async (comment: AnnouncementComment) => {
    if (!post) return;
    if (!user) {
      onToast(isKm ? 'សូមចូលគណនីជាមុនដើម្បីចុចបេះដូងមតិ។' : 'Sign in to like comments.');
      onOpenLogin();
      return;
    }
    if (likingId === comment.id) return;
    setLikingId(comment.id);
    const already = Boolean(likedIds[comment.id]);
    const isServerComment = serverComments.some((sc) => sc.id === comment.id);
    const uid = auth.currentUser?.uid;

    setLikedIds((prev) => ({ ...prev, [comment.id]: !already }));
    if (isServerComment || !uid) {
      try {
        const headers: Record<string, string> = {};
        if (auth.currentUser) {
          const tok = await auth.currentUser.getIdToken().catch(() => '');
          if (tok) headers.Authorization = `Bearer ${tok}`;
        }
        const res = await fetch(
          `/api/announcements/${encodeURIComponent(post.id)}/comments/${encodeURIComponent(comment.id)}/like`,
          { method: 'POST', credentials: 'include', headers },
        );
        if (!res.ok) {
          setLikedIds((prev) => ({ ...prev, [comment.id]: already }));
          onToast(isKm ? 'មិនអាចចុចបេះដូងបានទេ។' : 'Could not update comment like.');
          return;
        }
        const data = (await res.json()) as { ok?: boolean; liked?: boolean; likeCount?: number };
        if (data.ok) {
          setLikedIds((prev) => ({ ...prev, [comment.id]: Boolean(data.liked) }));
          setServerComments((prev) =>
            prev.map((sc) =>
              sc.id === comment.id && typeof data.likeCount === 'number'
                ? { ...sc, likeCount: data.likeCount }
                : sc,
            ),
          );
        }
      } catch {
        setLikedIds((prev) => ({ ...prev, [comment.id]: already }));
        onToast(isKm ? 'មិនអាចចុចបេះដូងបានទេ។' : 'Could not update comment like.');
      } finally {
        setLikingId(null);
      }
      return;
    }

    try {
      const batch = writeBatch(db);
      const likeRef = doc(db, 'announcements', post.id, 'comments', comment.id, 'likes', uid);
      const cmtRef = doc(db, 'announcements', post.id, 'comments', comment.id);
      if (already) {
        batch.delete(likeRef);
        batch.update(cmtRef, { likeCount: increment(-1) });
      } else {
        batch.set(likeRef, { userId: uid, createdAt: serverTimestamp() });
        batch.update(cmtRef, { likeCount: increment(1) });
      }
      await batch.commit();
    } catch (err) {
      setLikedIds((prev) => ({ ...prev, [comment.id]: already }));
      onToast(isKm ? 'មិនអាចចុចបេះដូងបានទេ។' : 'Could not update comment like.');
      console.error('Comment like error:', err);
    } finally {
      setLikingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post) return;
    if (!user) {
      onToast(isKm ? 'សូមចូលគណនីដើម្បីបញ្ចេញមតិ។' : 'Please sign in to comment.');
      onOpenLogin();
      return;
    }
    const clean = text.trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_COMMENT);
    if (!clean || submitting) return;
    setSubmitting(true);
    const uid = auth.currentUser?.uid;
    const commentId = generateCommentId();

    // Email / Phone / Telegram member path (works without Firebase Google Auth — zero login loop!)
    if (!uid) {
      try {
        const res = await fetch(
          `/api/announcements/${encodeURIComponent(post.id)}/comments`,
          {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: commentId,
              text: clean,
              parentId: replyTarget?.parentId,
              replyToName: replyTarget?.replyToName,
            }),
          },
        );
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          comment?: AnnouncementComment;
        };
        if (!res.ok || !data.ok || !data.comment) {
          onToast(
            res.status === 401
              ? isKm
                ? 'សម័យចូលគណនីបានផុតកំណត់។ សូមចូលម្តងទៀត។'
                : 'Session expired. Please sign in again.'
              : data.error || (isKm ? 'មិនអាចផ្ញើមតិបានទេ។' : 'Could not post comment.'),
          );
          if (res.status === 401) onOpenLogin();
          return;
        }
        setServerComments((prev) => [data.comment!, ...prev]);
        if (replyTarget) {
          setExpandedParents((prev) => ({ ...prev, [replyTarget.parentId]: true }));
        }
        setText('');
        setReplyTarget(null);
        onToast(isKm ? 'បានផ្ញើមតិរួចរាល់!' : 'Comment posted!');
        if (!replyTarget) {
          scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        }
      } catch {
        onToast(isKm ? 'មិនអាចផ្ញើមតិបានទេ។ សូមសាកម្តងទៀត។' : 'Could not post comment.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      const batch = writeBatch(db);
      const cmtRef = doc(db, 'announcements', post.id, 'comments', commentId);
      const postRef = doc(db, 'announcements', post.id);

      const payload: Record<string, unknown> = {
        id: commentId,
        postId: post.id,
        authorUid: uid,
        authorName: user.displayName.trim().slice(0, 80) || 'Member',
        authorPhotoUrl: (user.photoUrl ?? '').trim().slice(0, ANNOUNCEMENT_LIMITS.MAX_AUTHOR_PHOTO),
        isOwner: isAdmin,
        likeCount: 0,
        text: clean,
        createdAt: serverTimestamp(),
      };
      if (replyTarget) {
        payload.parentId = replyTarget.parentId;
        payload.replyToName = replyTarget.replyToName.slice(0, 80);
      }

      batch.set(cmtRef, payload);
      batch.update(postRef, { commentCount: increment(1) });
      await batch.commit();

      if (replyTarget) {
        setExpandedParents((prev) => ({ ...prev, [replyTarget.parentId]: true }));
      }
      setText('');
      setReplyTarget(null);
      onToast(isKm ? 'បានផ្ញើមតិរួចរាល់!' : 'Comment posted!');
      if (!replyTarget) {
        scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      onToast(isKm ? 'មិនអាចផ្ញើមតិបានទេ។ សូមសាកម្តងទៀត។' : 'Could not post comment.');
      console.error('Comment submit error:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (comment: AnnouncementComment) => {
    if (!post) return;
    const isServerComment = serverComments.some((sc) => sc.id === comment.id);
    if (isServerComment) {
      try {
        const headers: Record<string, string> = {};
        if (auth.currentUser) {
          const tok = await auth.currentUser.getIdToken().catch(() => '');
          if (tok) headers.Authorization = `Bearer ${tok}`;
        }
        const res = await fetch(
          `/api/announcements/${encodeURIComponent(post.id)}/comments/${encodeURIComponent(comment.id)}`,
          { method: 'DELETE', credentials: 'include', headers },
        );
        if (!res.ok) {
          onToast(isKm ? 'មិនអាចលុបមតិបានទេ។' : 'Could not delete comment.');
          return;
        }
        setServerComments((prev) => prev.filter((sc) => sc.id !== comment.id));
        onToast(isKm ? 'បានលុបមតិ។' : 'Comment deleted.');
      } catch {
        onToast(isKm ? 'មិនអាចលុបមតិបានទេ។' : 'Could not delete comment.');
      }
      return;
    }
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'announcements', post.id, 'comments', comment.id));
      if (post.commentCount > 0) {
        batch.update(doc(db, 'announcements', post.id), { commentCount: increment(-1) });
      }
      await batch.commit();
      onToast(isKm ? 'បានលុបមតិ។' : 'Comment deleted.');
    } catch (err) {
      onToast(isKm ? 'មិនអាចលុបមតិបានទេ។' : 'Could not delete comment.');
      console.error('Delete comment error:', err);
    }
  };

  const startReply = (parentId: string, replyToName: string) => {
    if (!user) {
      onToast(isKm ? 'សូមចូលគណនីដើម្បីឆ្លើយតប។' : 'Sign in to reply.');
      onOpenLogin();
      return;
    }
    setReplyTarget({ parentId, replyToName });
    window.setTimeout(() => inputRef.current?.focus(), 60);
  };

  if (!open || !post) return null;

  const totalDisplayed = Math.max(comments.length, post.commentCount);

  const renderCommentRow = (cmt: AnnouncementComment, isReply = false, rootId = cmt.id) => {
    const liked = Boolean(likedIds[cmt.id]);
    const canDelete =
      isAdmin ||
      Boolean(auth.currentUser?.uid && cmt.authorUid === auth.currentUser.uid) ||
      Boolean(serverActorUid && cmt.authorUid === serverActorUid);

    return (
      <div
        key={cmt.id}
        className={`flex items-start gap-2.5 ${isReply ? 'pl-10 pt-2.5' : 'py-3'}`}
      >
        <SafeAvatar
          src={cmt.authorPhotoUrl}
          alt={cmt.authorName}
          className={`${isReply ? 'h-7 w-7' : 'h-9 w-9'} shrink-0 rounded-full object-cover ${
            cmt.isOwner
              ? 'ring-2 ring-[#1D63ED]'
              : cmt.isAdminVerified
                ? 'ring-2 ring-violet-500'
                : 'ring-1 ring-[#EAC0D4] dark:ring-white/15'
          }`}
          fallback={
            <div
              className={`${isReply ? 'h-7 w-7 text-[10px]' : 'h-9 w-9 text-xs'} flex shrink-0 items-center justify-center rounded-full bg-[#FFF0F6] font-black text-[#C9145C] dark:bg-[#2A1926] dark:text-[#FF85B8]`}
            >
              {cmt.authorName.slice(0, 1).toUpperCase()}
            </div>
          }
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-[12px] font-extrabold text-[#2A1121] dark:text-zinc-100">
              {cmt.authorName}
            </span>
            {cmt.isOwner ? (
              <OwnerBadge className="px-1.5 py-0 text-[9px]" />
            ) : cmt.isAdminVerified ? (
              <AdminCrownBadge className="h-3.5 w-3.5" title="Verified Admin" />
            ) : null}
          </div>

          <p className="mt-0.5 whitespace-pre-wrap break-words text-[13.5px] leading-[1.45] text-[#2F1B26] dark:text-zinc-200">
            {isReply && cmt.replyToName && (
              <span className="mr-1 font-bold text-[#0284C7] dark:text-sky-400">
                @{cmt.replyToName}
              </span>
            )}
            {cmt.text}
          </p>

          <div className="mt-1.5 flex items-center gap-3.5 text-[11px] font-semibold text-[#8E6A7D] dark:text-zinc-400">
            <span>{formatAnnouncementTime(cmt.createdAtIso, isKm)}</span>
            <button
              type="button"
              onClick={() => startReply(rootId, cmt.authorName)}
              className="cursor-pointer font-bold text-[#6E455C] hover:text-[#D81B68] dark:text-zinc-400 dark:hover:text-[#FF85B8]"
            >
              {isKm ? 'ឆ្លើយតប' : 'Reply'}
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => {
                  void handleDelete(cmt);
                }}
                aria-label={isKm ? 'លុបមតិ' : 'Delete comment'}
                className="cursor-pointer text-[#B91C1C]/80 hover:text-[#B91C1C] dark:text-rose-400/80 dark:hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* TikTok-style right-aligned heart column */}
        <button
          type="button"
          onClick={() => {
            void handleToggleCommentLike(cmt);
          }}
          aria-label={isKm ? 'ចុចបេះដូងមតិ' : 'Like comment'}
          className="flex w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 pt-0.5 text-[#8E6A7D] transition-transform active:scale-90 dark:text-zinc-400"
        >
          <Heart
            className={`h-4.5 w-4.5 transition-colors ${
              liked
                ? 'fill-[#FE2C55] text-[#FE2C55]'
                : 'hover:text-[#FE2C55]'
            }`}
          />
          <span
            className={`text-[10.5px] font-bold tabular-nums ${
              liked ? 'text-[#FE2C55]' : ''
            }`}
          >
            {formatCompactCount(cmt.likeCount)}
          </span>
        </button>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={isKm ? 'ផ្ទាំងមតិយោបល់' : 'Comments'}
      data-testid="comment-drawer"
    >
      {/* Dimmed backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Bottom Sheet (Mobile) / Right Drawer (Desktop) */}
      <div className="relative z-10 flex h-[78vh] w-full flex-col overflow-hidden rounded-t-[28px] border-t border-[#F0CFE0] bg-white shadow-2xl sm:h-full sm:w-[440px] sm:rounded-none sm:border-t-0 sm:border-l dark:border-[#2A2A3B] dark:bg-[#14141D]">
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-[#E5C9D7] dark:bg-white/20" />
        </div>

        {/* Sticky header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#F2D8E5] px-4 py-3 dark:border-[#262637]">
          <div className="flex min-w-0 items-center gap-2">
            <MessageCircle className="h-4.5 w-4.5 shrink-0 text-[#D81B68] dark:text-[#FF85B8]" />
            <h2 className="truncate font-display text-sm font-black text-[#2A1121] sm:text-base dark:text-white">
              {isKm
                ? `មតិយោបល់ (${formatCompactCount(totalDisplayed)})`
                : `${formatCompactCount(totalDisplayed)} Comments`}
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center rounded-xl bg-[#F9EDF3] p-0.5 text-[11px] font-bold dark:bg-[#20202E]">
              <button
                type="button"
                onClick={() => setSortMode('top')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 transition-colors ${
                  sortMode === 'top'
                    ? 'bg-white text-[#D81B68] shadow-xs dark:bg-[#312132] dark:text-[#FF85B8]'
                    : 'text-[#7B5268] dark:text-zinc-400'
                }`}
              >
                {isKm ? 'ពេញនិយម' : 'Top'}
              </button>
              <button
                type="button"
                onClick={() => setSortMode('new')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 transition-colors ${
                  sortMode === 'new'
                    ? 'bg-white text-[#D81B68] shadow-xs dark:bg-[#312132] dark:text-[#FF85B8]'
                    : 'text-[#7B5268] dark:text-zinc-400'
                }`}
              >
                {isKm ? 'ថ្មីៗ' : 'New'}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={isKm ? 'បិទ' : 'Close'}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#F7EAF1] text-[#5C3147] hover:bg-[#F2D5E4] dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tiny post context line */}
        <div className="truncate border-b border-[#F8E7F0] bg-[#FFF9FC] px-4 py-1.5 text-[11px] font-semibold text-[#7D566A] dark:border-[#212131] dark:bg-[#191924] dark:text-zinc-400">
          {post.title}
        </div>

        {/* Scrollable comments list */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-2">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-[#8E6A7D] dark:text-zinc-400">
              <Loader2 className="h-5 w-5 animate-spin text-[#D81B68]" />
              <span>{isKm ? 'កំពុងទាញមតិ...' : 'Loading comments...'}</span>
            </div>
          ) : rootComments.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF0F6] text-[#D81B68] dark:bg-[#2A1926] dark:text-[#FF85B8]">
                <MessageCircle className="h-6 w-6" />
              </div>
              <p className="text-xs font-bold text-[#5C3147] dark:text-zinc-200">
                {isKm ? 'មិនទាន់មានមតិនៅឡើយទេ' : 'No comments yet'}
              </p>
              <p className="text-[11px] text-[#8E6A7D] dark:text-zinc-400">
                {isKm
                  ? 'សូមជាអ្នកបញ្ចេញមតិដំបូងគេ!'
                  : 'Be the first to share your thoughts!'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F7E5EE]/70 dark:divide-white/6">
              {rootComments.map((root) => {
                const replies = repliesByParent[root.id] ?? [];
                const isExpanded = Boolean(expandedParents[root.id]);

                return (
                  <div key={root.id} className="pb-1">
                    {renderCommentRow(root, false, root.id)}

                    {replies.length > 0 && (
                      <div className="pb-2">
                        {isExpanded && (
                          <div className="space-y-0.5">
                            {replies.map((reply) => renderCommentRow(reply, true, root.id))}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedParents((prev) => ({
                              ...prev,
                              [root.id]: !isExpanded,
                            }))
                          }
                          className="mt-1 ml-11 inline-flex cursor-pointer items-center gap-1 text-[11px] font-extrabold text-[#7B5268] hover:text-[#D81B68] dark:text-zinc-400 dark:hover:text-[#FF85B8]"
                        >
                          <CornerDownRight className="h-3 w-3" />
                          <span>
                            {isExpanded
                              ? isKm ? 'លាក់ចម្លើយ' : 'Hide replies'
                              : isKm
                                ? `មើលចម្លើយ (${replies.length})`
                                : `View ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              {comments.length >= displayLimit && displayLimit < 800 && (
                <div className="py-4 text-center">
                  <button
                    type="button"
                    onClick={() => setDisplayLimit((prev) => Math.min(800, prev + 200))}
                    className="cursor-pointer rounded-xl border border-[#EAC0D4] bg-[#FFFBFD] px-4 py-2 text-xs font-extrabold text-[#C9145C] hover:bg-[#FFF0F6] dark:border-[#303044] dark:bg-[#1E1E2B] dark:text-[#FF85B8]"
                  >
                    {isKm ? 'មើលមតិបន្ថែម (+200)' : 'Load more comments (+200)'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky bottom composer */}
        <div className="border-t border-[#F2D8E5] bg-white px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-[#262637] dark:bg-[#14141D]">
          {replyTarget && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-[#FFF0F6] px-3 py-1.5 text-[11px] font-bold text-[#9D174D] dark:bg-[#2A1926] dark:text-[#FF85B8]">
              <span className="truncate">
                {isKm
                  ? `កំពុងឆ្លើយតបទៅ @${replyTarget.replyToName}`
                  : `Replying to @${replyTarget.replyToName}`}
              </span>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                aria-label="Cancel reply"
                className="cursor-pointer rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              void handleSubmit(e);
            }}
            className="flex items-center gap-2"
          >
            <SafeAvatar
              src={user?.photoUrl ?? ''}
              alt={user?.displayName ?? 'You'}
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#EAC0D4] dark:ring-white/15"
              fallback={
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFF0F6] text-xs font-black text-[#C9145C] dark:bg-[#2A1926] dark:text-[#FF85B8]">
                  {(user?.displayName ?? 'U').slice(0, 1).toUpperCase()}
                </div>
              }
            />
            <input
              ref={inputRef}
              type="text"
              maxLength={ANNOUNCEMENT_LIMITS.MAX_COMMENT}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => {
                if (!user) onOpenLogin();
              }}
              placeholder={
                user
                  ? replyTarget
                    ? isKm
                      ? `ឆ្លើយតបទៅ @${replyTarget.replyToName}...`
                      : `Reply to @${replyTarget.replyToName}...`
                    : isKm
                      ? 'បន្ថែមមតិយោបល់...'
                      : 'Add a comment...'
                  : isKm
                    ? 'ចូលគណនីដើម្បីបញ្ចេញមតិ...'
                    : 'Sign in to comment...'
              }
              className="min-h-[40px] flex-1 rounded-full border border-[#EBC7D9] bg-[#FAF4F7] px-4 text-[13px] text-[#2A1121] placeholder:text-[#9C788B] focus:border-[#D81B68] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D81B68]/15 dark:border-[#303044] dark:bg-[#1E1E2B] dark:text-white dark:placeholder:text-zinc-500 dark:focus:bg-[#232334]"
            />
            <button
              type="submit"
              disabled={submitting || !text.trim()}
              aria-label={isKm ? 'ផ្ញើមតិ' : 'Send comment'}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-[#FF4D94] to-[#D81B68] text-white shadow-sm transition-transform active:scale-95 disabled:opacity-45"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
