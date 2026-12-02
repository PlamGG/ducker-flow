export type RagStage = "ingest" | "protect" | "structure" | "chunk" | "query";
export type NodeStatus = "ready" | "unavailable";
export type TraceStatus = "ok" | "unavailable" | "fallback" | "error";

export interface NodeInfo {
  node_id: string;
  rag_stage: RagStage;
  version: string;
  model: string;
  status: NodeStatus;
  message?: string | null;
}

export interface StepConfig {
  node: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface PresetSample {
  kind: "happy" | "edge" | "order-sensitive";
  label: string;
  input_text: string;
  note?: string | null;
}

export interface PresetInfo {
  preset_id: string;
  title: string;
  description: string;
  rag_stage: RagStage[];
  status: NodeStatus;
  steps: StepConfig[];
  samples: PresetSample[];
}

export interface TraceItem {
  step: number;
  node: string;
  status: TraceStatus;
  latency_ms: number;
  fallback_used: boolean;
  text_changed: boolean;
  error?: string | null;
}

export interface ExtractedData {
  pii: Array<{ type: string; span: string }>;
  sku: Record<string, unknown>;
  address: Record<string, string>;
  datetime: Array<Record<string, unknown>>;
}

export interface PipelineRunResponse {
  request_id: string;
  total_latency_ms: number;
  raw_input_text: string;
  current_text: string;
  final_text: string;
  chunks: Array<Record<string, unknown>>;
  extracted: ExtractedData;
  trace: TraceItem[];
}
