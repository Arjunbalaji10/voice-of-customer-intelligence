import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import next from 'next';
import capacity from '../capacity.json' with {type:'json'};
import {publicOrigin,admission,PublicRateLimit} from './hosted-boundary.mjs';

const repository=fileURLToPath(new URL('../..',import.meta.url));
const origin=publicOrigin(process.env.VOC_APP_ORIGIN);
const port=Number(process.env.PORT||10000);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT');
process.env.VOC_APP_ORIGIN=origin;
process.env.VOC_HOSTED_APP='true';
process.env.VOC_HOSTED_TOKEN=randomBytes(32).toString('hex');
process.env.VOC_GROQ_EXTERNAL_ENABLED='false';
process.env.VOC_GUEST_SESSIONS??='8';
process.env.VOC_GUEST_CONCURRENT='1';
process.env.VOC_PRELOADED_DIRECTORY=path.join(repository,'fixtures/synthetic/discovery');
process.env.VOC_ANALYSIS_STORE_DIRECTORY=path.join(repository,'.cache/hosted-unused');
process.env.VOC_PYTHON_PATH??=path.join(repository,'.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
if(!existsSync(process.env.VOC_PYTHON_PATH))throw new Error('VOC_PYTHON_PATH must identify an installed Python executable');
if(process.env.TMPDIR)await mkdir(process.env.TMPDIR,{recursive:true,mode:0o700});
const app=next({dev:false,hostname:new URL(origin).hostname,port});
await app.prepare();
const handle=app.getRequestHandler();
const rates=new PublicRateLimit();
const server=createServer((req,res)=>{
 delete req.headers['x-voc-loopback'];delete req.headers['x-voc-hosted'];
 const gate=admission(req,origin);
 if(gate.status!==200){res.writeHead(gate.status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:gate.error}));return;}
 if(req.url==='/healthz'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end('{"status":"ready","mode":"hosted"}');return;}
 if(gate.api&&!rates.allow(req.headers.cookie)){res.writeHead(429,{'Content-Type':'application/json','Cache-Control':'no-store','Retry-After':'60'});res.end('{"error":"Request rate limit reached. Retry later."}');return;}
 req.headers['x-voc-hosted']=process.env.VOC_HOSTED_TOKEN;
 // Browsers omit Origin on same-origin GET. Admission already checked Fetch Metadata.
 if(gate.api&&req.method==='GET'&&!req.headers.origin)req.headers.origin=origin;
 // Forwarding headers never supply authorization, public origin or client identity.
 delete req.headers.forwarded;delete req.headers['x-forwarded-host'];delete req.headers['x-forwarded-for'];delete req.headers['x-forwarded-proto'];
 if(gate.api)res.setHeader('Cache-Control','private, no-store');
 Promise.resolve(handle(req,res)).catch(()=>{if(!res.headersSent){res.writeHead(500,{'Content-Type':'application/json'});res.end('{"error":"Request failed"}');}else res.destroy();});
});
server.requestTimeout=capacity.client_ms+5000;server.headersTimeout=10000;server.maxConnections=32;server.maxRequestsPerSocket=100;
server.listen(port,'0.0.0.0',()=>console.log('Hosted application listening on configured PORT'));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{globalThis.vocGuestSessions?.shutdown?.();server.close(()=>process.exit(0));setTimeout(()=>process.exit(1),10000).unref();});
