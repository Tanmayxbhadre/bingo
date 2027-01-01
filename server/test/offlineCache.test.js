import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../../client/public/sw.js',import.meta.url),'utf8');
function worker({offline=false}={}){
  const handlers={};const oldShell={body:'old shell'};const fresh={body:'fresh html'};
  const fetch=vi.fn(async()=>{if(offline)throw Error('offline');return fresh;});
  const caches={match:vi.fn(async()=>oldShell),open:vi.fn(async()=>({match:vi.fn(async()=>oldShell)})),keys:vi.fn(async()=>['bingo-io-v1.3','bingo-io-v1.7','bingo-io-v1.8','bingo-io-v1.11','unrelated-cache']),delete:vi.fn(async()=>true)};
  const self={location:{origin:'https://trybingo.me'},addEventListener:(name,fn)=>handlers[name]=fn,clients:{claim:vi.fn(async()=>{})}};
  vm.runInNewContext(source,{self,caches,fetch,URL,Response});
  return {handlers,fetch,caches,oldShell,fresh};
}
describe('service worker update safety',()=>{
 it('always fetches current navigation instead of serving outdated cache',async()=>{
  const {handlers,fetch,caches,fresh}=worker();let response;
  handlers.fetch({request:{url:'https://trybingo.me/',method:'GET',mode:'navigate'},respondWith:r=>response=r});
  expect(await response).toBe(fresh);expect(fetch).toHaveBeenCalled();expect(caches.match).not.toHaveBeenCalled();
 });
 it('uses the offline shell only when the network fails',async()=>{
  const {handlers,oldShell}=worker({offline:true});let response;
  handlers.fetch({request:{url:'https://trybingo.me/room/ABC123',method:'GET',mode:'navigate'},respondWith:r=>response=r});
  expect(await response).toBe(oldShell);
 });
 it('does not intercept live socket, health or external SDK traffic',()=>{
  const {handlers}=worker();
  for(const url of ['https://trybingo.me/socket.io/?EIO=4','https://trybingo.me/health','https://game-cdn.poki.com/sdk.js']){
   const respondWith=vi.fn();handlers.fetch({request:{url,method:'GET'},respondWith});expect(respondWith).not.toHaveBeenCalled();
  }
 });
 it('deletes only old Bingo cache versions',async()=>{
  const {handlers,caches}=worker();let work;
  handlers.activate({waitUntil:p=>work=p});await work;
  expect(caches.delete.mock.calls).toEqual([['bingo-io-v1.3'],['bingo-io-v1.7'],['bingo-io-v1.8']]);
 });
 it('does not turn a successful asset response into a failure when storage is full',async()=>{
  const {handlers,caches,fetch}=worker();let response;
  const asset={ok:true,type:'basic',clone:()=>({})};
  fetch.mockResolvedValue(asset);
  caches.open.mockResolvedValue({match:vi.fn(async()=>undefined),put:vi.fn(async()=>{throw Error('quota')})});
  handlers.fetch({request:{url:'https://trybingo.me/assets/game-hash.js',method:'GET'},respondWith:r=>response=r});
  expect(await response).toBe(asset);
 });
 it('still loads assets when Cache Storage is unavailable',async()=>{
  const {handlers,caches,fresh}=worker();let response;
  caches.open.mockRejectedValue(Error('denied'));
  handlers.fetch({request:{url:'https://trybingo.me/assets/game-hash.js',method:'GET'},respondWith:r=>response=r});
  expect(await response).toBe(fresh);
 });

});
