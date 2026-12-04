"use client";

import { useState } from "react";

export type ApiStatus = "Static Preview" | "Warming up..." | "Live API";

interface NavbarProps {
  viewMode: "simple" | "dev";
  onChangeViewMode: (mode: "simple" | "dev") => void;
  apiStatus: ApiStatus;
  isRunning?: boolean;
}

export default function Navbar({
  viewMode,
  onChangeViewMode,
  apiStatus,
  isRunning = false,
}: NavbarProps) {
  const [bouncing, setBouncing] = useState(false);
  const statusBadgeClass =
    apiStatus === "Live API"
      ? "border-[#BBF7D0] bg-[#ECFDF5] text-[#16A34A]"
      : apiStatus === "Warming up..."
        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
        : "border-[#E2E8F0] bg-[#F1F5F9] text-[#475569]";

  const statusDotClass =
    apiStatus === "Live API"
      ? "bg-[#16A34A]"
      : apiStatus === "Warming up..."
        ? "bg-[#F59E0B]"
        : "bg-[#64748B]";

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E5EF] bg-white px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        {/* Rubber-duck LEGO Brand Logo */}
        <button
          type="button"
          onClick={() => setBouncing(true)}
          onAnimationEnd={() => setBouncing(false)}
          aria-label="DuckerFlow Logo"
          className={`duck-logo shrink-0 cursor-pointer rounded focus:outline-none ${
            isRunning
              ? "duck-running"
              : bouncing
                ? "duck-bouncing"
                : apiStatus === "Warming up..."
                  ? "duck-warming"
                  : ""
          }`}
        >
          <svg
            width="38"
            height="36"
            viewBox="0 0 38 36"
            fill="none"
            aria-hidden="true"
          >
            <rect x="13" y="2" width="5" height="3" rx="1" fill="#A855F7" stroke="#581C87" strokeWidth="1" />
            <rect x="21" y="2" width="5" height="3" rx="1" fill="#A855F7" stroke="#581C87" strokeWidth="1" />
            <rect x="11" y="5" width="17" height="11" rx="2" fill="#9333EA" stroke="#581C87" strokeWidth="1.5" />
            <circle cx="23.5" cy="9.5" r="1.5" fill="#FFFFFF" className="duck-eye" />
            <rect x="28" y="9" width="7" height="5" rx="1.5" fill="#F59E0B" stroke="#92400E" strokeWidth="1.2" />
            <rect x="4" y="13" width="5" height="3" rx="1" fill="#A855F7" stroke="#581C87" strokeWidth="1" />
            <rect x="3" y="16" width="27" height="12" rx="2" fill="#7E22CE" stroke="#581C87" strokeWidth="1.5" />
            <rect x="3" y="28" width="27" height="4" rx="1.5" fill="#581C87" />
            <rect x="9" y="19" width="12" height="6" rx="1.5" fill="#A855F7" stroke="#581C87" strokeWidth="1" />
          </svg>
        </button>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-bold leading-snug tracking-tight text-[#1F1B2E]">
              DuckerFlow
            </h1>
            <a
              href="#all-modules"
              className="hidden sm:inline-flex items-center rounded bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-semibold text-[#4C1D95] transition-colors hover:bg-purple-200/70"
            >
              คู่มือโมดูล
            </a>
            <a
              href="https://github.com/PlamGG/ducker-flow"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded border border-[#E7E5EF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#6B6880] transition-colors hover:border-[#E9D5FF] hover:text-[#1F1B2E]"
            >
              <svg
                aria-hidden="true"
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.73.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
              </svg>
              ดูโค้ดบน GitHub
            </a>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#E9D5FF] bg-[#F3E8FF] px-2.5 py-0.5 text-[11px] font-medium text-[#4C1D95]">
              <svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 3h6m-5 0v5l-5 8.5A2 2 0 0 0 6.7 19h10.6a2 2 0 0 0 1.7-2.5L14 8V3" />
              </svg>
              ข้อมูลสมมติ
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-medium text-[#92400E]">
              <svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 4v5c0 5-3.5 8.5-7 9-3.5-.5-7-4-7-9V7l7-4z" />
              </svg>
              เดโมนี้ไม่เก็บข้อความของคุณ
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#6B6880]">
            ชุดโมดูล NLP ภาษาไทย ที่ช่วยให้ระบบ RAG ภาษาไทยทำงานได้ดีขึ้น
          </p>
          {viewMode === "dev" && (
            <p className="mt-0.5 font-mono text-[11px] text-[#7C3AED]">
              /api/v1/nodes · /api/v1/presets · /api/v1/pipeline/run
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* Mode Switcher */}
        <div
          role="group"
          aria-label="โหมดการแสดงผล"
          className="flex rounded-full border border-[#E7E5EF] bg-[#F4F4F5] p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => onChangeViewMode("simple")}
            className={`cursor-pointer rounded-full px-3 py-1 transition-colors ${
              viewMode === "simple"
                ? "bg-white font-semibold text-[#4C1D95] shadow-sm"
                : "text-[#6B6880] hover:text-[#1F1B2E]"
            }`}
          >
            โหมดทั่วไป
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode("dev")}
            className={`cursor-pointer rounded-full px-3 py-1 transition-colors ${
              viewMode === "dev"
                ? "bg-white font-semibold text-[#4C1D95] shadow-sm"
                : "text-[#6B6880] hover:text-[#1F1B2E]"
            }`}
          >
            โหมด Dev
          </button>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusBadgeClass}`}
        >
          <span className={`h-2 w-2 rounded-full ${statusDotClass}`} />
          {apiStatus}
        </span>
      </div>
    </header>
  );
}
