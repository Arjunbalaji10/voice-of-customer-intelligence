export function hostedMode(){return process.env.VOC_HOSTED_APP==='true';}
export function allowedDemoHost(host:string|null){
 if(hostedMode()){
  try{return !!host&&host===new URL(process.env.VOC_APP_ORIGIN||'').host;}catch{return false;}
 }
 return host==='localhost:3000'||host==='127.0.0.1:3000';
}
