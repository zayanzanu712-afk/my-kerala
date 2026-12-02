import React, { useEffect, useState } from 'react';
import type { GameMode } from '../game/types';
import { FESTIVAL_EVENTS, KERALA_DISTRICTS, QUESTS_CATALOG } from '../game/worldData';
import { Trophy, Compass, Sparkles, Gamepad2, X, CheckCircle2, BarChart2, RefreshCw } from 'lucide-react';

export interface LeaderboardRow {
  id: string;
  username: string;
  game: string;
  score: number;
  level: number;
}

type GlobalBoardCategory =
  | 'coins'
  | 'diamonds'
  | 'level'
  | 'districtActivity'
  | 'collectibles'
  | 'playtime';

interface GlobalBoardEntry {
  uid: string;
  username: string;
  level: number;
  value: number;
}

type GlobalLeaderboardsResponse = Record<GlobalBoardCategory, GlobalBoardEntry[]> & {
  updatedAt?: number;
};

interface QuestsAndEventsModalProps {
  gameMode: GameMode;
  onChangeGameMode: (mode: GameMode) => void;
  completedQuests: string[];
  achievements: string[];
  questProgress: Record<string, number>;
  leaderboard: LeaderboardRow[];
  onClaimQuest: (questId: string) => Promise<void>;
  onTravelToDistrict: (districtId: string) => void;
  onLaunchMiniGame: (gameId: 'boat_race' | 'cricket' | 'fishing' | 'cooking' | 'coconut_dash') => void;
  onClaimFestivalBonus: (festivalId: string) => Promise<void>;
  onClose: () => void;
}

export const QuestsAndEventsModal: React.FC<QuestsAndEventsModalProps> = ({
  gameMode,
  onChangeGameMode,
  completedQuests,
  achievements,
  questProgress,
  leaderboard,
  onClaimQuest,
  onTravelToDistrict,
  onLaunchMiniGame,
  onClaimFestivalBonus,
  onClose,
}) => {
  const [tab, setTab] = useState<'quests' | 'minigames' | 'leaderboards' | 'festivals' | 'achievements'>('quests');
  const [boardCategory, setBoardCategory] = useState<GlobalBoardCategory>('coins');
  const [globalBoards, setGlobalBoards] = useState<GlobalLeaderboardsResponse | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadGlobalBoards = async () => {
    setBoardLoading(true);
    try {
      const res = await fetch('/api/leaderboards');
      if (res.ok) {
        const data = (await res.json()) as GlobalLeaderboardsResponse;
        setGlobalBoards(data);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setBoardLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'leaderboards') {
      void loadGlobalBoards();
    }
  }, [tab]);

  return (
    <div className="fixed inset-0 z-40 bg-stone-900/55 flex items-center justify-center p-4">
      <div className="bg-[#FAF8F2] text-[#1C1917] w-full max-w-4xl rounded-xl border border-stone-300 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Adventures, Mini-Games & Festivals</h2>
            <p className="text-xs text-stone-500">Switch modes, complete Kerala missions, and climb leaderboards</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex p-1 bg-stone-200/80 rounded-lg">
              <button
                onClick={() => onChangeGameMode('free_roam')}
                className={`px-3 py-1 text-xs font-semibold rounded-md ${gameMode === 'free_roam' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'}`}
              >
                Free Roam
              </button>
              <button
                onClick={() => onChangeGameMode('quest_adventure')}
                className={`px-3 py-1 text-xs font-semibold rounded-md ${gameMode === 'quest_adventure' ? 'bg-emerald-800 text-white shadow-sm' : 'text-stone-600'}`}
              >
                Quest Adventure
              </button>
            </div>
            <button onClick={onClose} className="p-2 rounded-lg hover:bg-stone-200" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 pt-3 flex gap-1 p-1 bg-stone-100 mx-5 mt-3 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'quests', label: 'Missions & Quests', icon: Compass },
              { id: 'minigames', label: 'Mini-Games', icon: Gamepad2 },
              { id: 'leaderboards', label: 'Leaderboards', icon: BarChart2 },
              { id: 'festivals', label: 'Kerala Festivals', icon: Sparkles },
              { id: 'achievements', label: `Badges (${achievements.length})`, icon: Trophy },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 whitespace-nowrap ${
                  tab === t.id ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {statusMsg && <div className="mx-5 mt-3 p-2.5 text-xs bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg">{statusMsg}</div>}

        <div className="p-5 overflow-y-auto custom-scroll flex-1">
          {tab === 'quests' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {QUESTS_CATALOG.map((q) => {
                const done = completedQuests.includes(q.id);
                const prog = Math.min(q.targetCount, questProgress[q.id] || 0);
                const ready = prog >= q.targetCount && !done;
                const dName = KERALA_DISTRICTS.find((d) => d.id === q.district)?.name || q.district;
                return (
                  <div key={q.id} className="p-4 bg-white border border-stone-200 rounded-lg flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-sm font-bold">{q.title}</span>
                        <span className="text-[11px] font-medium text-emerald-800 capitalize">{q.type}</span>
                      </div>
                      <div className="text-[11px] text-stone-500 mb-2">District: {dName}</div>
                      <p className="text-xs text-stone-600">{q.description}</p>
                    </div>
                    <div className="space-y-2 pt-2 border-t border-stone-100">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono-num text-stone-600">Progress: {done ? q.targetCount : prog}/{q.targetCount}</span>
                        <span className="font-bold text-amber-800 font-mono-num">+{q.rewardCoins} Coins · +{q.rewardXp} XP</span>
                      </div>
                      <div className="flex gap-2">
                        {done ? (
                          <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" /> Completed
                          </span>
                        ) : ready ? (
                          <button
                            onClick={async () => {
                              await onClaimQuest(q.id);
                              setStatusMsg(`Quest completed! Earned ${q.rewardCoins} Kerala Coins.`);
                            }}
                            className="px-3 py-1.5 bg-amber-600 text-white text-xs font-bold rounded-md hover:bg-amber-700"
                          >
                            Claim Reward
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              onTravelToDistrict(q.district);
                              onClose();
                            }}
                            className="px-3 py-1.5 bg-emerald-800 text-white text-xs font-semibold rounded-md hover:bg-emerald-900"
                          >
                            Travel to {dName}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'minigames' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  { id: 'boat_race' as const, title: 'Alleppey Snake Boat Race', desc: 'Tap rhythmically to row your Chundan Vallam down Punnamada Lake!' },
                  { id: 'cricket' as const, title: 'Malabar Beach Cricket', desc: 'Time your bat swing to smash coastal sixers before balls run out!' },
                  { id: 'coconut_dash' as const, title: 'Coconut Harvest Dash', desc: 'Catch falling coconuts across the palm grove within 20 seconds.' },
                  { id: 'fishing' as const, title: 'Ashtamudi Backwater Fishing', desc: 'Wait for the float ripple and reel in Pearl Spot Karimeen.' },
                  { id: 'cooking' as const, title: 'Chaya & Sadya Kitchen', desc: 'Prepare frothy pulled Meter Chaya & Pazham Pori orders fast!' },
                ].map((mg) => (
                  <div key={mg.id} className="p-4 bg-white border border-stone-200 rounded-lg flex flex-col justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold mb-1">{mg.title}</div>
                      <p className="text-xs text-stone-600">{mg.desc}</p>
                    </div>
                    <button
                      onClick={() => {
                        onLaunchMiniGame(mg.id);
                        onClose();
                      }}
                      className="w-full py-2 bg-emerald-800 text-white text-xs font-semibold rounded-md hover:bg-emerald-900"
                    >
                      Play Now
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="text-sm font-bold mb-2">Kerala Leaderboard</h3>
                <div className="bg-white border border-stone-200 rounded-lg divide-y divide-stone-100">
                  {leaderboard.length === 0 ? (
                    <p className="text-xs text-stone-500 p-4 text-center">Play any mini-game to set the first high score!</p>
                  ) : (
                    leaderboard.slice(0, 8).map((row, idx) => (
                      <div key={row.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-3">
                          <span className="font-mono-num font-bold text-stone-400">#{idx + 1}</span>
                          <span className="font-semibold">{row.username}</span>
                          <span className="text-stone-500 capitalize">{row.game.replace('_', ' ')}</span>
                        </div>
                        <span className="font-mono-num font-bold text-emerald-800">{row.score} pts</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'festivals' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {FESTIVAL_EVENTS.map((ev) => (
                <div key={ev.id} className="p-4 bg-white border border-stone-200 rounded-lg flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold text-amber-700">{ev.season}</div>
                    <h3 className="text-base font-bold mt-0.5">{ev.name}</h3>
                    <p className="text-xs text-stone-600 mt-1">{ev.description}</p>
                  </div>
                  <button
                    onClick={async () => {
                      await onClaimFestivalBonus(ev.id);
                      setStatusMsg(`Participated in ${ev.name}! Check your Coin Wallet.`);
                    }}
                    className="px-3 py-2 bg-amber-600 text-white text-xs font-semibold rounded-md hover:bg-amber-700"
                  >
                    Join Celebration (+Coins & XP)
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'leaderboards' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'coins', label: 'Coins' },
                      { id: 'diamonds', label: 'Diamonds' },
                      { id: 'level', label: 'Level' },
                      { id: 'districtActivity', label: 'District Activity' },
                      { id: 'collectibles', label: 'Collectibles' },
                      { id: 'playtime', label: 'Playtime' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setBoardCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        boardCategory === cat.id
                          ? 'bg-emerald-800 text-white'
                          : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void loadGlobalBoards()}
                  className="px-2.5 py-1.5 rounded-lg bg-stone-200 hover:bg-stone-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${boardLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              <div className="bg-white border border-stone-200 rounded-xl divide-y divide-stone-100">
                {(() => {
                  const rows = globalBoards?.[boardCategory] || [];
                  if (boardLoading && rows.length === 0) {
                    return <p className="text-xs text-stone-500 p-6 text-center">Loading Kerala rankings...</p>;
                  }
                  if (rows.length === 0) {
                    return (
                      <p className="text-xs text-stone-500 p-6 text-center">
                        No ranked travelers in this category yet. Explore Kerala to claim #1!
                      </p>
                    );
                  }
                  const unitLabel =
                    boardCategory === 'coins'
                      ? 'Coins'
                      : boardCategory === 'diamonds'
                      ? 'Diamonds'
                      : boardCategory === 'level'
                      ? 'Lv'
                      : boardCategory === 'districtActivity'
                      ? 'Districts'
                      : boardCategory === 'collectibles'
                      ? 'Items'
                      : 'Mins';
                  return rows.map((row, idx) => (
                    <div key={row.uid} className="px-4 py-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-6 text-center font-mono-num font-extrabold ${
                            idx === 0
                              ? 'text-amber-600'
                              : idx === 1
                              ? 'text-stone-500'
                              : idx === 2
                              ? 'text-amber-800'
                              : 'text-stone-400'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <span className="font-bold text-stone-900">{row.username}</span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[10px] font-semibold">
                          Lv {row.level}
                        </span>
                      </div>
                      <span className="font-mono-num font-extrabold text-emerald-900">
                        {row.value.toLocaleString()} {unitLabel}
                      </span>
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}

          {tab === 'achievements' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {QUESTS_CATALOG.filter((q) => q.badge).map((q) => {
                const unlocked = achievements.includes(q.badge!);
                return (
                  <div key={q.id} className={`p-3.5 rounded-lg border flex items-center justify-between ${unlocked ? 'bg-amber-50 border-amber-300' : 'bg-white border-stone-200 opacity-60'}`}>
                    <div>
                      <div className="text-sm font-bold">{q.badge}</div>
                      <div className="text-xs text-stone-600">Unlock via: {q.title}</div>
                    </div>
                    <span className="text-xs font-semibold">{unlocked ? 'Unlocked' : 'Locked'}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
