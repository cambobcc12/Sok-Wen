export type AnnouncementTag = 'promo' | 'news' | 'update' | 'guide' | 'event';

export interface AnnouncementMedia {
  type: 'image' | 'video';
  url: string;
  caption?: string;
}

export interface AnnouncementPost {
  id: string;
  title: string;
  body: string;
  tag: AnnouncementTag;
  pinned?: boolean;
  media: AnnouncementMedia[];
  authorName: string;
  authorPhotoUrl: string;
  authorRole: 'owner';
  likeCount: number;
  commentCount: number;
  shareCount: number;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AnnouncementComment {
  id: string;
  postId: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl: string;
  isOwner: boolean;
  isSample?: boolean;
  parentId?: string;
  replyToName?: string;
  likeCount?: number;
  text: string;
  createdAtIso: string;
}

export type SafeVideoInfo =
  | { kind: 'youtube'; embedUrl: string; originalUrl: string }
  | { kind: 'vimeo'; embedUrl: string; originalUrl: string }
  | { kind: 'direct'; srcUrl: string; originalUrl: string }
  | { kind: 'link'; originalUrl: string };

export const ANNOUNCEMENT_LIMITS = {
  MAX_TITLE: 180,
  MAX_BODY: 20000,
  MAX_MEDIA: 6,
  MAX_CAPTION: 200,
  MAX_IMAGE_DATA_URL: 160000,
  MAX_URL: 600,
  MAX_AUTHOR_NAME: 100,
  MAX_AUTHOR_PHOTO: 500,
  MAX_COMMENT: 1200,
  MAX_DOC_MEDIA_TOTAL: 680000,
} as const;

export const ANNOUNCEMENT_TAGS: Array<{
  id: AnnouncementTag;
  labelKm: string;
  labelEn: string;
  badgeClass: string;
}> = [
  {
    id: 'promo',
    labelKm: 'ប្រូម៉ូសិន',
    labelEn: 'Promo',
    badgeClass: 'bg-[#FFF1F5] text-[#C9145C] border-[#F8B4CE] dark:bg-pink-950/50 dark:text-pink-300 dark:border-pink-700/50',
  },
  {
    id: 'news',
    labelKm: 'ព័ត៌មាន',
    labelEn: 'News',
    badgeClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-700/50',
  },
  {
    id: 'update',
    labelKm: 'អាប់ដេត',
    labelEn: 'Update',
    badgeClass: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/50',
  },
  {
    id: 'guide',
    labelKm: 'មេរៀន / ណែនាំ',
    labelEn: 'Guide',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700/50',
  },
  {
    id: 'event',
    labelKm: 'ព្រឹត្តិការណ៍',
    labelEn: 'Event',
    badgeClass: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE] dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-700/50',
  },
];

export function getTagMeta(tag: string) {
  return ANNOUNCEMENT_TAGS.find((t) => t.id === tag) ?? ANNOUNCEMENT_TAGS[1];
}

/**
 * Validates that an image URL is either a safe HTTPS link or a raster image data URL.
 * Rejects javascript:, vbscript:, data:text/html, data:image/svg+xml, etc.
 */
export function isSafeImageUrl(raw: string): boolean {
  const url = raw.trim();
  if (!url) return false;
  if (/^https:\/\//i.test(url)) return true;
  if (/^data:image\/(webp|png|jpeg|jpg|gif);base64,/i.test(url)) return true;
  return false;
}

/**
 * Validates an HTTPS video URL and extracts safe allowlisted embed URLs for YouTube / Vimeo
 * or direct MP4/WebM/MOV files without ever embedding untrusted iframe origins.
 */
export function parseSafeVideoEmbed(raw: string): SafeVideoInfo | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\.|^m\./, '');

  // YouTube (watch, youtu.be, shorts, embed)
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    let vid = '';
    if (parsed.pathname === '/watch') {
      vid = parsed.searchParams.get('v') ?? '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      vid = parsed.pathname.split('/')[2] ?? '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      vid = parsed.pathname.split('/')[2] ?? '';
    } else if (parsed.pathname.startsWith('/live/')) {
      vid = parsed.pathname.split('/')[2] ?? '';
    }
    if (/^[a-zA-Z0-9_-]{11}$/.test(vid)) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${vid}?rel=0`,
        originalUrl: parsed.toString(),
      };
    }
  }
  if (host === 'youtu.be') {
    const vid = parsed.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
    if (/^[a-zA-Z0-9_-]{11}$/.test(vid)) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${vid}?rel=0`,
        originalUrl: parsed.toString(),
      };
    }
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = parsed.pathname.match(/\/(?:video\/)?(\d{6,14})/);
    if (match) {
      return {
        kind: 'vimeo',
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
        originalUrl: parsed.toString(),
      };
    }
  }

  // Direct HTML5 video file
  if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(parsed.pathname + parsed.search)) {
    return {
      kind: 'direct',
      srcUrl: parsed.toString(),
      originalUrl: parsed.toString(),
    };
  }

  // Safe external video link fallback (TikTok, Facebook, Telegram, Drive, etc.)
  return {
    kind: 'link',
    originalUrl: parsed.toString(),
  };
}

/**
 * Preserves 100% of pasted AI text (Khmer, Unicode math symbols, emojis, colored emoji digits,
 * subscripts/superscripts, tables, arrows, exact line breaks) while converting ChatGPT/Gemini/Claude
 * LaTeX delimiters (`\[...\]` and `\(...\)`) into remark-math `$$...$$` safely outside code blocks.
 * Single `$` currency amounts like `$5.00 - $12.99` are NEVER altered.
 */
export function normalizeAiRichText(raw: string): string {
  if (!raw) return '';
  // Normalize CRLF -> LF only; preserve all characters faithfully
  const unified = raw.replace(/\r\n?/g, '\n');

  // Split by fenced code blocks (```...```) so code samples remain untouched verbatim
  const parts = unified.split(/(```[\s\S]*?```)/g);
  return parts
    .map((segment, idx) => {
      if (idx % 2 === 1) return segment;

      // Clean NBSP (\u00A0 from ChatGPT/Docs) & soft-hyphens/BOM, while keeping
      // Khmer ZWSP (\u200B), Emoji ZWJ (\u200D), and Emoji VS16 (\uFE0F) intact.
      let out = segment
        .replace(/\u00A0/g, ' ')
        .replace(/\uFEFF|\u00AD/g, '');

      // Convert block LaTeX \[ ... \] -> \n$$\n...\n$$\n
      out = out.replace(/\\\[([\s\S]*?)\\\]/g, (_match, expr: string) => {
        const clean = expr.trim();
        return clean ? `\n$$\n${clean}\n$$\n` : '';
      });

      // Convert inline LaTeX \( ... \) -> $$...$$ (compatible with singleDollarTextMath: false)
      out = out.replace(/\\\((.+?)\\\)/g, (_match, expr: string) => {
        const clean = expr.trim();
        return clean ? `$$${clean}$$` : '';
      });

      // Prevent a standalone `---` divider right after a paragraph from turning that
      // paragraph into an accidental Setext H2 heading.
      out = out.replace(/([^\n])\n([ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*(?=\n|$))/g, '$1\n\n$2');

      // Fix CommonMark closing `**` bold edge case in Khmer/punctuation:
      // e.g. `**សូមចងចាំ៖**ការហៅ` -> `**សូមចងចាំ៖** ការហៅ`
      //      `**(OTP)**កុំចែករំលែក` -> `**(OTP)** កុំចែករំលែក`
      out = out.replace(
        /\*\*([^\n*]+?[\u17D4-\u17D6\u17D9\u17DA:!?.,;)\]"”’}])\*\*(?=[^\s*.,;:!?)\]"”’}\u17D4-\u17D6])/g,
        '**$1** ',
      );

      // Fix missing space after start-of-line multi-hash headings (`##Title` -> `## Title`)
      // without touching `#hashtag`, `#1`, or hex colors.
      out = out.replace(
        /(^[ \t]*#{2,6})([^\s#\n])/gm,
        '$1 $2',
      );

      return out;
    })
    .join('');
}

/** Format a post/comment timestamp nicely in Cambodia time. */
export function formatAnnouncementTime(iso: string, isKm: boolean): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return isKm ? 'ថ្មីៗនេះ' : 'Just now';

  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return isKm ? 'មុននេះបន្តិច' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isKm ? `${diffMin} នាទីមុន` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isKm ? `${diffHr} ម៉ោងមុន` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return isKm ? `${diffDay} ថ្ងៃមុន` : `${diffDay}d ago`;

  try {
    return new Date(ms).toLocaleDateString(isKm ? 'km-KH' : 'en-US', {
      timeZone: 'Asia/Phnom_Penh',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function generateAnnouncementId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `post_${ts}_${rand}`;
}

export function generateCommentId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `cmt_${ts}_${rand}`;
}
