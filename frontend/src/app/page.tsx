"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import ExportSection from "@/components/ExportSection";
import RagMap from "@/components/RagMap";
import TracePanel from "@/components/TracePanel";
import {
  STATIC_NODES,
  STATIC_PRECOMPUTED_RESPONSE,
  STATIC_PRESETS,
} from "@/data/precomputed";
import type {
  NodeInfo,
  PipelineRunResponse,
  PresetInfo,
  PresetSample,
  RagStage,
  StepConfig,
} from "@/types/duckerflow";

const DiffViewer = dynamic(() => import("@/components/DiffViewer"), {
  ssr: false,
  loading: () => (
    <div className="p-6 text-center text-xs text-gray-500">
      Loading DiffViewer...
    </div>
  ),
});

type ApiStatus = "Static Preview" | "Warming up..." | "Live API";

export default function PlaygroundPage() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>("Static Preview");
  const [nodes, setNodes] = useState<NodeInfo[]>(STATIC_NODES);
  const [presets, setPresets] = useState<PresetInfo[]>(STATIC_PRESETS);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    STATIC_PRESETS[0].preset_id
  );
  const [selectedSampleKind, setSelectedSampleKind] = useState<string>(
    STATIC_PRESETS[0].samples[0].kind
  );
  const [sampleNote, setSampleNote] = useState<string | null>(null);
  const [steps, setSteps] = useState<StepConfig[]>(STATIC_PRESETS[0].steps);
  const [inputText, setInputText] = useState<string>(
    STATIC_PRESETS[0].samples[0].input_text
  );
  const [result, setResult] = useState<PipelineRunResponse | null>(
    STATIC_PRECOMPUTED_RESPONSE
  );
  const [activeTab, setActiveTab] = useState<"trace" | "diff">("trace");
  const [isRunning, setIsRunning] = useState(false);
  const [showColdStartHint, setShowColdStartHint] = useState(false);
  const [orderDirty, setOrderDirty] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setApiStatus("Warming up...");

    async function loadInitial() {
      try {
        const [healthRes, nodesRes, presetsRes] = await Promise.all([
          fetch("/api/v1/health"),
          fetch("/api/v1/nodes"),
          fetch("/api/v1/presets"),
        ]);

        if (!cancelled && healthRes.ok) {
          setApiStatus("Live API");
        } else if (!cancelled) {
          setApiStatus("Static Preview");
        }

        if (!cancelled && nodesRes.ok) {
          const loadedNodes: NodeInfo[] = await nodesRes.json();
          setNodes(loadedNodes);
        }
        if (!cancelled && presetsRes.ok) {
          const loadedPresets: PresetInfo[] = await presetsRes.json();
          if (loadedPresets.length > 0) {
            setPresets(loadedPresets);
          }
        }
      } catch {
        if (!cancelled) {
          setApiStatus("Static Preview");
        }
      }
    }

    loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const currentPreset = useMemo(
    () => presets.find((p) => p.preset_id === selectedPresetId) ?? presets[0],
    [presets, selectedPresetId]
  );

  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [n.node_id, n])),
    [nodes]
  );

  const activeStages = useMemo(() => {
    const stages = new Set<RagStage>();
    for (const s of steps) {
      if (!s.enabled) continue;
      const meta = nodeMap.get(s.node);
      if (meta) stages.add(meta.rag_stage);
    }
    return stages;
  }, [steps, nodeMap]);

  const handleSelectPreset = (preset: PresetInfo) => {
    setSelectedPresetId(preset.preset_id);
    setSteps(preset.steps.map((s) => ({ ...s, config: { ...s.config } })));
    if (preset.samples.length > 0) {
      setSelectedSampleKind(preset.samples[0].kind);
      setInputText(preset.samples[0].input_text);
      setSampleNote(preset.samples[0].note ?? null);
    }
    setOrderDirty(true);
    setErrorMsg(null);
  };

  const handleSelectSample = (sample: PresetSample) => {
    setSelectedSampleKind(sample.kind);
    setInputText(sample.input_text);
    setSampleNote(sample.note ?? null);
    setOrderDirty(true);
    setErrorMsg(null);
  };

  const toggleStep = (index: number) => {
    setSteps((prev) =>
      prev.map((s, i) => (i === index ? { ...s, enabled: !s.enabled } : s))
    );
    setOrderDirty(true);
  };

  const handleToggleStageFromMap = (stage: RagStage) => {
    const stageNodes = nodes
      .filter((n) => n.rag_stage === stage && n.status === "ready")
      .map((n) => n.node_id);
    if (stageNodes.length === 0) return;

    setSteps((prev) => {
      const hasAny = prev.some((s) => stageNodes.includes(s.node));
      if (!hasAny) {
        return [
          ...prev,
          ...stageNodes.map((id) => ({ node: id, enabled: true, config: {} })),
        ];
      }
      const allEnabled = prev
        .filter((s) => stageNodes.includes(s.node))
        .every((s) => s.enabled);
      return prev.map((s) =>
        stageNodes.includes(s.node) ? { ...s, enabled: !allEnabled } : s
      );
    });
    setOrderDirty(true);
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    setOrderDirty(true);
  };

  const canSwapPiiAddress = useMemo(() => {
    const hasPii = steps.some((s) => s.node === "ducker_pii");
    const hasAddr = steps.some((s) => s.node === "ducker_address");
    return hasPii && hasAddr;
  }, [steps]);

  const handleSwapPiiAddress = () => {
    setSteps((prev) => {
      const piiIdx = prev.findIndex((s) => s.node === "ducker_pii");
      const addrIdx = prev.findIndex((s) => s.node === "ducker_address");
      if (piiIdx === -1 || addrIdx === -1) return prev;
      const next = [...prev];
      const temp = next[piiIdx];
      next[piiIdx] = next[addrIdx];
      next[addrIdx] = temp;
      return next;
    });
    setOrderDirty(true);
  };

  const handleRun = async () => {
    setIsRunning(true);
    setErrorMsg(null);
    setShowColdStartHint(false);

    const timer = setTimeout(() => {
      setShowColdStartHint(true);
    }, 2000);

    try {
      const res = await fetch("/api/v1/pipeline/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input_text: inputText, steps }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.detail || `Error ${res.status}`);
      } else {
        setResult(data);
        setOrderDirty(false);
        setApiStatus("Live API");
      }
    } catch {
      setErrorMsg("ไม่สามารถเชื่อมต่อ Backend ได้ (กำลังแสดงผล Static Preview)");
      setApiStatus("Static Preview");
    } finally {
      clearTimeout(timer);
      setIsRunning(false);
      setShowColdStartHint(false);
    }
  };

  const statusBadgeClass =
    apiStatus === "Live API"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : apiStatus === "Warming up..."
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-gray-200 bg-gray-100 text-gray-600";

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-600 text-white shadow-sm shadow-purple-600/20">
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 3v3m0 12v3M3 12h3m12 0h3M6.34 6.34l2.12 2.12m7.08 7.08 2.12 2.12m0-11.32-2.12 2.12m-7.08 7.08-2.12 2.12"
              />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-gray-900 sm:text-xl">
              DuckerFlow <span className="text-purple-600">Studio</span>
            </h1>
            <p className="text-xs text-gray-500">
              Modular Thai NLP &amp; PDPA-Safe RAG Data Preparation
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-medium text-purple-700">
            ข้อมูลสมมติ
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusBadgeClass}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiStatus === "Live API"
                  ? "bg-emerald-500"
                  : apiStatus === "Warming up..."
                    ? "bg-amber-500"
                    : "bg-gray-400"
              }`}
            />
            {apiStatus}
          </span>
        </div>
      </header>

      {/* Zone 1: Lego-style Modular RAG Rail */}
      <RagMap
        nodes={nodes}
        activeStages={activeStages}
        onToggleStage={handleToggleStageFromMap}
      />

      {/* Zone 2: Playground */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Left: Module Stack & Input */}
        <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-5">
          <div>
            <div className="mb-2 text-xs font-semibold text-gray-700">
              1. Preset &amp; Sample
            </div>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => {
                const isSelected = preset.preset_id === selectedPresetId;
                const isReady = preset.status === "ready";
                return (
                  <button
                    key={preset.preset_id}
                    type="button"
                    disabled={!isReady}
                    onClick={() => handleSelectPreset(preset)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 ${
                      isSelected
                        ? "cursor-pointer border-purple-600 bg-purple-600 font-semibold text-white shadow-sm shadow-purple-600/20"
                        : isReady
                          ? "cursor-pointer border-gray-200 bg-white text-gray-700 hover:border-purple-300 hover:bg-purple-50"
                          : "cursor-not-allowed border-dashed border-gray-200 bg-gray-50 text-gray-400"
                    }`}
                  >
                    {preset.title}
                    {!isReady && " (Soon)"}
                  </button>
                );
              })}
            </div>

            {currentPreset?.samples?.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {currentPreset.samples.map((sample) => {
                  const active = sample.kind === selectedSampleKind;
                  return (
                    <button
                      key={sample.kind}
                      type="button"
                      onClick={() => handleSelectSample(sample)}
                      className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] transition-colors ${
                        active
                          ? "border-purple-300 bg-purple-100/80 font-medium text-purple-800"
                          : "border-gray-200 bg-gray-50 text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      {sample.kind}
                    </button>
                  );
                })}
              </div>
            )}

            {sampleNote && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                {sampleNote}
              </p>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-700">
                2. Module Stack (ต่อ/ถอด/สลับลำดับ)
              </span>
              {canSwapPiiAddress && (
                <button
                  type="button"
                  onClick={handleSwapPiiAddress}
                  className="cursor-pointer rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-700 transition-colors hover:bg-purple-100"
                >
                  สลับ PII ↔ Address
                </button>
              )}
            </div>

            <div className="space-y-0">
              {steps.map((step, idx) => {
                const meta = nodeMap.get(step.node);
                const isUnavailable = meta?.status === "unavailable";
                return (
                  <div key={`${step.node}-${idx}`}>
                    {idx > 0 && (
                      <div className="ml-5 h-2.5 w-0.5 bg-purple-200" aria-hidden="true" />
                    )}
                    <div
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition-colors ${
                        step.enabled && !isUnavailable
                          ? "border-purple-300 bg-purple-50/40"
                          : "border-gray-200 bg-gray-50 opacity-70"
                      }`}
                    >
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={step.enabled}
                          onChange={() => toggleStep(idx)}
                          className="h-3.5 w-3.5 cursor-pointer accent-purple-600"
                        />
                        <span className="font-mono font-semibold text-gray-900">
                          {step.node}
                        </span>
                        {meta && (
                          <span className="rounded border border-purple-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-purple-700">
                            {meta.rag_stage}
                          </span>
                        )}
                        {isUnavailable && (
                          <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">
                            Soon
                          </span>
                        )}
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Move ${step.node} up`}
                          onClick={() => moveStep(idx, -1)}
                          disabled={idx === 0}
                          className="cursor-pointer rounded-md border border-gray-200 bg-white p-1 text-gray-600 transition-colors hover:border-purple-300 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="m18 15-6-6-6 6" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${step.node} down`}
                          onClick={() => moveStep(idx, 1)}
                          disabled={idx === steps.length - 1}
                          className="cursor-pointer rounded-md border border-gray-200 bg-white p-1 text-gray-600 transition-colors hover:border-purple-300 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {orderDirty && (
              <p className="mt-2 text-[11px] font-medium text-amber-700">
                ลำดับหรือข้อความเปลี่ยนแล้ว กด <strong>Run Pipeline</strong> เพื่ออัปเดตผลลัพธ์
              </p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label htmlFor="thai-input" className="font-semibold text-gray-700">
                3. Input Text (Zero Data Retention)
              </label>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  inputText.length > 3000 ? "text-rose-600" : "text-gray-500"
                }`}
              >
                {inputText.length.toLocaleString()} / 3,000
              </span>
            </div>
            <textarea
              id="thai-input"
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                setOrderDirty(true);
              }}
              rows={4}
              maxLength={3000}
              placeholder="วางข้อความภาษาไทยเพื่อทดสอบ..."
              className="w-full rounded-xl border border-gray-300 bg-white p-3 text-sm leading-relaxed text-gray-900 placeholder:text-gray-400 focus:border-purple-600 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-gray-400">
              ประมวลผลใน RAM แล้วทิ้งทันที กรุณาอย่ากรอกข้อมูลลับจริง
            </p>
          </div>

          <button
            type="button"
            onClick={handleRun}
            disabled={isRunning || inputText.length > 3000}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-purple-600/25 transition-all duration-150 hover:bg-purple-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 disabled:cursor-not-allowed disabled:bg-purple-300"
          >
            <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5.14v14l11-7-11-7z" />
            </svg>
            {isRunning ? "กำลังประมวลผล..." : "Run Pipeline"}
          </button>

          {showColdStartHint && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              กำลังปลุกเซิร์ฟเวอร์ Cold Start (อาจใช้เวลา ~1 นาทีในครั้งแรก)...
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Right: Trace & Diff */}
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab("trace")}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === "trace"
                  ? "bg-purple-600 text-white"
                  : "text-gray-500 hover:bg-purple-50 hover:text-purple-700"
              }`}
            >
              Trace &amp; Entities
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("diff")}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === "diff"
                  ? "bg-purple-600 text-white"
                  : "text-gray-500 hover:bg-purple-50 hover:text-purple-700"
              }`}
            >
              Diff (Before / After)
            </button>
          </div>

          {activeTab === "trace" ? (
            <TracePanel result={result} nodes={nodes} />
          ) : (
            <DiffViewer
              rawText={result?.raw_input_text ?? inputText}
              finalText={result?.final_text ?? inputText}
            />
          )}
        </div>
      </section>

      {/* Zone 3: Output & Export */}
      <ExportSection result={result} inputText={inputText} steps={steps} />
    </main>
  );
}
