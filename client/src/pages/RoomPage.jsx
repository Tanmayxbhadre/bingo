import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Play, Copy, Check, Share2, Crown, Home, Palette, Pencil, Bot, ArrowLeft, Grid3X3, Eye, Users, MessageCircle, Hourglass, Zap, Hand, Star } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import { SkribblHeader } from '../components/SkribblHeader.jsx';
import { SkribblBingoCard } from '../components/SkribblBingoCard.jsx';
import { SkribblPlayerList } from '../components/SkribblPlayerList.jsx';
import { SkribblChat } from '../components/SkribblChat.jsx';
import { WinnerModal } from '../components/WinnerModal.jsx';
import { EmojiReactionTray } from '../components/EmojiReactionTray.jsx';
import { CustomizeProfileModal } from '../components/CustomizeProfileModal.jsx';
import { CharacterAvatar } from '../components/CharacterAvatar.jsx';
import { ROOM_STATUS } from '@shared/constants/gameConstants.js';
import { sounds } from '../services/soundEffects.js';
import { poki } from '../services/pokiService.js';
import { useCardBounce } from './useCardBounce.js';
import './room-layout.css';

export function RoomPage() {
  const { roomCode } = useParams();
  const navigate = useNavigate();
  const {
    roomState,
    joinRoom,
    leaveRoom,
    startGame,
    addBot,
    callNumber,
    markNumber,
    sendChatMessage,
    sendReaction,
    stats,
    connected,
    sessionToken,
    error,
  } = useGame();

  const readyPlayers = roomState?.players?.filter(p => p.isOnline && !p.isSpectator).length || 0;
  const [copied, setCopied] = useState(false);
  const [shareNotice, setShareNotice] = useState('');
  const [isStarting, setIsStarting] = useState(false);
  const [isAddingBot, setIsAddingBot] = useState(false);
  const [joinFailed, setJoinFailed] = useState(false);
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);
  const [mobileTab, setMobileTab] = useState('card');
  const [desktop, setDesktop] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []); // 'card' | 'players' | 'chat'
  useCardBounce(Boolean(roomState && !desktop && mobileTab === 'card' &&
    roomState.status === ROOM_STATUS.PLAYING && !roomState.isSpectator && !roomState.winner));
  const hasPromptedCustomizeRef = useRef(false);
  const copiedTimeoutRef = useRef(null);
  const readMessagesRef = useRef(new Set());
  const chatRoomRef = useRef(null);
  const [unreadChat, setUnreadChat] = useState(0);
  const cardViewButtonRef = useRef(null);

  useEffect(() => () => clearTimeout(copiedTimeoutRef.current), []);

  // Count new player messages, not the system's game-event history. Opening
  // chat marks those messages read; a full buffer does not break the badge.
  useEffect(() => {
    const messages = roomState?.chatMessages || [];
    const currentRoom = roomState?.roomCode;
    if (chatRoomRef.current !== currentRoom || desktop || mobileTab === 'chat') {
      chatRoomRef.current = currentRoom;
      readMessagesRef.current = new Set(messages.map(message => message.id));
      setUnreadChat(0);
      return;
    }
    setUnreadChat(messages.filter(message => !message.isSystem && !readMessagesRef.current.has(message.id)).length);
  }, [roomState?.chatMessages, roomState?.roomCode, desktop, mobileTab]);

  useEffect(() => {
    if (roomState?.status !== ROOM_STATUS.PLAYING) return;
    setMobileTab('card');
    // Starting from a scrolled lobby must not leave the first card rows above
    // the viewport. This runs only on round/status transitions, never calls.
    const frame = requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    return () => cancelAnimationFrame(frame);
  }, [roomState?.roundId, roomState?.status]);

  const returnToCard = () => {
    setMobileTab('card');
    cardViewButtonRef.current?.focus();
  };

  useEffect(() => {
    let active = true;
    if (roomCode && connected && !joinFailed) {
      if (!roomState || roomState.roomCode !== roomCode.toUpperCase()) {
        joinRoom(roomCode, {routeRecovery: true}).then(result => {
          // A deliberately left room must never be rejoined by route recovery.
          // If that route is still displayed, recover to Home instead of waiting.
          if (active && result?.cancelled) navigate('/', { replace: true });
        }).catch(() => {
          if (active) setJoinFailed(true);
        });
      }
    }
    return () => { active = false; };
  }, [roomCode, roomState?.roomCode, connected, joinFailed, navigate]);

  useEffect(() => {
    if (!roomState && !roomCode) {
      navigate('/', { replace: true });
    }
  }, [roomState, roomCode, navigate]);

  // If player joined directly via link with default name, auto-prompt them to customize
  useEffect(() => {
    if (roomState && roomState.status === ROOM_STATUS.LOBBY) {
      const me = roomState.players?.find((p) => p.sessionToken === sessionToken);
      if (me && me.name === 'Player' && !hasPromptedCustomizeRef.current) {
        hasPromptedCustomizeRef.current = true;
        setShowCustomizeModal(true);
      }
    }
  }, [roomState, sessionToken]);

  // Synchronize Poki SDK gameplay lifecycle
  useEffect(() => {
    if (roomState?.status === ROOM_STATUS.PLAYING) {
      poki.gameplayStart();
    } else {
      poki.gameplayStop();
    }
  }, [roomState?.status]);

  useEffect(() => {
    return () => {
      poki.gameplayStop();
    };
  }, []);

  const handleCopyLink = async () => {
    sounds.playPop();
    const url = `${window.location.origin}/room/${roomCode || roomState?.roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareNotice('');
      setCopied(true);
      clearTimeout(copiedTimeoutRef.current);
      copiedTimeoutRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setShareNotice(`Copy unavailable. Share this invite: ${url}`);
    }
  };

  const handleShare = async () => {
    sounds.playPop();
    const currentCode = roomCode || roomState?.roomCode;
    const url = `${window.location.origin}/room/${currentCode}`;
    const shareData = {
      title: `TryBingo - Join Room #${currentCode}`,
      text: `🎮 Join my live 5x5 Bingo room #${currentCode} on TryBingo! Tap to play:`,
      url,
    };

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }

    await handleCopyLink();
  };

  const handleWhatsAppShare = () => {
    sounds.playPop();
    const currentCode = roomCode || roomState?.roomCode;
    const url = `${window.location.origin}/room/${currentCode}`;
    const text = `🎮 Join my live 5x5 Bingo room *#${currentCode}* on TryBingo! Tap to play with me: ${url}`;
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleStartGame = async () => {
    try {
      setIsStarting(true);
      sounds.playPop();
      await startGame();
    } catch (e) {
    } finally {
      setIsStarting(false);
    }
  };

  const handleAddBot = async () => {
    try {
      setIsAddingBot(true);
      sounds.playPop();
      await addBot();
    } catch (e) {
      console.error('Failed to add bot:', e);
    } finally {
      setIsAddingBot(false);
    }
  };

  if (!roomState) {
    return (
      <main className="room-joining min-h-screen flex flex-col items-center justify-center p-4 text-white">
        <div className="text-center space-y-3.5 bg-white rounded-3xl border-4 border-[#0b2c4d] shadow-[0_8px_0_#08233d] p-7 sm:p-8 text-[#0b2c4d] max-w-sm w-full animate-pop">
          <div className="text-5xl animate-bounce"><Grid3X3 size={40} className="mx-auto" aria-hidden="true" /></div>
          <h1 className="text-2xl font-black">
            {error || joinFailed ? 'Unable to join this room' : `Joining Room ${roomCode}...`}
          </h1>
          <p className="text-slate-500 font-bold text-xs">
            {!connected
              ? 'Connecting to the game server. The first connection can take about 30 seconds.'
              : error
              ? 'Could not connect to this room.'
              : 'Getting your 1–25 card ready!'}
          </p>
          {error && (
            <div className="bg-rose-50 text-rose-700 font-black text-xs p-2.5 rounded-xl border border-rose-200">
              {error}
            </div>
          )}
          {(error || joinFailed) && connected && (
            <button type="button" onClick={() => setJoinFailed(false)} className="room-retry-button">
              Try joining again
            </button>
          )}
          <button
            onClick={() => {
              sounds.playPop();
              leaveRoom();
              navigate('/', { replace: true });
            }}
            className="w-full skribbl-btn-blue py-2.5 rounded-2xl text-sm flex items-center justify-center space-x-1.5 cursor-pointer mt-2"
          >
            <Home className="w-4 h-4" />
            <span>Return to Home</span>
          </button>
        </div>
      </main>
    );
  }

  const isLobby = roomState.status === ROOM_STATUS.LOBBY;
  const isGameOver = roomState.status === ROOM_STATUS.GAME_OVER || Boolean(roomState.winner);
  const isMyTurn = !isGameOver && roomState.isMyTurn;
  const turnPlayerName = roomState.turnPlayerName || 'Opponent';
  const callerName = roomState.players?.find(p => p.sessionToken === roomState.currentCallerSessionToken)?.name || 'A player';
  const currentCalled = !isGameOver ? roomState.currentCalledNumber : null;
  const needsCurrentMark = roomState.myCard?.some(cell => cell.number === currentCalled && !cell.marked);
  const watchCalled = roomState.calledNumbers.at(-1);
  const me = roomState.players?.find((p) => p.sessionToken === sessionToken);
  const opponents = roomState.players?.filter((p) => p.sessionToken !== sessionToken && !p.isSpectator) || [];

  return (
    <div className="room-page min-h-[100dvh] flex flex-col justify-between">
      {/* skribbl.io Top Bar Header */}
      <SkribblHeader />

      <main className="room-main flex-1 max-w-7xl mx-auto w-full p-2 sm:p-4">
        {(!connected || error) && <div role="status" className="bg-amber-50 text-amber-900 p-2 rounded-xl text-center text-sm mb-3">{!connected ? "Reconnecting… your game is saved for 45 seconds." : error}</div>}
        {isLobby ? (
          /* ==================== SKRIBBL LOBBY VIEW ==================== */
          <div className="bingo-lobby room-lobby-layout max-w-2xl mx-auto space-y-4 animate-pop my-auto pt-6">
            <div className="lobby-panel lobby-invite bg-gradient-to-b from-white via-white to-sky-50/50 rounded-[32px] border-4 border-[#0b2c4d] shadow-[0_10px_0_#072847,0_20px_35px_rgba(7,43,77,0.3)] p-4 sm:p-8 text-center text-[#0b2c4d]">
              <div className="inline-block bg-sky-100 text-[#0369a1] font-black text-xs uppercase px-3 py-1 rounded-full border border-sky-300 mb-2">
                ROOM LOBBY
              </div>
              <h1 className="text-2xl sm:text-4xl font-black mt-1 mb-3 text-[#072847]">
                {readyPlayers >= 2 ? 'Ready for a round?' : 'Invite your friends'}
              </h1>

              <p className="lobby-next-step">{roomState.isHost ? 'Share the code, or add a bot to start playing.' : 'You’re in! The host will start your round.'}</p>

              {/* Big Room Code Box */}
              <div
                className="lobby-code inline-flex items-center space-x-3 bg-white border-3 border-[#0b2c4d] px-3 sm:px-6 py-2.5 rounded-2xl mb-4 shadow-[inset_0_2px_4px_rgba(0,0,0,0.06),0_3px_0_#072847] cursor-pointer hover:border-[#0084ff] transition-colors relative"
                aria-label="Room invitation code"
              >
                <span className="text-xs font-black uppercase text-slate-500">Room Code:</span>
                <span className="font-mono text-2xl sm:text-3xl font-black text-[#0369a1] tracking-wider">
                  {roomState.roomCode}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCopyLink();
                  }}
                  className="bg-yellow-400 hover:bg-yellow-300 min-h-11 min-w-11 grid place-items-center p-2 rounded-xl border-2 border-[#0b2c4d] transition-all active:scale-95 shadow-sm cursor-pointer"
                  aria-label="Copy invite link" title="Copy Link"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-800" /> : <Copy className="w-4 h-4 text-[#072847]" />}
                </button>
                {copied && (
                  <span className="absolute -top-3 right-2 bg-emerald-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-md animate-bounce">
                    Copied!
                  </span>
                )}
              </div>

              {shareNotice && <p role="status" className="break-all select-text text-sm bg-amber-50 text-amber-950 p-2 rounded-xl mb-3">{shareNotice}</p>}

              {/* Share & Invite Action Bar */}
              <div className="flex flex-wrap items-center justify-center gap-2 mb-2">
                <button
                  type="button"
                  onClick={handleShare}
                  className="skribbl-btn-blue min-h-11 px-3.5 py-2 rounded-xl text-xs flex items-center space-x-1.5 cursor-pointer shadow-sm"
                  title="Share room invitation"
                >
                  <Share2 className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>{copied ? 'Copied Link! 📋' : 'Share Link'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  className="bg-[#25D366] hover:bg-[#20bd5a] text-[#064e3b] min-h-11 px-3.5 py-2 rounded-xl text-xs font-black flex items-center space-x-1.5 cursor-pointer border-2 border-[#128C7E] shadow-[0_2.5px_0_#075e54] active:translate-y-0.5 transition-all"
                  title="Invite friends on WhatsApp"
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  <span>WhatsApp</span>
                </button>

                <span className="bg-slate-100 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">
                  Timer: <span className="text-[#0369a1] font-black">{roomState.turnDurationSec}s</span>
                </span>
              </div>
            </div>

            {/* Players in Lobby Grid */}
            <div className="lobby-panel lobby-players bg-gradient-to-b from-white via-white to-sky-50/50 rounded-[32px] border-4 border-[#0b2c4d] shadow-[0_10px_0_#072847,0_20px_35px_rgba(7,43,77,0.3)] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-slate-200 mb-4 px-1">
                <span className="font-black text-sm text-[#072847] tracking-wide flex items-center space-x-1.5">
                  <span><Users aria-hidden="true" size={16} className="inline" /> Players</span>
                  <span className="bg-sky-100 text-[#0369a1] text-xs px-2 py-0.5 rounded-full border border-sky-300">
                    {roomState.playerCount}/{roomState.maxPlayers || 8}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    sounds.playPop();
                    setShowCustomizeModal(true);
                  }}
                  className="skribbl-btn-yellow text-xs px-3.5 py-1.5 rounded-xl flex items-center space-x-1 cursor-pointer"
                  title="Customize your character & name"
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>Customize <span className="hidden sm:inline">Character</span> ✏️</span>
                </button>
              </div>

              <div className="lobby-roster grid grid-cols-2 sm:grid-cols-4 gap-3">
                {roomState.players.map((p) => {
                  const isMe = p.sessionToken === sessionToken;
                  return (
                    <div
                      key={p.sessionToken}
                      role={isMe ? 'button' : undefined}
                      tabIndex={isMe ? 0 : undefined}
                      aria-label={isMe ? `Customize ${p.name}, your player profile` : undefined}
                      onKeyDown={isMe ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); sounds.playPop(); setShowCustomizeModal(true); } } : undefined}
                      onClick={isMe ? () => { sounds.playPop(); setShowCustomizeModal(true); } : undefined}
                      className={`lobby-player flex flex-col items-center p-3 rounded-2xl border-3 transition-all ${
                        isMe
                          ? 'bg-blue-50 border-blue-400 shadow-sm cursor-pointer hover:scale-105 hover:border-[#0084ff]'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                      title={isMe ? 'Click to customize character & name!' : undefined}
                    >
                      <div className="mb-1 flex-shrink-0">
                        <CharacterAvatar id={p.avatar} color={p.color || '#55b338'} size={48} />
                      </div>
                      <span className="font-extrabold text-xs text-[#0b2c4d] truncate max-w-full">
                        {p.name}
                      </span>
                      <div className="flex items-center space-x-1 mt-0.5">
                        {p.isBot && (
                          <span className="bg-purple-600 text-white text-[9px] font-black px-1.5 py-0.2 rounded border border-purple-800 flex items-center space-x-0.5">
                            <Bot className="w-2.5 h-2.5 text-yellow-300" />
                            <span>BOT</span>
                          </span>
                        )}
                        {p.isHost && (
                          <span className="bg-yellow-400 text-yellow-950 text-[9px] font-black px-1.5 py-0.2 rounded border border-yellow-600 flex items-center space-x-0.5">
                            <Crown className="w-2.5 h-2.5 fill-yellow-950" />
                            <span>HOST</span>
                          </span>
                        )}
                        {isMe && (
                          <span className="bg-[#0369a1] text-white text-[9px] font-black px-1.5 py-0.2 rounded flex items-center space-x-0.5">
                            <Pencil className="w-2 h-2" />
                            <span>YOU (EDIT)</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Start Game Action */}
            <div className="lobby-actions flex flex-wrap items-center justify-center gap-3 pt-2">
              {roomState.isHost ? (
                <>
                  <button
                    onClick={handleStartGame}
                    disabled={isStarting || !connected || readyPlayers < 2}
                    className="room-start skribbl-btn-green min-h-12 py-3.5 px-8 rounded-2xl text-xl inline-flex items-center space-x-2 tracking-wide cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-white" />
                    <span>{isStarting ? 'Starting...' : readyPlayers < 2 ? 'Need 2 players' : 'Start game'}</span>
                  </button>

                  {roomState.playerCount < (roomState.maxPlayers || 8) && (
                    <button
                      onClick={handleAddBot}
                      disabled={isAddingBot || !connected}
                      className="room-add-bot bg-purple-600 hover:bg-purple-700 text-white font-black py-3 px-6 rounded-2xl text-base inline-flex items-center space-x-2 border-3 border-[#0b2c4d] shadow-[0_5px_0_#072847] active:translate-y-1 active:shadow-[0_1px_0_#072847] cursor-pointer transition-all"
                      title="Add an AI bot to fill an empty player slot"
                    >
                      <Bot className="w-5 h-5 text-yellow-300" />
                      <span>{isAddingBot ? 'Adding Bot...' : 'Add bot'}</span>
                    </button>
                  )}
                </>
              ) : (
                <div className="bg-[#072b4d] text-white font-extrabold text-sm py-3 px-6 rounded-2xl border-2 border-white/20 inline-block animate-pulse">
                  <Hourglass className="inline" size={15} aria-hidden="true" /> Waiting for the room host to start the game...
                </div>
              )}
            </div>

            {/* Quick Lobby Reactions */}
            <div className="lobby-reactions pt-2">
              <EmojiReactionTray />
            </div>
          </div>
        ) : (
          /* ==================== SKRIBBL 3-COLUMN GAMEPLAY VIEW ==================== */
          <div className="room-gameplay flex flex-col pt-1">
            <h1 className="sr-only">{isGameOver ? "Bingo results" : "Bingo game"} — Room {roomState.roomCode}</h1>
            {/* Mobile Tab Segmented Controller */}
            <div className="mobile-views flex lg:hidden items-center justify-center mb-2 px-2">
              <div
                className="inline-flex bg-[#072b4d] p-1 rounded-2xl border-2 border-white/20 shadow-md"
                role="group"
                aria-label="Room view switcher"
              >
                <button
                  type="button"
                  ref={cardViewButtonRef}
                  aria-controls="room-card-view"
                  aria-pressed={mobileTab === 'card'} onClick={() => setMobileTab('card')}
                  className={`min-h-11 px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
                    mobileTab === 'card'
                      ? 'bg-gradient-to-b from-yellow-300 to-amber-400 text-yellow-950 shadow-[0_2px_0_#92400e] border border-amber-600'
                      : 'text-white hover:bg-white/10'
                  }`}
                >
                  {roomState.isSpectator ? <> <Eye size={16} aria-hidden="true" className="inline" /> Watch</> : <><Grid3X3 size={16} aria-hidden="true" className="inline" /> Card</>}
                </button>
                <button
                  type="button"
                  aria-controls="room-players-view"
                  aria-pressed={mobileTab === 'players'} onClick={() => setMobileTab('players')}
                  className={`min-h-11 px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center space-x-1 ${
                    mobileTab === 'players'
                      ? 'bg-gradient-to-b from-yellow-300 to-amber-400 text-yellow-950 shadow-[0_2px_0_#92400e] border border-amber-600'
                      : 'text-white hover:bg-white/10'
                  }`}
                >
                  <span><Users aria-hidden="true" size={16} className="inline" /> Players</span>
                  <span className="text-[10px] bg-black/20 px-1.5 py-0.2 rounded-full font-black">
                    {roomState.playerCount}
                  </span>
                </button>
                <button
                  type="button"
                  aria-controls="room-chat-view"
                  aria-pressed={mobileTab === 'chat'} onClick={() => setMobileTab('chat')}
                  className={`min-h-11 px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center space-x-1 ${
                    mobileTab === 'chat'
                      ? 'bg-gradient-to-b from-yellow-300 to-amber-400 text-yellow-950 shadow-[0_2px_0_#92400e] border border-amber-600'
                      : 'text-white hover:bg-white/10'
                  }`}
                >
                  <span><MessageCircle aria-hidden="true" size={16} className="inline" /> Chat</span>
                  {unreadChat > 0 && (
                    <span className="room-unread-badge" aria-label={`${unreadChat} unread messages`}>{unreadChat > 9 ? '9+' : unreadChat}</span>
                  )}
                </button>
              </div>
            </div>

            {!desktop && mobileTab !== 'card' && (
              <div className="room-panel-return">
                <button type="button" onClick={returnToCard}><ArrowLeft size={18} aria-hidden="true" /> {roomState.isSpectator ? 'Back to watch' : 'Back to card'}</button>
                <span role="status">{!connected ? 'Reconnecting…' : isGameOver ? 'Round complete' : roomState.isSpectator ? 'Watching this round' : isMyTurn ? 'Your turn to call' : currentCalled ? `Last call: ${currentCalled}` : `${turnPlayerName}’s turn`}</span>
              </div>
            )}
            <div className="room-columns flex flex-col lg:flex-row gap-4 items-start justify-center relative z-10">
              {/* Left Column: skribbl Player Table */}
              <div id="room-players-view" className={`room-players-panel w-full lg:w-72 flex-shrink-0 ${mobileTab === 'players' ? 'block' : 'hidden lg:block'}`}>
                {(desktop || mobileTab === "players") && <SkribblPlayerList players={roomState.players} status={roomState.status} winnerSessionToken={roomState.winner?.sessionToken} turnPlayerSessionToken={roomState.turnPlayerSessionToken} sessionToken={sessionToken} winStreak={stats.winStreak} />}
              </div>

              {/* Middle Column: Central Game Board & Action Banner */}
              <div id="room-card-view" className={`game-center flex-1 w-full max-w-lg flex flex-col items-center space-y-3 ${mobileTab === 'card' ? 'flex' : 'hidden lg:flex'}`}>
                {/* Turn Callout Banner */}
                <div hidden={roomState.isSpectator} className={`room-turn-guidance w-full text-center ${!isGameOver && !roomState.isSpectator && roomState.status !== ROOM_STATUS.PAUSED && roomState.calledNumbers.length < 25 && roomState.turnPlayerSessionToken && (isMyTurn || !currentCalled) ? 'room-turn-guidance--repeat' : ''}`}>
                  {isGameOver ? (
                    <div className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-yellow-950 border-3 border-[#072847] shadow-[0_4px_0_#072847] py-2.5 px-4 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center space-x-2">
                      <span>🏆</span>
                      <span>
                        {roomState.winner
                          ? `MATCH COMPLETED: ${roomState.winner.name} completed 5 lines and won!`
                          : 'MATCH FINISHED!'}
                      </span>
                      <span>🎉</span>
                    </div>
                  ) : roomState.isSpectator ? (
                    <div className="bg-white/95 text-[#072847] rounded-2xl p-3 text-sm font-bold">Spectating this round. You'll get a card next round.</div>
                  ) : roomState.status === ROOM_STATUS.PAUSED ? (
                    <div className="bg-white/95 text-[#072847] rounded-2xl p-3 text-sm font-bold">Match paused.</div>
                  ) : roomState.calledNumbers.length === 25 ? (
                    <div className="bg-amber-200 text-amber-950 rounded-2xl p-3 text-sm font-bold">All numbers called! Mark any remaining numbers on your card to finish.</div>
                  ) : !roomState.turnPlayerSessionToken ? (
                    <div className="bg-white/95 text-[#072847] rounded-2xl p-3 text-sm font-bold">Waiting for players to reconnect.</div>
                  ) : isMyTurn ? (
                    <div className="bg-gradient-to-r from-emerald-700 via-green-800 to-emerald-700 text-white border-3 border-[#072847] shadow-[0_4px_0_#072847,0_8px_16px_rgba(34,197,94,0.3)] py-2.5 px-4 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center space-x-2 animate-pulse">
                      <Zap size={16} aria-hidden="true" />
                      <span>Your turn! Tap an uncalled number.</span>
                    </div>
                  ) : currentCalled ? (
                    <div className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-yellow-950 border-3 border-[#072847] shadow-[0_4px_0_#072847] py-2.5 px-4 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center space-x-2 animate-pulse">
                      <Hand size={16} aria-hidden="true" />
                      <span>{callerName} called {currentCalled}. {needsCurrentMark ? 'Tap the gold cell to mark it.' : 'Waiting for the next call.'}</span>
                    </div>
                  ) : (
                    <div className="bg-white/95 text-[#072847] border-3 border-[#072847] shadow-[0_4px_0_#072847] py-2.5 px-4 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center space-x-2">
                      <span><Hourglass className="inline" size={15} aria-hidden="true" /></span>
                      <span>Waiting for {turnPlayerName} to choose a number...</span>
                    </div>
                  )}
                </div>

                {/* 5x5 skribbl Bingo Card */}
                <div className="game-board-block w-full">
                {roomState.isSpectator ? (
                  <section className="room-watch" aria-label={isGameOver ? 'Round complete' : 'Watch this round'}>
                    <h2>{isGameOver ? 'Round complete' : 'Watch this round'}</h2>
                    <p>You’ll get your own card when the host starts the next round.</p>
                    <div className="room-watch__call" aria-live="polite"><span>{isGameOver ? 'Final call' : 'Latest call'}</span><strong>{watchCalled ?? '—'}</strong><span>{watchCalled != null ? `${roomState.calledNumbers.length} numbers called` : isGameOver ? 'No numbers called' : 'Waiting for the first call'}</span></div>
                    <h3>{isGameOver ? 'Final standings' : 'Current standings'}</h3>
                    <ol>{[...roomState.players].filter(player => !player.isSpectator).sort((a, b) => (b.completedCount || 0) - (a.completedCount || 0)).map(player => <li key={player.sessionToken}><span>{player.name}{!isGameOver && player.sessionToken === roomState.turnPlayerSessionToken ? ' · Calling' : ''}</span><strong>{player.completedCount || 0} {(player.completedCount || 0) === 1 ? 'line' : 'lines'}</strong></li>)}</ol>
                    <small>Five completed lines wins. You can chat and react while you watch.</small>
                  </section>
                ) : <SkribblBingoCard
                  key={roomState.roundId || roomState.roomCode}
                  visible={desktop || mobileTab === 'card'}
                  status={roomState.status}
                  isSpectator={roomState.isSpectator}
                  hasWinner={Boolean(roomState.winner)}
                  connected={connected}
                  callNumber={callNumber}
                  markNumber={markNumber}
                  card={roomState.myCard}
                  isMyTurn={isMyTurn}
                  currentCalledNumber={currentCalled}
                  calledNumbers={roomState.calledNumbers}
                  winningCells={roomState.myWinningCells}
                  completedCount={roomState.myCompletedCount}
                  completedLines={roomState.myCompletedLines || []}
                />}
                </div>

                {/* Mobile Opponent Quick Matchup HUD (Fills empty mobile space with valuable game context) */}
                {!roomState.isSpectator && opponents.length > 0 && (
                  <div className="room-matchup w-full flex lg:hidden items-center justify-between bg-white/95 border-2 border-[#0b2c4d] rounded-2xl px-3 py-1.5 shadow-[0_3px_0_#072847]">
                    {/* You */}
                    <div className="flex items-center space-x-1.5 min-w-0">
                      <CharacterAvatar id={me?.avatar} color={me?.color || '#55b338'} size={28} />
                      <div className="truncate">
                        <div className="font-black text-[#072847] text-[11px] truncate">{me?.name || 'You'}</div>
                        <div className="text-[10px] font-black text-emerald-800"><Star size={12} className="inline" aria-hidden="true" /> {roomState.myCompletedCount || 0} {roomState.myCompletedCount === 1 ? 'line' : 'lines'}</div>
                      </div>
                    </div>

                    {/* VS Tag */}
                    <span className="px-2 py-0.5 bg-yellow-400 text-yellow-950 font-black text-[10px] rounded-full border border-yellow-600 shadow-sm mx-1">
                      VS
                    </span>

                    {/* Opponent(s) */}
                    <div className="flex items-center space-x-1.5 overflow-x-auto min-w-0 justify-end">
                      {opponents.slice(0, 2).map((opp) => {
                        const isOppTurn = opp.sessionToken === roomState.turnPlayerSessionToken;
                        return (
                          <div
                            key={opp.sessionToken}
                            className={`flex items-center space-x-1 px-2 py-0.5 rounded-xl border ${
                              isOppTurn
                                ? 'bg-amber-100 border-amber-500 ring-2 ring-amber-300'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <CharacterAvatar id={opp.avatar} color={opp.color || '#0084ff'} size={24} />
                            <div className="truncate max-w-[64px]">
                              <div className="font-extrabold text-[#072847] text-[10px] truncate">{opp.name}</div>
                              <div className="text-[9px] font-black text-amber-700"><Star size={12} className="inline" aria-hidden="true" /> {opp.completedCount || 0} {opp.completedCount === 1 ? 'line' : 'lines'}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* In-Game Live Reaction Tray (Accessible anytime on mobile & desktop!) */}
                <div className="w-full">
                  <EmojiReactionTray />
                </div>
              </div>

              {/* Right Column: skribbl Chat & Called Numbers */}
              <div id="room-chat-view" className={`room-chat-panel w-full lg:w-80 flex-shrink-0 ${mobileTab === 'chat' ? 'block' : 'hidden lg:block'}`}>
                <SkribblChat visible={desktop || mobileTab === "chat"} messages={roomState.chatMessages} calledNumbers={roomState.calledNumbers} connected={connected} sendChatMessage={sendChatMessage} sendReaction={sendReaction} />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* WINNER CELEBRATION MODAL */}
      {roomState.winner && (
        <WinnerModal winner={roomState.winner} />
      )}

      {/* CHARACTER / PROFILE CUSTOMIZATION MODAL */}
      <CustomizeProfileModal
        isOpen={showCustomizeModal}
        onClose={() => setShowCustomizeModal(false)}
      />
    </div>
  );
}
