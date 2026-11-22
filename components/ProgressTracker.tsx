import { Check, Clock, X, Circle, AlertCircle, Ban, Lock } from "lucide-react";
import type { ApprovalStageData } from "../App";
import {
  GBMO_ROLE,
  VPAA_ROLE,
  CLIENT_RECEIPT_ROLE,
  ACCOUNTANT_REVALIDATION_ROLE,
  isInitialOperationalRole,
  isTrackBRole,
} from "../lib/workflowRules";

interface ProgressTrackerProps {
  stages: ApprovalStageData[];
  variant?: "compact" | "detailed";
  isAdmin?: boolean;
}

export function ProgressTracker({
  stages,
  variant = "compact",
  isAdmin = true,
}: ProgressTrackerProps) {
  const getStageIcon = (status: string, size = "sm") => {
    const cls = size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4";
    switch (status) {
      case "approved":
        return <Check className={cls} />;
      case "rejected":
        return <X className={cls} />;
      case "cancelled":
        return <Ban className={cls} />;
      case "expired":
        return <Clock className={cls} />;
      case "pending":
        return <Clock className={cls} />;
      case "waiting":
        return <Circle className={`${cls} opacity-50`} />;
      default:
        return <Circle className={`${cls} opacity-50`} />;
    }
  };

  const getStageColor = (status: string) => {
    switch (status) {
      case "approved":
        return "bg-green-500 text-white border-green-500";
      case "rejected":
        return "bg-red-500 text-white border-red-500";
      case "cancelled":
        return "bg-slate-500 text-white border-slate-500";
      case "expired":
        return "bg-zinc-500 text-white border-zinc-500";
      case "pending":
        return "bg-amber-400 text-white border-amber-400 shadow-amber-200 shadow-md animate-pulse";
      case "waiting":
        return "bg-gray-100 text-gray-400 border-gray-300";
      default:
        return "bg-gray-100 text-gray-400 border-gray-300";
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "approved":
        return "bg-green-50 text-green-700 border border-green-200";
      case "rejected":
        return "bg-red-50 text-red-700 border border-red-200";
      case "cancelled":
        return "bg-slate-100 text-slate-700 border border-slate-300";
      case "expired":
        return "bg-zinc-100 text-zinc-700 border border-zinc-300";
      case "pending":
        return "bg-amber-50 text-amber-700 border border-amber-200";
      case "waiting":
        return "bg-gray-50 text-gray-400 border border-gray-200";
      default:
        return "bg-gray-50 text-gray-400 border border-gray-200";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "approved": return "Approved ✓";
      case "rejected": return "Rejected ✗";
      case "cancelled": return "Cancelled by User";
      case "expired": return "Expired";
      case "pending": return "Awaiting Action";
      case "waiting": return "Not Yet Active";
      default: return "Waiting";
    }
  };

  // ── Dual-track grouping (see lib/workflowRules.js) ──────────────────────────
  //  Box A: initial operational approvers (simultaneous) -> GBMO (locked until all approve)
  //  Box B: Accounting & payment (simultaneous with Box A, sequential inside)
  //  Final: VPAA unlocks only after Box A and Box B are complete
  const initialStages = stages.filter((s) => isInitialOperationalRole(s.roleType));
  const gbmoStages = stages.filter((s) => s.roleType === GBMO_ROLE);
  const trackBStages = stages.filter((s) => isTrackBRole(s.roleType));
  const finalStages = stages.filter((s) => s.roleType === VPAA_ROLE);

  const approvedCount = (list: ApprovalStageData[]) =>
    list.filter((s) => s.status === "approved").length;
  const allApproved = (list: ApprovalStageData[]) =>
    list.length > 0 && list.every((s) => s.status === "approved");
  const rejectedAny = stages.some((s) => s.status === "rejected");
  const cancelledAny = stages.some((s) => s.status === "cancelled");
  const initialDone = allApproved(initialStages);
  const trackBDone = trackBStages.length === 0 || allApproved(trackBStages);
  const trackADone = initialDone && (gbmoStages.length === 0 || allApproved(gbmoStages));

  const rowClass = (status: string) =>
    status === "approved"
      ? "bg-green-50 border-green-200"
      : status === "rejected"
        ? "bg-red-50 border-red-200"
        : status === "cancelled"
          ? "bg-slate-100 border-slate-300"
          : status === "expired"
            ? "bg-zinc-100 border-zinc-300"
            : status === "pending"
              ? "bg-amber-50 border-amber-300"
              : "bg-gray-50 border-gray-200 opacity-60";

  const lockHint = (stage: ApprovalStageData): string | null => {
    if (stage.status !== "waiting") return null;
    if (stage.roleType === GBMO_ROLE)
      return "Locked until Safety/Security Officer & Venue Coordinator approve";
    if (stage.roleType === CLIENT_RECEIPT_ROLE)
      return "Opens once the Chief Financial Officer issues the invoice";
    if (stage.roleType === ACCOUNTANT_REVALIDATION_ROLE)
      return "Opens once the client submits the Official Receipt";
    if (stage.roleType === VPAA_ROLE)
      return "Opens only after Operational AND Accounting tracks are approved";
    return null;
  };

  const StageRow = ({
    stage,
    detailed,
  }: {
    stage: ApprovalStageData;
    detailed: boolean;
  }) => {
    const hint = lockHint(stage);
    return (
      <div
        className={`flex items-start gap-2 px-2.5 py-1.5 rounded-md border text-xs ${rowClass(stage.status)}`}
      >
        <div
          className={`mt-0.5 w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border ${getStageColor(stage.status)}`}
        >
          {getStageIcon(stage.status)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`font-medium ${stage.status === "waiting" ? "text-gray-400" : "text-gray-700"}`}
            >
              {stage.stageName}
            </span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded ${getStatusBadgeClass(stage.status)}`}
            >
              {getStatusLabel(stage.status)}
            </span>
          </div>
          {hint && (
            <p className="text-[10px] text-gray-400 mt-0.5 flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" /> {hint}
            </p>
          )}
          {stage.approvedAt && stage.status === "approved" && (
            <p className="text-[10px] text-gray-500 mt-0.5">
              {detailed
                ? `Reviewed: ${new Date(stage.approvedAt).toLocaleString()}`
                : new Date(stage.approvedAt).toLocaleDateString()}
            </p>
          )}
          {detailed && stage.comments && (
            <p className="text-xs text-gray-600 mt-1 italic">"{stage.comments}"</p>
          )}
          {detailed && stage.rejectionReason && (
            <p className="text-xs text-red-600 mt-1">
              Reason: {stage.rejectionReason}
            </p>
          )}
        </div>
      </div>
    );
  };

  const boxBadge = (done: boolean, label: string) => (
    <span
      className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${done ? "bg-green-100 text-green-700" : rejectedAny ? "bg-red-100 text-red-700" : cancelledAny ? "bg-slate-200 text-slate-700" : "bg-amber-50 text-amber-700"}`}
    >
      {label}
    </span>
  );

  const renderTracks = (detailed: boolean) => (
    <div className="space-y-3" data-testid="progress-tracker-tracks">
      <div
        className={`grid gap-3 ${trackBStages.length > 0 ? "md:grid-cols-2" : "grid-cols-1"}`}
      >
        {/* BOX A — Operational clearance */}
        <div
          className="border rounded-lg overflow-hidden bg-white"
          data-testid="track-a"
        >
          <div className="bg-slate-50 px-3 py-2 border-b flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wide">
              Track A · Operational Clearance
            </span>
            {boxBadge(
              trackADone,
              trackADone
                ? "Cleared"
                : `${approvedCount(initialStages)}/${initialStages.length} initial`,
            )}
          </div>
          <div className="p-2.5 space-y-2">
            {initialStages.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1">
                  Initial Approvals — Simultaneous
                </p>
                <div className="grid grid-cols-1 gap-1">
                  {initialStages.map((st) => (
                    <StageRow
                      key={st.id || st.stageOrder}
                      stage={st}
                      detailed={detailed}
                    />
                  ))}
                </div>
              </div>
            )}
            {gbmoStages.length > 0 && (
              <div>
                <div className="flex items-center gap-2 my-1.5">
                  <div className="h-px flex-1 bg-gray-200" />
                  <span className="text-[10px] text-gray-400 font-medium">
                    then (after all above approve)
                  </span>
                  <div className="h-px flex-1 bg-gray-200" />
                </div>
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1">
                  GBMO Clearance — Sequential
                </p>
                {gbmoStages.map((st) => (
                  <StageRow
                    key={st.id || st.stageOrder}
                    stage={st}
                    detailed={detailed}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* BOX B — Accounting & payment (runs simultaneously with Box A) */}
        {trackBStages.length > 0 && (
          <div
            className="border rounded-lg overflow-hidden bg-white border-indigo-200"
            data-testid="track-b"
          >
            <div className="bg-indigo-50 px-3 py-2 border-b border-indigo-200 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wide">
                Track B · Accounting &amp; Payment
              </span>
              {boxBadge(
                trackBDone,
                trackBDone
                  ? "Cleared"
                  : `${approvedCount(trackBStages)}/${trackBStages.length} steps`,
              )}
            </div>
            <div className="p-2.5 space-y-1.5">
              <p className="text-[10px] text-indigo-500">
                Runs simultaneously with Track A so the client sees the invoice early.
              </p>
              {trackBStages.map((st, i) => (
                <div key={st.id || st.stageOrder} className="flex items-start gap-1.5">
                  <span className="mt-1.5 text-[10px] font-bold text-indigo-400 w-3">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <StageRow stage={st} detailed={detailed} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* FINAL — convergence */}
      {finalStages.length > 0 && (
        <div
          className="border rounded-lg overflow-hidden bg-white"
          data-testid="track-final"
        >
          <div className="bg-gray-50 px-3 py-2 border-b flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-gray-600 uppercase tracking-wide">
              Final Approval · Converges after Track A
              {trackBStages.length > 0 ? " + Track B" : ""}
            </span>
            {boxBadge(
              allApproved(finalStages),
              trackADone && trackBDone ? "Unlocked" : "Locked",
            )}
          </div>
          <div className="p-2.5 grid grid-cols-1 gap-1">
            {finalStages.map((st) => (
              <StageRow
                key={st.id || st.stageOrder}
                stage={st}
                detailed={detailed}
              />
            ))}
          </div>
        </div>
      )}

      {!detailed && (
        <div className="text-[11px] text-gray-400 flex items-center gap-1">
          <AlertCircle className="w-3 h-3" />
          {approvedCount(stages)} of {stages.length} total approvals received
        </div>
      )}
    </div>
  );

  // ── Non-admin (student) simplified view ─────────────────────────────────────
  if (!isAdmin) {
    const allApproved = stages.every((s) => s.status === "approved");
    const anyRejected = stages.some((s) => s.status === "rejected");
    const anyCancelled = stages.some((s) => s.status === "cancelled");
    const anyExpired = stages.some((s) => s.status === "expired");
    const pendingCount = stages.filter((s) => s.status === "pending").length;
    const approvedCount = stages.filter((s) => s.status === "approved").length;

    return (
      <div className="rounded-lg border p-3 text-sm space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-medium text-gray-700">
            {anyRejected
              ? "❌ Request Rejected"
              : anyCancelled
                ? "🚫 Cancelled by User"
                : anyExpired
                  ? "⌛ Request Expired"
                  : allApproved
                    ? "✅ Fully Approved"
                    : `🟡 ${approvedCount} of ${stages.length} stages approved`}
          </span>
          {!anyRejected && !anyCancelled && !anyExpired && !allApproved && (
            <span className="text-xs text-gray-500">{pendingCount} pending</span>
          )}
        </div>
        {/* Mini checkbox row */}
        <div className="flex gap-1 flex-wrap">
          {stages.map((s) => (
            <span
              key={s.id || s.stageOrder}
              title={`${s.stageName}: ${s.status}`}
              className={`inline-flex items-center justify-center w-6 h-6 rounded border text-[10px] font-bold ${getStageColor(s.status)}`}
            >
              {s.status === "approved"
                ? "✓"
                : s.status === "rejected"
                  ? "✗"
                  : s.status === "cancelled"
                    ? "—"
                    : s.stageOrder}
            </span>
          ))}
        </div>
      </div>
    );
  }

  // ── Admin views ──────────────────────────────────────────────────────────────
  return renderTracks(variant !== "compact");
}
