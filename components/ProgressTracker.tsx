import { Check, Clock, X, Circle } from "lucide-react";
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
  const getStageIcon = (status: string) => {
    switch (status) {
      case "approved":
        return <Check className="w-4 h-4" />;
      case "rejected":
        return <X className="w-4 h-4" />;
      case "pending":
        return <Clock className="w-4 h-4" />;
      case "waiting":
        return <Circle className="w-3 h-3" />;
      default:
        return <Circle className="w-3 h-3" />;
    }
  };

  const getStageColor = (status: string) => {
    switch (status) {
      case "approved":
        return "bg-green-500 text-white border-green-500";
      case "rejected":
        return "bg-red-500 text-white border-red-500";
      case "pending":
        return "bg-yellow-500 text-white border-yellow-500";
      case "waiting":
        return "bg-gray-200 text-gray-500 border-gray-300";
      default:
        return "bg-gray-200 text-gray-500 border-gray-300";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "approved":
        return "Approved";
      case "rejected":
        return "Rejected";
      case "pending":
        return "Pending";
      case "waiting":
        return "Waiting";
      default:
        return "Waiting";
    }
  };

  const getStatusEmoji = (status: string) => {
    switch (status) {
      case "approved":
        return "";
      case "rejected":
        return "";
      case "pending":
        return "🟡";
      case "waiting":
        return "";
      default:
        return "";
    }
  };

  if (!isAdmin) {
    // For non-admins, show a simplified generic progress
    const allApproved = stages.every((s) => s.status === "approved");
    const anyRejected = stages.some((s) => s.status === "rejected");
    const currentPending = stages.find((s) => s.status === "pending");

    let statusText = "Processing...";
    let statusEmoji = "🟡";
    if (allApproved) {
      statusText = "Fully Approved";
      statusEmoji = "✅";
    } else if (anyRejected) {
      statusText = "Rejected";
      statusEmoji = "❌";
    } else if (currentPending) {
      statusText = "Awaiting Approvals";
    }

    return (
      <div className="flex items-center gap-2 p-2 bg-gray-50 rounded border text-sm">
        <span>{statusEmoji}</span>
        <span className="font-medium text-gray-700">Status: {statusText}</span>
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:gap-1 text-xs">
          {stages.map((stage, index) => (
            <div
              key={stage.id || stage.stageOrder}
              className="flex flex-col sm:flex-row sm:items-center gap-1"
            >
              <span className="font-medium text-gray-700">
                {stage.stageOrder}. {stage.stageName}:
              </span>
              <div className="flex items-center gap-1 ml-4 sm:ml-0">
                <span>{getStatusEmoji(stage.status)}</span>
                <span
                  className={`
 ${stage.status === "approved" ? "text-green-700" : ""}
 ${stage.status === "rejected" ? "text-red-700" : ""}
 ${stage.status === "pending" ? "text-yellow-700" : ""}
 ${stage.status === "waiting" ? "text-gray-500" : ""}
 `}
                >
                  {getStatusLabel(stage.status)}
                </span>
                {index < stages.length - 1 && (
                  <span className="mx-1 text-gray-400 hidden sm:inline">→</span>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="text-xs text-gray-500">
          Total stages: {stages.length}
        </div>
      </div>
    );
  }

  // Detailed variant with properly aligned progress bar
  return (
    <div className="space-y-4">
      {/* Progress circles row — scrolls horizontally if stages overflow */}
      <div className="overflow-x-auto pb-2">
        <div className="relative flex items-start min-w-max">
          {stages.map((stage, index) => (
            <div
              key={stage.id || stage.stageOrder}
              className="flex flex-col items-center relative"
              style={{ minWidth: "80px", maxWidth: "100px" }}
            >
              {/* Connector line to the right (except last) */}
              {index < stages.length - 1 && (
                <div
                  className={`absolute top-5 left-1/2 w-full h-0.5 transition-colors ${
                    stage.status === "approved" ? "bg-green-400" : "bg-gray-200"
                  }`}
                  style={{ transform: "translateX(0)" }}
                />
              )}
              {/* Circle — positioned above the line */}
              <div
                className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center border-2 flex-shrink-0 transition-colors ${getStageColor(stage.status)}`}
              >
                {getStageIcon(stage.status)}
              </div>
              {/* Label below circle */}
              <div className="mt-2 text-center px-1 w-full">
                <p
                  className={`text-[10px] font-medium leading-tight break-words ${stage.status === "waiting" ? "text-gray-400" : "text-gray-900"}`}
                >
                  {stage.stageName}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Stage Details */}
      <div className="space-y-2">
        {stages.map((stage) => (
          <div
            key={stage.id || stage.stageOrder}
            className="flex items-start gap-2 text-sm"
          >
            <div
              className={`
 w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0
 ${getStageColor(stage.status)}
 `}
            >
              {getStageIcon(stage.status)}
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="font-medium">{stage.stageName}</span>
                <span
                  className={`
 px-2 py-0.5 rounded text-xs
 ${stage.status === "approved" ? "bg-green-100 text-green-700" : ""}
 ${stage.status === "rejected" ? "bg-red-100 text-red-700" : ""}
 ${stage.status === "pending" ? "bg-yellow-100 text-yellow-700" : ""}
 ${stage.status === "waiting" ? "bg-gray-100 text-gray-600" : ""}
 `}
                >
                  {getStatusLabel(stage.status)}
                </span>
              </div>
              <p className="text-xs text-gray-600 mt-0.5">
                {stage.approverRole}{" "}
                {stage.approverName && `- ${stage.approverName}`}
              </p>
              {stage.approvedAt && (
                <p className="text-xs text-gray-500 mt-1">
                  Reviewed: {new Date(stage.approvedAt).toLocaleString()}
                </p>
              )}
              {stage.comments && (
                <p className="text-xs text-gray-700 mt-1 italic">
                  Comment: {stage.comments}
                </p>
              )}
              {stage.rejectionReason && (
                <p className="text-xs text-red-600 mt-1">
                  Reason: {stage.rejectionReason}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
