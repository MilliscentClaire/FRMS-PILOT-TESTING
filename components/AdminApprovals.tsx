import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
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
import { Input } from "./ui/input";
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
  Layers,
  Ban,
  MessageSquare,
  Sparkles,
  Send,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { ProgressTracker } from "./ProgressTracker";
import { RequestDetailsDialog } from "./RequestDetailsDialog";
import { formatActivityType, formatPersonnelRole } from "../lib/displayFormatters";
import {
  getFormClassificationBadgeMeta,
  resolveReservationFormVariant,
  type FacilityFormVariant,
} from "../lib/formTypeRules";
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

interface AdminApprovalsProps {
  currentUser: UserType;
}

export function AdminApprovals({ currentUser }: AdminApprovalsProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedReservationId = searchParams.get("reservationId");
  const [requests, setRequests] = useState<any[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<any | null>(null);
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);
  const [formTypeFilter, setFormTypeFilter] = useState<"all" | FacilityFormVariant>("all");
  const [approvalComments, setApprovalComments] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [alternativeFacility, setAlternativeFacility] = useState("");
  // GBMO Adviser Proceed decision
  const [showAdviserProceedDialog, setShowAdviserProceedDialog] = useState<
    any | null
  >(null);
  const [adviserProceedReason, setAdviserProceedReason] = useState("");
  const [adviserProceedSaving, setAdviserProceedSaving] = useState(false);
  // Accountant payment fields
  const [paymentOrNumber, setPaymentOrNumber] = useState("");
  const [paymentAmountPaid, setPaymentAmountPaid] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  // Invoice items for Accountant Stage (Track B)
  const [invoiceItems, setInvoiceItems] = useState<
    { desc: string; qty: number; amount: number; multiplier: number }[]
  >([{ desc: "Facility Rental Fee", qty: 1, amount: 0, multiplier: 1 }]);
  // Heads-up notes & VIP reconsideration state
  const [reservationNotes, setReservationNotes] = useState<any[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [showNotesDialog, setShowNotesDialog] = useState(false);
  const [newNoteKind, setNewNoteKind] = useState<"heads-up" | "approver-note">("heads-up");
  const [newNoteMessage, setNewNoteMessage] = useState("");
  const [postingNote, setPostingNote] = useState(false);
  const [reconsiderationRemarks, setReconsiderationRemarks] = useState<Record<string, string>>({});
  const [reconsiderationSaving, setReconsiderationSaving] = useState<string | null>(null);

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

  const isVPAdmin = currentUser.subtype === "vp_administration";
  const isSportsDevelopmentOffice =
    currentUser.subtype === "sports_development_office";
  const isGBMO =
    currentUser.subtype === "gbmo" ||
    !currentUser.subtype; // fallback for unset admin
  const isAccountantStaff =
    currentUser.role === "staff" &&
    ["accountant", "accounting_staff"].includes(currentUser.subtype || "");

  const filteredRequests = requests.filter((r) => {
    if (focusedReservationId && r.id !== focusedReservationId) return false;
    if (isAccountantStaff) {
      // Accountant only sees requests with an 'accountant' workflow stage (guests/external)
      return r.workflowStages?.some((s: any) => s.roleType === "accountant");
    }
    if (isSportsDevelopmentOffice) {
      return (
        r.facility?.name === "Sports Palace" ||
        r.workflowStages?.some(
          (s: any) =>
            s.roleType === "sports-development-office" ||
            (s.stageName || "").toLowerCase().includes("sports palace")
        )
      );
    }
    return true;
  }).filter(
    (r) =>
      formTypeFilter === "all" ||
      resolveReservationFormVariant(r) === formTypeFilter,
  );

  const pendingRequests = filteredRequests.filter(
    (r) => r.status === "pending" || r.status === "confirmed",
  );
  const approvedRequests = filteredRequests.filter(
    (r) => r.status === "approved",
  );
  const rejectedRequests = filteredRequests.filter(
    (r) => r.status === "rejected",
  );
  const expiredRequests = filteredRequests.filter(
    (r) => r.status === "expired",
  );
  const cancelledRequests = filteredRequests.filter(
    (r) => r.status === "cancelled",
  );

  // Get the approval stage relevant to the current admin subtype
  const getMyStage = (request: any) => {
    const stages = request.workflowStages || [];
    if (isVPAdmin) {
      // VP picks from pending stages that match vp-admin
      return (
        stages.find(
          (s: any) =>
            (s.roleType === "vp-admin" || s.roleType === "final-admin-final") &&
            s.status === "pending",
        ) ||
        stages.find((s: any) => s.roleType === "vp-admin") ||
        stages.find((s: any) => s.roleType === "final-admin-final")
      );
    }
    if (isAccountantStaff) {
      return (
        stages.find(
          (s: any) => s.roleType === "accountant" && s.status === "pending",
        ) ||
        stages.find(
          (s: any) =>
            s.roleType === "accountant-revalidation" && s.status === "pending",
        ) ||
        stages.find((s: any) => s.roleType === "accountant")
      );
    }
    // GBMO handles final-admin stage (or combined GBMO+SDO stage only when no dedicated final-admin stage exists)
    const hasFinalAdminStage = stages.some((s: any) => s.roleType === "final-admin");
    if (isSportsDevelopmentOffice) {
      return (
        stages.find(
          (s: any) =>
            s.roleType === "sports-development-office" && s.status === "pending",
        ) || stages.find((s: any) => s.roleType === "sports-development-office")
      );
    }
    return (
      stages.find(
        (s: any) =>
          (s.roleType === "final-admin" ||
            (!hasFinalAdminStage && s.roleType === "sports-development-office")) &&
          s.status === "pending",
      ) ||
      stages.find(
        (s: any) =>
          s.roleType === "final-admin" ||
          (!hasFinalAdminStage && s.roleType === "sports-development-office"),
      )
    );
  };

  // Check if current admin subtype has ANY pending stage they can act on (parallel routing)
  const isCurrentApprover = (request: any): boolean => {
    if (request.status !== "pending" && request.status !== "confirmed")
      return false;
    // Find all pending stages for this request
    const pendingStages = request.workflowStages?.filter(
      (s: any) => s.status === "pending",
    ) || [];
    if (!pendingStages.length) return false;

    if (isVPAdmin) {
      return pendingStages.some(
        (s: any) => s.roleType === "vp-admin" || s.roleType === "final-admin-final"
      );
    }
    if (isAccountantStaff) {
      return pendingStages.some(
        (s: any) => s.roleType === "accountant" || s.roleType === "accountant-revalidation"
      );
    }
    if (isSportsDevelopmentOffice) {
      return pendingStages.some(
        (s: any) => s.roleType === "sports-development-office",
      );
    }
    if (isGBMO) {
      const hasFinalAdminStage = request.workflowStages?.some(
        (s: any) => s.roleType === "final-admin",
      );
      return pendingStages.some(
        (s: any) =>
          s.roleType === "final-admin" ||
          (!hasFinalAdminStage && s.roleType === "sports-development-office"),
      );
    }
    return false;
  };

  // For accountant re-validation, also check that stage
  const isAccountantRevalidator = (request: any): boolean => {
    if (!isAccountantStaff) return false;
    const currentStage = request.workflowStages?.find(
      (s: any) => s.status === "pending",
    );
    return currentStage?.roleType === "accountant-revalidation";
  };

  const fetchReservationNotes = async (reservationId: string) => {
    setNotesLoading(true);
    try {
      const res = await fetchWithAuth(
        `/api/reservation-notes?reservationId=${encodeURIComponent(reservationId)}`,
      );
      if (res.ok) {
        const data = await res.json();
        setReservationNotes(Array.isArray(data) ? data : []);
      } else {
        setReservationNotes([]);
      }
    } catch (e) {
      console.error(e);
      setReservationNotes([]);
    } finally {
      setNotesLoading(false);
    }
  };

  const postReservationNote = async (reservationId: string) => {
    if (!newNoteMessage.trim()) {
      toast.error("Please enter a note message.");
      return;
    }
    setPostingNote(true);
    try {
      const res = await fetchWithAuth("/api/reservation-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId,
          kind: newNoteKind,
          message: newNoteMessage.trim(),
          userEmail: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success("Note posted and participants notified.");
        setNewNoteMessage("");
        await fetchReservationNotes(reservationId);
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to post note");
      }
    } catch {
      toast.error("Network error while posting note");
    } finally {
      setPostingNote(false);
    }
  };

  const handleReconsiderationDecision = async (
    reservationId: string,
    decision: "grant" | "decline",
  ) => {
    setReconsiderationSaving(reservationId);
    try {
      const res = await fetchWithAuth("/api/reservations/reconsideration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId,
          decision,
          remarks: (reconsiderationRemarks[reservationId] || "").trim(),
          userEmail: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success(
          decision === "grant"
            ? "Special consideration granted — request returned to approval queue."
            : "Special consideration declined.",
        );
        fetchBookings();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to process decision");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setReconsiderationSaving(null);
    }
  };

  const getVPLockInfo = (request: any) => {
    const stages = request?.workflowStages || [];
    const hasTrackB = stages.some((s: any) =>
      ["accountant", "client-receipt-submission", "accountant-revalidation"].includes(
        s.roleType,
      ),
    );
    if (hasTrackB) {
      const blocking = stages.filter(
        (s: any) =>
          s.roleType !== "vp-admin" &&
          s.roleType !== "final-admin-final" &&
          s.status !== "approved",
      );
      return {
        isLocked: blocking.length > 0,
        blockingStages: blocking,
      };
    }
    const revalidationStage = stages.find(
      (s: any) => s.roleType === "accountant-revalidation",
    );
    return {
      isLocked: Boolean(
        revalidationStage && revalidationStage.status !== "approved",
      ),
      blockingStages:
        revalidationStage && revalidationStage.status !== "approved"
          ? [revalidationStage]
          : [],
    };
  };

  const handleApprove = (request: any) => {
    setSelectedRequest(request);
    setApprovalComments("");
    setNewNoteMessage("");
    fetchReservationNotes(request.id);

    let days = 1;
    try {
      if (request.dates) {
        const parsed = JSON.parse(request.dates);
        if (Array.isArray(parsed) && parsed.length > 0) days = parsed.length;
      }
    } catch (e) { }

    // Pre-populate invoiceItems for Accountant (Track B)
    const existingPayment = request.payments?.[0];
    let loadedItems: {
      desc: string;
      qty: number;
      amount: number;
      multiplier: number;
    }[] = [];
    if (existingPayment?.notes) {
      try {
        const parsed = JSON.parse(existingPayment.notes);
        if (Array.isArray(parsed) && parsed.length > 0) {
          loadedItems = parsed.map((it: any) => ({
            desc: it.name || it.desc || "Fee",
            qty: Number(it.qty) || 1,
            amount: Number(it.fee ?? it.amount) || 0,
            multiplier: Number(it.multiplier) || 1,
          }));
        }
      } catch (e) { }
    }

    if (loadedItems.length === 0) {
      loadedItems = [
        {
          desc: request.facility?.name
            ? `${request.facility.name} Rental`
            : "Facility Rental Fee",
          qty: 1,
          amount: request.facility?.rentalFee || 3500,
          multiplier: days,
        },
        ...(Array.isArray(request.resourceRequests)
          ? request.resourceRequests.map((rr: any) => ({
            desc: rr.resource?.name || "Resource",
            qty: rr.quantityRequested || 1,
            amount: rr.feeSnapshot || rr.resource?.rentalFee || 50,
            multiplier: days,
          }))
          : []),
      ];
    }

    setInvoiceItems(loadedItems);

    // Pre-populate OR fields if in accountant-revalidation
    setPaymentOrNumber(existingPayment?.orNumber || "");
    setPaymentAmountPaid(
      existingPayment?.amountPaid ? String(existingPayment.amountPaid) : "",
    );
    setPaymentDate(
      existingPayment?.paymentDate
        ? String(existingPayment.paymentDate).slice(0, 16)
        : "",
    );

    setShowApproveDialog(true);
  };

  const handleReject = (request: any) => {
    setSelectedRequest(request);
    setRejectionReason("");
    setShowRejectDialog(true);
  };

  const confirmApprove = async () => {
    if (!selectedRequest) return;
    const stage = getMyStage(selectedRequest);
    if (!stage) return;

    const invoiceTotal = invoiceItems.reduce(
      (sum, item) =>
        sum + (item.qty || 1) * (item.amount || 0) * (item.multiplier || 1),
      0,
    );

    // Accountant Track B initial stage: issue/update invoice
    if (isAccountantStaff && stage.roleType === "accountant") {
      const validItems = invoiceItems.filter(
        (i) => i.desc.trim() && (i.amount || 0) >= 0,
      );
      if (validItems.length === 0) {
        toast.error("Please add at least one valid invoice line item.");
        return;
      }
      try {
        const invRes = await fetchWithAuth("/api/payments/invoice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reservationId: selectedRequest.id,
            items: validItems.map((i) => ({
              name: i.desc.trim(),
              qty: i.qty || 1,
              fee: i.amount || 0,
              multiplier: i.multiplier || 1,
            })),
            note: approvalComments,
            userEmail: currentUser.email,
          }),
        });
        if (!invRes.ok) {
          const err = await invRes.json().catch(() => ({}));
          toast.error(err.error || "Failed to issue invoice");
          return;
        }
      } catch {
        toast.error("Network error while issuing invoice");
        return;
      }
    }

    try {
      // Accountant re-validation: update OR / verify payment if payment record exists
      if (isAccountantStaff && stage.roleType === "accountant-revalidation") {
        const existingPayment = selectedRequest.payments?.[0];
        if (existingPayment) {
          await fetchWithAuth("/api/payments", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: existingPayment.id,
              orNumber: paymentOrNumber.trim() || existingPayment.orNumber,
              amountPaid: paymentAmountPaid
                ? parseFloat(paymentAmountPaid)
                : existingPayment.amountPaid,
              paymentDate: paymentDate || existingPayment.paymentDate,
              paymentStatus: "verified",
              verifiedBy: currentUser.name,
            }),
          });
        }
      }

      const response = await fetchWithAuth("/api/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stageId: stage.id,
          action: "approve",
          comments:
            isAccountantStaff && stage.roleType === "accountant"
              ? `Invoice Issued: ₱${invoiceTotal.toFixed(2)}. ${approvalComments}`.trim()
              : isAccountantStaff && stage.roleType === "accountant-revalidation"
                ? `Receipt cross-checked and verified.${paymentOrNumber ? ` OR#: ${paymentOrNumber}.` : ""} ${approvalComments}`.trim()
                : approvalComments,
          userEmail: currentUser.email,
        }),
      });

      if (response.ok) {
        toast.success(
          isAccountantStaff && stage.roleType === "accountant"
            ? "Invoice issued and Accountant stage approved!"
            : isAccountantStaff && stage.roleType === "accountant-revalidation"
              ? "Receipt verified and approved!"
              : "Request approved!",
        );
        setPaymentOrNumber("");
        setPaymentAmountPaid("");
        setPaymentDate("");
        fetchBookings();
      } else {
        const err = await response.json().catch(() => ({}));
        toast.error(err.error || "Failed to approve request");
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
    try {
      const myStage = getMyStage(selectedRequest);
      if (!myStage) return;

      const finalReason = alternativeFacility.trim()
        ? `${rejectionReason.trim()}\n\nSuggested Alternative Facility: ${alternativeFacility.trim()}`
        : rejectionReason.trim();

      const res = await fetchWithAuth("/api/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: selectedRequest.id,
          stageId: myStage.id,
          action: "reject",
          comments: finalReason,
          userEmail: currentUser.email,
        }),
      });

      if (res.ok) {
        toast.success("Request rejected successfully");
        setShowRejectDialog(false);
        setRejectionReason("");
        setAlternativeFacility("");
        fetchBookings();
      } else {
        toast.error("Failed to reject request");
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
      case "initial-faculty":
        return "‍ Faculty Approval";
      case "venue-coordinator":
        return " Venue Approval";
      case "vp-admin":
        return "️ VP Administration Approval";
      case "final-admin":
        return " Final Approval (Initial)";
      case "accountant":
        return " Chief Financial Officer (Billing & Invoice Generation)";
      case "accountant-revalidation":
        return " Chief Financial Officer Re-Validation";
      case "client-receipt-submission":
        return " Client Receipt Submission";
      case "final-admin-final":
        return " Final Approval (After Payment)";
      default:
        return roleType;
    }
  };

  const renderRequestCard = (request: any) => {
    const canApprove = isCurrentApprover(request);

    const currentStageData = request.workflowStages.find(
      (s: any) => s.status === "pending",
    );
    const currentStageIndex = currentStageData
      ? currentStageData.stageOrder
      : request.workflowStages.length;
    const approvedStagesCount = request.workflowStages.filter(
      (s: any) => s.status === "approved",
    ).length;

    return (
      <Card key={request.id} className="mb-4">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <CardTitle className="flex items-center gap-2 flex-wrap">
                <span>{request.user?.name || "Unknown"}</span>
                {getOverallStatusBadge(request.status)}
                {(() => {
                  const formBadge = getFormClassificationBadgeMeta(request);
                  return (
                    <Badge variant="outline" className={`text-xs font-medium ${formBadge.badgeClass}`}>
                      {formBadge.shortLabel}
                    </Badge>
                  );
                })()}
                <Badge variant="outline" className="gap-1">
                  <Layers className="w-3 h-3" />
                  {request.workflowStages.length} stages
                </Badge>
                {(request.specialConsideration ||
                  request.reconsiderationStatus) && (
                    <Badge
                      className={
                        request.reconsiderationStatus === "granted"
                          ? "bg-purple-600 text-white gap-1"
                          : request.reconsiderationStatus === "declined"
                            ? "bg-slate-500 text-white gap-1"
                            : "bg-amber-500 text-white gap-1"
                      }
                    >
                      <Sparkles className="w-3 h-3" />
                      VIP / Special Consideration
                      {request.reconsiderationStatus
                        ? ` (${request.reconsiderationStatus})`
                        : ""}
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
                  <span className="text-xs text-gray-500">
                    ({approvedStagesCount} of {request.workflowStages.length}{" "}
                    stages approved)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Progress Tracker */}
          <div className="bg-gray-50 p-4 rounded-lg">
            <h4 className="text-sm font-medium mb-3 text-gray-700">
              Approval Progress
            </h4>
            <ProgressTracker
              stages={request.workflowStages}
              variant="compact"
              isAdmin={currentUser.role === "admin"}
            />
          </div>

          {/* Request Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-gray-500" />
              <div>
                <span className="text-gray-600">Facility:</span>
                <span className="ml-2 font-medium">
                  {request.facility?.name}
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

          <div className="mb-4">
            <span className="text-sm text-gray-600">Purpose:</span>
            <p className="text-sm mt-1">{request.purpose}</p>
          </div>

          {/* Adviser Status Section */}
          {request.adviserName && (
            <div
              className={`mb-4 rounded-lg border p-3 text-sm ${request.adviserStatus === "confirmed"
                ? "bg-green-50 border-green-200"
                : request.adviserStatus === "declined"
                  ? "bg-red-50 border-red-200"
                  : request.adviserStatus === "endorsed"
                    ? "bg-blue-50 border-blue-200"
                    : request.adviserStatus === "deadline_missed"
                      ? "bg-red-100 border-red-400 ring-1 ring-red-300"
                      : request.adviserStatus === "gbmo_approved_no_adviser"
                        ? "bg-orange-50 border-orange-200"
                        : "bg-amber-50 border-amber-200"
                }`}
            >
              <div className="flex items-start justify-between flex-wrap gap-2">
                <div className="flex-1 min-w-0">
                  <p
                    className={`font-medium ${request.adviserStatus === "confirmed"
                      ? "text-green-800"
                      : request.adviserStatus === "declined"
                        ? "text-red-800"
                        : request.adviserStatus === "endorsed"
                          ? "text-blue-800"
                          : request.adviserStatus === "deadline_missed"
                            ? "text-red-900 font-bold"
                            : request.adviserStatus ===
                              "gbmo_approved_no_adviser"
                              ? "text-orange-800"
                              : "text-amber-800"
                      }`}
                  >
                    Adviser: {request.adviserName}
                    <span className="ml-2 text-xs font-normal">
                      {request.adviserStatus === "confirmed"
                        ? " Confirmed Attendance"
                        : request.adviserStatus === "declined"
                          ? " Declined"
                          : request.adviserStatus === "endorsed"
                            ? " Declined — Endorsed Replacement"
                            : request.adviserStatus === "overridden"
                              ? " Reassigned by GBMO"
                              : request.adviserStatus === "deadline_missed"
                                ? " DEADLINE MISSED — GBMO Action Required"
                                : request.adviserStatus ===
                                  "gbmo_approved_no_adviser"
                                  ? "️ GBMO Cleared to Proceed Without Adviser"
                                  : " Pending Confirmation"}
                    </span>
                  </p>
                  {request.adviserStatus === "deadline_missed" && (
                    <p className="text-xs mt-1 text-red-700">
                      No adviser confirmed before the event date.
                    </p>
                  )}
                  {request.adviserStatus === "gbmo_approved_no_adviser" &&
                    request.adviserDeclineReason && (
                      <p className="text-xs mt-1 text-orange-700">
                        GBMO override reason: "{request.adviserDeclineReason}"
                      </p>
                    )}
                  {request.adviserStatus !== "deadline_missed" &&
                    request.adviserStatus !== "gbmo_approved_no_adviser" &&
                    request.adviserDeclineReason && (
                      <p className="text-xs mt-1 text-gray-600">
                        Reason: "{request.adviserDeclineReason}"
                      </p>
                    )}
                  {request.endorsedAdviserName && (
                    <p className="text-xs mt-0.5 text-blue-700">
                      Endorsed: <strong>{request.endorsedAdviserName}</strong>
                    </p>
                  )}

                  {/* GBMO decision panel — when adviser declined or deadline missed */}
                  {isGBMO && (request.adviserStatus === "deadline_missed" || request.adviserStatus === "declined") && (
                    <div className="mt-3 p-3 bg-white border border-red-200 rounded-md space-y-2">
                      <p className="text-xs text-gray-700 font-medium">
                        {" "}
                        Why an adviser is required:
                      </p>
                      <p className="text-xs text-gray-600 leading-relaxed">
                        Per UNC General Guidelines, a faculty adviser must be
                        present throughout the entire duration of
                        student-sponsored activities. The adviser is responsible
                        for recommending the activity's approval, ensuring
                        compliance with university policies, and serving as the
                        responsible faculty representative during the event.
                        Without a confirmed adviser, the activity may not have
                        institutional accountability.
                      </p>
                      <div className="flex gap-2 pt-1 flex-wrap">
                        <button
                          className="text-xs bg-orange-600 hover:bg-orange-700 text-white px-3 py-1.5 rounded-md font-medium"
                          onClick={() => {
                            setShowAdviserProceedDialog(request);
                            setAdviserProceedReason("");
                          }}
                        >
                          Allow to Proceed Without Adviser
                        </button>
                        <button
                          className="text-xs text-purple-600 hover:text-purple-800 underline"
                          onClick={() => {
                            const name = window.prompt(
                              "Enter new adviser name:",
                            );
                            const email = window.prompt(
                              "Enter new adviser email (must be a registered faculty):",
                            );
                            if (name && email) {
                              fetchWithAuth("/api/bookings?type=adviser", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  reservationId: request.id,
                                  action: "gbmo_override",
                                  overrideAdviserName: name,
                                  overrideAdviserEmail: email,
                                }),
                              })
                                .then((r) => r.json())
                                .then((d) => {
                                  if (d.success) {
                                    toast.success(
                                      `Adviser reassigned to ${name}`,
                                    );
                                    fetchBookings();
                                  } else
                                    toast.error(
                                      d.error || "Failed to reassign",
                                    );
                                })
                                .catch(() => toast.error("Network error"));
                            }
                          }}
                        >
                          Reassign Adviser Instead
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {/* Non-deadline Reassign button */}
                {isGBMO &&
                  ["pending", "declined", "endorsed"].includes(
                    request.adviserStatus,
                  ) && (
                    <button
                      className="text-xs text-purple-600 hover:text-purple-800 underline shrink-0"
                      onClick={() => {
                        const name = window.prompt("Enter new adviser name:");
                        const email = window.prompt(
                          "Enter new adviser email (must be a registered faculty):",
                        );
                        if (name && email) {
                          fetchWithAuth("/api/bookings?type=adviser", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              reservationId: request.id,
                              action: "gbmo_override",
                              overrideAdviserName: name,
                              overrideAdviserEmail: email,
                            }),
                          })
                            .then((r) => r.json())
                            .then((d) => {
                              if (d.success) {
                                toast.success(`Adviser reassigned to ${name}`);
                                fetchBookings();
                              } else
                                toast.error(d.error || "Failed to reassign");
                            })
                            .catch(() => toast.error("Network error"));
                        }
                      }}
                    >
                      Reassign Adviser
                    </button>
                  )}
              </div>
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
          {(request.status === "pending" || request.status === "confirmed") &&
            currentStageData && (
              <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg overflow-hidden">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="text-sm space-y-1 min-w-0 flex-1">
                    <p className="font-medium text-blue-900 break-words">
                      Stage {currentStageIndex} of{" "}
                      {request.workflowStages.length}:{" "}
                      {currentStageData.stageName}
                    </p>
                    <p className="text-blue-700 text-xs">
                      {getStageTypeLabel(currentStageData.roleType)}
                    </p>
                  </div>
                  {canApprove && (
                    <Badge className="bg-green-100 text-green-800 border-green-300 shrink-0">
                      Your Turn
                    </Badge>
                  )}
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
                    "This request was withdrawn by the requester prior to final approval."}
                </p>
              </div>
            </div>
          )}

          {/* VP Payment/Receipt Verification Display */}
          {(isVPAdmin || isGBMO || isAccountantStaff) &&
            request.payments &&
            request.payments.length > 0 && (
              <div className="mt-4 border rounded-lg bg-gray-50 p-4">
                <h4 className="font-medium text-gray-800 mb-3 text-sm flex items-center gap-2">
                  <span className="bg-green-100 p-1 rounded-md">
                    <CheckCircle className="w-4 h-4 text-green-700" />
                  </span>
                  Payment & Receipt Records
                </h4>
                <div className="space-y-4">
                  {request.payments.map((payment: any, idx: number) => (
                    <div
                      key={idx}
                      className="bg-white border rounded p-3 text-sm"
                    >
                      <div className="flex justify-between border-b pb-2 mb-2">
                        <span className="font-semibold">
                          Invoice #{payment.id.slice(-6).toUpperCase()}
                        </span>
                        <span className="text-gray-500">
                          Amount Due: ₱{payment.amountDue.toLocaleString()}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <p className="text-gray-600 mb-1 text-xs font-semibold uppercase tracking-wider">
                            Initial Record (CFO)
                          </p>
                          <p>
                            <strong>Status:</strong> {payment.paymentStatus}
                          </p>
                          <p>
                            <strong>Notes:</strong> {(() => {
                              if (!payment.notes) return "None";
                              let cleaned = payment.notes.replace(/^\[\{.*\}\]\s*\n?/, '');
                              if (!cleaned.trim()) return "None";
                              return cleaned;
                            })()}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-600 mb-1 text-xs font-semibold uppercase tracking-wider">
                            Client Submission
                          </p>
                          <p>
                            <strong>Amount Paid:</strong>{" "}
                            {payment.amountPaid
                              ? `₱${payment.amountPaid.toLocaleString()}`
                              : "Not paid yet"}
                          </p>
                          <p>
                            <strong>OR Number:</strong>{" "}
                            {payment.orNumber || "None"}
                          </p>
                          {payment.receiptPhotoUrl && (
                            <div className="mt-2">
                              <p className="text-xs text-gray-500 mb-1">
                                Receipt Photo:
                              </p>
                              <img
                                src={payment.receiptPhotoUrl}
                                alt="Receipt"
                                className="w-full max-h-48 object-contain rounded border cursor-pointer hover:opacity-80 transition"
                                onClick={() => { const w = window.open(); if (w) w.document.write(`<img src="${payment.receiptPhotoUrl}" style="max-width:100%;" />`); }}
                                title="Click to view full size"
                              />
                              <button
                                className="text-xs text-blue-600 underline mt-1"
                                onClick={() => { const w = window.open(); if (w) w.document.write(`<img src="${payment.receiptPhotoUrl}" style="max-width:100%;" />`); }}
                              >
                                {" "}
                                View Full Size
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      {payment.verifiedBy && (
                        <div className="mt-3 pt-2 border-t text-xs text-green-700 font-medium">
                          Verified by {payment.verifiedBy} on{" "}
                          {new Date(payment.verifiedAt).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* VIP / Special Consideration Panel */}
          {(request.specialConsideration ||
            request.reconsiderationStatus === "requested") && (
              <div className="p-3 rounded-lg border border-purple-300 bg-gradient-to-r from-amber-50 to-purple-50 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-semibold text-purple-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    VIP / Special Consideration
                  </span>
                  {request.reconsiderationStatus && (
                    <Badge
                      variant="outline"
                      className="text-xs capitalize border-purple-300 text-purple-800 bg-white"
                    >
                      Status: {request.reconsiderationStatus}
                    </Badge>
                  )}
                </div>
                {request.specialConsideration && (
                  <p className="text-sm text-purple-950 bg-white/80 rounded p-2 border border-purple-100">
                    {request.specialConsideration}
                  </p>
                )}
                {currentUser.role === "admin" &&
                  request.reconsiderationStatus === "requested" && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <Input
                        placeholder="Optional remarks for Grant / Decline..."
                        value={reconsiderationRemarks[request.id] || ""}
                        onChange={(e) =>
                          setReconsiderationRemarks((prev) => ({
                            ...prev,
                            [request.id]: e.target.value,
                          }))
                        }
                        className="bg-white text-xs h-8 flex-1"
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="bg-purple-600 hover:bg-purple-700 h-8 text-xs"
                          disabled={reconsiderationSaving === request.id}
                          onClick={() =>
                            handleReconsiderationDecision(request.id, "grant")
                          }
                        >
                          <CheckCircle className="w-3.5 h-3.5 mr-1" />
                          Grant
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-8 text-xs"
                          disabled={reconsiderationSaving === request.id}
                          onClick={() =>
                            handleReconsiderationDecision(request.id, "decline")
                          }
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1" />
                          Decline
                        </Button>
                      </div>
                    </div>
                  )}
              </div>
            )}

          {/* View Details & Heads-Up Notes Buttons */}
          <div className="pt-2 flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => {
                setSelectedRequest(request);
                setShowDetailsDialog(true);
              }}
            >
              View Full Details
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-amber-300 text-amber-800 hover:bg-amber-50"
              onClick={() => {
                setSelectedRequest(request);
                setNewNoteMessage("");
                fetchReservationNotes(request.id);
                setShowNotesDialog(true);
              }}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Heads-Up / Notes
            </Button>
          </div>

          {/* Action Buttons - Only show to current approver */}
          {canApprove &&
            (request.status === "pending" ||
              request.status === "confirmed") && (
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
        title="Approval Management"
        subtitle={
          isVPAdmin
            ? "️ VP for Administration — you approve Stage 2 (VP Admin) and Stage 7 (Final Confirmation) requests"
            : isAccountantStaff
              ? " Chief Financial Officer — you verify payments and approve the payment verification stage"
              : " GBMO — you approve the initial final stage of all facility requests"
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

      {/* Stats Cards */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Card className="py-0">
          <CardContent className="p-3 sm:p-5 [&:last-child]:pb-3 sm:[&:last-child]:pb-5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-sm text-gray-600 truncate">My Pending Queue</p>
                <p className="text-lg sm:text-2xl font-bold text-yellow-600 leading-tight">
                  {pendingRequests.filter((r) => isCurrentApprover(r)).length}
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
                <p className="text-[11px] sm:text-sm text-gray-600 truncate">Approved</p>
                <p className="text-lg sm:text-2xl font-bold text-green-600 leading-tight">
                  {approvedRequests.length}
                </p>
              </div>
              <CheckCircle className="w-5 h-5 sm:w-8 sm:h-8 text-green-600 shrink-0" />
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
            Pending
            {pendingRequests.length > 0 && (
              <Badge variant="secondary" className="ml-1">
                {pendingRequests.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="approved">Approved</TabsTrigger>
          <TabsTrigger value="rejected">Rejected</TabsTrigger>
          <TabsTrigger value="expired" className="gap-2">
            Expired
            {expiredRequests.length > 0 && (
              <Badge variant="secondary" className="ml-1">
                {expiredRequests.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="cancelled" className="gap-2">
            Cancelled
            {cancelledRequests.length > 0 && (
              <Badge variant="secondary" className="ml-1">
                {cancelledRequests.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="all">All Requests</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-4">
          {pendingRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                No pending requests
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
              <CardContent className="py-8 text-center text-gray-500">
                No approved requests
              </CardContent>
            </Card>
          ) : (
            approvedRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="rejected" className="space-y-4">
          {rejectedRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                No rejected requests
              </CardContent>
            </Card>
          ) : (
            rejectedRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="expired" className="space-y-4">
          {expiredRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                No expired requests
              </CardContent>
            </Card>
          ) : (
            expiredRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="cancelled" className="space-y-4">
          {cancelledRequests.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-gray-500">
                No cancelled requests
              </CardContent>
            </Card>
          ) : (
            cancelledRequests.map((request) => (
              renderRequestCard(request)
            ))
          )}
        </TabsContent>

        <TabsContent value="all" className="space-y-4">
          {filteredRequests.map((request) => (
            renderRequestCard(request)
          ))}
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
          <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto px-1">
            {/* GBMO Track B Read-Only Billing Summary (final-admin) */}
            {selectedRequest &&
              isGBMO &&
              selectedRequest.workflowStages?.some(
                (s: any) => s.roleType === "final-admin" && s.status === "pending",
              ) &&
              (selectedRequest.payments?.[0] ||
                selectedRequest.workflowStages?.some(
                  (s: any) => s.roleType === "accountant",
                )) && (() => {
                  const p = selectedRequest.payments?.[0];
                  return (
                    <div className="space-y-2 p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-sm">
                      <p className="font-semibold text-indigo-900">
                        Track B — Billing & Payment Summary (Read-Only)
                      </p>
                      {p ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white p-2.5 rounded border border-indigo-100">
                          <div>
                            <span className="text-xs text-gray-500 block">Amount Due</span>
                            <span className="font-semibold text-indigo-900">
                              ₱{Number(p.amountDue || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                          <div>
                            <span className="text-xs text-gray-500 block">Payment Status</span>
                            <Badge variant="outline" className="text-xs capitalize">
                              {p.paymentStatus || "unpaid"}
                            </Badge>
                          </div>
                          <div>
                            <span className="text-xs text-gray-500 block">OR Number</span>
                            <span className="font-medium">{p.orNumber || "—"}</span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-indigo-700">
                          Track B (Chief Financial Officer) runs in parallel and will issue the invoice.
                        </p>
                      )}
                    </div>
                  );
                })()}

            {/* Accountant Stage — Track B Invoice Builder */}
            {isAccountantStaff &&
              getMyStage(selectedRequest)?.roleType === "accountant" && (
                <div className="space-y-3 p-3 bg-indigo-50 border border-indigo-200 rounded-lg">
                  <p className="text-sm font-semibold text-indigo-900">
                    Track B: Issue Guest Invoice (Qty × Rate × Days)
                  </p>
                  <p className="text-xs text-indigo-700">
                    Build or revise the itemized fee breakdown strictly from the accomplished facility sheet (~half-day Accounting review). Include any applicable refundable security deposit before sending to the client.
                  </p>
                  <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[11px] font-medium text-indigo-700 px-1">
                    <span className="col-span-4">Description</span>
                    <span className="col-span-2">Qty</span>
                    <span className="col-span-2">Rate (₱)</span>
                    <span className="col-span-2">Days/Mult</span>
                    <span className="col-span-2 text-right">Subtotal</span>
                  </div>
                  {invoiceItems.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <Input
                        value={item.desc}
                        onChange={(e) => {
                          const newItems = [...invoiceItems];
                          newItems[idx].desc = e.target.value;
                          setInvoiceItems(newItems);
                        }}
                        placeholder="Fee Description"
                        className="sm:col-span-4 bg-white"
                      />
                      <Input
                        type="number"
                        min="1"
                        value={item.qty || 1}
                        onChange={(e) => {
                          const newItems = [...invoiceItems];
                          newItems[idx].qty = parseInt(e.target.value) || 1;
                          setInvoiceItems(newItems);
                        }}
                        placeholder="Qty"
                        className="sm:col-span-2 bg-white"
                        title="Quantity"
                      />
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.amount === 0 ? "" : item.amount}
                        onChange={(e) => {
                          const newItems = [...invoiceItems];
                          newItems[idx].amount = parseFloat(e.target.value) || 0;
                          setInvoiceItems(newItems);
                        }}
                        placeholder="Rate (₱)"
                        className="sm:col-span-2 bg-white"
                        title="Rate (₱)"
                      />
                      <Input
                        type="number"
                        min="1"
                        value={item.multiplier || 1}
                        onChange={(e) => {
                          const newItems = [...invoiceItems];
                          newItems[idx].multiplier = parseInt(e.target.value) || 1;
                          setInvoiceItems(newItems);
                        }}
                        placeholder="Days"
                        className="sm:col-span-2 bg-white"
                        title="Days / Duration Multiplier"
                      />
                      <div className="sm:col-span-2 flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-indigo-900 truncate">
                          ₱{((item.qty || 1) * (item.amount || 0) * (item.multiplier || 1)).toFixed(2)}
                        </span>
                        <Button
                          variant="destructive"
                          size="icon"
                          className="h-8 w-8 shrink-0"
                          onClick={() =>
                            setInvoiceItems(
                              invoiceItems.filter((_, i) => i !== idx),
                            )
                          }
                        >
                          <XCircle className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setInvoiceItems([
                          ...invoiceItems,
                          { desc: "", qty: 1, amount: 0, multiplier: 1 },
                        ])
                      }
                    >
                      + Add Item
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-indigo-300 text-indigo-800 hover:bg-indigo-100"
                      onClick={() =>
                        setInvoiceItems([
                          ...invoiceItems,
                          {
                            desc: "Refundable Security Deposit (Damage Bond — Reimbursable)",
                            qty: 1,
                            amount: 20000,
                            multiplier: 1,
                          },
                        ])
                      }
                    >
                      + Refundable Security Deposit
                    </Button>
                  </div>
                  <div className="font-bold text-right mt-2 text-indigo-900 border-t border-indigo-200 pt-2">
                    Total Amount Due: ₱
                    {invoiceItems
                      .reduce(
                        (sum, item) =>
                          sum + (item.qty || 1) * (item.amount || 0) * (item.multiplier || 1),
                        0,
                      )
                      .toFixed(2)}
                  </div>
                </div>
              )}

            {/* Accountant Re-Validation Panel — Track B */}
            {isAccountantStaff &&
              getMyStage(selectedRequest)?.roleType === "accountant-revalidation" &&
              (() => {
                const payment = selectedRequest?.payments?.[0];
                return (
                  <div className="space-y-3 p-3 bg-purple-50 border border-purple-200 rounded-lg">
                    <p className="text-sm font-semibold text-purple-800">
                      Re-Validation: Cross-Check Invoice & Client Receipt
                    </p>
                    <p className="text-xs text-purple-700">
                      Compare the issued invoice (₱{Number(payment?.amountDue || 0).toFixed(2)}) against the client&apos;s uploaded Official Receipt. Record or edit OR details below if needed before approving.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="bg-white border border-purple-100 rounded p-3 text-sm space-y-1">
                        <p className="font-semibold text-gray-700 mb-1">
                          Issued Invoice & Recorded OR:
                        </p>
                        <p className="text-gray-600">
                          Amount Due: <strong>₱{Number(payment?.amountDue || 0).toFixed(2)}</strong>
                        </p>
                        <p className="text-gray-600">
                          OR#: <strong>{payment?.orNumber || "—"}</strong>
                        </p>
                        <p className="text-gray-600">
                          Amount Paid:{" "}
                          <strong>
                            {payment?.amountPaid ? `₱${Number(payment.amountPaid).toFixed(2)}` : "—"}
                          </strong>
                        </p>
                        <p className="text-gray-600">
                          Date:{" "}
                          <strong>
                            {payment?.paymentDate
                              ? new Date(payment.paymentDate).toLocaleDateString("en-PH")
                              : "—"}
                          </strong>
                        </p>
                      </div>
                      <div className="bg-white border border-purple-100 rounded p-3 text-sm">
                        <p className="font-semibold text-gray-700 mb-1">
                          Client&apos;s Uploaded Receipt:
                        </p>
                        {payment?.receiptPhotoUrl ? (
                          <>
                            <img
                              src={payment.receiptPhotoUrl}
                              alt="Guest receipt"
                              className="w-full rounded border border-gray-200 mb-2"
                              style={{
                                maxHeight: "120px",
                                objectFit: "contain",
                              }}
                            />
                            <button
                              className="text-xs text-purple-600 underline"
                              onClick={() => {
                                const w = window.open();
                                if (w)
                                  w.document.write(
                                    `<img src="${payment.receiptPhotoUrl}" style="max-width:100%;" />`,
                                  );
                              }}
                            >
                              View Full Size
                            </button>
                          </>
                        ) : (
                          <p className="text-red-500 text-xs">
                            No receipt uploaded yet by client.
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                      <div>
                        <Label className="text-xs">OR Number (Edit/Record)</Label>
                        <Input
                          placeholder="e.g. OR-2026-00123"
                          value={paymentOrNumber}
                          onChange={(e) => setPaymentOrNumber(e.target.value)}
                          className="bg-white h-8 text-xs"
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Amount Paid (₱)</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={paymentAmountPaid}
                          onChange={(e) => setPaymentAmountPaid(e.target.value)}
                          className="bg-white h-8 text-xs"
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Payment Date</Label>
                        <Input
                          type="datetime-local"
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          className="bg-white h-8 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

            {/* VP Receipt Comparison Panel — Final VPAA */}
            {isVPAdmin &&
              (() => {
                const payment = selectedRequest?.payments?.[0];
                const revalidationStage = selectedRequest?.workflowStages?.find(
                  (s: any) => s.roleType === "accountant-revalidation",
                );
                const { isLocked, blockingStages } = getVPLockInfo(selectedRequest);
                return (
                  <>
                    {isLocked && (
                      <div className="p-3 bg-red-50 border border-red-300 rounded-lg text-sm text-red-800 space-y-1">
                        <p>
                          <strong>Cannot approve yet.</strong> All Track A (including GBMO) and Track B (Chief Financial Officer, Client Receipt, CFO Re-Validation) stages must be approved first.
                        </p>
                        {blockingStages.length > 0 && (
                          <p className="text-xs text-red-700">
                            Pending: {blockingStages.map((s: any) => s.stageName).join(", ")}
                          </p>
                        )}
                      </div>
                    )}
                    {payment && (
                      <div className="space-y-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                        <p className="text-sm font-semibold text-gray-800">
                          {" "}
                          Full Payment Audit Trail
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="bg-white border border-gray-100 rounded p-3 text-sm">
                            <p className="font-semibold text-gray-700 mb-1">
                              {" "}
                              CFO's Recorded OR (Stage 4):
                            </p>
                            <p className="text-gray-600">
                              OR#: <strong>{payment.orNumber || "—"}</strong>
                            </p>
                            <p className="text-gray-600">
                              Amount Paid:{" "}
                              <strong>
                                ₱{payment.amountPaid?.toFixed(2) || "—"}
                              </strong>
                            </p>
                            <p className="text-gray-600">
                              Amount Due:{" "}
                              <strong>
                                ₱{payment.amountDue?.toFixed(2) || "—"}
                              </strong>
                            </p>
                            <p className="text-gray-600">
                              Verified by:{" "}
                              <strong>{payment.verifiedBy || "—"}</strong>
                            </p>
                          </div>
                          <div className="bg-white border border-gray-100 rounded p-3 text-sm">
                            <p className="font-semibold text-gray-700 mb-1">
                              {" "}
                              Guest's Submitted Receipt (Stage 5):
                            </p>
                            {payment.receiptPhotoUrl ? (
                              <>
                                <img
                                  src={payment.receiptPhotoUrl}
                                  alt="Guest receipt"
                                  className="w-full rounded border border-gray-200 mb-2"
                                  style={{
                                    maxHeight: "140px",
                                    objectFit: "contain",
                                  }}
                                />
                                <button
                                  className="text-xs text-blue-600 underline"
                                  onClick={() => {
                                    const w = window.open();
                                    if (w)
                                      w.document.write(
                                        `<img src="${payment.receiptPhotoUrl}" style="max-width:100%;" />`,
                                      );
                                  }}
                                >
                                  View Full Size
                                </button>
                              </>
                            ) : (
                              <p className="text-red-500 text-xs">
                                No receipt photo uploaded by guest.
                              </p>
                            )}
                          </div>
                        </div>
                        <p
                          className={`text-xs font-medium mt-1 ${revalidationStage?.status === "approved" ? "text-green-700" : "text-red-600"}`}
                        >
                          Stage 6 Status:{" "}
                          {revalidationStage?.status === "approved"
                            ? " Chief Financial Officer Confirmed Match"
                            : " Pending CFO Re-Validation"}
                        </p>
                      </div>
                    )}
                  </>
                );
              })()}

            {/* Reservation Heads-Up Notes & Quick Post */}
            {selectedRequest && (
              <div className="space-y-2 p-3 bg-amber-50/70 border border-amber-200 rounded-lg">
                <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Heads-Up Notes &amp; History ({reservationNotes.length})
                </p>
                {notesLoading ? (
                  <p className="text-xs text-gray-500">Loading notes...</p>
                ) : reservationNotes.length === 0 ? (
                  <p className="text-xs text-gray-500">No notes posted yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {reservationNotes.map((n: any) => {
                      const highlight =
                        n.kind === "affordability"
                          ? "bg-rose-50 border-rose-300 text-rose-900"
                          : n.kind === "damage"
                            ? "bg-red-50 border-red-300 text-red-900"
                            : n.kind === "heads-up"
                              ? "bg-amber-100 border-amber-300 text-amber-950"
                              : n.kind === "reconsideration"
                                ? "bg-purple-50 border-purple-300 text-purple-900"
                                : "bg-white border-gray-200 text-gray-800";
                      return (
                        <div
                          key={n.id}
                          className={`p-2 rounded border text-xs ${highlight}`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-semibold">
                              {n.authorName || n.authorEmail}{" "}
                              <Badge variant="outline" className="text-[10px] ml-1 uppercase">
                                {n.kind}
                              </Badge>
                            </span>
                            <span className="text-[10px] opacity-75">
                              {new Date(n.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p>{n.message}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <select
                    value={newNoteKind}
                    onChange={(e) =>
                      setNewNoteKind(e.target.value as "heads-up" | "approver-note")
                    }
                    className="h-8 rounded-md border border-amber-300 bg-white px-2 text-xs"
                  >
                    <option value="heads-up">Heads-Up</option>
                    <option value="approver-note">Approver Note</option>
                  </select>
                  <Input
                    placeholder="Post a quick heads-up note..."
                    value={newNoteMessage}
                    onChange={(e) => setNewNoteMessage(e.target.value)}
                    className="h-8 text-xs bg-white flex-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs border-amber-400 text-amber-900 hover:bg-amber-100"
                    disabled={postingNote || !newNoteMessage.trim()}
                    onClick={() => postReservationNote(selectedRequest.id)}
                  >
                    <Send className="w-3 h-3 mr-1" />
                    {postingNote ? "Posting..." : "Post Note"}
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="comments">
                {isAccountantStaff
                  ? "Additional Notes (Optional)"
                  : "Comments (Optional)"}
              </Label>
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
              disabled={
                isVPAdmin &&
                selectedRequest &&
                getVPLockInfo(selectedRequest).isLocked
              }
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
            <div className="space-y-2 mt-4">
              <Label htmlFor="alternative-facility">
                Alternative Facility Suggestion (Optional)
              </Label>
              <Input
                id="alternative-facility"
                placeholder="Suggest a different venue (e.g. 'Classroom 102')"
                value={alternativeFacility}
                onChange={(e) => setAlternativeFacility(e.target.value)}
              />
              <p className="text-xs text-gray-500">
                If the selected facility is booked, suggest an alternative to
                help them re-book faster.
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

      {/* ── GBMO: Allow to Proceed Without Adviser Dialog ── */}
      <Dialog
        open={!!showAdviserProceedDialog}
        onOpenChange={() => {
          setShowAdviserProceedDialog(null);
          setAdviserProceedReason("");
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-orange-700 flex items-center gap-2">
              ️ Allow Event to Proceed Without Adviser
            </DialogTitle>
            <DialogDescription>
              You are about to clear{" "}
              <strong>"{showAdviserProceedDialog?.facility?.name}"</strong> to
              proceed even though no adviser has confirmed. This decision will
              be logged.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800 leading-relaxed">
              <strong>Note:</strong> Per UNC General Guidelines, a faculty
              adviser is required for student-sponsored activities to ensure
              institutional accountability and policy compliance. By allowing
              this event to proceed without one, you as GBMO are taking
              administrative responsibility for this exception.
            </div>
            <div>
              <Label className="text-sm font-medium">
                Reason for allowing to proceed{" "}
                <span className="text-red-500">*</span>
              </Label>
              <Textarea
                placeholder="e.g. Adviser is aware but unable to respond in the system. They confirmed verbally with the office. / Event is low-risk and administrative approval is sufficient..."
                value={adviserProceedReason}
                onChange={(e) => setAdviserProceedReason(e.target.value)}
                className="mt-1.5 resize-none h-28"
              />
              <p className="text-xs text-gray-400 mt-1">
                This reason will be visible to the requester and recorded in the
                system.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowAdviserProceedDialog(null);
                setAdviserProceedReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              className="bg-orange-600 hover:bg-orange-700"
              disabled={!adviserProceedReason.trim() || adviserProceedSaving}
              onClick={async () => {
                if (!showAdviserProceedDialog || !adviserProceedReason.trim())
                  return;
                setAdviserProceedSaving(true);
                try {
                  const res = await fetchWithAuth(
                    "/api/bookings?type=adviser",
                    {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        reservationId: showAdviserProceedDialog.id,
                        action: "gbmo_proceed_without_adviser",
                        proceedReason: adviserProceedReason.trim(),
                      }),
                    },
                  );
                  const d = await res.json();
                  if (d.success) {
                    toast.success(
                      "Event cleared to proceed without adviser. Requester has been notified.",
                    );
                    setShowAdviserProceedDialog(null);
                    setAdviserProceedReason("");
                    fetchBookings();
                  } else {
                    toast.error(d.error || "Failed to update");
                  }
                } catch {
                  toast.error("Network error");
                } finally {
                  setAdviserProceedSaving(false);
                }
              }}
            >
              {adviserProceedSaving
                ? "Saving..."
                : "Confirm — Allow to Proceed"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RequestDetailsDialog
        request={selectedRequest}
        isOpen={showDetailsDialog}
        onClose={setShowDetailsDialog}
      />

      {/* Heads-Up Notes Dialog (accessible on any request, including post-approval) */}
      <Dialog open={showNotesDialog} onOpenChange={setShowNotesDialog}>
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-900">
              <MessageSquare className="w-5 h-5 text-amber-600" />
              Heads-Up &amp; Reservation Notes
            </DialogTitle>
            <DialogDescription>
              {selectedRequest
                ? `${selectedRequest.facility?.name || "Reservation"} — ${selectedRequest.purpose}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {selectedRequest && (
            <div className="space-y-4 py-2">
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {notesLoading ? (
                  <p className="text-sm text-gray-500">Loading notes...</p>
                ) : reservationNotes.length === 0 ? (
                  <p className="text-sm text-gray-500">No notes posted yet.</p>
                ) : (
                  reservationNotes.map((n: any) => {
                    const highlight =
                      n.kind === "affordability"
                        ? "bg-rose-50 border-rose-300 text-rose-900"
                        : n.kind === "damage"
                          ? "bg-red-50 border-red-300 text-red-900"
                          : n.kind === "heads-up"
                            ? "bg-amber-50 border-amber-300 text-amber-950"
                            : n.kind === "reconsideration"
                              ? "bg-purple-50 border-purple-300 text-purple-900"
                              : "bg-gray-50 border-gray-200 text-gray-800";
                    return (
                      <div
                        key={n.id}
                        className={`p-3 rounded-lg border text-sm ${highlight}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-xs">
                            {n.authorName || n.authorEmail}
                            <Badge variant="outline" className="text-[10px] ml-2 uppercase">
                              {n.kind}
                            </Badge>
                          </span>
                          <span className="text-[11px] opacity-75">
                            {new Date(n.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed">{n.message}</p>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="space-y-2 border-t pt-3">
                <Label className="text-xs font-semibold">Post Heads-Up Note</Label>
                <div className="flex gap-2">
                  <select
                    value={newNoteKind}
                    onChange={(e) =>
                      setNewNoteKind(e.target.value as "heads-up" | "approver-note")
                    }
                    className="h-9 rounded-md border border-gray-300 bg-white px-2 text-xs"
                  >
                    <option value="heads-up">Heads-Up</option>
                    <option value="approver-note">Approver Note</option>
                  </select>
                  <Textarea
                    placeholder="Warn other approvers or the requester (even after approval)..."
                    value={newNoteMessage}
                    onChange={(e) => setNewNoteMessage(e.target.value)}
                    rows={2}
                    className="flex-1 text-sm"
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    className="bg-amber-600 hover:bg-amber-700 text-white"
                    disabled={postingNote || !newNoteMessage.trim()}
                    onClick={() => postReservationNote(selectedRequest.id)}
                  >
                    <Send className="w-3.5 h-3.5 mr-1.5" />
                    {postingNote ? "Posting..." : "Post Heads-Up Note"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
