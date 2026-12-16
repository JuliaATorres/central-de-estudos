import test from 'node:test'
import assert from 'node:assert/strict'
import {Session} from '../src/api.ts'
import {isCatalog,matches,materialsOf,type Catalog} from '../src/catalog.ts'
const catalog:Catalog={collections:[{id:'c',name:'Zoonoses',notebooks:[{id:'n',title:'Revisão',sources:[],generations:[{id:'g',outputs:{quiz:{questions:2},report:{words:3}}}]}]}]}
const auth = () => new Response(JSON.stringify({authenticated:true,email:'study@example.invalid',subject:'x'}),{status:200})
test('catalog normalization and material extraction',()=>{
  assert.ok(isCatalog(catalog));assert.equal(isCatalog({collections:[{name:'invalid'}]}),false)
  assert.equal(materialsOf(catalog.collections).length,2)
  assert.equal(matches('revisao','Revisão'),true);assert.equal(matches('abc','Revisão'),false)
})
test('all requests HTTPS, read only; identity in memory', async()=>{
  const requests:Array<{url:string,opts:RequestInit|undefined}>=[]
  const s=new Session(async(url,opts)=>{requests.push({url:String(url),opts});return String(url).endsWith('/auth/me')?auth():new Response(JSON.stringify(catalog),{status:200})})
  await assert.rejects(s.catalog());await s.login('a.b.c');assert.ok(s.signedIn);assert.deepEqual(await s.catalog(),catalog)
  for(const {url,opts} of requests){assert.ok(url.startsWith('https://central-estudos-preview.onrender.com/'));assert.equal(opts?.method,'GET');assert.equal(opts?.credentials,'omit');assert.equal(opts?.redirect,'error');assert.equal(opts?.headers && (opts.headers as Record<string,string>).Authorization,'Bearer a.b.c');assert.ok(!url.includes('a.b.c'))}
  s.logout();await assert.rejects(s.catalog());assert.equal(requests.length,2)
})
test('invalid credential or denied account never starts session',async()=>{
  let n=0;const s=new Session(async()=>{n++;return new Response('',{status:403})})
  await assert.rejects(s.login('invalid'));assert.equal(n,0)
  await assert.rejects(s.login('a.b.c'));assert.equal(s.signedIn,false)
})
test('logout fences an in-flight login; expired reads invalidate session',async()=>{
  let resolve!:(v:Response)=>void
  const s=new Session(()=>new Promise(r=>{resolve=r}))
  const pending=s.login('a.b.c');s.logout();resolve(auth());await assert.rejects(pending);assert.equal(s.signedIn,false)
  let calls=0;const expired=new Session(async()=>++calls===1?auth():new Response('',{status:401}))
  await expired.login('a.b.c');await assert.rejects(expired.catalog());assert.equal(expired.signedIn,false)
})
test('content routes are restricted to catalog IDs and known formats',async()=>{
  let calls=0;const s=new Session(async()=>{calls++;return auth()});await s.login('a.b.c')
  const m=materialsOf(catalog.collections)[0]
  await assert.rejects(s.content({...m,collection:{...m.collection,id:'../other'}}))
  assert.equal(calls,1)
})
