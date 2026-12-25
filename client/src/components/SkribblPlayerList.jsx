import React, { memo } from 'react';
import { Crown } from 'lucide-react';
import { ROOM_STATUS, GAME_CONFIG } from '@shared/constants/gameConstants.js';
import { CharacterAvatar } from './CharacterAvatar.jsx';
import './room-controls.css';

export const SkribblPlayerList = memo(function SkribblPlayerList({players = [], sessionToken, status, winnerSessionToken, turnPlayerSessionToken, winStreak}) {
  const finished = status === ROOM_STATUS.GAME_OVER || Boolean(winnerSessionToken);
  return <section className="bingo-players" aria-label="Room players">
    <div className="bingo-players__heading"><h2>Players <span>{players.length}</span></h2><span>5 lines to win</span></div>
    {players.length === 0 ? <p className="bingo-players__empty">Players will appear here when they join.</p> : <ul className="bingo-players__list" aria-label="Players in this room">
      {players.map(p => {
        const isMe = p.sessionToken === sessionToken;
        const winner = winnerSessionToken === p.sessionToken;
        const offline = p.isOnline === false;
        const turn = status === ROOM_STATUS.PLAYING && !finished && !offline && p.sessionToken === turnPlayerSessionToken;
        const count = Math.max(0, Number(p.completedCount) || 0);
        const label = winner ? 'Winner' : p.isSpectator ? 'Watching · plays next round' : offline ? 'Disconnected · waiting to rejoin' : status === ROOM_STATUS.PAUSED ? 'Game paused' : turn ? (isMe ? 'Your turn' : 'Calling now') : status === ROOM_STATUS.LOBBY ? 'In the lobby' : finished ? 'Round finished' : 'Waiting for turn';
        return <li key={p.sessionToken} className={`bingo-player ${isMe ? 'is-me' : ''} ${turn ? 'is-turn' : ''} ${winner ? 'is-winner' : ''} ${offline ? 'is-offline' : ''}`}>
          <div className="bingo-player__identity">
            <div className="bingo-player__avatar" aria-hidden="true"><CharacterAvatar id={p.avatar} color={p.color || '#55b338'} size={40} /></div>
            <div className="bingo-player__details">
              <div className="bingo-player__name"><strong>{p.name}</strong>{isMe && <span className="bingo-player__you">You</span>}{p.isBot && <span className="bingo-player__tag">Bot</span>}</div>
              <p className="bingo-player__state">{label}</p>
              {p.isHost && <span className="bingo-player__host"><Crown size={12} aria-hidden="true" />Host</span>}
            </div>
          </div>
          {!p.isSpectator && <div className="bingo-player__progress" aria-label={`${p.name} has ${count} lines completed`}>
            <div className="bingo-player__segments" aria-hidden="true">{Array.from({length:GAME_CONFIG.WINNING_LINE_COUNT},(_, i)=><span key={i} className={i < count ? 'is-complete' : ''}>{i < count ? '✓' : ''}</span>)}</div>
            <span>{count} {count === 1 ? 'line' : 'lines'}</span>
          </div>}
          {isMe && winStreak > 0 && <p className="bingo-player__streak">🔥 {winStreak} win streak</p>}
        </li>;
      })}
    </ul>}
    <p className="bingo-players__hint">Rows, columns and both full diagonals count. Complete any five lines to win.</p>
  </section>;
});
