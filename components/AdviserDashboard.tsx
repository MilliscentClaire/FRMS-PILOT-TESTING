import { useState, useEffect } from "react";
import { PageHeader } from "./PageHeader";
import { fetchWithAuth } from "../lib/apiClient";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Textarea } from "./ui/textarea";
import { Label } from "./ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  UserCheck,
  Building2,
  Calendar,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type { User } from "../App";

interface AdviserReservation {
  id: string;
  purpose: string;
  adviserName: string;
  adviserEmail: string;
  adviserStatus: string;
  adviserDeclineReason?: string;
  endorsedAdviserName?: string;
  endorsedAdviserEmail?: string;
  timeStart: string;
  timeEnd: string;
  facility: { name: string };
  user: { name: string; email: string; department?: string };
}

interface AdviserDashboardProps {
  currentUser: User;
}

const STATUS_CONFIG = {
  pending: {
    label: "Pending Your Confirmation",
    color: "bg-amber-100 text-amber-800 border-amber-200",
    icon: Clock,
  },
  confirmed: {
    label: "You Confirmed Attendance",
    color: "bg-green-100 text-green-800 border-green-200",
    icon: CheckCircle2,
  },
  declined: {
    label: "Declined — No Replacement",
    color: "bg-red-100 text-red-800 border-red-200",
    icon: XCircle,
  },
  endorsed: {
    label: "Declined — Replacement Endorsed",
    color: "bg-blue-100 text-blue-800 border-blue-200",
    icon: UserCheck,
  },
  overridden: {
    label: "Reassigned by GBMO",
    color: "bg-purple-100 text-purple-800 border-purple-200",
    icon: UserCheck,
  },
  gbmo_approved_no_adviser: {
    label: "Cleared by GBMO (Proceeds Without Adviser)",
    color: "bg-indigo-100 text-indigo-800 border-indigo-200",
    icon: UserCheck,
  },
  deadline_missed: {
    label: "Deadline Missed",
    color: "bg-red-200 text-red-900 border-red-400",
    icon: AlertTriangle,
  },
};

export function AdviserDashboard({ currentUser }: AdviserDashboardProps) {
  const [reservations, setReservations] = useState<AdviserReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [declineModal, setDeclineModal] = useState<AdviserReservation | null>(
    null,
  );
  const [declineReason, setDeclineReason] = useState("");
  const [endorseMode, setEndorseMode] = useState(false);
  const [facultyList, setFacultyList] = useState<
    { id: string; name: string; email: string; department: string }[]
  >([]);
  const [selectedEndorsee, setSelectedEndorsee] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth(
        `/api/bookings?type=adviser&email=${encodeURIComponent(currentUser.email)}`,
      );
      if (res.ok) {
        const data = await res.json();
        setReservations(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  useEffect(() => {
    if (endorseMode) {
      fetchWithAuth("/api/users")
        .then((r) => r.json())
        .then((data: any[]) => {
          if (Array.isArray(data)) {
            setFacultyList(
              data
                .filter(
                  (u) => u.role === "faculty" && u.email !== currentUser.email,
                )
                .map((u) => ({
                  id: u.id,
                  name: u.name,
                  email: u.email,
                  department: u.department || "",
                })),
            );
          }
        })
        .catch(() => {});
    }
  }, [endorseMode]);

  const handleConfirm = async (reservationId: string) => {
    setSaving(true);
    try {
      const res = await fetchWithAuth("/api/bookings?type=adviser", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId, action: "confirm" }),
      });
      if (res.ok) {
        toast.success("Attendance confirmed! The requester has been notified.");
        fetchQueue();
      } else {
        const d = await res.json();
        toast.error(d.error || "Failed to confirm");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  };

  const handleDecline = async () => {
    if (!declineModal) return;
    if (!declineReason.trim()) {
      toast.error("Please provide a reason for declining.");
      return;
    }

    const endorsedFaculty =
      endorseMode && selectedEndorsee
        ? facultyList.find((f) => f.id === selectedEndorsee)
        : null;

    setSaving(true);
    try {
      const res = await fetchWithAuth("/api/bookings?type=adviser", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: declineModal.id,
          action: "decline",
          declineReason: declineReason.trim(),
          ...(endorsedFaculty
            ? {
                endorsedAdviserName: endorsedFaculty.name,
                endorsedAdviserEmail: endorsedFaculty.email,
              }
            : {}),
        }),
      });
      if (res.ok) {
        toast.success(
          endorsedFaculty
            ? `Declined. ${endorsedFaculty.name} has been notified as your suggested replacement.`
            : "Declined. GBMO has been notified to assign an alternative adviser.",
        );
        setDeclineModal(null);
        setDeclineReason("");
        setEndorseMode(false);
        setSelectedEndorsee("");
        fetchQueue();
      } else {
        const d = await res.json();
        toast.error(d.error || "Failed to submit decline");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  };

  const formatDateTime = (dt: string) => {
    const d = new Date(dt);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const isPendingForMe = (r: AdviserReservation) => {
    const isEndorsedForMe =
      r.adviserStatus === "endorsed" &&
      Boolean(r.endorsedAdviserEmail) &&
      (r.endorsedAdviserEmail || "").toLowerCase() === (currentUser.email || "").toLowerCase();
    return r.adviserStatus === "pending" || isEndorsedForMe;
  };

  const pendingCount = reservations.filter(isPendingForMe).length;

  if (loading)
    return (
      <div className="text-center py-16 text-gray-500">
        Loading adviser queue...
      </div>
    );

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title={
          <span className="inline-flex items-center gap-2">
            <UserCheck className="w-5 h-5 sm:w-6 sm:h-6 text-[#C41E3A] shrink-0" />
            Adviser Confirmation Queue
          </span>
        }
        subtitle="These are events where you have been named as the faculty adviser. Your confirmation is required to endorse the activity."
      />

      {/* Summary banner */}
      {pendingCount > 0 && (
        <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-amber-900">
              {pendingCount} request{pendingCount !== 1 ? "s" : ""} awaiting
              your confirmation
            </p>
            <p className="text-sm text-amber-700 mt-0.5">
              Your confirmation satisfies Stage 1 (Organization Adviser) before GBMO approval. If you cannot attend, you can decline and endorse a replacement faculty adviser or alert GBMO.
            </p>
          </div>
        </div>
      )}

      {/* Empty state */}
      {reservations.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="py-16 text-center text-gray-400">
            <UserCheck className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium">No adviser assignments yet</p>
            <p className="text-sm mt-1">
              When a student names you as their adviser, it will appear here.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Reservation cards */}
      <div className="space-y-4">
        {reservations.map((r) => {
          const cfg =
            STATUS_CONFIG[r.adviserStatus as keyof typeof STATUS_CONFIG] ||
            STATUS_CONFIG.pending;
          const Icon = cfg.icon;
          const isEndorsedReplacementForMe =
            r.adviserStatus === "endorsed" &&
            Boolean(r.endorsedAdviserEmail) &&
            (r.endorsedAdviserEmail || "").toLowerCase() === (currentUser.email || "").toLowerCase();
          const isPending = r.adviserStatus === "pending" || isEndorsedReplacementForMe;
          const badgeLabel = isEndorsedReplacementForMe
            ? "Endorsed to You — Action Needed"
            : cfg.label;

          return (
            <Card
              key={r.id}
              className="border border-gray-200 hover:shadow-md transition-shadow"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between flex-wrap gap-2">
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-base text-gray-900 truncate">
                      {r.purpose}
                    </CardTitle>
                    <p className="text-sm text-gray-500 mt-0.5">
                      Submitted by:{" "}
                      <span className="font-medium">{r.user?.name || "Unknown Requester"}</span>
                      {r.user?.department ? ` · ${r.user.department}` : ""}
                    </p>
                  </div>
                  <Badge
                    className={`${cfg.color} border flex items-center gap-1 text-xs`}
                  >
                    <Icon className="w-3 h-3" />
                    {badgeLabel}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-0 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Building2 className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>{r.facility?.name || "TBD"}</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>{formatDateTime(r.timeStart)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Users className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>Until {formatDateTime(r.timeEnd)}</span>
                  </div>
                </div>

                {/* Decline info */}
                {r.adviserDeclineReason && (
                  <div className="text-sm bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    <span className="font-medium text-red-700">
                      Decline reason:
                    </span>
                    <span className="text-red-600 ml-1">
                      {r.adviserDeclineReason}
                    </span>
                    {r.endorsedAdviserName && (
                      <span className="ml-2 text-blue-600">
                        → Endorsed: <strong>{r.endorsedAdviserName}</strong>
                      </span>
                    )}
                  </div>
                )}

                {/* Actions — only for pending */}
                {isPending && (
                  <div className="flex gap-2 pt-1 flex-wrap">
                    <Button
                      className="bg-green-600 hover:bg-green-700 text-white"
                      size="sm"
                      onClick={() => handleConfirm(r.id)}
                      disabled={saving}
                    >
                      <CheckCircle2 className="w-4 h-4 mr-1.5" />
                      Confirm Attendance
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-red-300 text-red-600 hover:bg-red-50"
                      onClick={() => {
                        setDeclineModal(r);
                        setDeclineReason("");
                        setEndorseMode(false);
                        setSelectedEndorsee("");
                      }}
                    >
                      <XCircle className="w-4 h-4 mr-1.5" />
                      Cannot Attend
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* ── Decline Modal ── */}
      <Dialog open={!!declineModal} onOpenChange={() => setDeclineModal(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-red-700 flex items-center gap-2">
              <XCircle className="w-5 h-5" /> Cannot Attend
            </DialogTitle>
            <DialogDescription>
              Declining "{declineModal?.purpose}" at{" "}
              {declineModal?.facility.name}. A reason is required. You may also
              suggest a replacement adviser.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {/* Reason — required */}
            <div>
              <Label className="text-sm font-medium">
                Reason for declining <span className="text-red-500">*</span>
              </Label>
              <Textarea
                placeholder="e.g. I have a scheduling conflict on this date, or I am on leave..."
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                className="mt-1.5 resize-none h-24"
              />
            </div>

            {/* Endorse toggle */}
            <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 space-y-3">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id="endorse-toggle"
                  checked={endorseMode}
                  onChange={(e) => {
                    setEndorseMode(e.target.checked);
                    setSelectedEndorsee("");
                  }}
                  className="mt-0.5 accent-[#C41E3A]"
                />
                <div>
                  <Label
                    htmlFor="endorse-toggle"
                    className="cursor-pointer font-medium text-blue-800"
                  >
                    Suggest a replacement adviser
                  </Label>
                  <p className="text-xs text-blue-600 mt-0.5">
                    If you know a suitable colleague, you can endorse them
                    directly. They will be notified automatically. If you don't,
                    GBMO will be informed to assign someone.
                  </p>
                </div>
              </div>

              {endorseMode && (
                <div>
                  <Label className="text-sm">Select Faculty Member</Label>
                  <Select
                    value={selectedEndorsee}
                    onValueChange={setSelectedEndorsee}
                  >
                    <SelectTrigger className="mt-1.5">
                      <SelectValue placeholder="Search faculty..." />
                    </SelectTrigger>
                    <SelectContent>
                      {facultyList.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          <div>
                            <p className="font-medium">{f.name}</p>
                            <p className="text-xs text-gray-500">
                              {f.department}
                            </p>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-1">
              <Button
                onClick={handleDecline}
                disabled={
                  saving ||
                  !declineReason.trim() ||
                  (endorseMode && !selectedEndorsee)
                }
                className="flex-1 bg-red-600 hover:bg-red-700"
              >
                {saving ? "Submitting..." : "Submit Decline"}
              </Button>
              <Button
                variant="outline"
                onClick={() => setDeclineModal(null)}
                className="flex-1"
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
