import {test} from 'node:test';
import assert from 'node:assert/strict';
import {admission,publicOrigin,PublicRateLimit} from '../scripts/hosted-boundary.mjs';
import {localDemoAllowed} from '../src/lib/demo/local.ts';
import {sessionCookie,GuestSessions} from '../src/lib/demo/sessions.ts';

test('public boundary requires canonical host, exact origin and bounded requests',()=>{
 const origin=publicOrigin('https://demo.example.test');
 const request={url:'/api/demo/session',method:'POST',headers:{host:'demo.example.test',origin}};
 assert.equal(admission(request,origin).status,200);
 assert.equal(admission({...request,method:'GET',headers:{host:'demo.example.test','sec-fetch-site':'same-origin'}},origin).status,200);
 assert.equal(admission({...request,method:'GET',headers:{host:'demo.example.test'}},origin).status,403);
 assert.equal(admission({...request,headers:{...request.headers,host:'evil.test'}},origin).status,421);
 assert.equal(admission({...request,headers:{...request.headers,origin:'https://evil.test'}},origin).status,403);
 assert.equal(admission({...request,headers:{...request.headers,'sec-fetch-site':'cross-site'}},origin).status,403);
 assert.equal(admission({...request,url:'/api/demo/analyze'},origin).status,404);
 assert.equal(admission({...request,url:'/api/health/supabase'},origin).status,404);
 assert.equal(admission({...request,headers:{...request.headers,'content-length':'99999999'}},origin).status,413);
 assert.throws(()=>publicOrigin('https://demo.example.test/other'));
 assert.throws(()=>publicOrigin('http://public.example.test'));
});
test('rate limiting is bounded and expires',()=>{
 let now=0;const limits=new PublicRateLimit({perSession:2,total:4,newSession:1,now:()=>now});
 assert.equal(limits.allow(),true);assert.equal(limits.allow(),false);
 const cookie='voc_guest='+'a'.repeat(64);assert.equal(limits.allow(cookie),true);assert.equal(limits.allow(cookie),true);assert.equal(limits.allow(cookie),false);
 now=60001;assert.equal(limits.allow(cookie),true);
});
test('hosted gate requires server admission token and Secure cookies; sessions do not cross',()=>{
 const previous={mode:process.env.VOC_HOSTED_APP,origin:process.env.VOC_APP_ORIGIN,token:process.env.VOC_HOSTED_TOKEN};
 try{
  process.env.VOC_HOSTED_APP='true';process.env.VOC_APP_ORIGIN='https://demo.example.test';process.env.VOC_HOSTED_TOKEN='test-only-server-token';
  const make=(token:string)=>new Request('https://demo.example.test/api/demo/session',{method:'POST',headers:{host:'demo.example.test',origin:'https://demo.example.test','x-voc-hosted':token}});
  assert.equal(localDemoAllowed(make('attacker-token')),false);assert.equal(localDemoAllowed(make('test-only-server-token')),true);
  assert.match(sessionCookie('a'.repeat(64)),/; Secure$/);
  const sessions=new GuestSessions();const one=sessions.create(),two=sessions.create();sessions.setResearch(one,'private-one');assert.equal(sessions.research(two),undefined);assert.throws(()=>sessions.read('0'.repeat(64)));sessions.shutdown();assert.throws(()=>sessions.read(one));
 }finally{
  for(const [key,value] of Object.entries({VOC_HOSTED_APP:previous.mode,VOC_APP_ORIGIN:previous.origin,VOC_HOSTED_TOKEN:previous.token})){if(value===undefined)delete process.env[key];else process.env[key]=value;}
 }
});
