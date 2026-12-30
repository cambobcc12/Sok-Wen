import { GoogleGenAI } from '@google/genai';

export type AiCommentVibe = 'funny_personal' | 'mixed' | 'praise' | 'questions';
export type AiCommentLanguage = 'bilingual' | 'km' | 'en';

export interface GenerateCommentsInput {
  title: string;
  body: string;
  tag?: string;
  mediaCaptions?: string[];
  hasVideo?: boolean;
  imageDataUrl?: string;
  count: number;
  vibe: AiCommentVibe;
  language: AiCommentLanguage;
  avoidTexts?: string[];
  batchIndex?: number;
}

export interface GeneratedCommentItem {
  authorName: string;
  text: string;
  language: 'km' | 'en';
  tone: 'funny' | 'personal' | 'praise' | 'question';
}

export interface ParsedDataUrlImage {
  mimeType: 'image/webp' | 'image/png' | 'image/jpeg' | 'image/gif';
  base64Data: string;
}

const MAX_DECODED_IMAGE_BYTES = 350 * 1024; // 350 KB decoded cap

/**
 * Safely validates and parses an inline raster image data URL without ever fetching remote URLs.
 */
export function parseSafeImageDataUrl(raw?: string): ParsedDataUrlImage | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^data:(image\/(?:webp|png|jpeg|jpg|gif));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType: ParsedDataUrlImage['mimeType'] =
    rawMime === 'image/jpg'
      ? 'image/jpeg'
      : (rawMime as ParsedDataUrlImage['mimeType']);
  const base64Data = match[2].replace(/\s+/g, '');
  if (!base64Data) return null;
  // Estimate decoded byte length
  const estimatedBytes = Math.floor((base64Data.length * 3) / 4);
  if (estimatedBytes > MAX_DECODED_IMAGE_BYTES) return null;
  return { mimeType, base64Data };
}

/**
 * Normalizes a comment string for duplicate detection across batches and posts.
 */
export function normalizeForDedup(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s\u200B\u200D\uFE0F.,!?;:'"()[\]{}។៕៖–—\-_]+/g, '')
    .trim();
}

/**
 * Strips any accidental markdown code fences and parses a JSON array of generated comments,
 * filtering out blanks, overly long entries, and duplicates against `avoidSet`.
 */
export function parseAndDedupeAiComments(
  rawOutput: string,
  avoidTexts: string[] = [],
  maxCount = 35,
): GeneratedCommentItem[] {
  const cleaned = (rawOutput ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!cleaned) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Attempt to salvage JSON array substring if trailing text appeared
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    if (start === -1 || end <= start) return [];
    try {
      parsed = JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return [];
    }
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { comments?: unknown }).comments)
      ? ((parsed as { comments: unknown[] }).comments)
      : [];

  const seen = new Set<string>(avoidTexts.map(normalizeForDedup).filter(Boolean));
  const out: GeneratedCommentItem[] = [];

  for (const item of list) {
    if (out.length >= maxCount) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const authorName = String(rec.authorName ?? '').trim().slice(0, 60);
    const text = String(rec.text ?? '').trim().slice(0, 500);
    if (!authorName || !text || text.length < 3) continue;

    const key = normalizeForDedup(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const language: 'km' | 'en' = /[\u1780-\u17FF]/.test(text) ? 'km' : 'en';

    const rawTone = String(rec.tone ?? '').toLowerCase();
    const tone: GeneratedCommentItem['tone'] =
      rawTone === 'funny' || rawTone === 'personal' || rawTone === 'praise' || rawTone === 'question'
        ? rawTone
        : 'personal';

    out.push({ authorName, text, language, tone });
  }

  return out;
}

function buildSystemInstruction(vibe: AiCommentVibe, language: AiCommentLanguage): string {
  const vibeGuide: Record<AiCommentVibe, string> = {
    funny_personal:
      'Focus heavily on witty, lighthearted humor, relatable real-life reactions ("bro this happened to me too", joking about friends/siblings/scammers, playful Cambodian internet slang like 555/ហិហិ/អូយ), and personal storytelling directly tied to details in the post and image/video.',
    mixed:
      'Blend varied realistic reactions: funny jokes (~30%), personal relatable experiences (~30%), genuine praise (~25%), and smart curious questions (~15%) directly referencing concrete details from the post.',
    praise:
      'Focus on warm, specific, realistic appreciation that mentions concrete takeaways from the post (never generic "good post" spam).',
    questions:
      'Focus on realistic, curious follow-up questions and friendly discussion sparked by specific points, steps, or offers in the post.',
  };

  const langGuide: Record<AiCommentLanguage, string> = {
    bilingual:
      'Mix languages naturally like real young Cambodian social-media users: about 60-65% in natural conversational Khmer (matching Khmer/English gamer slang like admin, OTP, link, save) and about 35-40% in casual natural English (some with Cambodian-English flair). Give Khmer comments varied Khmer or English names, and English comments varied international or Cambodian-English names.',
    km:
      'Write all comments in natural, everyday conversational Khmer (friendly, lively, not robotic textbook Khmer). Mix authentic Khmer names and cute gamer/social usernames.',
    en:
      'Write all comments in natural, casual, authentic English (varied lengths, playful phrasing, realistic emojis). Use diverse English/global/Cambodian-English display names.',
  };

  return [
    'You generate highly diverse, natural, human-sounding social-media comments tailored strictly to the specific post title, content, and image/video provided.',
    vibeGuide[vibe],
    langGuide[language],
    'CRITICAL VARIETY RULES:',
    '- Every single comment must feel like a completely different person wrote it: vary length (some short 3-6 words punchy reactions, some 1-2 sentence funny stories, some questions), punctuation, emoji usage (some with none, some with 1-2), and angle.',
    '- Reference SPECIFIC details, objects, characters, jokes, tips, or visuals actually present in the post text and attached image/video so nothing feels copied or generic.',
    '- Never repeat any comment sentence structure, joke, or phrase, and never repeat any comment listed in the AVOID list.',
    '- Display names must be unique across the batch and realistic (first names, nicknames, cute gamer tags, Khmer script names, English names).',
    '- Keep content safe, friendly, family-appropriate, and free of links, spam, hate, or profanity.',
  ].join('\n');
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function generateContextualComments(
  input: GenerateCommentsInput,
): Promise<{
  comments: GeneratedCommentItem[];
  usedImage: boolean;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error('GEMINI_API_KEY is not configured in Secrets.') as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const count = Math.max(1, Math.min(35, Math.floor(Number(input.count) || 15)));
  const title = String(input.title ?? '').trim().slice(0, 180);
  const body = String(input.body ?? '').trim().slice(0, 4000);
  const tag = String(input.tag ?? 'news').trim().slice(0, 32);
  const mediaCaptions = Array.isArray(input.mediaCaptions)
    ? input.mediaCaptions.map((c) => String(c ?? '').trim().slice(0, 200)).filter(Boolean).slice(0, 6)
    : [];
  const avoidTexts = Array.isArray(input.avoidTexts)
    ? input.avoidTexts.map((t) => String(t ?? '').trim().slice(0, 160)).filter(Boolean).slice(-90)
    : [];

  const parsedImage = parseSafeImageDataUrl(input.imageDataUrl);
  const batchIndex = Math.max(1, Math.floor(Number(input.batchIndex) || 1));

  const promptLines = [
    `Generate EXACTLY ${count} completely unique, fresh social-media comments for batch #${batchIndex} on this SakuraTopup post.`,
    `Category/Tag: ${tag}`,
    `Post Title: ${title || '(Untitled post)'}`,
    input.hasVideo ? 'Note: This post includes a video attachment.' : '',
    mediaCaptions.length > 0 ? `Media captions: ${mediaCaptions.join(' | ')}` : '',
    parsedImage ? 'I have attached the post image — react to visual details you see in it too!' : '',
    '',
    '--- POST CONTENT ---',
    body || '(Short visual post — react based on title, captions, and image.)',
    '--- END POST CONTENT ---',
    '',
    avoidTexts.length > 0
      ? `AVOID repeating these already-used comments or similar wording:\n${avoidTexts.map((t, i) => `${i + 1}. ${t}`).join('\n')}`
      : 'Make sure every comment takes a fresh, distinct angle.',
  ].filter(Boolean);

  const userContent: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  if (parsedImage) {
    userContent.push({
      type: 'image',
      mime_type: parsedImage.mimeType,
      data: parsedImage.base64Data,
    });
  }
  userContent.push({
    type: 'text',
    text: promptLines.join('\n'),
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: userContent,
    system_instruction: buildSystemInstruction(input.vibe, input.language),
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            authorName: {
              type: 'string',
              description: 'Realistic unique commenter display name (Khmer or English or cute gamer handle).',
            },
            text: {
              type: 'string',
              description: 'Natural, non-repetitive comment referencing the specific post text or image.',
            },
            language: {
              type: 'string',
              enum: ['km', 'en'],
            },
            tone: {
              type: 'string',
              enum: ['funny', 'personal', 'praise', 'question'],
            },
          },
          required: ['authorName', 'text', 'language', 'tone'],
        },
      },
    },
    store: false,
  });

  const rawText = interaction.output_text ?? '';
  const comments = parseAndDedupeAiComments(rawText, avoidTexts, count);

  return {
    comments,
    usedImage: Boolean(parsedImage),
  };
}
