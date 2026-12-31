import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Globe, HelpCircle, Users, Volume2, VolumeX, Share2, Bot } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import { CharacterAvatar } from '../components/CharacterAvatar.jsx';
import { SkribblLogo } from '../components/SkribblLogo.jsx';
import { SkribblAvatarCustomizer } from '../components/SkribblAvatarCustomizer.jsx';
import { PlayerStatsCard } from '../components/PlayerStatsCard.jsx';
import { AVATARS, SKRIBBL_COLORS } from '@shared/constants/gameConstants.js';
import { useDialog } from '../components/useDialog.js';
import { sounds } from '../services/soundEffects.js';
import gameNightArt from '../assets/game-night.svg';
import './HomePage.css';

export function HomePage() {
  const {
    name,
    avatarIndex,
    avatarColor,
    updateProfile,
    createRoom,
    createBotGame,
    joinRoom,
    publicRooms,
    fetchPublicRooms,
    connected,
    error,
    clearError,
    isMuted,
    toggleSound,
  } = useGame();

  const [inputName, setInputName] = useState(name);
  const [currentAvatarIdx, setCurrentAvatarIdx] = useState(avatarIndex);
  const [currentColor, setCurrentColor] = useState(avatarColor);
  const [joinCode, setJoinCode] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPublicModal, setShowPublicModal] = useState(false);
  const [turnDuration, setTurnDuration] = useState(45);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [isPublic, setIsPublic] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showCustomization, setShowCustomization] = useState(false);
  const [shareNotice, setShareNotice] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [requestError, setRequestError] = useState('');
  const requestInFlight = useRef(false);

  const beginAction = (action) => {
    if (requestInFlight.current || !connected) return false;
    requestInFlight.current = true;
    setPendingAction(action);
    setRequestError('');
    clearError();
    return true;
  };
  const finishAction = () => {
    requestInFlight.current = false;
    setPendingAction(null);
    setIsLoading(false);
  };

  const navigate = useNavigate();
  useDialog(showCreateModal, () => setShowCreateModal(false), 'create-room-dialog');
  useDialog(showPublicModal, () => setShowPublicModal(false), 'public-rooms-dialog');
  useDialog(showRulesModal, () => setShowRulesModal(false), 'game-rules-dialog');

  useEffect(() => {
    fetchPublicRooms();
  }, [connected]);

  // Global keyboard shortcuts (M to mute)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, textarea, select, [contenteditable], [role="dialog"]')) return;
      if (e.key === 'm' || e.key === 'M') {
        toggleSound();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleSound]);

  const handleRandomize = () => {
    sounds.playPop();
    const randomAvatarIdx = Math.floor(Math.random() * AVATARS.length);
    const randomColor = SKRIBBL_COLORS[Math.floor(Math.random() * SKRIBBL_COLORS.length)];

    setCurrentAvatarIdx(randomAvatarIdx);
    setCurrentColor(randomColor);
    updateProfile(inputName, randomAvatarIdx, randomColor);
  };

  const handleNameChange = (e) => {
    setInputName(e.target.value);
  };

  const handleNameBlur = () => {
    updateProfile(inputName.trim() || 'Player', currentAvatarIdx, currentColor);
  };

  const handleAvatarChange = (idx) => {
    setCurrentAvatarIdx(idx);
    updateProfile(inputName, idx, currentColor);
  };

  const handleColorChange = (col) => {
    setCurrentColor(col);
    updateProfile(inputName, currentAvatarIdx, col);
  };

  // Quick Play button (like skribbl.io green Play button)
  // Either joins first available public room or creates one!
  const handleQuickPlay = async () => {
    if (!beginAction('public')) return;
    try {
      // Start loading the game route while the room request travels to the server.
      import('./RoomPage.jsx').catch(() => {});
      setIsLoading(true);
      sounds.playPop();
      updateProfile(inputName.trim() || 'Player', currentAvatarIdx, currentColor);

      for (const targetRoom of publicRooms) {
        try {
          const res = await joinRoom(targetRoom.code, {requireLobby: true});
          if (res?.success) {
            navigate(`/room/${res.roomCode}`);
            return;
          }
        } catch (err) {
          if (!/Room (not found|is full|already started)/i.test(err.message)) throw err;
        }
      }

      // If no public rooms available, create one
      const res = await createRoom({
        turnDurationSec: 45,
        maxPlayers: 8,
        isPublic: true,
      });

      if (res?.success) {
        navigate(`/room/${res.roomCode}`);
      }
    } catch (err) {
      setRequestError(err?.message || 'Could not connect to the room. Please try again.');
    } finally {
      finishAction();
    }
  };

  const handlePlayVsBot = async () => {
    if (!beginAction('solo')) return;
    try {
      // Start loading the game route while the room request travels to the server.
      import('./RoomPage.jsx').catch(() => {});
      setIsLoading(true);
      sounds.playPop();
      updateProfile(inputName.trim() || 'Player', currentAvatarIdx, currentColor);

      const res = await createBotGame();
      if (res?.success) {
        navigate(`/room/${res.roomCode}`);
      }
    } catch (err) {
      setRequestError(err?.message || 'Could not start practice. Please try again.');
    } finally {
      finishAction();
    }
  };

  const handleCreateSubmit = async (e) => {
    e?.preventDefault();
    if (!beginAction('create')) return;
    try {
      // Start loading the game route while the room request travels to the server.
      import('./RoomPage.jsx').catch(() => {});
      setIsLoading(true);
      sounds.playPop();
      updateProfile(inputName.trim() || 'Host', currentAvatarIdx, currentColor);

      const res = await createRoom({
        turnDurationSec: Number(turnDuration),
        maxPlayers: Number(maxPlayers),
        isPublic,
      });

      if (res?.success) {
        setShowCreateModal(false);
        navigate(`/room/${res.roomCode}`);
      }
    } catch (err) {
      setRequestError(err?.message || 'Could not connect to the room. Please try again.');
    } finally {
      finishAction();
    }
  };

  const handleJoinSubmit = async (codeToJoin) => {
    const code = (codeToJoin || joinCode).trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code) || !beginAction('join')) return;

    try {
      // Start loading the game route while the room request travels to the server.
      import('./RoomPage.jsx').catch(() => {});
      setIsLoading(true);
      sounds.playPop();
      updateProfile(inputName.trim() || 'Player', currentAvatarIdx, currentColor);

      const res = await joinRoom(code);
      if (res?.success) {
        navigate(`/room/${res.roomCode}`);
      }
    } catch (err) {
      setRequestError(err?.message || 'Could not connect to the room. Please try again.');
    } finally {
      finishAction();
    }
  };

  return (
    <div className="home-page relative z-10 text-slate-800">
      <header className="home-toolbar" aria-label="Game controls">
        <SkribblLogo />
        <div className="home-toolbar-actions">
          <button type="button" onClick={() => setShowRulesModal(true)} className="home-tool" aria-label="How to Play">
            <HelpCircle size={18} aria-hidden="true" /><span>Rules</span>
          </button>
          <button type="button" onClick={toggleSound} className="home-tool home-sound" aria-label={isMuted ? 'Unmute sound' : 'Mute sound'} aria-pressed={!isMuted} title={isMuted ? 'Unmute sound (M)' : 'Mute sound (M)'}>
            {isMuted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
            <span className="home-sound-label">{isMuted ? 'Muted' : 'Sound on'}</span>
          </button>
        </div>
      </header>

      <main className="home-main" aria-labelledby="home-title">
        <section className="home-intro">
          <div className="home-hero-copy">
            <p className="home-eyebrow"><span aria-hidden="true">✦</span> YOUR GAME NIGHT STARTS HERE</p>
            <h1 id="home-title">Call it.<br />Stamp it.<br /><span>Make it Bingo.</span></h1>
            <p className="home-tagline">Five lines to win. Challenge your friends or warm up against BingoBot.</p>
            <p className="home-free-note">Free to play · No download needed</p>
          </div>
          <img className="home-hero-art" src={gameNightArt} alt="" width="460" height="324" decoding="async" />
          <ol className="home-steps" aria-label="Bingo in three steps">
            <li><span aria-hidden="true">1</span><div><strong>Call a number</strong><small>Take turns choosing from 1–25.</small></div></li>
            <li><span aria-hidden="true">2</span><div><strong>Stamp your card</strong><small>Tap a called number to mark it.</small></div></li>
            <li><span aria-hidden="true">3</span><div><strong>Complete five lines</strong><small>Rows, columns and diagonals count.</small></div></li>
          </ol>
        </section>

        <section className="home-play-panel" aria-label="Start playing">
          <div className="home-panel-heading"><h2>Let’s play.</h2><span className={connected ? 'home-connection is-ready' : 'home-connection'}><i aria-hidden="true" />{connected ? 'Connected' : 'Connecting'}</span></div>
          {(error || requestError) && <div role="alert" className="home-error"><p>{requestError || error}</p><button type="button" onClick={() => { clearError(); setRequestError(''); }}>Dismiss</button></div>}
          {!connected && <p className="home-connection-note" role="status">Connecting to the game server. Your first visit may take a little longer.</p>}
          <div className="home-profile-row">
            <div className="home-name-field">
              <label htmlFor="player-nickname">Your nickname</label>
              <input id="player-nickname" type="text" value={inputName} onChange={handleNameChange} onBlur={handleNameBlur} maxLength={16} autoComplete="nickname" enterKeyHint="done" placeholder="e.g. Bingo champ" />
            </div>
            <button type="button" className="home-character-button" aria-expanded={showCustomization} aria-controls="home-character-customization" aria-label={showCustomization ? 'Close character customization' : 'Customize your character'} onClick={() => setShowCustomization(v => !v)}>
              <CharacterAvatar id={AVATARS[currentAvatarIdx]?.id || 'cool'} color={currentColor} size={38} />
              <span>{showCustomization ? 'Done' : 'Edit'}</span>
            </button>
          </div>
          {showCustomization && <div id="home-character-customization" className="home-customizer"><SkribblAvatarCustomizer avatarIndex={currentAvatarIdx} avatarColor={currentColor} onChangeAvatar={handleAvatarChange} onChangeColor={handleColorChange} onRandomize={handleRandomize} /></div>}

          <button type="button" className="home-action home-action-primary" disabled={isLoading} onClick={() => { setIsPublic(false); setShowCreateModal(true); }}>
            <Users size={24} aria-hidden="true" /><span><strong>Create a room</strong><small>Invite friends with your room code</small></span><ArrowRight size={21} aria-hidden="true" />
          </button>
          <button type="button" className="home-action home-action-solo" onClick={handlePlayVsBot} disabled={isLoading || !connected} aria-busy={pendingAction === 'solo'}>
            <Bot size={24} aria-hidden="true" /><span><strong>{pendingAction === 'solo' ? 'Starting practice…' : 'Solo practice'}</strong><small>Play a round against BingoBot</small></span><ArrowRight size={21} aria-hidden="true" />
          </button>

          <form onSubmit={(event) => { event.preventDefault(); handleJoinSubmit(); }} className="home-join-form" aria-busy={pendingAction === 'join'}>
            <label htmlFor="join-room-code">Got a room code?</label>
            <div className="home-join-row">
              <input type="text" id="join-room-code" value={joinCode} onChange={(e) => setJoinCode(e.target.value.replace(/[^a-z0-9]/gi, '').toUpperCase())} autoCapitalize="characters" autoComplete="off" spellCheck={false} enterKeyHint="go" placeholder="ROOM CODE" maxLength={6} aria-describedby="room-code-hint" />
              <button type="submit" disabled={joinCode.trim().length !== 6 || isLoading || !connected}>{pendingAction === 'join' ? 'Joining…' : 'Join'}<ArrowRight size={18} aria-hidden="true" /></button>
            </div>
            <span id="room-code-hint" className="sr-only">Enter the six-character code shared by your friend.</span>
          </form>
          <div className="home-public-actions">
            <button type="button" onClick={handleQuickPlay} disabled={isLoading || !connected} aria-busy={pendingAction === 'public'}><Globe size={17} aria-hidden="true" />{pendingAction === 'public' ? 'Finding a room…' : 'Quick public game'}</button>
            <button type="button" onClick={() => { fetchPublicRooms(); setShowPublicModal(true); }} disabled={isLoading || !connected}>Browse rooms <span>({publicRooms.length})</span></button>
          </div>
          <p className="home-public-hint">Public play joins a waiting room or opens one for others.</p>
          <details className="home-stats"><summary>Your player stats</summary><p className="home-stats-note">Saved on this browser · Includes solo practice</p><PlayerStatsCard /></details>
        </section>

        {/* Rules Guide Modal */}
        {showRulesModal && (
          <div id="game-rules-dialog" role="dialog" aria-modal="true" aria-label="How to Play" tabIndex={-1} className="game-dialog home-rules-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="home-rules-card bg-gradient-to-b from-white via-white to-sky-50 border-4 border-[#0b2c4d] rounded-[32px] p-6 max-w-sm w-full text-[#072847] shadow-[0_12px_0_#072847,0_25px_40px_rgba(0,0,0,0.35)] space-y-4 relative">
              <div className="text-center">
                <div className="inline-block bg-yellow-100 text-yellow-900 font-black text-xs uppercase px-3 py-1 rounded-full border border-yellow-300 mb-1">
                  📖 QUICK RULEBOOK
                </div>
                <h3 className="text-2xl font-black text-[#072847]">How to play TryBingo</h3>
              </div>

              <div className="space-y-3 text-xs font-bold text-slate-700">
                <div className="flex items-start space-x-3 bg-blue-50 p-3 rounded-2xl border border-blue-200">
                  <span className="text-2xl">🎯</span>
                  <div>
                    <span className="font-black text-[#0b2c4d] block">1. 5×5 Card Setup</span>
                    Your card has every number from 1 to 25, shuffled into a 5×5 grid.
                  </div>
                </div>

                <div className="flex items-start space-x-3 bg-amber-50 p-3 rounded-2xl border border-amber-200">
                  <span className="text-2xl">🗣️</span>
                  <div>
                    <span className="font-black text-amber-950 block">2. Call &amp; Stamp Numbers</span>
                    On your turn, tap an uncalled number to call and stamp it. After another player calls, tap the highlighted number to stamp it <span className="text-rose-600 font-black">✕</span>. You can stamp missed calls later.
                  </div>
                </div>

                <div className="flex items-start space-x-3 bg-emerald-50 p-3 rounded-2xl border border-emerald-200">
                  <span className="text-2xl">🏆</span>
                  <div>
                    <span className="font-black text-emerald-950 block">3. Race to 5 Lines</span>
                    Complete any five full rows, columns or diagonals to win. The game checks your stamped lines automatically.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  sounds.playPop();
                  setShowRulesModal(false);
                }}
                className="w-full skribbl-btn-green py-3 rounded-2xl text-sm font-black cursor-pointer"
              >
                Got It! Let's Play 🎮
              </button>
            </div>
          </div>
        )}

      </main>
      <footer className="home-footer">
        <button type="button" onClick={async () => {
          const shareData = { title: 'TryBingo — Bingo with friends', text: 'Play 5×5 Bingo online with friends. No download needed.', url: window.location.origin };
          try { if (navigator.share) await navigator.share(shareData); else { await navigator.clipboard.writeText(window.location.origin); setShareNotice('Game link copied!'); } }
          catch (shareError) { if (shareError.name !== 'AbortError') setShareNotice(`Share this link: ${window.location.origin}`); }
        }}><Share2 size={16} aria-hidden="true" />Share game</button>
        <nav aria-label="Legal"><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav>
        {shareNotice && <p role="status" className="home-share-notice">{shareNotice}</p>}
      </footer>


      {/* CREATE ROOM MODAL */}
      {showCreateModal && (
        <div id="create-room-dialog" role="dialog" aria-modal="true" aria-label="Create room" tabIndex={-1} className="game-dialog fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-pop">
          <div className="bg-gradient-to-b from-white via-white to-sky-50/50 border-4 border-[#0b2c4d] rounded-[32px] p-6 max-w-sm w-full text-[#072847] shadow-[0_12px_0_#072847,0_25px_40px_rgba(0,0,0,0.35)] space-y-4">
            <h2 className="text-2xl font-black text-center text-[#072847]">
              {isPublic ? 'Create public room' : 'Create private room'}
            </h2>

            <form onSubmit={handleCreateSubmit} className="space-y-4" aria-busy={pendingAction === 'create'}>
              {(requestError || error) && <p role="alert" className="home-error">{requestError || error}</p>}
              <div>
                <label className="block text-xs font-black uppercase text-slate-500 mb-1">
                  Turn Timer: <span className="text-[#0369a1] font-black">{turnDuration} seconds</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[30, 45, 60].map((sec) => (
                    <button
                      key={sec}
                      aria-pressed={turnDuration === sec}
                      type="button"
                      onClick={() => setTurnDuration(sec)}
                      className={`min-h-11 py-2 rounded-xl text-xs font-black border-2 transition-all cursor-pointer ${
                        turnDuration === sec
                          ? 'bg-[#0369a1] text-white border-[#0369a1] shadow-[0_3px_0_#072847] -translate-y-0.5'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-slate-500 mb-1">
                  Max Players: <span className="text-[#0369a1] font-black">{maxPlayers}</span>
                </label>
                <input
                  type="range"
                  min="2"
                  max="16"
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(e.target.value)}
                  aria-label="Maximum players" className="w-full min-h-11 accent-[#0284c7] cursor-pointer"
                />
              </div>

              <label className="flex items-center justify-between bg-white p-3 rounded-xl border-2 border-slate-200 cursor-pointer">
                <span className="font-black text-xs text-[#072847]">Public Room</span>
                <input
                  type="checkbox" aria-label="Public room"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="w-5 h-5 accent-[#22c55e] rounded cursor-pointer"
                />
              </label>

              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black py-3 rounded-xl text-xs border-2 border-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading || !connected}
                  className="flex-1 skribbl-btn-green py-3 rounded-xl text-sm font-black cursor-pointer shadow-md"
                >
                  {pendingAction === 'create' ? 'Creating…' : 'Create room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PUBLIC ROOMS MODAL */}
      {showPublicModal && (
        <div id="public-rooms-dialog" role="dialog" aria-modal="true" aria-label="Public rooms" tabIndex={-1} className="game-dialog fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-pop">
          <div className="bg-gradient-to-b from-white via-white to-sky-50/50 border-4 border-[#0b2c4d] rounded-[32px] p-6 max-w-sm w-full text-[#072847] shadow-[0_12px_0_#072847,0_25px_40px_rgba(0,0,0,0.35)] space-y-3.5">
            <div className="flex items-center justify-between border-b-2 border-slate-200 pb-2.5">
              <span className="font-black text-xl text-[#072847]">Public Rooms</span>
              <button
                onClick={fetchPublicRooms}
                disabled={!connected || isLoading}
                className="text-xs bg-white hover:bg-slate-100 border-2 border-slate-200 px-3 py-1 rounded-xl font-black text-[#0369a1] cursor-pointer shadow-sm"
              >
                Refresh
              </button>
            </div>

            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
              {publicRooms.length === 0 ? (
                <div className="text-center py-10 text-slate-600 text-xs italic font-semibold">
                  No public rooms waiting yet. Start a public game, or invite friends to your own room.
                </div>
              ) : (
                publicRooms.map((room) => (
                  <div
                    key={room.code}
                    className="flex items-center justify-between p-3 rounded-2xl bg-white border-2 border-slate-200 shadow-sm"
                  >
                    <div>
                      <div className="font-mono font-black text-[#0369a1] text-base">{room.code}</div>
                      <div className="text-[10px] text-slate-500 font-bold">
                        {room.playerCount} / {room.maxPlayers} Players
                      </div>
                    </div>
                    <button
                      disabled={isLoading || !connected}
                      onClick={() => {
                        setShowPublicModal(false);
                        handleJoinSubmit(room.code);
                      }}
                      className="skribbl-btn-green px-3 py-1.5 rounded-xl text-xs"
                    >
                      Join
                    </button>
                  </div>
                ))
              )}
            </div>

            <button
              onClick={() => setShowPublicModal(false)}
              className="w-full bg-slate-200 font-bold py-2 rounded-xl text-xs"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
