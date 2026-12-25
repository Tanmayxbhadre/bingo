import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { it, expect, vi } from 'vitest';
import { setupSocketHandlers } from '../src/socket/socketHandler.js';
import { roomManager } from '../src/services/RoomManager.js';

const ack = (s,event,data={}) => new Promise((resolve,reject) => s.timeout(2000).emit(event,data,(err,result)=>err?reject(err):resolve(result)));
it('acknowledges duplicate marks without reserializing private room states', async () => {
  const http = createServer(); const io = new Server(http); setupSocketHandlers(io);
  const sockets=[]; let room;
  await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve));
  try {
    for (let i=0;i<2;i++) {
      const s=connect('http://127.0.0.1:'+http.address().port,{transports:['websocket'],reconnection:false,forceNew:true});
      sockets.push(s); await new Promise((resolve,reject)=>{s.once('connect',resolve);s.once('connect_error',reject)});
    }
    const [a,b]=sockets;
    const created=await ack(a,'create_room',{sessionToken:'traffic-a'});
    await ack(b,'join_room',{roomCode:created.roomCode,sessionToken:'traffic-b'});
    await ack(a,'game_start'); room=roomManager.getRoom(created.roomCode);
    const actor=room.turnPlayerSessionToken==='traffic-a'?a:b;
    const opponent=actor===a?b:a;
    expect((await ack(actor,'call_number',{number:1})).success).toBe(true);
    const serialize=vi.spyOn(room,'toPublicState');
    expect((await ack(opponent,'mark_number',{number:1})).result.marked).toBe(true);
    expect(serialize).toHaveBeenCalledTimes(2);
    serialize.mockClear();
    for(let i=0;i<5;i++) {
      const result=await ack(opponent,'mark_number',{number:1});
      expect(result.success).toBe(true);
      expect(result.result.alreadyMarked).toBe(true);
    }
    expect(serialize).not.toHaveBeenCalled();
    serialize.mockRestore();
  } finally {
    sockets.forEach(s=>s.disconnect());
    await new Promise(resolve=>io.close(resolve));
    if(room) roomManager.deleteRoom(room.code);
  }
});
