import test from 'node:test'
import assert from 'node:assert/strict'
import {LabSession} from '../src/lab.ts'
const base='https://central-estudos-lab.onrender.com'
test('lab exchanges Google token, uses opaque bearer and idempotency key, revokes on logout',async()=>{
 const calls:{path:string;opts?:RequestInit}[]=[]
 const s=new LabSession(base,async(url,opts)=>{calls.push({path:String(url),opts});const v=String(url).endsWith('/auth/session')?{authenticated:true,email:'test@example.invalid',session_token:'opaque',mode:'synthetic-write-lab'}:{id:'00000000-0000-4000-8000-000000000001',status:'queued'};return new Response(JSON.stringify(v),{status:200})})
 await s.login('a.b.c');await s.submit('/disciplinas',{name:'Teste'},'same-key');s.logout();assert.equal(s.signedIn,false);await assert.rejects(s.catalog())
 assert.equal(new Headers(calls[0].opts?.headers).get('Authorization'),'Bearer a.b.c');assert.equal(new Headers(calls[1].opts?.headers).get('Authorization'),'Bearer opaque');assert.equal(new Headers(calls[1].opts?.headers).get('Idempotency-Key'),'same-key');assert.equal(calls[2].path,base+'/auth/logout')
})
test('reject arbitrary hosts and insecure origin',()=>{assert.throws(()=>new LabSession('http://central-estudos-lab.onrender.com'));assert.throws(()=>new LabSession('https://example.org'))})
