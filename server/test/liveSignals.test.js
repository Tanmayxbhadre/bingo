import { describe, expect, it, vi } from 'vitest';
import { createSignal, reconcileRoomSnapshot } from '../../client/src/services/liveSignals.js';
describe('low-overhead game snapshots',()=>{
  it('notifies only each high-frequency signal subscriber, and ignores duplicates',()=>{
    const clock=createSignal(45),reactions=createSignal([]);
    const a=vi.fn(), b=vi.fn();
    const unsubscribe=clock.subscribe(a);reactions.subscribe(b);
    clock.set(44);clock.set(44);clock.set(43);expect(a).toHaveBeenCalledTimes(2);expect(b).not.toHaveBeenCalled();
    reactions.set(x=>[...x,'🎉']);expect(b).toHaveBeenCalledOnce();expect(a).toHaveBeenCalledTimes(2);
    unsubscribe();clock.set(42);expect(a).toHaveBeenCalledTimes(2);
  });
  it('ignores the clock and duplicate broadcasts, retaining unchanged references',()=>{
    const first=reconcileRoomSnapshot(null,{roomCode:'AAAAAA',turnTimeRemaining:45,myCard:[{number:1,marked:false}],players:[{completedLines:[]}],chatMessages:[]});
    const repeated=reconcileRoomSnapshot(first,{roomCode:'AAAAAA',turnTimeRemaining:44,myCard:[{number:1,marked:false}],players:[{completedLines:[]}],chatMessages:[]});
    expect(repeated).toBe(first);
    const chat=reconcileRoomSnapshot(first,{roomCode:'AAAAAA',turnTimeRemaining:43,myCard:[{number:1,marked:false}],players:[{completedLines:[]}],chatMessages:[{text:'hi'}]});
    expect(chat).not.toBe(first);expect(chat.myCard).toBe(first.myCard);expect(chat.players).toBe(first.players);
    const marked=reconcileRoomSnapshot(chat,{roomCode:'AAAAAA',myCard:[{number:1,marked:true}],players:[{completedLines:[]}],chatMessages:[{text:'hi'}]});
    expect(marked.myCard[0].marked).toBe(true);expect(marked.chatMessages).toBe(chat.chatMessages);
  });
});
