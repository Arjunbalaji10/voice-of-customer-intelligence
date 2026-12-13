export const stageLabels = {
  upload: ["mvp", "CSV upload and request validation"],
  normalization: ["mvp", "CSV parsing, validation, cleaning and deduplication"],
  preparation: ["mvp", "New/combined dataset preparation"],
  ingestion: ["mvp", "Canonical CSV ingestion"],
  sentiment: ["mvp", "Sentiment classification"],
  complaints: ["mvp", "Complaint and pain-point extraction"],
  embeddings: ["discovery", "Semantic embeddings"],
  clustering: ["discovery", "Automatic clustering"],
  signals_recommendations: ["discovery", "Recurring/emerging signals and recommendations"],
  evidence: ["discovery", "Evidence-backed investigation actions"],
  validation: ["discovery", "Result validation and dashboard preparation"],
} as const;
export type Stage = keyof typeof stageLabels;
export type ProgressEvent = { stage: Stage; status: "processing" | "completed" | "failed" | "cancelled"; processed: number | null; total: number | null; elapsed: number; runId: string; code?: string };
export type RunProgress = { runId: string; status: "processing" | "completed" | "failed" | "cancelled"; elapsed: number; stages: Partial<Record<Stage, ProgressEvent>>; events: ProgressEvent[]; code?: string };
