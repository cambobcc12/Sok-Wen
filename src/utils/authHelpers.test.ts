import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBadgeDocId,
  computeProPlanCoins,
  computeRewardCoins,
  computeWalletBonusPreview,
  defaultNameFromEmail,
  detectCambodiaCarrier,
  isSafeAvatarUrl,
  isValidEmailAddress,
  mergeUserBadgeAndAvatar,
  normalizeBadgeIdentifier,
  normalizePhoneE164,
  resolveAccountBadgeKind,
  validatePasswordPair,
} from './authHelpers';
import { mergeAnnouncementComments } from './announcements';

test('email validation accepts standard Gmail/Email addresses and rejects invalid ones', () => {
  assert.equal(isValidEmailAddress('sakura.fan@gmail.com'), true);
  assert.equal(isValidEmailAddress('  USER+1@Example.co  '), true);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(isValidEmailAddress('a@b'), false);
  assert.equal(isValidEmailAddress(''), false);
});

test('password pair validation enforces length and exact match', () => {
  assert.deepEqual(validatePasswordPair('secret123', 'secret123', false), { ok: true });
  assert.equal(validatePasswordPair('12345', '12345', false).ok, false);
  assert.equal(validatePasswordPair('secret123', 'secret124', true).ok, false);
});

test('phone normalization handles Cambodia trunk zeros and international formats', () => {
  const local = normalizePhoneE164('+855', '012 345 678');
  assert.equal(local.ok, true);
  if (local.ok) {
    assert.equal(local.e164, '+85512345678');
  }

  const nineDigits = normalizePhoneE164('+855', '096 123 4567');
  assert.equal(nineDigits.ok, true);
  if (nineDigits.ok) {
    assert.equal(nineDigits.e164, '+855961234567');
  }

  const pastedIntl = normalizePhoneE164('+855', '+855 88 222 3333');
  assert.equal(pastedIntl.ok, true);
  if (pastedIntl.ok) {
    assert.equal(pastedIntl.e164, '+855882223333');
  }

  assert.equal(normalizePhoneE164('+855', '12345').ok, false);
});

test('carrier detection accurately identifies Smart, Cellcard, Metfone, and Seatel', () => {
  assert.equal(detectCambodiaCarrier('+855', '010 555 666').id, 'smart');
  assert.equal(detectCambodiaCarrier('+855', '096 555 6666').id, 'smart');
  assert.equal(detectCambodiaCarrier('+855', '012 555 666').id, 'cellcard');
  assert.equal(detectCambodiaCarrier('+855', '077 555 666').id, 'cellcard');
  assert.equal(detectCambodiaCarrier('+855', '097 555 6666').id, 'metfone');
  assert.equal(detectCambodiaCarrier('+855', '088 555 6666').id, 'metfone');
  assert.equal(detectCambodiaCarrier('+855', '018 555 666').id, 'seatel');
  assert.equal(detectCambodiaCarrier('+66', '081 234 5678').id, 'international');
});

test('wallet bonus preview and reward coins compute cleanly', () => {
  assert.deepEqual(computeWalletBonusPreview(5), { bonusPercent: 0, bonusUsd: 0 });
  assert.deepEqual(computeWalletBonusPreview(10), { bonusPercent: 1, bonusUsd: 0.1 });
  assert.deepEqual(computeWalletBonusPreview(20), { bonusPercent: 1.5, bonusUsd: 0.3 });
  assert.deepEqual(computeWalletBonusPreview(50), { bonusPercent: 2, bonusUsd: 1 });
  assert.deepEqual(computeWalletBonusPreview(100), { bonusPercent: 3, bonusUsd: 3 });
  assert.equal(computeRewardCoins([{ totalUsd: 12.5 }, { totalUsd: 7.5 }]), 200);
});

test('safe avatar URLs and default names behave predictably', () => {
  assert.equal(isSafeAvatarUrl('https://example.com/a.png'), true);
  assert.equal(isSafeAvatarUrl('/api/auth/avatar/abc123.webp'), true);
  assert.equal(isSafeAvatarUrl('/assets/aistudio/sakura_logo_transparent.png'), true);
  assert.equal(isSafeAvatarUrl('javascript:alert(1)'), false);
  assert.equal(defaultNameFromEmail('dara.sok@gmail.com'), 'Dara Sok');
});

test('resolveAccountBadgeKind assigns owner blue, admin crown, and verified blue cleanly', () => {
  assert.equal(resolveAccountBadgeKind({ isOwner: true, verifiedRole: 'admin' }), 'owner');
  assert.equal(resolveAccountBadgeKind({ isOwner: true, verifiedRole: null }), 'owner');
  assert.equal(resolveAccountBadgeKind({ isOwner: false, verifiedRole: 'admin' }), 'admin');
  assert.equal(resolveAccountBadgeKind({ isOwner: false, verifiedRole: 'verified' }), 'verified');
  assert.equal(resolveAccountBadgeKind({ isOwner: false, verifiedRole: null }), null);
});

test('mergeUserBadgeAndAvatar preserves server verified badge and uploaded avatar on matching emails', () => {
  const fb = {
    email: 'Bong93613@gmail.com',
    displayName: 'Bong kh',
    photoUrl: '',
    verifiedRole: null as 'admin' | 'verified' | null,
  };
  const member = {
    email: 'bong93613@gmail.com',
    displayName: 'BONG93613',
    photoUrl: '/api/auth/avatar/bong.webp',
    verifiedRole: 'admin' as const,
  };
  const merged = mergeUserBadgeAndAvatar(fb, member);
  assert.equal(merged.verifiedRole, 'admin');
  assert.equal(merged.photoUrl, '/api/auth/avatar/bong.webp');

  const otherMember = {
    email: 'someoneelse@gmail.com',
    photoUrl: '/api/auth/avatar/other.webp',
    verifiedRole: 'verified' as const,
  };
  const nonMerged = mergeUserBadgeAndAvatar(fb, otherMember);
  assert.equal(nonMerged.verifiedRole, null);
  assert.equal(nonMerged.photoUrl, '');

  const overlayCleared = mergeUserBadgeAndAvatar(fb, member, {
    email: 'bong93613@gmail.com',
    verifiedRole: null,
    photoUrl: '/api/auth/avatar/fresh.webp',
  });
  assert.equal(overlayCleared.verifiedRole, null);
  assert.equal(overlayCleared.photoUrl, '/api/auth/avatar/fresh.webp');
});

test('computeProPlanCoins mirrors reward coins formula honestly', () => {
  assert.equal(computeProPlanCoins(2.49), 24);
  assert.equal(computeProPlanCoins(10), 100);
  assert.equal(computeProPlanCoins(0), 0);
  assert.equal(computeProPlanCoins(-5), 0);
  assert.equal(computeProPlanCoins(Number.NaN), 0);
});

test('normalizeBadgeIdentifier and computeBadgeDocId produce deterministic non-PII Firestore IDs', async () => {
  assert.equal(normalizeBadgeIdentifier('email:Bong93613@Gmail.com'), 'bong93613@gmail.com');
  assert.equal(normalizeBadgeIdentifier('  Bong93613@gmail.com  '), 'bong93613@gmail.com');
  assert.equal(normalizeBadgeIdentifier('tg:SakuraFan'), 'tg:@sakurafan');
  assert.equal(normalizeBadgeIdentifier('@SakuraFan'), 'tg:@sakurafan');
  assert.equal(normalizeBadgeIdentifier('phone:+855 12 345 678'), 'phone:+85512345678');

  const id1 = await computeBadgeDocId('Bong93613@Gmail.com');
  const id2 = await computeBadgeDocId('email:bong93613@gmail.com');
  assert.equal(id1, id2);
  assert.match(id1, /^vb_[a-f0-9]{32}$/);
  assert.equal(id1.includes('bong'), false);
  assert.equal(await computeBadgeDocId('   '), '');
});

test('mergeAnnouncementComments deduplicates by id, keeps higher likeCount, and sorts newest first', () => {
  const base = {
    postId: 'post_1',
    authorUid: 'u1',
    authorName: 'Dara',
    authorPhotoUrl: '',
    isOwner: false,
    text: 'Nice promo!',
  };
  const merged = mergeAnnouncementComments(
    [
      { ...base, id: 'cmt_old', likeCount: 1, createdAtIso: '2026-01-01T10:00:00.000Z' },
      { ...base, id: 'cmt_shared', likeCount: 2, createdAtIso: '2026-01-01T11:00:00.000Z' },
    ],
    [
      { ...base, id: 'cmt_shared', likeCount: 5, createdAtIso: '2026-01-01T11:00:00.000Z' },
      { ...base, id: 'cmt_new', likeCount: 0, createdAtIso: '2026-01-01T12:00:00.000Z' },
    ],
  );
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, 'cmt_new');
  assert.equal(merged[1].id, 'cmt_shared');
  assert.equal(merged[1].likeCount, 5);
  assert.equal(merged[2].id, 'cmt_old');
});


