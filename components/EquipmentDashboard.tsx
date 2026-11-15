import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Textarea } from "./ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./ui/dialog";
import {
  Package,
  CheckCircle,
  Truck,
  RotateCcw,
  AlertTriangle,
  Search,
  ClipboardList,
  StickyNote,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import type { User } from "../App";

interface EquipmentDashboardProps {
  currentUser: User;
}

interface EquipmentReq {
  id: string;
  quantityRequested: number;
  quantityApproved: number | null;
  specialInstructions: string | null;
  status: string;
  staffNote: string | null;
  preparedBy: string | null;
  returnedAt: string | null;
  equipment: {
    id: string;
    name: string;
    category: string;
    available: number;
    quantity: number;
  };
  reservation: {
    id: string;
    status?: string;
    purpose: string;
    timeStart: string;
    timeEnd: string;
    facility: { name: string };
    user: { name: string; email: string };
  };
}

// SRS 2.1.2: Status filter options
const STATUS_OPTIONS = [
  { value: "all", label: "All Requests" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "prepared", label: "Prepared" },
  { value: "issued", label: "Issued" },
  { value: "returned_good", label: "Returned – Good" },
  { value: "returned_damaged", label: "Returned – Damaged" },
  { value: "missing", label: "Missing" },
  { value: "cancelled", label: "Cancelled by User" },
];

const statusBadge = (status: string) => {
  const map: Record<string, { label: string; cls: string }> = {
    pending: { label: "Pending", cls: "bg-yellow-500" },
    approved: { label: "Approved", cls: "bg-emerald-600" },
    prepared: { label: "Prepared", cls: "bg-blue-500" },
    issued: { label: "Issued", cls: "bg-purple-500" },
    returned_good: { label: "Returned – Good", cls: "bg-green-600" },
    returned_damaged: { label: "Returned – Damaged", cls: "bg-red-600" },
    missing: { label: "Missing", cls: "bg-rose-800" },
    rejected: { label: "Rejected", cls: "bg-gray-500" },
    expired: { label: "Expired", cls: "bg-gray-500" },
    cancelled: { label: "Cancelled by User", cls: "bg-slate-600" },
  };
  const s = map[status] || { label: status, cls: "bg-gray-400" };
  return <Badge className={`${s.cls} text-white text-xs`}>{s.label}</Badge>;
};

export function EquipmentDashboard({ currentUser }: EquipmentDashboardProps) {
  const [requests, setRequests] = useState<EquipmentReq[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Note dialog
  const [noteOpen, setNoteOpen] = useState(false);
  const [selectedReq, setSelectedReq] = useState<EquipmentReq | null>(null);
  const [noteText, setNoteText] = useState("");

  const fetchRequests = async () => {
    try {
      const res = await fetchWithAuth("/api/equipment-requests");
      if (res.ok) setRequests(await res.json());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  // SRS 2.1.1: Sorted by event start time
  const sorted = [...requests].sort(
    (a, b) =>
      new Date(a.reservation.timeStart).getTime() -
      new Date(b.reservation.timeStart).getTime(),
  );

  const filtered = sorted.filter((r) => {
    const resStatus = r.reservation?.status;
    if (resStatus === "rejected" || resStatus === "expired") return false;
    const matchStatus = statusFilter === "all" || r.status === statusFilter;
    const matchCategory =
      categoryFilter === "all" || r.equipment.category === categoryFilter;
    const matchSearch =
      r.reservation.facility.name
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      r.equipment.name.toLowerCase().includes(search.toLowerCase()) ||
      r.reservation.user.name.toLowerCase().includes(search.toLowerCase()) ||
      r.reservation.purpose.toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchCategory && matchSearch;
  });

  // SRS 2.1.1: Group by building/room
  const grouped = filtered.reduce<Record<string, EquipmentReq[]>>((acc, r) => {
    const key = r.reservation.facility.name;
    if (!acc[key]) acc[key] = [];
    acc[key].push(r);
    return acc;
  }, {});

  // Update equipment request status + SRS 2.1.6: log who prepared
  const updateStatus = async (id: string, status: string) => {
    try {
      const res = await fetchWithAuth("/api/equipment-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          status,
          preparedBy: status === "prepared" ? currentUser.name : undefined,
          performedBy: currentUser.email,
        }),
      });
      if (res.ok) {
        toast.success(
          `Status updated to "${STATUS_OPTIONS.find((s) => s.value === status)?.label}"`,
        );
        fetchRequests();
      }
    } catch (e) {
      toast.error("Failed to update status");
    }
  };

  // SRS 2.1.4: Staff attaches note to request → triggers notification to client
  const handleSaveNote = async () => {
    if (!noteText.trim()) {
      toast.error("Note cannot be empty");
      return;
    }
    try {
      const res = await fetchWithAuth("/api/equipment-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedReq!.id,
          staffNote: noteText.trim(),
          performedBy: currentUser.email,
          notifyClient: true, // server will send notification to the requester
        }),
      });
      if (res.ok) {
        toast.success("Note saved and client notified.");
        setNoteOpen(false);
        setNoteText("");
        fetchRequests();
      }
    } catch (e) {
      toast.error("Failed to save note");
    }
  };

  const handlePrintReleaseForm = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    const dateStr = new Date().toLocaleDateString("en-PH", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    let rowsHtml = "";
    Object.entries(grouped).forEach(([venue, reqs]) => {
      reqs.forEach((r) => {
        const timeStart = new Date(r.reservation.timeStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const timeEnd = new Date(r.reservation.timeEnd).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        rowsHtml += `
          <tr>
            <td><strong>${venue}</strong></td>
            <td>${r.reservation.purpose} (${r.reservation.user.name})</td>
            <td>${timeStart} - ${timeEnd}</td>
            <td>${r.equipment.name}</td>
            <td style="text-align:center;">${r.quantityRequested}</td>
            <td style="text-align:center; text-transform: capitalize;">${r.status.replace('_', ' ')}</td>
            <td>${r.preparedBy || '—'}</td>
          </tr>
        `;
      });
    });

    w.document.write(`
      <html>
        <head>
          <title>Equipment Release Form & Dispatch Log - ${dateStr}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 30px; color: #333; }
            h2 { color: #C41E3A; margin-bottom: 5px; }
            p { margin: 4px 0; font-size: 13px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 12px; }
            th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
            th { background-color: #f5f5f5; font-weight: bold; }
            .signatures { margin-top: 50px; display: flex; justify-content: space-between; }
            .sig-box { width: 45%; border-top: 1px solid #333; padding-top: 8px; text-align: center; font-size: 13px; }
          </style>
        </head>
        <body>
          <h2>FACILITY RESERVATION MANAGEMENT SYSTEM (F.R.M.S.)</h2>
          <p><strong>DAILY EQUIPMENT RELEASE FORM & DISPATCH LOG</strong></p>
          <p>Date: ${dateStr} | Custodian / Staff: ${currentUser.name}</p>
          <table>
            <thead>
              <tr>
                <th>Venue</th>
                <th>Event / Requester</th>
                <th>Schedule</th>
                <th>Equipment / Resource</th>
                <th>Qty</th>
                <th>Status</th>
                <th>Prepared By</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || '<tr><td colspan="7" style="text-align:center;">No equipment scheduled for dispatch.</td></tr>'}
            </tbody>
          </table>
          <div class="signatures">
            <div class="sig-box">
              Released By (Logistics Staff / Custodian)<br/>
              <strong>${currentUser.name}</strong>
            </div>
            <div class="sig-box">
              Received & Inspected By (Event Organizer / Client)<br/>
              Signature over Printed Name
            </div>
          </div>
          <script>window.print();</script>
        </body>
      </html>
    `);
    w.document.close();
  };


  if (loading)
    return (
      <div className="text-center py-12 text-gray-500">
        Loading equipment requests...
      </div>
    );

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Daily Equipment Dashboard"
        subtitle="SRS 2.1.1 — All approved equipment requests grouped by venue, sorted by event start time."
      />

      {/* Summary counts */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {STATUS_OPTIONS.slice(1).map((s) => (
          <Card
            key={s.value}
            className={`cursor-pointer transition-all ${statusFilter === s.value ? "ring-2 ring-[#C41E3A]" : ""}`}
            onClick={() => setStatusFilter(s.value)}
          >
            <CardContent className="pt-3 pb-3 text-center">
              <div className="text-2xl font-bold text-gray-800">
                {requests.filter((r) => r.status === s.value).length}
              </div>
              <div className="text-xs text-gray-500 mt-0.5">{s.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <Input
            placeholder="Search venue, equipment, requester..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All Categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            <SelectItem value="physical">Physical Resources</SelectItem>
            <SelectItem value="quantity">Quantity Equipment</SelectItem>
            <SelectItem value="ict">ICT Equipment</SelectItem>
            <SelectItem value="audio_visual">Audio-Visual</SelectItem>
            <SelectItem value="furniture">Furniture</SelectItem>
            <SelectItem value="sports">Sports</SelectItem>
            <SelectItem value="technical">Technical</SelectItem>
            <SelectItem value="electrical">Electrical</SelectItem>
            <SelectItem value="other">Other</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Release Form notice */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-5 h-5 flex-shrink-0" />
          <span>
            This view serves as the <strong>Daily Equipment Release Form</strong>{" "}
            (SRS 2.1.1). Use "Prepared" → "Issued" → "Returned" workflow to track
            each item.
          </span>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="bg-white hover:bg-blue-100 text-blue-900 border-blue-300 flex-shrink-0 shadow-sm"
          onClick={handlePrintReleaseForm}
        >
          <Printer className="w-4 h-4 mr-1.5" /> Print Release Form
        </Button>
      </div>

      {/* Grouped by Venue */}
      {Object.keys(grouped).length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            <Package className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p>No equipment requests match the current filter.</p>
          </CardContent>
        </Card>
      ) : (
        Object.entries(grouped).map(([venue, reqs]) => (
          <div key={venue} className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-gray-200" />
              <span className="text-sm font-semibold text-[#C41E3A] bg-red-50 px-3 py-1 rounded-full border border-red-200">
                {venue}
              </span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>

            <div className="border rounded-xl overflow-hidden shadow-sm bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-left">
                      <th className="font-semibold text-gray-600 py-3 pl-4 pr-2">
                        Equipment
                      </th>
                      <th className="font-semibold text-gray-600 py-3 px-2">
                        Event & Requester
                      </th>
                      <th className="font-semibold text-gray-600 py-3 px-2">
                        Time
                      </th>
                      <th className="font-semibold text-gray-600 py-3 px-2">
                        Qty
                      </th>
                      <th className="font-semibold text-gray-600 py-3 px-2">
                        Status
                      </th>
                      <th className="font-semibold text-gray-600 py-3 px-2">
                        Notes
                      </th>
                      <th className="font-semibold text-gray-600 py-3 pl-2 pr-4 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {reqs.map((r) => (
                      <tr
                        key={r.id}
                        className="hover:bg-gray-50 transition-colors"
                      >
                        <td className="py-3 pl-4 pr-2 align-top">
                          <div className="font-medium text-gray-800">
                            {r.equipment.name}
                          </div>
                          <Badge variant="outline" className="text-[10px] mt-1">
                            {r.equipment.category}
                          </Badge>
                        </td>
                        <td className="py-3 px-2 align-top">
                          <div className="font-semibold text-gray-800">
                            {r.reservation.purpose}
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5">
                            {r.reservation.user.name}
                          </div>
                        </td>
                        <td className="py-3 px-2 align-top whitespace-nowrap">
                          <div className="text-gray-700">
                            {new Date(r.reservation.timeStart).toLocaleString(
                              "en-PH",
                              { month: "short", day: "numeric" },
                            )}
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5">
                            {new Date(
                              r.reservation.timeStart,
                            ).toLocaleTimeString("en-PH", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}{" "}
                            -{" "}
                            {new Date(r.reservation.timeEnd).toLocaleTimeString(
                              "en-PH",
                              { hour: "2-digit", minute: "2-digit" },
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-2 align-top">
                          <div>
                            Req: <strong>{r.quantityRequested}</strong>
                          </div>
                          {r.quantityApproved != null &&
                            r.quantityApproved !== r.quantityRequested && (
                              <div className="text-orange-600 text-xs mt-0.5">
                                App: <strong>{r.quantityApproved}</strong>
                              </div>
                            )}
                        </td>
                        <td className="py-3 px-2 align-top">
                          {statusBadge(r.status)}
                          {r.preparedBy && (
                            <div className="text-[10px] text-gray-400 mt-1">
                              Prep: {r.preparedBy}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-2 align-top max-w-[200px]">
                          {r.specialInstructions && (
                            <div className="text-[10px] p-1 bg-amber-50 border border-amber-200 rounded text-amber-800 mb-1">
                              {r.specialInstructions}
                            </div>
                          )}
                          {r.staffNote && (
                            <div className="text-[10px] p-1 bg-blue-50 border border-blue-200 rounded text-blue-800">
                              {r.staffNote}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pl-2 pr-4 align-top text-right space-y-1">
                          <div className="flex flex-col items-end gap-1">
                            {(r.status === "pending" || r.status === "approved") &&
                              r.reservation.status !== "cancelled" && (
                                <Button
                                  size="sm"
                                  className="bg-blue-500 hover:bg-blue-600 h-7 text-xs"
                                  onClick={() => updateStatus(r.id, "prepared")}
                                >
                                  Mark Prepared
                                </Button>
                              )}
                            {r.status === "prepared" &&
                              r.reservation.status !== "cancelled" && (
                                <Button
                                  size="sm"
                                  className="bg-purple-600 hover:bg-purple-700 h-7 text-xs"
                                  onClick={() => updateStatus(r.id, "issued")}
                                >
                                  Mark Issued
                                </Button>
                              )}
                            {r.status === "issued" && (
                              <div className="flex gap-1 justify-end">
                                <Button
                                  size="sm"
                                  className="bg-green-600 hover:bg-green-700 h-7 px-2 text-xs"
                                  onClick={() =>
                                    updateStatus(r.id, "returned_good")
                                  }
                                  title="Return Good"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  className="bg-red-600 hover:bg-red-700 h-7 px-2 text-xs"
                                  onClick={() =>
                                    updateStatus(r.id, "returned_damaged")
                                  }
                                  title="Return Damaged"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => {
                                setSelectedReq(r);
                                setNoteText(r.staffNote || "");
                                setNoteOpen(true);
                              }}
                            >
                              <StickyNote className="w-3.5 h-3.5 mr-1" /> Note
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ))
      )}

      {/* Staff Note Dialog — SRS 2.1.4 */}
      <Dialog open={noteOpen} onOpenChange={setNoteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Staff Note</DialogTitle>
            <DialogDescription>
              If an item is unavailable or there's an issue, add a note here.
              The client will be automatically notified. (SRS 2.1.4)
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Label>Note for {selectedReq?.equipment.name}</Label>
            <Textarea
              className="mt-1"
              rows={3}
              placeholder="e.g. Only 3 microphones available instead of 5 due to maintenance. Please confirm if this is acceptable."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNoteOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-[#C41E3A] hover:bg-[#A01830]"
              onClick={handleSaveNote}
            >
              <StickyNote className="w-4 h-4 mr-2" />
              Save & Notify Client
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
