import {createHash,randomBytes} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {readFile,mkdir,mkdtemp,lstat,copyFile,rename,rm} from 'node:fs/promises';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createGunzip} from 'node:zlib';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const MANIFEST_SHA256='c80284e156ce917fc07fb9717d7aa64a74c2724de20beebe71a303da0d05e1f2';
export const SNAPSHOT='6c2aa53ea9d3c79e1093b677211989890ca670a37e6592a25e50f3affd4aaac0';
export function verifier(bytes,sha256){
 let size=0;const hash=createHash('sha256');
 return new Transform({transform(chunk,encoding,done){size+=chunk.length;if(size>bytes)return done(new Error('Artifact exceeds pinned size'));hash.update(chunk);done(null,chunk);},flush(done){done(size===bytes&&hash.digest('hex')===sha256?null:new Error('Artifact pin mismatch'));}});
}
async function privateDirectory(root,relative){
 let current=root;
 for(const name of relative.split('/').filter(Boolean)){
  current=path.join(current,name);await mkdir(current,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});
  const info=await lstat(current);if(info.isSymbolicLink()||!info.isDirectory())throw new Error('Unsafe directory');
 }return current;
}
export function artifactConfig(env){
 const url=new URL(env.VOC_ARTIFACT_SUPABASE_URL||'');
 if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.port||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Invalid storage origin');
 const key=env.VOC_ARTIFACT_PUBLISHABLE_KEY?.trim(),email=env.VOC_ARTIFACT_READER_EMAIL?.trim(),password=env.VOC_ARTIFACT_READER_PASSWORD;
 if(!key?.startsWith('sb_publishable_')||!email||!password)throw new Error('Missing storage credential');
 return {url,key,email,password};
}
export function validateManifest(manifest){
 if(manifest.version!==1||manifest.snapshot!==SNAPSHOT||manifest.bucket!=='voc-runtime-private'||manifest.prefix!=='study-6c2aa53e'||!Array.isArray(manifest.entries)||manifest.entries.length!==67)throw new Error('Manifest invalid');
 const paths=new Set();
 for(const e of manifest.entries){
  if(typeof e.path!=='string'||!/^(voice-of-customer-intelligence|UrbanCompany-Feedback-Collector)\/[A-Za-z0-9_./-]+$/.test(e.path)||e.path.split('/').some(p=>p==='..'||p==='.'||!p)||paths.has(e.path)||!/^[a-f0-9]{64}$/.test(e.sha256)||e.object!==e.sha256+'.gz'||!/^[a-f0-9]{64}$/.test(e.compressed_sha256)||!Number.isSafeInteger(e.bytes)||e.bytes<1||e.bytes>30000000||!Number.isSafeInteger(e.compressed_bytes)||e.compressed_bytes<1||e.compressed_bytes>30000000)throw new Error('Manifest entry invalid');
  paths.add(e.path);
 }
}
export function runtimeEntries(manifest){
 validateManifest(manifest);
 return manifest.entries.filter(e=>!e.path.startsWith('voice-of-customer-intelligence/fixtures/'));
}
// Explicit dependencies permit offline tests. No runtime environment switch
// can replace trusted pins, transport, application root or authorization.
export async function provisionArtifacts({env=process.env,manifest,root=path.resolve(process.cwd(),'../..'),fetchImpl=fetch,signal,timeoutMs=180000}={}){
 let staging,phase='authorization',status;
 const deadline=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]);
 try{
  if(env.VOC_PUBLICATION_AUTHORIZED!=='true')throw new Error();
  phase='configuration';const {url,key,email,password}=artifactConfig(env);
  phase='manifest';if(!manifest){const bytes=await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)),'runtime-manifest.json'));if(createHash('sha256').update(bytes).digest('hex')!==MANIFEST_SHA256)throw new Error();manifest=JSON.parse(bytes.toString('utf8'));}const entries=runtimeEntries(manifest);
  phase='filesystem';
  const temporary=await privateDirectory(root,'voice-of-customer-intelligence/.cache/runtime-staging');staging=await mkdtemp(path.join(temporary,'bootstrap-'));
  for(const e of entries){deadline.throwIfAborted();await privateDirectory(root,path.posix.dirname(e.path));}
  phase='authentication';
  const auth=await fetchImpl(new URL('/auth/v1/token?grant_type=password',url),{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(15000)])});
  status=auth.status;if(!auth.ok||!auth.body)throw new Error();
  const chunks=[];let authSize=0;
  for await(const chunk of auth.body){deadline.throwIfAborted();authSize+=chunk.length;if(authSize>65536)throw new Error();chunks.push(chunk);}
  const token=JSON.parse(Buffer.concat(chunks).toString('utf8')).access_token;
  if(typeof token!=='string'||!token||token.length>16384)throw new Error();status=undefined;
  for(const [index,e] of entries.entries()){
   deadline.throwIfAborted();phase='download';
   const objectPath=[manifest.bucket,manifest.prefix,e.object].map(encodeURIComponent).join('/');
   const response=await fetchImpl(new URL('/storage/v1/object/authenticated/'+objectPath,url),{headers:{apikey:key,Authorization:'Bearer '+token,'Accept-Encoding':'identity'},redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(30000)])});
   status=response.status;if(!response.ok||!response.body||response.headers.get('content-encoding'))throw new Error();status=undefined;
   const compressed=path.join(staging,index+'.gz'),expanded=path.join(staging,index+'.verified');
   phase='compressed_integrity';await pipeline(Readable.fromWeb(response.body),verifier(e.compressed_bytes,e.compressed_sha256),createWriteStream(compressed,{flags:'wx',mode:0o600}),{signal:deadline});
   phase='expanded_integrity';await pipeline(createReadStream(compressed),createGunzip(),verifier(e.bytes,e.sha256),createWriteStream(expanded,{flags:'wx',mode:0o600}),{signal:deadline});
   await rm(compressed);
  }
  phase='activation';
  for(const [index,e] of entries.entries()){
   deadline.throwIfAborted();const parent=await privateDirectory(root,path.posix.dirname(e.path));const dest=path.join(parent,path.posix.basename(e.path));
   const info=await lstat(dest).catch(err=>{if(err.code==='ENOENT')return null;throw err;});if(info?.isSymbolicLink()||(info&&!info.isFile()))throw new Error();
   const pending=dest+'.'+randomBytes(8).toString('hex')+'.pending';
   try{await copyFile(path.join(staging,index+'.verified'),pending);deadline.throwIfAborted();await rename(pending,dest);}finally{await rm(pending,{force:true});}
  }
 }catch{
  throw new Error('Artifact provisioning failed ['+(deadline.aborted?'deadline_or_shutdown':phase)+(status?' HTTP '+status:'')+']; readiness denied');
 }finally{if(staging)await rm(staging,{recursive:true,force:true});}
}

