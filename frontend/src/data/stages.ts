import type { RagStage } from "@/types/duckerflow";

export type SeatType = "head" | "middle" | "terminal" | "side";

export const STAGE_THEME: Record<
  RagStage,
  {
    strip: string;
    bar: string;
    pill: string;
    text: string;
    tint: string;
    border: string;
  }
> = {
  ingest: {
    strip: "bg-[#64748B]",
    bar: "bg-[#64748B]",
    pill: "bg-[#F4F4F5] border-[#64748B] text-[#1F1B2E]",
    text: "text-[#1F1B2E]",
    tint: "bg-[#F4F4F5]",
    border: "border-[#64748B]",
  },
  protect: {
    strip: "bg-[#9333EA]",
    bar: "bg-[#9333EA]",
    pill: "bg-[#F3E8FF] border-[#E9D5FF] text-[#4C1D95]",
    text: "text-[#4C1D95]",
    tint: "bg-[#F3E8FF]/60",
    border: "border-[#9333EA]",
  },
  structure: {
    strip: "bg-[#0EA5E9]",
    bar: "bg-[#0EA5E9]",
    pill: "bg-[#E0F2FE] border-[#0EA5E9] text-[#0369A1]",
    text: "text-[#0369A1]",
    tint: "bg-[#E0F2FE]/60",
    border: "border-[#0EA5E9]",
  },
  chunk: {
    strip: "bg-[#EC4899]",
    bar: "bg-[#EC4899]",
    pill: "bg-[#FCE7F3] border-[#EC4899] text-[#BE185D]",
    text: "text-[#BE185D]",
    tint: "bg-[#FCE7F3]/60",
    border: "border-[#EC4899]",
  },
  query: {
    strip: "bg-[#6366F1]",
    bar: "bg-[#6366F1]",
    pill: "bg-[#EEF2FF] border-[#6366F1] text-[#4338CA]",
    text: "text-[#4338CA]",
    tint: "bg-[#EEF2FF]/80",
    border: "border-[#6366F1]",
  },
};

export const ROW1_STAGE_DEFS: Array<{
  id: RagStage;
  th: string;
  en: string;
  seatType: SeatType;
  slots: number;
  endCap?: boolean;
}> = [
  {
    id: "ingest",
    th: "อ่านเอกสาร",
    en: "Ingest",
    seatType: "head",
    slots: 1,
  },
  {
    id: "protect",
    th: "ปกปิดข้อมูลส่วนตัว",
    en: "Protect",
    seatType: "middle",
    slots: 2,
  },
  {
    id: "structure",
    th: "จัดข้อมูลให้เป็นระเบียบ",
    en: "Structure",
    seatType: "middle",
    slots: 3,
  },
  {
    id: "chunk",
    th: "หั่นเป็นชิ้นพร้อมใช้",
    en: "Chunk",
    seatType: "terminal",
    slots: 1,
    endCap: true,
  },
];
