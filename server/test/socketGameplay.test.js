import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { setupSocketHandlers } from '../src/socket/socketHandler.js';
import { roomManager } from '../src/services/RoomManager.js';
import { ROOM_STATUS } from '../../shared/constants/gameConstants.js';

let http, io, url, clients;
function ack(socket,event,payload={}) {
  return new Promise((resolve,reject)=>socket.timeout(3000).emit(event,payload,(err,res)=>err?reject(err):resolve(res)));
}
async function client(){
  const s=connect(url,{transports:['websocket'],reconnection:false,forceNew:true});
  clients.push(s);
  await new Promise((resolve,reject)=>{s.once('connect',resolve);s.once('connect_error',reject)});
  s.on('room_updated',state=>{s.state=state;});
  return s;
}
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn) {
  for(let i=0;i<100;i++){ const v=fn();if(v)return v;await wait(10); }
  throw new Error('state not received');
}
beforeEach(async()=>{
  http=createServer();io=new Server(http);setupSocketHandlers(io);clients=[];
  await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve));
  url='http://127.0.0.1:'+http.address().port;
});
afterEach(async()=>{
  for(const s of clients)s.disconnect();
  await new Promise(resolve=>io.close(resolve));
  for(const code of [...roomManager.rooms.keys()])roomManager.deleteRoom(code);
});
describe('real Socket.IO gameplay',()=>{
  it('protects reconnects, rejects invalid actions, completes a real round and resets a rematch',async()=>{
    const a=await client(), b=await client(), spectator=await client(), thief=await client();
    const created=await ack(a,'create_room',{sessionToken:'alice',name:'Alice',options:{maxPlayers:4,turnDurationSec:15}});
    expect(created.success).toBe(true);
    expect(created.resumeKey).toMatch(/^[0-9a-f]{64}$/);
    const code=created.roomCode;
    const joined=await ack(b,'join_room',{roomCode:code,sessionToken:'bob',name:'Bob'});
    expect(joined.success).toBe(true);
    expect(JSON.stringify(joined.state)).not.toContain(created.resumeKey);
    expect((await ack(thief,'join_room',{roomCode:code,sessionToken:'alice',name:'Thief'})).success).toBe(false);
    expect((await ack(b,'game_start')).success).toBe(false);
    expect((await ack(a,'game_start')).success).toBe(true);
    await until(()=>a.state?.status===ROOM_STATUS.PLAYING && b.state?.status===ROOM_STATUS.PLAYING);
    const round=a.state.roundId;
    const room=roomManager.getRoom(code);
    expect(a.state.myCard).toHaveLength(25);
    expect(b.state.myCard).toHaveLength(25);
    expect(a.state.players.every(p=>!('card' in p)&&!('resumeKey' in p))).toBe(true);
    const late=await ack(spectator,'join_room',{roomCode:code,sessionToken:'late',name:'Late'});
    expect(late.state.isSpectator).toBe(true);
    expect(late.state.myCard).toBeNull();
    expect((await ack(a,'play_again')).success).toBe(false);
    const current=room.turnPlayerSessionToken==='alice'?a:b;
    const other=current===a?b:a;
    expect((await ack(other,'call_number',{number:1})).success).toBe(false);
    expect((await ack(current,'call_number',{number:1.5})).success).toBe(false);
    expect((await ack(current,'call_number',{number:true})).success).toBe(false);
    expect((await ack(other,'mark_number',{number:1})).success).toBe(false);
    const newAlice=await client();
    const rejoined=await ack(newAlice,'join_room',{roomCode:code,sessionToken:'alice',resumeKey:created.resumeKey});
    expect(rejoined.success).toBe(true);
    expect(rejoined.state.myCard).toEqual(a.state.myCard);
    expect((await ack(a,'game_pause')).success).toBe(false);
    expect((await ack(newAlice,'game_pause')).success).toBe(true);
    expect((await ack(newAlice,'game_resume')).success).toBe(true);
    const players={alice:newAlice,bob:b};
    while(room.status===ROOM_STATUS.PLAYING && room.calledNumbers.length<25){
      const token=room.turnPlayerSessionToken;
      const actor=players[token], opponent=players[token==='alice'?'bob':'alice'];
      const number=room.players.get(token).card.find(c=>!room.calledNumbersSet.has(c.number)).number;
      const call=await ack(actor,'call_number',{number});
      expect(call.success).toBe(true);
      if(room.status===ROOM_STATUS.PLAYING){
        expect((await ack(opponent,'mark_number',{number})).success).toBe(true);
        if(room.status===ROOM_STATUS.PLAYING){
          const duplicate=await ack(opponent,'mark_number',{number});
          expect(duplicate.result.alreadyMarked).toBe(true);
        }
      }
    }
    expect(room.status).toBe(ROOM_STATUS.GAME_OVER);
    expect(room.winner.completedCount).toBeGreaterThanOrEqual(5);
    expect(room.winner.score).toBe(1);
    await until(()=>newAlice.state?.winner && b.state?.winner);
    expect(newAlice.state.roundId).toBe(round);
    expect(b.state.winner.sessionToken).toBe(newAlice.state.winner.sessionToken);
    expect((await ack(newAlice,'play_again')).success).toBe(true);
    await until(()=>b.state?.status===ROOM_STATUS.LOBBY);
    expect(room.calledNumbers).toHaveLength(0);
    expect(room.winner).toBeNull();
    expect(room.players.get('late').isSpectator).toBe(false);
    expect((await ack(newAlice,'game_start')).success).toBe(true);
    expect(room.roundId).not.toBe(round);
  },10000);

  it('cleans up old room membership when switching rooms and removes bot-only rooms',async()=>{
    const a=await client();
    const solo=await ack(a,'create_bot_game',{sessionToken:'alice',name:'Alice'});
    expect(solo.success).toBe(true);
    expect(roomManager.getRoom(solo.roomCode).status).toBe(ROOM_STATUS.PLAYING);
    const next=await ack(a,'create_room',{sessionToken:'alice',name:'Alice'});
    expect(next.success).toBe(true);
    expect(roomManager.getRoom(solo.roomCode)).toBeNull();
    expect(roomManager.getRoom(next.roomCode).players.size).toBe(1);
    a.emit('leave_room');
    await until(()=>!roomManager.getRoom(next.roomCode));
  });
  it('survives malformed acknowledgements and rejects invalid profiles without abandoning the current room', async () => {
    const a = await client();
    const first = await ack(a, 'create_room', { sessionToken: 'safe', name: 'Safe', color: '#0084ff' });
    a.emit('list_public_rooms', {}, 'not-a-callback');
    a.emit('game_pause', {}, { malicious: 'not-a-function' });
    expect((await ack(a, 'list_public_rooms')).success).toBe(true);
    for (const payload of [
      { sessionToken: 'safe', name: { toString: null } },
      { sessionToken: 'safe', color: { huge: 'object' } },
      { sessionToken: 'safe', options: { maxPlayers: { valueOf: null } } },
      { sessionToken: 'safe', options: [] },
    ]) {
      expect((await ack(a, 'create_room', payload)).success).toBe(false);
      expect(roomManager.getRoom(first.roomCode)?.players.size).toBe(1);
    }
    expect((await ack(a, 'join_room', { roomCode: first.roomCode, sessionToken: 'replacement' })).success).toBe(false);
    expect(roomManager.getRoom(first.roomCode)?.players.has('safe')).toBe(true);
    expect((await ack(a, 'update_profile', { color: 'url(https://example.com)' })).success).toBe(false);
    expect((await ack(a, 'chat_message', { text: { invalid: true } })).success).toBe(false);
    expect((await ack(a, 'chat_message', { text: 'Still here!' })).success).toBe(true);
    expect((await ack(a, 'update_profile', { name: 'Updated', avatar: 'panda', color: '#ffb703' })).success).toBe(true);
    expect(roomManager.getRoom(first.roomCode).players.get('safe').name).toBe('Updated');
  });

  it('bounds reaction bursts, preserves the selected colour and ignores a revoked socket disconnect', async () => {
    const a = await client(), b = await client();
    const created = await ack(a, 'create_room', { sessionToken: 'alice', color: '#ffb703' });
    const reactions = [];
    a.on('reaction_emoji', reaction => reactions.push(reaction));
    a.emit('reaction_emoji', { emoji: { bad: 'value' } });
    for (let i = 0; i < 8; i++) a.emit('reaction_emoji', { emoji: '🎉' });
    await until(() => reactions.length);
    await wait(30);
    expect(reactions).toHaveLength(1);
    expect(reactions[0].senderColor).toBe('#ffb703');
    expect((await ack(b, 'join_room', { roomCode: created.roomCode, sessionToken: 'alice', resumeKey: created.resumeKey })).success).toBe(true);
    a.disconnect();
    await wait(20);
    const player = roomManager.getRoom(created.roomCode).players.get('alice');
    expect(player.isOnline).toBe(true);
    expect(player.socketId).toBe(b.id);
    expect(roomManager.socketToRoom.size).toBe(1);
  });

});
