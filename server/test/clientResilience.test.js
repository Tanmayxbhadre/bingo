import { describe, it, expect, vi, afterEach } from 'vitest';
import { safeStorage } from '../../client/src/services/storage.js';
import { sounds } from '../../client/src/services/soundEffects.js';
import { PokiService } from '../../client/src/services/pokiService.js';
afterEach(()=>{ vi.unstubAllGlobals(); sounds.setMuted(false); });

describe('restricted browser storage',()=>{
 it('honours a failed overwrite and removal instead of stale persisted data',()=>{
  const disk=new Map([['resume','old']]);
  vi.stubGlobal('window',{sessionStorage:{getItem:k=>disk.get(k)??null,setItem:()=>{throw Error('quota')},removeItem:()=>{throw Error('denied')}}});
  const storage=safeStorage('sessionStorage');
  storage.setItem('resume','new');expect(storage.getItem('resume')).toBe('new');
  storage.removeItem('resume');expect(storage.getItem('resume')).toBe(null);
 });
 it('falls back if storage is entirely denied',()=>{
  vi.stubGlobal('window',Object.defineProperty({},'sessionStorage',{get(){throw Error('denied')}}));
  const storage=safeStorage('sessionStorage');
  storage.setItem('key',123);expect(storage.getItem('key')).toBe('123');
  storage.removeItem('key');expect(storage.getItem('key')).toBe(null);
 });
 it('observes another tab updates when browser writes work',()=>{
  const disk=new Map();
  vi.stubGlobal('window',{localStorage:{getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)}});
  const storage=safeStorage('localStorage');storage.setItem('name','old');
  disk.set('name','new');expect(storage.getItem('name')).toBe('new');
 });
});
function sdkMock(overrides={}){
 const sdk={init:vi.fn(async()=>{}),gameLoadingStart:vi.fn(),gameLoadingFinished:vi.fn(),gameplayStart:vi.fn(),gameplayStop:vi.fn(),commercialBreak:vi.fn(async()=>{}),rewardedBreak:vi.fn(async()=>true),...overrides};
 vi.stubGlobal('window',{PokiSDK:sdk});return sdk;
}
describe('Poki lifecycle without real ads',()=>{
 it('initializes once and preserves gameplay that starts before SDK readiness',async()=>{
  const sdk=sdkMock(),service=new PokiService();service.gameplayStart();
  await Promise.all([service.init(),service.init()]);
  expect(sdk.init).toHaveBeenCalledTimes(1);expect(sdk.gameplayStart).toHaveBeenCalledTimes(1);
 });
 it('handles synchronous SDK init failures',async()=>{
  sdkMock({init:()=>{throw Error('blocked')}});const service=new PokiService();
  await service.init();expect(service.hasAdblock).toBe(true);
 });
 it('restores audio even if an ad method throws synchronously',async()=>{
  sdkMock({commercialBreak:()=>{throw Error('blocked')}});const service=new PokiService();await service.init();
  sounds.setMuted(false);await service.commercialBreak();expect(sounds.isMuted).toBe(false);
 });
 it('keeps ad audio suppression separate from preferences and prevents overlapping ads',async()=>{
  let finish;const sdk=sdkMock({commercialBreak:vi.fn(()=>new Promise(r=>{finish=r}))});
  const service=new PokiService();await service.init();sounds.setMuted(false);
  const first=service.commercialBreak();await Promise.resolve();
  const second=service.commercialBreak();expect(sounds.isMuted).toBe(true);
  sounds.setMuted(true);finish();await Promise.all([first,second]);
  expect(sdk.commercialBreak).toHaveBeenCalledTimes(1);expect(sounds.isMuted).toBe(true);
 });
 it('denied audio contexts cannot break gameplay',()=>{
  sounds.ctx=null;vi.stubGlobal('window',{AudioContext:class {constructor(){throw Error('denied')}}});
  expect(()=>sounds.playPop()).not.toThrow();
 });
});
