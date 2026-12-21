"use client";

import React from "react";
import { AlertTriangle, Check, Circle, Loader2, ShieldAlert, X } from "lucide-react";
import { MayaPendingApproval, MayaTaskStep } from "@/lib/maya-browser-agent";

interface MayaTaskPanelProps {
  steps: MayaTaskStep[];
  pendingApproval: MayaPendingApproval | null;
  onApprove: () => void;
  onCancelApproval: () => void;
  compact?: boolean;
}

export function MayaTaskPanel({
  steps,
  pendingApproval,
  onApprove,
  onCancelApproval,
  compact = false,
}: MayaTaskPanelProps) {
  if (steps.length === 0 && !pendingApproval) return null;

  const hasRunning = steps.some((s) => s.status === "running");

  return (
    <div
      className={`w-full rounded-2xl bg-[#11152A]/90 border border-white/15 backdrop-blur-xl text-left shadow-elevated ${
        compact ? "px-3.5 py-2.5 space-y-2" : "max-w-md px-4 py-3.5 space-y-2.5"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-sky-300">
          {pendingApproval ? (
            <>
              <ShieldAlert className="w-3.5 h-3.5 text-amber-300" />
              <span className="text-amber-200">Confirmation Required</span>
            </>
          ) : hasRunning ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-300" />
              <span>Maya is Working</span>
            </>
          ) : (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-300" />
              <span className="text-emerald-200">Task Completed</span>
            </>
          )}
        </span>
        <span className="text-[10px] text-ink-inverse-muted tabular-nums">
          {steps.filter((s) => s.status === "done").length}/{steps.length}
        </span>
      </div>

      {steps.length > 0 && (
        <ul className={`space-y-1.5 ${compact ? "max-h-24" : "max-h-40"} overflow-y-auto pr-1`}>
          {steps.map((step) => (
            <li
              key={step.id}
              className="flex items-center gap-2 text-xs text-white/90"
            >
              {step.status === "done" ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : step.status === "running" ? (
                <span className="w-2.5 h-2.5 rounded-full bg-violet-400 animate-pulse shrink-0 mx-0.5" />
              ) : step.status === "awaiting_approval" ? (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              ) : step.status === "error" ? (
                <X className="w-3.5 h-3.5 text-red-400 shrink-0" />
              ) : (
                <Circle className="w-3 h-3 text-white/30 shrink-0 mx-0.5" />
              )}
              <span className={`truncate ${step.status === "error" ? "text-red-200" : ""}`}>
                {step.label}
              </span>
            </li>
          ))}
        </ul>
      )}

      {pendingApproval && (
        <div className="pt-2 border-t border-white/10 space-y-2.5">
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/35 px-3 py-2 text-xs text-amber-100">
            <p className="font-semibold">{pendingApproval.summary}</p>
            {pendingApproval.warning && (
              <p className="text-[11px] opacity-85 mt-0.5">{pendingApproval.warning}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onApprove}
              className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition-colors"
            >
              Approve &amp; Execute
            </button>
            <button
              type="button"
              onClick={onCancelApproval}
              className="py-1.5 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
