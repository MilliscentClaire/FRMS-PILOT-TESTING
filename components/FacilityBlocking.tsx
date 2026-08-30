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
import { Ban, Plus, Trash2, Calendar } from "lucide-react";
import { toast } from "sonner";
import type { User } from "../App";

interface BlockedDateEntry {
  id: string;
  facilityId: string;
  facility: { id: string; name: string };
  dateStart: string;
  dateEnd: string;
  reason: string;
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

  const [selectedFacilities, setSelectedFacilities] = useState<string[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");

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
    if (new Date(endDate) < new Date(startDate)) {
      toast.error("End date must be after start date");
      return;
    }
    try {
      const requests = selectedFacilities.map((facilityId) =>
        fetchWithAuth("/api/blocked-dates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            facilityId,
            dateStart: startDate,
            dateEnd: endDate,
            reason,
            blockedBy: currentUser.email,
          }),
        }),
      );

      const responses = await Promise.all(requests);
      const allOk = responses.every((r) => r.ok);

      if (allOk) {
        toast.success(
          `Blocked ${selectedFacilities.length} facilities successfully`,
        );
        setIsAddOpen(false);
        setSelectedFacilities([]);
        setStartDate("");
        setEndDate("");
        setReason("");
        fetchData();
      }
    } catch (e) {
      toast.error("Failed to block dates");
    }
  };

  const handleUnblock = async (id: string) => {
    if (!confirm("Remove this block?")) return;
    try {
      const res = await fetchWithAuth("/api/blocked-dates", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        toast.success("Block removed");
        fetchData();
      }
    } catch (e) {
      toast.error("Failed to remove block");
    }
  };

  const isActive = (entry: BlockedDateEntry) =>
    new Date(entry.dateEnd) >= new Date();
  const activeBlocks = blockedDates.filter(isActive);
  const expiredBlocks = blockedDates.filter((b) => !isActive(b));

  if (loading)
    return (
      <div className="text-center py-12 text-gray-500">
        Loading blocked dates...
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-2xl text-[#C41E3A]">Facility Date Blocking</h2>
          <p className="text-gray-600 mt-1">
            Block dates for maintenance, holidays, or special closures
          </p>
        </div>
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button className="bg-[#C41E3A] hover:bg-[#A01830]">
              <Plus className="w-4 h-4 mr-2" /> Block Dates
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Block Facility Dates</DialogTitle>
              <DialogDescription>
                Set a date range when a facility will be unavailable.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div>
                <Label>Facilities *</Label>
                <div className="mt-2 border rounded-md p-3 max-h-48 overflow-y-auto space-y-2">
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
              <Button variant="outline" onClick={() => setIsAddOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleBlock}
                className="bg-[#C41E3A] hover:bg-[#A01830]"
              >
                Block Dates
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
          {activeBlocks.length === 0 ? (
            <p className="text-center py-8 text-gray-500">
              No active date blocks. All facilities are available.
            </p>
          ) : (
            <div className="space-y-3">
              {activeBlocks.map((block) => (
                <div
                  key={block.id}
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 transition"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-1">
                      <h4 className="font-medium">{block.facility?.name}</h4>
                      <Badge className="bg-red-100 text-red-800">Blocked</Badge>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Calendar className="w-4 h-4" />
                      {new Date(block.dateStart).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}{" "}
                      —{" "}
                      {new Date(block.dateEnd).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </div>
                    <p className="text-sm text-gray-500 mt-1">{block.reason}</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Blocked by: {block.blockedBy}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleUnblock(block.id)}
                    className="text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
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
