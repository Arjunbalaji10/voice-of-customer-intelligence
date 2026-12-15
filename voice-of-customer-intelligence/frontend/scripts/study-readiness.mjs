import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,lstat} from 'node:fs/promises';
import path from 'node:path';
import {MANIFEST_SHA256,SNAPSHOT,runtimeEntries} from './artifact-bootstrap.mjs';

const stamp=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs,s.mode].join(':');

// Startup hashes content once. Probes only stat files/directories, never load a
// report, decompress an archive, authenticate, download, or invoke Python.
export function createStudyReadiness({root,manifestPath,expectedManifestHash=MANIFEST_SHA256,statFile=lstat,streamFile=createReadStream,readManifest=readFile}={}){
 let initializing,checking,stamps,parents,activated=false,failed=false;
 const initialize=()=>initializing??=(async()=>{
  try{
   const bytes=await readManifest(manifestPath);
   if(createHash('sha256').update(bytes).digest('hex')!==expectedManifestHash)throw new Error();
   const entries=runtimeEntries(JSON.parse(bytes.toString('utf8')));
   stamps=new Map();parents=new Set();
   for(const entry of entries){
    const file=path.resolve(root,entry.path),relative=path.relative(root,file);
    if(relative.startsWith('..')||path.isAbsolute(relative))throw new Error();
    for(let parent=path.dirname(file);parent!==path.resolve(root);parent=path.dirname(parent)){
     if(!parents.has(parent)){
      const info=await statFile(parent,{bigint:true});
      if(!info.isDirectory()||info.isSymbolicLink())throw new Error();
      parents.add(parent);
     }
    }
    const before=await statFile(file,{bigint:true});
    if(!before.isFile()||before.isSymbolicLink()||before.size!==BigInt(entry.bytes))throw new Error();
    const hash=createHash('sha256');for await(const chunk of streamFile(file))hash.update(chunk);
    if(hash.digest('hex')!==entry.sha256||stamp(await statFile(file,{bigint:true}))!==stamp(before))throw new Error();
    stamps.set(file,stamp(before));
   }
   await checkMetadata();
  }catch{failed=true;throw new Error('Study integrity failed; readiness denied');}
 })();
 const checkMetadata=async()=>{
  for(const parent of parents){const info=await statFile(parent,{bigint:true});if(!info.isDirectory()||info.isSymbolicLink())throw new Error();}
  for(const [file,expected] of stamps){const info=await statFile(file,{bigint:true});if(!info.isFile()||info.isSymbolicLink()||stamp(info)!==expected)throw new Error();}
 };
 const activate=report=>{
  if(failed||!stamps||report?.discovery?.snapshot_id!==SNAPSHOT||report?.analysis?.record_count!==5757||report?.dataset?.type!=='real')throw new Error('Pinned real study unavailable; readiness denied');
  activated=true;
 };
 const check=()=>{
  if(!activated||failed)return Promise.reject(new Error('Study not ready'));
  return checking??=(async()=>{
   try{await checkMetadata();return {status:'ready',snapshot:SNAPSHOT,analyzed_records:5757,artifact_files:stamps.size};}
   catch{failed=true;throw new Error('Study changed; restart required');}
   finally{checking=undefined;}
  })();
 };
 return {initialize,activate,check};
}
