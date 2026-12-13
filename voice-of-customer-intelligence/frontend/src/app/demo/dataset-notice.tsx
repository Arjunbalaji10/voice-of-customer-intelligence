import { datasetLabel, type DatasetContext } from "../../lib/demo/dataset";
export default function DatasetNotice({ dataset, title = "Dataset context" }: { dataset?: DatasetContext; title?: string }) {
  return <section className="voc-panel" aria-label={title}><h3>{title}</h3><p><strong>{datasetLabel(dataset)}</strong></p>
    {dataset?.sources?.map((s, i) => <p key={i}>Declared source: {s.source}{s.authorization_status === "independently_verified" ? " ? independently verified processing rights" : s.authorization_status === "user_declared" ? " ? user-declared processing rights" : ""}{s.provenance && ` · provenance: ${s.provenance}`}{s.permission_reference && ` · processing permission reference: ${s.permission_reference}`}</p>)}
    {dataset?.date_coverage && <p>Recorded source date range: {dataset.date_coverage.start ?? "Unknown"} to {dataset.date_coverage.end ?? "Unknown"}. {dataset.date_coverage.scope}. {dataset.date_coverage.excluded_from_exact_trends} records excluded from exact-instant trends.</p>}
    {dataset?.role_coverage && <p>Declared role coverage: {dataset.role_coverage.customer} customer · {dataset.role_coverage.service_professional} service professional · {dataset.role_coverage.unknown} unknown. All roles included; {dataset.role_exclusions} role exclusions.</p>}
    {dataset?.limitations?.map(text => <small key={text}>{text} </small>)}
  </section>;
}
