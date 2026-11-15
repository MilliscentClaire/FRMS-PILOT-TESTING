import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
import { parsePaymentMetadata, evaluateCrossReferenceMatch } from "../lib/paymentBillingUtils";
import { useState, useEffect, type ReactNode } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Badge } from "./ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./ui/dialog";
import {
  DollarSign,
  CheckCircle,
  XCircle,
  Clock,
  Upload,
  FileText,
  AlertTriangle,
  Eye,
  Search,
  Download,
  Ban,
} from "lucide-react";
import { toast } from "sonner";
import type { User } from "../App";

interface PaymentManagementProps {
  currentUser: User;
}

interface PaymentEntry {
  id: string;
  reservationId: string;
  amountDue: number;
  amountPaid: number;
  paymentStatus: string;
  orNumber: string | null;
  paymentDate?: string | null;
  receiptPhotoUrl: string | null;
  paymentDeadline: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  notes: string | null;
  createdAt: string;
  reservation: {
    id: string;
    purpose: string;
    timeStart: string;
    timeEnd: string;
    status: string;
    user: { name: string; email: string; role: string };
    facility: { name: string };
  };
}

// Status badge helper
const statusBadge = (status: string) => {
  const map: Record<string, { label: string; cls: string; icon: ReactNode }> =
    {
      unpaid: {
        label: "Unpaid",
        cls: "bg-gray-500",
        icon: <Clock className="w-3 h-3 mr-1" />,
      },
      pending_verification: {
        label: "Awaiting Verification",
        cls: "bg-yellow-600",
        icon: <Clock className="w-3 h-3 mr-1" />,
      },
      verified: {
        label: "Verified",
        cls: "bg-green-600",
        icon: <CheckCircle className="w-3 h-3 mr-1" />,
      },
      rejected: {
        label: "Rejected",
        cls: "bg-red-600",
        icon: <XCircle className="w-3 h-3 mr-1" />,
      },
      overdue: {
        label: "Overdue",
        cls: "bg-red-800",
        icon: <AlertTriangle className="w-3 h-3 mr-1" />,
      },
      cancelled: {
        label: "Cancelled by User",
        cls: "bg-slate-600",
        icon: <Ban className="w-3 h-3 mr-1" />,
      },
    };
  const s = map[status] || {
    label: status,
    cls: "bg-gray-400",
    icon: <Clock className="w-3 h-3 mr-1" />,
  };
  return (
    <Badge className={`${s.cls} text-white text-xs flex items-center w-fit`}>
      {s.icon}
      {s.label}
    </Badge>
  );
};

export function PaymentManagement({ currentUser }: PaymentManagementProps) {
  const isGBMO = currentUser.role === "admin" && currentUser.subtype === "gbmo";
  const isAccountant =
    currentUser.role === "staff" && currentUser.subtype === "accountant";
  const isVerifier = isGBMO || isAccountant;

  // Clients are anyone who needs to pay (guests, and now students/faculty for fundraising)
  const isClient =
    currentUser.role === "guest" ||
    currentUser.role === "student" ||
    currentUser.role === "faculty";

  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [pendingBillingReservations, setPendingBillingReservations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Client upload state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<PaymentEntry | null>(
    null,
  );
  const [orNumber, setOrNumber] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [amountPaid, setAmountPaid] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  // Staff verify state
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const fetchPayments = async () => {
    try {
      const url = isClient
        ? `/api/payments?userEmail=${currentUser.email}`
        : "/api/payments";
      const [payRes, bookingsRes] = await Promise.all([
        fetchWithAuth(url),
        isClient ? fetchWithAuth("/api/bookings") : Promise.resolve(null),
      ]);
      const payData: PaymentEntry[] = payRes.ok ? await payRes.json() : [];
      if (payRes.ok) setPayments(payData);

      if (isClient && bookingsRes && bookingsRes.ok) {
        const allBookings = await bookingsRes.json();
        const paymentResIds = new Set(payData.map((p) => p.reservationId));
        const awaiting = (Array.isArray(allBookings) ? allBookings : []).filter(
          (b: any) =>
            b.user?.email === currentUser.email &&
            b.status === "pending" &&
            !paymentResIds.has(b.id) &&
            b.workflowStages?.some((s: any) => s.roleType === "accountant"),
        );
        setPendingBillingReservations(awaiting);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, []);

  // SRS 3.1.3 + 3.1.4: Client submits OR number + receipt photo
  const handleSubmitProof = async () => {
    if (!orNumber.trim() || !paymentDate || !amountPaid) {
      toast.error("Please fill in OR Number, payment date, and amount paid.");
      return;
    }
    if (!receiptFile) {
      toast.error(
        "Please upload your official receipt photo before submitting.",
      );
      return;
    }
    try {
      const compressImage = (file: File): Promise<string> =>
        new Promise((resolve, reject) => {
          const img = new Image();
          const url = URL.createObjectURL(file);
          img.onload = () => {
            const maxW = 800;
            const scale = img.width > maxW ? maxW / img.width : 1;
            const canvas = document.createElement("canvas");
            canvas.width = img.width * scale;
            canvas.height = img.height * scale;
            canvas
              .getContext("2d")!
              .drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL("image/jpeg", 0.7));
          };
          img.onerror = reject;
          img.src = url;
        });

      const base64 = await compressImage(receiptFile);
      const res = await fetchWithAuth("/api/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedPayment!.id,
          orNumber: orNumber.trim(),
          amountPaid: parseFloat(amountPaid),
          paymentDate,
          receiptPhotoUrl: base64,
          paymentStatus: "pending_verification",
          performedBy: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success(
          "Payment proof submitted! The accountant will verify and cross-check with the physical cashier record shortly.",
        );
        setUploadOpen(false);
        setOrNumber("");
        setPaymentDate("");
        setAmountPaid("");
        setReceiptFile(null);
        fetchPayments();
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to submit proof");
      }
    } catch (e) {
      toast.error("Network error. Please try again.");
    }
  };

  const handlePrintInvoice = (payment: PaymentEntry) => {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`
 <html><head><title>Invoice - ${payment.reservation?.purpose}</title>
 <style>body { font-family: sans-serif; padding: 40px; } table { width: 100%; border-collapse: collapse; margin-top: 20px; } th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }</style>
 </head><body>
 <h2>Official Invoice - Facility Reservation Management System</h2>
 <p><strong>Reservation:</strong> ${payment.reservation?.purpose}</p>
 <p><strong>Facility:</strong> ${payment.reservation?.facility?.name}</p>
 <p><strong>Client:</strong> ${payment.reservation?.user?.name} (${payment.reservation?.user?.email})</p>
 <p><strong>Status:</strong> ${payment.paymentStatus.toUpperCase()}</p>
 <table>
 <tr><th>Total Amount Due</th><td>₱${payment.amountDue.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</td></tr>
 <tr><th>Amount Paid</th><td>₱${(payment.amountPaid || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</td></tr>
 <tr><th>OR Number</th><td>${payment.orNumber || "N/A"}</td></tr>
 </table>
 <p style="margin-top:40px; color:#666; font-size:12px;">Generated by FEMS System on ${new Date().toLocaleString()}</p>
 <script>window.print();</script>
 </body></html>
 `);
    w.document.close();
  };

  // SRS 3.1.5: GBMO staff verifies or rejects payment
  const handleVerify = async (action: "verified" | "rejected") => {
    if (action === "rejected" && !rejectionReason.trim()) {
      toast.error("Please provide a reason for rejection.");
      return;
    }
    try {
      const res = await fetchWithAuth("/api/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedPayment!.id,
          action,
          rejectionReason: action === "rejected" ? rejectionReason : undefined,
          verifiedBy: currentUser.name,
          performedBy: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success(
          action === "verified"
            ? "Payment verified! Reservation is now Confirmed. "
            : "Payment rejected. Client has been notified.",
        );
        setVerifyOpen(false);
        setRejectionReason("");
        fetchPayments();
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to update payment");
      }
    } catch (e) {
      toast.error("Network error");
    }
  };

  const filtered = payments.filter(
    (p) =>
      (p.reservation?.user?.name || "")
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      (p.reservation?.facility?.name || "")
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      (p.reservation?.purpose || "")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );

  const isDeadlinePassed = (deadline: string | null) =>
    deadline ? new Date(deadline) < new Date() : false;

  if (loading)
    return (
      <div className="text-center py-12 text-gray-500">
        Loading payment records...
      </div>
    );

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title={
          isVerifier
            ? "Payment Verification Dashboard"
            : "My Payment Records"
        }
        subtitle={
          isVerifier
            ? "Review and verify manual payment receipts submitted by external clients. (SRS 3.1.5)"
            : "Track your billing and submit proof of payment to confirm your reservation. (SRS 3.1.2–3.1.4)"
        }
      />

      {/* Summary Cards — GBMO/Accountant only */}
      {isVerifier && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            {
              label: "Awaiting Verification",
              val: payments.filter(
                (p) => p.paymentStatus === "pending_verification",
              ).length,
              color: "text-yellow-600",
            },
            {
              label: "Verified & Confirmed",
              val: payments.filter((p) => p.paymentStatus === "verified")
                .length,
              color: "text-green-600",
            },
            {
              label: "Rejected",
              val: payments.filter((p) => p.paymentStatus === "rejected")
                .length,
              color: "text-red-600",
            },
            {
              label: "Overdue / Unpaid",
              val: payments.filter((p) => p.paymentStatus === "unpaid").length,
              color: "text-red-800",
            },
          ].map((s) => (
            <Card key={s.label}>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-gray-500">
                  {s.label}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className={`text-2xl font-bold ${s.color}`}>{s.val}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Search */}
      {isVerifier && (
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <Input
            placeholder="Search by client, facility..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
      )}

      {/* Pending Billing Requests (Awaiting Accountant OR & Equipment Pricing) */}
      {isClient && pendingBillingReservations.length > 0 && (
        <div className="space-y-3">
          {pendingBillingReservations.map((resItem: any) => (
            <Card key={resItem.id} className="border-amber-200 bg-amber-50/50">
              <CardContent className="pt-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-800">{resItem.purpose || "—"}</p>
                    <p className="text-sm text-gray-600">
                      {resItem.facility?.name} ·{" "}
                      {resItem.timeStart
                        ? new Date(resItem.timeStart).toLocaleDateString("en-PH", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })
                        : "—"}
                    </p>
                  </div>
                  <Badge className="bg-amber-500 text-white text-xs flex items-center w-fit">
                    <Clock className="w-3 h-3 mr-1" />
                    Pending Accountant Billing
                  </Badge>
                </div>
                <p className="text-xs text-amber-900 bg-amber-100/80 border border-amber-200 rounded px-3 py-2">
                  Your reservation request has been forwarded to the Accountant. Once the Accountant inputs the OR Number and equipment pricing and approves the billing stage, your invoice will appear here so you can pay at the cashier and upload proof of payment.
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Payment List */}
      <div className="space-y-4">
        {filtered.length === 0 && (!isClient || pendingBillingReservations.length === 0) ? (
          <Card>
            <CardContent className="py-12 text-center text-gray-500">
              <DollarSign className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>
                {isClient
                  ? "No payment records found for your reservations."
                  : "No payment records found."}
              </p>
            </CardContent>
          </Card>
        ) : (
          filtered.map((p) => {
            const deadline = p.paymentDeadline
              ? new Date(p.paymentDeadline)
              : null;
            const overdue =
              deadline && deadline < new Date() && p.paymentStatus === "unpaid";
            return (
              <Card
                key={p.id}
                className={`border ${overdue ? "border-red-300 bg-red-50" : ""}`}
              >
                <CardContent className="pt-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-gray-800">
                        {p.reservation?.purpose || "—"}
                      </p>
                      <p className="text-sm text-gray-500">
                        {p.reservation?.facility?.name} ·{" "}
                        {p.reservation?.timeStart
                          ? new Date(
                              p.reservation.timeStart,
                            ).toLocaleDateString("en-PH", {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })
                          : "—"}
                      </p>
                      {isVerifier && (
                        <p className="text-xs text-gray-400 mt-0.5">
                          Client: {p.reservation?.user?.name} (
                          {p.reservation?.user?.email})
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {statusBadge(overdue ? "overdue" : p.paymentStatus)}
                      {deadline && (
                        <span
                          className={`text-xs ${overdue ? "text-red-600 font-medium" : "text-gray-400"}`}
                        >
                          Deadline:{" "}
                          {deadline.toLocaleDateString("en-PH", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Billing Summary */}
                  <div className="grid grid-cols-3 gap-4 p-3 bg-gray-50 rounded-lg text-sm">
                    <div>
                      <span className="text-gray-500 block text-xs">
                        Amount Due
                      </span>
                      <span className="font-semibold">
                        ₱
                        {p.amountDue.toLocaleString("en-PH", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-xs">
                        Amount Paid
                      </span>
                      <span className="font-semibold text-green-600">
                        ₱
                        {(p.amountPaid || 0).toLocaleString("en-PH", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-xs">
                        OR Number
                      </span>
                      <span className="font-semibold">{p.orNumber || "—"}</span>
                    </div>
                  </div>

                  {/* Itemized Fee Breakdown (Accountant Pricing + Multiplier) */}
                  {(() => {
                    const meta = parsePaymentMetadata(p);
                    if (meta.items.length === 0 && !meta.invoiceOrNumber && !meta.accountantNotes) {
                      return null;
                    }
                    return (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm space-y-2">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <p className="font-semibold text-emerald-800 text-xs">
                            Itemized Billing Breakdown (Accountant Assessment)
                          </p>
                          {meta.invoiceOrNumber && (
                            <span className="text-xs font-medium text-emerald-900">
                              Issued OR / Ref#: <strong>{meta.invoiceOrNumber}</strong>
                            </span>
                          )}
                        </div>
                        {meta.items.length > 0 && (
                          <>
                            <div className="space-y-1">
                              {meta.items.map((item, i) => (
                                <div key={item.id || i} className="flex justify-between text-emerald-800 text-xs">
                                  <span>
                                    {item.name} × {item.qty} (@ ₱{item.unitPrice.toLocaleString("en-PH", { minimumFractionDigits: 2 })})
                                  </span>
                                  <span className="font-medium">
                                    ₱{(item.unitPrice * item.qty).toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                                  </span>
                                </div>
                              ))}
                            </div>
                            <div className="flex justify-between pt-2 border-t border-emerald-300 font-bold text-emerald-900 text-xs">
                              <span>Total Amount Due</span>
                              <span>
                                ₱{p.amountDue.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          </>
                        )}
                        {meta.accountantNotes && (
                          <p className="text-xs text-emerald-800 pt-1">
                            <strong>Accountant Note:</strong> {meta.accountantNotes}
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {/* Receipt preview */}
                  {p.receiptPhotoUrl && (
                    <div className="flex items-center gap-2 p-2 bg-blue-50 border border-blue-200 rounded-lg text-sm">
                      <FileText className="w-4 h-4 text-blue-500 flex-shrink-0" />
                      <span className="text-blue-700 flex-1">
                        Receipt uploaded
                      </span>
                      <button
                        className="text-blue-600 underline text-xs hover:text-blue-800"
                        onClick={() => {
                          const newTab = window.open();
                          if (newTab)
                            newTab.document.write(
                              `<img src="${p.receiptPhotoUrl}" style="max-width: 100%; max-height: 100vh; object-fit: contain;" />`,
                            );
                        }}
                      >
                        <Eye className="w-4 h-4 inline mr-1" />
                        View
                      </button>
                    </div>
                  )}

                  {/* Verified info */}
                  {p.verifiedBy && p.paymentStatus === "verified" && (
                    <div className="text-xs text-green-700 bg-green-50 px-3 py-2 rounded-lg">
                      Verified by <strong>{p.verifiedBy}</strong> on{" "}
                      {p.verifiedAt
                        ? new Date(p.verifiedAt).toLocaleString("en-PH")
                        : "—"}
                    </div>
                  )}
                  {p.paymentStatus === "rejected" && p.rejectionReason && (
                    <div className="text-xs text-red-700 bg-red-50 px-3 py-2 rounded-lg">
                      Rejected: {p.rejectionReason}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex gap-2 flex-wrap pt-1">
                    {/* SRS 3.1.3–3.1.4: Client uploads proof */}
                    {isClient &&
                      p.reservation?.status !== "cancelled" &&
                      (p.paymentStatus === "unpaid" ||
                        p.paymentStatus === "rejected") && (
                        <Button
                          size="sm"
                          className="bg-[#C41E3A] hover:bg-[#A01830]"
                          onClick={() => {
                            setSelectedPayment(p);
                            setOrNumber(p.receiptPhotoUrl ? p.orNumber || "" : "");
                            setPaymentDate(
                              p.paymentDate ? p.paymentDate.split("T")[0] : "",
                            );
                            setAmountPaid(
                              p.amountPaid ? String(p.amountPaid) : "",
                            );
                            setReceiptFile(null);
                            setUploadOpen(true);
                          }}
                        >
                          <Upload className="w-4 h-4 mr-2" />
                          {p.paymentStatus === "rejected"
                            ? "Resubmit Proof of Payment"
                            : "Submit Proof of Payment"}
                        </Button>
                      )}
                    {/* SRS 3.1.2: Download billing invoice */}
                    {(isClient || isVerifier) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handlePrintInvoice(p)}
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Download Invoice
                      </Button>
                    )}
                    {/* SRS 3.1.5: Accountant/GBMO verify/reject */}
                    {isVerifier &&
                      p.reservation?.status !== "cancelled" &&
                      p.paymentStatus === "pending_verification" && (
                        <Button
                          size="sm"
                          className="bg-blue-600 hover:bg-blue-700"
                          onClick={() => {
                            setSelectedPayment(p);
                            setRejectionReason("");
                            setVerifyOpen(true);
                          }}
                        >
                          <Eye className="w-4 h-4 mr-2" />
                          Review Payment
                        </Button>
                      )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* SRS 3.1.3–3.1.4: Upload Proof of Payment Dialog (External Client) */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-[#C41E3A]">
              Submit Proof of Payment
            </DialogTitle>
            <DialogDescription>
              Enter your official receipt details from the university cashier.
              All fields are required.
            </DialogDescription>
          </DialogHeader>
          {selectedPayment && (
            <div className="space-y-4 py-2">
              <div className="p-3 bg-gray-50 rounded-lg text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="text-gray-500">Facility:</span>
                  <span className="font-medium">
                    {selectedPayment.reservation?.facility?.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Total Due:</span>
                  <span className="font-semibold text-[#C41E3A]">
                    ₱
                    {selectedPayment.amountDue.toLocaleString("en-PH", {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
                {selectedPayment.paymentDeadline && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Deadline:</span>
                    <span className="font-medium text-orange-600">
                      {new Date(selectedPayment.paymentDeadline).toLocaleString(
                        "en-PH",
                      )}
                    </span>
                  </div>
                )}
              </div>
              <div>
                <Label>Official Receipt (OR) Number *</Label>
                <Input
                  placeholder="e.g. OR-2026-00123"
                  value={orNumber}
                  onChange={(e) => setOrNumber(e.target.value)}
                />
              </div>
              <div>
                <Label>Date of Payment *</Label>
                <Input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                />
              </div>
              <div>
                <Label>Amount Paid (₱) *</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                />
              </div>
              {/* SRS 3.1.4: Mandatory image upload */}
              <div>
                <Label>
                  Receipt Photo *{" "}
                  <span className="text-xs text-gray-400">
                    (Required — JPG/PNG)
                  </span>
                </Label>
                <div
                  className={`mt-1 border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors ${receiptFile ? "border-green-400 bg-green-50" : "border-gray-300 hover:border-[#C41E3A]"}`}
                  onClick={() =>
                    document.getElementById("receipt-upload")?.click()
                  }
                >
                  <input
                    id="receipt-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      setReceiptFile(e.target.files?.[0] || null)
                    }
                  />
                  {receiptFile ? (
                    <div className="text-green-700 text-sm">
                      <CheckCircle className="w-5 h-5 mx-auto mb-1" />
                      {receiptFile.name}
                    </div>
                  ) : (
                    <div className="text-gray-400 text-sm">
                      <Upload className="w-5 h-5 mx-auto mb-1" />
                      Click to upload receipt photo
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            {/* SRS 3.1.4: Button only active when image is uploaded */}
            <Button
              disabled={!receiptFile}
              className="bg-[#C41E3A] hover:bg-[#A01830]"
              onClick={handleSubmitProof}
            >
              <Upload className="w-4 h-4 mr-2" />
              Submit Proof of Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SRS 3.1.5: Verify/Reject Payment Dialog (Accountant/GBMO Staff) */}
      <Dialog open={verifyOpen} onOpenChange={setVerifyOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="text-[#C41E3A]">
              Review Payment Evidence
            </DialogTitle>
            <DialogDescription>
              Verify the client's receipt against your physical records. (SRS
              3.1.5–3.1.6)
            </DialogDescription>
          </DialogHeader>
          {selectedPayment && (() => {
            const xref = evaluateCrossReferenceMatch(selectedPayment);
            return (
            <div className="space-y-4 py-2">
              <div className="p-3 bg-gray-50 rounded-lg text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="text-gray-500">Client:</span>
                  <span className="font-medium">
                    {selectedPayment.reservation?.user?.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Facility:</span>
                  <span>{selectedPayment.reservation?.facility?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Accountant Issued OR#:</span>
                  <span className="font-semibold">
                    {xref.invoiceOrNumber || "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Amount Due:</span>
                  <span className="font-semibold">
                    ₱
                    {selectedPayment.amountDue.toLocaleString("en-PH", {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Client Submitted OR#:</span>
                  <span className={`font-semibold ${xref.orMatches ? "text-green-700" : "text-blue-700"}`}>
                    {selectedPayment.orNumber || "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Amount Client Paid:</span>
                  <span className="font-semibold text-green-700">
                    ₱
                    {(selectedPayment.amountPaid || 0).toLocaleString("en-PH", {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
              </div>
              {/* Receipt Image */}
              {selectedPayment.receiptPhotoUrl && (
                <div>
                  <Label className="mb-1 block">Uploaded Receipt</Label>
                  <img
                    src={selectedPayment.receiptPhotoUrl}
                    alt="Receipt"
                    className="w-full max-h-48 object-contain border rounded-lg bg-gray-50 cursor-pointer hover:opacity-80 transition"
                    onClick={() => { const w = window.open(); if(w) w.document.write(`<img src="${selectedPayment.receiptPhotoUrl!}" style="max-width:100%;" />`); }}
                    title="Click to view full size"
                  />
                  <button
                    className="text-xs text-blue-600 underline mt-1"
                    onClick={() => { const w = window.open(); if(w) w.document.write(`<img src="${selectedPayment.receiptPhotoUrl!}" style="max-width:100%;" />`); }}
                  >
                    {" "}
                    View Full Size
                  </button>
                </div>
              )}
              {/* Rejection reason */}
              <div>
                <Label>
                  Rejection Reason{" "}
                  <span className="text-xs text-gray-400">
                    (required only if rejecting)
                  </span>
                </Label>
                <Textarea
                  placeholder="e.g. Blurry photo, wrong OR number, amount mismatch..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  rows={2}
                />
              </div>
            </div>
            );
          })()}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setVerifyOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-red-600 hover:bg-red-700"
              onClick={() => handleVerify("rejected")}
            >
              <XCircle className="w-4 h-4 mr-2" />
              Reject Payment
            </Button>
            {/* SRS 3.1.6: Verify changes reservation to Confirmed */}
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={() => handleVerify("verified")}
            >
              <CheckCircle className="w-4 h-4 mr-2" />
              Verify Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
