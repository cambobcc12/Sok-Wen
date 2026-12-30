import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafeImageUrl,
  normalizeAiRichText,
  parseSafeVideoEmbed,
} from './announcements.ts';
import { formatCompactCount, generatePresetComments } from './communityPresets.ts';

test('normalizeAiRichText preserves Khmer, emojis, Unicode math, and USD prices verbatim', () => {
  const raw =
    '🔥 ប្រូម៉ូសិនពិសេស 1️⃣2️⃣3️⃣\n' +
    'តម្លៃ $5.00 - $12.99 (សន្សំ 30%)\n' +
    'រូបមន្ត៖ ∑ᵢ₌₁ⁿ xᵢ = α + β√(x² + y²) ÷ π ≠ ∞ → ⇒ ½ ¾\n' +
    'ចម្លើយ: x ∈ ℝ, θ ≥ 45°';
  const out = normalizeAiRichText(raw);
  assert.equal(out, raw);
});

test('normalizeAiRichText converts ChatGPT/Gemini LaTeX delimiters while skipping fenced code', () => {
  const raw =
    'Block:\n\\[\n\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\n\\]\n' +
    'Inline: \\(E = mc^2\\) and price $9.99.\n' +
    '```tex\n\\[kept_raw\\] \\(also_raw\\)\n```';
  const out = normalizeAiRichText(raw);
  assert.match(out, /\$\$\n\\frac\{-b \\pm \\sqrt\{b\^2 - 4ac\}\}\{2a\}\n\$\$/);
  assert.match(out, /\$\$E = mc\^2\$\$/);
  assert.match(out, /\$9\.99/);
  assert.match(out, /```tex\n\\\[kept_raw\\\] \\\(also_raw\\\)\n```/);
});

test('parseSafeVideoEmbed allows YouTube, Vimeo, and direct MP4/WebM and rejects unsafe schemes', () => {
  const yt = parseSafeVideoEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.deepEqual(yt?.kind, 'youtube');
  assert.equal(
    yt?.kind === 'youtube' ? yt.embedUrl : '',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
  );

  const ytShort = parseSafeVideoEmbed('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(ytShort?.kind, 'youtube');

  const vimeo = parseSafeVideoEmbed('https://vimeo.com/123456789');
  assert.equal(vimeo?.kind, 'vimeo');

  const mp4 = parseSafeVideoEmbed('https://cdn.example.com/promo.mp4?v=1');
  assert.equal(mp4?.kind, 'direct');

  assert.equal(parseSafeVideoEmbed('javascript:alert(1)'), null);
  assert.equal(parseSafeVideoEmbed('http://insecure.example.com/a.mp4'), null);
});

test('isSafeImageUrl blocks SVG data URLs and javascript links', () => {
  assert.equal(isSafeImageUrl('https://example.com/photo.webp'), true);
  assert.equal(isSafeImageUrl('data:image/webp;base64,UklGR'), true);
  assert.equal(isSafeImageUrl('data:image/png;base64,iVBOR'), true);
  assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
});

test('normalizeAiRichText fixes Khmer/punctuation bold boundaries, NBSP, dividers, and keeps hashtags intact', () => {
  const sample =
    '#\u00A0🌸 SAKURATOPUP\n' +
    '##🛡️ PROTECT YOUR TELEGRAM ACCOUNT\n' +
    '**សូមចងចាំ៖**ការហៅទូរសព្ទមិនអាចលួចបានទេ។\n' +
    '**(OTP)**កុំចែករំលែក #promo\n' +
    'Line above divider\n' +
    '---';
  const out = normalizeAiRichText(sample);
  assert.match(out, /^# 🌸 SAKURATOPUP$/m);
  assert.match(out, /^## 🛡️ PROTECT YOUR TELEGRAM ACCOUNT$/m);
  assert.match(out, /\*\*សូមចងចាំ៖\*\* ការហៅទូរសព្ទ/);
  assert.match(out, /\*\*\(OTP\)\*\* កុំចែករំលែក #promo/);
  assert.match(out, /Line above divider\n\n---/);
});

test('generatePresetComments creates distinct personas, clamps quantity, and respects tones', () => {
  const mixed = generatePresetComments('mixed', 6, 42);
  assert.equal(mixed.length, 6);
  const uniqueNames = new Set(mixed.map((d) => d.authorName));
  assert.equal(uniqueNames.size, 6);
  assert.ok(mixed.every((d) => d.authorPhotoUrl.startsWith('https://api.dicebear.com/')));
  assert.ok(mixed.every((d) => d.text.length > 0 && d.likeCount >= 1));

  const custom = generatePresetComments('custom', 2, 7);
  assert.equal(custom.length, 2);
  assert.ok(custom.every((d) => d.text === ''));

  const clamped = generatePresetComments('praise', 99, 1);
  assert.equal(clamped.length, 10);
});

test('formatCompactCount formats engagement counts cleanly like TikTok', () => {
  assert.equal(formatCompactCount(0), '0');
  assert.equal(formatCompactCount(-5), '0');
  assert.equal(formatCompactCount(999), '999');
  assert.equal(formatCompactCount(1000), '1K');
  assert.equal(formatCompactCount(1250), '1.3K');
  assert.equal(formatCompactCount(15400), '15.4K');
  assert.equal(formatCompactCount(2500000), '2.5M');
});


