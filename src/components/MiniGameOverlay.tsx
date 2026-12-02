import React, { useEffect, useState } from 'react';
import { X, Trophy } from 'lucide-react';

export type MiniGameId = 'boat_race' | 'cricket' | 'fishing' | 'cooking' | 'coconut_dash';

interface MiniGameOverlayProps {
  gameId: MiniGameId;
  onComplete: (gameId: MiniGameId, score: number, won: boolean) => void;
  onClose: () => void;
}

export const MiniGameOverlay: React.FC<MiniGameOverlayProps> = ({ gameId, onComplete, onClose }) => {
  const [timeLeft, setTimeLeft] = useState(15);
  const [score, setScore] = useState(0);
  const [targetX, setTargetX] = useState(50);
  const [finished, setFinished] = useState(false);
  const [fishBiting, setFishBiting] = useState(false);
  const [cricketMeter, setCricketMeter] = useState(50);

  useEffect(() => {
    if (finished) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [finished]);

  useEffect(() => {
    if (finished) return;
    if (gameId === 'fishing') {
      const ft = window.setInterval(() => {
        setFishBiting((b) => !b);
      }, 1200);
      return () => clearInterval(ft);
    }
    if (gameId === 'cricket') {
      const ct = window.setInterval(() => {
        setCricketMeter((m) => (m + 9) % 100);
      }, 55);
      return () => clearInterval(ct);
    }
    if (gameId === 'coconut_dash' || gameId === 'cooking') {
      const dt = window.setInterval(() => {
        setTargetX(15 + Math.random() * 70);
      }, 950);
      return () => clearInterval(dt);
    }
  }, [gameId, finished]);

  const handleAction = () => {
    if (finished) return;
    if (gameId === 'boat_race') {
      setScore((s) => s + 12);
    } else if (gameId === 'cricket') {
      const hitQuality = 100 - Math.abs(cricketMeter - 50) * 2;
      setScore((s) => s + (hitQuality > 65 ? 60 : hitQuality > 35 ? 40 : 10));
    } else if (gameId === 'fishing') {
      if (fishBiting) {
        setScore((s) => s + 55);
        setFishBiting(false);
      } else {
        setScore((s) => Math.max(0, s - 10));
      }
    } else {
      setScore((s) => s + 30);
      setTargetX(15 + Math.random() * 70);
    }
  };

  const titleMap: Record<MiniGameId, string> = {
    boat_race: 'Alleppey Vallam Kali Boat Race',
    cricket: 'Malabar Beach Cricket',
    fishing: 'Ashtamudi Backwater Fishing',
    cooking: 'Chaya Kada Kitchen Rush',
    coconut_dash: 'Coconut Harvest Dash',
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/65 flex items-center justify-center p-4">
      <div className="bg-[#FAF8F2] text-[#1C1917] w-full max-w-md rounded-xl border border-stone-300 shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">{titleMap[gameId]}</h3>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-stone-200" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between bg-stone-100 px-4 py-2.5 rounded-lg text-sm font-mono-num">
          <span>Score: <strong>{score}</strong></span>
          <span>Time: <strong>{timeLeft}s</strong></span>
        </div>

        {!finished ? (
          <div className="space-y-4">
            {gameId === 'boat_race' && (
              <div className="space-y-3 text-center">
                <div className="h-4 bg-cyan-100 rounded-full overflow-hidden border border-cyan-300">
                  <div className="h-full bg-cyan-700 transition-all" style={{ width: `${Math.min(100, (score / 360) * 100)}%` }} />
                </div>
                <p className="text-xs text-stone-600">Tap Row Fast to propel your Snake Boat across the finish line!</p>
                <button
                  onClick={handleAction}
                  className="w-full py-4 bg-cyan-800 text-white font-bold rounded-xl active:scale-95 transition-transform"
                >
                  Row! (+12m)
                </button>
              </div>
            )}

            {gameId === 'cricket' && (
              <div className="space-y-3 text-center">
                <div className="h-6 bg-stone-200 rounded-full relative overflow-hidden">
                  <div className="absolute inset-y-0 left-[38%] right-[38%] bg-emerald-400/50" />
                  <div className="absolute top-0 bottom-0 w-2 bg-rose-600" style={{ left: `${cricketMeter}%` }} />
                </div>
                <p className="text-xs text-stone-600">Swing when the marker crosses the emerald sweet spot for a Sixer!</p>
                <button
                  onClick={handleAction}
                  className="w-full py-4 bg-emerald-800 text-white font-bold rounded-xl active:scale-95 transition-transform"
                >
                  Swing Bat!
                </button>
              </div>
            )}

            {gameId === 'fishing' && (
              <div className="space-y-3 text-center">
                <div className={`py-6 rounded-xl border text-sm font-bold ${fishBiting ? 'bg-amber-100 border-amber-400 text-amber-900' : 'bg-cyan-50 border-cyan-200 text-cyan-900'}`}>
                  {fishBiting ? 'Karimeen Fish Biting! Reel Now!' : 'Waiting for a ripple on the backwaters...'}
                </div>
                <button
                  onClick={handleAction}
                  className="w-full py-4 bg-teal-800 text-white font-bold rounded-xl active:scale-95 transition-transform"
                >
                  Reel In Line
                </button>
              </div>
            )}

            {(gameId === 'coconut_dash' || gameId === 'cooking') && (
              <div className="space-y-3">
                <div className="relative h-28 bg-emerald-50 border border-emerald-200 rounded-xl overflow-hidden">
                  <button
                    onClick={handleAction}
                    style={{ left: `${targetX}%` }}
                    className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 px-4 py-2.5 bg-amber-600 text-white text-xs font-bold rounded-lg shadow hover:bg-amber-700"
                  >
                    {gameId === 'coconut_dash' ? 'Catch Coconut!' : 'Serve Chaya!'}
                  </button>
                </div>
                <p className="text-xs text-stone-600 text-center">Tap each target quickly before it shifts!</p>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center space-y-4 py-2">
            <Trophy className="w-10 h-10 text-amber-600 mx-auto" />
            <div className="text-xl font-bold">Final Score: {score}</div>
            <p className="text-xs text-stone-600">
              {score >= 150 ? 'Victory! Bonus Kerala Coins & XP unlocked.' : 'Great effort! Collect your participation coins.'}
            </p>
            <button
              onClick={() => onComplete(gameId, score, score >= 150)}
              className="w-full py-2.5 bg-emerald-800 text-white text-sm font-bold rounded-lg hover:bg-emerald-900"
            >
              Collect Reward & Update Leaderboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
