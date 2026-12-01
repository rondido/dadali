"use client";

// 첫 화면 검색창 바로 위의 지역 탭줄. 지역을 정할 수 있다는 걸 설명 없이 보이게 한다
// 자주 찾는 시·도 몇 곳만 탭으로 두고, 나머지는 "더보기"를 누르면 바둑판으로 펼친다
// 더보기에서 고른 시·도는 탭줄에 끼워 넣어, 지금 고른 지역이 늘 탭줄에 보이게 한다
import { useEffect, useRef, useState } from "react";
import { REGIONS, regionLabel, type RegionCode } from "@/domain/search/conditionValues";

// 공고가 많은 순서 (서울·경기·부산·인천·대구)
const QUICK: RegionCode[] = ["11", "41", "26", "28", "27"];

interface RegionTabsProps {
  region: RegionCode | null; // null이면 전국
  onChange: (region: RegionCode | null) => void;
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
      className={`size-3 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
    >
      <path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const tabClass = (selected: boolean) =>
  `relative flex h-9 shrink-0 items-center gap-1 px-2 text-[15px] sm:px-2.5 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
    selected
      ? "font-semibold text-ink after:absolute after:inset-x-2 sm:after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
      : "text-muted hover:text-ink"
  }`;

export default function RegionTabs({ region, onChange }: RegionTabsProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // 바깥을 누르거나 Esc를 누르면 닫는다
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const tabs: (RegionCode | null)[] = [null, ...QUICK];
  if (region !== null && !QUICK.includes(region)) tabs.push(region);

  const pick = (next: RegionCode | null) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative mb-2 flex w-full items-center">
      <div role="group" aria-label="지역" className="flex items-center">
        {tabs.map((code) => (
          <button
            key={code ?? "all"}
            type="button"
            aria-pressed={region === code}
            onClick={() => pick(code)}
            // 좁은 화면에서는 자주 찾는 시·도 마지막 하나(대구)를 더보기로 넘겨 한 줄에 맞춘다
            className={`${tabClass(region === code)} ${code === QUICK.at(-1) && region !== code ? "max-sm:hidden" : ""}`}
          >
            {code === null ? "전국" : regionLabel(code)}
          </button>
        ))}
        <button
          type="button"
          aria-expanded={open}
          aria-controls="region-more"
          onClick={() => setOpen((v) => !v)}
          className={tabClass(false)}
        >
          더보기
          <ChevronIcon open={open} />
        </button>
      </div>

      {open && (
        <div
          id="region-more"
          className="absolute top-full left-0 z-30 mt-1 grid w-[min(28rem,calc(100vw-2rem))] grid-cols-4 gap-1 rounded-lg bg-surface p-2 shadow-lg motion-safe:animate-fade-in sm:grid-cols-6"
        >
          {REGIONS.map((r) => (
            <button
              key={r.value}
              type="button"
              aria-pressed={region === r.value}
              onClick={() => pick(r.value)}
              className={`h-10 rounded-md text-sm focus-visible:outline-2 focus-visible:outline-primary ${
                region === r.value ? "bg-primary font-semibold text-on-primary" : "text-ink-2 hover:bg-primary-tint hover:text-primary"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
