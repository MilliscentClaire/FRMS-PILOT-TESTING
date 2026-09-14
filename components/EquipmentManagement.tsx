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
import { Badge } from "./ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import {
  Package,
  Plus,
  Edit2,
  Save,
  X,
  AlertTriangle,
  Trash2,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import type { User } from "../App";

interface DBEquipment {
  id: string;
  name: string;
  category: string;
  quantity: number;
  available: number;
  condition: string;
  location: string | null;
  notes: string | null;
  managedBy?: string;
  minStockAlert?: number | null;
}

// Exported type used by RequestForm's equipment inventory
export interface EquipmentItem {
  id: string;
  name: string;
  category: string; // Display label
  totalQuantity: number;
  availableQuantity: number;
  icon?: string;
}

interface EquipmentManagementProps {
  currentUser: User;
  categoryFilter?: string; // If set, lock view to this category (technical staff)
}

const CATEGORIES = [
  { value: "physical", label: "Physical Resources" },
  { value: "quantity", label: "Physical (Quantity-based)" },
  { value: "ict", label: "ICT Resources" },
];

const CONDITIONS = [
  { value: "good", label: "Good", color: "bg-green-500" },
  { value: "fair", label: "Fair", color: "bg-yellow-500" },
  { value: "needs_repair", label: "Needs Repair", color: "bg-orange-500" },
  { value: "beyond_repair", label: "Beyond Repair", color: "bg-red-700" },
  { value: "out_of_service", label: "Out of Service", color: "bg-red-500" },
  { value: "missing", label: "Missing", color: "bg-gray-500" },
  { value: "untraceable", label: "Untraceable", color: "bg-gray-700" },
];

export function EquipmentManagement({
  currentUser,
  categoryFilter,
}: EquipmentManagementProps) {
  const [equipment, setEquipment] = useState<DBEquipment[]>([]);
  const [equipmentRequests, setEquipmentRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Partial<DBEquipment>>({});
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newItem, setNewItem] = useState({
    name: "",
    category: categoryFilter || "physical",
    quantity: 1,
    available: 1,
    condition: "good",
    location: "",
    notes: "",
    rentalFee: 0,
    breakdown: {
      good: 1,
      fair: 0,
      needs_repair: 0,
      damaged: 0,
      missing: 0,
    } as Record<string, number>,
  });
  const [filter, setFilter] = useState(categoryFilter || "all");
  const [searchQuery, setSearchQuery] = useState("");
  const [conditionFilter, setConditionFilter] = useState("all");
  const [locationFilter, setLocationFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<"inventory" | "availability">(
    "inventory",
  );

  // Availability Checker state
  const [availCheckerDate, setAvailCheckerDate] = useState("");
  const [availCheckerDateEnd, setAvailCheckerDateEnd] = useState("");
  const [availCheckerTimeStart, setAvailCheckerTimeStart] = useState("08:00");
  const [availCheckerTimeEnd, setAvailCheckerTimeEnd] = useState("17:00");
  const [availCheckerData, setAvailCheckerData] = useState<Record<
    string,
    number
  > | null>(null);
  const [availCheckerLoading, setAvailCheckerLoading] = useState(false);

  // Traceability states
  const [traceItem, setTraceItem] = useState<any | null>(null);
  const [traceType, setTraceType] = useState<"damaged" | "overdue" | null>(
    null,
  );
  // Per-request quantity splits: { [reqId]: { returned_good: 10, repair_needed: 5, ... } }
  const [splitQtys, setSplitQtys] = useState<
    Record<string, Record<string, number>>
  >({});

  // Role-based access
  const isICTHead =
    currentUser.role === "staff" && currentUser.subtype === "ict_head";
  const isGBMOAdmin =
    currentUser.role === "admin" && currentUser.subtype === "gbmo";
  const isTechnicalStaff =
    currentUser.role === "staff" && currentUser.subtype === "technical";
  const canAdd = currentUser.role === "admin" || isICTHead; // GBMO admin: all; ICT head: ICT items only
  const canEdit = currentUser.role === "admin" || isICTHead || isTechnicalStaff;
  const canDelete = currentUser.role === "admin" || isICTHead;

  // ICT head can only manage ICT resources
  const forcedCategory = isICTHead ? "ict" : categoryFilter || undefined;

  const fetchEquipment = async () => {
    try {
      const res = await fetchWithAuth("/api/resources");
      if (res.ok) {
        const data = await res.json();
        setEquipment(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchRequests = async () => {
    try {
      const res = await fetchWithAuth("/api/equipment-requests");
      if (res.ok) {
        const data = await res.json();
        setEquipmentRequests(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchEquipment(), fetchRequests()]).finally(() =>
      setLoading(false),
    );
  }, []);

  const fetchAvailability = async () => {
    if (!availCheckerDate || !availCheckerTimeStart || !availCheckerTimeEnd)
      return;
    setAvailCheckerLoading(true);
    try {
      const endDate = availCheckerDateEnd || availCheckerDate;
      const start = new Date(`${availCheckerDate}T${availCheckerTimeStart}:00`);
      const end = new Date(`${endDate}T${availCheckerTimeEnd}:00`);
      const res = await fetchWithAuth(
        `/api/inventory/availability?startDate=${start.toISOString()}&endDate=${end.toISOString()}`,
      );
      if (res.ok) {
        const data = await res.json();
        setAvailCheckerData(data.availability || {});
      }
    } catch (e) {
      console.error(e);
    }
    setAvailCheckerLoading(false);
  };

  const handleAdd = async () => {
    if (!newItem.name.trim()) {
      toast.error("Equipment name is required");
      return;
    }

    // Calculate total quantity from the breakdown
    const totalQty =
      (newItem.breakdown.good || 0) +
      (newItem.breakdown.fair || 0) +
      (newItem.breakdown.needs_repair || 0) +
      (newItem.breakdown.damaged || 0) +
      (newItem.breakdown.missing || 0);

    const available =
      (newItem.breakdown.good || 0) + (newItem.breakdown.fair || 0);

    if (totalQty === 0) {
      toast.error("Total quantity from breakdown must be greater than 0");
      return;
    }

    try {
      const { breakdown, ...cleanValues } = newItem as any;
      const res = await fetchWithAuth("/api/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...cleanValues, quantity: totalQty, available }),
      });
      if (res.ok) {
        toast.success(`"${newItem.name}" added to inventory`);
        setNewItem({
          name: "",
          category: "other",
          quantity: 1,
          available: 1,
          condition: "good",
          location: "",
          notes: "",
          rentalFee: 0,
          breakdown: {
            good: 1,
            fair: 0,
            needs_repair: 0,
            damaged: 0,
            missing: 0,
          },
        });
        setIsAddOpen(false);
        fetchEquipment();
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to add equipment");
      }
    } catch (e) {
      toast.error("Network error");
    }
  };

  const handleSave = async (id: string) => {
    try {
      // Compute available from breakdown if present
      const breakdown = (editValues as any).breakdown as
        Record<string, number> | undefined;
      let available = editValues.available ?? 0;
      if (breakdown) {
        available = (breakdown.good || 0) + (breakdown.fair || 0);
      }
      // Strip internal breakdown field, send clean payload
      const { breakdown: _b, ...cleanValues } = editValues as any;
      const res = await fetchWithAuth("/api/resources", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...cleanValues, available }),
      });
      if (res.ok) {
        toast.success("Equipment updated");
        setEditingId(null);
        fetchEquipment();
      }
    } catch (e) {
      toast.error("Failed to update");
    }
  };

  // Resolve a traced request: update request status + optionally update item condition
  const resolveRequest = async (
    reqId: string,
    newReqStatus: string,
    newItemCondition?: string,
  ) => {
    try {
      const res = await fetchWithAuth("/api/equipment-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reqId, status: newReqStatus }),
      });
      if (res.ok) {
        if (newItemCondition && traceItem) {
          await fetchWithAuth("/api/resources", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: traceItem.id,
              condition: newItemCondition,
            }),
          });
          fetchEquipment();
        }
        toast.success("Status updated and trace resolved.");
        fetchRequests();
      } else {
        toast.error("Failed to update status");
      }
    } catch (e) {
      toast.error("Network error");
    }
  };

  // Handle split-quantity resolution submit
  // options: array of { key: statusValue, condKey?: itemConditionValue, label: string }
  const handleSplitSubmit = async (
    reqId: string,
    total: number,
    options: { key: string; condKey?: string }[],
  ) => {
    const split = splitQtys[reqId] || {};
    const entries = options
      .map((o) => ({ ...o, qty: split[o.key] || 0 }))
      .filter((e) => e.qty > 0);
    const sum = entries.reduce((s, e) => s + e.qty, 0);

    if (sum !== total) {
      toast.error(`Quantities must add up to ${total} (currently ${sum})`);
      return;
    }

    try {
      // Determine dominant status (highest qty wins for the request status)
      const dominant = entries.sort((a, b) => b.qty - a.qty)[0];
      await fetchWithAuth("/api/equipment-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reqId, status: dominant.key }),
      });

      // Update resource item condition to worst outcome that had qty > 0
      if (traceItem) {
        const worstCond =
          entries.find((e) => e.condKey === "beyond_repair") ||
          entries.find((e) => e.condKey === "untraceable") ||
          entries.find((e) => e.condKey === "missing") ||
          entries.find((e) => e.condKey === "needs_repair");
        if (worstCond?.condKey) {
          await fetchWithAuth("/api/resources", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: traceItem.id,
              condition: worstCond.condKey,
            }),
          });
          fetchEquipment();
        }
      }

      const summary = entries
        .map((e) => `${e.qty} → ${e.key.replace(/_/g, " ")}`)
        .join(", ");
      toast.success(`Resolved: ${summary}`);
      fetchRequests();
      // Clear the split for this request
      setSplitQtys((prev) => {
        const n = { ...prev };
        delete n[reqId];
        return n;
      });
    } catch (e) {
      toast.error("Network error");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}" from inventory?`)) return;
    try {
      const res = await fetchWithAuth("/api/resources", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        toast.success(`"${name}" removed`);
        fetchEquipment();
      }
    } catch (e) {
      toast.error("Failed to delete");
    }
  };

  const getStockStatus = (item: DBEquipment) => {
    if (item.available === 0)
      return { label: "Out of Stock", color: "bg-red-500" };
    const pct = (item.available / item.quantity) * 100;
    if (pct < 25) return { label: "Critical", color: "bg-red-500" };
    if (pct < 50) return { label: "Low Stock", color: "bg-yellow-500" };
    return { label: "In Stock", color: "bg-green-500" };
  };

  const getCategoryLabel = (cat: string) =>
    CATEGORIES.find((c) => c.value === cat)?.label || cat;
  const getConditionInfo = (cond: string) =>
    CONDITIONS.find((c) => c.value === cond) || CONDITIONS[0];

  // ICT head → only ICT resources; categoryFilter prop → only that category; else filter by tab
  let filtered = forcedCategory
    ? equipment.filter((e) => e.category === forcedCategory)
    : filter === "all"
      ? equipment
      : equipment.filter((e) => e.category === filter);

  // Stats always scoped to the user's visible set (before search/condition/location filters)
  const scopedEquipment = forcedCategory
    ? equipment.filter((e) => e.category === forcedCategory)
    : equipment;

  if (conditionFilter !== "all") {
    filtered = filtered.filter((e) => e.condition === conditionFilter);
  }

  if (locationFilter !== "all") {
    filtered = filtered.filter((e) => e.location === locationFilter);
  }

  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        (e.location && e.location.toLowerCase().includes(q)),
    );
  }

  if (loading)
    return (
      <div className="text-center py-12 text-gray-500">
        Loading resource inventory...
      </div>
    );

  // Name → frontend ID map (mirrors the one in availability.ts)
  const NAME_TO_ID: Record<string, string> = {
    "Monobloc Chairs": "monoblocChairs",
    "Pavilion Table": "pavilionTable",
    "Long Table": "longTable",
    "Display Boards": "displayBoards",
    "Air Conditioner": "aircon",
    "Air Coolers": "airCooler",
    "Mako Fan": "makoFan",
    Microphones: "microphone",
    "Computer(s)": "computer",
    "Printer(s)": "printer",
    "Projection Screen": "projectionScreen",
    Aeratron: "aeratron",
    "Standby Generator": "standbyGenerator",
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-2xl text-[#C41E3A] uppercase tracking-wider">
            {isICTHead
              ? "ICT Resource Inventory"
              : isTechnicalStaff
                ? "Technical Resource Inventory"
                : "Resource Inventory Management"}
          </h2>
          <p className="text-gray-600 mt-1">
            {isICTHead
              ? "Manage ICT equipment availability. Physical resources are managed by GBMO."
              : isTechnicalStaff
                ? "Manage and update availability of resources in real-time."
                : "Track and manage resource availability for facility reservations"}
          </p>
        </div>
        {canAdd && (
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#C41E3A] hover:bg-[#A01830]">
                <Plus className="w-4 h-4 mr-2" /> Add Resource
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Resource</DialogTitle>
                <DialogDescription>
                  Add a new item to the resource inventory.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div>
                  <Label>Name *</Label>
                  <Input
                    value={newItem.name}
                    onChange={(e) =>
                      setNewItem((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="e.g. Wireless Microphone"
                  />
                </div>
                <div>
                  <Label>Category *</Label>
                  <Select
                    value={newItem.category}
                    onValueChange={(v) =>
                      setNewItem((p) => ({ ...p, category: v }))
                    }
                    disabled={isICTHead} // ICT Head can only add ICT items
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(isICTHead
                        ? CATEGORIES.filter((c) => c.value === "ict")
                        : CATEGORIES
                      ).map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {isICTHead && (
                    <p className="text-xs text-blue-600 mt-1">
                      ICT Head can only add ICT category items.
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <Label>Condition Breakdown</Label>
                    <div className="bg-white rounded-lg border border-zinc-200 p-3 mt-1">
                      <div className="grid grid-cols-5 gap-2">
                        {(
                          [
                            "good",
                            "fair",
                            "needs_repair",
                            "damaged",
                            "missing",
                          ] as const
                        ).map((key) => (
                          <div key={key}>
                            <Label className="text-[10px] capitalize text-gray-500">
                              {key.replace("_", " ")}
                            </Label>
                            <Input
                              type="number"
                              min="0"
                              value={newItem.breakdown[key] || 0}
                              onChange={(e) =>
                                setNewItem((p) => ({
                                  ...p,
                                  breakdown: {
                                    ...p.breakdown,
                                    [key]: parseInt(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="h-8 mt-1 text-center"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-between items-center mt-2">
                        <p className="text-[10px] text-gray-500 font-medium">
                          Total Qty:{" "}
                          {(newItem.breakdown.good || 0) +
                            (newItem.breakdown.fair || 0) +
                            (newItem.breakdown.needs_repair || 0) +
                            (newItem.breakdown.damaged || 0) +
                            (newItem.breakdown.missing || 0)}
                        </p>
                        <p className="text-[10px] text-green-700 font-medium">
                          Available:{" "}
                          {(newItem.breakdown.good || 0) +
                            (newItem.breakdown.fair || 0)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <div>
                  <Label>Location</Label>
                  <Input
                    value={newItem.location}
                    onChange={(e) =>
                      setNewItem((p) => ({ ...p, location: e.target.value }))
                    }
                    placeholder="e.g. AV Storage Room"
                  />
                </div>
                <div>
                  <Label>Notes</Label>
                  <Input
                    value={newItem.notes}
                    onChange={(e) =>
                      setNewItem((p) => ({ ...p, notes: e.target.value }))
                    }
                    placeholder="Optional notes"
                  />
                </div>
                <div>
                  <Label className="flex items-center gap-1">
                    Rental Fee (₱)
                    <span className="text-xs text-gray-400 font-normal">per unit · leave 0 for internal/free use</span>
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step={0.01}
                    value={newItem.rentalFee}
                    onChange={(e) =>
                      setNewItem((p) => ({ ...p, rentalFee: parseFloat(e.target.value) || 0 }))
                    }
                    placeholder="0.00"
                  />
                </div>
                <Button
                  className="w-full bg-[#C41E3A] hover:bg-[#A01830]"
                  onClick={handleAdd}
                >
                  Add to Inventory
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Page-level Tab Switcher */}
      <div className="flex gap-1 bg-zinc-100 p-1 rounded-lg border border-zinc-200 w-fit">
        <button
          onClick={() => setActiveTab("inventory")}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${
            activeTab === "inventory"
              ? "bg-white shadow-sm text-[#C41E3A]"
              : "text-zinc-500 hover:text-zinc-800"
          }`}
        >
          {" "}
          Inventory
        </button>
        <button
          onClick={() => setActiveTab("availability")}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${
            activeTab === "availability"
              ? "bg-white shadow-sm text-[#C41E3A]"
              : "text-zinc-500 hover:text-zinc-800"
          }`}
        >
          {" "}
          Availability Checker
        </button>
      </div>

      {/* ── AVAILABILITY CHECKER TAB ─────────────────────────────────────── */}
      {activeTab === "availability" && (
        <div className="space-y-4">
          {/* Date/Time Picker */}
          <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-4">
            <p className="text-sm font-semibold text-gray-700 mb-3">
              Check resource availability for a specific date/time range:
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={availCheckerDate}
                  onChange={(e) => {
                    setAvailCheckerDate(e.target.value);
                    setAvailCheckerData(null);
                  }}
                  min={new Date().toISOString().split("T")[0]}
                  className="w-full border rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C41E3A]"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1">
                  End Date <span className="text-zinc-400">(optional)</span>
                </label>
                <input
                  type="date"
                  value={availCheckerDateEnd}
                  onChange={(e) => {
                    setAvailCheckerDateEnd(e.target.value);
                    setAvailCheckerData(null);
                  }}
                  min={
                    availCheckerDate || new Date().toISOString().split("T")[0]
                  }
                  className="w-full border rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C41E3A]"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  value={availCheckerTimeStart}
                  onChange={(e) => {
                    setAvailCheckerTimeStart(e.target.value);
                    setAvailCheckerData(null);
                  }}
                  className="w-full border rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C41E3A]"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1">
                  End Time
                </label>
                <input
                  type="time"
                  value={availCheckerTimeEnd}
                  onChange={(e) => {
                    setAvailCheckerTimeEnd(e.target.value);
                    setAvailCheckerData(null);
                  }}
                  className="w-full border rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C41E3A]"
                />
              </div>
            </div>
            <button
              onClick={fetchAvailability}
              disabled={!availCheckerDate || availCheckerLoading}
              className="mt-3 px-5 py-2 bg-[#C41E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#A01830] disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {availCheckerLoading ? " Checking..." : " Check Availability"}
            </button>
          </div>

          {/* Results Table */}
          {availCheckerData !== null && (
            <div className="border rounded-xl overflow-hidden shadow-sm">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left text-xs font-semibold text-gray-600 py-3 pl-4 pr-2">
                      Resource Name
                    </th>
                    <th className="text-center text-xs font-semibold text-gray-600 py-3 px-2">
                      Total Stock
                    </th>
                    <th className="text-center text-xs font-semibold text-gray-600 py-3 px-2">
                      Reserved / In Use
                    </th>
                    <th className="text-center text-xs font-semibold text-gray-600 py-3 px-2">
                      Available
                    </th>
                    <th className="text-left text-xs font-semibold text-gray-600 py-3 px-2">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {scopedEquipment.map((item) => {
                    const fid = NAME_TO_ID[item.name] || item.name;
                    const avail =
                      availCheckerData[fid] ??
                      availCheckerData[item.name] ??
                      item.available ??
                      item.quantity;
                    const inUse = item.quantity - avail;
                    const pct =
                      item.quantity > 0 ? (avail / item.quantity) * 100 : 0;
                    const statusLabel =
                      avail === 0
                        ? "Out of Stock"
                        : pct < 25
                          ? "Critical"
                          : pct < 50
                            ? "Low Stock"
                            : "Available";
                    const statusColor =
                      avail === 0
                        ? "bg-red-100 text-red-700"
                        : pct < 25
                          ? "bg-orange-100 text-orange-700"
                          : pct < 50
                            ? "bg-yellow-100 text-yellow-700"
                            : "bg-green-100 text-green-700";
                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-gray-50 transition-colors ${avail === 0 ? "bg-red-50/40" : ""}`}
                      >
                        <td className="py-3 pl-4 pr-2">
                          <span className="text-sm font-medium text-gray-800">
                            {item.name}
                          </span>
                          <span className="ml-2 text-xs text-gray-400">
                            {item.location || ""}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <span className="font-semibold text-gray-700">
                            {item.quantity}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <span
                            className={`font-semibold ${inUse > 0 ? "text-orange-600" : "text-gray-400"}`}
                          >
                            {Math.max(0, inUse)}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <span
                            className={`font-bold text-lg ${avail === 0 ? "text-red-600" : avail < item.quantity * 0.25 ? "text-orange-600" : "text-green-700"}`}
                          >
                            {avail}
                          </span>
                        </td>
                        <td className="py-3 px-2">
                          <span
                            className={`text-xs font-semibold px-2.5 py-1 rounded-full ${statusColor}`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="px-4 py-2 bg-gray-50 border-t text-xs text-gray-400">
                Showing availability for: {availCheckerDate}
                {availCheckerDateEnd && availCheckerDateEnd !== availCheckerDate
                  ? ` → ${availCheckerDateEnd}`
                  : ""}
                , {availCheckerTimeStart} – {availCheckerTimeEnd}
              </div>
            </div>
          )}

          {!availCheckerData && (
            <div className="flex flex-col items-center justify-center py-16 text-gray-400">
              <span className="text-4xl mb-3"></span>
              <p className="text-sm">
                Select a date range and click "Check Availability" to see
                real-time resource status.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── INVENTORY TAB ────────────────────────────────────────────────── */}
      {activeTab === "inventory" && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm text-gray-600">
                  Total Items
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">
                  {scopedEquipment.length}
                </div>
                <p className="text-xs text-gray-500 mt-1">Equipment types</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm text-gray-600">
                  Total Units
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">
                  {scopedEquipment.reduce((s, e) => s + e.quantity, 0)}
                </div>
                <p className="text-xs text-gray-500 mt-1">Across all items</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm text-gray-600">
                  Low Stock
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold text-yellow-600">
                  {
                    scopedEquipment.filter(
                      (e) => e.available > 0 && e.available / e.quantity < 0.5,
                    ).length
                  }
                </div>
                <p className="text-xs text-gray-500 mt-1">Needs attention</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm text-gray-600">
                  Out of Stock
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold text-red-600">
                  {scopedEquipment.filter((e) => e.available === 0).length}
                </div>
                <p className="text-xs text-gray-500 mt-1">Unavailable</p>
              </CardContent>
            </Card>
          </div>

          {/* Technical Staff Info Banner */}
          {isTechnicalStaff && (
            <div className="flex items-start gap-3 p-4 bg-orange-50 border border-orange-200 rounded-xl">
              <span className="text-orange-500 text-xl"></span>
              <div>
                <p className="text-sm font-medium text-orange-900">
                  Technical Staff View — Technical Equipment Only
                </p>
                <p className="text-sm text-orange-700 mt-0.5">
                  You can update availability and condition of technical
                  equipment. Your changes are reflected in real-time in the
                  admin inventory. You cannot add or delete items.
                </p>
              </div>
            </div>
          )}

          {/* Filters Container */}
          <div className="bg-white p-4 rounded-xl border border-zinc-200 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
              {/* Left: Category Tabs */}
              {!categoryFilter && !isICTHead ? (
                <div className="flex gap-1.5 flex-wrap bg-zinc-100 p-1 rounded-lg border border-zinc-200">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setFilter("all")}
                    className={`h-8 text-xs ${filter === "all" ? "bg-white shadow-sm font-semibold text-[#C41E3A]" : "text-zinc-600 hover:text-zinc-950"}`}
                  >
                    All ({equipment.length})
                  </Button>
                  {CATEGORIES.map((c) => {
                    const count = equipment.filter(
                      (e) => e.category === c.value,
                    ).length;
                    if (count === 0) return null;
                    return (
                      <Button
                        key={c.value}
                        variant="ghost"
                        size="sm"
                        onClick={() => setFilter(c.value)}
                        className={`h-8 text-xs ${filter === c.value ? "bg-white shadow-sm font-semibold text-[#C41E3A]" : "text-zinc-600 hover:text-zinc-950"}`}
                      >
                        {c.label} ({count})
                      </Button>
                    );
                  })}
                </div>
              ) : (
                <div />
              )}

              {/* Right: Search bar */}
              <div className="relative w-full md:w-72 flex-shrink-0">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search resource name, location..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 bg-zinc-50 border-zinc-200 focus:bg-white text-sm"
                />
              </div>
            </div>

            {/* Row 2: Secondary Dropdown Filters */}
            <div className="flex flex-wrap gap-2 items-center pt-3 border-t border-zinc-100">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mr-2">
                Filter By:
              </span>

              {/* Condition Filter */}
              <Select
                value={conditionFilter}
                onValueChange={setConditionFilter}
              >
                <SelectTrigger className="h-8 w-40 bg-zinc-50 border-zinc-200 text-xs">
                  <SelectValue placeholder="All Conditions" />
                </SelectTrigger>
                <SelectContent className="bg-white border-zinc-200 text-xs">
                  <SelectItem value="all">All Conditions</SelectItem>
                  {CONDITIONS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Location Filter */}
              <Select value={locationFilter} onValueChange={setLocationFilter}>
                <SelectTrigger className="h-8 w-48 bg-zinc-50 border-zinc-200 text-xs">
                  <SelectValue placeholder="All Locations" />
                </SelectTrigger>
                <SelectContent className="bg-white border-zinc-200 text-xs">
                  <SelectItem value="all">All Locations</SelectItem>
                  {Array.from(
                    new Set(equipment.map((e) => e.location).filter(Boolean)),
                  ).map((loc) => (
                    <SelectItem key={loc} value={loc!}>
                      {loc}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {(conditionFilter !== "all" ||
                locationFilter !== "all" ||
                searchQuery ||
                filter !== "all") && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                  onClick={() => {
                    setConditionFilter("all");
                    setLocationFilter("all");
                    setSearchQuery("");
                    setFilter("all");
                  }}
                >
                  Reset Filters
                </Button>
              )}
            </div>
          </div>

          {/* Equipment Table */}
          <div className="border rounded-xl overflow-hidden shadow-sm">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left text-xs font-semibold text-gray-600 py-3 pl-4 pr-2">
                    Resource Name
                  </th>
                  <th className="text-left text-xs font-semibold text-gray-600 py-3 px-2">
                    Category
                  </th>
                  <th className="text-center text-xs font-semibold text-gray-600 py-3 px-2">
                    Total
                  </th>
                  <th className="text-left text-xs font-semibold text-gray-600 py-3 px-2">
                    Condition
                  </th>
                  <th className="text-center text-xs font-semibold text-gray-600 py-3 px-2 hidden md:table-cell">
                    Rental Fee
                  </th>
                  <th className="text-left text-xs font-semibold text-gray-600 py-3 px-2 hidden md:table-cell">
                    Location
                  </th>
                  {canEdit && (
                    <th className="text-right text-xs font-semibold text-gray-600 py-3 pl-2 pr-4">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canEdit ? 7 : 6}
                      className="text-center py-12 text-gray-400"
                    >
                      <Package className="w-10 h-10 mx-auto mb-2 opacity-30" />
                      <p>
                        No equipment found
                        {filter !== "all"
                          ? ` in "${getCategoryLabel(filter)}"`
                          : ""}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => {
                    const status = getStockStatus(item);
                    const condInfo = getConditionInfo(item.condition);
                    const isEditing = editingId === item.id;

                    if (isEditing) {
                      // Build initial breakdown from tracker data for reference
                      const editBreakdown = (editValues as any).breakdown as
                        Record<string, number> | undefined;
                      const bd = editBreakdown || {
                        good: item.available,
                        fair: 0,
                        needs_repair: 0,
                        damaged: 0,
                        missing: 0,
                      };
                      const totalQty = editValues.quantity ?? item.quantity;
                      const autoAvailable = (bd.good || 0) + (bd.fair || 0);

                      const updateBd = (key: string, val: number) => {
                        setEditValues(
                          (p) =>
                            ({
                              ...p,
                              breakdown: {
                                ...((p as any).breakdown || bd),
                                [key]: Math.max(0, val),
                              },
                              available: autoAvailable,
                            }) as any,
                        );
                      };

                      return (
                        <tr key={item.id} className="bg-rose-50">
                          <td colSpan={canEdit ? 6 : 5} className="p-4">
                            <div className="space-y-3">
                              <p className="text-sm font-semibold text-[#C41E3A]">
                                Editing: {item.name}
                              </p>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                <div>
                                  <Label className="text-xs">Category</Label>
                                  <Select
                                    value={editValues.category || "physical"}
                                    onValueChange={(v) =>
                                      setEditValues((p) => ({
                                        ...p,
                                        category: v,
                                      }))
                                    }
                                  >
                                    <SelectTrigger className="h-8 mt-1">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {CATEGORIES.map((c) => (
                                        <SelectItem
                                          key={c.value}
                                          value={c.value}
                                        >
                                          {c.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div>
                                  <Label className="text-xs">Total Qty</Label>
                                  <Input
                                    type="number"
                                    min="0"
                                    value={editValues.quantity ?? 0}
                                    onChange={(e) =>
                                      setEditValues((p) => ({
                                        ...p,
                                        quantity: parseInt(e.target.value) || 0,
                                      }))
                                    }
                                    className="h-8 mt-1"
                                  />
                                </div>
                                <div className="col-span-2">
                                  <Label className="text-xs">Location</Label>
                                  <Input
                                    value={editValues.location || ""}
                                    onChange={(e) =>
                                      setEditValues((p) => ({
                                        ...p,
                                        location: e.target.value,
                                      }))
                                    }
                                    className="h-8 mt-1"
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs">Rental Fee (₱/unit)</Label>
                                  <Input
                                    type="number"
                                    min={0}
                                    step={0.01}
                                    value={(editValues as any).rentalFee ?? 0}
                                    onChange={(e) =>
                                      setEditValues((p) => ({
                                        ...p,
                                        rentalFee: parseFloat(e.target.value) || 0,
                                      } as any))
                                    }
                                    className="h-8 mt-1"
                                    placeholder="0.00"
                                  />
                                </div>
                              </div>

                              {/* Condition Breakdown */}
                              <div className="bg-white rounded-lg border border-rose-100 p-3">
                                <p className="text-xs font-semibold text-gray-700 mb-2">
                                  Condition Breakdown{" "}
                                  <span className="font-normal text-gray-400">
                                    (must sum to {totalQty})
                                  </span>
                                </p>
                                <div className="grid grid-cols-5 gap-2">
                                  {(
                                    [
                                      "good",
                                      "fair",
                                      "needs_repair",
                                      "damaged",
                                      "missing",
                                    ] as const
                                  ).map((key) => (
                                    <div key={key}>
                                      <Label className="text-[10px] capitalize text-gray-500">
                                        {key.replace("_", " ")}
                                      </Label>
                                      <Input
                                        type="number"
                                        min="0"
                                        max={totalQty}
                                        value={bd[key] || 0}
                                        onChange={(e) =>
                                          updateBd(
                                            key,
                                            parseInt(e.target.value) || 0,
                                          )
                                        }
                                        className="h-8 mt-1 text-center"
                                      />
                                    </div>
                                  ))}
                                </div>
                                <p className="text-[10px] text-green-700 mt-2 font-medium">
                                  Available for requests: {autoAvailable} units
                                  (Good + Fair only)
                                </p>
                                {(bd.good || 0) +
                                  (bd.fair || 0) +
                                  (bd.needs_repair || 0) +
                                  (bd.damaged || 0) +
                                  (bd.missing || 0) !==
                                  totalQty && (
                                  <p className="text-[10px] text-red-500 mt-1">
                                    {" "}
                                    Breakdown total doesn't match Total Qty
                                  </p>
                                )}
                              </div>

                              <div className="flex gap-2 pt-1">
                                <Button
                                  size="sm"
                                  onClick={() => handleSave(item.id)}
                                  className="bg-[#C41E3A] hover:bg-[#A01830]"
                                >
                                  <Save className="w-3.5 h-3.5 mr-1" />
                                  Save
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setEditingId(null)}
                                >
                                  <X className="w-3.5 h-3.5 mr-1" />
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-gray-50 transition-colors ${item.available === 0 ? "bg-red-50/40" : ""}`}
                      >
                        <td className="py-3 pl-4 pr-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-gray-800">
                              {item.name}
                            </span>
                            <span
                              className={`w-2 h-2 rounded-full flex-shrink-0 ${status.color}`}
                              title={status.label}
                            />
                          </div>
                          {item.notes && (
                            <p className="text-xs text-gray-400 mt-0.5 truncate max-w-[180px]">
                              {item.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-2">
                          <Badge variant="outline" className="text-xs">
                            {getCategoryLabel(item.category)}
                          </Badge>
                        </td>
                        <td className="py-3 px-2 text-sm text-center">
                          <div className="font-semibold text-gray-800">
                            {item.quantity}
                          </div>
                          {(() => {
                            const itemRequests = equipmentRequests.filter(
                              (req) => req.resourceId === item.id,
                            );
                            const damagedCount = itemRequests.filter(
                              (req) => req.status === "returned_damaged",
                            ).length;
                            const overdueRequests = itemRequests.filter(
                              (req) => {
                                return (
                                  req.reservation?.timeEnd &&
                                  new Date(req.reservation.timeEnd) <
                                    new Date() &&
                                  !req.status.startsWith("returned") &&
                                  req.status !== "pending"
                                );
                              },
                            );
                            const overdueCount = overdueRequests.reduce(
                              (sum, req) => sum + req.quantityRequested,
                              0,
                            );

                            if (damagedCount === 0 && overdueCount === 0)
                              return null;

                            return (
                              <div className="text-[10px] text-gray-500 mt-1 flex flex-col items-center gap-0.5 whitespace-nowrap">
                                {damagedCount > 0 && (
                                  <span
                                    className="text-red-600 font-medium cursor-pointer hover:underline"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setTraceItem(item);
                                      setTraceType("damaged");
                                    }}
                                  >
                                    ️ {damagedCount} Damaged
                                  </span>
                                )}
                                {overdueCount > 0 && (
                                  <span
                                    className="text-orange-600 font-medium cursor-pointer hover:underline"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setTraceItem(item);
                                      setTraceType("overdue");
                                    }}
                                  >
                                    {overdueCount} Overdue
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-2">
                          {(() => {
                            const itemReqs = equipmentRequests.filter(
                              (req) => req.resourceId === item.id,
                            );
                            const damagedCount = itemReqs
                              .filter(
                                (req) => req.status === "returned_damaged",
                              )
                              .reduce((s, r) => s + r.quantityRequested, 0);
                            const overdueCount = itemReqs
                              .filter((req) => {
                                return (
                                  req.reservation?.timeEnd &&
                                  new Date(req.reservation.timeEnd) <
                                    new Date() &&
                                  !req.status.startsWith("returned") &&
                                  req.status !== "pending"
                                );
                              })
                              .reduce((s, r) => s + r.quantityRequested, 0);
                            const problemCount = damagedCount + overdueCount;
                            const goodCount = Math.max(
                              0,
                              item.quantity - problemCount,
                            );

                            if (problemCount === 0) {
                              return (
                                <Badge
                                  className={`${condInfo.color} text-white text-xs`}
                                >
                                  {condInfo.label}
                                </Badge>
                              );
                            }

                            return (
                              <div className="flex flex-col gap-0.5">
                                {goodCount > 0 && (
                                  <Badge className="bg-green-600 text-white text-[10px] px-1.5 py-0.5 w-fit">
                                    {goodCount} Good
                                  </Badge>
                                )}
                                {damagedCount > 0 && (
                                  <Badge
                                    className="bg-red-600 text-white text-[10px] px-1.5 py-0.5 w-fit cursor-pointer hover:bg-red-700"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setTraceItem(item);
                                      setTraceType("damaged");
                                    }}
                                  >
                                    {damagedCount} Damaged
                                  </Badge>
                                )}
                                {overdueCount > 0 && (
                                  <Badge
                                    className="bg-orange-500 text-white text-[10px] px-1.5 py-0.5 w-fit cursor-pointer hover:bg-orange-600"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setTraceItem(item);
                                      setTraceType("overdue");
                                    }}
                                  >
                                    {overdueCount} Overdue
                                  </Badge>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-2 text-center hidden md:table-cell">
                          {(item as any).rentalFee > 0 ? (
                            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                              ₱{((item as any).rentalFee).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400">Free</span>
                          )}
                        </td>
                        <td className="py-3 px-2 text-xs text-gray-500 hidden md:table-cell">
                          {item.location || "—"}
                        </td>
                        {canEdit && (
                          <td className="py-3 pl-2 pr-4 text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditingId(item.id);
                                  setEditValues({
                                    category: item.category,
                                    quantity: item.quantity,
                                    available: item.available,
                                    condition: item.condition,
                                    location: item.location || "",
                                    notes: item.notes || "",
                                    rentalFee: (item as any).rentalFee || 0,
                                  } as any);
                                }}
                                className="h-7 px-2 text-[#C41E3A] hover:bg-rose-50"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              {canAdd && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    handleDelete(item.id, item.name)
                                  }
                                  className="h-7 px-2 text-red-400 hover:bg-red-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Traceability Dialog */}
          {traceItem && (
            <Dialog
              open={!!traceItem}
              onOpenChange={(open) => !open && setTraceItem(null)}
            >
              <DialogContent className="sm:max-w-[480px] bg-white">
                <DialogHeader>
                  <DialogTitle className="text-[#C41E3A] flex items-center gap-2">
                    <span>Accountability Trace: {traceItem.name}</span>
                  </DialogTitle>
                  <DialogDescription>
                    Showing users associated with{" "}
                    {traceType === "damaged" ? "damaged" : "missing (overdue)"}{" "}
                    units of this resource.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 my-2 max-h-[350px] overflow-y-auto pr-1">
                  {(() => {
                    const itemRequests = equipmentRequests.filter(
                      (req) => req.resourceId === traceItem.id,
                    );
                    const matched = itemRequests.filter((req) => {
                      if (traceType === "damaged") {
                        return req.status === "returned_damaged";
                      } else {
                        return (
                          req.reservation?.timeEnd &&
                          new Date(req.reservation.timeEnd) < new Date() &&
                          !req.status.startsWith("returned") &&
                          req.status !== "pending"
                        );
                      }
                    });

                    if (matched.length === 0) {
                      return (
                        <div className="text-center py-6 text-gray-400">
                          No active trace logs found.
                        </div>
                      );
                    }

                    return matched.map((req) => (
                      <div
                        key={req.id}
                        className="p-3 border rounded-lg bg-zinc-50 space-y-1 text-xs text-zinc-600"
                      >
                        <div className="flex justify-between font-semibold text-zinc-950">
                          <span>
                            User: {req.reservation?.user?.name || "Unknown"}
                          </span>
                          <span className="text-rose-600">
                            Qty: {req.quantityRequested}
                          </span>
                        </div>
                        <div className="text-zinc-500">
                          Email: {req.reservation?.user?.email || "—"}
                        </div>
                        <div className="text-zinc-500">
                          Event: {req.reservation?.purpose || "—"}
                        </div>
                        <div className="text-zinc-500">
                          Facility: {req.reservation?.facility?.name || "—"}
                        </div>
                        <div className="text-zinc-500">
                          Timeframe:{" "}
                          {new Date(
                            req.reservation?.timeStart,
                          ).toLocaleDateString()}{" "}
                          -{" "}
                          {new Date(
                            req.reservation?.timeEnd,
                          ).toLocaleDateString()}
                        </div>
                        <div className="pt-2 mt-2 border-t space-y-2.5">
                          <span className="text-[9px] text-zinc-400">
                            ID: {req.id}
                          </span>

                          {(() => {
                            const total = req.quantityRequested;
                            const split = splitQtys[req.id] || {};
                            const setSplit = (key: string, val: number) =>
                              setSplitQtys((prev) => ({
                                ...prev,
                                [req.id]: {
                                  ...(prev[req.id] || {}),
                                  [key]: Math.max(0, val),
                                },
                              }));

                            const damagedOptions = [
                              {
                                key: "returned_good",
                                label: " Returned & OK",
                                cls: "text-green-700 font-semibold",
                                condKey: undefined,
                              },
                              {
                                key: "repair_needed",
                                label: " Needs Repair",
                                cls: "text-orange-600",
                                condKey: "needs_repair",
                              },
                              {
                                key: "beyond_repair",
                                label: " Beyond Repair",
                                cls: "text-red-700",
                                condKey: "beyond_repair",
                              },
                            ];
                            const overdueOptions = [
                              {
                                key: "returned_good",
                                label: " Returned (Resolved)",
                                cls: "text-green-700 font-semibold",
                                condKey: undefined,
                              },
                              {
                                key: "confirmed_missing",
                                label: " Confirmed Missing",
                                cls: "text-orange-600",
                                condKey: "missing",
                              },
                              {
                                key: "untraceable",
                                label: " Untraceable",
                                cls: "text-gray-600",
                                condKey: "untraceable",
                              },
                            ];
                            const opts =
                              traceType === "damaged"
                                ? damagedOptions
                                : overdueOptions;
                            const currentSum = opts.reduce(
                              (s, o) => s + (split[o.key] || 0),
                              0,
                            );
                            const isValid = currentSum === total;
                            const heading =
                              traceType === "damaged"
                                ? "Resolve damage as:"
                                : "Resolve overdue as:";

                            return (
                              <div>
                                <p className="text-[10px] font-semibold text-zinc-500 mb-2 uppercase tracking-wide">
                                  {heading}
                                </p>
                                <div className="space-y-1.5">
                                  {opts.map((opt) => (
                                    <div
                                      key={opt.key}
                                      className="flex items-center gap-2"
                                    >
                                      <span
                                        className={`text-[11px] w-36 flex-shrink-0 ${opt.cls}`}
                                      >
                                        {opt.label}
                                      </span>
                                      <Input
                                        type="number"
                                        min="0"
                                        max={total}
                                        value={split[opt.key] ?? 0}
                                        onChange={(e) =>
                                          setSplit(
                                            opt.key,
                                            parseInt(e.target.value) || 0,
                                          )
                                        }
                                        className="h-6 w-16 text-center text-xs px-1"
                                      />
                                      <span className="text-[10px] text-zinc-400">
                                        / {total}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                                <div className="flex items-center justify-between mt-2">
                                  <span
                                    className={`text-[10px] font-medium ${isValid ? "text-green-600" : "text-red-500"}`}
                                  >
                                    {isValid
                                      ? ` Sum: ${currentSum}/${total}`
                                      : `Sum: ${currentSum}/${total} — must equal ${total}`}
                                  </span>
                                  <Button
                                    size="sm"
                                    disabled={!isValid}
                                    className="h-6 text-[10px] bg-[#C41E3A] hover:bg-[#A01830] text-white px-3 disabled:opacity-40"
                                    onClick={() =>
                                      handleSplitSubmit(req.id, total, opts)
                                    }
                                  >
                                    Apply
                                  </Button>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
                <DialogFooter>
                  <Button
                    onClick={() => setTraceItem(null)}
                    className="bg-zinc-950 hover:bg-zinc-800 text-white"
                  >
                    Close Trace
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </>
      )}
    </div>
  );
}
