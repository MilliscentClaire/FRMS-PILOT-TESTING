import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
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
  Edit3,
  HelpCircle,
} from "lucide-react";
import { toast } from "sonner";
import { PAYMENT_METHODS, formatPaymentMethodLabel } from "../lib/paymentBillingUtils";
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
  paymentMethod?: string | null;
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
    workflowStages?: Array<{
      id?: string;
      roleType?: string;
      status?: string;
      stageName?: string;
    }>;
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

interface NormalizedInvoiceItem {
  name: string;
  qty: number;
  fee: number;
  multiplier: number;
}

const parseInvoiceItems = (notes: string | null): NormalizedInvoiceItem[] => {
  if (!notes) return [];
  try {
    const parsed = JSON.parse(notes);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((it: any) => ({
      name: String(it.name || it.desc || "Item"),
      qty: Number(it.qty) || 1,
      fee: Number(it.fee ?? it.amount) || 0,
      multiplier: Number(it.multiplier) || 1,
    }));
  } catch {
    return [];
  }
};

export function PaymentManagement({ currentUser }: PaymentManagementProps) {
  const isGBMO = currentUser.role === "admin" && currentUser.subtype === "gbmo";
  const isAccountant =
    currentUser.role === "staff" &&
    ["accountant", "accounting_staff"].includes(currentUser.subtype || "");
  const isVerifier = isGBMO || isAccountant;

  // Clients are anyone who needs to pay (guests, and now students/faculty for fundraising)
  const isClient =
    currentUser.role === "guest" ||
    currentUser.role === "student" ||
    currentUser.role === "faculty";

  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Client upload state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<PaymentEntry | null>(
    null,
  );
  const [orNumber, setOrNumber] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("university_teller");
  const [amountPaid, setAmountPaid] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  // Staff verify state
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  // Client affordability heads-up state
  const [headsUpOpen, setHeadsUpOpen] = useState(false);
  const [headsUpAction, setHeadsUpAction] = useState<"reduce" | "cancel">("reduce");
  const [headsUpDropItems, setHeadsUpDropItems] = useState<string[]>([]);
  const [headsUpMessage, setHeadsUpMessage] = useState("");
  const [headsUpSaving, setHeadsUpSaving] = useState(false);

  // Accountant revise invoice state
  const [reviseOpen, setReviseOpen] = useState(false);
  const [reviseItems, setReviseItems] = useState<NormalizedInvoiceItem[]>([]);
  const [reviseNote, setReviseNote] = useState("");
  const [reviseSaving, setReviseSaving] = useState(false);

  const fetchPayments = async () => {
    try {
      const url = isClient
        ? `/api/payments?userEmail=${currentUser.email}`
        : "/api/payments";
      const res = await fetchWithAuth(url);
      if (res.ok) setPayments(await res.json());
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
          paymentMethod,
          receiptPhotoUrl: base64,
          paymentStatus: "pending_verification",
          performedBy: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success(
          "Payment proof submitted! The Chief Financial Officer will verify and cross-check with the physical cashier record shortly.",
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
    const esc = (v: unknown) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const items = parseInvoiceItems(payment.notes);
    const controlNo = esc(payment.id.slice(0, 6).toUpperCase());
    const dateStr = esc(
      new Date(payment.createdAt || Date.now()).toLocaleDateString("en-PH", {
        month: "2-digit",
        day: "2-digit",
        year: "numeric",
      }),
    );
    const rowsHtml =
      items.length > 0
        ? items
            .map((it, idx) => {
              const lineTotal = it.qty * it.fee * (it.multiplier || 1);
              return `<tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td>${esc(it.name)} (${it.qty} × ₱${it.fee.toLocaleString("en-PH", { minimumFractionDigits: 2 })} × ${it.multiplier || 1}d) — ${esc(payment.reservation?.facility?.name || "")} (${esc(payment.reservation?.purpose || "")})</td>
                <td style="text-align:right;">₱${lineTotal.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</td>
              </tr>`;
            })
            .join("")
        : `<tr>
            <td style="text-align:center;">1</td>
            <td>Rental Fees for use of ${esc(payment.reservation?.facility?.name || "University Facility")} for ${esc(payment.reservation?.purpose || "Event")}</td>
            <td style="text-align:right;">₱${payment.amountDue.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</td>
          </tr>`;

    w.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Billing for Rental Fees - ${esc(payment.reservation?.purpose)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; padding: 36px 44px; color: #111; font-size: 13px; }
    .outer { border: 1.5px solid #222; padding: 18px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1.5px solid #222; padding: 6px 8px; vertical-align: middle; }
    .hdr-title { text-align: center; font-weight: bold; }
    .hdr-title h2 { font-size: 15px; margin: 0 0 4px; }
    .hdr-title h1 { font-size: 16px; margin: 0; letter-spacing: 0.4px; }
    .tbl-hdr th { background: #e5e7eb; text-align: center; font-size: 12px; }
    .note-box { border: 1.5px solid #222; padding: 10px 12px; margin: 12px 0; font-style: italic; font-weight: bold; background: #f9fafb; }
    .sub-policy { font-size: 11px; color: #374151; line-height: 1.5; margin-bottom: 12px; padding: 8px 10px; border: 1px solid #d1d5db; background: #fff; }
    .sig td { padding: 8px; }
    @media print { body { padding: 12px; } }
  </style>
</head>
<body>
  <div class="outer">
    <table>
      <tr>
        <td style="width:92px; text-align:center; font-weight:bold; font-size:10px;">UNIVERSITY<br/>OF NUEVA<br/>CACERES</td>
        <td class="hdr-title">
          <h2>UNIVERSITY OF NUEVA CACERES</h2>
          <h1>BILLING FOR RENTAL FEES</h1>
        </td>
        <td style="width:150px; padding:0;">
          <table style="margin:0; border:none;">
            <tr><td style="border:none; border-bottom:1.5px solid #222; text-align:center; font-weight:bold;">${controlNo}</td></tr>
            <tr><td style="border:none; text-align:center; font-size:12px;"><strong>Date:</strong> ${dateStr}</td></tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="font-weight:bold;">COMPANY</td>
        <td colspan="2" style="font-weight:bold; text-transform:uppercase;">${esc(payment.reservation?.user?.name || "")} (${esc(payment.reservation?.user?.email || "")})</td>
      </tr>
    </table>

    <table class="tbl-hdr">
      <thead>
        <tr><th colspan="3" style="text-align:left;">Billing Details:</th></tr>
        <tr>
          <th style="width:45px;">#</th>
          <th>Description</th>
          <th style="width:140px;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr>
          <td colspan="2" style="text-align:right; font-weight:bold;">TOTAL AMOUNT</td>
          <td style="text-align:right; font-weight:bold;">₱${payment.amountDue.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</td>
        </tr>
      </tbody>
    </table>

    <div class="note-box">
      Note: For rental fees, kindly pay directly to Treasury for issuance of invoice.
    </div>

    <div class="sub-policy">
      <strong>Status:</strong> ${esc(payment.paymentStatus.toUpperCase())} ·
      <strong>Channel:</strong> ${esc(formatPaymentMethodLabel(payment.paymentMethod))} ·
      <strong>OR #:</strong> ${esc(payment.orNumber || "Pending")} ·
      <strong>Amount Paid:</strong> ₱${(payment.amountPaid || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })} ·
      <strong>Date Paid:</strong> ${payment.paymentDate ? esc(new Date(payment.paymentDate).toLocaleDateString("en-PH")) : "Pending"}<br/>
      <em>Full rental fee + applicable Refundable Security Deposit required upfront via University Teller / UNC Bank Account (deposit slip). Deposit is reimbursable post-event if no damages occur. Paid events canceled due to fortuitous events are eligible for rescheduling or full reimbursement.</em>
    </div>

    <table class="sig">
      <tr><td colspan="2" style="font-size:11px; color:#555;"><em>Prepared by:</em></td></tr>
      <tr>
        <td colspan="2">
          <strong>SHERYL M. BASCUÑA</strong><br/>
          <span style="font-size:12px;">Chief Financial Officer concurrent University Accountant</span><br/>
          <span style="font-size:11px; color:#4b5563;">Accounting Office Verification Representative: Raymart Tejero Santiago (Assistant to the CFO)</span>
        </td>
      </tr>
      <tr><td style="width:65%; height:28px;"><em>Received by:</em></td><td><em>Date:</em></td></tr>
    </table>
  </div>
  <p style="margin-top:14px; color:#666; font-size:11px;">Generated by F.R.M.S. System on ${new Date().toLocaleString()}</p>
  <script>window.print();</script>
</body>
</html>`);
    w.document.close();
  };

  const handleSubmitHeadsUp = async () => {
    if (!selectedPayment) return;
    setHeadsUpSaving(true);
    try {
      const res = await fetchWithAuth("/api/payments/heads-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentId: selectedPayment.id,
          action: headsUpAction,
          dropItems: headsUpAction === "reduce" ? headsUpDropItems : undefined,
          message: headsUpMessage.trim(),
          userEmail: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success(
          headsUpAction === "cancel"
            ? "Reservation cancelled due to budget constraints."
            : "Heads-up sent to the Chief Financial Officer! They can revise your invoice.",
        );
        setHeadsUpOpen(false);
        setHeadsUpDropItems([]);
        setHeadsUpMessage("");
        fetchPayments();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to send heads-up");
      }
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setHeadsUpSaving(false);
    }
  };

  const handleReviseInvoice = async () => {
    if (!selectedPayment) return;
    const valid = reviseItems.filter((i) => i.name.trim() && i.fee >= 0);
    if (valid.length === 0) {
      toast.error("Please include at least one valid line item.");
      return;
    }
    setReviseSaving(true);
    try {
      const res = await fetchWithAuth("/api/payments/invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: selectedPayment.reservationId,
          items: valid.map((i) => ({
            name: i.name.trim(),
            qty: i.qty || 1,
            fee: i.fee || 0,
            multiplier: i.multiplier || 1,
          })),
          note: reviseNote.trim(),
          userEmail: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success("Invoice revised and client notified!");
        setReviseOpen(false);
        setReviseNote("");
        fetchPayments();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to revise invoice");
      }
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setReviseSaving(false);
    }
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

      {/* Payment List */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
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

                  {/* Itemized Fee Breakdown (if auto-generated from resource fees) */}
                  {p.notes && (() => {
                    const items = parseInvoiceItems(p.notes);
                    if (items.length === 0) return null;
                    return (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm">
                        <p className="font-semibold text-emerald-800 text-xs mb-2">📋 Itemized Breakdown</p>
                        <div className="space-y-1">
                          {items.map((item, i) => {
                            const lineTotal = item.qty * item.fee * (item.multiplier || 1);
                            return (
                              <div key={i} className="flex justify-between gap-2 text-emerald-700">
                                <span>
                                  {item.name}{" "}
                                  <span className="text-xs text-emerald-600">
                                    ({item.qty} × ₱{item.fee.toLocaleString("en-PH", { minimumFractionDigits: 2 })} × {item.multiplier || 1})
                                  </span>
                                </span>
                                <span className="font-medium shrink-0">
                                  ₱{lineTotal.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex justify-between mt-2 pt-2 border-t border-emerald-300 font-bold text-emerald-900 text-xs">
                          <span>Total</span>
                          <span>
                            ₱
                            {items
                              .reduce((s, i) => s + i.qty * i.fee * (i.multiplier || 1), 0)
                              .toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                          </span>
                        </div>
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
                  {(() => {
                    const isReservationTerminal = ["cancelled", "rejected", "expired"].includes(
                      p.reservation?.status || "",
                    );
                    const receiptStage = (p.reservation?.workflowStages || []).find(
                      (s) => s.roleType === "client-receipt-submission",
                    );
                    const awaitingAccountantInvoice = Boolean(
                      receiptStage && receiptStage.status === "waiting",
                    );
                    return (
                  <div className="flex gap-2 flex-wrap pt-1 items-center">
                    {isReservationTerminal && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 bg-gray-100 border border-gray-200 rounded-md px-3 py-1.5 capitalize">
                        Reservation Closed ({p.reservation?.status})
                      </span>
                    )}
                    {/* SRS 3.1.3–3.1.4: Client uploads proof (only once Accountant invoice stage is released) */}
                    {isClient &&
                      !isReservationTerminal &&
                      (p.paymentStatus === "unpaid" ||
                        p.paymentStatus === "rejected") && (
                        <>
                          {awaitingAccountantInvoice && p.paymentStatus === "unpaid" ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-1.5">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              Awaiting Accountant Invoice Finalization
                            </span>
                          ) : (
                            <Button
                              size="sm"
                              className="bg-[#C41E3A] hover:bg-[#A01830]"
                              onClick={() => {
                                setSelectedPayment(p);
                                setOrNumber(p.orNumber || "");
                                setPaymentMethod(p.paymentMethod || "university_teller");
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
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-amber-400 text-amber-800 hover:bg-amber-50"
                            onClick={() => {
                              setSelectedPayment(p);
                              setHeadsUpAction("reduce");
                              setHeadsUpDropItems([]);
                              setHeadsUpMessage("");
                              setHeadsUpOpen(true);
                            }}
                          >
                            <HelpCircle className="w-4 h-4 mr-2" />
                            Can&apos;t afford this amount? (Heads-Up)
                          </Button>
                        </>
                      )}
                    {/* Accountant: Revise Invoice on non-verified invoices */}
                    {isAccountant &&
                      !isReservationTerminal &&
                      p.paymentStatus !== "verified" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-indigo-400 text-indigo-800 hover:bg-indigo-50"
                          onClick={() => {
                            setSelectedPayment(p);
                            const parsed = parseInvoiceItems(p.notes);
                            setReviseItems(
                              parsed.length > 0
                                ? parsed
                                : [
                                    {
                                      name: p.reservation?.facility?.name
                                        ? `${p.reservation.facility.name} Rental`
                                        : "Facility Rental Fee",
                                      qty: 1,
                                      fee: p.amountDue || 0,
                                      multiplier: 1,
                                    },
                                  ],
                            );
                            setReviseNote("");
                            setReviseOpen(true);
                          }}
                        >
                          <Edit3 className="w-4 h-4 mr-2" />
                          Revise Invoice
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
                      !isReservationTerminal &&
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
                    );
                  })()}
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
                <Label>Payment Channel *</Label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full h-10 px-3 mt-1 rounded-md border border-input bg-background text-sm"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-500 mt-1">
                  Pay over-the-counter via University Teller or deposit into the official UNC Bank Account and upload the OR / deposit slip.
                </p>
              </div>
              <div>
                <Label>Official Receipt (OR) / Deposit Slip Number *</Label>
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
          {selectedPayment && (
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
                  <span className="text-gray-500">Amount Due:</span>
                  <span className="font-semibold">
                    ₱
                    {selectedPayment.amountDue.toLocaleString("en-PH", {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Payment Channel:</span>
                  <span className="font-medium">
                    {formatPaymentMethodLabel(selectedPayment.paymentMethod)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">OR Number:</span>
                  <span className="font-semibold text-blue-700">
                    {selectedPayment.orNumber || "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Date of Payment:</span>
                  <span className="font-semibold text-blue-700">
                    {selectedPayment.paymentDate
                      ? new Date(selectedPayment.paymentDate).toLocaleDateString("en-PH")
                      : "—"}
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
          )}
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

      {/* Client Affordability Heads-Up Dialog */}
      <Dialog open={headsUpOpen} onOpenChange={setHeadsUpOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="text-amber-800 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-amber-600" />
              Can&apos;t Afford This Amount? (Heads-Up)
            </DialogTitle>
            <DialogDescription>
              Let the Chief Financial Officer know if you need a cost reduction or want to cancel due to budget constraints.
            </DialogDescription>
          </DialogHeader>
          {selectedPayment && (
            <div className="space-y-4 py-2">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm flex justify-between items-center">
                <span className="text-amber-900 font-medium">
                  {selectedPayment.reservation?.facility?.name}
                </span>
                <span className="font-bold text-amber-900">
                  ₱{selectedPayment.amountDue.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setHeadsUpAction("reduce")}
                  className={`p-3 rounded-lg border text-left text-sm transition ${
                    headsUpAction === "reduce"
                      ? "border-amber-500 bg-amber-50 ring-1 ring-amber-400"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <p className="font-semibold text-gray-900">Request Cost Reduction</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Drop optional items or ask the Chief Financial Officer to revise the invoice.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setHeadsUpAction("cancel")}
                  className={`p-3 rounded-lg border text-left text-sm transition ${
                    headsUpAction === "cancel"
                      ? "border-red-500 bg-red-50 ring-1 ring-red-400"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <p className="font-semibold text-red-800">Cancel Reservation</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Withdraw this reservation due to budget constraints.
                  </p>
                </button>
              </div>

              {headsUpAction === "reduce" && (() => {
                const items = parseInvoiceItems(selectedPayment.notes);
                if (items.length === 0) return null;
                return (
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold">
                      Select optional items to drop (optional):
                    </Label>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto border rounded-lg p-2.5 bg-gray-50">
                      {items.map((item, idx) => {
                        const checked = headsUpDropItems.includes(item.name);
                        const lineTotal = item.qty * item.fee * (item.multiplier || 1);
                        return (
                          <label
                            key={idx}
                            className="flex items-center justify-between gap-2 text-xs cursor-pointer py-1 px-1.5 rounded hover:bg-white"
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setHeadsUpDropItems([...headsUpDropItems, item.name]);
                                  } else {
                                    setHeadsUpDropItems(
                                      headsUpDropItems.filter((n) => n !== item.name),
                                    );
                                  }
                                }}
                              />
                              <span>
                                {item.name} ({item.qty} × ₱{item.fee.toFixed(2)} × {item.multiplier})
                              </span>
                            </span>
                            <span className="font-medium text-gray-700">
                              ₱{lineTotal.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  {headsUpAction === "cancel"
                    ? "Reason / Budget Notes (Optional)"
                    : "Message to Chief Financial Officer (Optional)"}
                </Label>
                <Textarea
                  placeholder={
                    headsUpAction === "cancel"
                      ? "e.g. Budget was not approved for this event..."
                      : "e.g. Can we remove the extra sound system or adjust to 1 day?"
                  }
                  value={headsUpMessage}
                  onChange={(e) => setHeadsUpMessage(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setHeadsUpOpen(false)}>
              Close
            </Button>
            <Button
              disabled={headsUpSaving}
              className={
                headsUpAction === "cancel"
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-amber-600 hover:bg-amber-700"
              }
              onClick={handleSubmitHeadsUp}
            >
              {headsUpSaving
                ? "Sending..."
                : headsUpAction === "cancel"
                  ? "Confirm Cancellation"
                  : "Send Cost Reduction Heads-Up"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Accountant Revise Invoice Dialog */}
      <Dialog open={reviseOpen} onOpenChange={setReviseOpen}>
        <DialogContent className="sm:max-w-[640px]">
          <DialogHeader>
            <DialogTitle className="text-indigo-900 flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-indigo-600" />
              Revise Invoice
            </DialogTitle>
            <DialogDescription>
              Edit line items (Qty × Rate × Days/Multiplier) and notify the client.
            </DialogDescription>
          </DialogHeader>
          {selectedPayment && (
            <div className="space-y-3 py-2 max-h-[65vh] overflow-y-auto px-1">
              <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[11px] font-medium text-indigo-700 px-1">
                <span className="col-span-4">Item Name</span>
                <span className="col-span-2">Qty</span>
                <span className="col-span-2">Fee (₱)</span>
                <span className="col-span-2">Days/Mult</span>
                <span className="col-span-2 text-right">Subtotal</span>
              </div>
              {reviseItems.map((item, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <Input
                    value={item.name}
                    onChange={(e) => {
                      const next = [...reviseItems];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setReviseItems(next);
                    }}
                    placeholder="Item Name"
                    className="sm:col-span-4"
                  />
                  <Input
                    type="number"
                    min="1"
                    value={item.qty}
                    onChange={(e) => {
                      const next = [...reviseItems];
                      next[idx] = { ...next[idx], qty: parseInt(e.target.value) || 1 };
                      setReviseItems(next);
                    }}
                    placeholder="Qty"
                    className="sm:col-span-2"
                  />
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.fee}
                    onChange={(e) => {
                      const next = [...reviseItems];
                      next[idx] = { ...next[idx], fee: parseFloat(e.target.value) || 0 };
                      setReviseItems(next);
                    }}
                    placeholder="Fee"
                    className="sm:col-span-2"
                  />
                  <Input
                    type="number"
                    min="1"
                    value={item.multiplier}
                    onChange={(e) => {
                      const next = [...reviseItems];
                      next[idx] = { ...next[idx], multiplier: parseInt(e.target.value) || 1 };
                      setReviseItems(next);
                    }}
                    placeholder="Mult"
                    className="sm:col-span-2"
                  />
                  <div className="sm:col-span-2 flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-indigo-900 truncate">
                      ₱{((item.qty || 1) * (item.fee || 0) * (item.multiplier || 1)).toFixed(2)}
                    </span>
                    <Button
                      variant="destructive"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={() =>
                        setReviseItems(reviseItems.filter((_, i) => i !== idx))
                      }
                    >
                      <XCircle className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setReviseItems([
                      ...reviseItems,
                      { name: "", qty: 1, fee: 0, multiplier: 1 },
                    ])
                  }
                >
                  + Add Line Item
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-indigo-300 text-indigo-800 hover:bg-indigo-100"
                  onClick={() =>
                    setReviseItems([
                      ...reviseItems,
                      {
                        name: "Refundable Security Deposit (Damage Bond — Reimbursable)",
                        qty: 1,
                        fee: 20000,
                        multiplier: 1,
                      },
                    ])
                  }
                >
                  + Refundable Security Deposit
                </Button>
              </div>
              <div className="text-right font-bold text-indigo-900 border-t pt-2">
                New Total Due: ₱
                {reviseItems
                  .reduce((s, i) => s + (i.qty || 1) * (i.fee || 0) * (i.multiplier || 1), 0)
                  .toLocaleString("en-PH", { minimumFractionDigits: 2 })}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Revision Note to Client (Optional)</Label>
                <Textarea
                  placeholder="e.g. Removed optional sound system as requested..."
                  value={reviseNote}
                  onChange={(e) => setReviseNote(e.target.value)}
                  rows={2}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviseOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={reviseSaving}
              className="bg-indigo-600 hover:bg-indigo-700"
              onClick={handleReviseInvoice}
            >
              {reviseSaving ? "Saving..." : "Save Revised Invoice"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
