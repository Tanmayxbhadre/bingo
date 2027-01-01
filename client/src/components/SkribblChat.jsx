import React, { useState, useEffect, useRef, memo, useMemo } from 'react';
import { Send, ArrowDown, History } from 'lucide-react';
import { sounds } from '../services/soundEffects.js';

import './chat-ux.css';
const REACTION_LIST = [['🔥', 'Fire'], ['🎉', 'Party'], ['🎯', 'Bullseye'], ['😎', 'Cool'], ['😂', 'Laugh'], ['😱', 'Surprise'], ['👏', 'Applause'], ['⭐', 'Star'], ['💥', 'Boom'], ['🥳', 'Celebrate']];
const messageTime = (timestamp) => {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const SkribblChat = memo(function SkribblChat({ visible = true, calledNumbers = [], messages = [], sendChatMessage, sendReaction, connected }) {
  const [chatInput, setChatInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const sendingRef = useRef(false);
  const followLatest = useRef(true);
  const scrollRef = useRef(null);
  const reactionAt = useRef(0);
  const savedScrollTop = useRef(0);
  const wasVisible = useRef(visible);
  const composing = useRef(false);
  const lastMessage = useRef(messages.at(-1)?.id);
  const [unread, setUnread] = useState(0);
  const jumpToLatest = () => {
    followLatest.current = true;
    setUnread(0);
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  };

  const recentCalled = useMemo(() => calledNumbers.slice(-10).reverse(), [calledNumbers]);

  useEffect(() => {
    const newest = messages.at(-1)?.id;
    if (!newest) { lastMessage.current = undefined; setUnread(0); }
    if (newest && newest !== lastMessage.current) {
      const previousIndex = messages.findIndex(message => message.id === lastMessage.current);
      const added = previousIndex < 0 ? 1 : messages.length - previousIndex - 1;
      if (!followLatest.current || !visible) setUnread(count => count + added);
      lastMessage.current = newest;
    }
    if (visible && scrollRef.current && followLatest.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      setUnread(0);
    } else if (visible && !wasVisible.current && scrollRef.current) {
      scrollRef.current.scrollTop = savedScrollTop.current;
    }
    wasVisible.current = visible;
  }, [messages, visible]);

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!chatInput.trim() || sendingRef.current || !connected || composing.current) return;
    const pendingText = chatInput;
    sendingRef.current = true;
    setSendError('');

    try {
      setIsSending(true);
      sounds.playPop();
      await sendChatMessage(pendingText.trim());
      setChatInput(current => current === pendingText ? '' : current);
      jumpToLatest();
    } catch (err) {
      setSendError(err?.message || 'Message not sent. Please try again.');
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleQuickReaction = (emoji) => {
    if (!connected || Date.now() - reactionAt.current < 600) return;
    reactionAt.current = Date.now();
    sounds.playReaction();
    sendReaction(emoji);
  };

  if (!visible) return null;
  return (
    <div className="bingo-chat w-full lg:w-80 bg-gradient-to-b from-white via-white to-sky-50/50 rounded-[32px] border-4 border-[#0b2c4d] shadow-[0_10px_0_#072847] p-4 flex flex-col min-h-0">
      {/* Called Numbers Strip */}
      <div className="bg-white rounded-2xl p-2.5 border-2 border-slate-200 mb-3 shadow-inner">
        <div className="text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1.5 flex justify-between items-center">
          <span className="flex items-center space-x-1">
            <span><History className="inline" size={14} aria-hidden="true" /> Calls</span>
            <span className="bg-sky-100 text-[#0369a1] font-black px-1.5 py-0.2 rounded">
              {calledNumbers.length}/25
            </span>
          </span>
          <span className="text-[9px] text-slate-600">Latest First</span>
        </div>
        <div className="flex items-center space-x-1.5 overflow-x-auto py-1 scrollbar-thin">
          {recentCalled.length === 0 ? (
            <span className="text-[11px] text-slate-600 italic py-1">No numbers called yet</span>
          ) : (
            recentCalled.map((num, idx) => (
              <span
                key={idx}
                className={`flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs border-2 transition-transform ${
                  idx === 0
                    ? 'bg-gradient-to-b from-yellow-300 to-amber-400 text-yellow-950 border-[#0b2c4d] shadow-sm scale-110 ring-2 ring-yellow-400 -translate-y-0.5'
                    : 'bg-slate-50 text-[#072847] border-slate-300'
                }`}
              >
                {num}
              </span>
            ))
          )}
        </div>
      </div>

      {/* Chat Messages Log */}
      <div
        ref={scrollRef}
        role="log"
        aria-label="Room chat"
        aria-live="polite"
        aria-relevant="additions text"
        tabIndex={0}
        onScroll={(e) => { const el = e.currentTarget; savedScrollTop.current = el.scrollTop; followLatest.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; if (followLatest.current) setUnread(0); }}
        className="bingo-chat-log flex-1 overflow-y-auto space-y-1.5 pr-1 mb-2.5 scrollbar-thin focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700 text-xs max-h-56 lg:max-h-64"
      >
        {messages.length === 0 ? (
          <div className="text-center py-12 text-slate-600 italic font-semibold">
            Chat with players & celebrate! 💬
          </div>
        ) : (
          messages.map((m) => {
            if (m.isSystem) {
              if (m.type === 'call') {
                return (
                  <div key={m.id} className="flex items-center space-x-1.5 text-[11px] font-bold text-slate-600 py-0.5 px-2 bg-slate-50 rounded-lg border border-slate-200/60 my-0.5">
                    <span>📢</span>
                    <span>{m.text}</span>
                  </div>
                );
              }

              let badgeColor = 'bg-blue-50 text-blue-700 border-blue-200';
              if (m.type === 'mark') badgeColor = 'bg-emerald-50 text-emerald-800 border-emerald-300';
              if (m.type === 'win') badgeColor = 'bg-gradient-to-r from-amber-100 to-yellow-200 text-yellow-950 border-yellow-400 font-black shadow-sm';

              return (
                <div key={m.id} className={`p-1.5 rounded-xl border text-[11px] font-bold ${badgeColor}`}>
                  {m.text}
                </div>
              );
            }

            return (
              <div key={m.id} className="leading-tight break-words py-1 px-2 rounded-xl bg-slate-50/80 border border-slate-100">
                <span
                  className="font-black mr-1"
                  style={{ color: '#075985' }}
                >
                  {m.senderName}:
                </span>
                <span className="text-slate-800 font-semibold">{m.text}</span>
                {m.timestamp && <time className="bingo-chat-time" dateTime={Number.isNaN(new Date(m.timestamp).getTime()) ? undefined : new Date(m.timestamp).toISOString()}>{messageTime(m.timestamp)}</time>}
              </div>
            );
          })
        )}
      </div>

      {unread > 0 && <button type="button" onClick={jumpToLatest} className="bingo-chat-latest">
        <ArrowDown size={16} aria-hidden="true" /> {unread} new {unread === 1 ? 'message' : 'messages'} · Jump to latest
      </button>}
      {/* Quick Emoji Reaction Dock */}
      <div className="border-t-2 border-slate-200 pt-2 mb-2.5">
        <div className="bingo-chat-reactions" role="group" aria-label="Quick reactions">
          {REACTION_LIST.map(([emoji, label]) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleQuickReaction(emoji)}
              disabled={!connected}
              className="w-11 h-11 flex-shrink-0 rounded-lg bg-slate-50 hover:bg-yellow-100 active:scale-90 border border-slate-200 hover:border-yellow-400 flex items-center justify-center text-sm transition-transform cursor-pointer"
              title={`Send ${label} reaction`}
              aria-label={`Send ${label} reaction`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      {sendError && <p role="alert" className="text-sm font-semibold text-red-800 mb-2">{sendError}</p>}
      {!connected && <p role="status" className="text-sm text-slate-700 mb-2">Reconnecting. Your draft is saved here.</p>}
      {/* Chat Input */}
      <form onSubmit={handleSend} className="bingo-chat-form flex items-center space-x-1.5">
        <input
          type="text"
          enterKeyHint="send"
          autoComplete="off"
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={() => { composing.current = false; }}
          onKeyDown={(event) => { if (event.key === "Enter" && (event.nativeEvent.isComposing || composing.current)) event.preventDefault(); }}
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          placeholder="Type a message..."
          aria-label="Chat message"
          maxLength={150}
          className="flex-1 min-w-0 bg-white border-2 border-slate-300 focus:border-[#0284c7] text-[#072847] placeholder-slate-400 rounded-xl px-3 py-2 text-base sm:text-sm font-bold focus:outline-none shadow-inner"
        />
        <button
          type="submit"
          disabled={!chatInput.trim() || isSending || !connected}
          aria-label={isSending ? "Sending chat message" : "Send chat message"}
          aria-busy={isSending}
          className="skribbl-btn-blue min-w-11 min-h-11 p-2.5 rounded-xl disabled:opacity-50 flex items-center justify-center cursor-pointer shadow-sm"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
});
