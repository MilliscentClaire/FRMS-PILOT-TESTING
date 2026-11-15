import { Check, Clock, X, Circle, AlertCircle, Ban } from "lucide-react";
import type { ApprovalStageData } from "../App";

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

  const getStatusLabel = (status: string, roleType?: string) => {
    switch (status) {
      case "approved":
        return roleType === "client-receipt-submission" ? "Submitted & Checked ✓" : "Approved ✓";
      case "rejected": return "Rejected ✗";
      case "cancelled": return "Cancelled by User";
      case "expired": return "Expired";
      case "pending":
        return roleType === "client-receipt-submission" ? "Action Required (Upload Proof)" : "Awaiting Action";
      case "waiting": return "Not Yet Active";
      default: return "Waiting";
    }
  };

  // Identify which stages are "parallel" (initial operational reviewers) vs billing/sequential stages
  const terminalRoles = new Set(["final-admin", "final-admin-final", "vp-admin", "accountant-revalidation", "client-receipt-submission", "accountant"]);
  const parallelStages = stages.filter((s) => !terminalRoles.has(s.roleType || ""));
  const terminalStagesList = stages.filter((s) => terminalRoles.has(s.roleType || ""));

  const allParallelApproved = parallelStages.every((s) => s.status === "approved");
  const approvedParallelCount = parallelStages.filter((s) => s.status === "approved").length;
  const rejectedAny = stages.some((s) => s.status === "rejected");
  const cancelledAny = stages.some((s) => s.status === "cancelled");
  const expiredAny = stages.some((s) => s.status === "expired");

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

  // ── Admin compact view ───────────────────────────────────────────────────────
  if (variant === "compact") {
    return (
      <div className="space-y-3">
        {/* Parallel Approvals Block */}
        {parallelStages.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">
                Initial Approvals (Simultaneous)
              </span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${allParallelApproved ? "bg-green-100 text-green-700" : rejectedAny ? "bg-red-100 text-red-700" : cancelledAny ? "bg-slate-200 text-slate-700" : "bg-amber-50 text-amber-700"}`}>
                {approvedParallelCount}/{parallelStages.length} cleared
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1">
              {parallelStages.map((stage) => (
                <div
                  key={stage.id || stage.stageOrder}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs ${
                    stage.status === "approved"
                      ? "bg-green-50 border-green-200"
                      : stage.status === "rejected"
                        ? "bg-red-50 border-red-200"
                        : stage.status === "cancelled"
                          ? "bg-slate-100 border-slate-300"
                          : stage.status === "expired"
                            ? "bg-zinc-100 border-zinc-300"
                            : stage.status === "pending"
                              ? "bg-amber-50 border-amber-300"
                              : "bg-gray-50 border-gray-200 opacity-60"
                  }`}
                >
                  {/* Checkbox-style icon */}
                  <div
                    className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border ${getStageColor(stage.status)}`}
                  >
                    {getStageIcon(stage.status)}
                  </div>
                  <span className={`flex-1 font-medium ${stage.status === "waiting" ? "text-gray-400" : "text-gray-700"}`}>
                    {stage.stageName}
                  </span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${getStatusBadgeClass(stage.status)}`}>
                    {getStatusLabel(stage.status, stage.roleType)}
                  </span>
                  {stage.approvedAt && stage.status === "approved" && (
                    <span className="text-[10px] text-gray-400 hidden lg:inline">
                      {new Date(stage.approvedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Terminal / Sequential Stages */}
        {terminalStagesList.length > 0 && (
          <div>
            {parallelStages.length > 0 && (
              <div className="flex items-center gap-2 mb-2">
                <div className="h-px flex-1 bg-gray-200" />
                <span className="text-[10px] text-gray-400 font-medium">then</span>
                <div className="h-px flex-1 bg-gray-200" />
              </div>
            )}
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">
                Final Approvals (Sequential)
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1">
              {terminalStagesList.map((stage) => (
                <div
                  key={stage.id || stage.stageOrder}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs ${
                    stage.status === "approved"
                      ? "bg-green-50 border-green-200"
                      : stage.status === "rejected"
                        ? "bg-red-50 border-red-200"
                        : stage.status === "cancelled"
                          ? "bg-slate-100 border-slate-300"
                          : stage.status === "expired"
                            ? "bg-zinc-100 border-zinc-300"
                            : stage.status === "pending"
                              ? "bg-amber-50 border-amber-300"
                              : "bg-gray-50 border-gray-200 opacity-60"
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border ${getStageColor(stage.status)}`}
                  >
                    {getStageIcon(stage.status)}
                  </div>
                  <span className={`flex-1 font-medium ${stage.status === "waiting" ? "text-gray-400" : "text-gray-700"}`}>
                    {stage.stageName}
                  </span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${getStatusBadgeClass(stage.status)}`}>
                    {getStatusLabel(stage.status, stage.roleType)}
                  </span>
                  {stage.approvedAt && stage.status === "approved" && (
                    <span className="text-[10px] text-gray-400 hidden lg:inline">
                      {new Date(stage.approvedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Overall summary */}
        <div className="text-[11px] text-gray-400 flex items-center gap-1">
          <AlertCircle className="w-3 h-3" />
          {approvedParallelCount} of {stages.length} total approvals received
        </div>
      </div>
    );
  }

  // ── Detailed variant ─────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {/* Parallel stages section */}
      {parallelStages.length > 0 && (
        <div className="border rounded-lg overflow-hidden">
          <div className="bg-gray-50 px-4 py-2 border-b flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
              ⚡ Simultaneous Initial Approvals
            </span>
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${allParallelApproved ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
              {approvedParallelCount}/{parallelStages.length} approved
            </span>
          </div>
          <div className="divide-y">
            {parallelStages.map((stage) => (
              <div key={stage.id || stage.stageOrder} className="flex items-start gap-3 px-4 py-3">
                <div className={`mt-0.5 w-6 h-6 rounded flex items-center justify-center flex-shrink-0 border-2 ${getStageColor(stage.status)}`}>
                  {getStageIcon(stage.status)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-gray-800">{stage.stageName}</span>
                    <span className={`text-xs px-2 py-0.5 rounded ${getStatusBadgeClass(stage.status)}`}>
                      {getStatusLabel(stage.status, stage.roleType)}
                    </span>
                  </div>
                  {stage.approvedAt && (
                    <p className="text-xs text-gray-500 mt-0.5">
                      Reviewed: {new Date(stage.approvedAt).toLocaleString()}
                    </p>
                  )}
                  {stage.comments && (
                    <p className="text-xs text-gray-600 mt-1 italic">"{stage.comments}"</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Terminal stages */}
      {terminalStagesList.length > 0 && (
        <div className="border rounded-lg overflow-hidden">
          <div className="bg-gray-50 px-4 py-2 border-b">
            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
              🔒 Final Sequential Approvals
            </span>
          </div>
          <div className="divide-y">
            {terminalStagesList.map((stage) => (
              <div key={stage.id || stage.stageOrder} className="flex items-start gap-3 px-4 py-3">
                <div className={`mt-0.5 w-6 h-6 rounded flex items-center justify-center flex-shrink-0 border-2 ${getStageColor(stage.status)}`}>
                  {getStageIcon(stage.status)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-gray-800">{stage.stageName}</span>
                    <span className={`text-xs px-2 py-0.5 rounded ${getStatusBadgeClass(stage.status)}`}>
                      {getStatusLabel(stage.status, stage.roleType)}
                    </span>
                  </div>
                  {stage.approvedAt && (
                    <p className="text-xs text-gray-500 mt-0.5">
                      Reviewed: {new Date(stage.approvedAt).toLocaleString()}
                    </p>
                  )}
                  {stage.comments && (
                    <p className="text-xs text-gray-600 mt-1 italic">"{stage.comments}"</p>
                  )}
                  {stage.rejectionReason && (
                    <p className="text-xs text-red-600 mt-1">Reason: {stage.rejectionReason}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
