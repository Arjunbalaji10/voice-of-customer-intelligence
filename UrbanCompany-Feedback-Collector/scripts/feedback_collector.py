"""Offline dataset adapter. Standard library only."""
from import_support import pending_hashes
import argparse, csv, hashlib, importlib.util, io, json, re, sys, types, unicodedata
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ENGINE=ROOT.parent/'voice-of-customer-intelligence'
# Load only the two authorized contract modules; avoid package initialization.
for name in ('engine','engine.etl','engine.ingestion'):
    module=types.ModuleType(name); module.__path__=[]; sys.modules[name]=module
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,path); module=importlib.util.module_from_spec(spec); sys.modules[name]=module; spec.loader.exec_module(module); return module
F=load('engine.etl.feedback',ENGINE/'engine/etl/feedback.py')
load('engine.ingestion.limits',ENGINE/'engine/ingestion/limits.py')
C=load('collector_contract',ENGINE/'engine/ingestion/csv_import.py')
sys.modules['engine.ingestion.csv_import']=C
load('engine.ingestion.language',ENGINE/'engine/ingestion/language.py')
load('engine.ingestion.review_metadata',ENGINE/'engine/ingestion/review_metadata.py')
N=load('collector_normalization',ENGINE/'engine/ingestion/normalize.py')
from import_support import bounded_read, decode_rows, MAX_BYTES, MAX_ROWS, MAX_FILES
COLS=['original_text','external_record_id','source_url','source_created_at','language_code','rating_value','rating_scale_min','rating_scale_max']
MASTER=['platform','record_id','feedback_text','rating','original_date','source_url','language','rating_scale_min','rating_scale_max','dataset_sha256','input_row','metadata_json']
def write_csv(path,cols,rows):
    with path.open('x',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=cols); w.writeheader(); w.writerows(rows)
def validate(path):
    with path.open('rb') as f: result=C.ingest_csv(f,source_id='feedback-collector')
    if result.counts()['rejected'] or result.counts()['duplicate']: raise ValueError(result.counts())
    return result.counts()
def run(manifest,out):
    config=json.loads(bounded_read(manifest,32768).decode('utf-8-sig'))
    if config.get('synthetic') is not True or config.get('strict_contract'):
        from strict_import import run as strict_run
        return strict_run(manifest,out,F,C,N,COLS)
    if not isinstance(config.get('datasets'),list) or not 1 <= len(config['datasets']) <= MAX_FILES: raise ValueError('FILE_COUNT_LIMIT')
    master=[]; compatible=[]; seen=set(); texts=set(); outcomes=[]; omissions=[]; total_bytes=0; total_rows=0
    allowed={'google_play','apple_app_store','kaggle','trustpilot','mouthshut','reddit','youtube'}
    for dataset in config['datasets']:
        source=dataset['source']
        if source not in allowed or dataset.get('permission')!='authorized': raise ValueError('Source must be recognized and dataset explicitly authorized')
        path=manifest.parent/dataset['path']; data=bounded_read(path); fingerprint=hashlib.sha256(data).hexdigest()
        total_bytes+=len(data)
        if total_bytes>MAX_BYTES: raise ValueError('AGGREGATE_BYTES_LIMIT')
        if fingerprint in pending_hashes() or pending_hashes().intersection(dataset.get("metadata", {}).get("derived_from_sha256", [])): raise ValueError('DATASET_AUTHORIZATION_PENDING')
        encoding=dataset.get('encoding','utf-8-sig')
        if encoding not in ('utf-8','utf-8-sig','cp1252','windows-1252'): raise ValueError('Unsupported encoding')
        rows=decode_rows(data,encoding,'mapped',path.suffix)
        mapping=dataset.get('columns',{})
        for number,row in enumerate(rows,1):
            total_rows+=1
            if number>MAX_ROWS or total_rows>MAX_ROWS: raise ValueError('AGGREGATE_ROWS_LIMIT')
            def get(key):
                value=row.get(mapping.get(key,key),''); return '' if value is None else str(value).strip()
            text=' '.join(unicodedata.normalize('NFC',get('feedback_text')).split())
            record=get('record_id') or hashlib.sha256(json.dumps([text,get('original_date'),get('source_url')],ensure_ascii=False).encode()).hexdigest()
            identity=source+':'+record
            diagnostic={'dataset_sha256':fingerprint,'row':number,'source':source}
            if not text: outcomes.append(dict(diagnostic,status='rejected',reason='EMPTY_TEXT')); continue
            if identity in seen or text in texts: outcomes.append(dict(diagnostic,status='duplicate')); continue
            clean=F.redact_model_input(text)
            m=dict(zip(MASTER,[source,identity,clean,get('rating'),get('original_date'),get('source_url'),get('language'),get('rating_scale_min') or str(dataset.get('rating_scale_min','')),get('rating_scale_max') or str(dataset.get('rating_scale_max','')),fingerprint,number,json.dumps(dataset.get('metadata',{}),ensure_ascii=False)]))
            export=dict(zip(COLS,[clean,identity,m['source_url'],m['original_date'],m['language'],m['rating'],m['rating_scale_min'],m['rating_scale_max']]))
            # Optional incompatible references are omitted, never rewritten.
            for field,code in [('source_url','INVALID_SOURCE_URL'),('source_created_at','INVALID_SOURCE_DATE'),('language_code','INVALID_LANGUAGE')]:
                probe={k:'' for k in COLS}; probe['original_text']=clean; probe[field]=export[field]
                try: F.validate_feedback(probe)
                except F.InvalidFeedback as e:
                    export[field]=''; omissions.append(dict(diagnostic,field=field,reason=str(e)))
            try: F.validate_feedback(export)
            except F.InvalidFeedback as e:
                outcomes.append(dict(diagnostic,status='rejected',reason=str(e))); continue
            seen.add(identity); texts.add(text); master.append(m); compatible.append(export); outcomes.append(dict(diagnostic,status='accepted'))
    if not compatible: raise ValueError('No compatible rows')
    buffer=io.StringIO(newline=''); writer=csv.DictWriter(buffer,fieldnames=COLS); writer.writeheader(); writer.writerows(compatible)
    result=C.ingest_csv(io.BytesIO(buffer.getvalue().encode('utf-8')),source_id='feedback-collector')
    if result.counts()['rejected'] or result.counts()['duplicate']: raise ValueError(result.counts())
    paths=[out/'processed/urban_company_master_feedback.csv',out/'processed/engine_compatible_feedback.csv',out/'reports/collection_summary.json']
    if any(p.exists() for p in paths): raise FileExistsError('Output exists; choose a fresh --output directory')
    for p in paths: p.parent.mkdir(parents=True,exist_ok=True)
    write_csv(paths[0],MASTER,master); write_csv(paths[1],COLS,compatible)
    summary={'synthetic':bool(config.get('synthetic',False)),'live_collection_enabled':False,'counts':{s:sum(x['status']==s for x in outcomes) for s in ('accepted','duplicate','rejected')},'outcomes':outcomes,'compatibility_omissions':omissions,'engine_validation':validate(paths[1])}
    with paths[2].open('x',encoding='utf-8') as f: json.dump(summary,f,indent=2)
    print(json.dumps(summary['counts']))
def main():
    p=argparse.ArgumentParser(); sub=p.add_subparsers(dest='command',required=True)
    r=sub.add_parser('run'); r.add_argument('manifest',type=Path); r.add_argument('--output',type=Path,default=ROOT)
    n=sub.add_parser('normalize'); n.add_argument('manifest',type=Path); n.add_argument('--output',type=Path,required=True)
    v=sub.add_parser('validate'); v.add_argument('csv',type=Path)
    a=p.parse_args()
    try:
        if a.command=='normalize':
            from service_normalization import run as normalize_services
            print(json.dumps(normalize_services(a.manifest,a.output,F,N)))
        elif a.command=='run': run(a.manifest,a.output)
        else: print(validate(a.csv))
    except (ValueError, KeyError, TypeError, AttributeError, RecursionError, OSError, csv.Error) as error:
        code = str(error)
        if isinstance(error, UnicodeError): code='CSV_ENCODING'
        elif isinstance(error, json.JSONDecodeError): code='JSON_MALFORMED'
        elif not re.fullmatch(r'[A-Z][A-Z0-9_]*(?::[a-z_]+)?', code): code='IMPORT_FAILED'
        print(json.dumps({'error':code}),file=sys.stderr); return 2
    return 0
if __name__=='__main__': raise SystemExit(main())
