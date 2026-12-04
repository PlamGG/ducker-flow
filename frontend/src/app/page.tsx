"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DiffViewer from "@/components/DiffViewer";
import ExportSection from "@/components/ExportSection";
import ModuleCatalog from "@/components/ModuleCatalog";
import Navbar, { type ApiStatus } from "@/components/Navbar";
import PipelineControls from "@/components/PipelineControls";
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
  StepConfig,
} from "@/types/duckerflow";

const DEFAULT_SAMPLES: PresetSample[] = [
  {
    kind: "happy",
    label: "ปกติ",
    note: "กรณีปกติ (ไทย–อังกฤษ): ปกปิดชื่อเป็น [NAME], เบอร์โทร, อีเมล และสกัดที่อยู่",
    input_text:
      "ลูกค้า Khun Somchai (Order #TH-8842, โทร 081-000-0000, Email: somchai@example.com) แจ้งชำระเงิน 4,500 บาท ส่งที่ 99/12 ถ.สุขุมวิท แขวงคลองตัน เขตคลองเตย กรุงเทพมหานคร 10110",
  },
  {
    kind: "edge",
    label: "กรณีพิเศษ",
    note: "กรณีพิเศษ (เลขไทย & พ.ศ.): รองรับวันที่แบบ ๑๒ มี.ค. ๒๕๖๙ และเลขไทยครบถ้วน",
    input_text:
      "ผู้ติดต่อ คุณวิภา สุขสันต์ นัดรับเอกสารวันที่ ๑๒ มี.ค. ๒๕๖๙ โทร ๐๘๑-๐๐๐-๐๐๐๐ เลขบัตร 1100400234551 ส่งไปที่ ต.สุเทพ อ.เมือง จ.เชียงใหม่ 50200 ยอด ๑๒,๙๐๐ บาท",
  },
  {
    kind: "order-sensitive",
    label: "ลำดับมีผล",
    note: "ลำดับมีผล: ลองสลับ ปกปิดข้อมูล ↔ แยกที่อยู่ เพื่อดูผลลัพธ์เมื่อตัวเลข 5 หลักเจอกัน",
    input_text:
      "ผู้รับ นางสาวพิมพ์ใจ รักไทย โทร 081-000-0001 บ้านเลขที่ 11004/55 หมู่ 3 แขวงลาดยาว เขตจตุจักร กทม. 10900 นัดรับ 20/03/2569",
  },
];

function augmentPresets(base: PresetInfo[]): PresetInfo[] {
  const byId = new Map(base.map((p) => [p.preset_id, p]));
  const extras: PresetInfo[] = [
    {
      preset_id: "rag_ready",
      title: "พร้อมเข้า RAG",
      description:
        "สกัดข้อมูลโครงสร้าง ปกปิด PII และเตรียมข้อความให้พร้อมสำหรับจัดทำ Vector Embedding",
      rag_stage: ["protect", "structure"],
      status: "ready",
      steps: [
        { node: "ducker_pii", enabled: true, config: { mask_mode: "tag" } },
        { node: "ducker_address", enabled: true, config: {} },
        { node: "ducker_time", enabled: true, config: {} },
      ],
      samples: DEFAULT_SAMPLES,
    },
    {
      preset_id: "full_doc",
      title: "เตรียมเอกสารเต็มรูปแบบ",
      description: "รองรับการซ่อม OCR และหั่นเอกสารอัตโนมัติ (เร็ว ๆ นี้)",
      rag_stage: ["ingest", "protect", "structure", "chunk"],
      status: "unavailable",
      steps: [],
      samples: [],
    },
    {
      preset_id: "query_prep",
      title: "เตรียมคำค้น",
      description: "แก้คำสะกดและขยายคำค้นภาษาไทยก่อนค้น Vector DB (เร็ว ๆ นี้)",
      rag_stage: ["query"],
      status: "unavailable",
      steps: [],
      samples: [],
    },
  ];
  const merged = base.map((p) => ({
    ...p,
    steps:
      p.preset_id === "order_extraction"
        ? [
            { node: "ducker_pii", enabled: true, config: { mask_mode: "tag" } },
            { node: "ducker_address", enabled: true, config: {} },
            { node: "ducker_time", enabled: true, config: {} },
          ]
        : p.steps,
    samples: p.samples.length >= 3 ? p.samples : DEFAULT_SAMPLES,
  }));
  for (const extra of extras) {
    if (!byId.has(extra.preset_id)) {
      merged.push(extra);
    }
  }
  return merged;
}

function computeStaticFallback(
  text: string,
  steps: StepConfig[]
): PipelineRunResponse {
  const active = steps.filter((s) => s.enabled);
  const piiIdx = active.findIndex((s) => s.node === "ducker_pii");
  const addrIdx = active.findIndex((s) => s.node === "ducker_address");
  const piiBeforeAddr = piiIdx !== -1 && (addrIdx === -1 || piiIdx < addrIdx);

  let working = text;
  const piiEntities: Array<{ type: string; span: string }> = [];
  const addressExtracted: Record<string, string> = {};
  const datetimeExtracted: Array<Record<string, unknown>> = [];

  const runPii = () => {
    const idRe = /\b[0-9]{13}\b/g;
    const phoneRe = /(?:0|๐)[0-9๐-๙]{1,2}-[0-9๐-๙]{3}-[0-9๐-๙]{4}/g;
    const emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
    const nameRe = /(?:Khun\s+[A-Z][a-z]+|คุณ[^\s,()]+(?:\s+[^\s,()]+)?|นางสาว[^\s,()]+(?:\s+[^\s,()]+)?)/g;

    for (const m of working.match(nameRe) ?? []) {
      piiEntities.push({ type: "NAME", span: m });
    }
    working = working.replace(nameRe, "[NAME]");

    for (const m of working.match(idRe) ?? []) {
      piiEntities.push({ type: "THAI_ID", span: m });
    }
    working = working.replace(idRe, "[THAI_ID]");

    for (const m of working.match(phoneRe) ?? []) {
      piiEntities.push({ type: "PHONE", span: m });
    }
    working = working.replace(phoneRe, "[PHONE]");

    for (const m of working.match(emailRe) ?? []) {
      piiEntities.push({ type: "EMAIL", span: m });
    }
    working = working.replace(emailRe, "[EMAIL]");
  };

  const runAddress = () => {
    const addrMatch = working.match(
      /(?:บ้านเลขที่\s*)?[0-9๐-๙/]+(?:\s+หมู่\s*[0-9๐-๙]+)?(?:\s+ถ\.[^\s]+)?(?:\s+(?:แขวง|ต\.)[^\s]+)(?:\s+(?:เขต|อ\.)[^\s]+)(?:\s+(?:จ\.|กรุงเทพมหานคร|กทม\.?)[^\s]*)?(?:\s+[0-9]{5})?/
    );
    if (addrMatch) {
      addressExtracted.full_address = addrMatch[0].trim();
      const post = addrMatch[0].match(/([0-9]{5})$/);
      if (post) addressExtracted.postcode = post[1];
      working = working.replace(addrMatch[0], "[ADDRESS]");
    }
  };

  const runTime = () => {
    const dateMatch = working.match(
      /(?:[0-9๐-๙]{1,2}\s+(?:มี\.ค\.|ม\.ค\.|ก\.พ\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)\s+[0-9๐-๙]{4}|[0-9]{1,2}\/[0-9]{1,2}\/[0-9]{4}|พรุ่งนี้\s*[0-9]+\s*โมง)/
    );
    if (dateMatch) {
      datetimeExtracted.push({
        iso_value: "2026-03-12T00:00:00+07:00",
        raw_text: dateMatch[0],
      });
      working = working.replace(dateMatch[0], "[DATE]");
    }
  };

  const latencyByNode: Record<string, number> = {
    ducker_pii: 12.4,
    ducker_address: 18.1,
    ducker_time: 6.8,
  };

  for (const s of active) {
    if (s.node === "ducker_pii" && piiBeforeAddr) runPii();
    else if (s.node === "ducker_address") runAddress();
    else if (s.node === "ducker_pii" && !piiBeforeAddr) runPii();
    else if (s.node === "ducker_time") runTime();
  }

  const trace = active.map((s, idx) => ({
    step: idx + 1,
    node: s.node,
    status: "ok" as const,
    latency_ms: latencyByNode[s.node] ?? 8.0,
    fallback_used: false,
    text_changed: working !== text,
    error: null,
  }));

  const totalLatency = Number(
    trace.reduce((acc, t) => acc + t.latency_ms, 0).toFixed(1)
  );

  return {
    ...STATIC_PRECOMPUTED_RESPONSE,
    request_id: "req_df_static_preview",
    total_latency_ms: totalLatency,
    raw_input_text: text,
    final_text: working,
    extracted: {
      pii: piiEntities,
      address: addressExtracted,
      datetime: datetimeExtracted,
      sku: {},
    },
    trace,
  };
}

export default function PlaygroundPage() {
  const initialPresets = useMemo(() => augmentPresets(STATIC_PRESETS), []);
  const [viewMode, setViewMode] = useState<"simple" | "dev">("simple");
  const [apiStatus, setApiStatus] = useState<ApiStatus>("Static Preview");
  const [nodes, setNodes] = useState<NodeInfo[]>(STATIC_NODES);
  const [presets, setPresets] = useState<PresetInfo[]>(initialPresets);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    initialPresets[0].preset_id
  );
  const [selectedSampleKind, setSelectedSampleKind] = useState<string>(
    DEFAULT_SAMPLES[0].kind
  );
  const [sampleNote, setSampleNote] = useState<string | null>(
    DEFAULT_SAMPLES[0].note ?? null
  );
  const [steps, setSteps] = useState<StepConfig[]>(initialPresets[0].steps);
  const [history, setHistory] = useState<StepConfig[][]>([]);
  const [inputText, setInputText] = useState<string>(
    DEFAULT_SAMPLES[0].input_text
  );
  const [result, setResult] = useState<PipelineRunResponse | null>(() =>
    computeStaticFallback(DEFAULT_SAMPLES[0].input_text, initialPresets[0].steps)
  );
  const [activeTab, setActiveTab] = useState<"trace" | "diff">("trace");
  const [isRunning, setIsRunning] = useState(false);
  const [autoRun, setAutoRun] = useState(true);
  const [showColdStartHint, setShowColdStartHint] = useState(false);
  const [showThaiNotice, setShowThaiNotice] = useState(true);
  const [swapPulseTick, setSwapPulseTick] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const hasMountedRef = useRef(false);
  const runTimestampsRef = useRef<number[]>([]);

  useEffect(() => {
    let cancelled = false;
    setApiStatus("Warming up...");
    const coldTimer = setTimeout(() => {
      if (!cancelled) setShowColdStartHint(true);
    }, 2000);

    async function loadInitial() {
      try {
        const [healthRes, nodesRes, presetsRes] = await Promise.all([
          fetch("/api/v1/health"),
          fetch("/api/v1/nodes"),
          fetch("/api/v1/presets"),
        ]);

        if (!cancelled && healthRes.ok) {
          setApiStatus("Live API");
          try {
            const runRes = await fetch("/api/v1/pipeline/run", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                input_text: DEFAULT_SAMPLES[0].input_text,
                steps: initialPresets[0].steps,
              }),
            });
            if (!cancelled && runRes.ok) {
              const liveData: PipelineRunResponse = await runRes.json();
              setResult(liveData);
            }
          } catch {
            // Keep initial fallback result if live initial run fails
          }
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
            setPresets(augmentPresets(loadedPresets));
          }
        }
      } catch {
        if (!cancelled) {
          setApiStatus("Static Preview");
        }
      } finally {
        clearTimeout(coldTimer);
        if (!cancelled) {
          setShowColdStartHint(false);
        }
      }
    }

    loadInitial();
    return () => {
      cancelled = true;
      clearTimeout(coldTimer);
    };
  }, [initialPresets]);

  const currentPreset = useMemo(
    () => presets.find((p) => p.preset_id === selectedPresetId) ?? presets[0],
    [presets, selectedPresetId]
  );

  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [n.node_id, n])),
    [nodes]
  );

  const orderDirty = useMemo(() => {
    const preset = currentPreset ?? STATIC_PRESETS[0];
    const defaultOrder = preset.steps.map((s) => s.node).join("|");
    const currentOrder = steps.map((s) => s.node).join("|");
    return currentOrder !== defaultOrder;
  }, [currentPreset, steps]);

  const updateStepsWithHistory = (updater: (prev: StepConfig[]) => StepConfig[]) => {
    setSteps((prev) => {
      setHistory((h) => [...h.slice(-19), prev]);
      return updater(prev);
    });
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setSteps(previous);
  };

  const handleReset = () => {
    const preset = currentPreset ?? STATIC_PRESETS[0];
    setHistory((h) => [...h.slice(-19), steps]);
    setSteps(preset.steps.map((s) => ({ ...s, config: { ...s.config } })));
    if (preset.samples.length > 0) {
      setSelectedSampleKind(preset.samples[0].kind);
      setInputText(preset.samples[0].input_text);
      setSampleNote(preset.samples[0].note ?? null);
    }
    setErrorMsg(null);
  };

  const handleSelectPreset = (preset: PresetInfo) => {
    setSelectedPresetId(preset.preset_id);
    setSteps(preset.steps.map((s) => ({ ...s, config: { ...s.config } })));
    setHistory([]);
    if (preset.samples.length > 0) {
      setSelectedSampleKind(preset.samples[0].kind);
      setInputText(preset.samples[0].input_text);
      setSampleNote(preset.samples[0].note ?? null);
    }
    setErrorMsg(null);
  };

  const handleSelectSample = (sample: PresetSample) => {
    setSelectedSampleKind(sample.kind);
    setInputText(sample.input_text);
    setSampleNote(sample.note ?? null);
    setErrorMsg(null);
  };

  const toggleStep = (index: number) => {
    updateStepsWithHistory((prev) =>
      prev.map((s, i) => (i === index ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const handleToggleNodeById = (nodeId: string) => {
    updateStepsWithHistory((prev) =>
      prev.map((s) => (s.node === nodeId ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const handleRemoveNodeById = (nodeId: string) => {
    updateStepsWithHistory((prev) => prev.filter((s) => s.node !== nodeId));
  };

  const handleAddNodeById = (nodeId: string) => {
    updateStepsWithHistory((prev) => {
      if (prev.some((s) => s.node === nodeId)) return prev;
      return [...prev, { node: nodeId, enabled: true, config: {} }];
    });
  };

  const handleReorderNodes = (orderedNodeIds: string[]) => {
    updateStepsWithHistory((prev) => {
      const byId = new Map(prev.map((s) => [s.node, s]));
      const next: StepConfig[] = [];
      for (const id of orderedNodeIds) {
        const existing = byId.get(id);
        if (existing) {
          next.push(existing);
          byId.delete(id);
        } else {
          next.push({ node: id, enabled: true, config: {} });
        }
      }
      for (const leftover of byId.values()) {
        next.push(leftover);
      }
      return next;
    });
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    updateStepsWithHistory((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const canSwapPiiAddress = useMemo(() => {
    const hasPii = steps.some((s) => s.node === "ducker_pii");
    const hasAddr = steps.some((s) => s.node === "ducker_address");
    return hasPii && hasAddr;
  }, [steps]);

  const handleSwapPiiAddress = () => {
    updateStepsWithHistory((prev) => {
      const piiIdx = prev.findIndex((s) => s.node === "ducker_pii");
      const addrIdx = prev.findIndex((s) => s.node === "ducker_address");
      if (piiIdx === -1 || addrIdx === -1) return prev;
      const next = [...prev];
      const temp = next[piiIdx];
      next[piiIdx] = next[addrIdx];
      next[addrIdx] = temp;
      return next;
    });
    setSwapPulseTick((t) => t + 1);
  };

  const handleRun = useCallback(async () => {
    const now = Date.now();
    runTimestampsRef.current = runTimestampsRef.current.filter(
      (t) => now - t < 2000
    );
    runTimestampsRef.current.push(now);
    if (runTimestampsRef.current.length >= 3) {
      setErrorMsg("ส่งถี่เกินไป ลองใหม่ในอีกสักครู่");
      return;
    }

    if (steps.length === 0) {
      setResult(computeStaticFallback(inputText, steps));
      return;
    }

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
      if (res.status === 429) {
        setErrorMsg("ส่งถี่เกินไป ลองใหม่ในอีกสักครู่");
      } else if (res.status >= 400 && res.status < 500) {
        setErrorMsg(data?.detail || `Error ${res.status}`);
      } else if (!res.ok) {
        setResult(computeStaticFallback(inputText, steps));
        setApiStatus("Static Preview");
      } else {
        setResult(data);
        setApiStatus("Live API");
      }
    } catch {
      setResult(computeStaticFallback(inputText, steps));
      setApiStatus("Static Preview");
    } finally {
      clearTimeout(timer);
      setIsRunning(false);
      setShowColdStartHint(false);
    }
  }, [inputText, steps]);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (!autoRun) return;
    if (!inputText.trim() || inputText.length > 3000) return;
    const timer = setTimeout(() => {
      void handleRun();
    }, 450);
    return () => clearTimeout(timer);
  }, [autoRun, handleRun, inputText]);

  return (
    <main className="mx-auto max-w-[1380px] space-y-6 px-4 pt-6 pb-44 sm:px-6 md:pb-6">
      <Navbar
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        apiStatus={apiStatus}
      />

      {/* Zone 1: Interactive LEGO Pipeline Baseplate */}
      <RagMap
        nodes={nodes}
        steps={steps}
        viewMode={viewMode}
        inputText={inputText}
        isRunning={isRunning}
        orderDirty={orderDirty}
        canUndo={history.length > 0}
        autoRun={autoRun}
        onToggleAutoRun={() => setAutoRun((v) => !v)}
        onUndo={handleUndo}
        onReset={handleReset}
        onToggleNode={handleToggleNodeById}
        onRemoveNode={handleRemoveNodeById}
        onAddNode={handleAddNodeById}
        onReorderNodes={handleReorderNodes}
        swapPulseTick={swapPulseTick}
      />

      {/* ZONE 2 (QUIET, FLAT): Left 40% / Right 60%, Thin Dividers, One Banner at a Time */}
      <section
        aria-label="Zone 2: Workbench & Inspector"
        className="border-t border-b border-[#E7E5EF] py-6"
      >
        {/* Single Active Banner Slot (Cold Start OR Thai Language Notice — never both) */}
        {(showColdStartHint || showThaiNotice) && (
          <div className="mb-4">
            {showColdStartHint ? (
              <div className="flex items-center justify-between gap-2 rounded border border-[#F59E0B] bg-[#FFFBEB] px-3 py-1.5 text-[#92400E]">
                <div className="flex items-center gap-1.5">
                  <svg
                    className="h-[15px] w-[15px] shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z" />
                  </svg>
                  <span className="text-[12px] leading-[18px]">
                    เซิร์ฟเวอร์กำลังตื่น อาจใช้เวลาสักครู่
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowColdStartHint(false)}
                  className="shrink-0 cursor-pointer text-[11px] font-medium underline"
                >
                  ปิด
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded border border-[#F59E0B] bg-[#FFFBEB] px-3 py-1.5 text-[#92400E]">
                <div className="flex items-center gap-1.5">
                  <svg
                    className="h-[15px] w-[15px] shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="m12 3 9 16H3L12 3z" />
                    <path d="M12 9v4M12 17h.01" />
                  </svg>
                  <span className="text-[12px] leading-[18px]">
                    ระบบออกแบบสำหรับภาษาไทย ข้อความภาษาอื่นอาจให้ผลไม่แม่นยำ
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowThaiNotice(false)}
                  className="shrink-0 cursor-pointer text-[11px] font-medium underline"
                >
                  ปิด
                </button>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[2fr_3fr]">
          <PipelineControls
            viewMode={viewMode}
            presets={presets}
            selectedPresetId={selectedPresetId}
            currentPreset={currentPreset}
            selectedSampleKind={selectedSampleKind}
            sampleNote={sampleNote}
            steps={steps}
            nodeMap={nodeMap}
            canUndo={history.length > 0}
            canSwapPiiAddress={canSwapPiiAddress}
            orderDirty={orderDirty}
            inputText={inputText}
            isRunning={isRunning}
            apiStatus={apiStatus}
            showColdStartHint={showColdStartHint}
            errorMsg={errorMsg}
            onSelectPreset={handleSelectPreset}
            onSelectSample={handleSelectSample}
            onUndo={handleUndo}
            onReset={handleReset}
            onSwapPiiAddress={handleSwapPiiAddress}
            onToggleStep={toggleStep}
            onMoveStep={moveStep}
            onChangeInputText={(text) => {
              setInputText(text);
            }}
            onRun={handleRun}
          />

          {/* RIGHT 60% (Flat, quiet, exactly two tabs — full width on mobile) */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-col justify-between gap-2 border-b border-[#E7E5EF] pb-2 sm:flex-row sm:items-center">
              <div
                role="tablist"
                aria-label="ผลลัพธ์การประมวลผล"
                className="grid w-full grid-cols-2 gap-2 sm:inline-flex sm:w-auto"
              >
                <button
                  type="button"
                  id="tab-trace-entities"
                  role="tab"
                  aria-selected={activeTab === "trace"}
                  aria-controls="panel-trace-entities"
                  onClick={() => setActiveTab("trace")}
                  className={`cursor-pointer rounded-md px-3 py-1 text-center text-[11px] transition-colors sm:text-left ${
                    activeTab === "trace"
                      ? "bg-[#F3E8FF] font-semibold text-[#4C1D95]"
                      : "text-[#6B6880] hover:text-[#1F1B2E]"
                  }`}
                >
                  <span className="block">ผลการทำงาน</span>
                  {viewMode === "dev" && (
                    <span className="block font-mono text-[11px] text-[#6B6880]">
                      Trace &amp; Entities
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  id="tab-diff"
                  role="tab"
                  aria-selected={activeTab === "diff"}
                  aria-controls="panel-diff"
                  onClick={() => setActiveTab("diff")}
                  className={`cursor-pointer rounded-md px-3 py-1 text-center text-[11px] transition-colors sm:text-left ${
                    activeTab === "diff"
                      ? "bg-[#F3E8FF] font-semibold text-[#4C1D95]"
                      : "text-[#6B6880] hover:text-[#1F1B2E]"
                  }`}
                >
                  <span className="block">ก่อน / หลัง</span>
                  {viewMode === "dev" && (
                    <span className="block font-mono text-[11px] text-[#6B6880]">
                      Diff
                    </span>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 sm:justify-end">
                {apiStatus === "Static Preview" && (
                  <span className="text-[11px] font-medium text-[#6B6880]">
                    ผลคำนวณไว้ล่วงหน้า (Static Preview)
                  </span>
                )}
                <span className="rounded border border-[#E7E5EF] bg-white px-2 py-0.5 font-mono text-[11px] text-[#1F1B2E] tabular-nums">
                  Total: {(result?.total_latency_ms ?? 0).toFixed(1)} ms
                </span>
              </div>
            </div>

            {activeTab === "trace" ? (
              <div
                role="tabpanel"
                id="panel-trace-entities"
                aria-labelledby="tab-trace-entities"
              >
                <TracePanel result={result} nodes={nodes} viewMode={viewMode} />
              </div>
            ) : (
              <div
                role="tabpanel"
                id="panel-diff"
                aria-labelledby="tab-diff"
              >
                <DiffViewer
                  rawText={result?.raw_input_text ?? inputText}
                  finalText={result?.final_text ?? inputText}
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Zone 3: Output & Export */}
      <ExportSection
        viewMode={viewMode}
        onSwitchToDev={() => setViewMode("dev")}
        result={result}
        inputText={inputText}
        steps={steps}
      />

      {/* Footer: All Modules Catalog (#all-modules) */}
      <ModuleCatalog viewMode={viewMode} nodes={nodes} />
    </main>
  );
}
