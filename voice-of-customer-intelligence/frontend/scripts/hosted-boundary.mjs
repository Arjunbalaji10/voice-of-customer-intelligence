import {createHash} from 'node:crypto';

export function publicOrigin(value){
 const url=new URL(value||'');
 if(url.username||url.password||url.pathname!=='/'||url.search||url.hash||!(url.protocol==='https:'||(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname))))throw new Error('VOC_APP_ORIGIN must be the canonical HTTPS origin');
 return url.origin;
}
export const publicApis=new Set(['/api/demo/session','/api/demo/upload','/api/demo/discovery','/api/demo/discovery/saved','/api/demo/data','/api/demo/query','/api/demo/questions','/api/demo/research','/api/demo/progress','/api/demo/preloaded','/api/demo/evaluation']);
export function admission({url,method,headers},origin){
 if(headers.host!==new URL(origin).host)return {status:421,error:'Unexpected host'};
 let parsed;try{parsed=new URL(url,origin);}catch{return {status:400,error:'Invalid request'};}
 if(parsed.origin!==origin)return {status:400,error:'Unexpected request origin'};
 const route=parsed.pathname;
 if(route.startsWith('/api/')){
  if(!publicApis.has(route))return {status:404,error:'Unavailable endpoint'};
  if(!['POST','GET','DELETE'].includes(method))return {status:405,error:'Unsupported method'};
  const sameOriginRead=method==='GET'&&headers.origin===undefined&&headers['sec-fetch-site']==='same-origin';
  if((headers.origin!==origin&&!sameOriginRead)||['cross-site','same-site'].includes(headers['sec-fetch-site']))return {status:403,error:'Same-origin request required'};
  const size=headers['content-length'];
  if(size!==undefined&&(!/^\d+$/.test(size)||Number(size)>5242880+131072))return {status:413,error:'Request exceeds upload limit'};
 }else if(!['GET','HEAD'].includes(method))return {status:405,error:'Unsupported method'};
 if(route==='/account'||route==='/login'||route==='/signup'||route.startsWith('/auth/'))return {status:404,error:'Account functionality is not configured'};
 return {status:200,api:publicApis.has(route)};
}
export class PublicRateLimit{
 constructor({windowMs=60000,perSession=180,total=1200,newSession=24,maxKeys=4096,now=Date.now}={}){this.options={windowMs,perSession,total,newSession,maxKeys};this.now=now;this.entries=new Map();this.window=0;this.count=0;this.newCount=0;}
 allow(cookie=''){
  const now=this.now();if(now>=this.window){this.window=now+this.options.windowMs;this.entries.clear();this.count=0;this.newCount=0;}
  if(++this.count>this.options.total)return false;
  const id=/(?:^|;\s*)voc_guest=([a-f0-9]{64})(?:;|$)/.exec(cookie)?.[1];
  if(!id)return ++this.newCount<=this.options.newSession;
  const key=createHash('sha256').update(id).digest('hex');
  if(!this.entries.has(key)&&this.entries.size>=this.options.maxKeys)return false;
  const count=(this.entries.get(key)||0)+1;this.entries.set(key,count);return count<=this.options.perSession;
 }
}
