import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import path from 'node:path';

// The same orchestration is exercised by the offline integration test. Test
// dependencies are passed as functions; no deployed test/bypass environment flag.
export async function startHosted({env=process.env,publicOrigin,admission,PublicRateLimit,artifactConfig,provision,validateArtifacts,loadSaved,checkPython,createApp,snapshot,activateReadiness,checkReadiness,signal,listenHost='127.0.0.1',log=console.info}){
 let phase='canonical_origin',server,app;
 const run=async(name,work)=>{phase=name;signal?.throwIfAborted();log('Hosting startup: '+name);return work();};
 try{
  const origin=await run('canonical_origin',()=>publicOrigin(env.VOC_APP_ORIGIN));
  phase='authorization';
  const local=new URL(origin).protocol==='http:'&&new URL(origin).hostname==='127.0.0.1';
  // Public hosting still requires documented publication and transfer decisions.
  if(!local&&(env.VOC_PUBLICATION_AUTHORIZED!=='true'||env.VOC_PRIVATE_ARTIFACT_TRANSFER_AUTHORIZED!=='true'||env.VOC_ARTIFACT_SOURCE!=='storage'))throw new Error('Publication authorization required');
  phase='configuration';const port=Number(env.PORT||10000);
  if((local&&new URL(origin).port!==String(port))||!Number.isInteger(port)||port<1||port>65535)throw new Error();
  const host=local?listenHost:'0.0.0.0';
  const source=env.VOC_ARTIFACT_SOURCE||'local';
  if(!['local','storage'].includes(source))throw new Error();
  if(source==='storage'){
   if(env.VOC_PRIVATE_ARTIFACT_TRANSFER_AUTHORIZED!=='true'||env.VOC_PUBLICATION_AUTHORIZED!=='true')throw new Error();
   artifactConfig(env);
  }
  env.VOC_ORIGINAL_HOSTED='true';env.VOC_APP_ORIGIN=origin;env.VOC_HOSTED_TOKEN=randomBytes(32).toString('hex');
  env.VOC_GROQ_EXTERNAL_ENABLED='false';env.VOC_GUEST_CONCURRENT='1';
  env.VOC_REAL_ONLY='true';env.VOC_LOCAL_DEMO='true';
  env.VOC_ANALYSIS_STORE_DIRECTORY=path.resolve(process.cwd(),'../.cache/task16n-validation');
  await run('python_preflight',checkPython);
  await run('private_artifacts',()=>provision({env,signal}));
  await run('study_integrity',validateArtifacts);
  let report;
  await run('saved_study',async()=>{
   const saved=await loadSaved();
   if(!saved||saved.bundle.result.report.discovery.snapshot_id!==snapshot||saved.bundle.result.report.analysis.record_count!==5757)throw new Error();
   report=saved.bundle.result.report;
  });
  await run('application_prepare',async()=>{app=await createApp({dev:false,hostname:host,port});await app.prepare();});
  await activateReadiness(report);
  const handle=app.getRequestHandler(),rates=new PublicRateLimit();let draining=false,stopping;
  server=createServer((req,res)=>{
   if(draining){res.writeHead(503);return res.end();}
   delete req.headers['x-voc-loopback'];delete req.headers['x-voc-hosted'];
   const gate=admission(req,origin);
   if(gate.status!==200){res.writeHead(gate.status,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({error:gate.error}));}
   if(req.url==='/healthz'){
    let timer;
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Readiness timeout')),2000);timer.unref();});
    return Promise.race([Promise.resolve().then(checkReadiness),deadline]).then(value=>{res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));}).catch(()=>{res.writeHead(503,{'Cache-Control':'no-store'});res.end();}).finally(()=>clearTimeout(timer));
   }
   if(gate.api&&!rates.allow(req.headers.cookie)){res.writeHead(429,{'Retry-After':'60'});return res.end('{"error":"Request rate limit reached"}');}
   req.headers['x-voc-hosted']=env.VOC_HOSTED_TOKEN;
   if(gate.api&&req.method==='GET'&&!req.headers.origin)req.headers.origin=origin;
   for(const name of ['forwarded','x-forwarded-for','x-forwarded-host','x-forwarded-proto'])delete req.headers[name];
   if(gate.api)res.setHeader('Cache-Control','private, no-store');
   Promise.resolve().then(()=>handle(req,res)).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end();});
  });
  server.requestTimeout=195000;server.headersTimeout=10000;server.maxConnections=32;
  const stop=()=>stopping??=(async()=>{
   draining=true;
   globalThis.vocGuestSessions?.shutdown?.();
   const force=setTimeout(()=>server.closeAllConnections(),25000);force.unref();
   try{await new Promise(resolve=>server.close(resolve));await app.close();}
   finally{clearTimeout(force);}
  })();
  await run('listen',()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,()=>{server.removeListener('error',reject);resolve();});}));
  signal?.addEventListener('abort',()=>{void stop().catch(()=>{});},{once:true});
  if(signal?.aborted){await stop();throw new Error();}
  log('Hosting startup: ready');return {server,stop};
 }catch(error){
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
  if(app)await app.close().catch(()=>{});
  if(phase==='authorization')throw new Error('Private study publication/transfer authorization unresolved; readiness denied.');
  // Only the bootstrap's own sanitized, stage-specific errors are exposed.
  if(phase==='private_artifacts'&&/^Artifact provisioning failed \[[a-z_]+(?: HTTP \d{3})?\]; readiness denied$/.test(error.message))throw error;
  throw new Error('Hosting startup failed ['+phase+']; readiness denied');
 }
}
