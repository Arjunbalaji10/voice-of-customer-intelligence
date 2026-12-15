// This mode selects data; it never grants publication authorization.
export const REAL_SNAPSHOT = "6c2aa53ea9d3c79e1093b677211989890ca670a37e6592a25e50f3affd4aaac0";
export function realOnlyMode() {
  return process.env.VOC_REAL_ONLY === "true" || process.env.NODE_ENV === "production";
}
