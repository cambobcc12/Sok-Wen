export type CommentPresetTone = 'praise' | 'funny' | 'question' | 'mixed' | 'custom';

export interface PresetCommentDraft {
  id: string;
  authorName: string;
  authorPhotoUrl: string;
  text: string;
  likeCount: number;
  tone: Exclude<CommentPresetTone, 'mixed' | 'custom'> | 'custom';
}

export const COMMUNITY_PERSONAS: Array<{ name: string; avatar: string }> = [
  {
    name: 'សុខា (Sokha)',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=SokhaKH&backgroundColor=ffd5dc',
  },
  {
    name: 'Dara Gaming',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=DaraGaming&backgroundColor=c0aede',
  },
  {
    name: 'ស្រីនាថ ✨',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=Sreyneath&backgroundColor=ffdfbf',
  },
  {
    name: 'Vannak MLBB',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=VannakMLBB&backgroundColor=d1d4f9',
  },
  {
    name: 'ចរិយា',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=Chariya&backgroundColor=b6e3f4',
  },
  {
    name: 'BoraFF_',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=BoraFF&backgroundColor=ffd5dc',
  },
  {
    name: 'Kanha Cute',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=KanhaCute&backgroundColor=c0aede',
  },
  {
    name: 'Mengkong',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=Mengkong&backgroundColor=b6e3f4',
  },
  {
    name: 'ពិសី 🌸',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=Pisey&backgroundColor=ffdfbf',
  },
  {
    name: 'Rithy_TG',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=RithyTG&backgroundColor=d1d4f9',
  },
  {
    name: 'នីតា',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=NitaKH&backgroundColor=ffd5dc',
  },
  {
    name: 'Kosal Pro',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=KosalPro&backgroundColor=b6e3f4',
  },
  {
    name: 'Sopheak',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=Sopheak&backgroundColor=c0aede',
  },
  {
    name: 'លីនដា (Linda)',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=LindaKH&backgroundColor=ffdfbf',
  },
  {
    name: 'Tola Roblox',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=TolaRoblox&backgroundColor=d1d4f9',
  },
  {
    name: 'វិសាល',
    avatar: 'https://api.dicebear.com/9.x/adventurer/svg?seed=VisalKH&backgroundColor=b6e3f4',
  },
];

const PRAISE_POOL = [
  'អត្ថបទនេះមានប្រយោជន៍ខ្លាំងណាស់បង អរគុណសម្រាប់ការចែករំលែក ❤️',
  'អានហើយយល់ច្បាស់តែម្តង ល្អណាស់សម្រាប់អ្នកទើបលេងថ្មី!',
  'ព័ត៌មានលម្អិតងាយយល់ ហាង Sakura យកចិត្តទុកដាក់អតិថិជនមែន 👍',
  'សរសើរ admin មែនទែន ប្រាប់ចំណុចសំខាន់ៗច្បាស់ៗល្អណាស់ 🔥',
  'ទុកចិត្តហាងនេះយូរហើយ សេវាកម្មលឿន ហើយមានអត្ថបទល្អៗចែករំលែកទៀត ✨',
  'ចែករំលែកឱ្យមិត្តភក្តិបានដឹងដែរ ពិតជាមានប្រយោជន៍មែន!',
  'Very helpful post! Clear and easy to follow 💯',
  'ចំណុចនេះសំខាន់ណាស់ គួរតែអានឱ្យចប់ទាំងអស់គ្នា ❤️',
  'Admin ពន្យល់បានល្អណាស់ សូមបន្តផុសអត្ថបទបែបនេះទៀត!',
  'ល្អបំផុតបង អរគុណដែលជួយការពារ និងណែនាំអតិថិជន 🙏',
];

const FUNNY_POOL = [
  'អានចប់ភ្លាម រត់ទៅឆែកគណនីខ្លួនឯងភ្លាម 555 😂',
  'មុននេះស្ទើរតែចាញ់បោកគេមែន សំណាងបានអានអត្ថបទនេះទាន់ 😅',
  'សូម្បីមិត្តភក្តិក៏ប្រាប់អត់បានដែរ OTP របស់យើង ហិហិ 😆',
  'ចាប់ពីថ្ងៃនេះទៅ អ្នកណាតេមកសួរកូដ បិទទូរសព្ទដាក់មុខតែម្តង 😂',
  'Save ទុកសិន ខ្លាចភ្លេចពេលត្រូវការ 🤣',
  'បេះដូងច្រើនពេក ចុចចូលអានតាមគេដែរ អរគុណ admin ដែលប្រាប់! 😄',
  'Admin ផុសច្បាស់ៗចឹង ស្រួលជាងអានសៀវភៅរៀនទៀត 555 😂',
  'អត្ថបទនេះដាស់សតិមែន កាលមុនអត់ដឹងសោះ 🙈',
];

const QUESTION_POOL = [
  'បងចុះបើយើងធ្លាប់ចែករំលែកកូដដោយអចេតនា តើគួរធ្វើម៉េចដំបូង?',
  'Admin មានគន្លឹះបន្ថែមសម្រាប់ការពារគណនីហ្គេមអត់បង?',
  'ប្រូម៉ូសិននេះមានដល់ថ្ងៃណាដែរបង? ចង់ចូលទិញដែរ 🙏',
  'អរគុណបង! បើចង់សាកសួរបន្ថែម ទាក់ទង Telegram មួយណា?',
  'មានអត្ថបទណែនាំអំពី Roblox ឬ Telegram ផ្សេងទៀតអត់បង?',
  'សូមសួរមួយបង តើ 2-Step Verification បើកនៅកន្លែងណា?',
  'ព័ត៌មានល្អណាស់បង ចុះការបញ្ចូលពេជ្រមានបញ្ចុះតម្លៃពិសេសអត់?',
];

export const TONE_LABELS: Record<
  CommentPresetTone,
  { km: string; en: string; emoji: string }
> = {
  mixed: { km: 'ចម្រុះ', en: 'Mixed', emoji: '✨' },
  praise: { km: 'សរសើរ & គាំទ្រ', en: 'Praise', emoji: '❤️' },
  funny: { km: 'កំប្លែងៗ', en: 'Playful', emoji: '😂' },
  question: { km: 'សំណួរ', en: 'Questions', emoji: '❓' },
  custom: { km: 'សរសេរផ្ទាល់ខ្លួន', en: 'Custom', emoji: '✍️' },
};

function makeSeededRandom(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) || 1234567) % 2147483647;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function shuffleWithRng<T>(arr: readonly T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates editable preset comment drafts with distinct Khmer/English personas,
 * safe DiceBear avatars, and varied natural-looking initial heart counts.
 */
export function generatePresetComments(
  tone: CommentPresetTone,
  count: number,
  seed: number = Date.now(),
): PresetCommentDraft[] {
  const safeCount = Math.max(1, Math.min(10, Math.floor(count)));
  const rng = makeSeededRandom(seed);
  const personas = shuffleWithRng(COMMUNITY_PERSONAS, rng);

  const praise = shuffleWithRng(PRAISE_POOL, rng);
  const funny = shuffleWithRng(FUNNY_POOL, rng);
  const question = shuffleWithRng(QUESTION_POOL, rng);

  const drafts: PresetCommentDraft[] = [];
  for (let i = 0; i < safeCount; i++) {
    const persona = personas[i % personas.length];
    let pickedTone: Exclude<CommentPresetTone, 'mixed' | 'custom'> | 'custom' = 'praise';
    let text = '';

    if (tone === 'custom') {
      pickedTone = 'custom';
      text = '';
    } else if (tone === 'mixed') {
      const mod = i % 3;
      if (mod === 0) {
        pickedTone = 'praise';
        text = praise[Math.floor(i / 3) % praise.length];
      } else if (mod === 1) {
        pickedTone = 'funny';
        text = funny[Math.floor(i / 3) % funny.length];
      } else {
        pickedTone = 'question';
        text = question[Math.floor(i / 3) % question.length];
      }
    } else if (tone === 'praise') {
      pickedTone = 'praise';
      text = praise[i % praise.length];
    } else if (tone === 'funny') {
      pickedTone = 'funny';
      text = funny[i % funny.length];
    } else {
      pickedTone = 'question';
      text = question[i % question.length];
    }

    const likeCount = Math.floor(rng() * 18) + (pickedTone === 'praise' ? 4 : 1);

    drafts.push({
      id: `draft_${seed.toString(36)}_${i}_${Math.floor(rng() * 999)}`,
      authorName: persona.name,
      authorPhotoUrl: persona.avatar,
      text,
      likeCount,
      tone: pickedTone,
    });
  }

  return drafts;
}

/**
 * Formats large engagement counters compactly like TikTok (e.g., 1.2K, 15.4K).
 */
export function formatCompactCount(n: number | undefined): string {
  const safe = Math.max(0, Math.floor(Number(n) || 0));
  if (safe < 1000) return String(safe);
  if (safe < 1000000) {
    const val = safe / 1000;
    return val >= 100 ? `${Math.round(val)}K` : `${val.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return `${(safe / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
}
