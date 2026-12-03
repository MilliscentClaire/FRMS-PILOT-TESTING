import { useEffect } from "react";
import { X, Calendar, Clock, MapPin, Users, Package, User, FileText } from "lucide-react";
import {
  formatActivityType,
  formatAdviserStatus,
  formatTime12Hour,
} from "../lib/displayFormatters";
import { getFormClassificationBadgeMeta } from "../lib/formTypeRules";

interface ReservationDetails {
  id: string;
  facility: string;
  date: Date;
  timeStart: string;
  timeEnd: string;
  purpose: string;
  status: string;
  requester: string;
  department?: string;
  activityType?: string;
  approvalStage?: string;
  pendingApprovers?: string[];
  attendees?: number;
  equipment?: string[];
  personnel?: string[];
  description?: string;
  requestingOrg?: string;
  adviserName?: string;
  adviserEmail?: string;
  adviserStatus?: string;
  requestedAmenities?: string[];
  jointSponsorship?: {
    isJointSponsored: boolean;
    partnerName?: string | null;
    contractFileName?: string | null;
    contractUrl?: string | null;
  } | null;
  supportingLetter?: {
    reference?: string | null;
    fileName?: string | null;
    fileUrl?: string | null;
  } | null;
  specialConsideration?: string | null;
  layoutDescription?: string | null;
  layoutFileUrl?: string | null;
  formVariant?: string | null;
  docControlNo?: string | null;
  suspendClasses?: boolean;
}

interface ReservationDetailsModalProps {
  event: ReservationDetails | null;
  isOpen: boolean;
  onClose: () => void;
  canReview?: boolean;
  onOpenApprovals?: () => void;
}

export function ReservationDetailsModal({
  event,
  onClose,
  canReview = false,
  onOpenApprovals,
}: ReservationDetailsModalProps) {
  // Handle Escape key press
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, []);

  if (!event) return null;

  // Format time for display preserving exact minutes
  const formatTime = (time: string): string => formatTime12Hour(time);

  // Get status styling
  const getStatusStyle = (status: string) => {
    switch (status) {
      case "approved":
      case "confirmed":
        return "bg-green-100 text-green-800 border-green-200";
      case "pending":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "rejected":
        return "bg-red-100 text-red-800 border-red-200";
      case "expired":
        return "bg-zinc-100 text-zinc-800 border-zinc-200";
      case "cancelled":
        return "bg-slate-100 text-slate-800 border-slate-200";
      case "completed":
        return "bg-violet-100 text-violet-800 border-violet-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      {/* Modal Content */}
      <div
        className="relative bg-white rounded-xl flex flex-col shadow-[0_8px_30px_rgb(0,0,0,0.12)] max-w-2xl w-[95vw] sm:w-full max-h-[85dvh] overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-gradient-to-r from-[#C41E3A] to-[#A01830] px-6 py-4 text-white">
          <div className="flex items-start justify-between">
            <div className="flex-1 pr-8">
              <h2 id="modal-title" className="text-xl mb-1">
                {event.purpose}
              </h2>
              <p className="text-white/90 text-sm">
                Requested by {event.requester}
              </p>
            </div>
            <button
              onClick={onClose}
              className="flex-shrink-0 p-2 hover:bg-white/20 rounded-lg transition-colors"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Status & Form Classification Badges */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-xs border ${getStatusStyle(
                event.status,
              )}`}
            >
              {event.status === "cancelled"
                ? "Cancelled by User"
                : event.status.charAt(0).toUpperCase() + event.status.slice(1)}
            </span>
            {(() => {
              const formMeta = getFormClassificationBadgeMeta(event);
              return (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs bg-white/95 text-gray-800 border border-white/40 font-medium">
                  {formMeta.shortLabel}
                </span>
              );
            })()}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1 p-6">
          {/* Activity Details Section */}
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-[#C41E3A]/10 flex items-center justify-center">
                <User className="w-4 h-4 text-[#C41E3A]" />
              </div>
              <h3 className="text-gray-900">Activity Details</h3>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 space-y-3">
              <div>
                <label className="text-sm text-gray-600 block mb-1">
                  Event Name
                </label>
                <p className="text-gray-900">{event.purpose}</p>
              </div>

              <div>
                <label className="text-sm text-gray-600 block mb-1">
                  Activity Type
                </label>
                <p className="text-gray-900">
                  {formatActivityType(event.activityType)}
                </p>
              </div>

              {event.description && (
                <div>
                  <label className="text-sm text-gray-600 block mb-1">
                    Description
                  </label>
                  <p className="text-gray-900 leading-relaxed">
                    {event.description}
                  </p>
                </div>
              )}

              <div>
                <label className="text-sm text-gray-600 block mb-1">
                  Organizer
                </label>
                <p className="text-gray-900">{event.requester}</p>
              </div>
              {event.requestingOrg &&
                event.requestingOrg.trim().toLowerCase() !== (event.department || "").trim().toLowerCase() && (
                  <div>
                    <label className="text-sm text-gray-600 block mb-1">
                      Sponsoring Organization
                    </label>
                    <p className="text-gray-900 font-medium">{event.requestingOrg}</p>
                  </div>
                )}
              {event.department && (
                <div>
                  <label className="text-sm text-gray-600 block mb-1">
                    Requesting Office / Department
                  </label>
                  <p className="text-gray-900">{event.department}</p>
                </div>
              )}
              {event.adviserName && (
                <div>
                  <label className="text-sm text-gray-600 block mb-1">
                    Organization Adviser
                  </label>
                  <p className="text-gray-900">
                    {event.adviserName}
                    {event.adviserEmail ? (
                      <span className="text-gray-500 text-xs"> ({event.adviserEmail})</span>
                    ) : null}
                  </p>
                  {event.adviserStatus && (
                    <p className="text-xs text-gray-600 mt-0.5">
                      Status: <span className="font-medium">{formatAdviserStatus(event.adviserStatus)}</span>
                    </p>
                  )}
                </div>
              )}
              {event.suspendClasses && (
                <div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-amber-100 text-amber-800 border border-amber-200 font-medium">
                    Class Suspension / Offset Requested
                  </span>
                </div>
              )}
              {event.specialConsideration && (
                <div className="p-2.5 rounded-md border border-amber-200 bg-amber-50 text-xs text-amber-900 space-y-0.5">
                  <p className="font-semibold">VIP / Special Consideration Directive</p>
                  <p>{event.specialConsideration}</p>
                </div>
              )}
              {event.jointSponsorship?.isJointSponsored && (
                <div className="p-2.5 rounded-md border border-indigo-200 bg-indigo-50 text-xs text-indigo-900 space-y-0.5">
                  <p className="font-semibold">Jointly Sponsored Activity (GBMO Rule #8)</p>
                  <p>
                    Outside Co-Sponsor: <strong>{event.jointSponsorship.partnerName || "Specified partner"}</strong>
                  </p>
                </div>
              )}
              {event.supportingLetter && (event.supportingLetter.reference || event.supportingLetter.fileName || event.supportingLetter.fileUrl) && (
                <div className="p-2.5 rounded-md border border-gray-200 bg-white text-xs text-gray-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-[#C41E3A] shrink-0" />
                    <span className="truncate">
                      <strong>Supporting Letter:</strong>{" "}
                      {event.supportingLetter.reference || event.supportingLetter.fileName}
                    </span>
                  </div>
                  {event.supportingLetter.fileUrl && (
                    <a
                      href={event.supportingLetter.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#C41E3A] underline font-medium shrink-0"
                    >
                      View Document
                    </a>
                  )}
                </div>
              )}
              {(event.pendingApprovers && event.pendingApprovers.length > 0 && event.status === "pending") ? (
                <div className="bg-red-50 border border-red-200 rounded-md p-2.5">
                  <label className="text-xs font-semibold text-red-800 block mb-1">
                    Still Awaiting Approval From ({event.pendingApprovers.length})
                  </label>
                  <ul className="list-disc pl-4 text-xs text-red-900 space-y-0.5">
                    {event.pendingApprovers.map((ap, idx) => (
                      <li key={idx}>{ap}</li>
                    ))}
                  </ul>
                </div>
              ) : event.approvalStage && event.status === "pending" ? (
                <div>
                  <label className="text-sm text-gray-600 block mb-1">
                    Current Approval Stage
                  </label>
                  <p className="text-gray-900">{event.approvalStage}</p>
                </div>
              ) : null}
            </div>
          </div>

          {/* Logistics Section */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                <Package className="w-4 h-4 text-blue-600" />
              </div>
              <h3 className="text-gray-900">Logistics</h3>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 space-y-4">
              {/* Venue */}
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-gray-500 mt-0.5 flex-shrink-0" />
                <div className="flex-1">
                  <label className="text-sm text-gray-600 block mb-1">
                    Venue
                  </label>
                  <p className="text-gray-900">{event.facility}</p>
                </div>
              </div>

              {/* Schedule */}
              <div className="flex items-start gap-3">
                <Calendar className="w-5 h-5 text-gray-500 mt-0.5 flex-shrink-0" />
                <div className="flex-1 w-full">
                  <label className="text-sm text-gray-600 block mb-1">
                    Schedule
                  </label>
                  <div className="text-gray-900 font-medium space-y-1 w-full pr-4">
                    {(() => {
                      try {
                        if ((event as any).dates) {
                          const parsedDates = JSON.parse((event as any).dates);
                          const parsedTimes = (event as any).dateTimes
                            ? JSON.parse((event as any).dateTimes)
                            : {};
                          if (
                            Array.isArray(parsedDates) &&
                            parsedDates.length > 0
                          ) {
                            return parsedDates.map((d: string, i: number) => {
                              const dt = new Date(d);
                              const dateStr = dt.toLocaleDateString("en-US", {
                                weekday: "short",
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              });
                              const key = dt.toDateString();
                              const timeRange = parsedTimes[key]
                                ? `${formatTime(parsedTimes[key].start)} - ${formatTime(parsedTimes[key].end)}`
                                : `${formatTime(event.timeStart)} - ${formatTime(event.timeEnd)}`;
                              return (
                                <div
                                  key={i}
                                  className="flex justify-between border-b border-gray-100 pb-1 last:border-0 last:pb-0"
                                >
                                  <span>{dateStr}</span>
                                  <span className="text-gray-500 text-sm font-normal">
                                    {timeRange}
                                  </span>
                                </div>
                              );
                            });
                          }
                        }
                      } catch (e) {}
                      return (
                        <div className="flex justify-between">
                          <span>
                            {new Date(
                              event.date || event.timeStart,
                            ).toLocaleDateString("en-US", {
                              weekday: "long",
                              month: "long",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                          <span className="text-gray-500 text-sm font-normal">
                            {formatTime(event.timeStart)} -{" "}
                            {formatTime(event.timeEnd)}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Attendees */}
              {event.attendees && (
                <div className="flex items-start gap-3">
                  <Users className="w-5 h-5 text-gray-500 mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <label className="text-sm text-gray-600 block mb-1">
                      Expected Attendees
                    </label>
                    <p className="text-gray-900">{event.attendees} people</p>
                  </div>
                </div>
              )}

              {/* Equipment */}
              {event.equipment && event.equipment.length > 0 && (
                <div>
                  <label className="text-sm text-gray-600 block mb-2">
                    Equipment Needed
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {event.equipment.map((item, index) => (
                      <span
                        key={index}
                        className="inline-flex items-center px-3 py-1 bg-white border border-gray-200 rounded-full text-sm text-gray-700"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Built-In Venue Amenities */}
              {event.requestedAmenities && event.requestedAmenities.length > 0 && (
                <div>
                  <label className="text-sm text-gray-600 block mb-2">
                    Built-In Venue Amenities
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {event.requestedAmenities.map((amenity, index) => (
                      <span
                        key={index}
                        className="inline-flex items-center px-3 py-1 bg-emerald-50 border border-emerald-200 rounded-full text-sm text-emerald-800"
                      >
                        {amenity}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Venue Layout / Floor Plan */}
              {(event.layoutDescription || event.layoutFileUrl) && (
                <div>
                  <label className="text-sm text-gray-600 block mb-1">
                    Venue Floor Plan / Layout
                  </label>
                  {event.layoutDescription && (
                    <p className="text-sm text-gray-900 mb-1.5">{event.layoutDescription}</p>
                  )}
                  {event.layoutFileUrl && (
                    <button
                      type="button"
                      className="text-xs font-medium text-[#C41E3A] underline"
                      onClick={() => {
                        const w = window.open();
                        if (w) {
                          w.document.write(
                            `<img src="${event.layoutFileUrl}" style="max-width:100%;" alt="Venue Layout" />`,
                          );
                        }
                      }}
                    >
                      View Floor Plan
                    </button>
                  )}
                </div>
              )}

              {/* Personnel */}
              {event.personnel && event.personnel.length > 0 && (
                <div>
                  <label className="text-sm text-gray-600 block mb-2">
                    Support Personnel
                  </label>
                  <div className="space-y-2">
                    {event.personnel.map((person, index) => (
                      <div
                        key={index}
                        className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg"
                      >
                        <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                          <User className="w-4 h-4 text-gray-600" />
                        </div>
                        <span className="text-sm text-gray-900">{person}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-4 flex justify-end gap-3">
          {canReview && onOpenApprovals && (
            <button
              onClick={onOpenApprovals}
              className="px-4 py-2 bg-[#C41E3A] hover:bg-[#A01830] text-white rounded-lg transition-colors"
            >
              Review this request
            </button>
          )}
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
