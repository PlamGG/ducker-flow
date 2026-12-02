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
  RagStage,
  StepConfig,
} from "@/types/duckerflow";

const DiffViewer = dynamic(() => import("@/components/DiffViewer"), {
  ssr: false,
  loading: () => (
    <div className="p-4 text-center text-xs text-[#A1A1AA]">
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
      setInputText(preset.samples[0].input_text);
    }
    setOrderDirty(true);
    setErrorMsg(null);
  };

  const toggleStep = (index: number) => {
    setSteps((prev) =>
      prev.map((s, i) => (i === index ? { ...s, enabled: !s.enabled } : s))
    );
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
      ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
      : apiStatus === "Warming up..."
        ? "border-amber-500/30 bg-amber-500/15 text-amber-300"
        : "border-white/15 bg-zinc-900 text-zinc-300";

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#FAFAFA]">
            DuckerFlow <span className="text-purple-400">Studio</span>
          </h1>
          <p className="text-xs text-[#A1A1AA]">
            Modular Thai NLP &amp; PDPA-Safe RAG Data Preparation Studio
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-purple-500/30 bg-purple-500/15 px-2.5 py-1 text-xs font-medium text-purple-200">
            ข้อมูลสมมติ (Synthetic)
          </span>
          <span
            className={`rounded-full border px-2.5 py-1 text-xs font-medium ${statusBadgeClass}`}
          >
            {apiStatus}
          </span>
        </div>
      </header>

      {/* Zone 1: RAG Map */}
      <RagMap nodes={nodes} activeStages={activeStages} />

      {/* Zone 2: Playground (40% / 60%) */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Left: Pipeline Controls */}
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#12121A] p-4 shadow-lg shadow-black/20 lg:col-span-5">
          <div>
            <div className="mb-2 text-xs font-semibold text-zinc-300">
              1. เลือก Preset
            </div>
            <div className="flex flex-wrap gap-2">
              {presets.map((preset) => {
                const isSelected = preset.preset_id === selectedPresetId;
                const isReady = preset.status === "ready";
                return (
                  <button
                    key={preset.preset_id}
                    type="button"
                    disabled={!isReady}
                    onClick={() => handleSelectPreset(preset)}
                    className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                      isSelected
                        ? "border-purple-500/70 bg-purple-600/25 font-semibold text-purple-200 shadow-[0_0_12px_rgba(139,92,246,0.2)]"
                        : isReady
                          ? "border-white/10 bg-zinc-900 text-zinc-300 hover:border-purple-500/40 hover:bg-zinc-800"
                          : "cursor-not-allowed border-dashed border-white/10 bg-zinc-950/60 text-zinc-500"
                    }`}
                  >
                    {preset.title}
                    {!isReady && " (Soon)"}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-300">
                2. จัดลำดับและเปิด/ปิดโหนด (Order Sensitivity)
              </span>
            </div>
            <div className="space-y-1.5">
              {steps.map((step, idx) => {
                const meta = nodeMap.get(step.node);
                const isUnavailable = meta?.status === "unavailable";
                return (
                  <div
                    key={`${step.node}-${idx}`}
                    className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition ${
                      step.enabled && !isUnavailable
                        ? "border-purple-500/30 bg-zinc-900/90"
                        : "border-white/10 bg-zinc-950/60 opacity-75"
                    }`}
                  >
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={step.enabled}
                        onChange={() => toggleStep(idx)}
                        className="h-3.5 w-3.5 accent-purple-500"
                      />
                      <span className="font-mono font-medium text-[#FAFAFA]">
                        {step.node}
                      </span>
                      {meta && (
                        <span className="rounded border border-purple-500/30 bg-purple-500/15 px-1.5 py-0.5 text-[10px] text-purple-200">
                          {meta.rag_stage}
                        </span>
                      )}
                      {isUnavailable && (
                        <span className="rounded border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                          Coming soon
                        </span>
                      )}
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveStep(idx, -1)}
                        disabled={idx === 0}
                        className="rounded border border-white/10 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:border-purple-500/40 disabled:opacity-30"
                        title="Move Up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStep(idx, 1)}
                        disabled={idx === steps.length - 1}
                        className="rounded border border-white/10 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:border-purple-500/40 disabled:opacity-30"
                        title="Move Down"
                      >
                        ↓
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {orderDirty && (
              <p className="mt-1.5 text-[11px] text-amber-300">
                * ลำดับโหนดเปลี่ยนแล้ว กด <strong>Run Pipeline</strong> เพื่อดูผลลัพธ์ใหม่
              </p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-300">
                3. ข้อความภาษาไทย (Zero Data Retention)
              </span>
              <span
                className={`font-mono tabular-nums ${
                  inputText.length > 3000 ? "text-rose-400" : "text-[#A1A1AA]"
                }`}
              >
                {inputText.length.toLocaleString()} / 3,000
              </span>
            </div>
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              rows={4}
              maxLength={3000}
              placeholder="วางข้อความภาษาไทยเพื่อทดสอบ..."
              className="w-full rounded-lg border border-white/15 bg-[#09090B] p-2.5 text-sm text-[#FAFAFA] placeholder:text-zinc-600 focus:border-purple-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#A1A1AA]">
              กรุณาอย่ากรอกข้อมูลลับจริง ระบบประมวลผลใน RAM แล้วทิ้งทันที
            </p>
          </div>

          <button
            type="button"
            onClick={handleRun}
            disabled={isRunning || inputText.length > 3000}
            className="w-full rounded-lg bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(139,92,246,0.3)] transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:bg-purple-900/50 disabled:text-zinc-400"
          >
            {isRunning ? "กำลังประมวลผล..." : "Run Pipeline"}
          </button>

          {showColdStartHint && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-3 py-2 text-xs text-amber-300">
              กำลังปลุกเซิร์ฟเวอร์ Cold Start (อาจใช้เวลา ~1 นาทีในครั้งแรก)...
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Right: Trace & Diff */}
        <div className="rounded-xl border border-white/10 bg-[#12121A] p-4 shadow-lg shadow-black/20 lg:col-span-7">
          <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab("trace")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === "trace"
                  ? "bg-purple-600 text-white shadow-[0_0_12px_rgba(139,92,246,0.3)]"
                  : "text-[#A1A1AA] hover:bg-white/5 hover:text-white"
              }`}
            >
              Trace &amp; Entities
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("diff")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === "diff"
                  ? "bg-purple-600 text-white shadow-[0_0_12px_rgba(139,92,246,0.3)]"
                  : "text-[#A1A1AA] hover:bg-white/5 hover:text-white"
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
