import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {validateStudyArtifacts} from './study-artifacts.ts';
import type {GroupedResearch} from './grouped-research.ts';
import type {SourceTransparency} from './source-transparency.ts';
import type {ResearchView} from './research-view.ts';
import type {Descriptive} from './descriptive.ts';

type Presentation={snapshot:string;grouped:GroupedResearch;sources:SourceTransparency;research:ResearchView;descriptive:Descriptive;evaluation:ResearchView['evaluation']};
let cached:{hash:string;value:Presentation}|undefined;
export async function studyPresentation(snapshot:string){
 await validateStudyArtifacts();
 const pins=JSON.parse(await readFile('study-manifest.json','utf8')) as Record<string,string>;
 const file='.cache/task16n-validation/presentation.json';
 if(!cached||cached.hash!==pins[file]){
  const bytes=await readFile(path.resolve(process.cwd(),'..',file));
  const hash=createHash('sha256').update(bytes).digest('hex');
  if(hash!==pins[file])throw new Error('Saved presentation integrity failure');
  cached={hash,value:JSON.parse(bytes.toString('utf8')) as Presentation};
 }
 return cached.value.snapshot===snapshot?cached.value:null;
}
