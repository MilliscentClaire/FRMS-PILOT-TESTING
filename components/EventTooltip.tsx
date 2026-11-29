import { Calendar, Clock, MapPin } from "lucide-react";

interface EventTooltipProps {
  purpose: string;
  facility: string;
  timeStart: string;
  timeEnd: string;
  requester: string;
  department?: string;
  status: string;
  equipment?: string[];
  approvalStage?: string;
  pendingApprovers?: string[];
  needsMyApproval?: boolean;
  isVisible: boolean;
}

export function EventTooltip({
  purpose,
  facility,
  timeStart,
  timeEnd,
  requester,
  department,
  status,
  equipment = [],
  approvalStage,
  pendingApprovers = [],
  needsMyApproval = false,
  isVisible,
}: EventTooltipProps) {
  if (!isVisible) return null;

  // Format time for display
  const formatTime = (time: string): string => {
    const hour = parseInt(time.split(":")[0]);
    if (hour === 0) return "12:00 AM";
    if (hour < 12) return `${hour}:00 AM`;
    if (hour === 12) return "12:00 PM";
    return `${hour - 12}:00 PM`;
  };

  return (
    <div className="absolute left-full top-0 ml-2 z-50 pointer-events-none animate-in fade-in slide-in-from-left-1 duration-200">
      <div className="bg-gray-900 text-white rounded-lg shadow-xl p-3 min-w-[280px] max-w-[320px]">
        {/* Arrow */}
        <div className="absolute left-0 top-4 -ml-2 w-0 h-0 border-t-8 border-t-transparent border-b-8 border-b-transparent border-r-8 border-r-gray-900"></div>

        {/* Content */}
        <div className="space-y-2">
          <h4 className="text-sm text-white truncate">{purpose}</h4>

          <div className="space-y-1.5 text-xs text-gray-300">
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 flex-shrink-0" />
              <span>
                {formatTime(timeStart)} - {formatTime(timeEnd)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{facility}</span>
            </div>

            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
              <span>by {requester}</span>
            </div>
            {department && <div className="pl-5">{department}</div>}
            <div className="pl-5 capitalize">
              {status.replace(/[-_]/g, " ")}
              {needsMyApproval ? " · Needs your review" : ""}
            </div>
            {pendingApprovers.length > 0 && ["pending", "confirmed"].includes(status) ? (
              <div className="pl-5 text-amber-300">
                Awaiting approval: {pendingApprovers.join("; ")}
              </div>
            ) : approvalStage && ["pending", "confirmed"].includes(status) ? (
              <div className="pl-5">Current stage: {approvalStage}</div>
            ) : null}
            {equipment.length > 0 && (
              <div className="pl-5">Resources: {equipment.join(", ")}</div>
            )}
          </div>

          <div className="pt-2 border-t border-gray-700 text-xs text-gray-400">
            Click to view full details
          </div>
        </div>
      </div>
    </div>
  );
}
