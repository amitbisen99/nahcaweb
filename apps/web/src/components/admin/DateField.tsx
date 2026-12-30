"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CalendarIcon } from "./icons";
import { formatDate } from "@/lib/formatDate";

function isoToMDY(iso?: string | null): string {
  return formatDate(iso, "");
}

function mdyToIso(mdy: string): string {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(mdy.trim());
  if (!match) return "";
  const [, mm, dd, yyyy] = match;
  return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}

// Auto-inserts slashes as digits are typed, e.g. "08202026" -> "08/20/2026" —
// keeps the display format strictly MM/DD/YYYY regardless of the browser's
// locale (a plain <input type="date"> renders per OS/browser locale, which
// isn't guaranteed to be MM/DD/YYYY).
function formatAsTyped(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join("/");
}

const subscribe = () => () => {};

// Today on the admin's own calendar, as YYYY-MM-DD.
function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

// Why the typed date can't be used, or "" when it can (or is empty).
function dateProblem(display: string, earliest: string | undefined, saved: string): string {
  if (!display) return "";
  const iso = mdyToIso(display);
  const parsed = new Date(`${iso}T00:00:00Z`);
  // Rejects half-typed dates and ones like 02/30/2027.
  if (!iso || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) {
    return "Enter a real date as MM/DD/YYYY.";
  }
  // The date already saved on the record stays valid, so old entries can be edited.
  if (earliest && iso < earliest && iso !== saved) return "Past dates can't be selected.";
  return "";
}

export function DateField({
  name,
  label,
  currentValue,
  required,
  compact,
  noPast,
}: {
  name: string;
  label: string;
  currentValue?: string | null;
  required?: boolean;
  // Smaller text and padding, to line up with the admin filter bars.
  compact?: boolean;
  // Days before today can't be picked or typed.
  noPast?: boolean;
}) {
  const [display, setDisplay] = useState(isoToMDY(currentValue));
  const saved = mdyToIso(isoToMDY(currentValue));
  const today = useSyncExternalStore(subscribe, localToday, () => "");
  const earliest = noPast && today ? today : undefined;
  const problem = dateProblem(display, earliest, saved);
  const textRef = useRef<HTMLInputElement>(null);
  // Stops the form being submitted, with the browser's own message bubble.
  useEffect(() => textRef.current?.setCustomValidity(problem), [problem]);
  // Drives the calendar popup only — a real <input type="date"> so we get
  // the browser's native picker UI for free, kept visually hidden (via
  // sr-only, not display:none — showPicker() needs the element to still be
  // rendered) since the typed text field above is what actually displays
  // and is submitted. Picking a date here just updates that text field.
  const nativeRef = useRef<HTMLInputElement>(null);

  return (
    <label className="flex flex-col gap-1">
      <span className={compact ? "text-xs font-medium text-black" : "text-sm font-medium text-black"}>{label}</span>
      <div className="relative">
        <input
          ref={textRef}
          type="text"
          inputMode="numeric"
          placeholder="MM/DD/YYYY"
          required={required}
          value={display}
          onChange={(e) => setDisplay(formatAsTyped(e.target.value))}
          className={`w-full rounded-lg border border-ink/20 bg-white px-3 pr-10 focus:border-brand focus:outline-none ${
            compact ? "py-1.5 text-sm" : "py-2"
          }`}
        />
        <button
          type="button"
          aria-label="Open calendar"
          onClick={() => nativeRef.current?.showPicker?.()}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-black/40 hover:text-brand"
        >
          <CalendarIcon className="h-5 w-5" />
        </button>
        <input
          ref={nativeRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          min={earliest}
          // Belongs to no form, so its own limits never block saving.
          form="date-picker-detached"
          value={mdyToIso(display)}
          onChange={(e) => setDisplay(isoToMDY(e.target.value))}
          className="sr-only"
        />
      </div>
      {problem && display.length === 10 && <span className="text-xs text-red-600">{problem}</span>}
      {/* The form actually submits a clean ISO date under `name` — avoids any
          ambiguity in how a raw MM/DD/YYYY string gets parsed server-side. */}
      <input type="hidden" name={name} value={mdyToIso(display)} />
    </label>
  );
}
