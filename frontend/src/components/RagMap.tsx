"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { NodeInfo, RagStage, StepConfig } from "@/types/duckerflow";

interface RagMapProps {
  nodes: NodeInfo[];
  steps: StepConfig[];
  viewMode: "simple" | "dev";
  inputText: string;
  isRunning: boolean;
  orderDirty: boolean;
  canUndo: boolean;
  autoRun: boolean;
  onToggleAutoRun: () => void;
  onUndo: () => void;
  onReset: () => void;
  onToggleNode: (nodeId: string) => void;
  onRemoveNode: (nodeId: string) => void;
  onAddNode: (nodeId: string) => void;
  onReorderNodes?: (orderedNodeIds: string[]) => void;
  swapPulseTick?: number;
}

type SeatType = "head" | "middle" | "terminal" | "side" | "custom";
type ExtendedStage = RagStage | "custom";

interface ModuleSpec {
  id: string;
  stage: ExtendedStage;
  seatType: SeatType;
  defaultSlot: number;
  defaultPlaced: boolean;
  thName: string;
  brand: string;
  monoName: string;
  whatItDoes: string;
  exampleBefore: string;
  exampleAfter: string;
  latencyMs: number;
  modelSlug: string;
  isNew?: boolean;
}

const STAGE_DEFS: Array<{
  id: RagStage;
  th: string;
  en: string;
  seatType: SeatType;
  slots: number;
  stripBg: string;
  tintBg: string;
  borderCls: string;
  endCap?: boolean;
}> = [
  {
    id: "ingest",
    th: "อ่านเอกสาร",
    en: "Ingest",
    seatType: "head",
    slots: 1,
    stripBg: "bg-[#64748B]",
    tintBg: "bg-[#F4F4F5]",
    borderCls: "border-[#64748B]",
  },
  {
    id: "protect",
    th: "ปกปิดข้อมูลส่วนตัว",
    en: "Protect",
    seatType: "middle",
    slots: 2,
    stripBg: "bg-[#9333EA]",
    tintBg: "bg-[#F3E8FF]/60",
    borderCls: "border-[#9333EA]",
  },
  {
    id: "structure",
    th: "จัดข้อมูลให้เป็นระเบียบ",
    en: "Structure",
    seatType: "middle",
    slots: 3,
    stripBg: "bg-[#0EA5E9]",
    tintBg: "bg-[#E0F2FE]/60",
    borderCls: "border-[#0EA5E9]",
  },
  {
    id: "chunk",
    th: "หั่นเป็นชิ้นพร้อมใช้",
    en: "Chunk",
    seatType: "terminal",
    slots: 1,
    stripBg: "bg-[#EC4899]",
    tintBg: "bg-[#FCE7F3]/60",
    borderCls: "border-[#EC4899]",
    endCap: true,
  },
];

const STAGE_STRIP_MAP: Record<ExtendedStage, string> = {
  ingest: "bg-[#64748B]",
  protect: "bg-[#9333EA]",
  structure: "bg-[#0EA5E9]",
  chunk: "bg-[#EC4899]",
  query: "bg-[#6366F1]",
  custom: "bg-[#64748B]",
};

const MODULE_CATALOG: ModuleSpec[] = [
  {
    id: "ducker_ocr",
    stage: "ingest",
    seatType: "head",
    defaultSlot: 0,
    defaultPlaced: true,
    thName: "ซ่อมคำเพี้ยนจากสแกน",
    brand: "DuckerOCR",
    monoName: "ducker_ocr",
    whatItDoes:
      "แก้คำเพี้ยนจาก OCR ภาษาไทย (Rule-based <0.1ms + ByT5 INT8) พร้อม Hard Token Masking กันตัวเลขเพี้ยน 100%",
    exampleBefore: "ใบกำกัขภาษี 4,500 บาท",
    exampleAfter: "ใบกำกับภาษี 4,500 บาท",
    latencyMs: 0,
    modelSlug: "byt5-int8",
  },
  {
    id: "ducker_pii",
    stage: "protect",
    seatType: "middle",
    defaultSlot: 0,
    defaultPlaced: true,
    thName: "ปกปิดข้อมูลส่วนตัว",
    brand: "DuckerPII",
    monoName: "ducker_pii",
    whatItDoes:
      "ตรวจจับและปิดบังข้อมูลส่วนบุคคลภาษาไทย (ชื่อ, เบอร์โทร, อีเมล, ที่อยู่, เลขบัตร) ด้วย ONNX INT8",
    exampleBefore: "คุณสมมติ โทร 080-000-0001",
    exampleAfter: "[NAME] โทร [PHONE]",
    latencyMs: 50.4,
    modelSlug: "duckerpii-onnx-int8",
  },
  {
    id: "ducker_address",
    stage: "structure",
    seatType: "middle",
    defaultSlot: 0,
    defaultPlaced: true,
    thName: "แยกที่อยู่",
    brand: "DuckerAddress",
    monoName: "ducker_address",
    whatItDoes:
      "แยกองค์ประกอบที่อยู่ไทย 5 ขั้น (Regex + GeoThai Trie + CRF) เป็นบ้านเลขที่ ซอย ถนน ตำบล อำเภอ จังหวัด และรหัสไปรษณีย์",
    exampleBefore: "124/5 ต.ประชาธิปัตย์ อ.ธัญบุรี ปทุมธานี 12130",
    exampleAfter: "{subdistrict, district, 12130}",
    latencyMs: 6.3,
    modelSlug: "geothai-crf",
  },
  {
    id: "ducker_time",
    stage: "structure",
    seatType: "middle",
    defaultSlot: 1,
    defaultPlaced: true,
    thName: "แยกวันเวลา",
    brand: "DuckerTime",
    monoName: "ducker_time",
    whatItDoes:
      "แปลงวัน-เวลาภาษาไทยธรรมชาติ (นาฬิกา 6 ช่วง, พ.ศ. ย่อ, คำสัมพัทธ์, คืนข้ามวัน) เป็น ISO-8601 แบบ Rule-based",
    exampleBefore: "คืนวันศุกร์ ตีสอง",
    exampleAfter: "Saturday 02:00:00+07:00",
    latencyMs: 4.0,
    modelSlug: "rule-based",
  },
  {
    id: "ducker_sku",
    stage: "structure",
    seatType: "middle",
    defaultSlot: 2,
    defaultPlaced: true,
    thName: "แยกรหัสสินค้า",
    brand: "DuckerSKU",
    monoName: "ducker_sku",
    whatItDoes:
      "สกัดคุณลักษณะสินค้าไทย 7 ประเภท (Brand, Color, Size, Material, Gender, Quantity, Unit) และแปลงหน่วยแพ็ค",
    exampleBefore: "เสื้อยืดสีดำ ไซส์ XL แพ็ค 3 ตัว",
    exampleAfter: "color: ดำ, size: XL, 3 pcs",
    latencyMs: 0,
    modelSlug: "wangchanberta-int8",
  },
  {
    id: "ducker_chunk",
    stage: "chunk",
    seatType: "terminal",
    defaultSlot: 0,
    defaultPlaced: true,
    thName: "หั่นเอกสาร",
    brand: "DuckerChunk",
    monoName: "ducker_chunk",
    whatItDoes:
      "หั่นเอกสารไทยสำหรับ RAG (CPU-only, ไม่ใช้โมเดล/GPU): ซ่อม PDF noise, คงหัวตาราง Markdown และอ้างอิง page_range",
    exampleBefore: "หน้า 1/5 # สัญญาเช่า หากผู้เช่า...",
    exampleAfter: "contextual_text + page_range",
    latencyMs: 0,
    modelSlug: "rule-based",
  },
  {
    id: "ducker_query",
    stage: "query",
    seatType: "side",
    defaultSlot: 0,
    defaultPlaced: true,
    thName: "แก้คำค้น",
    brand: "DuckerQuery",
    monoName: "ducker_query",
    whatItDoes:
      "เติมคำค้นอัตโนมัติ แก้ลืมเปลี่ยนแป้นเกษมณี แก้คำสะกดผิด และเกลาคำค้น RAG ด้วย Trie (<10ms) + DuckerQuery GGUF",
    exampleBefore: "Lk]k / ดฟหะฟยร",
    exampleAfter: "ศาลา / fastapi",
    latencyMs: 0,
    modelSlug: "trie-gguf",
  },
  {
    id: "custom_module",
    stage: "custom",
    seatType: "custom",
    defaultSlot: 0,
    defaultPlaced: false,
    thName: "โมดูลใหม่",
    brand: "DuckerCustom",
    monoName: "ducker_custom",
    whatItDoes: "สล็อตสาธิตสำหรับเสียบโมดูลใหม่ลงในท่ออัตโนมัติ (Custom Stage)",
    exampleBefore: "ข้อความต้นทางที่ยังไม่จัดรูปแบบ",
    exampleAfter: "ผลลัพธ์จากโมดูลใหม่",
    latencyMs: 5.0,
    modelSlug: "duckercustom-th",
    isNew: true,
  },
];

const CATALOG_MAP = new Map(MODULE_CATALOG.map((m) => [m.id, m]));

const INITIAL_SEATS: Record<string, { stage: ExtendedStage; slot: number }> = {
  ducker_ocr: { stage: "ingest", slot: 0 },
  ducker_pii: { stage: "protect", slot: 0 },
  ducker_address: { stage: "structure", slot: 0 },
  ducker_time: { stage: "structure", slot: 1 },
  ducker_sku: { stage: "structure", slot: 2 },
  ducker_chunk: { stage: "chunk", slot: 0 },
  ducker_query: { stage: "query", slot: 0 },
  custom_module: { stage: "custom", slot: 0 },
};

function isValidSeat(seatType: SeatType, targetSeatType: SeatType): boolean {
  if (seatType === "terminal") return targetSeatType === "terminal";
  if (seatType === "head") return targetSeatType === "head";
  if (seatType === "side") return targetSeatType === "side";
  if (seatType === "custom") return targetSeatType === "custom";
  return targetSeatType === "middle";
}

function getInvalidSeatMessage(mod: ModuleSpec): string {
  if (mod.seatType === "terminal") return "ก้อนนี้วางได้เฉพาะท้ายท่อ";
  if (mod.seatType === "head") return "ก้อนนี้วางได้เฉพาะช่องแรก (อ่านเอกสาร)";
  if (mod.seatType === "side") return "ก้อนนี้วางได้เฉพาะแถวเตรียมคำค้น";
  if (mod.seatType === "custom") return "ก้อนนี้วางได้เฉพาะแถวส่วนเพิ่มเติม";
  return "ก้อนนี้วางได้เฉพาะช่องกลาง (ปกปิดข้อมูล/จัดระเบียบ)";
}

export default function RagMap({
  nodes,
  steps,
  viewMode,
  inputText,
  isRunning,
  orderDirty,
  canUndo,
  autoRun,
  onToggleAutoRun,
  onUndo,
  onReset,
  onToggleNode,
  onRemoveNode,
  onAddNode,
  onReorderNodes,
  swapPulseTick = 0,
}: RagMapProps) {
  const baseplateRef = useRef<HTMLDivElement | null>(null);
  const trayScrollRef = useRef<HTMLDivElement | null>(null);
  const trayDropRef = useRef<HTMLDivElement | null>(null);

  const [extraPlaced, setExtraPlaced] = useState<Record<string, boolean>>({
    ducker_ocr: true,
    ducker_sku: true,
    ducker_chunk: true,
    ducker_query: true,
    custom_module: false,
  });
  const [seats, setSeats] =
    useState<Record<string, { stage: ExtendedStage; slot: number }>>(
      INITIAL_SEATS
    );
  const [customEnabled, setCustomEnabled] = useState(false);
  const [plateHistory, setPlateHistory] = useState<
    Array<{
      extraPlaced: Record<string, boolean>;
      seats: Record<string, { stage: ExtendedStage; slot: number }>;
      customEnabled: boolean;
    }>
  >([]);
  const [hasPlacedOnce, setHasPlacedOnce] = useState(false);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [tapSelectedId, setTapSelectedId] = useState<string | null>(null);
  const [dragOverSlotKey, setDragOverSlotKey] = useState<string | null>(null);
  const [invalidSlotKey, setInvalidSlotKey] = useState<string | null>(null);
  const [invalidToast, setInvalidToast] = useState<string | null>(null);

  const [popoverId, setPopoverId] = useState<string | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ left: number; top: number }>({
    left: 16,
    top: 16,
  });

  const [previewRunning, setPreviewRunning] = useState(false);
  const [runningStepIdx, setRunningStepIdx] = useState(-1);
  const [previewAmber, setPreviewAmber] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [swapPulsing, setSwapPulsing] = useState(false);
  const [mobileTrayOpen, setMobileTrayOpen] = useState(true);

  useEffect(() => {
    if (swapPulseTick <= 0) return;
    setSwapPulsing(true);
    const t = setTimeout(() => setSwapPulsing(false), 950);
    return () => clearTimeout(t);
  }, [swapPulseTick]);

  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [n.node_id, n])),
    [nodes]
  );
  const stepMap = useMemo(
    () => new Map(steps.map((s) => [s.node, s])),
    [steps]
  );

  // Sync middle-stage seat positions with steps order (including initial mount)
  const prevStepSigRef = useRef<string | null>(null);
  useEffect(() => {
    const middleOrder = steps
      .map((s) => s.node)
      .filter((id) => CATALOG_MAP.get(id)?.seatType === "middle");
    const sig = middleOrder.join("|");
    if (sig === prevStepSigRef.current) return;
    prevStepSigRef.current = sig;

    setSeats((prev) => {
      const piiIdx = middleOrder.indexOf("ducker_pii");
      const addrIdx = middleOrder.indexOf("ducker_address");
      if (piiIdx === -1 || addrIdx === -1) return prev;
      const piiSeat = prev.ducker_pii;
      const addrSeat = prev.ducker_address;
      const piiBeforeAddr = piiIdx < addrIdx;
      const piiCurrentlyEarlier =
        piiSeat.stage === "protect" && addrSeat.stage === "structure";
      const addrCurrentlyEarlier =
        addrSeat.stage === "protect" && piiSeat.stage === "structure";
      if (
        (piiBeforeAddr && addrCurrentlyEarlier) ||
        (!piiBeforeAddr && piiCurrentlyEarlier)
      ) {
        return {
          ...prev,
          ducker_pii: addrSeat,
          ducker_address: piiSeat,
        };
      }
      return prev;
    });
  }, [steps]);

  const isPlaced = (id: string): boolean => {
    const info = nodeMap.get(id);
    if (info?.status === "ready") return stepMap.has(id);
    return Boolean(extraPlaced[id]);
  };

  const getStatus = (id: string): "ON" | "OFF" | "COMING_SOON" => {
    if (id === "custom_module") return customEnabled ? "ON" : "OFF";
    const info = nodeMap.get(id);
    if (info?.status === "unavailable") return "COMING_SOON";
    const step = stepMap.get(id);
    if (!step) return "ON";
    return step.enabled ? "ON" : "OFF";
  };

  const activeRunningIds = useMemo(() => {
    const ordered: string[] = [];
    for (const st of STAGE_DEFS) {
      for (let s = 0; s < st.slots; s++) {
        const mod = MODULE_CATALOG.find(
          (m) =>
            isPlaced(m.id) &&
            seats[m.id]?.stage === st.id &&
            seats[m.id]?.slot === s &&
            getStatus(m.id) === "ON"
        );
        if (mod) ordered.push(mod.id);
      }
    }
    if (isPlaced("custom_module") && customEnabled) {
      ordered.push("custom_module");
    }
    return ordered;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, extraPlaced, seats, nodes, customEnabled]);

  const effectiveRunning = isRunning || previewRunning;
  useEffect(() => {
    if (!effectiveRunning || activeRunningIds.length === 0) {
      setRunningStepIdx(-1);
      return;
    }
    setRunningStepIdx(0);
    const id = setInterval(() => {
      setRunningStepIdx((prev) => (prev + 1) % activeRunningIds.length);
    }, 520);
    return () => clearInterval(id);
  }, [effectiveRunning, activeRunningIds]);

  // Outside click closes popover
  useEffect(() => {
    if (!popoverId) return;
    const onDocClick = () => setPopoverId(null);
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, [popoverId]);

  const showInvalidToast = (msg: string) => {
    setInvalidToast(msg);
    setTimeout(() => {
      setInvalidToast((curr) => (curr === msg ? null : curr));
    }, 2200);
  };

  const openBrickPopover = (modId: string, anchorEl: HTMLElement) => {
    setPopoverId(modId);
    const plateEl = baseplateRef.current;
    if (!plateEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const plateRect = plateEl.getBoundingClientRect();
    const left = Math.max(
      8,
      Math.min(plateRect.width - 330, rect.left - plateRect.left)
    );
    let top = Math.max(8, rect.bottom - plateRect.top + 6);
    const trayRect = trayDropRef.current?.getBoundingClientRect();
    if (trayRect && rect.bottom + 240 > trayRect.top - 8) {
      top = Math.max(8, rect.top - plateRect.top - 230);
    }
    setPopoverPos({ left, top });
  };

  const pushPlateHistory = () => {
    setPlateHistory((prev) => [
      ...prev.slice(-19),
      { extraPlaced: { ...extraPlaced }, seats: { ...seats }, customEnabled },
    ]);
  };

  const placeModuleAt = (
    modId: string,
    targetStage: ExtendedStage,
    targetSlot: number,
    targetSeatType: SeatType
  ) => {
    const mod = CATALOG_MAP.get(modId);
    if (!mod) return;
    if (!isValidSeat(mod.seatType, targetSeatType)) {
      const key = `${targetStage}:${targetSlot}`;
      setInvalidSlotKey(key);
      showInvalidToast(getInvalidSeatMessage(mod));
      setTimeout(() => setInvalidSlotKey(null), 650);
      return;
    }

    pushPlateHistory();
    const oldSeat = seats[modId];
    const occupant = MODULE_CATALOG.find(
      (m) =>
        isPlaced(m.id) &&
        seats[m.id]?.stage === targetStage &&
        seats[m.id]?.slot === targetSlot &&
        m.id !== modId
    );

    const nextSeats = { ...seats, [modId]: { stage: targetStage, slot: targetSlot } };
    if (occupant) {
      if (isPlaced(modId) && oldSeat) {
        nextSeats[occupant.id] = oldSeat;
      } else {
        // Move occupant to tray if ready or extra
        const occInfo = nodeMap.get(occupant.id);
        if (occInfo?.status === "ready") {
          onRemoveNode(occupant.id);
        } else {
          setExtraPlaced((prev) => ({ ...prev, [occupant.id]: false }));
        }
      }
    }
    setSeats(nextSeats);

    const info = nodeMap.get(modId);
    if (info?.status === "ready") {
      if (!stepMap.has(modId)) {
        onAddNode(modId);
      } else if (onReorderNodes) {
        const orderedReady: string[] = [];
        for (const st of STAGE_DEFS) {
          for (let s = 0; s < st.slots; s++) {
            const found = MODULE_CATALOG.find(
              (m) =>
                (m.id === modId || isPlaced(m.id)) &&
                nextSeats[m.id]?.stage === st.id &&
                nextSeats[m.id]?.slot === s &&
                nodeMap.get(m.id)?.status === "ready"
            );
            if (found && !orderedReady.includes(found.id)) {
              orderedReady.push(found.id);
            }
          }
        }
        if (orderedReady.length > 0) {
          onReorderNodes(orderedReady);
        }
      }
    } else {
      setExtraPlaced((prev) => ({ ...prev, [modId]: true }));
    }

    setHasPlacedOnce(true);
    setTapSelectedId(null);
    setPopoverId(null);
  };

  const unplugModule = (modId: string) => {
    pushPlateHistory();
    const info = nodeMap.get(modId);
    if (info?.status === "ready") {
      onRemoveNode(modId);
    } else {
      setExtraPlaced((prev) => ({ ...prev, [modId]: false }));
    }
    setPopoverId(null);
  };

  const handleResetAll = () => {
    pushPlateHistory();
    setExtraPlaced({
      ducker_ocr: true,
      ducker_sku: true,
      ducker_chunk: true,
      ducker_query: true,
      custom_module: false,
    });
    setSeats(INITIAL_SEATS);
    prevStepSigRef.current = null;
    setCustomEnabled(false);
    setTapSelectedId(null);
    setPopoverId(null);
    setPreviewRunning(false);
    setPreviewAmber(false);
    setPreviewError(false);
    setInvalidToast(null);
    onReset();
  };

  const handleUndoAll = () => {
    setPopoverId(null);
    if (plateHistory.length > 0) {
      const last = plateHistory[plateHistory.length - 1];
      setPlateHistory((prev) => prev.slice(0, -1));
      setExtraPlaced(last.extraPlaced);
      setSeats(last.seats);
      setCustomEnabled(last.customEnabled);
    }
    if (canUndo) {
      onUndo();
    }
  };

  const activeDragOrTapId = draggedId ?? tapSelectedId;
  const activeDragOrTapMod = activeDragOrTapId
    ? CATALOG_MAP.get(activeDragOrTapId) ?? null
    : null;

  const renderBrick = (
    mod: ModuleSpec,
    isTray: boolean,
    isFirstTrayHint = false
  ) => {
    const status = getStatus(mod.id);
    const isOn = status === "ON";
    const isOff = status === "OFF";
    const isSoon = status === "COMING_SOON";
    const isAmber = !isTray && previewAmber && mod.id === "ducker_pii";
    const isErr = !isTray && previewError && mod.id === "ducker_address";
    const isRunningActive =
      !isTray &&
      ((effectiveRunning &&
        runningStepIdx >= 0 &&
        activeRunningIds[runningStepIdx] === mod.id) ||
        (swapPulsing &&
          (mod.id === "ducker_pii" || mod.id === "ducker_address")));

    const brickClass = isSoon
      ? "brick-3d-soon text-[#1F1B2E]"
      : isOn
        ? "brick-3d-on text-white"
        : "brick-3d-off text-[#1F1B2E]";

    const extraCls = [
      "cursor-grab active:cursor-grabbing",
      tapSelectedId === mod.id && isTray ? "ring-2 ring-[#9333EA]" : "",
      isRunningActive ? "brick-running-active" : "",
      isAmber ? "brick-state-amber" : "",
      isErr ? "brick-state-error" : "",
      isTray && isFirstTrayHint && !hasPlacedOnce ? "gentle-tray-pulse" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const subTextCls = isOn ? "text-white/95" : "text-[#1F1B2E]";

    return (
      <div
        key={mod.id}
        draggable
        onDragStart={(e) => {
          setDraggedId(mod.id);
          e.dataTransfer?.setData("text/plain", mod.id);
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDragOverSlotKey(null);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!isTray && !isSoon && mod.id !== "custom_module") {
            onToggleNode(mod.id);
            setPopoverId(null);
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (isTray) {
            setTapSelectedId((curr) => (curr === mod.id ? null : mod.id));
          } else {
            openBrickPopover(mod.id, e.currentTarget);
          }
        }}
        className={`relative flex flex-1 flex-col justify-between gap-1 rounded-lg p-2 select-none transition-transform ${brickClass} ${extraCls}`}
      >
        {isErr && (
          <span
            aria-hidden="true"
            className="absolute top-1/2 -right-1.5 h-4 w-2 -translate-y-1/2 rounded-sm border border-white bg-[#DC2626]"
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-1">
          <div
            className={`inline-flex items-center gap-1 rounded-sm border border-white/40 px-1 py-0.5 ${STAGE_STRIP_MAP[mod.stage]}`}
          >
            {isOn ? (
              <>
                <span className="stud-dot-purple" />
                <span className="stud-dot-purple" />
              </>
            ) : isOff ? (
              <>
                <span className="stud-dot-pale" />
                <span className="stud-dot-pale" />
              </>
            ) : (
              <svg
                className="h-3.5 w-3.5 text-[#1F1B2E]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
            )}
          </div>

          {isAmber ? (
            <span className="inline-flex items-center gap-1 rounded-sm bg-[#FFFBEB] px-1 py-0.5 text-[11px] font-semibold text-[#92400E]">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
              Fallback
            </span>
          ) : isErr ? (
            <span className="inline-flex items-center gap-1 rounded-sm bg-[#FEF2F2] px-1 py-0.5 text-[11px] font-semibold text-[#991B1B]">
              <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
              Error
            </span>
          ) : isSoon ? (
            <span className="text-[11px] font-medium text-[#1F1B2E]">
              เร็ว ๆ นี้
            </span>
          ) : mod.isNew ? (
            <span className="rounded-sm bg-[#9333EA] px-1.5 py-0.5 text-[11px] font-semibold text-white">
              ใหม่
            </span>
          ) : (
            <button
              type="button"
              title="คลิกเพื่อเปิด/ปิดทันที"
              aria-label={`สลับเปิดปิด ${mod.thName}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleNode(mod.id);
                setPopoverId(null);
              }}
              className="flex h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-white/20 hover:bg-white/40"
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isOn ? "bg-[#16A34A]" : "bg-[#9CA3AF]"
                }`}
              />
            </button>
          )}
        </div>

        <div className="min-w-0 overflow-hidden">
          <div className="text-[13px] leading-snug font-semibold break-words">
            {mod.thName}
          </div>
          <div className={`mt-0.5 text-[11px] font-medium ${subTextCls}`}>
            <span className="block truncate">{mod.brand}</span>
            {viewMode === "dev" && (
              <span className="block truncate font-mono text-[10px] opacity-85">
                {mod.monoName}
              </span>
            )}
          </div>
        </div>

        {isTray && isFirstTrayHint && !hasPlacedOnce && (
          <div className="mt-1 rounded-sm bg-[#9333EA] px-1.5 py-0.5 text-center text-[11px] font-semibold text-white">
            ลองลากก้อนแรกขึ้นแผ่น
          </div>
        )}
      </div>
    );
  };

  const popoverMod = popoverId ? CATALOG_MAP.get(popoverId) ?? null : null;
  const popoverStatus = popoverMod ? getStatus(popoverMod.id) : "COMING_SOON";
  const popoverNodeInfo = popoverMod ? nodeMap.get(popoverMod.id) : undefined;
  let firstUnplacedShown = false;

  return (
    <section
      aria-label="Zone 1: DuckerFlow LEGO Playground"
      className="flex flex-col gap-3"
    >
      {/* Slim Controls Row (Directly on dot-grid canvas) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[16px] leading-6 font-semibold tracking-[-0.1px] text-[#1F1B2E]">
            ประกอบท่อเอกสารแบบเลโก้
          </h1>
          {viewMode === "dev" && (
            <span className="font-mono text-[11px] font-medium text-[#6B6880]">
              RagMap Baseplate
            </span>
          )}
          {orderDirty && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]"
                aria-hidden="true"
              />
              <span>ลำดับเปลี่ยน</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E7E5EF] bg-white px-3 py-1 text-[11px] font-medium text-[#1F1B2E] transition-colors hover:bg-[#F4F4F5]"
          >
            <svg
              className="h-[15px] w-[15px]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            <span>เริ่มใหม่</span>
          </button>

          <button
            type="button"
            onClick={handleUndoAll}
            disabled={!canUndo && plateHistory.length === 0}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E7E5EF] bg-white px-3 py-1 text-[11px] font-medium text-[#1F1B2E] transition-colors hover:bg-[#F4F4F5] disabled:cursor-not-allowed disabled:bg-[#F4F4F5] disabled:text-[#6B6880]"
          >
            <svg
              className="h-[15px] w-[15px]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M9 14 4 9l5-5" />
              <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
            </svg>
            <span>ย้อนกลับ</span>
          </button>

          <label
            title="รันผลลัพธ์ทันทีทุกครั้งที่แก้ข้อความหรือสลับก้อน (หากปิด ให้กดปุ่ม รันท่อ เอง)"
            className="group relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E7E5EF] bg-white px-3 py-1 select-none"
          >
            <input
              type="checkbox"
              checked={autoRun}
              onChange={onToggleAutoRun}
              className="h-3.5 w-3.5 rounded border-[#9CA3AF] text-[#9333EA] accent-[#9333EA] focus:ring-[#9333EA]"
            />
            <span className="text-[11px] font-medium text-[#1F1B2E]">
              รันอัตโนมัติ
            </span>
            <span className="pointer-events-none absolute top-full right-0 z-50 mt-1.5 hidden w-64 rounded-md bg-[#1F1B2E] px-2 py-1 text-[12px] leading-snug text-white shadow-md group-focus-within:block group-hover:block">
              รันผลลัพธ์ทันทีทุกครั้งที่แก้ข้อความหรือสลับก้อน (หากปิด ให้กดปุ่ม
              “รันท่อ” เอง)
            </span>
          </label>
        </div>
      </div>

      {/* Big Baseplate Playground Container */}
      <div
        ref={baseplateRef}
        className="ducker-baseplate relative flex flex-col gap-3 rounded-2xl p-4"
      >
        {/* Engraved Hint Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E7E5EF] bg-white px-2.5 py-1.5">
          <span className="text-[12px] font-medium text-[#1F1B2E]">
            ต้องการสกัดที่อยู่/วันที่จริง → วางก่อนปกปิดข้อมูล ·
            หั่นเป็นชิ้นหลังทำความสะอาดข้อความเสมอ
          </span>
          {viewMode === "dev" && (
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-medium text-[#1F1B2E]">
              <span>Ingest</span>
              <span aria-hidden="true">→</span>
              <span>Protect</span>
              <span aria-hidden="true">→</span>
              <span>Structure</span>
              <span aria-hidden="true">→</span>
              <span>Chunk</span>
              <span aria-hidden="true">→</span>
              <span>Vector DB</span>
            </div>
          )}
        </div>

        {/* Mobile finger-swipe hint */}
        <div className="flex items-center justify-between text-[11px] font-medium text-[#4C1D95] md:hidden">
          <span>เลื่อนซ้าย-ขวาด้วยนิ้วเพื่อดูทั้งท่อ →</span>
          <span>แตะก้อนเพื่อตั้งค่า</span>
        </div>

        {/* Main Horizontal Flow (finger-scrollable on mobile/tablet without squeezing) */}
        <div
          className="touch-pan-x overflow-x-auto pb-2"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          <div className="flex min-w-[960px] flex-row items-center gap-3 2xl:min-w-0">
            {/* Left End: Paper Slip (External Source) */}
            <div
              className={`flex w-[136px] shrink-0 flex-col gap-1 rounded-xl border-2 border-dashed border-[#9CA3AF] bg-white p-2 transition-transform ${
                effectiveRunning ? "slip-traveling" : ""
              }`}
              style={{ boxShadow: "4px 4px 0 #CBD5E1" }}
            >
              <div className="flex items-center justify-between gap-1 border-b border-[#E7E5EF] pb-1">
                <span className="text-[11px] font-semibold text-[#1F1B2E]">
                  เอกสารดิบ
                </span>
                {viewMode === "dev" && (
                  <span className="font-mono text-[11px] text-[#6B6880]">
                    Input
                  </span>
                )}
              </div>
              <p className="line-clamp-4 text-[12px] leading-snug text-[#6B6880]">
                {inputText || "ยังไม่มีข้อความ..."}
              </p>
              <span className="mt-auto border-t border-dashed border-[#9CA3AF] pt-1 text-[11px] font-medium text-[#6B6880]">
                ไม่ได้โฮสต์ในเดโม
              </span>
            </div>

            {/* Left Cable + Plug */}
            <div
              className="relative flex shrink-0 items-center"
              aria-hidden="true"
              title="นำเข้าเอกสารเข้าสู่ท่อ DuckerFlow"
            >
              <span className="h-2.5 w-2.5 rounded-full border-2 border-[#9CA3AF] bg-white" />
              <span className="h-1 w-3 bg-[#9CA3AF]" />
              <span className="h-4 w-2.5 rounded-sm border border-[#4C1D95] bg-[#9333EA]" />
              {effectiveRunning && (
                <span className="absolute top-1/2 left-1 h-2.5 w-2.5 -translate-y-1/2 animate-ping rounded-full border border-white bg-[#9333EA]" />
              )}
            </div>

            {/* Printed Stage Regions + Row 2 Lanes */}
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              {/* Row 1: Ingest | Protect | Structure | Chunk (End-cap) */}
              <div className="flex flex-row items-stretch gap-1">
                {STAGE_DEFS.map((st) => {
                  const flexCls =
                    st.slots === 3
                      ? "flex-[3]"
                      : st.slots === 2
                        ? "flex-[2]"
                        : "flex-1";
                  const gridCols =
                    st.slots === 3
                      ? "grid-cols-1 sm:grid-cols-3"
                      : st.slots === 2
                        ? "grid-cols-1 sm:grid-cols-2"
                        : "grid-cols-1";

                  return (
                    <div
                      key={st.id}
                      className={`flex min-w-0 flex-col overflow-hidden rounded-xl border ${st.borderCls} ${st.tintBg} ${
                        st.endCap ? "terminal-endcap" : ""
                      } ${flexCls}`}
                    >
                      <div className={`h-1.5 w-full ${st.stripBg}`} />
                      <div className="flex flex-wrap items-center justify-between gap-1 px-1 pt-1 pb-1">
                        <span className="text-[11px] font-semibold text-[#1F1B2E]">
                          {st.th}
                        </span>
                        <div className="flex items-center gap-1">
                          {st.endCap && (
                            <span className="shrink-0 rounded-sm border border-[#EC4899] bg-white px-1 py-0.5 text-[11px] font-semibold text-[#BE185D]">
                              ปลายท่อ
                            </span>
                          )}
                          {viewMode === "dev" && (
                            <span className="font-mono text-[11px] text-[#6B6880]">
                              {st.en}
                            </span>
                          )}
                        </div>
                      </div>

                      <div
                        className={`grid flex-1 items-stretch gap-1 p-1 ${gridCols}`}
                      >
                        {Array.from({ length: st.slots }).map((_, sIdx) => {
                          const slotKey = `${st.id}:${sIdx}`;
                          const occupant = MODULE_CATALOG.find(
                            (m) =>
                              isPlaced(m.id) &&
                              seats[m.id]?.stage === st.id &&
                              seats[m.id]?.slot === sIdx
                          );
                          const isGlowing = Boolean(
                            activeDragOrTapMod &&
                              isValidSeat(
                                activeDragOrTapMod.seatType,
                                st.seatType
                              )
                          );
                          const isSnapGuide =
                            dragOverSlotKey === slotKey && isGlowing;
                          const isInvalid = invalidSlotKey === slotKey;

                          return (
                            <div
                              key={slotKey}
                              onDragOver={(e) => {
                                e.preventDefault();
                                setDragOverSlotKey(slotKey);
                                if (
                                  draggedId &&
                                  activeDragOrTapMod &&
                                  !isValidSeat(
                                    activeDragOrTapMod.seatType,
                                    st.seatType
                                  )
                                ) {
                                  setInvalidSlotKey(slotKey);
                                  showInvalidToast(
                                    getInvalidSeatMessage(activeDragOrTapMod)
                                  );
                                }
                              }}
                              onDragLeave={() => {
                                setDragOverSlotKey((curr) =>
                                  curr === slotKey ? null : curr
                                );
                                setInvalidSlotKey((curr) =>
                                  curr === slotKey ? null : curr
                                );
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                setDragOverSlotKey(null);
                                setInvalidSlotKey(null);
                                const id =
                                  e.dataTransfer?.getData("text/plain") ||
                                  draggedId;
                                if (id) {
                                  placeModuleAt(id, st.id, sIdx, st.seatType);
                                }
                              }}
                              onClick={() => {
                                if (tapSelectedId) {
                                  placeModuleAt(
                                    tapSelectedId,
                                    st.id,
                                    sIdx,
                                    st.seatType
                                  );
                                }
                              }}
                              className={`relative flex min-h-[88px] min-w-0 flex-col justify-stretch rounded-lg border border-[#E7E5EF] bg-white p-1 ${
                                isGlowing ? "slot-tap-glow cursor-pointer" : ""
                              } ${isSnapGuide ? "slot-snap-guide" : ""} ${
                                isInvalid ? "slot-invalid-shake" : ""
                              }`}
                            >
                              {isInvalid && !occupant ? (
                                <div className="flex h-full flex-col items-center justify-center gap-1 rounded border-2 border-dashed border-[#DC2626] bg-[#FEF2F2] p-1 text-center">
                                  <span
                                    aria-hidden="true"
                                    className="h-2 w-4 rounded-sm bg-[#DC2626]"
                                  />
                                  <span className="text-[11px] font-semibold text-[#991B1B]">
                                    ก้อนนี้วางได้เฉพาะท้ายท่อ
                                  </span>
                                </div>
                              ) : occupant ? (
                                renderBrick(occupant, false)
                              ) : (
                                <div className="stud-footprint flex h-full items-center justify-center rounded border border-dashed border-[#9CA3AF]">
                                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E7E5EF] bg-white text-[14px] font-semibold text-[#1F1B2E]">
                                    +
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Row 2: Query Lane + Custom Stage Placeholder (Coming Soon) */}
              <div className="grid grid-cols-2 items-stretch gap-2">
                {/* Query Lane */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#6366F1] bg-[#EEF2FF]/80 p-2">
                  <div className="flex items-center gap-2">
                    <span className="h-8 w-1.5 shrink-0 rounded-full bg-[#6366F1]" />
                    <div>
                      <span className="text-[11px] font-semibold text-[#4338CA]">
                        เตรียมคำค้น
                      </span>
                      {viewMode === "dev" && (
                        <span className="ml-1 font-mono text-[11px] text-[#6B6880]">
                          Query Lane
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverSlotKey("query:0");
                      if (
                        activeDragOrTapMod &&
                        !isValidSeat(activeDragOrTapMod.seatType, "side")
                      ) {
                        setInvalidSlotKey("query:0");
                        showInvalidToast(
                          getInvalidSeatMessage(activeDragOrTapMod)
                        );
                      }
                    }}
                    onDragLeave={() => {
                      setDragOverSlotKey(null);
                      setInvalidSlotKey(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverSlotKey(null);
                      setInvalidSlotKey(null);
                      const id =
                        e.dataTransfer?.getData("text/plain") || draggedId;
                      if (id) placeModuleAt(id, "query", 0, "side");
                    }}
                    onClick={() => {
                      if (tapSelectedId) {
                        placeModuleAt(tapSelectedId, "query", 0, "side");
                      }
                    }}
                    className={`min-w-[164px] rounded border border-[#6366F1] bg-white p-1 ${
                      activeDragOrTapMod &&
                      isValidSeat(activeDragOrTapMod.seatType, "side")
                        ? "slot-tap-glow cursor-pointer"
                        : ""
                    } ${
                      invalidSlotKey === "query:0" ? "slot-invalid-shake" : ""
                    }`}
                  >
                    {isPlaced("ducker_query") ? (
                      renderBrick(CATALOG_MAP.get("ducker_query")!, false)
                    ) : (
                      <div className="stud-footprint flex h-12 items-center justify-center rounded border border-dashed border-[#9CA3AF]">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E7E5EF] bg-white text-[14px] font-semibold text-[#1F1B2E]">
                          +
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Custom Lane (Coming soon placeholder for future updates) */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#9CA3AF] bg-[#FAFAFC]/90 p-2">
                  <div className="flex items-center gap-2">
                    <span className="h-8 w-1.5 shrink-0 rounded-full bg-[#64748B]" />
                    <div>
                      <span className="text-[11px] font-semibold text-[#1F1B2E]">
                        ส่วนเพิ่มเติม
                      </span>
                      {viewMode === "dev" && (
                        <span className="ml-1 font-mono text-[11px] text-[#6B6880]">
                          Custom Stage
                        </span>
                      )}
                      <p className="text-[11px] text-[#6B6880]">
                        รองรับโมดูลและ Stage ใหม่ในอนาคต
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-dashed border-[#9CA3AF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#6B6880]">
                    เร็ว ๆ นี้
                  </span>
                </div>
              </div>
            </div>

            {/* Right SVG Cable Harness */}
            <div
              className="flex w-[52px] shrink-0 items-stretch self-stretch"
              aria-hidden="true"
              title="เชื่อมต่อทั้งท่อหลักและท่อคำค้นเข้าสู่ Vector DB"
            >
              <svg
                className="h-full w-full overflow-visible"
                viewBox="0 0 52 240"
                preserveAspectRatio="none"
              >
                <path
                  d="M 8 68 L 46 68"
                  stroke="#9CA3AF"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M 8 196 C 28 196, 26 78, 46 78"
                  stroke="#6366F1"
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                />
                <rect
                  x="0"
                  y="60"
                  width="9"
                  height="16"
                  rx="2"
                  fill="#9333EA"
                  stroke="#581C87"
                  strokeWidth="1.5"
                />
                <rect
                  x="0"
                  y="188"
                  width="9"
                  height="16"
                  rx="2"
                  fill="#6366F1"
                  stroke="#3730A3"
                  strokeWidth="1.5"
                />
                <circle
                  cx="47"
                  cy="68"
                  r="4.5"
                  fill="#FFFFFF"
                  stroke="#9CA3AF"
                  strokeWidth="2"
                />
                <circle
                  cx="47"
                  cy="78"
                  r="4.5"
                  fill="#FFFFFF"
                  stroke="#6366F1"
                  strokeWidth="2"
                />
                {effectiveRunning && (
                  <circle
                    r="4"
                    fill="#9333EA"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  >
                    <animateMotion
                      dur="0.7s"
                      repeatCount="indefinite"
                      path="M 8 68 L 46 68"
                    />
                  </circle>
                )}
              </svg>
            </div>

            {/* Right End: External RAG Stack (Vector DB -> LLM) */}
            <div className="flex w-[132px] shrink-0 flex-col items-center">
              <div
                className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-[#9CA3AF] bg-[#F4F4F5] p-2 text-center"
                style={{ boxShadow: "0 4px 0 #CBD5E1" }}
              >
                <svg
                  className="h-[22px] w-[22px] text-[#6B6880]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <ellipse cx="12" cy="5" rx="8" ry="3" />
                  <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
                  <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
                </svg>
                <span className="text-[14px] leading-tight font-semibold text-[#1F1B2E]">
                  Vector DB
                </span>
                {viewMode === "dev" && (
                  <span className="font-mono text-[11px] text-[#6B6880]">
                    Chroma / Qdrant
                  </span>
                )}
                <span className="inline-block rounded-full border border-dashed border-[#9CA3AF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1F1B2E]">
                  ไม่ได้โฮสต์ในเดโม
                </span>
              </div>

              {/* Vertical SVG Cable + Plug Connector */}
              <div
                className="my-0.5 flex flex-col items-center"
                aria-hidden="true"
                title="ดึงข้อมูลจาก Vector DB ส่งต่อให้ LLM"
              >
                <svg width="24" height="32" viewBox="0 0 24 32" fill="none">
                  <circle
                    cx="12"
                    cy="4.5"
                    r="3"
                    fill="#FFFFFF"
                    stroke="#9CA3AF"
                    strokeWidth="2"
                  />
                  <path
                    d="M12 7.5 L12 22"
                    stroke="#9CA3AF"
                    strokeWidth="3"
                    strokeDasharray="3 2.5"
                    strokeLinecap="round"
                  />
                  <path d="M7.5 21 L12 27.5 L16.5 21 Z" fill="#6B6880" />
                  <rect
                    x="7"
                    y="27"
                    width="10"
                    height="4"
                    rx="1.5"
                    fill="#9CA3AF"
                  />
                </svg>
              </div>

              <div
                className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-[#9CA3AF] bg-[#F4F4F5] p-2 text-center"
                style={{ boxShadow: "0 4px 0 #CBD5E1" }}
              >
                <svg
                  className="h-[22px] w-[22px] text-[#6B6880]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M12 4a4 4 0 0 0-4 4v1a3 3 0 0 0-2 5.2A3.5 3.5 0 0 0 8.5 20H12V4Z" />
                  <path d="M12 4a4 4 0 0 1 4 4v1a3 3 0 0 1 2 5.2A3.5 3.5 0 0 1 15.5 20H12" />
                </svg>
                <span className="text-[14px] leading-tight font-semibold text-[#1F1B2E]">
                  LLM
                </span>
                {viewMode === "dev" && (
                  <span className="font-mono text-[11px] text-[#6B6880]">
                    GPT / Claude / Llama
                  </span>
                )}
                <span className="inline-block rounded-full border border-dashed border-[#9CA3AF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1F1B2E]">
                  ไม่ได้โฮสต์ในเดโม
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Status Hint + 4 State Variant Preview Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {tapSelectedId && (
            <div className="flex flex-1 items-center justify-between gap-2 rounded border border-[#9333EA] bg-[#F3E8FF] px-3 py-1 text-[11px] font-medium text-[#4C1D95]">
              <span>เลือกช่องว่างที่เรืองแสงสีม่วงบนแผง เพื่อวางก้อนเลโก้</span>
              <button
                type="button"
                onClick={() => setTapSelectedId(null)}
                className="cursor-pointer font-semibold underline"
              >
                ยกเลิก
              </button>
            </div>
          )}

          {invalidToast && (
            <div className="inline-flex items-center gap-1 rounded border border-[#DC2626] bg-[#FEF2F2] px-3 py-1 text-[11px] font-medium text-[#991B1B]">
              <svg
                className="h-[15px] w-[15px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16h.01" />
              </svg>
              <span>{invalidToast}</span>
            </div>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setPreviewAmber(false);
                setPreviewError(false);
                setInvalidToast(null);
                setPreviewRunning((v) => !v);
              }}
              className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                previewRunning
                  ? "border-[#9333EA] bg-[#F3E8FF] text-[#4C1D95]"
                  : "border-[#E7E5EF] bg-white text-[#6B6880] hover:text-[#1F1B2E]"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full bg-[#9333EA]"
                aria-hidden="true"
              />
              <span>จำลองกำลังรัน</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPreviewRunning(false);
                setPreviewError(false);
                setInvalidToast(null);
                setPreviewAmber((v) => !v);
              }}
              className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                previewAmber
                  ? "border-[#F59E0B] bg-[#FFFBEB] text-[#92400E]"
                  : "border-[#E7E5EF] bg-white text-[#6B6880] hover:text-[#1F1B2E]"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full bg-[#F59E0B]"
                aria-hidden="true"
              />
              <span>ตัวอย่าง: Timeout</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPreviewRunning(false);
                setPreviewAmber(false);
                setInvalidToast(null);
                setPreviewError((v) => !v);
              }}
              className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                previewError
                  ? "border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]"
                  : "border-[#E7E5EF] bg-white text-[#6B6880] hover:text-[#1F1B2E]"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full bg-[#DC2626]"
                aria-hidden="true"
              />
              <span>ตัวอย่าง: Error</span>
            </button>
          </div>
        </div>

        {/* Floating Brick Popover */}
        {popoverMod && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              left: `${popoverPos.left}px`,
              top: `${popoverPos.top}px`,
              boxShadow: "0 4px 0 #581C87",
            }}
            className="absolute z-50 flex max-w-[calc(100vw-32px)] min-w-[240px] flex-col gap-1.5 rounded-xl border-2 border-[#9333EA] bg-white p-3 sm:max-w-[320px] sm:min-w-[260px]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E7E5EF] pb-1.5">
              <div>
                <span className="block text-[14px] font-semibold text-[#1F1B2E]">
                  {popoverMod.thName}
                </span>
                <span className="font-mono text-[11px] text-[#6B6880]">
                  {viewMode === "dev"
                    ? `${popoverMod.brand} · ${popoverMod.monoName}`
                    : popoverMod.brand}
                </span>
              </div>
              <button
                type="button"
                aria-label="ปิด"
                onClick={() => setPopoverId(null)}
                className="cursor-pointer text-[#6B6880] hover:text-[#1F1B2E]"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <p className="text-[12px] text-[#6B6880]">
              {popoverMod.whatItDoes}
            </p>

            <div className="font-mono-thai rounded border border-[#E7E5EF] bg-[#FAFAFC] px-2 py-1 text-[11px]">
              <span className="text-[#6B6880]">
                {popoverMod.exampleBefore}
              </span>{" "}
              <span className="mx-1 text-[#4C1D95]">→</span>{" "}
              <span className="font-semibold text-[#1F1B2E]">
                {popoverMod.exampleAfter}
              </span>
            </div>

            {viewMode === "dev" && (
              <div className="rounded bg-[#1E1B2E] px-2 py-1 font-mono text-[11px] leading-snug text-[#F8FAFC]">
                version: {popoverNodeInfo?.version?.slice(0, 7) || "v1.4.0"} |
                model: {popoverMod.modelSlug} | rag_stage: {popoverMod.stage} |
                status: {popoverStatus} | latency: {popoverMod.latencyMs}ms
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1 pt-1">
              <button
                type="button"
                disabled={popoverStatus === "COMING_SOON"}
                onClick={() => {
                  if (popoverMod.id === "custom_module") {
                    pushPlateHistory();
                    setCustomEnabled((v) => !v);
                  } else {
                    onToggleNode(popoverMod.id);
                  }
                  setPopoverId(null);
                }}
                className="cursor-pointer rounded bg-[#9333EA] px-2.5 py-1 text-[11px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {popoverStatus === "ON" ? "ปิดชั่วคราว" : "เปิดใช้งาน"}
              </button>
              <button
                type="button"
                onClick={() => unplugModule(popoverMod.id)}
                className="cursor-pointer rounded border border-[#E7E5EF] bg-[#F4F4F5] px-2.5 py-1 text-[11px] font-medium text-[#1F1B2E]"
              >
                ถอด
              </button>
              <a
                href="#all-modules"
                onClick={() => setPopoverId(null)}
                className="ml-auto inline-flex items-center gap-0.5 rounded bg-[#F3E8FF] px-2.5 py-1 text-[11px] font-semibold text-[#4C1D95]"
              >
                <span aria-hidden="true">ⓘ</span> รายละเอียด
              </a>
            </div>
          </div>
        )}

        {/* Parts Tray: Bottom Sheet on Mobile, Bottom Edge on Desktop */}
        <div
          id="parts-tray-dropzone"
          ref={trayDropRef}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const id = e.dataTransfer?.getData("text/plain") || draggedId;
            if (id) unplugModule(id);
          }}
          className="fixed inset-x-0 bottom-0 z-40 flex flex-col gap-1 rounded-t-xl border-t-2 border-[#9333EA] bg-white p-2 shadow-xl md:static md:gap-2 md:rounded-xl md:border-2 md:border-[#E7E5EF] md:p-4 md:shadow-none"
        >
          <button
            type="button"
            aria-label={mobileTrayOpen ? "ซ่อนถาดชิ้นส่วน" : "เปิดถาดชิ้นส่วน"}
            onClick={() => setMobileTrayOpen((v) => !v)}
            className="mx-auto flex w-full cursor-pointer touch-manipulation items-center justify-center py-1 md:hidden"
          >
            <span className="h-1 w-10 rounded-full bg-[#C8C1DA]" aria-hidden="true" />
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-semibold text-[#1F1B2E]">
                ถาดชิ้นส่วน
              </span>
              <div
                className="inline-flex items-center gap-1"
                role="group"
                aria-label="เลื่อนถาดชิ้นส่วน"
              >
                <button
                  type="button"
                  aria-label="เลื่อนซ้าย"
                  onClick={() =>
                    trayScrollRef.current?.scrollBy({
                      left: -200,
                      behavior: "smooth",
                    })
                  }
                  className="flex h-7 w-7 cursor-pointer touch-manipulation items-center justify-center rounded border border-[#E7E5EF] bg-[#FAFAFC] text-[#1F1B2E] hover:bg-[#F4F4F5]"
                >
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label="เลื่อนขวา"
                  onClick={() =>
                    trayScrollRef.current?.scrollBy({
                      left: 200,
                      behavior: "smooth",
                    })
                  }
                  className="flex h-7 w-7 cursor-pointer touch-manipulation items-center justify-center rounded border border-[#E7E5EF] bg-[#FAFAFC] text-[#1F1B2E] hover:bg-[#F4F4F5]"
                >
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              </div>
              <span className="hidden text-[12px] text-[#6B6880] md:inline">
                (ส่วนเพิ่มเติมอยู่แถว 2 ด้านขวาของแก้คำค้น)
              </span>
            </div>

            <div className="flex items-center gap-2 md:hidden">
              <span className="text-[11px] font-semibold text-[#4C1D95]">
                แตะก้อนแล้วแตะช่อง
              </span>
              <button
                type="button"
                onClick={() => setMobileTrayOpen((v) => !v)}
                className="cursor-pointer touch-manipulation rounded border border-[#E9D5FF] bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-semibold text-[#4C1D95]"
              >
                {mobileTrayOpen ? "พับถาด" : "เปิดถาด"}
              </button>
            </div>
            <span className="hidden text-[12px] text-[#6B6880] md:inline">
              ลากไปเสียบ หรือจิ้มก้อนแล้วจิ้มช่อง · ลากกลับเพื่อถอด
            </span>
          </div>

          <div
            ref={trayScrollRef}
            style={{ WebkitOverflowScrolling: "touch" }}
            className={`${
              mobileTrayOpen ? "flex" : "hidden md:flex"
            } touch-pan-x snap-x flex-nowrap items-stretch gap-2 overflow-x-auto pb-1 md:pb-2`}
          >
            {MODULE_CATALOG.filter((m) => m.id !== "custom_module").map((mod) => {
              const placed = isPlaced(mod.id);
              if (placed) {
                return (
                  <div
                    key={mod.id}
                    className="flex w-[172px] shrink-0 flex-col"
                  >
                    <div className="flex min-h-[88px] flex-1 flex-col items-center justify-center gap-0.5 rounded border-2 border-dashed border-[#9CA3AF] bg-[#FAFAFC] p-2 text-center">
                      <span className="text-[11px] font-semibold text-[#6B6880]">
                        อยู่บนแผ่น
                      </span>
                      <span className="text-[12px] text-[#6B6880]">
                        {mod.thName}
                      </span>
                    </div>
                  </div>
                );
              }

              const isFirstHint = !firstUnplacedShown;
              firstUnplacedShown = true;
              return (
                <div key={mod.id} className="flex w-[172px] shrink-0 flex-col">
                  {renderBrick(mod, true, isFirstHint)}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
