import React, { useMemo, useState } from 'react';
import { CalendarCheck, Check, Copy, Gift, Sparkles, X } from 'lucide-react';
import {
  computeNextCheckInStreak,
  DEFAULT_SPIN_PRIZES,
  getLocalDayKey,
  type SpinPrize,
} from '../utils/storeLogic';
import { SnowIceButton } from './SnowIceButton';

const STORAGE_SPIN_STATE_KEY = 'sakura_daily_spin_v1';

interface SpinStoredState {
  lastCheckInDay: string | null;
  streak: number;
  bonusPoints: number;
  lastSpinDay: string | null;
  lastPrizeId: string | null;
}

function readSpinState(): SpinStoredState {
  try {
    const raw = window.localStorage.getItem(STORAGE_SPIN_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SpinStoredState>;
      return {
        lastCheckInDay: typeof parsed.lastCheckInDay === 'string' ? parsed.lastCheckInDay : null,
        streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
        bonusPoints: typeof parsed.bonusPoints === 'number' ? parsed.bonusPoints : 0,
        lastSpinDay: typeof parsed.lastSpinDay === 'string' ? parsed.lastSpinDay : null,
        lastPrizeId: typeof parsed.lastPrizeId === 'string' ? parsed.lastPrizeId : null,
      };
    }
  } catch {
    // ignore
  }
  return {
    lastCheckInDay: null,
    streak: 0,
    bonusPoints: 0,
    lastSpinDay: null,
    lastPrizeId: null,
  };
}

function writeSpinState(state: SpinStoredState): void {
  try {
    window.localStorage.setItem(STORAGE_SPIN_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

interface LuckySpinModalProps {
  open: boolean;
  isKm: boolean;
  snowEnabled?: boolean;
  onClose: () => void;
  onClaimPromoCode: (code: string) => void;
  onToast?: (msg: string) => void;
}

export const LuckySpinModal: React.FC<LuckySpinModalProps> = ({
  open,
  isKm,
  snowEnabled = true,
  onClose,
  onClaimPromoCode,
  onToast,
}) => {
  const [spinState, setSpinState] = useState<SpinStoredState>(() => readSpinState());
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const todayKey = getLocalDayKey();
  const alreadyCheckedIn = spinState.lastCheckInDay === todayKey;
  const alreadySpun = spinState.lastSpinDay === todayKey;

  const wonPrize: SpinPrize | null = useMemo(() => {
    if (!spinState.lastPrizeId) return null;
    return DEFAULT_SPIN_PRIZES.find((p) => p.id === spinState.lastPrizeId) ?? null;
  }, [spinState.lastPrizeId]);

  if (!open) return null;

  const handleCheckIn = () => {
    const check = computeNextCheckInStreak(spinState.lastCheckInDay, spinState.streak);
    if (check.alreadyCheckedIn) return;
    const rewardPts = check.nextStreak === 7 ? 30 : 10;
    const next: SpinStoredState = {
      ...spinState,
      lastCheckInDay: check.todayKey,
      streak: check.nextStreak,
      bonusPoints: spinState.bonusPoints + rewardPts,
    };
    setSpinState(next);
    writeSpinState(next);
    onToast?.(
      isKm
        ? `Check-in ថ្ងៃទី ${check.nextStreak} ជោគជ័យ! ទទួលបាន +${rewardPts} ពិន្ទុ!`
        : `Day ${check.nextStreak} Check-in complete! Earned +${rewardPts} points!`,
    );
  };

  const handleSpin = () => {
    if (spinning || alreadySpun) return;
    setSpinning(true);
    setCopiedCode(false);

    const prizes = DEFAULT_SPIN_PRIZES;
    const idx = Math.floor(Math.random() * prizes.length);
    const sliceAngle = 360 / prizes.length;
    // Align target segment center to top pointer (0 deg)
    const targetOffset = 360 - (idx * sliceAngle + sliceAngle / 2);
    const nextRotation = rotation + 360 * 5 + ((targetOffset - (rotation % 360) + 360) % 360);
    setRotation(nextRotation);

    window.setTimeout(() => {
      const prize = prizes[idx];
      const next: SpinStoredState = {
        ...spinState,
        lastSpinDay: getLocalDayKey(),
        lastPrizeId: prize.id,
        bonusPoints: spinState.bonusPoints + (prize.bonusPoints ?? 0),
      };
      setSpinState(next);
      writeSpinState(next);
      setSpinning(false);
      if (prize.promoCode) {
        onClaimPromoCode(prize.promoCode);
      }
      onToast?.(
        isKm
          ? `អបអរសាទរ! អ្នកឈ្នះ ${prize.labelKm}`
          : `Congrats! You won ${prize.labelEn}`,
      );
    }, 3400);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      onClaimPromoCode(code);
      onToast?.(isKm ? `បានចម្លងកូដ ${code}!` : `Copied coupon ${code}!`);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      onClaimPromoCode(code);
    }
  };

  const segmentDeg = 360 / DEFAULT_SPIN_PRIZES.length;
  const cx = 110;
  const cy = 110;
  const r = 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1121]/50 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label={isKm ? 'កង់សំណាង & Check-in ប្រចាំថ្ងៃ' : 'Daily Check-in & Lucky Spin'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !spinning) onClose();
      }}
    >
      <div className="card-hd-frost relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[28px] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#e11d48] to-[#0ea5e9] text-white shadow-[0_6px_16px_-4px_rgba(14,165,233,0.6)]">
              <Gift className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#2A1121]">
                {isKm ? 'កង់សំណាង & Check-in' : 'Lucky Spin & Check-in'}
              </h2>
              <p className="text-[11px] font-semibold text-[#0369a1]">
                {isKm
                  ? `ពិន្ទុប្រចាំថ្ងៃសរុប: ${spinState.bonusPoints} pts`
                  : `Daily bonus points: ${spinState.bonusPoints} pts`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={spinning}
            aria-label="Close"
            className="btn-glass-top flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#7D1844]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 7-Day Daily Check-in Streak */}
        <div className="mt-4 rounded-2xl border border-[#7DD3FC]/70 bg-white/90 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0c4a6e]">
              <CalendarCheck className="h-4 w-4 text-[#0284c7]" />
              <span>{isKm ? `Check-in ជាប់គ្នា ${spinState.streak}/7 ថ្ងៃ` : `${spinState.streak}/7 Day Streak`}</span>
            </span>
            <SnowIceButton
              size="sm"
              snowEnabled={snowEnabled}
              disabled={alreadyCheckedIn}
              onClick={handleCheckIn}
            >
              {alreadyCheckedIn ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#059669]" />
                  <span>{isKm ? 'រួចរាល់' : 'Claimed'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-[#0284c7]" />
                  <span>{isKm ? 'Check-in +10' : 'Check-in +10'}</span>
                </>
              )}
            </SnowIceButton>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7].map((day) => {
              const done = day <= spinState.streak;
              return (
                <div
                  key={day}
                  className={`flex flex-col items-center rounded-xl border py-1.5 text-[10px] font-extrabold ${
                    done
                      ? 'border-[#38bdf8] bg-gradient-to-b from-[#e0f2fe] to-[#fecdd3] text-[#9f1239]'
                      : 'border-[#e2e8f0] bg-[#f8fafc] text-[#64748b]'
                  }`}
                >
                  <span>D{day}</span>
                  <span className="mt-0.5 text-[9px]">{day === 7 ? '+30' : '+10'}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Spinning SVG Wheel */}
        <div className="relative mx-auto mt-5 flex flex-col items-center">
          {/* Top Pointer */}
          <div
            aria-hidden="true"
            className="z-20 -mb-2.5 h-0 w-0 border-x-[11px] border-t-[18px] border-x-transparent border-t-[#e11d48] drop-shadow-[0_4px_6px_rgba(225,29,72,0.55)]"
          />
          <div className="relative h-[220px] w-[220px] rounded-full border-4 border-[#bae6fd] bg-white shadow-[0_12px_28px_-10px_rgba(14,165,233,0.6),0_0_20px_-6px_rgba(225,29,72,0.45)]">
            <svg
              viewBox="0 0 220 220"
              className="h-full w-full"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: spinning ? 'transform 3.3s cubic-bezier(0.12, 0.85, 0.15, 1)' : 'none',
              }}
            >
              {DEFAULT_SPIN_PRIZES.map((prize, idx) => {
                const startRad = ((idx * segmentDeg - 90) * Math.PI) / 180;
                const endRad = (((idx + 1) * segmentDeg - 90) * Math.PI) / 180;
                const x1 = cx + r * Math.cos(startRad);
                const y1 = cy + r * Math.sin(startRad);
                const x2 = cx + r * Math.cos(endRad);
                const y2 = cy + r * Math.sin(endRad);
                const midAngle = idx * segmentDeg + segmentDeg / 2;
                const textRad = ((midAngle - 90) * Math.PI) / 180;
                const tx = cx + 62 * Math.cos(textRad);
                const ty = cy + 62 * Math.sin(textRad);
                return (
                  <g key={prize.id}>
                    <path
                      d={`M${cx},${cy} L${x1},${y1} A${r},${r} 0 0,1 ${x2},${y2} Z`}
                      fill={prize.color}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    <text
                      x={tx}
                      y={ty}
                      fill="#ffffff"
                      fontSize="10.5"
                      fontWeight="800"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${midAngle}, ${tx}, ${ty})`}
                    >
                      {prize.shortLabel}
                    </text>
                  </g>
                );
              })}
              <circle cx={cx} cy={cy} r="20" fill="#ffffff" stroke="#0ea5e9" strokeWidth="3" />
              <text
                x={cx}
                y={cy}
                fill="#e11d48"
                fontSize="10"
                fontWeight="900"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                SPIN
              </text>
            </svg>
          </div>
        </div>

        <button
          type="button"
          disabled={spinning || alreadySpun}
          onClick={handleSpin}
          className="btn-hd-red-sky mt-5 inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-55"
        >
          <Sparkles className="h-4 w-4" />
          <span>
            {spinning
              ? isKm
                ? 'កំពុងបង្វិល...'
                : 'Spinning...'
              : alreadySpun
                ? isKm
                  ? 'ថ្ងៃនេះបានបង្វិលរួចហើយ (មកវិញស្អែក)'
                  : 'Already spun today — come back tomorrow'
                : isKm
                  ? 'បង្វិលកង់សំណាងឥតគិតថ្លៃ!'
                  : 'Spin for Free Reward!'}
          </span>
        </button>

        {wonPrize && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#7DD3FC] bg-white px-3.5 py-2.5 shadow-sm">
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-[#0369a1]">
                {isKm ? 'រង្វាន់ថ្មីបំផុត' : 'Latest Reward'}
              </div>
              <div className="truncate text-xs font-extrabold text-[#2A1121]">
                {isKm ? wonPrize.labelKm : wonPrize.labelEn}
              </div>
            </div>
            {wonPrize.promoCode && (
              <button
                type="button"
                onClick={() => void handleCopyCode(wonPrize.promoCode!)}
                className="btn-hd-sky-red inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode ? (isKm ? 'បានចម្លង' : 'Copied') : wonPrize.promoCode}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
