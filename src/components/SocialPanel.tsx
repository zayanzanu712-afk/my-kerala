import React, { useState } from 'react';
import type { PlayerPublicProfile, RemotePlayerState } from '../game/types';
import {
  UserPlus,
  Check,
  X,
  Star,
  Navigation,
  ShieldAlert,
  Ban,
  VolumeX,
  Search,
  HeartHandshake,
  Gift,
  Sparkles,
  Eye,
  Home,
} from 'lucide-react';

export interface FriendshipRecord {
  id: string;
  userA: string;
  userB: string;
  requesterId: string;
  status: 'pending' | 'accepted' | 'declined';
  favoriteBy: string[];
  groupTag?: string;
  otherProfile?: { uid: string; username: string; title: string; level: number };
}

interface SocialPanelProps {
  currentUid: string;
  currentLocationName?: string;
  playerPos?: { x: number; z: number };
  showNearby?: boolean;
  friendships: FriendshipRecord[];
  onlinePlayers: RemotePlayerState[];
  blockedUids: string[];
  mutedUids: string[];
  onToggleShowNearby?: (visible: boolean) => void;
  onSearchPlayers: (query: string) => Promise<Array<{ uid: string; username: string; title: string; level: number }>>;
  onSendFriendRequest: (targetUid: string) => Promise<void>;
  onRespondFriendRequest: (friendshipId: string, accept: boolean) => Promise<void>;
  onRemoveFriend: (friendshipId: string) => Promise<void>;
  onToggleFavoriteFriend: (friendshipId: string) => Promise<void>;
  onJoinFriend: (uid: string) => void;
  onInviteToLocation?: (uid: string) => void;
  onInvitePlay?: (uid: string, kind: 'play_invite' | 'party_invite' | 'home_invite') => void;
  hasActiveVehicle?: boolean;
  onInviteRide?: (uid: string) => void;
  onGiftFriend?: (uid: string, itemId: string) => Promise<void>;
  onStartDm: (uid: string, username: string) => void;
  onInteractRequest: (uid: string, type: 'hug' | 'highfive' | 'dance' | 'kiss') => void;
  onToggleBlock: (uid: string) => void;
  onToggleMute: (uid: string) => void;
  onReportPlayer: (uid: string, reason: string) => Promise<void>;
  onVisitFriendHome?: (uid: string, username: string) => void;
  onClose: () => void;
}

export const SocialPanel: React.FC<SocialPanelProps> = ({
  currentUid,
  currentLocationName,
  playerPos,
  showNearby = true,
  friendships,
  onlinePlayers,
  blockedUids,
  mutedUids,
  onToggleShowNearby,
  onSearchPlayers,
  onSendFriendRequest,
  onRespondFriendRequest,
  onRemoveFriend,
  onToggleFavoriteFriend,
  onJoinFriend,
  onInviteToLocation,
  onInvitePlay,
  hasActiveVehicle = false,
  onInviteRide,
  onGiftFriend,
  onStartDm,
  onInteractRequest,
  onToggleBlock,
  onToggleMute,
  onReportPlayer,
  onVisitFriendHome,
  onClose,
}) => {
  const [tab, setTab] = useState<'friends' | 'requests' | 'search' | 'nearby'>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ uid: string; username: string; title: string; level: number }>>([]);
  const [searching, setSearching] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [reportingUid, setReportingUid] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Inappropriate chat or behavior');

  const accepted = friendships.filter((f) => f.status === 'accepted');
  const incomingRequests = friendships.filter((f) => f.status === 'pending' && f.requesterId !== currentUid);
  const outgoingRequests = friendships.filter((f) => f.status === 'pending' && f.requesterId === currentUid);

  const onlineUids = new Set(onlinePlayers.map((p) => p.uid));

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    setStatusMsg(null);
    try {
      const res = await onSearchPlayers(searchQuery);
      setSearchResults(res.filter((r) => r.uid !== currentUid));
    } catch {
      setStatusMsg('Could not search players right now.');
    } finally {
      setSearching(false);
    }
  };

  const getOtherUid = (f: FriendshipRecord) => (f.userA === currentUid ? f.userB : f.userA);

  return (
    <div className="fixed inset-0 z-40 bg-stone-900/50 flex items-center justify-center p-4">
      <div className="bg-[#FAF8F2] text-[#1C1917] w-full max-w-2xl rounded-xl border border-stone-300 shadow-xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="p-5 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">Friends & Community</h2>
            <p className="text-xs text-stone-500">
              {accepted.length} Friends · {onlinePlayers.length} Players Online Now
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-stone-200" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 flex gap-1 p-1 bg-stone-100 mx-5 mt-3 rounded-lg">
          {(
            [
              { id: 'friends', label: `Friends (${accepted.length})` },
              { id: 'requests', label: `Requests (${incomingRequests.length})` },
              { id: 'nearby', label: `Nearby (${onlinePlayers.filter((p) => p.showNearby !== false).length})` },
              { id: 'search', label: 'Find Players' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === t.id ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {statusMsg && (
          <div className="mx-5 mt-3 p-2.5 text-xs bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg">
            {statusMsg}
          </div>
        )}

        <div className="p-5 overflow-y-auto custom-scroll space-y-3 flex-1">
          {tab === 'friends' && (
            <>
              {accepted.length === 0 ? (
                <p className="text-sm text-stone-500 py-6 text-center">
                  No friends added yet. Check Online players or Find Players to connect!
                </p>
              ) : (
                accepted.map((f) => {
                  const otherUid = getOtherUid(f);
                  const onlineObj = onlinePlayers.find((p) => p.uid === otherUid);
                  const isOnline = Boolean(onlineObj) || onlineUids.has(otherUid);
                  const isFav = f.favoriteBy.includes(currentUid);
                  const displayName = f.otherProfile?.username || otherUid.slice(0, 8);
                  return (
                    <div key={f.id} className="p-3 bg-white border border-stone-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold">{displayName}</span>
                          <span className="text-[11px] text-stone-500">
                            {isOnline ? `Online · ${onlineObj?.locationName || onlineObj?.district || 'Kerala'}` : 'Offline'} · Lv {f.otherProfile?.level || 1}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-500">{f.otherProfile?.title || 'Kerala Traveler'}</div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          onClick={() => void onToggleFavoriteFriend(f.id)}
                          className={`p-1.5 rounded-md border ${isFav ? 'bg-amber-50 border-amber-300 text-amber-600' : 'border-stone-200 text-stone-500'}`}
                          title="Favorite friend"
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onStartDm(otherUid, displayName)}
                          className="px-2.5 py-1 text-xs font-medium bg-stone-100 hover:bg-stone-200 rounded-md"
                        >
                          Message
                        </button>
                        {onVisitFriendHome && (
                          <button
                            onClick={() => {
                              onVisitFriendHome(otherUid, displayName);
                              onClose();
                            }}
                            className="px-2.5 py-1 text-xs font-medium bg-amber-100 text-amber-900 hover:bg-amber-200 rounded-md flex items-center gap-1"
                            title="Visit Friend's Home in Ernakulam"
                          >
                            <Home className="w-3 h-3" /> Visit Home
                          </button>
                        )}
                        {isOnline && (
                          <>
                            <button
                              onClick={() => {
                                onJoinFriend(otherUid);
                                onClose();
                              }}
                              className="px-2.5 py-1 text-xs font-medium bg-emerald-800 text-white hover:bg-emerald-900 rounded-md flex items-center gap-1"
                            >
                              <Navigation className="w-3 h-3" /> Join
                            </button>
                            {onInviteToLocation && (
                              <button
                                onClick={() => {
                                  onInviteToLocation(otherUid);
                                  setStatusMsg(`Invited ${displayName} to ${currentLocationName || 'your location'}!`);
                                }}
                                className="px-2.5 py-1 text-xs font-medium bg-amber-500 text-stone-950 hover:bg-amber-400 rounded-md font-bold"
                              >
                                Invite Play
                              </button>
                            )}
                            {onInvitePlay && (
                              <button
                                onClick={() => {
                                  onInvitePlay(otherUid, 'party_invite');
                                  setStatusMsg(`Invited ${displayName} to Party Place!`);
                                }}
                                className="px-2 py-1 text-xs font-medium bg-fuchsia-100 text-fuchsia-900 hover:bg-fuchsia-200 rounded-md flex items-center gap-1"
                              >
                                <Sparkles className="w-3 h-3" /> Party
                              </button>
                            )}
                            {onInviteRide && (hasActiveVehicle || onlineObj?.activeVehicle) && (
                              <button
                                onClick={() => {
                                  onInviteRide(otherUid);
                                  setStatusMsg(`Sent vehicle co-ride invite to ${displayName}!`);
                                }}
                                className="px-2 py-1 text-xs font-bold bg-sky-100 text-sky-900 hover:bg-sky-200 rounded-md"
                              >
                                Ride
                              </button>
                            )}
                          </>
                        )}
                        {onGiftFriend && (
                          <button
                            onClick={async () => {
                              try {
                                await onGiftFriend(otherUid, 'tea_chaya_10');
                                setStatusMsg(`Sent a warm Chaya gift (10c) to ${displayName}!`);
                              } catch (err) {
                                setStatusMsg(err instanceof Error ? err.message : 'Gift failed.');
                              }
                            }}
                            className="px-2 py-1 text-xs font-medium bg-rose-100 text-rose-900 hover:bg-rose-200 rounded-md flex items-center gap-1"
                            title="Send Tea Gift (10 Coins)"
                          >
                            <Gift className="w-3 h-3" /> Gift Tea (10c)
                          </button>
                        )}
                        <button
                          onClick={() => void onRemoveFriend(f.id)}
                          className="p-1.5 text-stone-400 hover:text-red-600"
                          title="Remove friend"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === 'requests' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-stone-600 mb-2">Incoming Requests</h3>
                {incomingRequests.length === 0 ? (
                  <p className="text-xs text-stone-500">No pending incoming friend requests.</p>
                ) : (
                  incomingRequests.map((f) => (
                    <div key={f.id} className="p-3 bg-white border border-stone-200 rounded-lg flex items-center justify-between">
                      <span className="text-sm font-semibold">{f.otherProfile?.username || getOtherUid(f)}</span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => void onRespondFriendRequest(f.id, true)}
                          className="px-3 py-1 bg-emerald-800 text-white text-xs font-semibold rounded-md flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Accept
                        </button>
                        <button
                          onClick={() => void onRespondFriendRequest(f.id, false)}
                          className="px-3 py-1 bg-stone-200 text-stone-800 text-xs font-semibold rounded-md"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              {outgoingRequests.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-stone-600 mb-2">Sent Requests ({outgoingRequests.length})</h3>
                  {outgoingRequests.map((f) => (
                    <div key={f.id} className="p-2.5 bg-white border border-stone-200 rounded-lg flex items-center justify-between text-xs">
                      <span>{f.otherProfile?.username || getOtherUid(f)}</span>
                      <span className="text-stone-500">Pending approval</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'nearby' && (
            <div className="space-y-2.5">
              {onToggleShowNearby && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-950 flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-emerald-700" />
                    Show me to nearby players
                  </span>
                  <input
                    type="checkbox"
                    checked={showNearby}
                    onChange={(e) => onToggleShowNearby(e.target.checked)}
                    className="w-4 h-4 accent-emerald-800 cursor-pointer"
                  />
                </div>
              )}
              {(() => {
                const visibleNearby = onlinePlayers
                  .filter((p) => p.showNearby !== false)
                  .map((p) => ({
                    player: p,
                    dist: playerPos ? Math.round(Math.hypot(p.x - playerPos.x, p.z - playerPos.z)) : null,
                  }))
                  .sort((a, b) => (a.dist ?? 9999) - (b.dist ?? 9999));

                if (visibleNearby.length === 0) {
                  return (
                    <p className="text-sm text-stone-500 py-6 text-center">
                      No other nearby players are currently visible in this world session. Invite a friend or open a second browser tab with another account to play live!
                    </p>
                  );
                }
                return visibleNearby.map(({ player: p, dist }) => {
                  const isBlocked = blockedUids.includes(p.uid);
                  const isMuted = mutedUids.includes(p.uid);
                  return (
                    <div key={p.uid} className="p-3 bg-white border border-stone-200 rounded-lg space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold">{p.username}</div>
                          <div className="text-[11px] text-stone-500">
                            Lv {p.level} · {p.locationName || p.district}
                            {dist !== null ? ` · ${dist}m away` : ''}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            onClick={async () => {
                              await onSendFriendRequest(p.uid);
                              setStatusMsg(`Friend request sent to ${p.username}.`);
                            }}
                            className="px-2.5 py-1 text-xs font-semibold bg-emerald-800 text-white rounded-md flex items-center gap-1"
                          >
                            <UserPlus className="w-3 h-3" /> Add
                          </button>
                          {onInvitePlay && (
                            <button
                              onClick={() => {
                                onInvitePlay(p.uid, 'play_invite');
                                setStatusMsg(`Invited ${p.username} to play together!`);
                              }}
                              className="px-2 py-1 text-xs bg-amber-400 text-stone-950 font-bold rounded-md"
                            >
                              Play
                            </button>
                          )}
                          {onInviteRide && (hasActiveVehicle || p.activeVehicle) && (
                            <button
                              onClick={() => {
                                onInviteRide(p.uid);
                                setStatusMsg(`Sent vehicle co-ride invite to ${p.username}!`);
                              }}
                              className="px-2 py-1 text-xs bg-sky-100 text-sky-900 font-bold rounded-md"
                            >
                              Ride
                            </button>
                          )}
                          <button
                            onClick={() => onInteractRequest(p.uid, 'hug')}
                            className="px-2 py-1 text-xs bg-amber-100 text-amber-900 rounded-md flex items-center gap-1"
                            title="Send friendly hug request"
                          >
                            <HeartHandshake className="w-3 h-3" /> Hug
                          </button>
                          <button
                            onClick={() => onToggleMute(p.uid)}
                            className={`p-1.5 rounded-md border ${isMuted ? 'bg-stone-800 text-white' : 'border-stone-200 text-stone-600'}`}
                            title={isMuted ? 'Unmute' : 'Mute'}
                          >
                            <VolumeX className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onToggleBlock(p.uid)}
                            className={`p-1.5 rounded-md border ${isBlocked ? 'bg-red-700 text-white' : 'border-stone-200 text-stone-600'}`}
                            title={isBlocked ? 'Unblock' : 'Block'}
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setReportingUid(p.uid)}
                            className="p-1.5 rounded-md border border-stone-200 text-stone-600 hover:text-red-700"
                            title="Report player"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}

          {tab === 'search' && (
            <div className="space-y-3">
              <form onSubmit={runSearch} className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search player username..."
                  className="flex-1 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="px-4 py-2 bg-emerald-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" /> Search
                </button>
              </form>
              <div className="space-y-2">
                {searchResults.map((r) => (
                  <div key={r.uid} className="p-3 bg-white border border-stone-200 rounded-lg flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold">{r.username}</div>
                      <div className="text-[11px] text-stone-500">Lv {r.level} · {r.title}</div>
                    </div>
                    <button
                      onClick={async () => {
                        await onSendFriendRequest(r.uid);
                        setStatusMsg(`Friend request sent to ${r.username}.`);
                      }}
                      className="px-3 py-1.5 bg-emerald-800 text-white text-xs font-semibold rounded-md flex items-center gap-1"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Send Request
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {reportingUid && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
              <div className="text-xs font-bold text-red-900">Report Player for Safety Review</div>
              <input
                type="text"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-white border border-red-200 rounded"
              />
              <div className="flex gap-2 justify-end">
                <button onClick={() => setReportingUid(null)} className="px-3 py-1 text-xs text-stone-600">Cancel</button>
                <button
                  onClick={async () => {
                    await onReportPlayer(reportingUid, reportReason);
                    setReportingUid(null);
                    setStatusMsg('Safety report submitted. Thank you for keeping MY KERALA safe.');
                  }}
                  className="px-3 py-1 bg-red-700 text-white text-xs font-semibold rounded"
                >
                  Submit Report
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
