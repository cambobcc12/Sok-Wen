import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeForDedup,
  parseAndDedupeAiComments,
  parseSafeImageDataUrl,
} from './aiComments.ts';

test('parseSafeImageDataUrl accepts valid raster data URLs and normalizes image/jpg', () => {
  const png = parseSafeImageDataUrl('data:image/png;base64,iVBORw0KGgo=');
  assert.deepEqual(png, { mimeType: 'image/png', base64Data: 'iVBORw0KGgo=' });

  const jpg = parseSafeImageDataUrl('  data:image/jpg;base64,/9j/4AAQ  ');
  assert.deepEqual(jpg, { mimeType: 'image/jpeg', base64Data: '/9j/4AAQ' });

  const webp = parseSafeImageDataUrl('data:image/webp;base64,UklGRh4A');
  assert.deepEqual(webp, { mimeType: 'image/webp', base64Data: 'UklGRh4A' });
});

test('parseSafeImageDataUrl rejects SVG, remote URLs, malformed data URLs, and oversized images', () => {
  assert.equal(parseSafeImageDataUrl(undefined), null);
  assert.equal(parseSafeImageDataUrl('https://evil.example.com/pic.png'), null);
  assert.equal(parseSafeImageDataUrl('http://localhost:3000/secret'), null);
  assert.equal(parseSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(parseSafeImageDataUrl('data:text/html;base64,PHNjcmlwdD4='), null);
  assert.equal(parseSafeImageDataUrl('data:image/png;base64,'), null);
  // > 350KB decoded (~480KB base64)
  const huge = `data:image/png;base64,${'A'.repeat(490 * 1024)}`;
  assert.equal(parseSafeImageDataUrl(huge), null);
});

test('normalizeForDedup strips whitespace, Khmer/English punctuation, and ZWSP consistently', () => {
  assert.equal(
    normalizeForDedup('  អរគុណ admin!! 555។ '),
    normalizeForDedup('អរគុណadmin555'),
  );
  assert.equal(
    normalizeForDedup('Bro\u200B this is so funny!! 😂'),
    normalizeForDedup('bro this is so funny 😂'),
  );
});

test('parseAndDedupeAiComments strips markdown fences, deduplicates against avoidTexts, and infers language/tone', () => {
  const raw = [
    '```json',
    JSON.stringify([
      { authorName: 'សុខា', text: 'អត្ថបទនេះល្អណាស់បង ❤️', language: 'km', tone: 'praise' },
      { authorName: 'Duplicate1', text: 'អត្ថបទនេះល្អណាស់បង! ❤️', language: 'km', tone: 'praise' },
      { authorName: 'Avoided', text: 'Save this post bro!', language: 'en', tone: 'funny' },
      { authorName: 'Dara Gaming', text: 'Almost fell for that fake link yesterday 555', language: 'km', tone: 'funny' },
      { authorName: 'TooShort', text: 'hi', language: 'en', tone: 'invalid' },
      { authorName: '', text: 'Missing author should be dropped', language: 'en', tone: 'personal' },
      { authorName: 'ពិសី', text: 'បើចង់បើក 2FA ត្រូវចុចកន្លែងណាបង?', language: 'en', tone: 'weird' },
    ]),
    '```',
  ].join('\n');

  const out = parseAndDedupeAiComments(raw, ['save this post bro'], 10);
  assert.equal(out.length, 3);
  assert.deepEqual(out[0], {
    authorName: 'សុខា',
    text: 'អត្ថបទនេះល្អណាស់បង ❤️',
    language: 'km',
    tone: 'praise',
  });
  // No Khmer script in text => inferred 'en'
  assert.equal(out[1].authorName, 'Dara Gaming');
  assert.equal(out[1].language, 'en');
  assert.equal(out[1].tone, 'funny');
  // Khmer script in text + unknown tone => 'km' and 'personal' fallback
  assert.equal(out[2].authorName, 'ពិសី');
  assert.equal(out[2].language, 'km');
  assert.equal(out[2].tone, 'personal');
});

test('parseAndDedupeAiComments salvages array wrapped in prose or object and enforces maxCount', () => {
  const wrapped =
    'Here you go:\n{"comments":[' +
    '{"authorName":"A","text":"First unique comment!","language":"en","tone":"personal"},' +
    '{"authorName":"B","text":"Second unique comment!","language":"en","tone":"question"},' +
    '{"authorName":"C","text":"Third unique comment!","language":"en","tone":"funny"}' +
    ']}\nHope that helps!';
  const out = parseAndDedupeAiComments(wrapped, [], 2);
  assert.equal(out.length, 2);
  assert.equal(out[0].authorName, 'A');
  assert.equal(out[1].authorName, 'B');
});
