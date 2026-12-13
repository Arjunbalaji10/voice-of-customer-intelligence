import { MAX_ROWS } from "./capacity.ts";
import type { DatasetContext } from "./dataset.ts";
type Evidence = { record_id: string; quote: string };
type Cluster = {
  cluster_id: string; label: string; frequency: number; complaint_count: number;
  trend: { recent_count: number; prior_count: number; recent_denominator: number; prior_denominator: number; emerging_candidate: boolean; status: string };
  recommendation: { action: string; evidence_record_ids: string[] } | null;
  representative_feedback: Evidence[];
};
export type Report = {
  customer_research?: {
    service_mentions?: Record<string, number>;
    analyzed_records: number; unsupported_language_records: number; potential_repeated_content_records: number;
    source_denominators: Record<string, number>; language_coverage: Record<string, number>; repeat_evidence: Record<string, number>;
    geography: string; recency: { start: string | null; end: string | null; unknown_exact_dates: number }; limitations: string[];
    questions: { key: string; question: string; summary: string; supporting_records: number; opportunity: string | null;
      contrasting_record_ids: string[]; source_coverage: { source: string; matched: number; denominator: number }[];
      evidence: { record_id: string; original_quote: string; sources: string[]; service_categories: string[] }[] }[];
  };
  dataset?: DatasetContext;
  storage?: "session-v1"; revision?: string;
  contract_version: string;
  collection: { counts: { inserted: number; duplicate: number; rejected: number } };
  analysis: { record_count?: number; complaint_count?: number; status: string; records: { record_id: string; model_input: string; customer_role?: string; review_date?: { original: string | null; local: string | null; precision: string; timezone: string | null; trend_eligible: boolean }; complaints?: { aspects: unknown[] } }[]; errors: unknown[]; sentiment_counts: Record<string, number>; model: { limitations: string } };
  discovery: { snapshot_id?: string; root_cause?: RootCause; clusters: Cluster[]; frequency_scope: string; windows?: { recent_start: string; prior_start: string; end_exclusive: string } };
  performance: { wall_seconds: number; peak_traced_mib: number };
  search?: (Evidence & { similarity: number })[];
};

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function count(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value) && value >= 0; }
function text(value: unknown): value is string { return typeof value === "string" && value.length <= 20000; }
function evidence(value: unknown): value is Evidence { return object(value) && text(value.record_id) && text(value.quote); }
function datasetContext(value: unknown, total: number) {
  if (!object(value) || (value.type !== "real" && value.type !== "synthetic") || value.independently_verified !== false || !Array.isArray(value.sources) || value.sources.length > MAX_ROWS || !object(value.role_coverage) || !object(value.date_coverage) || !Array.isArray(value.limitations) || value.limitations.length > 10 || !value.limitations.every(text)) return false;
  if (!value.sources.every(s => object(s) && typeof s.source === "string" && Array.from(s.source).length <= 200 && (s.lifecycle_status === undefined || ["development", "pending_review", "approved_for_experimentation", "approved_for_research", "rejected"].includes(s.lifecycle_status as string)) && (s.usage_scope === undefined || ["experimentation", "research"].includes(s.usage_scope as string)) && (s.authorization_status === undefined || s.authorization_status === "user_declared" || s.authorization_status === "independently_verified") && (s.sha256 === undefined || (typeof s.sha256 === "string" && /^[a-f0-9]{64}$/.test(s.sha256))) && ["provenance", "permission_reference"].every(k => s[k] === undefined || s[k] === null || (typeof s[k] === "string" && (s[k] as string).length <= 2000)))) return false;
  const count = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= total;
  const roles = ["customer", "service_professional", "unknown"].map(k => value.role_coverage && (value.role_coverage as Record<string, unknown>)[k]);
  if (!roles.every(count) || roles.reduce<number>((sum, n) => sum + Number(n), 0) !== total || value.role_exclusions !== 0) return false;
  const dates = value.date_coverage;
  return count(dates.known_source_dates) && count(dates.exact_instants) && count(dates.excluded_from_exact_trends) && Number(dates.exact_instants) + Number(dates.excluded_from_exact_trends) === total && [dates.start, dates.end].every(v => v === null || (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v))) && text(dates.scope);
}
export function isReport(value: unknown): value is Report {
  if (object(value) && value.storage !== undefined) return false;
  if (!object(value) || value.contract_version !== "1" || !object(value.collection) || !object(value.collection.counts) || !object(value.analysis) || !object(value.discovery) || !object(value.performance)) return false;
  const { collection, analysis, discovery, performance } = value;
  if (!object(collection.counts) || ![collection.counts.inserted, collection.counts.duplicate, collection.counts.rejected].every(count)) return false;
  if (!text(analysis.status) || !object(analysis.model) || !text(analysis.model.limitations) || !object(analysis.sentiment_counts) || !Object.values(analysis.sentiment_counts).every(count) || !Array.isArray(analysis.errors) || !Array.isArray(analysis.records)) return false;
  if (!analysis.records.every(r => object(r) && text(r.record_id) && text(r.model_input))) return false;
  if (!analysis.records.every(r => object(r) && (r.complaints === undefined || (object(r.complaints) && Array.isArray(r.complaints.aspects))))) return false;
  const records: { record_id: string; model_input: string; complaints?: { aspects: unknown[] } }[] = analysis.records;
  const ids = new Set(records.map(r => r.record_id));
  if (value.dataset !== undefined && !datasetContext(value.dataset, records.length)) return false;
  if (ids.size !== records.length) return false;
  if (!count(performance.wall_seconds) || !count(performance.peak_traced_mib) || !text(discovery.frequency_scope) || !Array.isArray(discovery.clusters)) return false;
  if (discovery.windows !== undefined && (!object(discovery.windows) || ![discovery.windows.recent_start, discovery.windows.prior_start, discovery.windows.end_exclusive].every(text))) return false;
  if (discovery.clusters.length > 50 || !discovery.clusters.every(c => {
    if (!object(c) || !text(c.cluster_id) || !text(c.label) || !count(c.frequency) || !count(c.complaint_count) || !object(c.trend) || !Array.isArray(c.representative_feedback)) return false;
    if (![c.trend.recent_count, c.trend.prior_count, c.trend.recent_denominator, c.trend.prior_denominator].every(count) || typeof c.trend.emerging_candidate !== "boolean" || !text(c.trend.status)) return false;
    if (!c.representative_feedback.every(e => evidence(e) && ids.has(e.record_id) && records.some(r => r.record_id === e.record_id && r.model_input.includes(e.quote)))) return false;
    return c.recommendation === null || (object(c.recommendation) && text(c.recommendation.action) && Array.isArray(c.recommendation.evidence_record_ids) && c.recommendation.evidence_record_ids.length >= 3 && c.recommendation.evidence_record_ids.every(id => ids.has(id)));
  })) return false;
  if (discovery.root_cause !== undefined && !validRootCause(discovery.root_cause, discovery.snapshot_id, discovery.clusters, records)) return false;
  return value.search === undefined || (Array.isArray(value.search) && value.search.length <= 8 && value.search.every(e => object(e) && count(e.similarity) && evidence(e) && ids.has(e.record_id) && records.some(r => r.record_id === e.record_id && r.model_input.includes(e.quote))));
}


export function dashboardMetrics(report: Report) {
  return {
    total: report.collection.counts.inserted,
    positive: report.analysis.sentiment_counts.positive ?? 0,
    negative: report.analysis.sentiment_counts.negative ?? 0,
    complaints: report.storage === "session-v1" ? report.analysis.complaint_count! : report.analysis.records.every(r => r.complaints !== undefined)
      ? report.analysis.records.filter(r => r.complaints!.aspects.length > 0).length : null,
    clusters: report.discovery.clusters.length,
  };
}

export function analyzedCount(report: Report) { return report.storage === "session-v1" ? report.analysis.record_count! : report.analysis.records.length; }

// A distinct transport contract. Full reports retain their original validator.
export function isDashboard(value: unknown): value is Report {
  if (!object(value) || value.storage !== "session-v1") return isReport(value);
  if (!object(value.analysis) || !object(value.discovery) || !object(value.collection) || !object(value.collection.counts)) return false;
  const total = value.analysis.record_count;
  if (!Number.isSafeInteger(total) || Number(total) < 0 || Number(total) > MAX_ROWS || !count(value.analysis.complaint_count) || value.analysis.complaint_count > Number(total) || !Array.isArray(value.analysis.records) || value.analysis.records.length > Number(total)) return false;
  if (!object(value.analysis.sentiment_counts) || Object.values(value.analysis.sentiment_counts).reduce<number>((sum, n) => sum + (count(n) ? n : NaN), 0) !== total || value.collection.counts.inserted !== total) return false;
  const root = value.discovery.root_cause;
  if (value.dataset !== undefined && !datasetContext(value.dataset, Number(total))) return false;
  if (!isReport({ ...value, storage: undefined, dataset: undefined, discovery: { ...value.discovery, root_cause: undefined } })) return false;
  if (root !== undefined) {
    if (!object(root) || root.schema_version !== "root-cause-v1" || root.snapshot_id !== value.discovery.snapshot_id || !Array.isArray(root.issues) || root.issues.length > 50 || !text(root.methodology) || !text(root.limitations)) return false;
    for (const issue of root.issues) {
      if (!object(issue) || !validPriority(issue.priority) || !Array.isArray(issue.factors) || issue.factors.length > 8 || !Array.isArray(issue.hypotheses) || !Array.isArray(issue.verification_actions)) return false;
      for (const factor of issue.factors) {
        if (!object(factor) || !Array.isArray(factor.evidence) || factor.evidence.length > 8) return false;
        for (const e of factor.evidence) {
          if (!object(e) || !Number.isInteger(e.start) || !Number.isInteger(e.end)) return false;
          const record = value.analysis.records.find(r => object(r) && r.record_id === e.record_id);
          if (!object(record) || typeof record.model_input !== "string" || Array.from(record.model_input).slice(Number(e.start), Number(e.end)).join("") !== e.quote) return false;
        }
      }
    }
  }
  return true;
}
export function filterClusters(report: Report, query: string, mode: string, sort: string) {
  return report.discovery.clusters.filter(c =>
    (mode !== "emerging" || c.trend.emerging_candidate) &&
    (mode !== "recurring" || c.complaint_count >= 3) &&
    (mode !== "complaints" || c.complaint_count > 0) &&
    `${c.label} ${c.representative_feedback.map(e => e.quote).join(" ")}`.toLowerCase().includes(query.trim().toLowerCase())
  ).sort((a, b) => sort === "label" ? a.label.localeCompare(b.label) :
    sort === "recent" ? b.trend.recent_count - a.trend.recent_count :
    sort === "frequency" ? b.frequency - a.frequency : b.complaint_count - a.complaint_count);
}
export type RootSpan = {
  issue_id: string; record_id: string; start: number; end: number; quote: string;
  attribution: "customer" | "another_party"; assertion: "affirmed" | "negated" | "speculative";
};
type Strength = "contested" | "insufficient_evidence" | "limited_reported_evidence" | "repeated_reported_factor";
type RootFactor = {
  factor_id: string; category: string; evidence: RootSpan[]; support_count: number;
  supporting_record_ids: string[]; cited_count: number; evidence_capped: boolean; evidence_strength: Strength;
};
type RootLink = { factor_ids: string[]; supporting_record_ids: string[]; requires_human_review: true };
type RootHypothesis = RootLink & {
  hypothesis_id: string; explanation: string; evidence_strength: Strength; alternatives: string[]; limitations: string;
};
type RootAction = RootLink & {
  hypothesis_id: string | null; business_function: string; investigation_step: string;
  verification_indicator: string; conditional_corrective_action: string | null;
};
type Signal = "frequency" | "growth" | "severity" | "recurrence";
export type RootCause = {
  schema_version: "root-cause-v1"; configuration_id: string; snapshot_id: string;
  evidence_cap_per_factor: number; methodology: string; limitations: string;
  issues: {
    issue_id: string; affected_feedback_count: number; status: "findings_available" | "contested" | "insufficient_evidence";
    factor_coverage: { records: number; share: number };
    priority: { score: number; components: Record<Signal, number | null>; available_weights: Partial<Record<Signal, number>>;
      missing_signals: Signal[]; provisional: boolean };
    factors: RootFactor[]; hypotheses: RootHypothesis[]; verification_actions: RootAction[];
  }[];
};

const categories = ["technician_unavailability", "scheduling_conflict", "communication_failure",
  "refund_processing_delay", "pricing_discrepancy", "service_quality_problem", "booking_app_failure", "support_escalation_failure"];
const weights = { frequency: 55, growth: 20, severity: 15, recurrence: 10 } as const;
const signals = Object.keys(weights) as Signal[];

function distinctStrings(value: unknown, max: number): value is string[] {
  return Array.isArray(value) && value.length <= max && value.every(v => text(v) && v.length > 0) && new Set(value).size === value.length;
}

function templateKey(quote: string) {
  return quote.normalize("NFC").toLowerCase().replace(/^\[synthetic\]\s*/, "")
    .replace(/\s+this was my .+ in demo area \p{Nd}+\.?$/u, "")
    .replace(/\p{Nd}+/gu, "0").replace(/[^\p{L}\p{N}_]+/gu, " ").trim();
}

function validPriority(value: unknown) {
  if (!object(value) || !count(value.score) || value.score > 100 || !object(value.components) ||
      !object(value.available_weights) || !distinctStrings(value.missing_signals, 4)) return false;
  let weighted = 0;
  let available = 0;
  for (const signal of signals) {
    const v = value.components[signal];
    if (v === null) {
      if (!value.missing_signals.includes(signal) || signal in value.available_weights) return false;
    } else {
      if (!count(v) || v > 1 || value.missing_signals.includes(signal) || value.available_weights[signal] !== weights[signal]) return false;
      weighted += v * weights[signal];
      available += weights[signal];
    }
  }
  return value.components.severity === null && count(value.components.frequency) &&
    value.missing_signals.every(signal => signals.includes(signal as Signal)) &&
    value.provisional === (available !== 100) && Math.abs(value.score - 100 * weighted / available) <= .000051;
}

function validRootCause(value: unknown, snapshot: unknown, clusters: unknown[], records: Report["analysis"]["records"]) {
  if (!object(value) || value.schema_version !== "root-cause-v1" || typeof snapshot !== "string" ||
      value.snapshot_id !== snapshot || typeof value.configuration_id !== "string" ||
      !/^[a-f0-9]{64}$/.test(value.configuration_id) || !text(value.methodology) || !text(value.limitations) ||
      value.evidence_cap_per_factor !== 8 || !Array.isArray(value.issues) || value.issues.length > 50) return false;
  const byId = new Map(records.map(record => [record.record_id, record]));
  const seen = new Set();
  return value.issues.every(issue => {
    if (!object(issue) || !text(issue.issue_id) || seen.has(issue.issue_id) || !validPriority(issue.priority) ||
        !Array.isArray(issue.factors) || issue.factors.length > 8 || !Array.isArray(issue.hypotheses) ||
        issue.hypotheses.length > 8 || !Array.isArray(issue.verification_actions) || issue.verification_actions.length > 8) return false;
    seen.add(issue.issue_id);
    const cluster = clusters.find(c => object(c) && c.cluster_id === issue.issue_id);
    if (!object(cluster) || !distinctStrings(cluster.record_ids, MAX_ROWS) || !text(cluster.topic_id)) return false;
    const cohort = new Map(cluster.record_ids.flatMap(id => {
      const record = byId.get(id);
      const complaints: unknown = record?.complaints;
      if (!record || !object(complaints) || !Array.isArray(complaints.topic_ids) ||
          !complaints.topic_ids.includes(cluster.topic_id) || !Array.isArray(complaints.aspects) || !complaints.aspects.length) return [];
      return [[id, record] as const];
    }));
    if (cohort.size < 3 || issue.affected_feedback_count !== cohort.size || cluster.complaint_count !== cohort.size ||
        !object(issue.factor_coverage) || !Number.isInteger(issue.factor_coverage.records) ||
        !count(issue.factor_coverage.records) || issue.factor_coverage.records > cohort.size ||
        issue.factor_coverage.share !== issue.factor_coverage.records / cohort.size) return false;

    const supportByFactor = new Map<string, string[]>();
    let contested = false;
    for (const factor of issue.factors) {
      if (!object(factor) || typeof factor.category !== "string" || !categories.includes(factor.category) ||
          factor.factor_id !== `${issue.issue_id}:${factor.category}` || supportByFactor.has(factor.factor_id) ||
          !distinctStrings(factor.supporting_record_ids, 8) || factor.support_count !== factor.supporting_record_ids.length ||
          !Array.isArray(factor.evidence) || !factor.evidence.length || factor.evidence.length > 8 ||
          factor.cited_count !== factor.evidence.length || typeof factor.evidence_capped !== "boolean") return false;
      const spans = new Set();
      const direct = new Map<string, Set<string>>();
      let affirmed = false;
      let negated = false;
      for (const e of factor.evidence) {
        if (!object(e) || e.issue_id !== issue.issue_id || !text(e.record_id) || !text(e.quote) ||
            !e.quote.length || Array.from(e.quote).length > 300 || !count(e.start) || !count(e.end) ||
            !Number.isInteger(e.start) || !Number.isInteger(e.end) || e.start >= e.end ||
            !["customer", "another_party"].includes(String(e.attribution)) ||
            !["affirmed", "negated", "speculative"].includes(String(e.assertion))) return false;
        const record = cohort.get(e.record_id);
        if (!record) return false;
        const points = Array.from(record.model_input);
        if (e.end > points.length || points.slice(e.start, e.end).join("") !== e.quote ||
            !record.complaints?.aspects.some(a => object(a) && a.label === cluster.topic_id &&
              a.start === e.start && a.end === e.end && a.quote === e.quote)) return false;
        const key = `${e.record_id}:${e.start}:${e.end}`;
        if (spans.has(key)) return false;
        spans.add(key);
        if (e.assertion === "affirmed") {
          affirmed = true;
          if (e.attribution === "customer") {
            const templates = direct.get(e.record_id) ?? new Set<string>();
            templates.add(templateKey(e.quote));
            direct.set(e.record_id, templates);
          }
        }
        if (e.assertion === "negated") negated = true;
      }
      const usedTemplates = new Set<string>();
      for (const id of factor.supporting_record_ids) {
        const key = [...(direct.get(id) ?? [])].find(template => !usedTemplates.has(template));
        if (key === undefined) return false;
        usedTemplates.add(key);
      }
      const size = factor.supporting_record_ids.length;
      const strength = affirmed && negated ? "contested" : size >= 3 ? "repeated_reported_factor" :
        size ? "limited_reported_evidence" : "insufficient_evidence";
      if (factor.evidence_strength !== strength) return false;
      if (strength === "contested") contested = true;
      if (strength === "repeated_reported_factor") supportByFactor.set(factor.factor_id, factor.supporting_record_ids);
      else supportByFactor.set(factor.factor_id, []);
    }
    const hypotheses = new Map<string, string>();
    function validLink(link: Record<string, unknown>) {
      if (link.requires_human_review !== true || !distinctStrings(link.factor_ids, 1) || link.factor_ids.length !== 1 ||
          !distinctStrings(link.supporting_record_ids, 8)) return false;
      const support = supportByFactor.get(link.factor_ids[0]);
      return !!support && support.length >= 3 && support.length === link.supporting_record_ids.length &&
        support.every((id, index) => id === (link.supporting_record_ids as string[])[index]);
    }
    for (const h of issue.hypotheses) {
      if (contested || !object(h) || !validLink(h) || !Array.isArray(h.factor_ids) ||
          h.hypothesis_id !== `${h.factor_ids[0]}:hypothesis-v1` || hypotheses.has(h.hypothesis_id) ||
          h.evidence_strength !== "repeated_reported_factor" || !text(h.explanation) ||
          !distinctStrings(h.alternatives, 8) || !h.alternatives.length || !text(h.limitations)) return false;
      hypotheses.set(h.hypothesis_id, h.factor_ids[0]);
    }
    if (issue.status !== (contested ? "contested" : hypotheses.size ? "findings_available" : "insufficient_evidence")) return false;
    const actionIds = new Set();
    for (const a of issue.verification_actions) {
      if (!object(a) || a.requires_human_review !== true || !text(a.business_function) ||
          !text(a.investigation_step) || !text(a.verification_indicator) || actionIds.has(a.hypothesis_id)) return false;
      actionIds.add(a.hypothesis_id);
      if (a.hypothesis_id === null) {
        if (hypotheses.size || !distinctStrings(a.factor_ids, 0) ||
            !distinctStrings(a.supporting_record_ids, 0) || a.conditional_corrective_action !== null) return false;
      } else if (!text(a.hypothesis_id) || !validLink(a) || !Array.isArray(a.factor_ids) ||
                 hypotheses.get(a.hypothesis_id) !== a.factor_ids[0] || !text(a.conditional_corrective_action)) return false;
    }
    return actionIds.size === Math.max(1, hypotheses.size);
  });
}
