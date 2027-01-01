import {describe,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../../client/public/sw.js',import.meta.url),'utf8');
function worker(){
 const handlers={}, shell=new Response('current shell');
 const cache={match:vi.fn(async()=>shell),put:vi.fn(async()=>{})};
 const caches={open:vi.fn(async()=>cache)};
 const fetch=vi.fn();
 vm.runInNewContext(source,{self:{location:{origin:'https://trybingo.me'},addEventListener:(n,f)=>handlers[n]=f},caches,fetch,URL,Response});
 function request(path='/',mode='navigate'){let response;handlers.fetch({request:{url:'https://trybingo.me'+path,method:'GET',mode},respondWith:p=>response=p,waitUntil:()=>{}});return response;}
 return {cache,caches,fetch,shell,request};
}
describe('PWA recovery edge cases',()=>{
 it('uses current release shell for temporary server failure',async()=>{const w=worker();w.fetch.mockResolvedValue(new Response('unavailable',{status:503}));expect(await w.request()).toBe(w.shell);expect(w.caches.open).toHaveBeenCalledWith('bingo-io-v1.11');});
 it('retains real client error responses instead of masking them',async()=>{const w=worker(),r=new Response('not found',{status:404});w.fetch.mockResolvedValue(r);expect(await w.request()).toBe(r);expect(w.caches.open).not.toHaveBeenCalled();});
 it('responds honestly when offline storage is denied',async()=>{const w=worker();w.fetch.mockRejectedValue(Error('offline'));w.caches.open.mockRejectedValue(Error('denied'));const r=await w.request('/room/ABC123');expect(r.status).toBe(503);expect(await r.text()).toContain('internet connection');expect(r.headers.get('cache-control')).toBe('no-store');});
 it('does not cache an HTML fallback under a retired JS chunk URL',async()=>{const w=worker();w.cache.match.mockResolvedValue(undefined);const r=new Response('<html>fallback</html>',{headers:{'content-type':'text/html'}});Object.defineProperty(r,'type',{value:'basic'});w.fetch.mockResolvedValue(r);expect(await w.request('/assets/RoomPage-retired.js','cors')).toBe(r);expect(w.cache.put).not.toHaveBeenCalled();});
});
