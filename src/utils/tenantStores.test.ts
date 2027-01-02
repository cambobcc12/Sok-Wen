import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STORE_TEMPLATES,
  createDraftTenantStore,
  createPreviewTenantStore,
  domainToDocId,
  getCandidateLookupDomains,
  getStoreShareUrl,
  isPlatformDefaultHost,
  isTenantOwnerEmail,
  isValidCustomDomain,
  isValidOwnerEmail,
  isValidStoreSlug,
  normalizeCustomDomain,
  normalizeStoreSlug,
  sanitizeStoreImageUrl,
  sanitizeTelegramUrl,
} from './tenantStores.ts';

test('defines exactly 4 distinct store templates', () => {
  assert.equal(STORE_TEMPLATES.length, 4);
  const ids = new Set(STORE_TEMPLATES.map((t) => t.id));
  assert.equal(ids.size, 4);
  const shiryu = STORE_TEMPLATES.find((t) => t.id === 'shiryu_clean');
  assert.equal(shiryu?.defaultShowAnnouncements, false, 'Clean Pro template hides Announcements by default');
});

test('normalizes and validates store slugs strictly', () => {
  assert.equal(normalizeStoreSlug('Lin Store!! '), 'lin-store');
  assert.equal(normalizeStoreSlug('  PorPor__TopUp  '), 'porpor-topup');
  assert.equal(isValidStoreSlug('lin-store'), true);
  assert.equal(isValidStoreSlug('ab'), false);
  assert.equal(isValidStoreSlug('-bad'), false);
  assert.equal(isValidStoreSlug('bad slug'), false);
});

test('validates owner Gmail and isolates ownership checks', () => {
  assert.equal(isValidOwnerEmail('client@gmail.com'), true);
  assert.equal(isValidOwnerEmail('not-an-email'), false);
  const draft = createDraftTenantStore('sakura_cute');
  assert.equal(draft.name, '', 'New stores start blank without forced branding');
  assert.equal(draft.logoUrl, '', 'New stores start with blank logo');
  draft.ownerEmail = 'Owner@Gmail.com';
  assert.equal(isTenantOwnerEmail(draft, 'owner@gmail.com'), true);
  assert.equal(isTenantOwnerEmail(draft, 'other@gmail.com'), false);
});

test('sanitizes image and Telegram URLs safely', () => {
  assert.equal(sanitizeStoreImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeStoreImageUrl('https://example.com/bg.webp'), 'https://example.com/bg.webp');
  assert.equal(sanitizeStoreImageUrl('/assets/bg.png'), '/assets/bg.png');
  assert.equal(sanitizeTelegramUrl('https://t.me/lin_store'), 'https://t.me/lin_store');
  assert.equal(sanitizeTelegramUrl('https://evil.example/phish'), '');
  assert.equal(
    getStoreShareUrl('lin-store', 'https://sakuratopup.onrender.com/'),
    'https://sakuratopup.onrender.com/?store=lin-store',
  );
  assert.equal(
    getStoreShareUrl('lin-store', 'https://sakuratopup.onrender.com/', 'https://LinStore.com/shop'),
    'https://linstore.com',
  );
});

test('normalizes, validates, and guards custom client domains', () => {
  assert.equal(normalizeCustomDomain(' https://WWW.LinStore.com/path?a=1 '), 'www.linstore.com');
  assert.equal(isValidCustomDomain(''), true);
  assert.equal(isValidCustomDomain('linstore.com'), true);
  assert.equal(isValidCustomDomain('shop.linstore.kh'), true);
  assert.equal(isValidCustomDomain('localhost'), false);
  assert.equal(isValidCustomDomain('127.0.0.1'), false);
  assert.equal(isValidCustomDomain('sakuratopup.onrender.com'), false);
  assert.equal(isValidCustomDomain('evil.run.app'), false);
  assert.equal(isValidCustomDomain('not_a_domain.com'), false);
  assert.equal(domainToDocId('www.linstore.com'), 'www__linstore__com');
  assert.equal(isPlatformDefaultHost('sakuratopup.onrender.com'), true);
  assert.equal(isPlatformDefaultHost('linstore.com'), false);
  assert.deepEqual(getCandidateLookupDomains('www.linstore.com'), ['www.linstore.com', 'linstore.com']);
  assert.deepEqual(getCandidateLookupDomains('linstore.com'), ['linstore.com']);
  assert.deepEqual(getCandidateLookupDomains('sakuratopup.onrender.com'), []);
});

test('creates in-memory preview stores for all 4 templates', () => {
  for (const tpl of STORE_TEMPLATES) {
    const preview = createPreviewTenantStore(tpl.id);
    assert.equal(preview.templateId, tpl.id);
    assert.equal(preview.name, tpl.sampleName);
    assert.equal(preview.showAnnouncements, tpl.defaultShowAnnouncements);
  }
  const overridden = createPreviewTenantStore('royal_arena', 'white_shimmer');
  assert.equal(overridden.wordmarkAnim, 'white_shimmer');
});
