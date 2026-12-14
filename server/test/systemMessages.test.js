import { describe, it, expect } from 'vitest';
import { Room } from '../src/game/Room.js';

describe('Room - addSystemMessage', () => {
  it('appends formatted system events to chatMessages', () => {
    const host = { socketId: 's1', sessionToken: 't1', name: 'Host' };
    const room = new Room('MSG001', host);

    room.addSystemMessage('Round started!', 'info');
    const lastMsg = room.chatMessages[room.chatMessages.length - 1];
    expect(lastMsg.isSystem).toBe(true);
    expect(lastMsg.text).toBe('Round started!');
    expect(lastMsg.type).toBe('info');
    room.destroy();
  });
});
