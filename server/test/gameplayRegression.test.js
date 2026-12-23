import { afterEach, describe, expect, it, vi } from 'vitest';
import { Room } from '../src/game/Room.js';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';
import { ROOM_STATUS } from '../../shared/constants/gameConstants.js';

const rooms = [];
function makeRoom(options = {}) {
  const room = new Room('REG001', {socketId:'socket-a', sessionToken:'alice', name:'Alice'}, {turnDurationSec:15,...options});
  rooms.push(room);
  room.addPlayer('socket-b','bob','Bob');
  return room;
}
afterEach(() => { for (const room of rooms.splice(0)) room.destroy(); vi.useRealTimers(); });

describe('gameplay regression cases', () => {
  it('continues auto-calling after multiple expired human turns', () => {
    vi.useFakeTimers();
    const room = makeRoom();
    const onAutoCall = vi.fn();
    room.startGame({onAutoCall});
    vi.advanceTimersByTime(45000);
    expect(room.calledNumbers).toHaveLength(3);
    expect(onAutoCall).toHaveBeenCalledTimes(3);
  });
  it('skips a disconnected active player immediately, preserving their card', () => {
    const room = makeRoom();
    room.startGame();
    const active = room.turnPlayerSessionToken;
    const card = room.players.get(active).card;
    room.handleDisconnect(active);
    expect(room.turnPlayerSessionToken).not.toBe(active);
    expect(room.reconnectPlayer(active,'replacement').card).toBe(card);
  });
  it('advances in the original turn order when the current player disappears', () => {
    const room = makeRoom();
    room.addPlayer('socket-c','cara','Cara');
    room.startGame();
    room.turnOrder = ['alice','bob','cara'];
    room.turnPlayerSessionToken = 'bob';
    room.removePlayer('bob');
    expect(room.turnPlayerSessionToken).toBe('cara');
  });
  it('rejects fractional, infinite and NaN numbers', () => {
    for (const n of [1.5,Infinity,NaN]) expect(BingoEngine.canCallNumber(n,new Set()).valid).toBe(false);
    const card = BingoEngine.generateCard();
    card[0].number = 1.5;
    expect(BingoEngine.validateCard(card).valid).toBe(false);
  });
  it('clamps invalid settings and capacity', () => {
    const room = makeRoom({turnDurationSec:'nonsense',maxPlayers:-3});
    expect(room.turnDurationSec).toBe(45);
    expect(room.maxPlayers).toBe(2);
  });
  it('never makes a bot the room host', () => {
    const room = makeRoom();
    room.addBot();
    room.players.get('bob').isOnline = false;
    room.removePlayer('alice');
    expect(room.hostSessionToken).toBe('bob');
  });
  it('restarts pending bot turns on resume', () => {
    vi.useFakeTimers();
    const room = makeRoom();
    const bot = room.addBot();
    room.startGame({onBotCall:vi.fn()});
    room.turnPlayerSessionToken = bot.sessionToken;
    room.pauseGame();
    room.resumeGame();
    vi.advanceTimersByTime(2300);
    expect(room.calledNumbers.length).toBe(1);
  });
  it('preserves the remaining clock when the same turn resumes', () => {
    vi.useFakeTimers();
    const room = makeRoom();
    const onAutoCall = vi.fn();
    room.startGame({onAutoCall});
    const active = room.turnPlayerSessionToken;
    vi.advanceTimersByTime(11000);
    expect(room.turnTimeRemaining).toBe(4);
    room.pauseGame();
    vi.advanceTimersByTime(60000);
    expect(onAutoCall).not.toHaveBeenCalled();
    room.resumeGame();
    expect(room.turnPlayerSessionToken).toBe(active);
    expect(room.turnTimeRemaining).toBe(4);
    vi.advanceTimersByTime(3000);
    expect(onAutoCall).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(onAutoCall).toHaveBeenCalledTimes(1);
    expect(room.turnPlayerSessionToken).not.toBe(active);
    expect(room.turnTimeRemaining).toBe(15);
  });
  it('starts one fresh clock if the paused caller leaves', () => {
    vi.useFakeTimers();
    const room = makeRoom();
    const onAutoCall = vi.fn();
    room.startGame({onAutoCall});
    const active = room.turnPlayerSessionToken;
    vi.advanceTimersByTime(11000);
    room.pauseGame();
    room.removePlayer(active);
    room.resumeGame();
    expect(room.turnPlayerSessionToken).not.toBe(active);
    expect(room.turnTimeRemaining).toBe(15);
    vi.advanceTimersByTime(15000);
    expect(onAutoCall).toHaveBeenCalledTimes(1);
  });
  it('restores missed bot marks on resume without marking human opponents', () => {
    vi.useFakeTimers();
    const room = makeRoom();
    const bot = room.addBot();
    const onBotMarked = vi.fn();
    room.startGame({onBotMarked});
    room.turnOrder = ['alice', 'bob', bot.sessionToken];
    room.turnPlayerSessionToken = 'alice';
    room.scheduleTurn();
    room.callNumber('alice', 1);
    room.triggerBotMarking(1, onBotMarked);
    room.pauseGame();
    vi.advanceTimersByTime(5000);
    expect(bot.card.find(c => c.number === 1).marked).toBe(false);
    room.resumeGame();
    vi.advanceTimersByTime(1000);
    expect(bot.card.find(c => c.number === 1).marked).toBe(true);
    expect(room.players.get('bob').card.find(c => c.number === 1).marked).toBe(false);
    expect(onBotMarked).toHaveBeenCalledTimes(1);
  });
  it('leaves marking available after all 25 calls without starting more turns', () => {
    vi.useFakeTimers();
    const room = makeRoom();
    const onAutoCall = vi.fn();
    room.startGame({onAutoCall});
    for (let number = 1; number <= 25; number++) {
      room.callNumber(room.turnPlayerSessionToken, number);
    }
    expect(room.status).toBe(ROOM_STATUS.PLAYING);
    expect(room.turnPlayerSessionToken).toBeNull();
    expect(room.turnTimeRemaining).toBe(0);
    room.pauseGame();
    room.resumeGame();
    vi.advanceTimersByTime(60000);
    expect(room.calledNumbers).toHaveLength(25);
    expect(onAutoCall).not.toHaveBeenCalled();
    for (const cell of room.players.get('alice').card) {
      if (room.status === ROOM_STATUS.GAME_OVER) break;
      room.markNumber('alice', cell.number);
    }
    expect(room.status).toBe(ROOM_STATUS.GAME_OVER);
    expect(room.winner.sessionToken).toBe('alice');
    expect(room.winner.score).toBe(1);
  });
  it('cancels the old bot turn when the room resets for a rematch', () => {
    vi.useFakeTimers();
    const room = makeRoom();
    const bot = room.addBot();
    const onBotCall = vi.fn();
    room.startGame({onBotCall});
    room.turnPlayerSessionToken = bot.sessionToken;
    room.scheduleTurn();
    room.players.get('alice').score = 2;
    const previousRound = room.roundId;
    room.resetForNewGame();
    vi.advanceTimersByTime(5000);
    expect(onBotCall).not.toHaveBeenCalled();
    expect(room.calledNumbers).toEqual([]);
    room.startGame({onBotCall});
    expect(room.roundId).not.toBe(previousRound);
    expect(room.players.get('alice').score).toBe(2);
    for (const player of room.players.values()) {
      expect(BingoEngine.validateCard(player.card).valid).toBe(true);
      expect(player.card.some(cell => cell.marked)).toBe(false);
    }
  });
});
