import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
import { JointContractBanner } from "./JointContractBanner";
import { getFormClassificationBadgeMeta } from "../lib/formTypeRules";
import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { useNavigate } from "react-router-dom";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { DayPicker } from "react-day-picker";
import "react-day-picker/dist/style.css";
import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "./ui/dialog";
import { Label } from "./ui/label";
import { Checkbox } from "./ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Calendar,
  Clock,
  MapPin,
  Search,
  CheckCircle2,
  XCircle,
  Clock3,
  FileText,
  User as UserIcon,
  Building2,
  Users,
  Edit2,
  Trash2,
  AlertTriangle,
  Loader2,
  CalendarIcon,
  Ban,
  Bell,
  Sparkles,
  MessageSquare,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { ProgressTracker } from "./ProgressTracker";
import { Button } from "./ui/button";
import { toast } from "sonner";
import type { User, FacilityRequest } from "../App";
import { personnelServices } from "./request-form/constants";
import { formatPersonnelRoleLabel } from "../lib/personnelServiceUtils";
import { FACILITY_BUNDLED_INFO } from "./request-form/Step3ResourcesEquipment";

const facilitiesList = [
  "Sports Palace",
  "Chapel",
  "Social Hall",
  "Covered Court A",
  "Covered Court B",
  "Student Pavilion",
  "AVR / E-Library",
  "Dance Studio",
  "AVR-EA",
];

interface ReservationNoteItem {
  id: string;
  reservationId: string;
  kind: string;
  authorEmail: string;
  authorName: string;
  authorRole: string;
  message: string;
  createdAt: string;
}

function ReservationAdvisories({
  reservationId,
  refreshKey = 0,
}: {
  reservationId: string;
  refreshKey?: number;
}) {
  const [notes, setNotes] = useState<ReservationNoteItem[]>([]);

  useEffect(() => {
    let active = true;
    fetchWithAuth(
      `/api/reservation-notes?reservationId=${encodeURIComponent(reservationId)}`,
    )
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (active) setNotes(Array.isArray(data) ? data : []);
      })
      .catch((err) => console.error(err));
    return () => {
      active = false;
    };
  }, [reservationId, refreshKey]);

  if (notes.length === 0) return null;

  return (
    <div
      className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
        <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
        Heads-Up Notes & Advisories ({notes.length})
      </div>
      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
        {notes.map((note) => (
          <div
            key={note.id}
            className="bg-white/90 border border-amber-200 rounded p-2 text-xs space-y-0.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-medium text-gray-900">
                {note.authorName}{" "}
                <span className="text-gray-500 font-normal">
                  ({note.authorRole})
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="text-[10px] py-0">
                  {note.kind}
                </Badge>
                <span className="text-[10px] text-gray-400">
                  {new Date(note.createdAt).toLocaleString()}
                </span>
              </div>
            </div>
            <p className="text-gray-700 whitespace-pre-wrap">{note.message}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

interface RequestTrackingProps {
  currentUser: User;
}

export function RequestTracking({ currentUser }: RequestTrackingProps) {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRequest, setSelectedRequest] = useState<any | null>(null);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [requestToCancel, setRequestToCancel] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [requests, setRequests] = useState<any[]>([]);
  const [notesRefreshKey, setNotesRefreshKey] = useState(0);
  const [showFollowUpDialog, setShowFollowUpDialog] = useState(false);
  const [followUpTarget, setFollowUpTarget] = useState<any | null>(null);
  const [followUpMessage, setFollowUpMessage] = useState("");
  const [isSendingFollowUp, setIsSendingFollowUp] = useState(false);
  const [showReconsiderDialog, setShowReconsiderDialog] = useState(false);
  const [reconsiderTarget, setReconsiderTarget] = useState<any | null>(null);
  const [reconsiderMessage, setReconsiderMessage] = useState("");
  const [isSendingReconsider, setIsSendingReconsider] = useState(false);
  const [expandedPendingMap, setExpandedPendingMap] = useState<Record<string, boolean>>({});

  const formatTrackedBooking = (b: any) => ({
    ...b,
    userEmail: b.user?.email || "",
    userName: b.user?.name || "",
    userRole: b.user?.role || "",
    facility: b.facility?.name || "",
    requestingDepartment: b.user?.department || "",
    date: b.timeStart,
    dates: b.dates,
    dateTimes: b.dateTimes,
    approvalStages: b.workflowStages || [],
    workflowStages: b.workflowStages || [],
    currentStage:
      b.workflowStages?.find((s: any) => s.status === "pending")?.stageOrder || 1,
    createdAt: b.createdAt,
    submittedAt: b.createdAt,
    updatedAt: b.updatedAt,
  });

  const loadRequests = () => {
    fetchWithAuth("/api/bookings")
      .then((res) => res.json())
      .then((data) => {
        if (!Array.isArray(data)) {
          setRequests([]);
          return;
        }
        setRequests(data.map(formatTrackedBooking));
      })
      .catch((err) => console.error(err));
  };

  useEffect(() => {
    loadRequests();
  }, []);

  // Filter user's own requests
  const userRequests = requests.filter(
    (r) => r.userEmail === currentUser.email,
  );

  const filteredRequests = userRequests.filter((request) => {
    const matchesSearch =
      request.facility.toLowerCase().includes(searchQuery.toLowerCase()) ||
      request.purpose.toLowerCase().includes(searchQuery.toLowerCase()) ||
      request.requestingDepartment
        .toLowerCase()
        .includes(searchQuery.toLowerCase());

    return matchesSearch;
  });

  const pendingRequests = userRequests.filter((r) => r.status === "pending");
  const approvedRequests = userRequests.filter(
    (r) => r.status === "approved" || r.status === "confirmed"
  );
  const completedRequests = userRequests.filter((r) => r.status === "completed");
  const rejectedRequests = userRequests.filter((r) => r.status === "rejected");
  const expiredRequests = userRequests.filter((r) => r.status === "expired");
  const cancelledRequests = userRequests.filter((r) => r.status === "cancelled");

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
      case "confirmed":
        return (
          <Badge className="bg-green-600">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            {status === "confirmed" ? "Confirmed" : "Approved"}
          </Badge>
        );
      case "completed":
        return (
          <Badge className="bg-violet-600">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Cleared / Completed
          </Badge>
        );
      case "rejected":
        return (
          <Badge variant="destructive">
            <XCircle className="w-3 h-3 mr-1" />
            Rejected
          </Badge>
        );
      case "cancelled":
        return (
          <Badge className="bg-slate-600 text-white hover:bg-slate-600">
            <Ban className="w-3 h-3 mr-1" />
            Cancelled by User
          </Badge>
        );
      case "expired":
        return (
          <Badge className="bg-zinc-600 text-white hover:bg-zinc-600">
            <Clock3 className="w-3 h-3 mr-1" />
            Expired
          </Badge>
        );
      case "pending":
        return (
          <Badge className="bg-yellow-600">
            <Clock3 className="w-3 h-3 mr-1" />
            In Progress
          </Badge>
        );
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const handleViewDetails = (request: FacilityRequest) => {
    setSelectedRequest(request);
    setShowDetailsDialog(true);
  };

  const handleCancelRequest = (request: FacilityRequest) => {
    setRequestToCancel(request);
    setCancelReason("");
    setShowCancelDialog(true);
  };

  const handleEditRequest = (request: any) => {
    navigate("/request", { state: { requestToEdit: request } });
  };

  const getReconsiderationBadge = (status?: string | null) => {
    if (!status) return null;
    switch (status) {
      case "requested":
        return (
          <Badge className="bg-amber-100 text-amber-900 border border-amber-300">
            Reconsideration: Requested
          </Badge>
        );
      case "granted":
        return (
          <Badge className="bg-emerald-100 text-emerald-900 border border-emerald-300">
            Reconsideration: Granted
          </Badge>
        );
      case "declined":
        return (
          <Badge className="bg-rose-100 text-rose-900 border border-rose-300">
            Reconsideration: Declined
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="capitalize">
            Reconsideration: {status}
          </Badge>
        );
    }
  };

  const openFollowUpDialog = (request: any) => {
    setFollowUpTarget(request);
    setFollowUpMessage(
      request.status === "approved"
        ? "Checking in on this approved reservation (assigned crew, setup readiness, or schedule confirmation). Thank you!"
        : "Following up on this pending reservation request. Thank you!"
    );
    setShowFollowUpDialog(true);
  };

  const submitFollowUp = async () => {
    if (!followUpTarget || !followUpMessage.trim()) {
      toast.error("Please enter a follow-up message.");
      return;
    }
    setIsSendingFollowUp(true);
    try {
      const res = await fetchWithAuth("/api/reservation-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: followUpTarget.id,
          kind: "follow-up",
          message: followUpMessage.trim(),
          userEmail: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success(
          followUpTarget.status === "approved"
            ? "Post-approval follow-up sent to the venue/equipment handlers."
            : "Follow-up sent to the current approver(s)."
        );
        setShowFollowUpDialog(false);
        setFollowUpTarget(null);
        setFollowUpMessage("");
        setNotesRefreshKey((k) => k + 1);
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Could not send follow-up.");
      }
    } catch (e) {
      toast.error("Network error. Could not send follow-up.");
    } finally {
      setIsSendingFollowUp(false);
    }
  };

  const openReconsiderDialog = (request: any) => {
    setReconsiderTarget(request);
    setReconsiderMessage("");
    setShowReconsiderDialog(true);
  };

  const submitReconsideration = async () => {
    if (!reconsiderTarget || !reconsiderMessage.trim()) {
      toast.error("Please enter a reason for reconsideration / VIP exception.");
      return;
    }
    setIsSendingReconsider(true);
    try {
      const res = await fetchWithAuth("/api/reservation-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: reconsiderTarget.id,
          kind: "reconsideration",
          message: reconsiderMessage.trim(),
          userEmail: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success("Reconsideration request submitted.");
        setShowReconsiderDialog(false);
        setReconsiderTarget(null);
        setReconsiderMessage("");
        setNotesRefreshKey((k) => k + 1);
        loadRequests();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Could not submit reconsideration request.");
      }
    } catch (e) {
      toast.error("Network error. Could not submit reconsideration request.");
    } finally {
      setIsSendingReconsider(false);
    }
  };

  const confirmCancelRequest = async () => {
    if (!requestToCancel) return;
    setIsCancelling(true);
    try {
      const res = await fetchWithAuth("/api/bookings", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: requestToCancel.id, reason: cancelReason }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data?.reservation) {
          const updatedFormatted = formatTrackedBooking(data.reservation);
          setRequests((prev) =>
            prev.map((r) => (r.id === updatedFormatted.id ? updatedFormatted : r)),
          );
        } else {
          loadRequests();
        }
        toast.success("Request cancelled by user.");
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(`Cancel failed: ${err.error || res.statusText}`);
      }
    } catch (e) {
      toast.error("Network error. Could not cancel request.");
    } finally {
      setIsCancelling(false);
      setShowCancelDialog(false);
      setRequestToCancel(null);
      setCancelReason("");
    }
  };

  const renderRequestCard = (request: FacilityRequest) => (
    <Card key={request.id} className="mb-3.5 sm:mb-4 hover:shadow-md transition-shadow overflow-hidden">
      <CardHeader>
        <div className="flex flex-col sm:flex-row items-start sm:justify-between gap-4 sm:gap-2">
          <div
            className="flex-1 w-full"
            onClick={() => handleViewDetails(request)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleViewDetails(request);
              }
            }}
            role="button"
            tabIndex={0}
            style={{ cursor: "pointer" }}
            aria-label={`View details for ${request.facility} request on ${new Date(request.date).toLocaleDateString()}`}
          >
            <CardTitle className="flex items-center gap-2 flex-wrap">
              <span>{request.facility}</span>
              {getStatusBadge(request.status)}
              {(() => {
                const formBadge = getFormClassificationBadgeMeta(request);
                return (
                  <Badge variant="outline" className={`text-xs font-medium ${formBadge.badgeClass}`}>
                    {formBadge.shortLabel}
                  </Badge>
                );
              })()}
              {getReconsiderationBadge((request as any).reconsiderationStatus)}
            </CardTitle>
            <CardDescription className="mt-1">
              {request.requestingDepartment}
            </CardDescription>
          </div>
          {/* Action Buttons */}
          {(request.status === "pending" || request.status === "rejected" || request.status === "approved") && (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto sm:ml-4 justify-start">
              {(request.status === "pending" || request.status === "approved") && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    openFollowUpDialog(request);
                  }}
                  className="flex items-center gap-1 text-xs h-8 px-2.5 text-blue-700 border-blue-600 hover:bg-blue-600 hover:text-white"
                >
                  <Bell className="w-3.5 h-3.5" />
                  Follow Up
                </Button>
              )}
              {request.status === "pending" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEditRequest(request);
                    }}
                    className="flex items-center gap-1 text-xs h-8 px-2.5 text-[#C41E3A] border-[#C41E3A] hover:bg-[#C41E3A] hover:text-white"
                    aria-label={`Edit request for ${request.facility} on ${new Date(request.date).toLocaleDateString()}`}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCancelRequest(request);
                    }}
                    className="flex items-center gap-1 text-xs h-8 px-2.5 text-red-600 border-red-600 hover:bg-red-600 hover:text-white"
                    aria-label={`Cancel request for ${request.facility} on ${new Date(request.date).toLocaleDateString()}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Cancel
                  </Button>
                </>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  openReconsiderDialog(request);
                }}
                className="flex items-center gap-1 text-xs px-2.5 py-1.5 h-auto min-h-8 whitespace-normal text-left leading-snug max-w-full text-amber-700 border-amber-600 hover:bg-amber-600 hover:text-white"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Request Reconsideration (VIP / Exception)</span>
              </Button>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent
        className="space-y-4"
        onClick={() => handleViewDetails(request)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleViewDetails(request);
          }
        }}
        role="button"
        tabIndex={0}
        style={{ cursor: "pointer" }}
        aria-label="View full request details"
      >
        {/* Progress Tracker & Expandable Pending Approver Dropdown */}
        <div className="bg-gray-50 p-3 rounded-lg space-y-2">
          <h4 className="text-xs font-medium text-gray-700">
            Approval Status
          </h4>
          <ProgressTracker stages={request.workflowStages || request.approvalStages || []} variant="compact" />
          {request.status === "pending" && (() => {
            const pendingStages = (request.workflowStages || request.approvalStages || []).filter((s: any) => s.status === "pending");
            if (pendingStages.length === 0) return null;
            const isExpanded = !!expandedPendingMap[request.id];
            return (
              <div className="pt-1 border-t border-gray-200/80" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() =>
                    setExpandedPendingMap((prev) => ({ ...prev, [request.id]: !prev[request.id] }))
                  }
                  className="w-full flex items-center justify-between text-xs font-medium text-amber-800 hover:text-amber-950 py-1"
                >
                  <span>Awaiting Approval From ({pendingStages.length})</span>
                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                {isExpanded && (
                  <ul className="mt-1 pl-4 list-disc text-xs text-gray-700 space-y-0.5">
                    {pendingStages.map((s: any, idx: number) => (
                      <li key={s.id || idx}>{s.stageName}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })()}
        </div>

        {/* Request Summary */}
        <div className="text-sm bg-white border border-gray-100 rounded-lg p-3">
          <div className="flex items-start gap-2">
            <Calendar className="w-4 h-4 text-gray-500 mt-0.5" />
            <div className="w-full">
              <span className="text-gray-600 font-medium">Schedule</span>
              <div className="mt-1.5 space-y-1.5 pr-2">
                {(() => {
                  try {
                    if (request.dates) {
                      const parsedDates = JSON.parse(request.dates);
                      const parsedTimes = request.dateTimes
                        ? JSON.parse(request.dateTimes)
                        : {};
                      if (
                        Array.isArray(parsedDates) &&
                        parsedDates.length > 0
                      ) {
                        return parsedDates.map((d: string, i: number) => {
                          const dt = new Date(d);
                          const dateStr = dt.toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          });
                          const key = dt.toDateString();
                          const timeRange = parsedTimes[key]
                            ? `${parsedTimes[key].start} - ${parsedTimes[key].end}`
                            : `${new Date(request.timeStart).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} - ${new Date(request.timeEnd).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
                          return (
                            <div
                              key={i}
                              className="flex justify-between items-center border-b border-gray-50 pb-1.5 last:border-0 last:pb-0"
                            >
                              <span className="font-medium text-gray-900">
                                {dateStr}
                              </span>
                              <span className="text-gray-500 text-xs">
                                {timeRange}
                              </span>
                            </div>
                          );
                        });
                      }
                    }
                  } catch (e) { }
                  return (
                    <div className="flex justify-between items-center">
                      <span className="font-medium text-gray-900">
                        {new Date(request.timeStart).toLocaleDateString(
                          "en-US",
                          { month: "short", day: "numeric", year: "numeric" },
                        )}
                      </span>
                      <span className="text-gray-500 text-xs">
                        {new Date(request.timeStart).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        -{" "}
                        {new Date(request.timeEnd).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        <div>
          <span className="text-sm text-gray-600">Purpose:</span>
          <p className="text-sm mt-1 line-clamp-2">{request.purpose}</p>
        </div>

        {/* Current Stage or Final Status */}
        {request.status === "pending" && (() => {
          const pendingStagesList = (request.workflowStages || []).filter((s: any) => s.status === "pending");
          const clientReceiptPending = pendingStagesList.find((s: any) => s.roleType === "client-receipt-submission");
          const activeStage = clientReceiptPending || pendingStagesList[0];
          const accountantApproved = (request.workflowStages || []).some(
            (s: any) => s.roleType === "accountant" && s.status === "approved"
          );
          const hasAccountantStage = (request.workflowStages || []).some(
            (s: any) => s.roleType === "accountant"
          );
          return (
            <div className={`border p-2.5 rounded-lg text-sm ${clientReceiptPending ? "bg-amber-50 border-amber-300" : "bg-blue-50 border-blue-200"}`}>
              <p className={`${clientReceiptPending ? "text-amber-900" : "text-blue-900"} font-medium`}>
                {activeStage
                  ? `Stage ${activeStage.stageOrder}: ${activeStage.stageName}`
                  : "Pending Initial Review"}
              </p>
              <p className={`${clientReceiptPending ? "text-amber-800" : "text-blue-700"} text-xs mt-0.5`}>
                {clientReceiptPending
                  ? "Billing finalized by Accountant — please go to the Payments tab to submit your proof of cashier payment."
                  : hasAccountantStage && !accountantApproved
                    ? "Pending review & manual billing assessment by Accountant and initial reviewers."
                    : activeStage?.roleType === "accountant-revalidation"
                      ? "Proof of payment submitted (Checked ✓) — awaiting Accountant cross-reference verification."
                      : `Pending action: ${pendingStagesList.map((s: any) => s.stageName).join(", ") || "In Progress"}`}
              </p>
            </div>
          );
        })()}

        {request.status === "rejected" && (
          <div className="bg-red-50 border border-red-200 p-2 rounded-lg text-sm">
            <p className="text-red-900 font-medium">Request Rejected</p>
            {(request.approvalStages.find((s: any) => s.status === "rejected")
              ?.comments ||
              request.approvalStages.find((s: any) => s.status === "rejected")
                ?.rejectionReason) && (
                <p className="text-red-700 text-xs mt-1">
                  {
                    request.approvalStages.find((s: any) => s.status === "rejected")
                      ?.comments ||
                    request.approvalStages.find((s: any) => s.status === "rejected")
                      ?.rejectionReason
                  }
                </p>
              )}
          </div>
        )}

        {request.status === "cancelled" && (
          <div className="bg-slate-100 border border-slate-300 p-2 rounded-lg text-sm">
            <p className="text-slate-900 font-medium">Cancelled by User</p>
            <p className="text-slate-700 text-xs mt-1">
              {request.workflowStages?.find(
                (s: any) => s.status === "cancelled" && s.comments,
              )?.comments ||
                "This request was cancelled by you and approvers have been notified."}
            </p>
          </div>
        )}

        {request.status === "expired" && (
          <div className="bg-zinc-100 border border-zinc-300 p-2 rounded-lg text-sm">
            <p className="text-zinc-900 font-medium">Request Expired</p>
            <p className="text-zinc-700 text-xs mt-1">
              This request was not approved after the scheduled event date passed and expired automatically.
            </p>
          </div>
        )}

        {/* Joint-Sponsorship Contract (GBMO Guideline #8) */}
        <JointContractBanner
          reservation={request}
          currentUserEmail={currentUser?.email}
          allowUpload={request.status !== "cancelled" && request.status !== "expired"}
        />

        {/* Heads-Up Notes & Advisories */}
        <ReservationAdvisories
          reservationId={request.id}
          refreshKey={notesRefreshKey}
        />

        <div className="text-xs text-gray-500 pt-2 border-t">
          Submitted: {new Date(request.createdAt || request.submittedAt).toLocaleString()}
          {request.updatedAt && request.updatedAt !== request.createdAt && (
            <> • Last Updated: {new Date(request.updatedAt).toLocaleString()}</>
          )}
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="My Requests"
        subtitle="Track the status of your facility reservation requests"
      />

      {/* Stats Cards */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Card className="py-0">
          <CardContent className="p-3 sm:p-5 [&:last-child]:pb-3 sm:[&:last-child]:pb-5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-sm text-gray-600 truncate">In Progress</p>
                <p className="text-lg sm:text-2xl font-bold text-yellow-600 leading-tight">
                  {pendingRequests.length}
                </p>
              </div>
              <Clock3 className="w-5 h-5 sm:w-8 sm:h-8 text-yellow-600 shrink-0" />
            </div>
          </CardContent>
        </Card>
        <Card className="py-0">
          <CardContent className="p-3 sm:p-5 [&:last-child]:pb-3 sm:[&:last-child]:pb-5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-sm text-gray-600 truncate">Approved</p>
                <p className="text-lg sm:text-2xl font-bold text-green-600 leading-tight">
                  {approvedRequests.length}
                </p>
              </div>
              <CheckCircle2 className="w-5 h-5 sm:w-8 sm:h-8 text-green-600 shrink-0" />
            </div>
          </CardContent>
        </Card>
        <Card className="py-0">
          <CardContent className="p-3 sm:p-5 [&:last-child]:pb-3 sm:[&:last-child]:pb-5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-sm text-gray-600 truncate">Rejected</p>
                <p className="text-lg sm:text-2xl font-bold text-red-600 leading-tight">
                  {rejectedRequests.length}
                </p>
              </div>
              <XCircle className="w-5 h-5 sm:w-8 sm:h-8 text-red-600 shrink-0" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search and Filter */}
      <Card className="py-0">
        <CardContent className="p-3 sm:p-5 [&:last-child]:pb-3 sm:[&:last-child]:pb-5">
          <div className="relative">
            <label htmlFor="search-requests" className="sr-only">
              Search requests
            </label>
            <Search
              className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              id="search-requests"
              placeholder="Search by facility, purpose, or department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
              aria-label="Search requests by facility, purpose, or department"
            />
          </div>
        </CardContent>
      </Card>

      {/* Requests List */}
      <Tabs defaultValue="all" className="space-y-4 w-full">
        <TabsList className="w-full justify-start py-1 px-1">
          <TabsTrigger value="all" className="whitespace-nowrap">
            All Requests
            <Badge variant="secondary" className="ml-2">
              {userRequests.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="pending" className="whitespace-nowrap">
            In Progress
            {pendingRequests.length > 0 && (
              <Badge variant="secondary" className="ml-2">
                {pendingRequests.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="approved" className="whitespace-nowrap">
            Approved
          </TabsTrigger>
          <TabsTrigger value="completed" className="whitespace-nowrap">
            Completed / Cleared
            {completedRequests.length > 0 && (
              <Badge variant="secondary" className="ml-2">
                {completedRequests.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="rejected" className="whitespace-nowrap">
            Rejected
          </TabsTrigger>
          <TabsTrigger value="cancelled" className="whitespace-nowrap">
            Cancelled
            {cancelledRequests.length > 0 && (
              <Badge variant="secondary" className="ml-2">
                {cancelledRequests.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="expired" className="whitespace-nowrap">
            Expired
            {expiredRequests.length > 0 && (
              <Badge variant="secondary" className="ml-2">
                {expiredRequests.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="space-y-4">
          {filteredRequests.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                <FileText className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No requests found</p>
              </CardContent>
            </Card>
          ) : (
            filteredRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="pending" className="space-y-4">
          {pendingRequests.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                <Clock3 className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No pending requests</p>
              </CardContent>
            </Card>
          ) : (
            pendingRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="approved" className="space-y-4">
          {approvedRequests.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No approved requests</p>
              </CardContent>
            </Card>
          ) : (
            approvedRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="completed" className="space-y-4">
          {completedRequests.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No cleared / completed events yet</p>
              </CardContent>
            </Card>
          ) : (
            completedRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="rejected" className="space-y-4">
          {rejectedRequests.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                <XCircle className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No rejected requests</p>
              </CardContent>
            </Card>
          ) : (
            rejectedRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="cancelled" className="space-y-4">
          {cancelledRequests.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                <Ban className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No cancelled requests</p>
              </CardContent>
            </Card>
          ) : (
            cancelledRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="expired" className="space-y-4">
          {expiredRequests.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                <Clock3 className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p>No expired requests</p>
              </CardContent>
            </Card>
          ) : (
            expiredRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Request Details Dialog */}
      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[90dvh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-6 pb-3 shrink-0 border-b border-gray-100">
            <DialogTitle>Request Details</DialogTitle>
            <DialogDescription>
              Full information about your facility reservation request
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 pt-4">
            {selectedRequest && (
              <div className="space-y-6 py-2">
                {/* Status Badge */}
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="font-medium">Status</h3>
                  <div className="flex items-center gap-2 flex-wrap">
                    {getStatusBadge(selectedRequest.status)}
                    {getReconsiderationBadge(selectedRequest.reconsiderationStatus)}
                  </div>
                </div>

                {/* Heads-Up Notes & Advisories */}
                <ReservationAdvisories
                  reservationId={selectedRequest.id}
                  refreshKey={notesRefreshKey}
                />

                {/* Approval Progress */}
                <div className="bg-gray-50 p-4 rounded-lg">
                  <h4 className="font-medium mb-4">Approval Progress</h4>
                  <ProgressTracker
                    stages={selectedRequest.approvalStages}
                    variant="detailed"
                  />
                </div>

                {/* Request Information */}
                <div className="space-y-4">
                  <h4 className="font-medium">Request Information</h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-gray-600">Facility:</span>
                      <p className="font-medium">{selectedRequest.facility}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">Department:</span>
                      <p className="font-medium">
                        {selectedRequest.requestingDepartment}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <span className="text-gray-600">Schedule:</span>
                      <div className="font-medium mt-1 space-y-1">
                        {(() => {
                          try {
                            if (selectedRequest.dates) {
                              const parsedDates = JSON.parse(
                                selectedRequest.dates,
                              );
                              const parsedTimes = selectedRequest.dateTimes
                                ? JSON.parse(selectedRequest.dateTimes)
                                : {};
                              if (
                                Array.isArray(parsedDates) &&
                                parsedDates.length > 0
                              ) {
                                return parsedDates.map(
                                  (d: string, i: number) => {
                                    const dt = new Date(d);
                                    const dateStr = dt.toLocaleDateString(
                                      "en-US",
                                      {
                                        weekday: "short",
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric",
                                      },
                                    );
                                    const key = dt.toDateString();
                                    const timeRange = parsedTimes[key]
                                      ? `${parsedTimes[key].start} - ${parsedTimes[key].end}`
                                      : `${selectedRequest.timeStart ? new Date(selectedRequest.timeStart).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""} - ${selectedRequest.timeEnd ? new Date(selectedRequest.timeEnd).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}`;
                                    return (
                                      <div
                                        key={i}
                                        className="flex justify-between border-b border-gray-100 pb-1 last:border-0 last:pb-0"
                                      >
                                        <span>{dateStr}</span>
                                        <span className="text-gray-500">
                                          {timeRange}
                                        </span>
                                      </div>
                                    );
                                  },
                                );
                              }
                            }
                          } catch (e) { }
                          return (
                            <div className="flex justify-between">
                              <span>
                                {new Date(
                                  selectedRequest.date ||
                                  selectedRequest.timeStart,
                                ).toLocaleDateString("en-US", {
                                  weekday: "long",
                                  month: "long",
                                  day: "numeric",
                                  year: "numeric",
                                })}
                              </span>
                              <span className="text-gray-500">
                                {selectedRequest.timeStart
                                  ? new Date(
                                    selectedRequest.timeStart,
                                  ).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                  : ""}{" "}
                                -{" "}
                                {selectedRequest.timeEnd
                                  ? new Date(
                                    selectedRequest.timeEnd,
                                  ).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                  : ""}
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                    <div>
                      <span className="text-gray-600">Expected Attendees:</span>
                      <p className="font-medium">
                        {selectedRequest.expectedAttendees}
                      </p>
                    </div>
                  </div>

                  {selectedRequest.programDetails && (
                    <div className="mb-4">
                      <span className="text-gray-600 text-sm">
                        Program/Nature of Activity:
                      </span>
                      <p className="mt-1 text-sm">
                        {selectedRequest.programDetails}
                      </p>
                    </div>
                  )}

                  <div className="mb-4">
                    <span className="text-gray-600 text-sm">Purpose:</span>
                    <p className="mt-1">{selectedRequest.purpose}</p>
                  </div>

                  {(() => {
                    const rawResources = (selectedRequest as any).resourceRequests;
                    const equipmentList: string[] =
                      Array.isArray(rawResources) && rawResources.length > 0
                        ? rawResources.map((rr: any) => {
                            const name = rr.resource?.name || rr.equipment?.name || rr.name || 'Resource';
                            const qty = rr.quantityRequested ?? rr.quantity;
                            return qty && Number(qty) > 1 ? `${name} × ${qty}` : name;
                          })
                        : Array.isArray(selectedRequest.equipmentNeeded)
                          ? selectedRequest.equipmentNeeded
                          : [];

                    const facilityName = selectedRequest.facility || '';
                    const venueBundle = facilityName ? FACILITY_BUNDLED_INFO[facilityName] : undefined;
                    const bundledItems = (venueBundle?.items || []).filter((item) => {
                      if (!item.resourceId) return false;
                      const lblLower = item.label.toLowerCase();
                      return !equipmentList.some((eq) => eq.toLowerCase().includes(lblLower));
                    });

                    return (
                      <>
                        {bundledItems.length > 0 && (
                          <div className="mb-4">
                            <span className="text-gray-600 text-sm">
                              Included Venue Bundle:
                            </span>
                            <div className="flex flex-wrap gap-2 mt-2">
                              {bundledItems.map((item, idx) => (
                                <Badge
                                  key={`${item.resourceId || item.label}-${idx}`}
                                  variant="outline"
                                  className="bg-rose-50 text-[#C41E3A] border-rose-200"
                                >
                                  {item.label} (Bundle)
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}
                        {equipmentList.length > 0 && (
                          <div>
                            <span className="text-gray-600 text-sm">
                              Resources Requested:
                            </span>
                            <div className="flex flex-wrap gap-2 mt-2">
                              {equipmentList.map((item: string, idx: number) => (
                                <Badge key={idx} variant="outline">
                                  {item}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {(() => {
                    const rawPersonnel = (selectedRequest as any).personnel;
                    const personnelList: string[] =
                      Array.isArray(rawPersonnel) && rawPersonnel.length > 0
                        ? rawPersonnel.map((p: any) => {
                            const roleKey = typeof p === 'string' ? p : p.role;
                            const builtIn = personnelServices.find((s) => s.value === roleKey);
                            const label = builtIn?.label || formatPersonnelRoleLabel(roleKey);
                            if (typeof p === 'object' && p.minStaff) {
                              const range =
                                p.maxStaff && p.maxStaff !== p.minStaff
                                  ? ` (${p.minStaff}–${p.maxStaff})`
                                  : ` (${p.minStaff})`;
                              return `${label}${range}`;
                            }
                            return label;
                          })
                        : Array.isArray(selectedRequest.personnelNeeded)
                          ? selectedRequest.personnelNeeded.map((item: string) => {
                              const builtIn = personnelServices.find((s) => s.value === item);
                              return builtIn?.label || formatPersonnelRoleLabel(item);
                            })
                          : [];

                    if (personnelList.length === 0) return null;
                    return (
                      <div className="mt-4">
                        <span className="text-gray-600 text-sm">
                          Personnel Services Requested:
                        </span>
                        <div className="flex flex-wrap gap-2 mt-2">
                          {personnelList.map((item: string, idx: number) => (
                            <Badge
                              key={idx}
                              variant="outline"
                              className="bg-blue-50 text-blue-700"
                            >
                              {item}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Timeline */}
                <div className="text-xs text-gray-500 pt-4 border-t space-y-1">
                  {selectedRequest.submittedAt && (
                    <p>
                      Submitted:{" "}
                      {new Date(selectedRequest.submittedAt).toLocaleString()}
                    </p>
                  )}
                  {selectedRequest.updatedAt &&
                    selectedRequest.updatedAt !==
                    selectedRequest.submittedAt && (
                      <p>
                        Resubmitted/Edited:{" "}
                        {new Date(selectedRequest.updatedAt).toLocaleString()}
                      </p>
                    )}
                  {selectedRequest.finalizedAt && (
                    <p>
                      Finalized:{" "}
                      {new Date(selectedRequest.finalizedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="p-6 pt-3 shrink-0 border-t border-gray-100 bg-white flex-wrap gap-2">
            {selectedRequest &&
              (selectedRequest.status === "pending" ||
                selectedRequest.status === "rejected") && (
                <Button
                  variant="outline"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDetailsDialog(false);
                    openReconsiderDialog(selectedRequest);
                  }}
                  className="flex items-center gap-2 text-amber-700 border-amber-600 hover:bg-amber-600 hover:text-white"
                >
                  <Sparkles className="w-4 h-4" />
                  Request Reconsideration (VIP / Exception)
                </Button>
              )}
            {selectedRequest && (selectedRequest.status === "pending" || selectedRequest.status === "approved") && (
              <Button
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDetailsDialog(false);
                  openFollowUpDialog(selectedRequest);
                }}
                className="flex items-center gap-2 text-blue-700 border-blue-600 hover:bg-blue-600 hover:text-white"
              >
                <Bell className="w-4 h-4" />
                Follow Up
              </Button>
            )}
            {selectedRequest && selectedRequest.status === "pending" && (
              <>
                <Button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDetailsDialog(false);
                    handleCancelRequest(selectedRequest);
                  }}
                  variant="destructive"
                  className="flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Cancel Request
                </Button>
                <Button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDetailsDialog(false);
                    handleEditRequest(selectedRequest);
                  }}
                  className="bg-[#C41E3A] hover:bg-[#A01830] flex items-center gap-2"
                >
                  <Edit2 className="w-4 h-4" />
                  Edit Request
                </Button>
              </>
            )}
            <Button
              onClick={() => setShowDetailsDialog(false)}
              variant="outline"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Request Dialog */}
      <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <DialogContent className="max-w-3xl flex flex-col max-h-[90vh]">
          <DialogHeader className="flex-shrink-0">
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              Cancel Request
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to cancel this request? This action cannot
              be undone.
            </DialogDescription>
          </DialogHeader>

          {/* Scrollable body */}
          <div className="overflow-y-auto flex-1 min-h-0">
            {requestToCancel && (
              <div className="space-y-4 py-4">
                <div className="bg-gray-50 p-4 rounded-lg space-y-2">
                  <div>
                    <span className="text-sm text-gray-600">Facility:</span>
                    <p className="font-medium">{requestToCancel.facility}</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Date:</span>
                    <p className="font-medium">
                      {new Date(requestToCancel.date).toLocaleDateString(
                        "en-US",
                        {
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                        },
                      )}
                    </p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Time:</span>
                    <p className="font-medium">
                      {requestToCancel.timeStart
                        ? new Date(
                          requestToCancel.timeStart,
                        ).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                        : ""}{" "}
                      -{" "}
                      {requestToCancel.timeEnd
                        ? new Date(requestToCancel.timeEnd).toLocaleTimeString(
                          [],
                          { hour: "2-digit", minute: "2-digit" },
                        )
                        : ""}
                    </p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Purpose:</span>
                    <p className="font-medium">{requestToCancel.purpose}</p>
                  </div>
                </div>

                <div>
                  <Label htmlFor="cancel-reason" className="text-sm text-gray-700">
                    Reason for Cancellation (Optional)
                  </Label>
                  <Textarea
                    id="cancel-reason"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Optional reason to display to approvers and administrators..."
                    rows={2}
                    className="mt-1"
                  />
                </div>

                <div className="bg-slate-50 border border-slate-300 p-3 rounded-lg">
                  <p className="text-sm text-slate-800">
                    <strong>Note:</strong> Canceling this request will mark it as{" "}
                    <strong>Cancelled by User</strong>, notify all assigned
                    approvers and administrators, and remove it from active approval
                    queues.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Footer always visible */}
          <div className="flex-shrink-0 flex flex-row justify-end gap-2 pt-4 border-t">
            <Button
              onClick={() => setShowCancelDialog(false)}
              variant="outline"
              disabled={isCancelling}
            >
              Keep Request
            </Button>
            <Button
              onClick={confirmCancelRequest}
              variant="destructive"
              disabled={isCancelling}
              className="flex items-center gap-2"
            >
              {isCancelling ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              {isCancelling ? "Cancelling..." : "Cancel Request"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Follow Up Dialog */}
      <Dialog open={showFollowUpDialog} onOpenChange={setShowFollowUpDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-blue-700">
              <Bell className="w-5 h-5" />
              Send Follow-Up Reminder
            </DialogTitle>
            <DialogDescription>
              {followUpTarget
                ? `Nudge the current approver(s) for your ${followUpTarget.facility} request.`
                : "Send a polite follow-up to the current approver(s)."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label htmlFor="follow-up-message">Message</Label>
            <Textarea
              id="follow-up-message"
              value={followUpMessage}
              onChange={(e) => setFollowUpMessage(e.target.value)}
              placeholder="Write a brief follow-up message..."
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowFollowUpDialog(false)}
              disabled={isSendingFollowUp}
            >
              Cancel
            </Button>
            <Button
              onClick={submitFollowUp}
              disabled={isSendingFollowUp || !followUpMessage.trim()}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {isSendingFollowUp ? "Sending..." : "Send Follow-Up"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Request Reconsideration (VIP / Exception) Dialog */}
      <Dialog open={showReconsiderDialog} onOpenChange={setShowReconsiderDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <Sparkles className="w-5 h-5" />
              Request Reconsideration (VIP / Exception)
            </DialogTitle>
            <DialogDescription>
              {reconsiderTarget
                ? `Explain why your ${reconsiderTarget.facility} request should be granted special consideration or reconsidered.`
                : "Provide justification for special consideration or VIP exception."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label htmlFor="reconsideration-message">
              Justification / Special Consideration Details
            </Label>
            <Textarea
              id="reconsideration-message"
              value={reconsiderMessage}
              onChange={(e) => setReconsiderMessage(e.target.value)}
              placeholder="Describe the VIP guest, urgent institutional need, or exception details..."
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowReconsiderDialog(false)}
              disabled={isSendingReconsider}
            >
              Cancel
            </Button>
            <Button
              onClick={submitReconsideration}
              disabled={isSendingReconsider || !reconsiderMessage.trim()}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isSendingReconsider ? "Submitting..." : "Submit Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
