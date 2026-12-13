import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { GuestError } from "./sessions.ts";

const KAGGLE_PENDING = "7edcfa7b6f1891bb44ebf44172bdaa9005a45b6be9e50cea328984bfa46b5a43";

const validApprovalReference = (value: unknown) => typeof value === "string" && !!value.trim() && !["pending", "unknown", "tbd"].includes(value.trim().toLowerCase());

export function authorizeDatasetBytes(bytes: Uint8Array, type: "real" | "synthetic") {
  return resolveDatasetAuthorization(createHash("sha256").update(bytes).digest("hex"), type);
}

export function resolveDatasetAuthorization(sha256: string, type: "real" | "synthetic", usageScope: "experimentation" | "research" = "experimentation") {
  let registry;
  try {
    registry = JSON.parse(readFileSync(path.resolve(process.cwd(), "../../UrbanCompany-Feedback-Collector/config/kaggle_manifest.json"), "utf8"));
  } catch {
    throw new GuestError("Dataset quarantine registry is unavailable.", 403, "DATASET_POLICY_INVALID");
  }
  if (registeredPendingHashes(registry).has(sha256)) {
    throw new GuestError("This registered collection is pending review. Use the synthetic sample.", 403, "DATASET_REVIEW_REQUIRED");
  }
  const raw = process.env.VOC_APPROVED_DATASETS;
  let overrides: Record<string, unknown> = {};
  if (raw) {
    try {
      if (Buffer.byteLength(raw) > 32768) throw new Error();
      const registry = JSON.parse(raw);
      if (!registry || typeof registry !== "object" || Array.isArray(registry)) throw new Error();
      overrides = registry;
    } catch {
      throw new GuestError("Dataset policy is unavailable. Check the local policy configuration before retrying.", 403, "DATASET_POLICY_INVALID");
    }
  }

  const entry = overrides[sha256];
  let master: { sha256?: string; sources?: { sha256: string; source: string; approval_reference: string }[] };
  try {
    master = JSON.parse(readFileSync(path.resolve(process.cwd(), "../artifacts/preloaded/master.sources.json"), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new GuestError("Master source permissions unavailable.", 403);
    master = {};
  }
  if (master.sha256 === sha256) {
    if (entry !== undefined || type !== "real" || !Array.isArray(master.sources) || !master.sources.length ||
        !master.sources.every(parent => registry.datasets.some((dataset: {
          source: string; permission: string; approval?: { reference?: string; scope?: string };
          metadata?: { input_sha256?: string; lifecycle_status?: string; permitted_usage_scopes?: string[] };
        }) => dataset.permission === "authorized" && dataset.source === parent.source &&
          dataset.metadata?.input_sha256 === parent.sha256 &&
          dataset.approval?.scope === "internal_customer_feedback_analysis" &&
          validApprovalReference(dataset.approval.reference) && dataset.approval.reference === parent.approval_reference &&
          dataset.metadata?.lifecycle_status !== "rejected" && dataset.metadata?.lifecycle_status !== "approved_for_research" &&
          (dataset.metadata?.permitted_usage_scopes === undefined || dataset.metadata.permitted_usage_scopes.includes(usageScope)) &&
          overrides[parent.sha256] === undefined && !registeredPendingHashes(registry).has(parent.sha256)))) {
      throw new GuestError("A source in the real feedback master is no longer permitted.", 403, "DATASET_REVIEW_REQUIRED");
    }
    const provenance = master.sources.map(parent => `${parent.source}: ${parent.sha256}`).join(", ");
    return { type, sha256, usage_scope: usageScope, authorization_status: "independently_verified",
      provenance, permission_reference: master.sources.map(parent => parent.approval_reference).join(", ").slice(0, 2000) };
  }
  const review = entry as Record<string, unknown> | undefined;
  // Interpret historical decisions without requiring new entries to carry a lifecycle.
  const lifecycle = review?.lifecycle_status;
  if (lifecycle !== undefined && !["development", "pending_review", "approved_for_experimentation", "approved_for_research", "rejected"].includes(String(lifecycle))) {
    throw new GuestError("Invalid historical dataset decision.", 403, "DATASET_POLICY_INVALID");
  }
  if (review?.status === "prohibited" || review?.permission === "blocked" || lifecycle === "rejected") {
    throw new GuestError("This dataset is prohibited. Choose another dataset.", 403, "DATASET_PROHIBITED");
  }

  const validReference = (value: unknown): value is string =>
    typeof value === "string" && !!value.trim() && value.length <= 2000 &&
    !["pending", "unknown", "tbd"].includes(value.trim().toLowerCase());

  const scopes = review?.permitted_usage_scopes;
  if (scopes !== undefined && (!Array.isArray(scopes) || scopes.some(scope => !["experimentation", "research"].includes(scope)))) {
    throw new GuestError("Invalid dataset usage scopes.", 403, "DATASET_POLICY_INVALID");
  }
  if (lifecycle === "pending_review" || review?.permission === "pending") {
    throw new GuestError("This dataset is quarantined pending review. Use the synthetic sample.", 403, "DATASET_REVIEW_REQUIRED");
  }
  if ((review?.status === "approved" || review?.permission === "permitted") && (
      (Array.isArray(scopes) && !scopes.includes(usageScope)) ||
      (lifecycle === "approved_for_research" && usageScope !== "research") ||
      (lifecycle === "approved_for_experimentation" && usageScope !== "experimentation"))) {
    throw new GuestError("This dataset is not cleared for the requested use. Choose another dataset.", 403, "DATASET_SCOPE_RESTRICTED");
  }
  if ((type === "real" || sha256 !== KAGGLE_PENDING) && (review?.status === "approved" || review?.permission === "permitted") &&
      validReference(review.provenance) && validReference(review.permission_reference)) {
    return { type, sha256, usage_scope: usageScope, authorization_status: "independently_verified",
      provenance: review.provenance, permission_reference: review.permission_reference };
  }

  if (sha256 === KAGGLE_PENDING || entry !== undefined) {
    throw new GuestError("This dataset is restricted while its processing rights remain unresolved. Choose the synthetic sample or another authorized dataset.", 403, "DATASET_REVIEW_REQUIRED");
  }
  return { type, sha256, usage_scope: usageScope, authorization_status: "user_declared" };
}


// Only server-owned registry lineage can establish an association with quarantined input.
export function registeredPendingHashes(registry: { datasets: { permission?: string; path?: string; metadata?: { input_sha256?: string; lifecycle_status?: string; derived_from_sha256?: string[]; related_artifacts?: { sha256: string }[] } }[] }) {
  if (!Array.isArray(registry.datasets)) throw new Error("Invalid quarantine registry");
  const blocked = new Set<string>();
  for (const dataset of registry.datasets) {
    // Kaggle retains its existing explicit review transition.
    if (dataset.path?.endsWith("Urban_company_reviews.csv")) continue;
    if (dataset.permission !== "authorized" || dataset.metadata?.lifecycle_status === "pending_review") {
      if (dataset.metadata?.input_sha256) blocked.add(dataset.metadata.input_sha256);
      for (const artifact of dataset.metadata?.related_artifacts ?? []) blocked.add(artifact.sha256);
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const dataset of registry.datasets) {
      if (dataset.metadata?.derived_from_sha256?.some(hash => blocked.has(hash))) {
        for (const hash of [dataset.metadata.input_sha256, ...(dataset.metadata.related_artifacts ?? []).map(a => a.sha256)]) {
          if (hash && !blocked.has(hash)) { blocked.add(hash); changed = true; }
        }
      }
    }
  }
  return blocked;
}
