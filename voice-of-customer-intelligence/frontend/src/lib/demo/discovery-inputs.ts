import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, stat, realpath } from "node:fs/promises";
import path from "node:path";
import { LOCAL_FILE_BYTES, LOCAL_BATCH_BYTES } from "./capacity.ts";
import { GuestError } from "./sessions.ts";
async function fingerprint(file: string) {
  const hash = createHash("sha256");
  let size=0;
  for await (const bytes of createReadStream(file)) {
    size+=bytes.length;
    if(size>LOCAL_FILE_BYTES) throw new GuestError("A local source file exceeds 32 MiB.",413);
    hash.update(bytes);
  }
  return hash.digest("hex");
}
export async function discoveryInputs() {
    // These are local runtime assets, never assets to bundle into a deployment.
    const root = await realpath(/* turbopackIgnore: true */ path.resolve(/* turbopackIgnore: true */ process.env.VOC_PRELOADED_DIRECTORY || path.resolve(process.cwd(),"../preloaded")));
    const inspect = async () => {
      const names = (await readdir(root)).filter(name=>name.toLowerCase().endsWith(".csv")).sort();
      if (!names.length) throw new GuestError("No preloaded feedback is available yet.",409);
      if (names.length>32) throw new GuestError("The local batch supports at most 32 CSV files.",413);
      let bytes=0;
      const files=[];
      for (const name of names) {
        const file=path.join(root,name);
        const resolved=await realpath(file);
        if (path.dirname(resolved)!==root) throw new GuestError("Source path leaves the preloaded directory.",400);
        const size=(await stat(file)).size;
        bytes+=size;
        if(size>LOCAL_FILE_BYTES || bytes>LOCAL_BATCH_BYTES) throw new GuestError("Preloaded files exceed the local file budget.",413);
        files.push([name,await fingerprint(file)]);
      }
      return files;
    };
    const code = ["frontend/capacity.json", "fixtures/synthetic/discovery/manifest.json", "../UrbanCompany-Feedback-Collector/scripts/service_normalization.py", "../UrbanCompany-Feedback-Collector/scripts/import_support.py", "../UrbanCompany-Feedback-Collector/config/kaggle_manifest.json"];
    for (const folder of ["engine/ingestion","engine/discovery","engine/classification","engine/etl"]) {
      for (const file of (await readdir(/* turbopackIgnore: true */ path.resolve(/* turbopackIgnore: true */ process.cwd(),"..",folder))).filter(name=>name.endsWith(".py")).sort()) code.push(`${folder}/${file}`);
    }
    const revisions: string[]=[];
    for(const file of code) revisions.push(await fingerprint(path.resolve(/* turbopackIgnore: true */ process.cwd(),"..",file)));
    const keyFor = (files: unknown) => createHash("sha256").update(JSON.stringify([root,files,revisions,new Date().toISOString().slice(0,10)])).digest("hex");
    const key=keyFor(await inspect());
    return {root,key};
}
