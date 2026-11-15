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
} from "lucide-react";
import { toast } from "sonner";
import { ProgressTracker } from "./ProgressTracker";
import { RequestDetailsDialog } from "./RequestDetailsDialog";
import {
  buildInitialInvoiceItems,
  calculateInvoiceTotal,
  evaluateCrossReferenceMatch,
  parsePaymentMetadata,
  type InvoiceLineItem,
} from "../lib/paymentBillingUtils";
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
  const [approvalComments, setApprovalComments] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [alternativeFacility, setAlternativeFacility] = useState("");
  // GBMO Adviser Proceed decision
  const [showAdviserProceedDialog, setShowAdviserProceedDialog] = useState<
    any | null
  >(null);
  const [adviserProceedReason, setAdviserProceedReason] = useState("");
  const [adviserProceedSaving, setAdviserProceedSaving] = useState(false);
  // Accountant manual billing & OR state keyed by reservation ID (shared between tab inline form & dialog)
  const [draftBillingByRequest, setDraftBillingByRequest] = useState<
    Record<string, { orNumber: string; items: InvoiceLineItem[]; notes: string }>
  >({});
  const [showMismatchDialog, setShowMismatchDialog] = useState(false);
  const [mismatchReason, setMismatchReason] = useState("");
  const [mismatchSaving, setMismatchSaving] = useState(false);

  const buildDefaultBillingDraft = (request: any) => {
    const existingPayment = request?.payments?.[0];
    if (existingPayment) {
      const meta = parsePaymentMetadata(existingPayment);
      return {
        orNumber: meta.invoiceOrNumber || existingPayment.orNumber || "",
        items:
          meta.items.length > 0
            ? meta.items
            : buildInitialInvoiceItems(request),
        notes: meta.accountantNotes || "",
      };
    }
    return {
      orNumber: "",
      items: buildInitialInvoiceItems(request),
      notes: "",
    };
  };

  const getDraftBilling = (request: any) => {
    if (!request?.id) return { orNumber: "", items: [], notes: "" };
    return draftBillingByRequest[request.id] || buildDefaultBillingDraft(request);
  };

  const updateDraftBilling = (
    request: any,
    updater: (prev: { orNumber: string; items: InvoiceLineItem[]; notes: string }) => {
      orNumber: string;
      items: InvoiceLineItem[];
      notes: string;
    },
  ) => {
    setDraftBillingByRequest((prev) => {
      const current = prev[request.id] || buildDefaultBillingDraft(request);
      return { ...prev, [request.id]: updater(current) };
    });
  };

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
    currentUser.role === "staff" && currentUser.subtype === "accountant";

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
  });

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

  const handleApprove = (request: any) => {
    setSelectedRequest(request);
    setApprovalComments("");
    if (isAccountantStaff && !draftBillingByRequest[request.id]) {
      setDraftBillingByRequest((prev) => ({
        ...prev,
        [request.id]: buildDefaultBillingDraft(request),
      }));
    }
    setShowApproveDialog(true);
  };

  const handleReject = (request: any) => {
    setSelectedRequest(request);
    setRejectionReason("");
    setShowRejectDialog(true);
  };

  const handleFlagMismatch = (request: any) => {
    setSelectedRequest(request);
    setMismatchReason("");
    setShowMismatchDialog(true);
  };

  const confirmMismatch = async () => {
    const payment = selectedRequest?.payments?.[0];
    if (!payment || !mismatchReason.trim()) {
      toast.error("Please enter the reason why the proof of payment did not match.");
      return;
    }
    setMismatchSaving(true);
    try {
      const res = await fetchWithAuth("/api/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: payment.id,
          action: "rejected",
          rejectionReason: mismatchReason.trim(),
          verifiedBy: currentUser.name,
          performedBy: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success("Client notified to resubmit corrected proof of payment.");
        setShowMismatchDialog(false);
        setSelectedRequest(null);
        fetchBookings();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to flag mismatch");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setMismatchSaving(false);
    }
  };

  const confirmApprove = async () => {
    if (!selectedRequest) return;
    const stage = getMyStage(selectedRequest);
    if (!stage) return;

    const billingDraft = getDraftBilling(selectedRequest);
    const invoiceTotal = calculateInvoiceTotal(billingDraft.items);

    // Accountant initial billing stage: must enter OR Number and pricing before approving
    if (isAccountantStaff && stage.roleType === "accountant") {
      if (!billingDraft.orNumber.trim()) {
        toast.error("Please enter the Official Receipt (OR) Number before approving.");
        return;
      }
      const hasAnyPrice = billingDraft.items.some((item) => (Number(item.unitPrice) || 0) > 0);
      if (!hasAnyPrice || invoiceTotal <= 0) {
        toast.error("Please input pricing (greater than ₱0.00) for at least one equipment or venue item.");
        return;
      }
    }

    try {
      // Stage 4: Accountant creates/saves the official invoice & itemized equipment pricing
      if (isAccountantStaff && stage.roleType === "accountant") {
        const payRes = await fetchWithAuth("/api/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reservationId: selectedRequest.id,
            amountDue: invoiceTotal,
            orNumber: billingDraft.orNumber.trim(),
            items: billingDraft.items,
            issuedBy: currentUser.name,
            accountantNotes: billingDraft.notes || approvalComments,
            skipNotification: true,
          }),
        });
        if (!payRes.ok) {
          const payErr = await payRes.json().catch(() => ({}));
          toast.error(payErr.error || "Failed to save billing details.");
          return;
        }
      }

      const stageComments =
        isAccountantStaff && stage.roleType === "accountant"
          ? `Billing finalized (OR#: ${billingDraft.orNumber.trim()}, Total Due: ₱${invoiceTotal.toFixed(2)}). ${billingDraft.notes || approvalComments}`.trim()
          : isAccountantStaff && stage.roleType === "accountant-revalidation"
            ? `Proof of payment cross-referenced against OR#: ${parsePaymentMetadata(selectedRequest.payments?.[0]).invoiceOrNumber || selectedRequest.payments?.[0]?.orNumber || "N/A"} and verified. ${approvalComments}`.trim()
            : approvalComments;

      const response = await fetchWithAuth("/api/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stageId: stage.id,
          action: "approve",
          comments: stageComments,
          userEmail: currentUser.email,
        }),
      });

      if (response.ok) {
        toast.success(
          isAccountantStaff && stage.roleType === "accountant"
            ? "Billing saved and approved! Client has been notified to pay and submit proof of payment."
            : isAccountantStaff && stage.roleType === "accountant-revalidation"
              ? "Proof of payment verified! Request forwarded to VPAA for final approval."
              : "Request approved!",
        );
        setDraftBillingByRequest((prev) => {
          const next = { ...prev };
          delete next[selectedRequest.id];
          return next;
        });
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
        return "Faculty / Department Approval";
      case "venue-coordinator":
        return "Venue Coordinator Approval";
      case "vp-admin":
        return "VP for Administration & Auxiliary Services (Final Approver)";
      case "final-admin":
        return "GBMO Superintendent Initial Clearance";
      case "accountant":
        return "Accountant / CFO — Input OR Number & Equipment Pricing";
      case "accountant-revalidation":
        return "Accountant Re-Validation — Cross-Reference Proof vs Invoice";
      case "client-receipt-submission":
        return "Client Proof of Payment Submission";
      case "final-admin-final":
        return "Final Approval (After Payment)";
      default:
        return roleType;
    }
  };

  const renderAccountantBillingForm = (request: any) => {
    if (!request) return null;
    const draft = getDraftBilling(request);
    const totalDue = calculateInvoiceTotal(draft.items);

    return (
      <div className="space-y-3 p-3.5 bg-blue-50 border border-blue-200 rounded-lg">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div>
            <p className="text-sm font-semibold text-blue-900">
              Accountant Billing, OR Number &amp; Equipment Pricing
            </p>
            <p className="text-xs text-blue-700 mt-0.5">
              Requested equipment is pre-loaded with its quantity multiplier. Enter the OR Number and unit price per item, then click Approve.
            </p>
          </div>
          <Badge className="bg-blue-700 text-white shrink-0">
            Total Due: ₱{totalDue.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
          </Badge>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-blue-900">
            Official Receipt (OR) / Invoice Reference Number <span className="text-red-600">*</span>
          </Label>
          <Input
            placeholder="e.g. OR-2026-00123"
            value={draft.orNumber}
            onChange={(e) =>
              updateDraftBilling(request, (prev) => ({
                ...prev,
                orNumber: e.target.value,
              }))
            }
            className="bg-white"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold text-blue-900">
              Itemized Equipment &amp; Venue Fees
            </Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs bg-white"
              onClick={() =>
                updateDraftBilling(request, (prev) => ({
                  ...prev,
                  items: [
                    ...prev.items,
                    {
                      id: `extra-${Date.now()}`,
                      kind: "extra",
                      name: "",
                      qty: 1,
                      unitPrice: 0,
                    },
                  ],
                }))
              }
            >
              + Add Extra Fee
            </Button>
          </div>

          <div className="space-y-2">
            {draft.items.map((item, idx) => {
              const subtotal = (Number(item.unitPrice) || 0) * (Number(item.qty) || 1);
              const isEquipment = item.kind === "equipment";
              const isExtra = item.kind === "extra";
              return (
                <div
                  key={item.id || idx}
                  className="bg-white border border-blue-100 rounded-md p-2.5 flex flex-col sm:flex-row sm:items-center gap-2"
                >
                  <div className="flex-1 min-w-0">
                    {isExtra ? (
                      <Input
                        value={item.name}
                        onChange={(e) =>
                          updateDraftBilling(request, (prev) => {
                            const items = [...prev.items];
                            items[idx] = { ...items[idx], name: e.target.value };
                            return { ...prev, items };
                          })
                        }
                        placeholder="Additional fee description"
                        className="h-8 text-sm"
                      />
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-gray-900">
                          {item.name}
                        </span>
                        <Badge
                          variant="outline"
                          className="text-[10px] bg-slate-50 text-slate-700"
                        >
                          {isEquipment ? "Requested Equipment" : "Venue Fee"}
                        </Badge>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-500">₱</span>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Unit Price"
                        aria-label={`Unit price for ${item.name || "item"}`}
                        value={item.unitPrice === 0 ? "" : item.unitPrice}
                        onChange={(e) =>
                          updateDraftBilling(request, (prev) => {
                            const items = [...prev.items];
                            items[idx] = {
                              ...items[idx],
                              unitPrice: Math.max(0, parseFloat(e.target.value) || 0),
                            };
                            return { ...prev, items };
                          })
                        }
                        className="w-28 h-8 text-sm bg-white"
                      />
                    </div>

                    <div
                      className="flex items-center gap-1 px-2 h-8 rounded border bg-gray-50 text-xs font-semibold text-gray-700 shrink-0"
                      title={
                        isEquipment
                          ? "Quantity multiplier from client's request"
                          : "Multiplier (days / units)"
                      }
                    >
                      <span>×</span>
                      {isEquipment ? (
                        <span>{item.qty} requested</span>
                      ) : (
                        <Input
                          type="number"
                          min="1"
                          value={item.qty}
                          onChange={(e) =>
                            updateDraftBilling(request, (prev) => {
                              const items = [...prev.items];
                              items[idx] = {
                                ...items[idx],
                                qty: Math.max(1, parseInt(e.target.value, 10) || 1),
                              };
                              return { ...prev, items };
                            })
                          }
                          className="w-14 h-6 text-xs px-1 border-0 bg-transparent text-center font-semibold"
                        />
                      )}
                    </div>

                    <div className="w-28 text-right text-sm font-semibold text-blue-900 shrink-0">
                      = ₱{subtotal.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                    </div>

                    {isExtra && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-red-600 hover:text-red-700"
                        onClick={() =>
                          updateDraftBilling(request, (prev) => ({
                            ...prev,
                            items: prev.items.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <XCircle className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <Label className="text-xs font-medium text-blue-900">
            Billing Remarks / Payment Instructions (Optional)
          </Label>
          <Input
            placeholder="e.g. Present this OR reference at UNC Cashier window..."
            value={draft.notes}
            onChange={(e) =>
              updateDraftBilling(request, (prev) => ({
                ...prev,
                notes: e.target.value,
              }))
            }
            className="bg-white h-8 text-sm"
          />
        </div>
      </div>
    );
  };

  const RequestCard = ({ request }: { request: any }) => {
    const canApprove = isCurrentApprover(request);
    const myStage = getMyStage(request);

    const currentStageData =
      (myStage && myStage.status === "pending" ? myStage : null) ||
      request.workflowStages.find((s: any) => s.status === "pending");
    const currentStageIndex = currentStageData
      ? currentStageData.stageOrder
      : request.workflowStages.length;
    const approvedStagesCount = request.workflowStages.filter(
      (s: any) => s.status === "approved",
    ).length;

    return (
      <Card className="mb-4">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <CardTitle className="flex items-center gap-2 flex-wrap">
                <span>{request.user?.name || "Unknown"}</span>
                {getOverallStatusBadge(request.status)}
                <Badge variant="outline" className="gap-1">
                  <Layers className="w-3 h-3" />
                  {request.workflowStages.length} stages
                </Badge>
              </CardTitle>
              <div className="mt-1 text-sm text-gray-600">
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="flex items-center gap-1">
                    <Building2 className="w-3 h-3" />
                    {request.user?.department || "N/A"}
                  </span>
                  <span className="flex items-center gap-1">
                    <User className="w-3 h-3" />
                    {request.user?.role || request.activityType}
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
                    } catch (e) {}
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
              className={`mb-4 rounded-lg border p-3 text-sm ${
                request.adviserStatus === "confirmed"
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
                    className={`font-medium ${
                      request.adviserStatus === "confirmed"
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

                  {/* GBMO decision panel — only for deadline_missed */}
                  {isGBMO && request.adviserStatus === "deadline_missed" && (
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
                        {rr.resource?.name || "Equipment"} × {rr.quantityRequested || 1}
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

          {/* Accountant Initial Billing Form — Inline in Accountant Approval Tab */}
          {isAccountantStaff &&
            myStage?.roleType === "accountant" &&
            myStage?.status === "pending" &&
            (request.status === "pending" || request.status === "confirmed") &&
            renderAccountantBillingForm(request)}

          {/* Pending billing notice when no invoice has been issued yet */}
          {(isVPAdmin || isGBMO || isAccountantStaff) &&
            request.workflowStages?.some((s: any) => s.roleType === "accountant") &&
            (!request.payments || request.payments.length === 0) &&
            !(isAccountantStaff && myStage?.roleType === "accountant" && myStage?.status === "pending") && (
              <div className="mt-2 border border-amber-200 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Billing Pending: Awaiting Accountant to enter OR Number and itemized equipment pricing.
              </div>
            )}

          {/* Payment & Receipt Records (only shown once Accountant has created the invoice) */}
          {(isVPAdmin || isGBMO || isAccountantStaff) &&
            request.payments &&
            request.payments.length > 0 && (
              <div className="mt-4 border rounded-lg bg-gray-50 p-4">
                <h4 className="font-medium text-gray-800 mb-3 text-sm flex items-center gap-2">
                  <span className="bg-green-100 p-1 rounded-md">
                    <CheckCircle className="w-4 h-4 text-green-700" />
                  </span>
                  Payment &amp; Receipt Records (Cross-Reference)
                </h4>
                <div className="space-y-4">
                  {request.payments.map((payment: any, idx: number) => {
                    const meta = parsePaymentMetadata(payment);
                    const xref = evaluateCrossReferenceMatch(payment);
                    return (
                      <div
                        key={payment.id || idx}
                        className="bg-white border rounded p-3 text-sm space-y-3"
                      >
                        <div className="flex justify-between items-center border-b pb-2 flex-wrap gap-2">
                          <span className="font-semibold">
                            Invoice #{payment.id.slice(-6).toUpperCase()}
                            {xref.invoiceOrNumber ? ` · Issued OR#: ${xref.invoiceOrNumber}` : ""}
                          </span>
                          <span className="font-semibold text-gray-800">
                            Amount Due: ₱{payment.amountDue.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <p className="text-gray-600 mb-1 text-xs font-semibold uppercase tracking-wider">
                              Accountant&apos;s Issued Invoice
                            </p>
                            <p>
                              <strong>Status:</strong> {payment.paymentStatus}
                            </p>
                            <p>
                              <strong>Issued OR#:</strong> {xref.invoiceOrNumber || "—"}
                            </p>
                            {meta.items.length > 0 && (
                              <div className="mt-1.5 border rounded bg-gray-50 p-2 text-xs space-y-1">
                                {meta.items.map((item, i) => (
                                  <div key={i} className="flex justify-between gap-2">
                                    <span>
                                      {item.name} × {item.qty} (@ ₱{item.unitPrice.toFixed(2)})
                                    </span>
                                    <span className="font-medium">
                                      ₱{(item.unitPrice * item.qty).toFixed(2)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {meta.accountantNotes && (
                              <p className="text-xs text-gray-600 pt-1">
                                <strong>Notes:</strong> {meta.accountantNotes}
                              </p>
                            )}
                          </div>
                          <div className="space-y-1">
                            <p className="text-gray-600 mb-1 text-xs font-semibold uppercase tracking-wider">
                              Client Proof of Payment Submission
                            </p>
                            <p className="flex items-center gap-2 flex-wrap">
                              <span>
                                <strong>Amount Paid:</strong>{" "}
                                {payment.amountPaid
                                  ? `₱${payment.amountPaid.toLocaleString("en-PH", { minimumFractionDigits: 2 })}`
                                  : "Not paid yet"}
                              </span>
                              {payment.amountPaid > 0 && (
                                <Badge
                                  variant="outline"
                                  className={
                                    xref.amountMatches
                                      ? "bg-green-50 text-green-700 border-green-300 text-[10px]"
                                      : "bg-amber-50 text-amber-800 border-amber-300 text-[10px]"
                                  }
                                >
                                  {xref.amountMatches ? "Matches Amount Due ✓" : "Amount Differs"}
                                </Badge>
                              )}
                            </p>
                            <p className="flex items-center gap-2 flex-wrap">
                              <span>
                                <strong>Submitted OR#:</strong>{" "}
                                {payment.receiptPhotoUrl ? (payment.orNumber || "None") : "Awaiting submission"}
                              </span>
                              {payment.receiptPhotoUrl && xref.invoiceOrNumber && (
                                <Badge
                                  variant="outline"
                                  className={
                                    xref.orMatches
                                      ? "bg-green-50 text-green-700 border-green-300 text-[10px]"
                                      : "bg-amber-50 text-amber-800 border-amber-300 text-[10px]"
                                  }
                                >
                                  {xref.orMatches ? "OR Matches ✓" : "OR Mismatch"}
                                </Badge>
                              )}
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
                                  onClick={() => { const w = window.open(); if(w) w.document.write(`<img src="${payment.receiptPhotoUrl}" style="max-width:100%;" />`); }}
                                  title="Click to view full size"
                                />
                                <button
                                  className="text-xs text-blue-600 underline mt-1"
                                  onClick={() => { const w = window.open(); if(w) w.document.write(`<img src="${payment.receiptPhotoUrl}" style="max-width:100%;" />`); }}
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
                            {payment.verifiedAt ? new Date(payment.verifiedAt).toLocaleDateString() : "—"}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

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

          {/* Action Buttons - Only show to current approver */}
          {canApprove &&
            (request.status === "pending" ||
              request.status === "confirmed") && (
              <div className="flex flex-wrap gap-2 pt-2">
                <Button
                  onClick={() => handleApprove(request)}
                  className="flex-1 bg-green-600 hover:bg-green-700"
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  {isAccountantStaff && myStage?.roleType === "accountant"
                    ? "Approve Billing & Forward to Client"
                    : isAccountantStaff && myStage?.roleType === "accountant-revalidation"
                      ? "Verify Match & Forward to VPAA"
                      : "Approve"}
                </Button>
                {isAccountantStaff && myStage?.roleType === "accountant-revalidation" && (
                  <Button
                    onClick={() => handleFlagMismatch(request)}
                    variant="outline"
                    className="border-amber-400 text-amber-800 hover:bg-amber-50"
                  >
                    <AlertCircle className="w-4 h-4 mr-2" />
                    Mismatch / Resubmit Proof
                  </Button>
                )}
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
            ? "VPAA — you give the final approval after all initial offices, Accountant billing/re-validation, and client payment proof are completed"
            : isAccountantStaff
              ? "Accountant — enter OR numbers & per-equipment pricing for submitted requests, then cross-reference client proof of payment before forwarding to VPAA"
              : "GBMO — you review and approve the operational clearance stage of facility requests"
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">My Pending Queue</p>
                <p className="text-2xl font-bold text-yellow-600">
                  {pendingRequests.filter((r) => isCurrentApprover(r)).length}
                </p>
              </div>
              <AlertCircle className="w-8 h-8 text-yellow-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Approved</p>
                <p className="text-2xl font-bold text-green-600">
                  {approvedRequests.length}
                </p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Rejected</p>
                <p className="text-2xl font-bold text-red-600">
                  {rejectedRequests.length}
                </p>
              </div>
              <XCircle className="w-8 h-8 text-red-600" />
            </div>
          </CardContent>
        </Card>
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
              <RequestCard key={request.id} request={request} />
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
              <RequestCard key={request.id} request={request} />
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
              <RequestCard key={request.id} request={request} />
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
              <RequestCard key={request.id} request={request} />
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
              <RequestCard key={request.id} request={request} />
            ))
          )}
        </TabsContent>

        <TabsContent value="all" className="space-y-4">
          {filteredRequests.map((request) => (
            <RequestCard key={request.id} request={request} />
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
            {/* Accountant Initial Billing & Equipment Pricing — Stage 4 */}
            {isAccountantStaff &&
              selectedRequest &&
              getMyStage(selectedRequest)?.roleType === "accountant" &&
              renderAccountantBillingForm(selectedRequest)}

            {/* Accountant Cross-Reference Re-Validation Panel — Stage 6 */}
            {isAccountantStaff &&
              selectedRequest &&
              getMyStage(selectedRequest)?.roleType === "accountant-revalidation" &&
              (() => {
                const payment = selectedRequest?.payments?.[0];
                const meta = parsePaymentMetadata(payment);
                const xref = evaluateCrossReferenceMatch(payment);
                return (
                  <div className="space-y-3 p-3 bg-purple-50 border border-purple-200 rounded-lg">
                    <p className="text-sm font-semibold text-purple-900">
                      Cross-Reference Proof of Payment vs. Your Issued Invoice
                    </p>
                    <p className="text-xs text-purple-700">
                      Verify the client&apos;s submitted payment proof matches the OR Number and equipment pricing you personally entered before forwarding to VPAA.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="bg-white border border-purple-100 rounded p-3 text-sm space-y-1">
                        <p className="font-semibold text-gray-800 mb-1">
                          Your Issued Invoice (Initial Billing):
                        </p>
                        <p className="text-gray-700">
                          OR#: <strong>{xref.invoiceOrNumber || "—"}</strong>
                        </p>
                        <p className="text-gray-700">
                          Total Due:{" "}
                          <strong>
                            ₱{payment?.amountDue?.toLocaleString("en-PH", { minimumFractionDigits: 2 }) || "0.00"}
                          </strong>
                        </p>
                        {meta.items.length > 0 && (
                          <div className="mt-1.5 border rounded bg-gray-50 p-2 text-xs space-y-1">
                            {meta.items.map((item, idx) => (
                              <div key={idx} className="flex justify-between gap-2">
                                <span>
                                  {item.name} × {item.qty} (@ ₱{item.unitPrice.toFixed(2)})
                                </span>
                                <span className="font-medium">
                                  ₱{(item.unitPrice * item.qty).toFixed(2)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="bg-white border border-purple-100 rounded p-3 text-sm space-y-1">
                        <p className="font-semibold text-gray-800 mb-1">
                          Client&apos;s Submitted Proof of Payment:
                        </p>
                        <p className="text-gray-700 flex items-center gap-2 flex-wrap">
                          <span>
                            Submitted OR#: <strong>{payment?.orNumber || "—"}</strong>
                          </span>
                          {xref.invoiceOrNumber && payment?.receiptPhotoUrl && (
                            <Badge
                              variant="outline"
                              className={xref.orMatches ? "bg-green-50 text-green-700 border-green-300 text-[10px]" : "bg-amber-50 text-amber-800 border-amber-300 text-[10px]"}
                            >
                              {xref.orMatches ? "OR Matches ✓" : "OR Differs"}
                            </Badge>
                          )}
                        </p>
                        <p className="text-gray-700 flex items-center gap-2 flex-wrap">
                          <span>
                            Amount Paid: <strong>₱{payment?.amountPaid?.toFixed(2) || "0.00"}</strong>
                          </span>
                          {payment?.amountPaid > 0 && (
                            <Badge
                              variant="outline"
                              className={xref.amountMatches ? "bg-green-50 text-green-700 border-green-300 text-[10px]" : "bg-amber-50 text-amber-800 border-amber-300 text-[10px]"}
                            >
                              {xref.amountMatches ? "Amount Matches ✓" : "Amount Differs"}
                            </Badge>
                          )}
                        </p>
                        <p className="text-gray-700">
                          Date:{" "}
                          <strong>
                            {payment?.paymentDate
                              ? new Date(payment.paymentDate).toLocaleDateString("en-PH")
                              : "—"}
                          </strong>
                        </p>
                        {payment?.receiptPhotoUrl ? (
                          <div className="pt-1">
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
                              type="button"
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
                          </div>
                        ) : (
                          <p className="text-red-500 text-xs pt-1">
                            No receipt uploaded yet by client.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

            {/* VP Receipt Comparison Panel — Stage 7 */}
            {isVPAdmin &&
              (() => {
                const payment = selectedRequest?.payments?.[0];
                const meta = parsePaymentMetadata(payment);
                const revalidationStage = selectedRequest?.workflowStages?.find(
                  (s: any) => s.roleType === "accountant-revalidation",
                );
                const isLocked =
                  revalidationStage && revalidationStage.status !== "approved";
                return (
                  <>
                    {isLocked && (
                      <div className="p-3 bg-red-50 border border-red-300 rounded-lg text-sm text-red-800">
                        <strong>Cannot approve yet.</strong> Accountant Cross-Reference Re-Validation has not been completed. The client must submit proof of payment and the Accountant must verify it first.
                      </div>
                    )}
                    {payment && (
                      <div className="space-y-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                        <p className="text-sm font-semibold text-gray-800">
                          Full Payment Audit Trail
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="bg-white border border-gray-100 rounded p-3 text-sm space-y-1">
                            <p className="font-semibold text-gray-700 mb-1">
                              Accountant Issued Invoice &amp; Verification:
                            </p>
                            <p className="text-gray-600">
                              Issued OR#: <strong>{meta.invoiceOrNumber || payment.orNumber || "—"}</strong>
                            </p>
                            <p className="text-gray-600">
                              Client Submitted OR#: <strong>{payment.orNumber || "—"}</strong>
                            </p>
                            <p className="text-gray-600">
                              Amount Due:{" "}
                              <strong>
                                ₱{payment.amountDue?.toFixed(2) || "0.00"}
                              </strong>
                            </p>
                            <p className="text-gray-600">
                              Amount Paid:{" "}
                              <strong>
                                ₱{payment.amountPaid?.toFixed(2) || "0.00"}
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
                            ? " Accountant Confirmed Match"
                            : " Pending Accountant Re-Validation"}
                        </p>
                      </div>
                    )}
                  </>
                );
              })()}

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
                (() => {
                  const revalidationStage =
                    selectedRequest?.workflowStages?.find(
                      (s: any) => s.roleType === "accountant-revalidation",
                    );
                  return (
                    revalidationStage && revalidationStage.status !== "approved"
                  );
                })()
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

      {/* Mismatch / Request Receipt Resubmission Dialog */}
      <Dialog open={showMismatchDialog} onOpenChange={setShowMismatchDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-amber-800">
              Flag Proof of Payment Mismatch
            </DialogTitle>
            <DialogDescription>
              Send the payment proof back to the client so they can re-upload the correct Official Receipt matching your issued invoice.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label htmlFor="mismatch-reason">
              Reason / Discrepancy <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="mismatch-reason"
              placeholder="e.g. Submitted OR# or amount paid does not match cashier ledger..."
              value={mismatchReason}
              onChange={(e) => setMismatchReason(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowMismatchDialog(false)}
              disabled={mismatchSaving}
            >
              Cancel
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700"
              disabled={!mismatchReason.trim() || mismatchSaving}
              onClick={confirmMismatch}
            >
              {mismatchSaving ? "Sending..." : "Return to Client for Resubmission"}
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
    </div>
  );
}
