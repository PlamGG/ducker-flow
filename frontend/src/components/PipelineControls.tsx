"use client";

import { useState } from "react";
import type {
  NodeInfo,
  PresetInfo,
  PresetSample,
  RagStage,
  StepConfig,
} from "@/types/duckerflow";

const PRESET_THAI_TITLES: Record<string, string> = {
  order_extraction: "ดึงข้อมูลจากออร์เดอร์",
  pdpa_masking: "ปกปิดข้อมูลส่วนตัว",
  rag_ready: "พร้อมเข้า RAG",
  full_doc: "เตรียมเอกสารเต็มรูปแบบ",
  query_prep: "เตรียมคำค้น",
};

const SAMPLE_THAI_LABELS: Record<string, string> = {
  happy: "ปกติ",
  edge: "กรณีพิเศษ",
  "order-sensitive": "ลำดับมีผล",
};

const THAI_NODE_LABELS: Record<string, string> = {
  ducker_address: "แยกที่อยู่",
  ducker_time: "แยกวันเวลา",
  ducker_pii: "ปกปิดข้อมูลส่วนตัว",
  ducker_chunk: "หั่นเอกสาร",
  ducker_sku: "แยกรหัสสินค้า",
  ducker_query: "แก้คำค้น",
  ducker_ocr: "ซ่อมคำเพี้ยนจากสแกน",
};

const STAGE_CHIP_STYLE: Record<RagStage, string> = {
  ingest: "bg-[#F4F4F5] border-[#64748B] text-[#1F1B2E]",
  protect: "bg-[#F3E8FF] border-[#E9D5FF] text-[#4C1D95]",
  structure: "bg-[#E0F2FE] border-[#0EA5E9] text-[#0369A1]",
  chunk: "bg-[#FCE7F3] border-[#EC4899] text-[#BE185D]",
  query: "bg-[#EEF2FF] border-[#6366F1] text-[#4338CA]",
};

interface PipelineControlsProps {
  viewMode: "simple" | "dev";
  presets: PresetInfo[];
  selectedPresetId: string;
  currentPreset: PresetInfo;
  selectedSampleKind: string;
  sampleNote: string | null;
  steps: StepConfig[];
  nodeMap: Map<string, NodeInfo>;
  canUndo: boolean;
  canSwapPiiAddress: boolean;
  orderDirty: boolean;
  inputText: string;
  isRunning: boolean;
  apiStatus?: "Warming up..." | "Live API" | "Static Preview";
  showColdStartHint: boolean;
  errorMsg: string | null;
  onSelectPreset: (preset: PresetInfo) => void;
  onSelectSample: (sample: PresetSample) => void;
  onUndo: () => void;
  onReset: () => void;
  onSwapPiiAddress: () => void;
  onToggleStep: (index: number) => void;
  onMoveStep: (index: number, direction: -1 | 1) => void;
  onChangeInputText: (text: string) => void;
  onRun: () => void;
}

export default function PipelineControls({
  viewMode,
  presets,
  selectedPresetId,
  currentPreset,
  selectedSampleKind,
  sampleNote,
  steps,
  nodeMap,
  canSwapPiiAddress,
  inputText,
  isRunning,
  apiStatus = "Static Preview",
  errorMsg,
  onSelectPreset,
  onSelectSample,
  onSwapPiiAddress,
  onChangeInputText,
  onRun,
}: PipelineControlsProps) {
  const [blankAttempted, setBlankAttempted] = useState(false);
  const isWarmingUp = apiStatus === "Warming up...";
  const isBlank = inputText.trim().length === 0;
  const isTooLong = inputText.length > 3000;
  const activeInputError = isTooLong
    ? "ข้อความยาวเกิน 3,000 ตัวอักษร"
    : blankAttempted && isBlank
      ? "กรุณาใส่ข้อความ"
      : errorMsg;

  const activeSteps = steps.filter((s) => {
    const meta = nodeMap.get(s.node);
    return (
      s.enabled &&
      meta?.status !== "unavailable" &&
      meta?.rag_stage !== "query"
    );
  });

  return (
    <div className="flex min-w-0 flex-col gap-4 lg:border-r lg:border-[#E7E5EF] lg:pr-6">
      {/* สถานการณ์ตัวอย่าง / Blueprint Presets */}
      <div className="flex flex-col gap-2 border-b border-[#E7E5EF] pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] leading-6 font-semibold tracking-[-0.1px] text-[#1F1B2E]">
              สถานการณ์ตัวอย่าง
            </h2>
            {viewMode === "dev" && (
              <p className="font-mono text-[11px] font-medium text-[#6B6880]">
                Blueprint Presets
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((preset) => {
            const isSelected = preset.preset_id === selectedPresetId;
            const isReady = preset.status === "ready";
            return (
              <button
                key={preset.preset_id}
                type="button"
                disabled={!isReady}
                onClick={() => onSelectPreset(preset)}
                className={
                  !isReady
                    ? "inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-dashed border-[#9CA3AF] bg-[#FAFAFC] px-2.5 py-1 text-[11px] font-medium text-[#6B6880]"
                    : isSelected
                      ? "inline-flex cursor-pointer items-center rounded-lg bg-[#9333EA] px-2.5 py-1 text-[11px] font-semibold text-white"
                      : "inline-flex cursor-pointer items-center rounded-lg border border-[#E7E5EF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1F1B2E] transition-colors hover:border-[#9333EA]"
                }
              >
                <span>{PRESET_THAI_TITLES[preset.preset_id] ?? preset.title}</span>
                {!isReady && <span className="text-[11px]">(เร็ว ๆ นี้)</span>}
              </button>
            );
          })}
        </div>

        {currentPreset?.samples?.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {currentPreset.samples.map((sample) => {
              const active = sample.kind === selectedSampleKind;
              return (
                <button
                  key={sample.kind}
                  type="button"
                  onClick={() => onSelectSample(sample)}
                  className={
                    active
                      ? "cursor-pointer rounded-full border border-[#9333EA] bg-[#F3E8FF] px-3 py-1 text-[11px] font-semibold text-[#4C1D95]"
                      : "cursor-pointer rounded-full border border-[#E7E5EF] bg-white px-3 py-1 text-[11px] font-medium text-[#6B6880] transition-colors hover:text-[#1F1B2E]"
                  }
                >
                  {SAMPLE_THAI_LABELS[sample.kind] ?? sample.label ?? sample.kind}
                </button>
              );
            })}
          </div>
        )}

        {(sampleNote || currentPreset?.description) && (
          <p className="text-[12px] leading-[18px] text-[#6B6880]">
            {sampleNote || currentPreset.description}
          </p>
        )}
      </div>

      {/* Compact ลำดับการทำงาน Strip synced with the plate */}
      <div className="flex flex-col gap-1.5 border-b border-[#E7E5EF] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] leading-5 font-semibold text-[#1F1B2E]">
              ลำดับการทำงาน
            </h3>
            {viewMode === "dev" && (
              <p className="font-mono text-[11px] font-medium text-[#6B6880]">
                Active Stack
              </p>
            )}
          </div>
          {canSwapPiiAddress && (
            <button
              type="button"
              onClick={onSwapPiiAddress}
              className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#F3E8FF] px-2 py-1 text-[11px] font-semibold text-[#4C1D95] transition-colors hover:bg-[#E9D5FF]"
            >
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="m16 3 4 4-4 4" />
                <path d="M20 7H4" />
                <path d="m8 21-4-4 4-4" />
                <path d="M4 17h16" />
              </svg>
              <span>สลับ ปกปิดข้อมูล ↔ แยกที่อยู่</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 py-1">
          {activeSteps.length === 0 ? (
            <span className="text-[12px] text-[#6B6880]">
              ยังไม่มีโมดูลที่เปิดใช้งานบนแผ่น
            </span>
          ) : (
            activeSteps.map((step, i) => {
              const meta = nodeMap.get(step.node);
              const stage = meta?.rag_stage ?? "protect";
              const chipCls = STAGE_CHIP_STYLE[stage] ?? STAGE_CHIP_STYLE.protect;
              return (
                <span
                  key={`${step.node}-${i}`}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${chipCls}`}
                >
                  {i + 1}. {THAI_NODE_LABELS[step.node] ?? step.node}
                </span>
              );
            })
          )}
        </div>
      </div>

      {/* Thai Textarea (0 / 3,000) + Single Input Error Banner + Run Pipeline Button */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="pipeline-input"
            className="text-[14px] leading-5 font-semibold text-[#1F1B2E]"
          >
            ข้อความภาษาไทย
          </label>
          <span
            className={`font-mono text-[11px] font-medium tabular-nums ${
              isTooLong ? "font-semibold text-[#DC2626]" : "text-[#6B6880]"
            }`}
          >
            {inputText.length.toLocaleString()} / 3,000
          </span>
        </div>

        <textarea
          id="pipeline-input"
          value={inputText}
          onChange={(e) => {
            if (blankAttempted && e.target.value.trim().length > 0) {
              setBlankAttempted(false);
            }
            onChangeInputText(e.target.value);
          }}
          rows={4}
          placeholder="วางข้อความภาษาไทยที่ต้องการทดสอบ เช่น ชื่อลูกค้า เบอร์โทร ที่อยู่ หรือวันที่ (รองรับเลขไทยและ พ.ศ.)..."
          className="w-full resize-y rounded border border-[#E7E5EF] bg-white p-3 text-[16px] leading-[22px] text-[#1F1B2E] placeholder:text-[#6B6880]/70 focus:border-[#9333EA] focus:ring-1 focus:ring-[#9333EA] focus:outline-none sm:text-[14px]"
        />

        {activeInputError && (
          <div className="flex items-center gap-1.5 rounded border border-[#DC2626] bg-[#FEF2F2] px-3 py-1.5 text-[11px] font-medium text-[#991B1B]">
            <svg
              className="h-[15px] w-[15px] shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v5M12 16h.01" />
            </svg>
            <span>{activeInputError}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            if (isBlank) {
              setBlankAttempted(true);
              return;
            }
            setBlankAttempted(false);
            onRun();
          }}
          disabled={isRunning || isWarmingUp || isTooLong}
          className="inline-flex w-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded bg-[#9333EA] px-4 py-3 text-[13px] leading-[18px] font-semibold text-white transition-colors hover:bg-[#7E22CE] disabled:cursor-not-allowed disabled:bg-[#F4F4F5] disabled:text-[#6B6880]"
        >
          {(isRunning || isWarmingUp) && (
            <span
              className="h-4 w-4 animate-spin rounded-full border-2 border-[#6B6880] border-t-transparent"
              aria-hidden="true"
            />
          )}
          <span>
            {isWarmingUp
              ? "กำลังปลุกเซิร์ฟเวอร์…"
              : isRunning
                ? "กำลังประมวลผล..."
                : "▶ รันท่อ / Run Pipeline"}
          </span>
        </button>
      </div>
    </div>
  );
}
