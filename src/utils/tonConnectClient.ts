import { useCallback, useEffect, useState } from 'react';
import { THEME, TonConnectUI, type SendTransactionRequest, type Wallet } from '@tonconnect/ui';

export const FALLBACK_TON_FEE_WALLET = 'UQAh1evX8bFSAOOYWshH1NjmCg8dv7ggH6m-fh5Y5lsZWsY-';
export const FALLBACK_TON_SERVICE_FEE_PERCENT = 3;
export const TELEMINT_GAS_BUFFER_NANO = 50_000_000n; // 0.05 TON
const NANOTON_PER_TON = 1_000_000_000n;

export interface ClientTonConfig {
  feeWallet: string;
  feePercent: number;
  network: '-239';
}

export interface ClientTonContract {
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

export interface ClientTonSplit {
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

export function shortenWalletAddress(address: string, head = 6, tail = 5): string {
  const trimmed = String(address ?? '').trim();
  if (trimmed.length <= head + tail + 3) return trimmed;
  return `${trimmed.slice(0, head)}...${trimmed.slice(-tail)}`;
}

export function nanotonsToTon(nano: string | bigint): number {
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

export function formatTonAmount(ton: number): string {
  if (!Number.isFinite(ton) || ton <= 0) return '0';
  if (ton >= 100) {
    return ton.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  return ton.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

export function computeClientTonSplit(
  baseNanoStr: string,
  feePercent: number,
): ClientTonSplit | null {
  try {
    const baseNano = BigInt(baseNanoStr);
    if (baseNano <= 0n) return null;
    const clampedFee = Math.min(15, Math.max(0, Math.round(feePercent * 100) / 100));
    const feeBps = BigInt(Math.round(clampedFee * 100));
    const feeNano = (baseNano * feeBps) / 10_000n;
    const gasBufferNano = TELEMINT_GAS_BUFFER_NANO;
    const contractAmountNano = baseNano + gasBufferNano;
    const totalNano = contractAmountNano + feeNano;
    return {
      baseNano: baseNano.toString(),
      feeNano: feeNano.toString(),
      gasBufferNano: gasBufferNano.toString(),
      contractAmountNano: contractAmountNano.toString(),
      totalNano: totalNano.toString(),
      feePercent: clampedFee,
      baseTon: nanotonsToTon(baseNano),
      feeTon: nanotonsToTon(feeNano),
      gasBufferTon: nanotonsToTon(gasBufferNano),
      totalTon: nanotonsToTon(totalNano),
    };
  } catch {
    return null;
  }
}

// Keep a single TonConnectUI instance across mounts so wallet sessions persist cleanly
let tonConnectInstance: TonConnectUI | null = null;

function isDarkModeActive(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

export function getTonConnectUI(): TonConnectUI | null {
  if (typeof window === 'undefined') return null;
  if (!tonConnectInstance) {
    tonConnectInstance = new TonConnectUI({
      manifestUrl: `${window.location.origin}/tonconnect-manifest.json`,
      uiPreferences: {
        theme: isDarkModeActive() ? THEME.DARK : THEME.LIGHT,
        borderRadius: 'm',
      },
    });
  } else {
    tonConnectInstance.uiOptions = {
      uiPreferences: {
        theme: isDarkModeActive() ? THEME.DARK : THEME.LIGHT,
      },
    };
  }
  return tonConnectInstance;
}

export function useTonWalletState() {
  const [wallet, setWallet] = useState<Wallet | null>(() => {
    try {
      return tonConnectInstance?.wallet ?? null;
    } catch {
      return null;
    }
  });
  const [balanceTon, setBalanceTon] = useState<number | null>(null);
  const [balanceNano, setBalanceNano] = useState<string | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);

  const address = wallet?.account?.address ?? '';
  const walletName = wallet?.device?.appName ?? (wallet ? 'TON Wallet' : '');

  const refreshBalance = useCallback(async (addr?: string) => {
    const target = (addr ?? address).trim();
    if (!target) {
      setBalanceTon(null);
      setBalanceNano(null);
      return;
    }
    setBalanceLoading(true);
    try {
      const res = await fetch(`/api/ton/wallet-balance?address=${encodeURIComponent(target)}`);
      const data = (await res.json()) as {
        ok?: boolean;
        balanceTon?: number;
        balanceNano?: string;
      };
      if (res.ok && data.ok && typeof data.balanceTon === 'number') {
        setBalanceTon(data.balanceTon);
        setBalanceNano(typeof data.balanceNano === 'string' ? data.balanceNano : null);
      }
    } catch {
      // Keep last known balance cleanly without throwing
    } finally {
      setBalanceLoading(false);
    }
  }, [address]);

  useEffect(() => {
    const ui = getTonConnectUI();
    if (!ui) return;
    setWallet(ui.wallet ?? null);
    const unsubscribe = ui.onStatusChange((nextWallet) => {
      setWallet(nextWallet ?? null);
      if (nextWallet?.account?.address) {
        void refreshBalance(nextWallet.account.address);
      } else {
        setBalanceTon(null);
        setBalanceNano(null);
      }
    });
    return () => {
      unsubscribe();
    };
  }, [refreshBalance]);

  useEffect(() => {
    if (address) {
      void refreshBalance(address);
    }
  }, [address, refreshBalance]);

  const connect = useCallback(async () => {
    const ui = getTonConnectUI();
    if (!ui) return;
    await ui.openModal();
  }, []);

  const disconnect = useCallback(async () => {
    const ui = getTonConnectUI();
    if (!ui) return;
    await ui.disconnect();
    setBalanceTon(null);
    setBalanceNano(null);
  }, []);

  const sendTransaction = useCallback(async (tx: SendTransactionRequest) => {
    const ui = getTonConnectUI();
    if (!ui || !ui.connected) {
      throw new Error('WALLET_NOT_CONNECTED');
    }
    return ui.sendTransaction(tx);
  }, []);

  return {
    connected: Boolean(wallet && address),
    address,
    shortAddress: address ? shortenWalletAddress(address) : '',
    walletName,
    balanceTon,
    balanceNano,
    balanceLoading,
    connect,
    disconnect,
    refreshBalance,
    sendTransaction,
  };
}
