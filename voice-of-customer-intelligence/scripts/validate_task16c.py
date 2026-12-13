"""Small manually judged development relevance check; never a frozen benchmark replacement."""
import json
from pathlib import Path
from scripts.extract_customer_intelligence import ROOT,read_snapshot
from engine.discovery.research_assistant import make_preloaded,search

def main():
    full,compact,lineage=read_snapshot();blob=(ROOT/lineage["file"]).read_bytes();end=blob.index(b"\n");header=json.loads(blob[:end]);rows=make_preloaded(full,blob[end+1:end+1+header["sizes"][0]])
    cases=[("professional failed to turn up",set()),("reimbursement delayed",{"e7cee6967d197973c86488f412fece2dcd3b51dbe75d783e87caef98ef619f65"}),("hidden extra charges",{"034eca0abf3f75d0d7d68ae8afb5a28612efa05b80a1753d7a1a9f3785be2c88"})]
    results=[]
    for query,irrelevant in cases:
        value=search(rows,{"query":query,"scope":"preloaded","mode":"hybrid","limit":5})
        assert len(value["reviews"])==5
        results.append({"query":query,"precision_at_5":sum(r["id"] not in irrelevant for r in value["reviews"])/5,"judgments":[{"record_id":r["id"],"original_review":r["text"],"relevant":r["id"] not in irrelevant,"basis":"Manually reviewed topical problem evidence; not verification of customer identity. General no-refund policy is not delayed refund; voluntary additional work is not hidden charges."} for r in value["reviews"]]})
    assert search(rows,{"query":"intergalactic quantum rocket launch","scope":"preloaded"})["reviews"]==[]
    output={"privacy":"PRIVATE development review evidence","snapshot":lineage,"method":"Three purposively chosen research questions, top five originals manually reviewed; not independent or representative","cases":results,"mean_precision_at_5":sum(r["precision_at_5"] for r in results)/len(results),"unrelated_query_empty":True,"limitations":"Long comparisons may be thematically relevant without being first-person Urban Company complaints. Negation and nuanced intent remain imperfect. No recall/advanced metrics or frozen evaluation changes."}
    directory=ROOT/"artifacts/research/task16c";directory.mkdir(parents=True,exist_ok=True);(directory/"relevance-validation.json").write_text(json.dumps(output,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"precision_at_5":[r["precision_at_5"] for r in results],"mean":output["mean_precision_at_5"],"unrelated_empty":True}))
if __name__=="__main__":main()
