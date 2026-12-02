import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Coins, Gem, Gift, Sparkles, Timer, X } from 'lucide-react';
import { MYSTERY_QUESTIONS, SPIN_WHEEL_SLICES } from '../game/worldData';
import type { SpinWheelSlice, TriviaQuestion } from '../game/types';
import { audioEngine } from '../lib/audio';

interface MysteryWheelModalProps {
  openedFromBox: boolean;
  spinTokens: number;
  coins: number;
  diamonds: number;
  onAnswerQuestion: (
    questionId: string,
    answerIndex: number
  ) => Promise<{
    correct: boolean;
    spinTokens?: number;
    correctIndex?: number;
    correctOption?: string;
    cooldownMs?: number;
  }>;
  onSpinWheel: () => Promise<{
    sliceIndex: number;
    slice: SpinWheelSlice;
    coins: number;
    diamonds: number;
    spinTokens: number;
  }>;
  onClose: () => void;
}

export const MysteryWheelModal: React.FC<MysteryWheelModalProps> = ({
  openedFromBox,
  spinTokens,
  coins,
  diamonds,
  onAnswerQuestion,
  onSpinWheel,
  onClose,
}) => {
  const [stage, setStage] = useState<'box_reveal' | 'question' | 'wheel'>(
    openedFromBox ? 'box_reveal' : 'wheel'
  );
  const question: TriviaQuestion = useMemo(() => {
    const idx = Math.floor(Math.random() * MYSTERY_QUESTIONS.length);
    return MYSTERY_QUESTIONS[idx] || MYSTERY_QUESTIONS[0];
  }, []);

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [answerResult, setAnswerResult] = useState<{
    correct: boolean;
    correctOption?: string;
    error?: string;
  } | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  // Spin Wheel state
  const [wheelAngle, setWheelAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [wonSlice, setWonSlice] = useState<SpinWheelSlice | null>(null);
  const [wheelError, setWheelError] = useState<string | null>(null);
  const tickTimersRef = useRef<number[]>([]);

  useEffect(() => {
    if (stage === 'box_reveal') {
      audioEngine.playDiamondWin();
      const t = window.setTimeout(() => setStage('question'), 1450);
      return () => window.clearTimeout(t);
    }
  }, [stage]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setInterval(() => {
      setCooldownSec((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldownSec]);

  useEffect(() => {
    return () => {
      tickTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const handleSubmitAnswer = async (idx: number) => {
    if (submitting || answerResult) return;
    setSelectedIdx(idx);
    setSubmitting(true);
    try {
      const res = await onAnswerQuestion(question.id, idx);
      if (res.correct) {
        audioEngine.playDiamondWin();
        setAnswerResult({ correct: true });
      } else {
        setAnswerResult({
          correct: false,
          correctOption: res.correctOption || question.options[question.correctIndex],
        });
        if (res.cooldownMs) {
          setCooldownSec(Math.ceil(res.cooldownMs / 1000));
        }
      }
    } catch (err) {
      setAnswerResult({
        correct: false,
        error: err instanceof Error ? err.message : 'Please wait before opening another Mystery Box.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSpin = async () => {
    if (spinning || spinTokens < 1) return;
    setSpinning(true);
    setWonSlice(null);
    setWheelError(null);
    tickTimersRef.current.forEach((id) => window.clearTimeout(id));
    tickTimersRef.current = [];

    try {
      const res = await onSpinWheel();
      const sliceCount = SPIN_WHEEL_SLICES.length;
      const sliceDeg = 360 / sliceCount;
      // Target angle so sliceIndex lands under top pointer (0 deg)
      const targetMod = (360 - (res.sliceIndex * sliceDeg + sliceDeg / 2)) % 360;
      const currentMod = ((wheelAngle % 360) + 360) % 360;
      const deltaMod = (targetMod - currentMod + 360) % 360;
      const nextAngle = wheelAngle + 360 * 5 + deltaMod;
      setWheelAngle(nextAngle);

      // Schedule crisp decelerating tick sounds during 3.6s spin
      const tickOffsets = [100, 220, 350, 490, 650, 830, 1040, 1280, 1550, 1860, 2200, 2580, 3000];
      tickOffsets.forEach((ms) => {
        const id = window.setTimeout(() => audioEngine.playSpinTick(), ms);
        tickTimersRef.current.push(id);
      });

      const finishTimer = window.setTimeout(() => {
        setSpinning(false);
        setWonSlice(res.slice);
        if (res.slice.rewardType === 'diamonds') audioEngine.playDiamondWin();
        else audioEngine.playCoin();
      }, 3650);
      tickTimersRef.current.push(finishTimer);
    } catch (err) {
      setSpinning(false);
      setWheelError(err instanceof Error ? err.message : 'Spin failed');
    }
  };

  // Build SVG slices cleanly
  const sliceCount = SPIN_WHEEL_SLICES.length;
  const sliceDeg = 360 / sliceCount;
  const polarToCartesian = (cx: number, cy: number, r: number, deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const describeSlice = (cx: number, cy: number, r: number, startDeg: number, endDeg: number) => {
    const start = polarToCartesian(cx, cy, r, endDeg);
    const end = polarToCartesian(cx, cy, r, startDeg);
    const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
    return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/75 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#112722] text-white border border-amber-300/35 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gem className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-base font-extrabold tracking-tight">
                {stage === 'wheel' ? 'MY KERALA Reward Spin Wheel' : 'Mystery Diamond Box'}
              </h2>
              <div className="flex items-center gap-3 text-[11px] text-amber-200">
                <span className="flex items-center gap-1">
                  <Coins className="w-3 h-3 text-amber-400" /> {coins.toLocaleString()} Coins
                </span>
                <span className="flex items-center gap-1">
                  <Gem className="w-3 h-3 text-sky-400" /> {diamonds} Diamonds
                </span>
                <span className="text-emerald-300 font-bold">Spins: {spinTokens}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {stage === 'box_reveal' && (
            <div className="py-10 flex flex-col items-center justify-center text-center space-y-4">
              <div className="relative w-24 h-24 rounded-2xl bg-gradient-to-br from-sky-400 via-cyan-300 to-purple-500 flex items-center justify-center shadow-[0_0_45px_rgba(56,189,248,0.65)] animate-bounce">
                <Gem className="w-12 h-12 text-white drop-shadow-lg" />
                <Sparkles className="w-6 h-6 text-amber-200 absolute -top-2 -right-2 animate-ping" />
              </div>
              <div>
                <div className="text-lg font-black text-sky-300">Diamond Mystery Box Opened!</div>
                <p className="text-xs text-stone-300 mt-1">
                  Answer the Kerala challenge correctly to unlock a Spin Wheel reward turn!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStage('question')}
                className="px-4 py-2 rounded-xl bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer"
              >
                Reveal Question
              </button>
            </div>
          )}

          {stage === 'question' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-stone-950/60 border border-sky-400/30">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300 mb-1">
                  Mystery Box Challenge
                </div>
                <div className="text-sm sm:text-base font-bold leading-snug">{question.question}</div>
              </div>

              <div className="space-y-2">
                {question.options.map((opt, idx) => {
                  const isPicked = selectedIdx === idx;
                  const isRight = answerResult && idx === question.correctIndex;
                  const isWrongPicked = answerResult && !answerResult.correct && isPicked;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={submitting || Boolean(answerResult)}
                      onClick={() => void handleSubmitAnswer(idx)}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                        isRight
                          ? 'bg-emerald-700 border-emerald-400 text-white'
                          : isWrongPicked
                          ? 'bg-rose-800 border-rose-400 text-white'
                          : 'bg-white/5 border-white/15 hover:bg-white/15'
                      }`}
                    >
                      <span className="mr-2 text-amber-300 font-bold">{String.fromCharCode(65 + idx)}.</span>
                      {opt}
                    </button>
                  );
                })}
              </div>

              {answerResult?.correct && (
                <div className="p-4 rounded-xl bg-emerald-900/70 border border-emerald-400 space-y-3 text-center">
                  <div className="text-sm font-extrabold text-amber-300 flex items-center justify-center gap-1.5">
                    <Sparkles className="w-4 h-4" /> Correct! You unlocked a Spin Wheel turn!
                  </div>
                  <button
                    type="button"
                    onClick={() => setStage('wheel')}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-stone-950 font-black text-sm shadow-lg cursor-pointer"
                  >
                    Open Reward Spin Wheel
                  </button>
                </div>
              )}

              {answerResult && !answerResult.correct && (
                <div className="p-4 rounded-xl bg-rose-950/70 border border-rose-400/50 space-y-2 text-center">
                  <div className="text-xs font-bold text-rose-200">
                    {answerResult.error ||
                      `Oops! The correct answer was: ${answerResult.correctOption || ''}`}
                  </div>
                  {cooldownSec > 0 && (
                    <div className="text-[11px] text-amber-200 flex items-center justify-center gap-1">
                      <Timer className="w-3.5 h-3.5" /> Try another box in {cooldownSec}s
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                  >
                    Back to World
                  </button>
                </div>
              )}
            </div>
          )}

          {stage === 'wheel' && (
            <div className="flex flex-col items-center space-y-4">
              <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
                {/* Top Pointer */}
                <div className="absolute -top-2 z-20 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[22px] border-t-amber-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]" />

                <svg
                  viewBox="0 0 220 220"
                  className="w-full h-full drop-shadow-[0_12px_30px_rgba(0,0,0,0.6)]"
                  style={{
                    transform: `rotate(${wheelAngle}deg)`,
                    transition: spinning ? 'transform 3.6s cubic-bezier(0.12, 0.85, 0.16, 1)' : 'none',
                  }}
                >
                  <circle cx="110" cy="110" r="106" fill="#1E293B" stroke="#FBBF24" strokeWidth="6" />
                  {SPIN_WHEEL_SLICES.map((s, idx) => {
                    const start = idx * sliceDeg;
                    const end = start + sliceDeg;
                    const mid = start + sliceDeg / 2;
                    const textPt = polarToCartesian(110, 110, 66, mid);
                    return (
                      <g key={s.id}>
                        <path
                          d={describeSlice(110, 110, 100, start, end)}
                          fill={s.color}
                          stroke="#FFFBEB"
                          strokeWidth="2"
                        />
                        <text
                          x={textPt.x}
                          y={textPt.y}
                          fill="#FFFFFF"
                          fontSize="11.5"
                          fontWeight="900"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${mid} ${textPt.x} ${textPt.y})`}
                        >
                          {s.label}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="110" cy="110" r="20" fill="#1C1917" stroke="#FDE047" strokeWidth="4" />
                </svg>
              </div>

              {wonSlice && (
                <div className="w-full p-3 rounded-xl bg-emerald-900/80 border border-amber-300 text-center">
                  <div className="text-sm font-black text-amber-300 flex items-center justify-center gap-1.5">
                    <Gift className="w-4 h-4" /> Won {wonSlice.label}!
                  </div>
                  <div className="text-[11px] text-emerald-100 mt-0.5">
                    Credited straight to your MY KERALA balance.
                  </div>
                </div>
              )}

              {wheelError && (
                <div className="w-full p-2.5 rounded-lg bg-rose-900/60 border border-rose-400/40 text-xs text-center text-rose-100">
                  {wheelError}
                </div>
              )}

              <div className="w-full flex gap-2">
                <button
                  type="button"
                  disabled={spinning || spinTokens < 1}
                  onClick={() => void handleSpin()}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-stone-950 font-black text-sm border-b-4 border-amber-700 disabled:opacity-50 cursor-pointer"
                >
                  {spinning
                    ? 'Spinning...'
                    : spinTokens > 0
                    ? `SPIN WHEEL (${spinTokens} Left)`
                    : 'Find a Mystery Box for Spins'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
