import { fetchWithAuth } from "../lib/apiClient";
import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Badge } from "./ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import {
  DollarSign,
  Search,
  FileText,
  CheckCircle,
  Clock,
  AlertCircle,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import type { User } from "../App";

interface PaymentRecordingProps {
  currentUser: User;
}

interface PaymentEntry {
  id: string;
  reservationId: string;
  amountDue: number;
  amountPaid: number;
  paymentStatus: string;
  paymentMethod: string | null;
  paymentDate: string | null;
  receiptNumber: string | null;
  notes: string | null;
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

interface ApprovedReservation {
  id: string;
  purpose: string;
  timeStart: string;
  status: string;
  user: { name: string; email: string; role: string };
  facility: { name: string };
}

export function PaymentRecording({ currentUser }: PaymentRecordingProps) {
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [approvedReservations, setApprovedReservations] = useState<
    ApprovedReservation[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "unpaid" | "partial" | "paid"
  >("all");

  // Payment dialog
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<PaymentEntry | null>(
    null,
  );
  const [amountPaid, setAmountPaid] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");

  // Create payment dialog
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newReservationId, setNewReservationId] = useState("");
  const [newAmountDue, setNewAmountDue] = useState("");

  const fetchPayments = async () => {
    try {
      const res = await fetchWithAuth("/api/payments");
      if (res.ok) {
        const data = await res.json();
        setPayments(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchApproved = async () => {
    try {
      const res = await fetchWithAuth("/api/bookings");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setApprovedReservations(
            data.filter((r: any) => r.status === "approved"),
          );
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    Promise.all([fetchPayments(), fetchApproved()]).finally(() =>
      setLoading(false),
    );
  }, []);

  const handleCreatePayment = async () => {
    if (!newReservationId || !newAmountDue) {
      toast.error("Select a reservation and set amount");
      return;
    }
    try {
      const res = await fetchWithAuth("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: newReservationId,
          amountDue: parseFloat(newAmountDue),
        }),
      });
      if (res.ok) {
        toast.success("Payment record created");
        setIsCreateOpen(false);
        setNewReservationId("");
        setNewAmountDue("");
        fetchPayments();
      }
    } catch (e) {
      toast.error("Failed to create payment");
    }
  };

  const handleRecordPayment = async () => {
    if (!selectedPayment || !amountPaid || !paymentMethod || !receiptNumber) {
      toast.error("Fill in all required fields");
      return;
    }
    const paid = parseFloat(amountPaid);
    if (isNaN(paid) || paid <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    const totalPaid = (selectedPayment.amountPaid || 0) + paid;
    const newStatus =
      totalPaid >= selectedPayment.amountDue ? "paid" : "partial";

    try {
      const res = await fetchWithAuth("/api/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedPayment.id,
          amountPaid: totalPaid,
          paymentMethod,
          paymentStatus: newStatus,
          receiptNumber,
          notes: paymentNotes || undefined,
        }),
      });
      if (res.ok) {
        toast.success(`Payment recorded — Receipt #${receiptNumber}`);
        setIsRecordOpen(false);
        fetchPayments();
      }
    } catch (e) {
      toast.error("Failed to record payment");
    }
  };

  const getPaymentStatusBadge = (status?: string) => {
    switch (status) {
      case "paid":
        return (
          <Badge className="bg-green-600">
            <CheckCircle className="w-3 h-3 mr-1" />
            Paid
          </Badge>
        );
      case "partial":
        return (
          <Badge className="bg-yellow-600">
            <Clock className="w-3 h-3 mr-1" />
            Partial
          </Badge>
        );
      default:
        return (
          <Badge className="bg-red-600">
            <AlertCircle className="w-3 h-3 mr-1" />
            Unpaid
          </Badge>
        );
    }
  };

  const filtered = payments.filter((p) => {
    const matchSearch =
      (p.reservation?.user?.name || "")
        .toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      (p.reservation?.facility?.name || "")
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
    const matchStatus =
      statusFilter === "all" || p.paymentStatus === statusFilter;
    return matchSearch && matchStatus;
  });

  const totalRevenue = payments.reduce((s, p) => s + (p.amountPaid || 0), 0);
  const totalDue = payments.reduce((s, p) => s + (p.amountDue || 0), 0);
  const unpaidCount = payments.filter(
    (p) => p.paymentStatus === "unpaid",
  ).length;
  const partialCount = payments.filter(
    (p) => p.paymentStatus === "partial",
  ).length;

  // Reservations that don't already have a payment record
  const reservationsWithoutPayment = approvedReservations.filter(
    (r) => !payments.some((p) => p.reservationId === r.id),
  );

  if (loading)
    return (
      <div className="text-center py-12 text-gray-500">
        Loading payment records...
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2>Payment Recording</h2>
          <p className="text-gray-600 mt-1">
            Manage payments for facility reservations
          </p>
        </div>
        <Button
          className="bg-[#C41E3A] hover:bg-[#A01830]"
          onClick={() => setIsCreateOpen(true)}
        >
          <Plus className="w-4 h-4 mr-2" /> Create Payment Record
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm">Total Collected</CardTitle>
            <DollarSign className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">₱{totalRevenue.toLocaleString()}</div>
            <p className="text-xs text-gray-600 mt-1">From all reservations</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm">Outstanding</CardTitle>
            <Clock className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">
              ₱{(totalDue - totalRevenue).toLocaleString()}
            </div>
            <p className="text-xs text-gray-600 mt-1">
              {unpaidCount + partialCount} pending
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm">Unpaid</CardTitle>
            <AlertCircle className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">{unpaidCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm">Partial</CardTitle>
            <Clock className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">{partialCount}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>Payment Records</CardTitle>
          <CardDescription>
            Track and manage payments for facility reservations
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
              <Input
                placeholder="Search by name, facility..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(v: any) => setStatusFilter(v)}
            >
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Filter" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="unpaid">Unpaid</SelectItem>
                <SelectItem value="partial">Partial</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Requester</TableHead>
                  <TableHead>Facility</TableHead>
                  <TableHead>Event Date</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center py-8 text-gray-500"
                    >
                      {payments.length === 0
                        ? "No payment records yet. Create one from approved reservations."
                        : "No matching payment records."}
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div>{p.reservation?.user?.name || "—"}</div>
                        <div className="text-xs text-gray-500">
                          {p.reservation?.user?.role}
                        </div>
                      </TableCell>
                      <TableCell>
                        {p.reservation?.facility?.name || "—"}
                      </TableCell>
                      <TableCell>
                        {p.reservation?.timeStart
                          ? new Date(
                              p.reservation.timeStart,
                            ).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })
                          : "—"}
                      </TableCell>
                      <TableCell>
                        ₱{(p.amountDue || 0).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        ₱{(p.amountPaid || 0).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        {getPaymentStatusBadge(p.paymentStatus)}
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={p.paymentStatus === "paid"}
                          onClick={() => {
                            setSelectedPayment(p);
                            setAmountPaid("");
                            setPaymentMethod("");
                            setReceiptNumber("");
                            setPaymentNotes("");
                            setIsRecordOpen(true);
                          }}
                        >
                          <DollarSign className="w-4 h-4 mr-1" />
                          {p.paymentStatus === "paid" ? "Paid" : "Record"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Record Payment Dialog */}
      <Dialog open={isRecordOpen} onOpenChange={setIsRecordOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>
              Record payment for {selectedPayment?.reservation?.user?.name}
            </DialogDescription>
          </DialogHeader>
          {selectedPayment && (
            <div className="space-y-4">
              <div className="p-4 bg-gray-50 rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Facility:</span>
                  <span className="text-sm">
                    {selectedPayment.reservation?.facility?.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Amount Due:</span>
                  <span className="text-sm">
                    ₱{selectedPayment.amountDue.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Already Paid:</span>
                  <span className="text-sm">
                    ₱{(selectedPayment.amountPaid || 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t">
                  <span className="text-sm font-medium">Balance:</span>
                  <span className="text-sm font-medium">
                    ₱
                    {(
                      selectedPayment.amountDue -
                      (selectedPayment.amountPaid || 0)
                    ).toLocaleString()}
                  </span>
                </div>
              </div>
              <div>
                <Label>Payment Amount *</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                />
              </div>
              <div>
                <Label>Payment Method *</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select method" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                    <SelectItem value="gcash">GCash</SelectItem>
                    <SelectItem value="check">Check</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Receipt Number *</Label>
                <Input
                  placeholder="RCP-2026-XXX"
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value)}
                />
              </div>
              <div>
                <Label>Notes</Label>
                <Textarea
                  placeholder="Optional notes..."
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  rows={2}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsRecordOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleRecordPayment}
              className="bg-[#C41E3A] hover:bg-[#8B1538]"
            >
              <FileText className="w-4 h-4 mr-2" />
              Record Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Payment Record Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Payment Record</DialogTitle>
            <DialogDescription>
              Create a payment record for an approved reservation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Approved Reservation *</Label>
              <Select
                value={newReservationId}
                onValueChange={setNewReservationId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a reservation" />
                </SelectTrigger>
                <SelectContent>
                  {reservationsWithoutPayment.length === 0 ? (
                    <SelectItem value="none" disabled>
                      No approved reservations without payment
                    </SelectItem>
                  ) : (
                    reservationsWithoutPayment.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.facility?.name} — {r.user?.name} (
                        {new Date(r.timeStart).toLocaleDateString()})
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Amount Due (₱) *</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={newAmountDue}
                onChange={(e) => setNewAmountDue(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleCreatePayment}
              className="bg-[#C41E3A] hover:bg-[#8B1538]"
            >
              Create Record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
