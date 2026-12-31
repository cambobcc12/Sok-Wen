import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRewardCoins,
  computeWalletBonusPreview,
  defaultNameFromEmail,
  detectCambodiaCarrier,
  isSafeAvatarUrl,
  isValidEmailAddress,
  normalizePhoneE164,
  validatePasswordPair,
} from './authHelpers';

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
