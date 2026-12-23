import { once } from 'node:events';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { io as connect } from 'socket.io-client';

let server, io, base;
const previousPort = process.env.PORT;
beforeAll(async () => {
  process.env.PORT = '0';
  ({ server, io } = await import('../src/index.js'));
  if (!server.listening) await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(async () => {
  if (io) await new Promise(resolve => io.close(resolve));
  const { roomManager } = await import('../src/services/RoomManager.js');
  for (const code of [...roomManager.rooms.keys()]) roomManager.deleteRoom(code);
  if (previousPort == null) delete process.env.PORT;
  else process.env.PORT = previousPort;
});

describe('actual application entry point', () => {
  it('serves health and keeps temporary room routes out of indexing without blocking previews', async () => {
    const health = await fetch(`${base}/health`);
    expect(health.status).toBe(200);
    expect((await health.json()).status).toBe('ok');
    expect(health.headers.get('x-content-type-options')).toBe('nosniff');
    for (const code of ['ABC234', '%3Cscript%3E']) {
      const response = await fetch(`${base}/room/${code}`);
      expect(response.status).toBe(200);
      expect(response.headers.get('x-robots-tag')).toBe('noindex');
      const html = await response.text();
      expect(html).not.toContain('Join Bingo Room #<SCRIPT>');
      if (code === 'ABC234' && html.includes('Join Bingo Room')) {
        expect(response.headers.get('cache-control')).toContain('must-revalidate');
      }
    }
    expect(io.opts.maxHttpBufferSize).toBe(16384);
  });

  it('accepts the normal create-room flow through the same server that serves the client', async () => {
    const socket = connect(base, { transports: ['websocket'], reconnection: false, forceNew: true });
    try {
      await once(socket, 'connect');
      const result = await new Promise((resolve, reject) => socket.timeout(3000).emit('create_room', {
        sessionToken: 'entrypoint-smoke', name: 'Test', avatar: 'cool', color: '#0084ff',
        options: { maxPlayers: 4, turnDurationSec: 45, isPublic: false },
      }, (error, result) => error ? reject(error) : resolve(result)));
      expect(result.success).toBe(true);
      expect(result.state.players).toHaveLength(1);
    } finally { socket.disconnect(); }
  });
});
