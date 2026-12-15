import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';

const verified=new Map<string,string>();
let checking:Promise<void>|undefined;
const stamp=(info:Awaited<ReturnType<typeof stat>>)=>JSON.stringify([info.size,info.mtimeMs,info.ctimeMs]);

export async function validateStudyArtifacts(){
 if(checking)return checking;
 checking=(async()=>{
  const pins=JSON.parse(await readFile(path.resolve(process.cwd(),'study-manifest.json'),'utf8')) as Record<string,string>;
  for(const [name,expected] of Object.entries(pins)){
   const file=path.resolve(process.cwd(),'..',name);
   const before=stamp(await stat(file));
   const key=expected+before;
   if(verified.get(file)===key)continue;
   const hash=createHash('sha256');
   for await(const chunk of createReadStream(file))hash.update(chunk);
   if(hash.digest('hex')!==expected||stamp(await stat(file))!==before)throw new Error('Approved local study artifact integrity failure');
   verified.set(file,key);
  }
 })();
 try{await checking;}finally{checking=undefined;}
}
