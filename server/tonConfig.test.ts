import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildTonConnectCheckoutPayload,
  calculateTonFeeSplit,
  DEFAULT_TON_FEE_WALLET,
  getTonFeeConfig,
  isValidTonAddress,
  normalizeUsernameForTonDns,
  parseTelemintAuctionInfo,
  shortenTonAddress,
  TELEGRAM_USERNAMES_COLLECTION,
  TELEMINT_GAS_BUFFER_NANO,
} from './tonConfig.ts';

describe('TON address & username validation', () => {
  it('accepts the configured merchant Telegram TON wallet address', () => {
    assert.equal(isValidTonAddress(DEFAULT_TON_FEE_WALLET), true);
    assert.equal(isValidTonAddress(TELEGRAM_USERNAMES_COLLECTION), true);
  });

  it('rejects masked, truncated, or invalid addresses', () => {
    assert.equal(isValidTonAddress('UQAok0T78CdQzYRULtRKbHy...BYAvqvGQL09wUIPuNDhzBaha'), false);
    assert.equal(isValidTonAddress('not-an-address'), false);
    assert.equal(isValidTonAddress(''), false);
  });

  it('normalizes Telegram handles for TON DNS lookups', () => {
    assert.equal(normalizeUsernameForTonDns('@Tokyo'), 'tokyo');
    assert.equal(normalizeUsernameForTonDns('https://fragment.com/username/ae01'), 'ae01');
    assert.equal(normalizeUsernameForTonDns('ae01.t.me'), 'ae01');
    assert.equal(normalizeUsernameForTonDns('ab'), null);
    assert.equal(normalizeUsernameForTonDns('../evil'), null);
  });

  it('shortens addresses safely for UI display', () => {
    assert.equal(shortenTonAddress(DEFAULT_TON_FEE_WALLET, 6, 4), 'UQAh1e...WsY-');
  });
});

describe('TON fee config and BigInt split math', () => {
  it('defaults to the merchant wallet and 3% fee, clamping unsafe env values', () => {
    const def = getTonFeeConfig({});
    assert.equal(def.feeWallet, DEFAULT_TON_FEE_WALLET);
    assert.equal(def.feePercent, 3);
    assert.equal(def.network, '-239');

    const clamped = getTonFeeConfig({
      TON_FEE_WALLET: 'invalid',
      TON_SERVICE_FEE_PERCENT: '99',
    });
    assert.equal(clamped.feeWallet, DEFAULT_TON_FEE_WALLET);
    assert.equal(clamped.feePercent, 15);
  });

  it('computes exact BigInt fee split for 10 TON at 3%', () => {
    const split = calculateTonFeeSplit(10_000_000_000n, 3);
    assert.equal(split.baseNano, '10000000000');
    assert.equal(split.feeNano, '300000000');
    assert.equal(split.totalNano, '10300000000');
    assert.equal(split.baseTon, 10);
    assert.equal(split.feeTon, 0.3);
    assert.equal(split.totalTon, 10.3);
  });

  it('includes gas buffer for Telemint contract bids', () => {
    const split = calculateTonFeeSplit('11848200000000', 3, { includeGasBuffer: true });
    assert.equal(
      BigInt(split.contractAmountNano),
      11_848_200_000_000n + TELEMINT_GAS_BUFFER_NANO,
    );
    assert.equal(split.feeNano, '355446000000');
  });

  it('throws on zero or negative base amount', () => {
    assert.throws(() => calculateTonFeeSplit(0n, 3));
    assert.throws(() => calculateTonFeeSplit(-100n, 3));
  });
});

describe('Telemint auction parsing & TON Connect payload', () => {
  it('parses real live TonAPI ae01.t.me auction state and config accurately', () => {
    const parsed = parseTelemintAuctionInfo({
      handle: 'ae01',
      nftAddress: '0:3bc953b31e5804f4997da4abce8b6240254e89ca4c8e9772f01b481574293686',
      collectionAddress: TELEGRAM_USERNAMES_COLLECTION,
      state: {
        success: true,
        exit_code: 0,
        decoded: {
          bid: 11284000000000,
          min_bid: 11848200000000,
          end_time: 1799073670,
        },
      },
      config: {
        success: true,
        exit_code: 0,
        decoded: {
          beneficiar: '0:408da3b28b6c065a593e10391269baaa9c5f8caebc0c69d9f0aabbab2a99256b',
          initial_min_bid: 11284000000000,
          max_bid: 0,
          min_bid_step: 5,
        },
      },
      nowSec: 1798500000,
    });

    assert.equal(parsed.isOnAuction, true);
    assert.equal(parsed.isFixedPrice, false);
    assert.equal(parsed.payableNano, '11848200000000');
    assert.equal(parsed.payableTon, 11848.2);
    assert.equal(parsed.currentBidTon, 11284);
    assert.equal(parsed.minBidStepPercent, 5);
  });

  it('builds a two-message TON Connect payload routing price to Fragment NFT and fee to merchant', () => {
    const nft = '0:3bc953b31e5804f4997da4abce8b6240254e89ca4c8e9772f01b481574293686';
    const { payload, split } = buildTonConnectCheckoutPayload({
      nftContractAddress: nft,
      feeWalletAddress: DEFAULT_TON_FEE_WALLET,
      baseNano: '10000000000',
      feePercent: 3,
      nowSec: 1700000000,
    });

    assert.equal(payload.network, '-239');
    assert.equal(payload.validUntil, 1700000600);
    assert.equal(payload.messages.length, 2);
    assert.equal(payload.messages[0].address, nft);
    assert.equal(payload.messages[0].amount, (10_000_000_000n + TELEMINT_GAS_BUFFER_NANO).toString());
    assert.equal(payload.messages[1].address, DEFAULT_TON_FEE_WALLET);
    assert.equal(payload.messages[1].amount, '300000000');
    assert.equal(split.feeTon, 0.3);
  });

  it('parses zero-bid Telemint stack hex values when TonAPI omits decoded fields', () => {
    const parsed = parseTelemintAuctionInfo({
      handle: 'ecdul',
      nftAddress: '0:ca31ed73f38a454ea9a06090a5b20f51c7f98d4dd7fe6e1594be944c6933affa',
      collectionAddress: TELEGRAM_USERNAMES_COLLECTION,
      state: {
        success: true,
        exit_code: 0,
        stack: [
          { type: 'null' },
          { type: 'num', num: '0x0' },
          { type: 'num', num: '0x0' },
          { type: 'num', num: '0x1930bee80' },
          { type: 'num', num: '0x6b3659b8' },
        ],
      },
      config: {
        success: true,
        exit_code: 0,
        decoded: {
          initial_min_bid: 6762000000,
          max_bid: 10000000000,
          min_bid_step: 5,
        },
      },
      nowSec: 1798500000,
    });

    assert.equal(parsed.isOnAuction, true);
    assert.equal(parsed.isFixedPrice, true);
    assert.equal(parsed.payableNano, '6762000000');
    assert.equal(parsed.payableTon, 6.762);
    assert.equal(parsed.maxBidNano, '10000000000');
  });

  it('omits fee message when feePercent is 0', () => {
    const nft = '0:3bc953b31e5804f4997da4abce8b6240254e89ca4c8e9772f01b481574293686';
    const { payload } = buildTonConnectCheckoutPayload({
      nftContractAddress: nft,
      feeWalletAddress: DEFAULT_TON_FEE_WALLET,
      baseNano: '5000000000',
      feePercent: 0,
    });
    assert.equal(payload.messages.length, 1);
  });
});
