/**
 * Pure TON & Fragment Telemint smart contract helpers + live TonAPI v2 lookups.
 *
 * Security invariants:
 * - Hardcoded allowlisted upstream host only (https://tonapi.io/v2/...).
 * - Strict validation on TON addresses, Telegram handles, and BigInt nanoton amounts.
 * - Never fabricates sale/auction contracts if on-chain lookup fails or is unavailable.
 */

export const DEFAULT_TON_FEE_WALLET = 'UQAh1evX8bFSAOOYWshH1NjmCg8dv7ggH6m-fh5Y5lsZWsY-';
export const DEFAULT_TON_SERVICE_FEE_PERCENT = 3;
export const MAX_TON_SERVICE_FEE_PERCENT = 15;
export const TON_MAINNET_CHAIN = '-239';
export const TELEGRAM_USERNAMES_COLLECTION =
  '0:80d78a35f955a14b679faa887ff4cd5bfc0f43b4a4eea2a7e6927f3701b273c2';
// Reserve a tiny gas buffer on Telemint NFT item bids (unused excess is auto-refunded on TON)
export const TELEMINT_GAS_BUFFER_NANO = 50_000_000n; // 0.05 TON
const NANOTON_PER_TON = 1_000_000_000n;

export interface TonPublicConfig {
  feeWallet: string;
  feePercent: number;
  network: '-239';
  collectionAddress: string;
}

export interface TonFeeSplit {
  baseNano: string;
  feeNano: string;
  gasBufferNano: string;
  contractAmountNano: string;
  totalNano: string;
  feePercent: number;
  baseTon: number;
  feeTon: number;
  gasBufferTon: number;
  totalTon: number;
}

export interface TelemintAuctionInfo {
  nftAddress: string;
  ownerAddress: string | null;
  collectionAddress: string;
  domain: string;
  isOnAuction: boolean;
  isFixedPrice: boolean;
  currentBidNano: string | null;
  minBidNano: string | null;
  initialMinBidNano: string | null;
  maxBidNano: string | null;
  minBidStepPercent: number | null;
  endTimeSec: number | null;
  beneficiary: string | null;
  payableNano: string | null;
  payableTon: number | null;
  currentBidTon: number | null;
  tonviewerUrl: string;
  fragmentUrl: string;
}

export interface TonConnectTransactionMessage {
  address: string;
  amount: string;
}

export interface TonConnectTransactionPayload {
  validUntil: number;
  network: '-239';
  messages: TonConnectTransactionMessage[];
}

export function isValidTonAddress(raw: string): boolean {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return false;
  // Raw workchain:hash form (e.g. 0:21d5ebd7...)
  if (/^(-1|0):[0-9a-fA-F]{64}$/.test(trimmed)) return true;
  // User-friendly base64 / base64url 48-char address (EQ/UQ/kQ/0Q prefixes)
  if (/^(EQ|UQ|kQ|0Q)[A-Za-z0-9_-]{46}$/.test(trimmed)) return true;
  return false;
}

export function normalizeUsernameForTonDns(raw: string): string | null {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/^https?:\/\/(fragment\.com\/username\/|t\.me\/)/i, '')
    .replace(/\.t\.me$/i, '')
    .replace(/^@+/, '')
    .toLowerCase();
  if (!/^[a-z0-9_]{4,32}$/.test(cleaned)) return null;
  return cleaned;
}

export function clampFeePercent(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return DEFAULT_TON_SERVICE_FEE_PERCENT;
  return Math.min(MAX_TON_SERVICE_FEE_PERCENT, Math.round(num * 100) / 100);
}

export function getTonFeeConfig(env: NodeJS.ProcessEnv = process.env): TonPublicConfig {
  const candidateWallet = String(env.TON_FEE_WALLET ?? '').trim();
  const feeWallet = isValidTonAddress(candidateWallet)
    ? candidateWallet
    : DEFAULT_TON_FEE_WALLET;
  const rawPercent = env.TON_SERVICE_FEE_PERCENT;
  const feePercent =
    rawPercent !== undefined && rawPercent.trim() !== ''
      ? clampFeePercent(rawPercent)
      : DEFAULT_TON_SERVICE_FEE_PERCENT;

  return {
    feeWallet,
    feePercent,
    network: TON_MAINNET_CHAIN,
    collectionAddress: TELEGRAM_USERNAMES_COLLECTION,
  };
}

export function nanotonsToTonNumber(nano: string | bigint | number): number {
  try {
    const value = typeof nano === 'bigint' ? nano : BigInt(String(nano));
    if (value < 0n) return 0;
    const whole = value / NANOTON_PER_TON;
    const frac = value % NANOTON_PER_TON;
    const decimal = Number(whole) + Number(frac) / 1_000_000_000;
    return Math.round(decimal * 10000) / 10000;
  } catch {
    return 0;
  }
}

export function formatTonShort(ton: number): string {
  if (!Number.isFinite(ton) || ton <= 0) return '0';
  if (ton >= 100) {
    return ton.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  return ton.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

export function shortenTonAddress(address: string, head = 6, tail = 5): string {
  const trimmed = String(address ?? '').trim();
  if (trimmed.length <= head + tail + 3) return trimmed;
  return `${trimmed.slice(0, head)}...${trimmed.slice(-tail)}`;
}

export function calculateTonFeeSplit(
  baseNanoInput: string | bigint,
  feePercentInput: number,
  options?: { includeGasBuffer?: boolean },
): TonFeeSplit {
  const baseNano =
    typeof baseNanoInput === 'bigint' ? baseNanoInput : BigInt(String(baseNanoInput));
  if (baseNano <= 0n) {
    throw new Error('Base amount in nanotons must be positive');
  }
  const feePercent = clampFeePercent(feePercentInput);
  // Basis points (0.01% precision) so calculation stays pure BigInt
  const feeBps = BigInt(Math.round(feePercent * 100));
  const feeNano = (baseNano * feeBps) / 10_000n;
  const gasBufferNano = options?.includeGasBuffer ? TELEMINT_GAS_BUFFER_NANO : 0n;
  const contractAmountNano = baseNano + gasBufferNano;
  const totalNano = contractAmountNano + feeNano;

  return {
    baseNano: baseNano.toString(),
    feeNano: feeNano.toString(),
    gasBufferNano: gasBufferNano.toString(),
    contractAmountNano: contractAmountNano.toString(),
    totalNano: totalNano.toString(),
    feePercent,
    baseTon: nanotonsToTonNumber(baseNano),
    feeTon: nanotonsToTonNumber(feeNano),
    gasBufferTon: nanotonsToTonNumber(gasBufferNano),
    totalTon: nanotonsToTonNumber(totalNano),
  };
}

export function parseBigIntString(raw: unknown): bigint | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'bigint') return raw >= 0n ? raw : null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return BigInt(Math.floor(raw));
  }
  if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
    return BigInt(raw.trim());
  }
  return null;
}

export interface RawTonStackItem {
  type?: string;
  num?: string;
}

export interface RawAuctionStateResponse {
  success?: boolean;
  exit_code?: number;
  stack?: RawTonStackItem[];
  decoded?: {
    bidder?: string | null;
    bid?: number | string | null;
    bid_ts?: number | null;
    min_bid?: number | string | null;
    end_time?: number | null;
  };
}

export interface RawAuctionConfigResponse {
  success?: boolean;
  exit_code?: number;
  stack?: RawTonStackItem[];
  decoded?: {
    beneficiar?: string | null;
    initial_min_bid?: number | string | null;
    max_bid?: number | string | null;
    min_bid_step?: number | null;
    min_extend_time?: number | null;
    duration?: number | null;
  };
}

function parseStackHexBigInt(stack: RawTonStackItem[] | undefined, index: number): bigint | null {
  const item = stack?.[index];
  if (!item || item.type !== 'num' || typeof item.num !== 'string') return null;
  const raw = item.num.trim();
  if (!/^0x[0-9a-fA-F]+$/.test(raw)) return null;
  try {
    return BigInt(raw);
  } catch {
    return null;
  }
}

export function parseTelemintAuctionInfo(params: {
  handle: string;
  nftAddress: string;
  collectionAddress: string;
  ownerAddress?: string | null;
  state?: RawAuctionStateResponse | null;
  config?: RawAuctionConfigResponse | null;
  nowSec?: number;
}): TelemintAuctionInfo {
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const stateDecoded = params.state?.success ? params.state.decoded : undefined;
  const configDecoded = params.config?.success ? params.config.decoded : undefined;

  const stackEndTime = parseStackHexBigInt(params.state?.stack, 4);
  const endTimeSec =
    typeof stateDecoded?.end_time === 'number' && stateDecoded.end_time > 0
      ? stateDecoded.end_time
      : stackEndTime && stackEndTime > 0n
        ? Number(stackEndTime)
        : null;
  const bidNano =
    parseBigIntString(stateDecoded?.bid) ?? parseStackHexBigInt(params.state?.stack, 1);
  const minBidNano =
    parseBigIntString(stateDecoded?.min_bid) ?? parseStackHexBigInt(params.state?.stack, 3);
  const initialMinBidNano =
    parseBigIntString(configDecoded?.initial_min_bid) ??
    parseStackHexBigInt(params.config?.stack, 1);
  const maxBidNano =
    parseBigIntString(configDecoded?.max_bid) ?? parseStackHexBigInt(params.config?.stack, 2);

  const isOnAuction = Boolean(
    endTimeSec && endTimeSec > nowSec && (minBidNano !== null || initialMinBidNano !== null),
  );
  const isFixedPrice = Boolean(isOnAuction && maxBidNano !== null && maxBidNano > 0n);

  // Prefer minimum bid for live auctions (lowest entry) and show maxBid when fixed-price buy-now exists
  let payableNano: bigint | null = null;
  if (isOnAuction && minBidNano !== null && minBidNano > 0n) {
    payableNano = minBidNano;
  } else if (isOnAuction && initialMinBidNano !== null && initialMinBidNano > 0n) {
    payableNano = initialMinBidNano;
  } else if (isFixedPrice && maxBidNano !== null) {
    payableNano = maxBidNano;
  }

  return {
    nftAddress: params.nftAddress,
    ownerAddress: params.ownerAddress ?? null,
    collectionAddress: params.collectionAddress,
    domain: `${params.handle}.t.me`,
    isOnAuction,
    isFixedPrice,
    currentBidNano: bidNano && bidNano > 0n ? bidNano.toString() : null,
    minBidNano: minBidNano && minBidNano > 0n ? minBidNano.toString() : null,
    initialMinBidNano:
      initialMinBidNano && initialMinBidNano > 0n ? initialMinBidNano.toString() : null,
    maxBidNano: maxBidNano && maxBidNano > 0n ? maxBidNano.toString() : null,
    minBidStepPercent:
      typeof configDecoded?.min_bid_step === 'number' ? configDecoded.min_bid_step : null,
    endTimeSec,
    beneficiary:
      typeof configDecoded?.beneficiar === 'string' && configDecoded.beneficiar.trim()
        ? configDecoded.beneficiar.trim()
        : null,
    payableNano: payableNano ? payableNano.toString() : null,
    payableTon: payableNano ? nanotonsToTonNumber(payableNano) : null,
    currentBidTon: bidNano && bidNano > 0n ? nanotonsToTonNumber(bidNano) : null,
    tonviewerUrl: `https://tonviewer.com/${encodeURIComponent(params.nftAddress)}`,
    fragmentUrl: `https://fragment.com/username/${encodeURIComponent(params.handle)}`,
  };
}

export function buildTonConnectCheckoutPayload(params: {
  nftContractAddress: string;
  feeWalletAddress: string;
  baseNano: string | bigint;
  feePercent: number;
  nowSec?: number;
  ttlSec?: number;
}): { payload: TonConnectTransactionPayload; split: TonFeeSplit } {
  if (!isValidTonAddress(params.nftContractAddress)) {
    throw new Error('Invalid NFT contract address');
  }
  if (!isValidTonAddress(params.feeWalletAddress)) {
    throw new Error('Invalid service fee wallet address');
  }
  const split = calculateTonFeeSplit(params.baseNano, params.feePercent, {
    includeGasBuffer: true,
  });

  const messages: TonConnectTransactionMessage[] = [
    {
      address: params.nftContractAddress.trim(),
      amount: split.contractAmountNano,
    },
  ];
  if (BigInt(split.feeNano) > 0n) {
    messages.push({
      address: params.feeWalletAddress.trim(),
      amount: split.feeNano,
    });
  }

  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const ttlSec = Math.min(900, Math.max(120, params.ttlSec ?? 600));

  return {
    payload: {
      validUntil: nowSec + ttlSec,
      network: TON_MAINNET_CHAIN,
      messages,
    },
    split,
  };
}

// ---------- Live TonAPI v2 lookups (server-side only, allowlisted host) ----------

const TON_CACHE_TTL_MS = 45 * 1000;
const walletBalanceCache = new Map<
  string,
  { balanceNano: string; balanceTon: number; status: string; expiresAt: number }
>();
const contractCache = new Map<string, { info: TelemintAuctionInfo; expiresAt: number }>();

function tonApiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'SakuraTopUp/1.0',
  };
  const apiKey = String(process.env.TONAPI_KEY ?? '').trim();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

export async function fetchTonWalletBalance(
  rawAddress: string,
): Promise<
  | { ok: true; address: string; balanceNano: string; balanceTon: number; status: string }
  | { ok: false; status: number; messageKm: string; messageEn: string }
> {
  const address = String(rawAddress ?? '').trim();
  if (!isValidTonAddress(address)) {
    return {
      ok: false,
      status: 400,
      messageKm: 'អាសយដ្ឋាន TON Wallet មិនត្រឹមត្រូវទេ។',
      messageEn: 'Invalid TON wallet address.',
    };
  }

  const hit = walletBalanceCache.get(address);
  if (hit && Date.now() < hit.expiresAt) {
    return {
      ok: true,
      address,
      balanceNano: hit.balanceNano,
      balanceTon: hit.balanceTon,
      status: hit.status,
    };
  }

  try {
    const res = await fetch(`https://tonapi.io/v2/accounts/${encodeURIComponent(address)}`, {
      headers: tonApiHeaders(),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 404 ? 404 : 502,
        messageKm: 'មិនអាចទាញសមតុល្យ TON ពីបណ្ដាញ TON បានទេនៅពេលនេះ។',
        messageEn: 'Could not load TON balance from TonAPI right now.',
      };
    }
    const data = (await res.json()) as { balance?: number | string; status?: string };
    const parsedBalance = parseBigIntString(data.balance) ?? 0n;
    const balanceNano = parsedBalance.toString();
    const balanceTon = nanotonsToTonNumber(parsedBalance);
    const status = String(data.status ?? 'unknown');

    if (walletBalanceCache.size >= 200) {
      const oldest = walletBalanceCache.keys().next().value;
      if (oldest) walletBalanceCache.delete(oldest);
    }
    walletBalanceCache.set(address, {
      balanceNano,
      balanceTon,
      status,
      expiresAt: Date.now() + TON_CACHE_TTL_MS,
    });

    return { ok: true, address, balanceNano, balanceTon, status };
  } catch {
    return {
      ok: false,
      status: 502,
      messageKm: 'ការភ្ជាប់ទៅ TonAPI យឺតឬដាច់បណ្ដោះអាសន្ន។',
      messageEn: 'Could not reach TonAPI right now.',
    };
  }
}

export async function fetchFragmentUsernameContract(
  rawHandle: string,
): Promise<
  | { ok: true; contract: TelemintAuctionInfo }
  | { ok: false; status: number; messageKm: string; messageEn: string }
> {
  const handle = normalizeUsernameForTonDns(rawHandle);
  if (!handle) {
    return {
      ok: false,
      status: 400,
      messageKm: 'Username មិនត្រឹមត្រូវសម្រាប់ស្វែងរកលើ TON DNS ទេ។',
      messageEn: 'Invalid username for TON DNS lookup.',
    };
  }

  const hit = contractCache.get(handle);
  if (hit && Date.now() < hit.expiresAt) {
    return { ok: true, contract: hit.info };
  }

  try {
    const dnsRes = await fetch(`https://tonapi.io/v2/dns/${encodeURIComponent(`${handle}.t.me`)}`, {
      headers: tonApiHeaders(),
      signal: AbortSignal.timeout(8000),
    });

    if (dnsRes.status === 404) {
      return {
        ok: false,
        status: 404,
        messageKm: `@${handle} មិនទាន់មាន Smart Contract NFT នៅលើ TON Blockchain ទេ។`,
        messageEn: `@${handle} does not have an active on-chain TON NFT contract yet.`,
      };
    }
    if (!dnsRes.ok) {
      return {
        ok: false,
        status: 502,
        messageKm: 'មិនអាចផ្ទៀងផ្ទាត់ Smart Contract លើ TON បានទេនៅពេលនេះ។',
        messageEn: 'Could not verify the on-chain TON contract right now.',
      };
    }

    const dnsData = (await dnsRes.json()) as {
      item?: {
        address?: string;
        owner?: { address?: string };
        collection?: { address?: string };
      };
    };
    const nftAddress = String(dnsData.item?.address ?? '').trim();
    const collectionAddress = String(dnsData.item?.collection?.address ?? '').trim();

    if (
      !isValidTonAddress(nftAddress) ||
      collectionAddress.toLowerCase() !== TELEGRAM_USERNAMES_COLLECTION.toLowerCase()
    ) {
      return {
        ok: false,
        status: 404,
        messageKm: `@${handle} មិនមែនជា NFT Username ផ្លូវការរបស់ Fragment លើ TON ទេ។`,
        messageEn: `@${handle} is not in the official Fragment Telegram Usernames collection.`,
      };
    }

    const [stateRes, configRes] = await Promise.all([
      fetch(
        `https://tonapi.io/v2/blockchain/accounts/${encodeURIComponent(nftAddress)}/methods/get_telemint_auction_state`,
        { headers: tonApiHeaders(), signal: AbortSignal.timeout(8000) },
      ).catch(() => null),
      fetch(
        `https://tonapi.io/v2/blockchain/accounts/${encodeURIComponent(nftAddress)}/methods/get_telemint_auction_config`,
        { headers: tonApiHeaders(), signal: AbortSignal.timeout(8000) },
      ).catch(() => null),
    ]);

    const stateJson = stateRes?.ok
      ? ((await stateRes.json()) as RawAuctionStateResponse)
      : null;
    const configJson = configRes?.ok
      ? ((await configRes.json()) as RawAuctionConfigResponse)
      : null;

    const info = parseTelemintAuctionInfo({
      handle,
      nftAddress,
      collectionAddress,
      ownerAddress: dnsData.item?.owner?.address ?? null,
      state: stateJson,
      config: configJson,
    });

    if (contractCache.size >= 150) {
      const oldest = contractCache.keys().next().value;
      if (oldest) contractCache.delete(oldest);
    }
    contractCache.set(handle, {
      info,
      expiresAt: Date.now() + TON_CACHE_TTL_MS,
    });

    return { ok: true, contract: info };
  } catch {
    return {
      ok: false,
      status: 502,
      messageKm: 'ការភ្ជាប់ទៅ TON Blockchain API យឺតឬដាច់បណ្ដោះអាសន្ន។',
      messageEn: 'Could not reach TonAPI right now.',
    };
  }
}
