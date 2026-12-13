import capacity from "../../../capacity.json" with { type: "json" };
export const MAX_ROWS = capacity.max_rows;
export const INPUT_BYTES = capacity.input_bytes;
export const LOCAL_FILE_BYTES = capacity.local_file_bytes;
export const LOCAL_BATCH_BYTES = capacity.local_batch_bytes;
export const RESULT_BYTES = capacity.result_bytes;
export const EXPANDED_BYTES = capacity.expanded_bytes;
export const PROCESSING_MS = capacity.processing_ms;
export const CLIENT_MS = capacity.client_ms;
