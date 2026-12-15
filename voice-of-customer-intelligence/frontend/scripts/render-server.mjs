import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {publicOrigin,admission,PublicRateLimit} from './hosted-boundary.mjs';
import {artifactConfig,provisionArtifacts,SNAPSHOT} from './artifact-bootstrap.mjs';
import {startHosted} from './hosted-startup.mjs';
import {createStudyReadiness} from './study-readiness.mjs';

const controller=new AbortController();
let running;
const stop=()=>{
 controller.abort();
 const timer=setTimeout(()=>process.exit(1),25000);timer.unref();
 Promise.resolve(running?.stop()).then(()=>{if(running)process.exit(0);}).catch(()=>process.exit(1));
};
process.once('SIGINT',stop);process.once('SIGTERM',stop);
const root=fileURLToPath(new URL('../../..',import.meta.url));
const readiness=createStudyReadiness({root,manifestPath:fileURLToPath(new URL('./runtime-manifest.json',import.meta.url))});
try{
 running=await startHosted({publicOrigin,admission,PublicRateLimit,artifactConfig,
  snapshot:SNAPSHOT,signal:controller.signal,
  provision:options=>process.env.VOC_ARTIFACT_SOURCE==='storage'?provisionArtifacts(options):Promise.resolve(),
  validateArtifacts:readiness.initialize,activateReadiness:readiness.activate,checkReadiness:readiness.check,
  checkPython:async()=>{await promisify(execFile)(process.env.VOC_PYTHON_PATH||'python',['-c','import sys; assert sys.version_info >= (3, 11)'],{timeout:15000,windowsHide:true,maxBuffer:65536,signal:controller.signal});},
  loadSaved:async()=>{
   const {loadAnalysis}=await import('../src/lib/demo/persistent-analysis.ts');
   const {studyPresentation}=await import('../src/lib/demo/study-presentation.ts');
   const saved=await loadAnalysis();
   if(!saved||!await studyPresentation(saved.bundle.result.report.discovery.snapshot_id))throw new Error();
   return saved;
  },
  createApp:async options=>{if(process.env.TMPDIR){const {mkdir}=await import('node:fs/promises');await mkdir(process.env.TMPDIR,{recursive:true,mode:0o700});}const {default:next}=await import('next');return next(options);}
 });
}catch(error){console.error(error.message);process.exitCode=controller.signal.aborted?0:1;}
