import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
import { JointContractBanner } from "./JointContractBanner";
import { isSameDepartment, getRequesterDepartment } from "../lib/departmentUtils";
import {
  formatActivityType,
  formatAdviserStatus,
  formatPersonnelRole,
} from "../lib/displayFormatters";
import {
  getFormClassificationBadgeMeta,
  resolveReservationFormVariant,
  type FacilityFormVariant,
} from "../lib/formTypeRules";
import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Textarea } from "./ui/textarea";
import { Label } from "./ui/label";
import {
  Calendar,
  Clock,
  MapPin,
  User,
  CheckCircle,
  XCircle,
  AlertCircle,
  Building2,
  Users,
  Wrench,
  Shield,
  Info,
  Ban,
  MessageSquare,
  Send,
  AlertTriangle,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { ProgressTracker } from "./ProgressTracker";
import { Alert, AlertDescription } from "./ui/alert";
import { RequestDetailsDialog } from "./RequestDetailsDialog";
import type { User as UserType, FacilityRequest } from "../App";

const parseArrayField = (field: any) => {
  if (!field) return [];
  if (Array.isArray(field)) return field;
  try {
    const parsed = JSON.parse(field);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
};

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

function ReservationNotesSection({
  reservationId,
  currentUserEmail,
}: {
  reservationId: string;
  currentUserEmail: string;
}) {
  const [notes, setNotes] = useState<ReservationNoteItem[]>([]);
  const [noteMessage, setNoteMessage] = useState("");
  const [isPosting, setIsPosting] = useState(false);

  const loadNotes = async () => {
    try {
      const res = await fetchWithAuth(
        `/api/reservation-notes?reservationId=${encodeURIComponent(reservationId)}`,
      );
      if (res.ok) {
        const data = await res.json();
        setNotes(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadNotes();
  }, [reservationId]);

  const handlePostNote = async () => {
    const trimmed = noteMessage.trim();
    if (!trimmed) {
      toast.error("Please enter a heads-up or approver note");
      return;
    }
    setIsPosting(true);
    try {
      const res = await fetchWithAuth("/api/reservation-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId,
          kind: "heads-up",
          message: trimmed,
          userEmail: currentUserEmail,
        }),
      });
      if (res.ok) {
        const created = await res.json();
        setNotes((prev) => [created, ...prev]);
        setNoteMessage("");
        toast.success("Heads-up note posted");
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to post note");
      }
    } catch (e) {
      toast.error("Network error while posting note");
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div className="border rounded-lg p-3 bg-gray-50/70 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-gray-500" />
          Heads-Up & Approver Notes ({notes.length})
        </span>
      </div>

      {notes.length > 0 && (
        <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
          {notes.map((note) => (
            <div
              key={note.id}
              className="text-xs bg-white border border-gray-200 rounded p-2 space-y-1"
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
      )}

      <div className="flex gap-2 items-start">
        <Textarea
          value={noteMessage}
          onChange={(e) => setNoteMessage(e.target.value)}
          placeholder="Post a heads-up or approver note (e.g., damaged equipment, venue advisory)..."
          rows={2}
          className="text-xs bg-white resize-none"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handlePostNote}
          disabled={isPosting || !noteMessage.trim()}
          className="shrink-0"
        >
          <Send className="w-3.5 h-3.5 mr-1" />
          {isPosting ? "Posting..." : "Post Heads-Up"}
        </Button>
      </div>
    </div>
  );
}

interface FacultyApprovalsProps {
  currentUser: UserType;
}

export function FacultyApprovals({ currentUser }: FacultyApprovalsProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedReservationId = searchParams.get("reservationId");
  const [requests, setRequests] = useState<any[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<any | null>(null);
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);
  const [approvalComments, setApprovalComments] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");

  const fetchBookings = async () => {
    try {
      const res = await fetchWithAuth("/api/bookings");
      if (res.ok) {
        const data = await res.json();
        setRequests(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  // Determine if the current user is a venue coordinator (staff), safety officer (staff), Sports Dev Office, ICT head, or faculty
  const isOrgAdviser =
    currentUser.role === "faculty" && currentUser.subtype === "advisor";
  const isSacAdviserOfRecord =
    currentUser.role === "faculty" && currentUser.subtype === "sac";
  const isVenueCoord =
    currentUser.role === "staff" && currentUser.subtype === "venue_coordinator";
  const isSportsDevOffice =
    currentUser.subtype === "sports_development_office";
  const isSafetyOfficer =
    currentUser.role === "staff" && currentUser.subtype === "safety_officer";
  const isMechanicalEngineer =
    currentUser.role === "staff" && currentUser.subtype === "mechanical_engineer";
  const isIctTechServices =
    (currentUser.role === "staff" &&
      ["ict_tech_head", "ict_supervisor"].includes(currentUser.subtype || "")) ||
    (currentUser.department || "").toLowerCase().includes("ict services") ||
    (currentUser.department || "").toLowerCase().includes("ict tech");
  const isIctHead =
    !isIctTechServices &&
    (currentUser.subtype === "ict_head" ||
      (currentUser.department || "").toLowerCase().includes("information and communications technology") ||
      (currentUser.department || "").toLowerCase() === "ict");

  // Helper context checks — strictly separated by role/subtype
  const getMyStage = (request: any, requirePending = false) => {
    const stages = request.workflowStages || [];
    const userEmailLower = (currentUser.email || "").toLowerCase();
    const isEndorsedReplacementAdviser = Boolean(
      currentUser.role === "faculty" &&
      request.endorsedAdviserEmail &&
      request.endorsedAdviserEmail.toLowerCase() === userEmailLower,
    );
    const isDirectNamedAdviser = Boolean(
      currentUser.role === "faculty" &&
      request.adviserEmail &&
      request.adviserEmail.toLowerCase() === userEmailLower,
    );
    if (isEndorsedReplacementAdviser || isDirectNamedAdviser) {
      const replacementStage = stages.find(
        (s: any) =>
          (requirePending ? s.status === "pending" : true) &&
          (s.roleType === "organization-adviser" ||
            (s.stageName || "").toLowerCase().includes("organization adviser")),
      );
      if (replacementStage) return replacementStage;
    }
    if (isSacAdviserOfRecord && request.adviserEmail) {
      const assignedMatchesUser =
        request.adviserEmail.toLowerCase() === userEmailLower;
      if (assignedMatchesUser) {
        const sacOrgStage = stages.find(
          (s: any) =>
            (requirePending ? s.status === "pending" : true) &&
            (s.roleType === "organization-adviser" ||
              (s.stageName || "").toLowerCase().includes("organization adviser")),
        );
        if (sacOrgStage) return sacOrgStage;
      }
    }
    if (isOrgAdviser) {
      const stage = stages.find(
        (s: any) =>
          (requirePending ? s.status === "pending" : true) &&
          (s.roleType === "organization-adviser" ||
            (s.stageName || "").toLowerCase().includes("organization adviser")),
      );
      if (!stage) return undefined;
      if (request.adviserEmail || request.endorsedAdviserEmail) {
        const matchesAssigned =
          (request.adviserEmail || "").toLowerCase() === userEmailLower ||
          (request.endorsedAdviserEmail || "").toLowerCase() === userEmailLower;
        return matchesAssigned ? stage : undefined;
      }
      const adviserOrgs = parseArrayField(currentUser.organizations)
        .map((o: any) => String(o).toLowerCase().trim())
        .filter(Boolean);
      if (adviserOrgs.length === 0) {
        return stage;
      }
      const reqOrg = (
        request.requestingOrg ||
        request.user?.organization ||
        ""
      ).toLowerCase();
      const approverDept =
        currentUser.endorsedByDepartment || currentUser.department;
      const requesterDept = getRequesterDepartment(request);
      const matchesOrg = Boolean(
        reqOrg &&
        adviserOrgs.some(
          (o: string) => reqOrg.includes(o) || o.includes(reqOrg),
        ),
      );
      const matchesDept = Boolean(
        approverDept &&
        requesterDept &&
        isSameDepartment(approverDept, requesterDept),
      );
      return matchesOrg || matchesDept ? stage : undefined;
    }
    if (isSportsDevOffice) {
      return stages.find(
        (s: any) =>
          (requirePending ? s.status === "pending" : true) &&
          (s.roleType === "sports-development-office" ||
            (s.stageName || "").toLowerCase().includes("sports development office") ||
            (s.stageName || "").toLowerCase().includes("sports palace co-approval")),
      );
    }
    if (isVenueCoord) {
      return stages.find(
        (s: any) =>
          (requirePending ? s.status === "pending" : true) &&
          (s.roleType === "venue-coordinator" ||
            s.stageName.toLowerCase().includes("venue coordinator") ||
            s.stageName.toLowerCase().includes("venue coord")),
      );
    }
    if (isSafetyOfficer) {
      return stages.find(
        (s: any) =>
          (requirePending ? s.status === "pending" : true) &&
          (s.roleType === "safety-officer" ||
            s.stageName.toLowerCase().includes("safety officer") ||
            s.stageName.toLowerCase().includes("safety compliance")),
      );
    }
    if (isMechanicalEngineer) {
      return stages.find(
        (s: any) =>
          (requirePending ? s.status === "pending" : true) &&
          (s.roleType === "mechanical-engineer" ||
            s.stageName.toLowerCase().includes("badiola") ||
            s.stageName.toLowerCase().includes("mechanical engineer") ||
            s.stageName.toLowerCase().includes("generator")),
      );
    }
    // NSTP Coordinator
    if ((currentUser.department || "").toUpperCase().includes("NSTP")) {
      return stages.find(
        (s: any) =>
          (requirePending ? s.status === "pending" : true) &&
          (s.roleType === "nstp-coordinator" || s.roleType === "resource-nstp" || s.stageName.toLowerCase().includes("nstp")),
      );
    }
    // ICT Technical Services (ICT Resource Approval)
    if (isIctTechServices) {
      return stages.find(
        (s: any) =>
          (requirePending ? s.status === "pending" : true) &&
          (s.roleType === "resource-ict" ||
            s.stageName.toLowerCase().includes("ict technical services")),
      );
    }
    // ICT Head / ICT Director (Computer Lab Approval only — not general ICT resource requests)
    if (isIctHead) {
      return stages.find(
        (s: any) =>
          (requirePending ? s.status === "pending" : true) &&
          s.roleType === "ict-director",
      );
    }
    // Faculty / Dean / Department Head: must belong to the same department as the requester
    const approverDept = currentUser.endorsedByDepartment || currentUser.department;
    const requesterDept = getRequesterDepartment(request);
    if (!isSameDepartment(approverDept, requesterDept)) {
      return undefined;
    }
    return stages.find(
      (s: any) =>
        (requirePending ? s.status === "pending" : true) &&
        (s.roleType === "initial-faculty" ||
          s.stageName.toLowerCase().includes("student activities") ||
          s.stageName.toLowerCase().includes("dean") ||
          s.stageName.toLowerCase().includes("sac") ||
          s.stageName.toLowerCase().includes("faculty")),
    );
  };

  const isMyTurn = (request: any) => {
    if (request.status !== "pending") return false;
    const stage = getMyStage(request, true);
    return stage && stage.status === "pending";
  };

  const [formTypeFilter, setFormTypeFilter] = useState<"all" | FacilityFormVariant>("all");

  const scopedRequests = (
    focusedReservationId
      ? requests.filter((r) => r.id === focusedReservationId)
      : requests
  ).filter(
    (r) =>
      formTypeFilter === "all" ||
      resolveReservationFormVariant(r) === formTypeFilter,
  );
  const myPendingRequests = scopedRequests.filter(
    (r) => r.status === "pending" && isMyTurn(r),
  );

  const myReviewedRequests = scopedRequests.filter((r) => {
    const stage = getMyStage(r);
    return (
      stage && (stage.status === "approved" || stage.status === "rejected")
    );
  });

  const myCancelledRequests = scopedRequests.filter(
    (r) => getMyStage(r) && r.status === "cancelled",
  );

  const allMyRequests = scopedRequests.filter((r) => getMyStage(r));

  const handleApprove = (request: any) => {
    setSelectedRequest(request);
    setApprovalComments("");
    setShowApproveDialog(true);
  };

  const handleReject = (request: any) => {
    setSelectedRequest(request);
    setRejectionReason("");
    setShowRejectDialog(true);
  };

  const confirmApprove = async () => {
    if (!selectedRequest) return;
    const stage = getMyStage(selectedRequest, true); // Get the pending stage to approve!
    if (!stage) return;

    const endorsementPrefix = currentUser.isEndorsed
      ? `[Approved by ${currentUser.name} via Endorsement from ${currentUser.endorsedByName}] `
      : "";

    try {
      const response = await fetchWithAuth("/api/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stageId: stage.id,
          action: "approve",
          comments: `${endorsementPrefix}${approvalComments}`.trim(),
          userEmail: currentUser.email,
        }),
      });

      if (response.ok) {
        toast.success(`Request approved!`);
        fetchBookings();
      } else {
        const errData = await response.json().catch(() => ({}));
        toast.error(errData.error || "Failed to approve request");
      }
    } catch (e) {
      toast.error("Network error");
    }

    setShowApproveDialog(false);
    setSelectedRequest(null);
  };

  const confirmReject = async () => {
    if (!selectedRequest || !rejectionReason.trim()) {
      toast.error("Please provide a reason for rejection");
      return;
    }
    const stage = getMyStage(selectedRequest, true); // Get the pending stage to reject!
    if (!stage) return;

    const endorsementPrefix = currentUser.isEndorsed
      ? `[Rejected by ${currentUser.name} via Endorsement from ${currentUser.endorsedByName}] `
      : "";

    try {
      const response = await fetchWithAuth("/api/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stageId: stage.id,
          action: "reject",
          comments: `${endorsementPrefix}${rejectionReason}`.trim(),
          userEmail: currentUser.email,
        }),
      });

      if (response.ok) {
        toast.error(`Request rejected`);
        fetchBookings();
      } else {
        const errData = await response.json().catch(() => ({}));
        toast.error(errData.error || "Failed to reject request");
      }
    } catch (e) {
      toast.error("Network error");
    }

    setShowRejectDialog(false);
    setSelectedRequest(null);
    setRejectionReason("");
  };

  const getOverallStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return <Badge className="bg-green-600">Fully Approved</Badge>;
      case "rejected":
        return <Badge variant="destructive">Rejected</Badge>;
      case "expired":
        return <Badge className="bg-zinc-600 text-white hover:bg-zinc-600">Expired</Badge>;
      case "cancelled":
        return (
          <Badge className="bg-slate-600 text-white hover:bg-slate-600">
            Cancelled by User
          </Badge>
        );
      case "pending":
        return <Badge className="bg-yellow-600">In Progress</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getStageTypeLabel = (roleType: string) => {
    switch (roleType) {
      case "organization-adviser":
        return "Organization Adviser (Stage 1)";
      case "initial-faculty":
        return "Faculty Approval";
      case "venue-coordinator":
        return "Venue Approval";
      case "sports-development-office":
        return "Sports Palace Approval";
      case "final-admin":
        return "Final Approval";
      default:
        return roleType;
    }
  };

  const getMyRole = () => {
    const baseRole = (() => {
      if (isOrgAdviser) return "Organization Adviser";
      if (isSportsDevOffice) return "Sports Development Office (Sports Palace)";
      if (isVenueCoord) return "Venue Coordinator";
      if (isSafetyOfficer) return "Safety Officer";
      if (isMechanicalEngineer) return "Mechanical Engineer — Engr. Badiola";
      if (isIctTechServices) return "ICT Technical Services — ICT Resource Approval";
      if (isIctHead) return "ICT Head — Information and Communications Technology Office";
      if (currentUser.subtype === "sac") return "Student Activities Coordinator";
      if (currentUser.subtype === "dean")
        return `Dean — ${currentUser.department || "Department"}`;
      return currentUser.department || "Faculty Member";
    })();
    if (currentUser.isEndorsed) {
      return `${baseRole} (Endorsed Representative for ${currentUser.endorsedByName})`;
    }
    return baseRole;
  };

  const renderRequestCard = (request: any) => {
    const canApproveRequest = isMyTurn(request);
    // Find the stage to show in the blue box - prefer the pending one if it's our turn, otherwise fallback to any matching stage
    const myStage = canApproveRequest
      ? getMyStage(request, true)
      : getMyStage(request);
    const isMyTurnRightNow = canApproveRequest;

    // Find first pending stage to determine "current" stage
    const currentStageData = request.workflowStages.find(
      (s: any) => s.status === "pending",
    );
    const currentStageIndex = currentStageData
      ? currentStageData.stageOrder
      : request.workflowStages.length;

    return (
      <Card key={request.id} className="mb-4 overflow-hidden">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <CardTitle className="flex items-center gap-2 flex-wrap">
                <span>{request.user?.name || "Unknown User"}</span>
                {getOverallStatusBadge(request.status)}
                {(() => {
                  const formBadge = getFormClassificationBadgeMeta(request);
                  return (
                    <Badge variant="outline" className={`text-xs font-medium ${formBadge.badgeClass}`}>
                      {formBadge.shortLabel}
                    </Badge>
                  );
                })()}
                {isMyTurnRightNow && (
                  <Badge className="bg-green-100 text-green-800 border-green-300">
                    Your Turn
                  </Badge>
                )}
                {request.specialConsideration && (
                  <Badge className="bg-amber-100 text-amber-900 border-amber-300">
                    Special Consideration
                  </Badge>
                )}
              </CardTitle>
              <div className="mt-1 text-sm text-gray-600">
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="flex items-center gap-1">
                    <Building2 className="w-3 h-3" />
                    {request.requestingOrg &&
                      request.requestingOrg.trim().toLowerCase() !==
                      (request.user?.department || "").trim().toLowerCase()
                      ? `${request.requestingOrg}${request.user?.department ? ` · ${request.user.department}` : ""}`
                      : request.requestingOrg || request.user?.department || "N/A"}
                  </span>
                  <span className="flex items-center gap-1">
                    <User className="w-3 h-3" />
                    {formatActivityType(request.activityType)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {request.specialConsideration && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 flex items-start gap-2.5 text-sm text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-medium flex items-center gap-2 flex-wrap">
                  <span>Special Consideration / VIP Note</span>
                  {request.reconsiderationStatus && (
                    <Badge variant="outline" className="text-xs capitalize border-amber-400 text-amber-900">
                      {request.reconsiderationStatus}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-amber-800 whitespace-pre-wrap">
                  {request.specialConsideration}
                </p>
              </div>
            </div>
          )}

          {myStage && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start gap-3 text-sm text-blue-900">
              <Shield className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <strong>Your Role:</strong> {myStage.roleType} (Stage{" "}
                {myStage.stageOrder})
                {myStage.status === "approved" && (
                  <span className="ml-2 text-green-700 font-medium">
                    {" "}
                    You approved this on{" "}
                    {new Date(myStage.approvedAt!).toLocaleString()}
                  </span>
                )}
                {myStage.status === "rejected" && (
                  <span className="ml-2 text-red-700 font-medium">
                    {" "}
                    You rejected this on{" "}
                    {new Date(myStage.approvedAt!).toLocaleString()}
                  </span>
                )}
                {myStage.status === "cancelled" && (
                  <span className="ml-2 text-slate-700 font-medium">
                    {" "}
                    Cancelled by User
                  </span>
                )}
                {myStage.status === "waiting" && (
                  <span className="ml-2 text-gray-600 font-medium">
                    {" "}
                    Waiting for previous approvals
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="bg-gray-50 p-4 rounded-lg">
            <h4 className="text-sm font-medium mb-3 text-gray-700">
              Approval Progress
            </h4>
            <ProgressTracker
              stages={request.workflowStages}
              variant="compact"
            />
          </div>

          {/* Request Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-gray-500" />
              <div>
                <span className="text-gray-600">Facility:</span>
                <span className="ml-2 font-medium">
                  {request.facility?.name || "Unknown"}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2 md:col-span-2">
              <Calendar className="w-4 h-4 text-gray-500 mt-0.5" />
              <div className="w-full">
                <span className="text-gray-600">Schedule:</span>
                <div className="mt-1 space-y-1 pr-2">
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
                                className="flex justify-between items-center border-b border-gray-100 pb-1 last:border-0 last:pb-0"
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
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-gray-500" />
              <div>
                <span className="text-gray-600">Attendees:</span>
                <span className="ml-2 font-medium">
                  {request.expectedAttendees}
                </span>
              </div>
            </div>
          </div>

          <div>
            <span className="text-sm text-gray-600">Purpose:</span>
            <p className="text-sm mt-1">{request.purpose}</p>
          </div>

          {request.adviserName && (
            <div className="p-2.5 rounded-lg border border-gray-200 bg-gray-50 text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Organization Adviser:</strong> {request.adviserName}
                {request.adviserEmail ? ` (${request.adviserEmail})` : ""}
              </span>
              {request.adviserStatus && (
                <Badge variant="outline" className="text-[11px] bg-white">
                  {formatAdviserStatus(request.adviserStatus)}
                </Badge>
              )}
            </div>
          )}

          {request.supportingLetter &&
            (request.supportingLetter.reference ||
              request.supportingLetter.fileName ||
              request.supportingLetter.fileUrl) && (
              <div className="p-2.5 rounded-lg border border-gray-200 bg-gray-50 text-xs text-gray-800 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  <FileText className="w-3.5 h-3.5 text-[#C41E3A] shrink-0" />
                  <strong>Supporting Letter:</strong>{" "}
                  {request.supportingLetter.reference || request.supportingLetter.fileName}
                </span>
                {request.supportingLetter.fileUrl && (
                  <a
                    href={request.supportingLetter.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#C41E3A] underline font-medium shrink-0"
                  >
                    View Document
                  </a>
                )}
              </div>
            )}

          {request.specialConsideration && (
            <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 space-y-0.5">
              <p className="font-semibold">VIP / Special Consideration Directive:</p>
              <p>{request.specialConsideration}</p>
            </div>
          )}

          <JointContractBanner reservation={request} />

          {Array.isArray(request.requestedAmenities) && request.requestedAmenities.length > 0 && (
            <div>
              <span className="text-sm text-gray-600 flex items-center gap-1">
                <Wrench className="w-3 h-3 text-emerald-600" />
                Built-In Venue Amenities Requested:
              </span>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {request.requestedAmenities.map((amenity: string, idx: number) => (
                  <Badge
                    key={`${request.id}-amenity-${idx}`}
                    variant="outline"
                    className="text-xs bg-emerald-50 text-emerald-800 border-emerald-200"
                  >
                    {amenity}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {((Array.isArray(request.resourceRequests) && request.resourceRequests.length > 0) ||
            parseArrayField(request.equipmentNeeded).length > 0) && (
              <div>
                <span className="text-sm text-gray-600 flex items-center gap-1">
                  <Wrench className="w-3 h-3" />
                  Equipment Requested:
                </span>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {Array.isArray(request.resourceRequests) && request.resourceRequests.length > 0
                    ? request.resourceRequests.map((rr: any, idx: number) => (
                      <Badge key={rr.id || idx} variant="outline" className="text-xs">
                        {rr.resource?.name || rr.name || "Equipment"} × {rr.quantityRequested || 1}
                      </Badge>
                    ))
                    : parseArrayField(request.equipmentNeeded).map(
                      (item: string, idx: number) => (
                        <Badge key={idx} variant="outline" className="text-xs">
                          {item}
                        </Badge>
                      ),
                    )}
                </div>
              </div>
            )}

          {Array.isArray(request.personnel) && request.personnel.length > 0 && (
            <div>
              <span className="text-sm text-gray-600 flex items-center gap-1">
                <Users className="w-3 h-3" />
                Personnel Requested:
              </span>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {request.personnel.map((p: any, idx: number) => {
                  const roleName = formatPersonnelRole(p.role);
                  const countLabel =
                    p.maxStaff && p.maxStaff !== p.minStaff
                      ? `${p.minStaff || 1}–${p.maxStaff}`
                      : `${p.minStaff || 1}`;
                  return (
                    <Badge key={p.id || idx} variant="outline" className="text-xs">
                      {roleName} ({countLabel} staff)
                    </Badge>
                  );
                })}
              </div>
            </div>
          )}

          {/* Current Stage Info */}
          {request.status === "pending" && currentStageData && (
            <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
              <div className="text-sm space-y-1">
                <p className="font-medium text-blue-900">
                  Current Stage: {currentStageData.stageName} (Stage{" "}
                  {currentStageIndex} of {request.workflowStages.length})
                </p>
                <p className="text-blue-700 text-xs">
                  {getStageTypeLabel(currentStageData.roleType)}
                </p>
              </div>
            </div>
          )}

          {request.status === "cancelled" && (
            <div className="bg-slate-100 border border-slate-300 p-3 rounded-lg flex items-start gap-2">
              <Ban className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
              <div className="text-sm space-y-0.5">
                <p className="font-medium text-slate-800">
                  Cancelled by User ({request.user?.name || "Requester"}
                  {request.user?.role ? ` - ${request.user.role}` : ""})
                </p>
                <p className="text-slate-600 text-xs">
                  {(request.workflowStages || []).find(
                    (s: any) => s.status === "cancelled" && s.comments,
                  )?.comments ||
                    "This request was withdrawn by the requester prior to completion."}
                </p>
              </div>
            </div>
          )}

          {/* Heads-Up & Approver Notes */}
          <ReservationNotesSection
            reservationId={request.id}
            currentUserEmail={currentUser.email}
          />

          {/* View Details Button */}
          <div className="pt-2">
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => {
                setSelectedRequest(request);
                setShowDetailsDialog(true);
              }}
            >
              View Full Details
            </Button>
          </div>

          {/* Action Buttons - Only show if it's the user's turn */}
          {canApproveRequest && request.status === "pending" && (
            <div className="flex gap-2 pt-2">
              <Button
                onClick={() => handleApprove(request)}
                className="flex-1 bg-green-600 hover:bg-green-700"
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                Approve
              </Button>
              <Button
                onClick={() => handleReject(request)}
                variant="destructive"
                className="flex-1"
              >
                <XCircle className="w-4 h-4 mr-2" />
                Reject
              </Button>
            </div>
          )}

          {/* Not Your Turn Message */}
          {!canApproveRequest &&
            myStage?.status === "waiting" &&
            request.status === "pending" && (
              <Alert>
                <Info className="w-4 h-4" />
                <AlertDescription className="text-sm">
                  This request is currently at Stage {currentStageIndex} (
                  {currentStageData?.stageName}). You will be able to review it
                  when it reaches Stage {myStage.stageOrder}.
                </AlertDescription>
              </Alert>
            )}

          {/* Submission Info */}
          <div className="text-xs text-gray-500 pt-2 border-t">
            Submitted: {new Date(request.createdAt).toLocaleString()}
            {request.updatedAt !== request.createdAt && (
              <>
                {" "}
                • Last Update: {new Date(request.updatedAt).toLocaleString()}
              </>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Approvals"
        subtitle={
          <>
            Review facility requests assigned to you as{" "}
            <strong>{getMyRole()}</strong>
          </>
        }
      />

      {focusedReservationId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3">
          <p className="text-sm text-rose-900">Showing the reservation opened from the calendar.</p>
          <Button variant="outline" size="sm" onClick={() => setSearchParams({})}>
            Show all approval requests
          </Button>
        </div>
      )}

      {/* Role-Based Permission Notice */}
      <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 p-4 rounded-lg">
        <Shield className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
        <div className="text-sm text-amber-900">
          <strong className="block mb-1">Role-Based Permissions:</strong>
          You can only approve or reject requests at stages where you are the
          assigned approver. Requests at other stages are not accessible to you.
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Card className="py-0">
          <CardContent className="p-3 sm:p-5 [&:last-child]:pb-3 sm:[&:last-child]:pb-5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-sm text-gray-600 truncate">Awaiting My Review</p>
                <p className="text-lg sm:text-2xl font-bold text-yellow-600 leading-tight">
                  {myPendingRequests.length}
                </p>
              </div>
              <AlertCircle className="w-5 h-5 sm:w-8 sm:h-8 text-yellow-600 shrink-0" />
            </div>
          </CardContent>
        </Card>
        <Card className="py-0">
          <CardContent className="p-3 sm:p-5 [&:last-child]:pb-3 sm:[&:last-child]:pb-5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-sm text-gray-600 truncate">I&apos;ve Reviewed</p>
                <p className="text-lg sm:text-2xl font-bold text-blue-600 leading-tight">
                  {myReviewedRequests.length}
                </p>
              </div>
              <CheckCircle className="w-5 h-5 sm:w-8 sm:h-8 text-blue-600 shrink-0" />
            </div>
          </CardContent>
        </Card>
        <Card className="py-0">
          <CardContent className="p-3 sm:p-5 [&:last-child]:pb-3 sm:[&:last-child]:pb-5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-sm text-gray-600 truncate">Total Assigned</p>
                <p className="text-lg sm:text-2xl font-bold text-gray-600 leading-tight">
                  {allMyRequests.length}
                </p>
              </div>
              <Users className="w-5 h-5 sm:w-8 sm:h-8 text-gray-600 shrink-0" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Form Classification Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 mr-1">
          Form Type:
        </span>
        {(
          [
            { value: "all", label: "All Forms" },
            { value: "internal-academic", label: "Academic (GB-24)" },
            { value: "internal-non-academic", label: "Non-Academic (GB-25)" },
            { value: "external", label: "External (GB-26)" },
          ] as const
        ).map((opt) => (
          <Button
            key={opt.value}
            type="button"
            size="sm"
            variant={formTypeFilter === opt.value ? "default" : "outline"}
            onClick={() => setFormTypeFilter(opt.value)}
            className={
              formTypeFilter === opt.value
                ? "h-8 text-xs bg-[#C41E3A] hover:bg-[#A01830] text-white"
                : "h-8 text-xs"
            }
          >
            {opt.label}
          </Button>
        ))}
      </div>

      {/* Requests Tabs */}
      <Tabs defaultValue="pending" className="space-y-4">
        <TabsList>
          <TabsTrigger value="pending" className="gap-2">
            Awaiting My Review
            {myPendingRequests.length > 0 && (
              <Badge variant="secondary" className="ml-1">
                {myPendingRequests.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="reviewed">I've Reviewed</TabsTrigger>
          <TabsTrigger value="cancelled" className="gap-2">
            Cancelled
            {myCancelledRequests.length > 0 && (
              <Badge variant="secondary" className="ml-1">
                {myCancelledRequests.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="all">All Assigned to Me</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-4">
          {myPendingRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                <CheckCircle className="w-12 h-12 mx-auto mb-2 text-gray-400" />
                <p>No requests awaiting your review at this time</p>
              </CardContent>
            </Card>
          ) : (
            myPendingRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="reviewed" className="space-y-4">
          {myReviewedRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                No reviewed requests yet
              </CardContent>
            </Card>
          ) : (
            myReviewedRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="cancelled" className="space-y-4">
          {myCancelledRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                No cancelled requests
              </CardContent>
            </Card>
          ) : (
            myCancelledRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="all" className="space-y-4">
          {allMyRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                No requests assigned to you
              </CardContent>
            </Card>
          ) : (
            allMyRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Approve Dialog */}
      <Dialog open={showApproveDialog} onOpenChange={setShowApproveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Request</DialogTitle>
            <DialogDescription>
              {selectedRequest && (
                <>
                  You are approving the request for{" "}
                  <strong>
                    {selectedRequest.facility?.name || selectedRequest.purpose}
                  </strong>{" "}
                  on{" "}
                  <strong>
                    {new Date(selectedRequest.timeStart).toLocaleDateString()}
                  </strong>
                  .
                  {(() => {
                    const pendingStage = selectedRequest.workflowStages?.find(
                      (s: any) => s.status === "pending",
                    );
                    return pendingStage
                      ? ` Stage ${pendingStage.stageOrder}: ${pendingStage.stageName}`
                      : "";
                  })()}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="comments">Comments (Optional)</Label>
              <Textarea
                id="comments"
                placeholder="Add any comments or notes..."
                value={approvalComments}
                onChange={(e) => setApprovalComments(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowApproveDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmApprove}
              className="bg-green-600 hover:bg-green-700"
            >
              <CheckCircle className="w-4 h-4 mr-2" />
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Request</DialogTitle>
            <DialogDescription>
              {selectedRequest && (
                <>
                  You are rejecting the request for{" "}
                  <strong>
                    {selectedRequest.facility?.name || selectedRequest.purpose}
                  </strong>{" "}
                  on{" "}
                  <strong>
                    {new Date(selectedRequest.timeStart).toLocaleDateString()}
                  </strong>
                  . This action will stop the approval workflow.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="rejection-reason">
                Reason for Rejection <span className="text-red-600">*</span>
              </Label>
              <Textarea
                id="rejection-reason"
                placeholder="Please provide a clear reason for rejection..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                rows={4}
                className="resize-none"
              />
              <p className="text-xs text-gray-500">
                This reason will be visible to the requester and will help them
                understand why their request was rejected.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowRejectDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmReject}
              variant="destructive"
              disabled={!rejectionReason.trim()}
            >
              <XCircle className="w-4 h-4 mr-2" />
              Reject Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RequestDetailsDialog
        request={selectedRequest}
        isOpen={showDetailsDialog}
        onClose={setShowDetailsDialog}
      />
    </div>
  );
}
