import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Button } from "./ui/button";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Ban, Plus, Trash2, Calendar, Edit2 } from "lucide-react";
import { toast } from "sonner";
import type { User } from "../App";
import {
  BLOCKED_EVENT_TYPE_OPTIONS,
  formatBlockedEventTypesLabel,
  normalizeBlockedEventTypes,
} from "../lib/blockedDateUtils";

interface BlockedDateEntry {
  id: string;
  facilityId: string;
  facility: { id: string; name: string };
  dateStart: string;
  dateEnd: string;
  reason: string;
  blockedEventTypes?: string;
  blockedBy: string;
  createdAt: string;
}

interface Facility {
  id: string;
  name: string;
  type: string;
}

interface FacilityBlockingProps {
  currentUser: User;
}

export function FacilityBlocking({ currentUser }: FacilityBlockingProps) {
  const [blockedDates, setBlockedDates] = useState<BlockedDateEntry[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingGroupIds, setEditingGroupIds] = useState<string[] | null>(null);

  const [selectedFacilities, setSelectedFacilities] = useState<string[]>([]);
  const [blockAllEvents, setBlockAllEvents] = useState(false);
  const [selectedEventTypes, setSelectedEventTypes] = useState<string[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");

  const resetModalForm = () => {
    setEditingGroupIds(null);
    setSelectedFacilities([]);
    setBlockAllEvents(false);
    setSelectedEventTypes([]);
    setStartDate("");
    setEndDate("");
    setReason("");
  };

  const fetchData = async () => {
    try {
      const [blockedRes, facilityRes] = await Promise.all([
        fetchWithAuth("/api/blocked-dates"),
        fetchWithAuth("/api/facilities"),
      ]);
      if (blockedRes.ok) {
        const data = await blockedRes.json();
        setBlockedDates(Array.isArray(data) ? data : []);
      }
      if (facilityRes.ok) {
        const data = await facilityRes.json();
        setFacilities(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleBlock = async () => {
    if (selectedFacilities.length === 0 || !startDate || !endDate || !reason) {
      toast.error("Please fill in all fields and select at least one facility");
      return;
    }
    if (!blockAllEvents && selectedEventTypes.length === 0) {
      toast.error("Please select at least one event type to block");
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      toast.error("End date must be after start date");
      return;
    }
    const blockedEventTypesPayload = blockAllEvents
      ? "all"
      : normalizeBlockedEventTypes(selectedEventTypes);
    try {
      if (editingGroupIds && editingGroupIds.length > 0) {
        const res = await fetchWithAuth("/api/blocked-dates", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ids: editingGroupIds,
            facilityIds: selectedFacilities,
            dateStart: startDate,
            dateEnd: endDate,
            reason,
            blockedEventTypes: blockedEventTypesPayload,
          }),
        });
        if (res.ok) {
          toast.success(
            `Updated block for ${selectedFacilities.length} ${selectedFacilities.length === 1 ? "facility" : "facilities"}`,
          );
          setIsAddOpen(false);
          resetModalForm();
          fetchData();
        } else {
          const err = await res.json().catch(() => ({}));
          toast.error(err.error || "Failed to update blocked dates");
        }
        return;
      }

      const requests = selectedFacilities.map((facilityId) =>
        fetchWithAuth("/api/blocked-dates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            facilityId,
            dateStart: startDate,
            dateEnd: endDate,
            reason,
            blockedEventTypes: blockedEventTypesPayload,
            blockedBy: currentUser.email,
          }),
        }),
      );

      const responses = await Promise.all(requests);
      const allOk = responses.every((r) => r.ok);

      if (allOk) {
        toast.success(
          `Blocked ${selectedFacilities.length} ${selectedFacilities.length === 1 ? "facility" : "facilities"} (${formatBlockedEventTypesLabel(blockedEventTypesPayload)})`,
        );
        setIsAddOpen(false);
        resetModalForm();
        fetchData();
      }
    } catch (e) {
      toast.error("Failed to block dates");
    }
  };

  const handleUnblockGroup = async (ids: string[], label: string) => {
    if (!confirm(`Remove blocked dates for ${label}?`)) return;
    try {
      const res = await fetchWithAuth("/api/blocked-dates", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (res.ok) {
        toast.success(
          ids.length > 1 ? `Removed ${ids.length} facility blocks` : "Block removed",
        );
        fetchData();
      }
    } catch (e) {
      toast.error("Failed to remove block");
    }
  };

  const openEditGroup = (group: {
    ids: string[];
    facilityIds: string[];
    dateStart: string;
    dateEnd: string;
    reason: string;
    blockedEventTypes: string;
  }) => {
    const toInputYmd = (iso: string) => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "";
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };
    const normTypes = normalizeBlockedEventTypes(group.blockedEventTypes);
    setEditingGroupIds(group.ids);
    setSelectedFacilities(group.facilityIds);
    if (normTypes === "all") {
      setBlockAllEvents(true);
      setSelectedEventTypes(BLOCKED_EVENT_TYPE_OPTIONS.map((o) => o.value));
    } else {
      setBlockAllEvents(false);
      setSelectedEventTypes(normTypes.split(",").filter(Boolean));
    }
    setStartDate(toInputYmd(group.dateStart));
    setEndDate(toInputYmd(group.dateEnd));
    setReason(group.reason);
    setIsAddOpen(true);
  };

  const isActive = (entry: BlockedDateEntry) =>
    new Date(entry.dateEnd) >= new Date();
  const activeBlocks = blockedDates.filter(isActive);
  const expiredBlocks = blockedDates.filter((b) => !isActive(b));

  const groupBlocks = (entries: BlockedDateEntry[]) => {
    const map = new Map<
      string,
      {
        key: string;
        ids: string[];
        facilityIds: string[];
        facilityNames: string[];
        dateStart: string;
        dateEnd: string;
        reason: string;
        blockedEventTypes: string;
        blockedBy: string;
      }
    >();
    for (const b of entries) {
      const types = normalizeBlockedEventTypes(b.blockedEventTypes);
      const key = `${b.dateStart}|${b.dateEnd}|${b.reason}|${types}`;
      const existing = map.get(key);
      if (existing) {
        existing.ids.push(b.id);
        existing.facilityIds.push(b.facilityId);
        if (b.facility?.name) existing.facilityNames.push(b.facility.name);
      } else {
        map.set(key, {
          key,
          ids: [b.id],
          facilityIds: [b.facilityId],
          facilityNames: b.facility?.name ? [b.facility.name] : [],
          dateStart: b.dateStart,
          dateEnd: b.dateEnd,
          reason: b.reason,
          blockedEventTypes: types,
          blockedBy: b.blockedBy,
        });
      }
    }
    return Array.from(map.values());
  };

  const activeGroups = groupBlocks(activeBlocks);
  const expiredGroups = groupBlocks(expiredBlocks);

  if (loading)
    return (
      <div className="text-center py-12 text-gray-500">
        Loading blocked dates...
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <PageHeader
          title="Facility Date Blocking"
          subtitle="Block dates for maintenance, holidays, or special closures"
        />
        <Dialog
          open={isAddOpen}
          onOpenChange={(open) => {
            setIsAddOpen(open);
            if (!open) resetModalForm();
          }}
        >
          <DialogTrigger asChild>
            <Button
              onClick={() => resetModalForm()}
              className="bg-[#C41E3A] hover:bg-[#A01830]"
            >
              <Plus className="w-4 h-4 mr-2" /> Block Dates
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingGroupIds ? "Edit Blocked Facility Dates" : "Block Facility Dates"}
              </DialogTitle>
              <DialogDescription>
                {editingGroupIds
                  ? "Update the facilities, event types, date range, or reason for this block."
                  : "Set a date range when a facility will be unavailable."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Label>Facilities *</Label>
                  {facilities.length > 0 && (
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#C41E3A] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={
                          facilities.length > 0 &&
                          selectedFacilities.length === facilities.length
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedFacilities(facilities.map((f) => f.id));
                          } else {
                            setSelectedFacilities([]);
                          }
                        }}
                        className="rounded border-gray-300 text-[#C41E3A] focus:ring-[#C41E3A]"
                      />
                      Select All ({selectedFacilities.length}/{facilities.length})
                    </label>
                  )}
                </div>
                <div className="mt-2 border rounded-md p-3 max-h-40 overflow-y-auto space-y-2">
                  {facilities.map((f) => (
                    <label
                      key={f.id}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedFacilities.includes(f.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedFacilities((prev) => [...prev, f.id]);
                          } else {
                            setSelectedFacilities((prev) =>
                              prev.filter((id) => id !== f.id),
                            );
                          }
                        }}
                        className="rounded border-gray-300 text-[#C41E3A] focus:ring-[#C41E3A]"
                      />
                      <span className="text-sm">{f.name}</span>
                    </label>
                  ))}
                  {facilities.length === 0 && (
                    <span className="text-sm text-gray-500">
                      No facilities found.
                    </span>
                  )}
                </div>
              </div>

              <div>
                <Label>Event Types to Block *</Label>
                <div className="mt-2 border rounded-md p-3 space-y-2 bg-gray-50/50">
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-sm text-gray-900 pb-1.5 border-b border-gray-200">
                    <input
                      type="checkbox"
                      checked={blockAllEvents}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setBlockAllEvents(checked);
                        setSelectedEventTypes(
                          checked
                            ? BLOCKED_EVENT_TYPE_OPTIONS.map((o) => o.value)
                            : [],
                        );
                      }}
                      className="rounded border-gray-300 text-[#C41E3A] focus:ring-[#C41E3A]"
                    />
                    <span>Block All Event Types</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
                    {BLOCKED_EVENT_TYPE_OPTIONS.map((opt) => {
                      const isChecked =
                        blockAllEvents || selectedEventTypes.includes(opt.value);
                      return (
                        <label
                          key={opt.value}
                          className="flex items-center gap-2 cursor-pointer text-xs text-gray-700"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? Array.from(
                                    new Set([...selectedEventTypes, opt.value]),
                                  )
                                : selectedEventTypes.filter(
                                    (v) => v !== opt.value,
                                  );
                              setSelectedEventTypes(next);
                              setBlockAllEvents(
                                next.length ===
                                  BLOCKED_EVENT_TYPE_OPTIONS.length,
                              );
                            }}
                            className="rounded border-gray-300 text-[#C41E3A] focus:ring-[#C41E3A]"
                          />
                          <span>{opt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Start Date *</Label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <Label>End Date *</Label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <Label>Reason *</Label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Scheduled maintenance, Holiday closure..."
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setIsAddOpen(false);
                  resetModalForm();
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleBlock}
                className="bg-[#C41E3A] hover:bg-[#A01830]"
              >
                {editingGroupIds ? "Save Changes" : "Block Dates"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm text-gray-600">
              Active Blocks
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold text-[#C41E3A]">
              {activeBlocks.length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm text-gray-600">
              Expired Blocks
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold text-gray-400">
              {expiredBlocks.length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm text-gray-600">
              Total Facilities
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">{facilities.length}</div>
          </CardContent>
        </Card>
      </div>

      {/* Active blocks */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ban className="w-5 h-5 text-[#C41E3A]" /> Active Blocks
          </CardTitle>
          <CardDescription>Currently blocked facility dates</CardDescription>
        </CardHeader>
        <CardContent>
          {activeGroups.length === 0 ? (
            <p className="text-center py-8 text-gray-500">
              No active date blocks. All facilities are available.
            </p>
          ) : (
            <div className="space-y-3">
              {activeGroups.map((group) => {
                const isAllFacilities =
                  facilities.length > 0 && group.facilityIds.length >= facilities.length;
                const title = isAllFacilities
                  ? `All Facilities (${group.facilityIds.length})`
                  : group.facilityNames.length <= 3
                    ? group.facilityNames.join(", ")
                    : `${group.facilityNames.slice(0, 2).join(", ")} + ${group.facilityNames.length - 2} more`;

                return (
                  <div
                    key={group.key}
                    className="flex items-center justify-between gap-3 p-4 border rounded-lg hover:bg-gray-50 transition"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <h4 className="font-medium">{title}</h4>
                        <Badge className="bg-red-100 text-red-800">Blocked</Badge>
                        <Badge variant="outline" className="text-xs border-amber-200 bg-amber-50 text-amber-800">
                          {formatBlockedEventTypesLabel(group.blockedEventTypes)}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Calendar className="w-4 h-4 shrink-0" />
                        {new Date(group.dateStart).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}{" "}
                        —{" "}
                        {new Date(group.dateEnd).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </div>
                      <p className="text-sm text-gray-500 mt-1">{group.reason}</p>
                      <p className="text-xs text-gray-400 mt-1">
                        Blocked by: {group.blockedBy}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditGroup(group)}
                        className="text-blue-600 hover:bg-blue-50"
                        title="Edit blocked dates"
                      >
                        <Edit2 className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleUnblockGroup(group.ids, title)}
                        className="text-red-500 hover:bg-red-50"
                        title="Remove block"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Expired blocks */}
      {expiredBlocks.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-gray-500">Past Blocks</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {expiredBlocks.slice(0, 10).map((block) => (
                <div
                  key={block.id}
                  className="flex items-center justify-between p-3 border rounded-lg opacity-60"
                >
                  <div>
                    <span className="font-medium text-sm">
                      {block.facility?.name}
                    </span>
                    <span className="text-sm text-gray-500 ml-3">
                      {new Date(block.dateStart).toLocaleDateString()} —{" "}
                      {new Date(block.dateEnd).toLocaleDateString()}
                    </span>
                    <span className="text-sm text-gray-400 ml-3">
                      {block.reason}
                    </span>
                  </div>
                  <Badge variant="outline" className="text-gray-400">
                    Expired
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
