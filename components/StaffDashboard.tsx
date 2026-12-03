import { getRoleLabel } from "../lib/roleLabels";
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
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { toast } from "sonner";
import { Button } from "./ui/button";
import {
  Bell,
  Calendar,
  Clock,
  MapPin,
  Users,
  CheckCircle,
  Shield,
  AlertCircle,
  ChevronRight,
  UserCheck,
  MessageSquarePlus,
  Plus,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { User } from "../App";

interface StaffDashboardProps {
  currentUser: User;
}

const SUBTYPE_LABELS: Record<string, string> = {
  venue_coordinator: "Venue Coordinator",
  sports_development_office: "Sports Development Office",
  safety_officer: "Safety Officer",
  accountant: "Chief Financial Officer",
  accounting_staff: "Assistant to the CFO / Accounting Staff",
  lab_custodian: "Laboratory Custodian",
  technical: "Technical Services",
  janitorial: "Janitorial Services",
  security: "Security",
  electrician: "Electrician",
  operator: "Operator",
  ict_technician: "ICT Technician",
  ict_head: "ICT Head",
  sound_operator: "Sound System Operator",
  generator_operator: "Generator Set Operator",
};

const SUPPORT_UNIT_HEADS = new Set([
  "janitorial",
  "security",
  "electrician",
  "operator",
  "sound_operator",
  "generator_operator",
  "ict_technician",
  "technical",
  "head_of_staff",
]);

function parseAssignedNames(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v).trim()).filter(Boolean);
      }
    } catch {
      // Fallback to comma-separated text
    }
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function buildInitialStaffSlots(raw: unknown, minStaff = 1): string[] {
  const parsed = parseAssignedNames(raw);
  const targetLen = Math.max(1, minStaff || 1, parsed.length);
  const slots = [...parsed];
  while (slots.length < targetLen) {
    slots.push("");
  }
  return slots;
}

export function StaffDashboard({ currentUser }: StaffDashboardProps) {
  const [assignments, setAssignments] = useState<any[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [staffInputs, setStaffInputs] = useState<Record<string, string[]>>({});
  const [savingPersonnelId, setSavingPersonnelId] = useState<string | null>(null);
  const [openNoteReservationId, setOpenNoteReservationId] = useState<string | null>(null);
  const [noteKind, setNoteKind] = useState<"heads-up" | "damage">("heads-up");
  const [noteMessage, setNoteMessage] = useState("");
  const [postingNote, setPostingNote] = useState(false);
  const [clearingId, setClearingId] = useState<string | null>(null);
  const navigate = useNavigate();

  const canMarkCleared = ["security", "safety_officer"].includes(currentUser.subtype || "");

  const handleMarkCleared = async (reservationId: string) => {
    setClearingId(reservationId);
    try {
      const res = await fetchWithAuth(`/api/bookings/${reservationId}/clear`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: `Marked as Cleared post-event by ${currentUser.name}` }),
      });
      if (res.ok) {
        setAssignments((prev) =>
          prev.map((a) => (a.id === reservationId ? { ...a, status: "completed" } : a))
        );
        toast.success("Event marked as Cleared / Completed");
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Could not mark event cleared");
      }
    } catch {
      toast.error("Network error while marking event cleared");
    } finally {
      setClearingId(null);
    }
  };

  const isSafetyOfficer = currentUser.subtype === "safety_officer";
  const isSupportUnitHead = SUPPORT_UNIT_HEADS.has(currentUser.subtype || "");

  useEffect(() => {
    fetchWithAuth("/api/bookings")
      .then((r) => r.json())
      .then((data) => {
        if (!Array.isArray(data)) {
          setLoading(false);
          return;
        }

        if (
          isSafetyOfficer ||
          currentUser.subtype === "venue_coordinator" ||
          currentUser.subtype === "sports_development_office" ||
          currentUser.subtype === "mechanical_engineer" ||
          currentUser.subtype === "ict_head" ||
          currentUser.subtype === "ict_tech_head" ||
          currentUser.subtype === "ict_supervisor" ||
          currentUser.subtype === "accountant" ||
          currentUser.subtype === "accounting_staff"
        ) {
          // Determine which roleType(s) we're looking for
          const myRoleTypes =
            currentUser.subtype === "safety_officer"
              ? ["safety-officer"]
              : currentUser.subtype === "venue_coordinator"
                ? ["venue-coordinator"]
                : currentUser.subtype === "sports_development_office"
                  ? ["sports-development-office"]
                  : currentUser.subtype === "mechanical_engineer"
                    ? ["mechanical-engineer"]
                    : ["ict_head", "ict_tech_head", "ict_supervisor"].includes(currentUser.subtype || "")
                      ? ["ict-director", "resource-ict"]
                      : ["accountant", "accountant-revalidation"];

          const waiting = data.filter((b: any) => {
            if (b.status !== "pending") return false;
            const stages = b.workflowStages || [];
            return stages.some(
              (s: any) =>
                s.status === "pending" &&
                (myRoleTypes.includes(s.roleType) ||
                  (s.stageName || "")
                    .toLowerCase()
                    .includes(currentUser.subtype!.replace(/_/g, " "))),
            );
          });
          setPendingApprovals(waiting.length);
        } else if (currentUser.subtype === "lab_custodian") {
          const isLab = (name?: string) =>
            /computer lab|gh\s*(20|22|23|26|27|28|32|34|35)|\bams\b|\bam\b/i.test(String(name || ""));
          const labEvents = data.filter((b: any) => isLab(b.facility?.name));
          setAssignments(labEvents);
        } else {
          const mySubtype = currentUser.subtype;
          const relevant = data.filter((b: any) => {
            if (!b.personnel || !Array.isArray(b.personnel) || b.personnel.length === 0) return false;
            if (mySubtype === "head_of_staff") return true;
            return b.personnel.some((p: any) => p.role === mySubtype);
          });
          setAssignments(relevant);
          const initialInputs: Record<string, string[]> = {};
          for (const b of relevant) {
            for (const p of b.personnel || []) {
              initialInputs[p.id] = buildInitialStaffSlots(p.assignedNames, p.minStaff || 1);
            }
          }
          setStaffInputs(initialInputs);
        }
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [currentUser.subtype]);

  const handleSaveAssignedStaff = async (
    personnelId: string,
    minStaff = 1,
    maxStaff: number | null = null,
  ) => {
    const slots = staffInputs[personnelId] || [];
    const names = slots.map((s) => s.trim()).filter(Boolean);
    const requiredMin = Math.max(1, minStaff || 1);

    if (names.length < requiredMin) {
      toast.error(
        `Please enter at least ${requiredMin} staff name${requiredMin > 1 ? "s" : ""}.`,
      );
      return;
    }
    if (maxStaff && names.length > maxStaff) {
      toast.error(`No more than ${maxStaff} staff may be assigned.`);
      return;
    }

    setSavingPersonnelId(personnelId);
    try {
      const res = await fetchWithAuth("/api/reservation-personnel", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: personnelId,
          names,
          userEmail: currentUser.email,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to save assigned staff names");
        return;
      }
      const updated = await res.json().catch(() => null);
      const savedNames = parseAssignedNames(updated?.assignedNames ?? names);
      setStaffInputs((prev) => ({
        ...prev,
        [personnelId]: buildInitialStaffSlots(savedNames, requiredMin),
      }));
      setAssignments((prev) =>
        prev.map((ev) => ({
          ...ev,
          personnel: Array.isArray(ev.personnel)
            ? ev.personnel.map((p: any) =>
              p.id === personnelId
                ? {
                  ...p,
                  assignedNames: updated?.assignedNames ?? JSON.stringify(names),
                  assignedBy: updated?.assignedBy ?? currentUser.email,
                  assignedAt: updated?.assignedAt ?? new Date().toISOString(),
                }
                : p,
            )
            : ev.personnel,
        })),
      );
      toast.success("Assigned staff names saved");
    } catch {
      toast.error("Network error saving assigned staff");
    } finally {
      setSavingPersonnelId(null);
    }
  };

  const handlePostHeadsUpNote = async (reservationId: string) => {
    if (!noteMessage.trim()) {
      toast.error("Please enter a note message");
      return;
    }
    setPostingNote(true);
    try {
      const res = await fetchWithAuth("/api/reservation-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId,
          kind: noteKind,
          message: noteMessage.trim(),
          userEmail: currentUser.email,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to post note");
        return;
      }
      toast.success("Heads-up note posted");
      setNoteMessage("");
      setNoteKind("heads-up");
      setOpenNoteReservationId(null);
    } catch {
      toast.error("Network error posting note");
    } finally {
      setPostingNote(false);
    }
  };

  const now = new Date();
  const isLabCustodian = currentUser.subtype === "lab_custodian";
  const upcoming = isLabCustodian
    ? assignments.filter(
      (a) =>
        ["pending", "approved", "confirmed"].includes(a.status) &&
        new Date(a.timeEnd) >= now,
    )
    : assignments.filter(
      (a) => new Date(a.timeEnd) >= now && a.status === "approved",
    );
  const past = isLabCustodian
    ? assignments.filter(
      (a) =>
        a.status === "completed" ||
        (new Date(a.timeEnd) < now && ["approved", "confirmed"].includes(a.status)),
    )
    : assignments.filter(
      (a) => new Date(a.timeEnd) < now && a.status === "approved",
    );
  const subtypeLabel =
    getRoleLabel(currentUser);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "approved":
        return "bg-green-100 text-green-800";
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      case "expired":
        return "bg-zinc-200 text-zinc-800";
      case "cancelled":
        return "bg-slate-200 text-slate-800";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  if (loading)
    return <div className="text-center py-12 text-gray-500">Loading...</div>;

  const isVenueCoordinator = currentUser.subtype === "venue_coordinator";
  const isSportsDevOffice = currentUser.subtype === "sports_development_office";
  const isAccountantStaff =
    currentUser.subtype === "accountant" || currentUser.subtype === "accounting_staff";
  const isICTHead = ["ict_head", "ict_tech_head", "ict_supervisor"].includes(
    currentUser.subtype || "",
  );
  const isMechanicalEngineer = currentUser.subtype === "mechanical_engineer";
  const dashboardPageHeader = (subtitle: string) => (
    <PageHeader title={`${subtypeLabel} Overview`} subtitle={subtitle} />
  );

  // ── SPORTS DEVELOPMENT OFFICE DASHBOARD ──────────────────────────────────
  if (isSportsDevOffice) {
    return (
      <div className="space-y-6">
        {dashboardPageHeader("Sports Development Office · Sports Palace Venue Approval")}
        <div className="bg-gradient-to-r from-[#C41E3A] to-[#8B1538] rounded-2xl p-6 text-white">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-2xl font-bold">
              {currentUser.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-xl font-bold">{currentUser.name}</h2>
              <p className="text-white/80 text-sm">
                Sports Development Office · Sports Palace Venue Approval
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">{pendingApprovals}</div>
              <div className="text-xs text-white/70 mt-0.5">
                Sports Palace Requests Pending
              </div>
            </div>
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">Sports Palace</div>
              <div className="text-xs text-white/70 mt-0.5">Assigned Venue Scope</div>
            </div>
          </div>
        </div>
        <Card
          className={`border-2 ${pendingApprovals > 0 ? "border-amber-400 bg-amber-50" : "border-green-200 bg-green-50"}`}
        >
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              {pendingApprovals > 0 ? (
                <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
              ) : (
                <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
              )}
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900">
                  {pendingApprovals > 0
                    ? `${pendingApprovals} Sports Palace request${pendingApprovals > 1 ? "s" : ""} awaiting your review`
                    : "No pending Sports Palace requests — all clear!"}
                </p>
                <p className="text-sm text-gray-600 mt-0.5">
                  You review and co-approve reservation requests specifically for the Sports Palace venue.
                </p>
              </div>
            </div>
            <Button
              onClick={() => navigate("/approvals")}
              className={`mt-3 w-full text-white ${pendingApprovals > 0 ? "bg-amber-600 hover:bg-amber-700" : "bg-gray-500 hover:bg-gray-600"}`}
            >
              <Shield className="w-4 h-4 mr-2" />
              {pendingApprovals > 0
                ? `Review Sports Palace Requests (${pendingApprovals})`
                : "Go to Approvals"}
              <ChevronRight className="w-4 h-4 ml-auto" />
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── VENUE COORDINATOR DASHBOARD ──────────────────────────────────────────
  if (isVenueCoordinator) {
    return (
      <div className="space-y-6">
        {dashboardPageHeader(`Stage 3 Venue Coordinator · ${currentUser.department}`)}
        <div className="bg-gradient-to-r from-[#C41E3A] to-[#8B1538] rounded-2xl p-6 text-white">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-2xl font-bold">
              {currentUser.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-xl font-bold">{currentUser.name}</h2>
              <p className="text-white/80 text-sm">
                Venue Coordinator · {currentUser.department}
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">{pendingApprovals}</div>
              <div className="text-xs text-white/70 mt-0.5">
                Awaiting Your Review
              </div>
            </div>
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">Stage 3</div>
              <div className="text-xs text-white/70 mt-0.5">Your Position</div>
            </div>
          </div>
        </div>
        <Card
          className={`border-2 ${pendingApprovals > 0 ? "border-amber-400 bg-amber-50" : "border-green-200 bg-green-50"}`}
        >
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              {pendingApprovals > 0 ? (
                <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
              ) : (
                <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
              )}
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900">
                  {pendingApprovals > 0
                    ? `${pendingApprovals} request${pendingApprovals > 1 ? "s" : ""} awaiting your venue review`
                    : "No pending requests — all clear!"}
                </p>
                <p className="text-sm text-gray-600 mt-0.5">
                  As Stage 3 Venue Coordinator, you confirm facility
                  availability and scheduling before GBMO final approval.
                </p>
              </div>
            </div>
            <Button
              onClick={() => navigate("/approvals")}
              className={`mt-3 w-full text-white ${pendingApprovals > 0 ? "bg-amber-600 hover:bg-amber-700" : "bg-gray-500 hover:bg-gray-600"}`}
            >
              <Shield className="w-4 h-4 mr-2" />
              {pendingApprovals > 0
                ? `Review Requests (${pendingApprovals})`
                : "Go to Approvals"}
              <ChevronRight className="w-4 h-4 ml-auto" />
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── ICT HEAD DASHBOARD ──────────────────────────────────────────────────────
  if (isICTHead) {
    return (
      <div className="space-y-6">
        {dashboardPageHeader(`ICT Resource & Approval Management · ${currentUser.department}`)}
        <div className="bg-gradient-to-r from-blue-700 to-blue-900 rounded-2xl p-6 text-white">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-2xl font-bold">
              {currentUser.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-xl font-bold">{currentUser.name}</h2>
              <p className="text-white/80 text-sm">
                ICT Head · {currentUser.department}
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">ICT</div>
              <div className="text-xs text-white/70 mt-0.5">
                Resources Managed
              </div>
            </div>
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">7</div>
              <div className="text-xs text-white/70 mt-0.5">
                Equipment Types
              </div>
            </div>
          </div>
        </div>

        <Card className="border-2 border-blue-200 bg-blue-50">
          <CardContent className="pt-4 pb-4 space-y-3">
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900">
                  ICT Resource Management
                </p>
                <p className="text-sm text-gray-600 mt-0.5">
                  Oversee ICT equipment inventory, review and approve ICT resource requests, and coordinate technical support for campus events.
                </p>
              </div>
            </div>
            <Button
              onClick={() => navigate("/approvals")}
              className="w-full bg-[#C41E3A] hover:bg-[#a01830] text-white"
            >
              <CheckCircle className="w-4 h-4 mr-2" />
              ICT Approval Queue
              <ChevronRight className="w-4 h-4 ml-auto" />
            </Button>
            <Button
              onClick={() => navigate("/endorsements")}
              variant="outline"
              className="w-full border-purple-300 text-purple-700 hover:bg-purple-100"
            >
              <Users className="w-4 h-4 mr-2" />
              Endorse ICT Faculty/Staff Approver
              <ChevronRight className="w-4 h-4 ml-auto" />
            </Button>
            <Button
              onClick={() => navigate("/equipment")}
              className="w-full bg-blue-700 hover:bg-blue-800 text-white"
            >
              <Shield className="w-4 h-4 mr-2" />
              Manage ICT Inventory
              <ChevronRight className="w-4 h-4 ml-auto" />
            </Button>
            <Button
              onClick={() => navigate("/resource-calendar")}
              variant="outline"
              className="w-full border-blue-300 text-blue-700 hover:bg-blue-100"
            >
              <Calendar className="w-4 h-4 mr-2" />
              Resource Tracking Calendar
              <ChevronRight className="w-4 h-4 ml-auto" />
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-gray-700">
              Quick Reference
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-gray-600">
            <p>
              • <strong>Adding equipment:</strong> Use "+ Add Resource" (ICT
              category only)
            </p>
            <p>
              • <strong>Condition updates:</strong> Mark items as "Needs Repair"
              or "Out of Service" when damaged
            </p>
            <p>
              • <strong>Booking conflicts:</strong> Check Resource Calendar to
              see which events use ICT equipment
            </p>
            <p>
              • <strong>Low stock alerts:</strong> Items below minimum threshold
              are highlighted in red
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── ACCOUNTANT DASHBOARD ──────────────────────────────────────────────────
  if (isAccountantStaff) {
    return (
      <div className="space-y-6">
        {dashboardPageHeader(`Payment Verification · ${currentUser.department}`)}
        <div className="bg-gradient-to-r from-[#C41E3A] to-[#8B1538] rounded-2xl p-6 text-white">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-2xl font-bold">
              {currentUser.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-xl font-bold">{currentUser.name}</h2>
              <p className="text-white/80 text-sm">
                Accountant · {currentUser.department}
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">{pendingApprovals}</div>
              <div className="text-xs text-white/70 mt-0.5">
                Payments to Verify
              </div>
            </div>
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">Guest Only</div>
              <div className="text-xs text-white/70 mt-0.5">Your Workflow</div>
            </div>
          </div>
        </div>
        <Card
          className={`border-2 ${pendingApprovals > 0 ? "border-blue-400 bg-blue-50" : "border-green-200 bg-green-50"}`}
        >
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              {pendingApprovals > 0 ? (
                <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
              ) : (
                <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
              )}
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900">
                  {pendingApprovals > 0
                    ? `${pendingApprovals} guest payment${pendingApprovals > 1 ? "s" : ""} awaiting verification`
                    : "No pending payments to verify"}
                </p>
                <p className="text-sm text-gray-600 mt-0.5">
                  You verify payments for external guest reservations (Stage 4
                  in guest workflow). Go to Payment Verification to process OR
                  numbers and receipts.
                </p>
              </div>
            </div>
            <Button
              onClick={() => navigate("/payments")}
              className="mt-3 w-full bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Shield className="w-4 h-4 mr-2" />
              Go to Payment Verification
              <ChevronRight className="w-4 h-4 ml-auto" />
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── SAFETY OFFICER DASHBOARD ─────────────────────────────────────────────
  if (isSafetyOfficer) {
    return (
      <div className="space-y-6">
        {dashboardPageHeader(`Stage 1 Safety Compliance · ${currentUser.department}`)}
        <div className="bg-gradient-to-r from-[#C41E3A] to-[#8B1538] rounded-2xl p-6 text-white">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center">
              <Shield className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold">{currentUser.name}</h2>
              <p className="text-white/80 text-sm">
                Safety Officer · {currentUser.department}
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">{pendingApprovals}</div>
              <div className="text-xs text-white/70 mt-0.5">
                Awaiting Your Review
              </div>
            </div>
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">Stage 1</div>
              <div className="text-xs text-white/70 mt-0.5">Your Position</div>
            </div>
          </div>
        </div>

        {/* Approvals CTA */}
        <Card
          className={`border-2 ${pendingApprovals > 0 ? "border-amber-400 bg-amber-50" : "border-green-200 bg-green-50"}`}
        >
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              {pendingApprovals > 0 ? (
                <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
              ) : (
                <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
              )}
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900">
                  {pendingApprovals > 0
                    ? `${pendingApprovals} request${pendingApprovals > 1 ? "s" : ""} awaiting your safety compliance review`
                    : "No pending requests — all clear!"}
                </p>
                <p className="text-sm text-gray-600 mt-0.5">
                  As Stage 1 Safety Officer, you are the first approver. All new
                  requests must pass your safety compliance check before
                  proceeding.
                </p>
              </div>
            </div>
            <Button
              onClick={() => navigate("/approvals")}
              className={`mt-3 w-full text-white ${pendingApprovals > 0 ? "bg-amber-600 hover:bg-amber-700" : "bg-gray-500 hover:bg-gray-600"}`}
            >
              <Shield className="w-4 h-4 mr-2" />
              {pendingApprovals > 0
                ? `Review Pending Requests (${pendingApprovals})`
                : "Go to Approvals"}
              <ChevronRight className="w-4 h-4 ml-auto" />
            </Button>
          </CardContent>
        </Card>

        {/* Workflow overview */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="w-5 h-5 text-[#C41E3A]" />
              Approval Workflow — Your Role
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-gray-600 space-y-3">
            {[
              {
                step: 1,
                label: "Safety Officer (You)",
                desc: "Reviews safety compliance",
                active: true,
              },
              {
                step: 2,
                label: "Dean / Department Head",
                desc: "Academic approval",
              },
              {
                step: 3,
                label: "Venue Coordinator",
                desc: "Facility scheduling",
              },
              {
                step: 4,
                label: "GBMO Superintendent",
                desc: "Final admin approval",
              },
              {
                step: 5,
                label: "VP for Administration",
                desc: "Final sign-off",
              },
            ].map((item) => (
              <div key={item.step} className="flex items-start gap-3">
                <span
                  className={`w-6 h-6 rounded-full text-xs flex items-center justify-center font-bold flex-shrink-0 mt-0.5 ${item.active ? "bg-[#C41E3A] text-white" : "bg-gray-200 text-gray-600"}`}
                >
                  {item.step}
                </span>
                <div>
                  <p
                    className={`font-medium ${item.active ? "text-[#C41E3A]" : "text-gray-700"}`}
                  >
                    {item.label}
                  </p>
                  <p className="text-xs text-gray-500">{item.desc}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── MECHANICAL ENGINEER (STANDBY GENERATOR SIGNATORY) DASHBOARD ───────────
  if (isMechanicalEngineer) {
    return (
      <div className="space-y-6">
        {dashboardPageHeader("Mechanical Engineer · Standby Generator Signatory")}
        <div className="bg-gradient-to-r from-[#C41E3A] to-[#8B1538] rounded-2xl p-6 text-white">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-2xl font-bold">
              {currentUser.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-xl font-bold">{currentUser.name}</h2>
              <p className="text-white/80 text-sm">
                Mechanical Engineer · Standby Generator Approval &amp; Sign-off
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">{pendingApprovals}</div>
              <div className="text-xs text-white/70 mt-0.5">
                Generator Requests Pending
              </div>
            </div>
            <div className="bg-white/10 rounded-xl p-3 text-center">
              <div className="text-2xl font-bold">Stage 1</div>
              <div className="text-xs text-white/70 mt-0.5">
                Standby Generator Clearance
              </div>
            </div>
          </div>
        </div>
        <Card>
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-gray-900">Generator Signatory Queue</h3>
              <p className="text-xs sm:text-sm text-gray-600 mt-0.5">
                Review facility reservations requesting a Standby Generator before GBMO final sign-off.
              </p>
            </div>
            <Button
              onClick={() => onNavigate("approvals")}
              className="bg-[#C41E3A] hover:bg-[#A01830] text-white shrink-0"
            >
              {pendingApprovals > 0
                ? `Review Pending Requests (${pendingApprovals})`
                : "Go to Approvals"}
              <ChevronRight className="w-4 h-4 ml-2" />
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── SUPPORT STAFF DASHBOARD ───────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {dashboardPageHeader(`${subtypeLabel} · Assigned Events & Schedule`)}
      <div className="bg-gradient-to-r from-[#C41E3A] to-[#8B1538] rounded-2xl p-6 text-white">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-2xl font-bold">
            {currentUser.name.charAt(0)}
          </div>
          <div>
            <h2 className="text-xl font-bold">{currentUser.name}</h2>
            <p className="text-white/80 text-sm">
              {subtypeLabel} · {currentUser.department}
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-4">
          <div className="bg-white/10 rounded-xl p-3 text-center">
            <div className="text-2xl font-bold">{upcoming.length}</div>
            <div className="text-xs text-white/70 mt-0.5">Upcoming Events</div>
          </div>
          <div className="bg-white/10 rounded-xl p-3 text-center">
            <div className="text-2xl font-bold">
              {assignments.filter((a) => a.status === "approved").length}
            </div>
            <div className="text-xs text-white/70 mt-0.5">Confirmed</div>
          </div>
          <div className="bg-white/10 rounded-xl p-3 text-center">
            <div className="text-2xl font-bold">{past.length}</div>
            <div className="text-xs text-white/70 mt-0.5">Completed</div>
          </div>
        </div>
      </div>

      {/* Only show notification-only banner for genuine support staff */}
      {isLabCustodian ? (
        <Card className="border-indigo-200 bg-indigo-50">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              <Bell className="w-5 h-5 text-indigo-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-semibold text-indigo-950">
                  Receiving &amp; Coordination Copy Only (Non-Approver — Lab Access &amp; Internet)
                </p>
                <p className="text-sm text-indigo-800 mt-0.5">
                  Covers Computer Laboratories GH 20, 22, 23, 26, 27, 28, 32, 34, 35, AMS, and AM. You automatically receive digital schedule copies separating upcoming vs. completed events. No approval signature is required from your office; use incident notes below to log defective PCs (ICT Technical) or damaged/missing lab items.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : !["safety_officer", "venue_coordinator", "accountant", "accounting_staff"].includes(
        currentUser.subtype || "",
      ) && (
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              <Bell className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-blue-900">
                  Notification-Only Role
                </p>
                <p className="text-sm text-blue-700 mt-0.5">
                  As {subtypeLabel}, you are automatically notified when your
                  services are required for an event. No approval action is
                  needed from you — just show up and be ready!
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#C41E3A]" /> Upcoming Assignments
          </CardTitle>
          <CardDescription>
            Events where your services are required
          </CardDescription>
        </CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <CheckCircle className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No upcoming assignments</p>
              <p className="text-sm mt-1">
                You'll be notified here when your services are needed
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {upcoming.map((event) => {
                const start = new Date(event.timeStart);
                const end = new Date(event.timeEnd);
                const matchingPersonnel = (event.personnel || []).filter(
                  (p: any) =>
                    currentUser.subtype === "head_of_staff"
                      ? true
                      : p.role === currentUser.subtype,
                );
                const isNoteOpen = openNoteReservationId === event.id;
                return (
                  <div
                    key={event.id}
                    className="flex gap-4 p-4 border rounded-xl hover:bg-gray-50 transition"
                  >
                    <div className="flex-shrink-0 w-14 h-14 bg-[#C41E3A]/10 rounded-xl flex flex-col items-center justify-center">
                      <span className="text-xs font-semibold text-[#C41E3A]">
                        {start.toLocaleDateString("en-US", { month: "short" })}
                      </span>
                      <span className="text-xl font-bold text-[#C41E3A]">
                        {start.getDate()}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-semibold text-gray-900 truncate">
                          {event.purpose}
                        </h4>
                        <Badge
                          className={getStatusColor(event.status)}
                          variant="secondary"
                        >
                          {event.status}
                        </Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-3 text-sm text-gray-600">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {event.facility?.name}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {start.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}{" "}
                          –{" "}
                          {end.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {event.expectedAttendees} attendees
                        </span>
                      </div>

                      {Array.isArray(event.requestedAmenities) && event.requestedAmenities.length > 0 && (
                        <div className="mt-2.5 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1">
                          <p className="text-[11px] font-semibold text-emerald-900">
                            Built-In Venue Amenities Requested to Prepare / Use:
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {event.requestedAmenities.map((amenity: string, idx: number) => (
                              <Badge
                                key={`${event.id}-amenity-${idx}`}
                                variant="secondary"
                                className="bg-white text-emerald-800 border border-emerald-200 text-xs"
                              >
                                {amenity}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {(isSupportUnitHead || isLabCustodian) && (
                        <div className="mt-3 pt-3 border-t border-gray-100 space-y-3">
                          {matchingPersonnel.map((p: any) => {
                            const assignedList = parseAssignedNames(p.assignedNames);
                            const countText =
                              p.maxStaff && p.maxStaff !== p.minStaff
                                ? `${p.minStaff}–${p.maxStaff}`
                                : `${p.minStaff || 1}`;
                            return (
                              <div
                                key={p.id}
                                className="rounded-lg bg-gray-50 border border-gray-200 p-3 space-y-2"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 text-xs font-semibold text-gray-800">
                                    <UserCheck className="w-3.5 h-3.5 text-[#C41E3A]" />
                                    <span>
                                      {SUBTYPE_LABELS[p.role] || p.role.replace(/_/g, " ")} · Requested: {countText} staff
                                    </span>
                                  </div>
                                  {p.assignedBy && (
                                    <span className="text-[11px] text-gray-500">
                                      Assigned by {p.assignedBy}
                                    </span>
                                  )}
                                </div>

                                {assignedList.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {assignedList.map((name, idx) => (
                                      <Badge
                                        key={`${p.id}-${idx}`}
                                        variant="secondary"
                                        className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs"
                                      >
                                        {name}
                                      </Badge>
                                    ))}
                                  </div>
                                )}

                                <div className="space-y-2">
                                  {(() => {
                                    const minReq = Math.max(1, p.minStaff || 1);
                                    const maxReq: number | null = p.maxStaff ? Number(p.maxStaff) : null;
                                    const currentSlots =
                                      staffInputs[p.id] ||
                                      buildInitialStaffSlots(p.assignedNames, minReq);
                                    const canAddSlot = !maxReq || currentSlots.length < maxReq;

                                    return (
                                      <>
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                          <label className="text-[11px] font-medium text-gray-600 block">
                                            Assign Staff Names — Enter one full name per field
                                          </label>
                                          {canAddSlot && (
                                            <Button
                                              type="button"
                                              size="sm"
                                              variant="outline"
                                              className="h-6 px-2 text-[11px] bg-white"
                                              onClick={() =>
                                                setStaffInputs((prev) => ({
                                                  ...prev,
                                                  [p.id]: [...currentSlots, ""],
                                                }))
                                              }
                                            >
                                              <Plus className="w-3 h-3 mr-1" />
                                              Add Staff
                                            </Button>
                                          )}
                                        </div>

                                        <div className="space-y-1.5">
                                          {currentSlots.map((slotVal, slotIdx) => (
                                            <div key={`${p.id}-slot-${slotIdx}`} className="flex items-center gap-2">
                                              <span className="text-[11px] font-medium text-gray-500 w-14 shrink-0">
                                                Staff #{slotIdx + 1}
                                              </span>
                                              <Input
                                                value={slotVal}
                                                onChange={(e) => {
                                                  const nextVal = e.target.value;
                                                  setStaffInputs((prev) => {
                                                    const base =
                                                      prev[p.id] ||
                                                      buildInitialStaffSlots(p.assignedNames, minReq);
                                                    const updated = [...base];
                                                    updated[slotIdx] = nextVal;
                                                    return { ...prev, [p.id]: updated };
                                                  });
                                                }}
                                                placeholder={`Full name of Staff #${slotIdx + 1} (e.g. Juan Dela Cruz)`}
                                                className="h-8 text-xs bg-white flex-1"
                                              />
                                              {currentSlots.length > minReq && (
                                                <Button
                                                  type="button"
                                                  size="icon"
                                                  variant="ghost"
                                                  aria-label={`Remove Staff #${slotIdx + 1}`}
                                                  className="h-8 w-8 text-gray-400 hover:text-red-600 shrink-0"
                                                  onClick={() =>
                                                    setStaffInputs((prev) => {
                                                      const base =
                                                        prev[p.id] ||
                                                        buildInitialStaffSlots(p.assignedNames, minReq);
                                                      return {
                                                        ...prev,
                                                        [p.id]: base.filter((_, i) => i !== slotIdx),
                                                      };
                                                    })
                                                  }
                                                >
                                                  <X className="w-3.5 h-3.5" />
                                                </Button>
                                              )}
                                            </div>
                                          ))}
                                        </div>

                                        <div className="flex justify-end pt-1">
                                          <Button
                                            type="button"
                                            size="sm"
                                            disabled={savingPersonnelId === p.id}
                                            onClick={() =>
                                              handleSaveAssignedStaff(p.id, minReq, maxReq)
                                            }
                                            className="h-8 px-3 text-xs bg-[#C41E3A] hover:bg-[#a01830] text-white"
                                          >
                                            {savingPersonnelId === p.id ? "Saving..." : "Save Assigned Staff"}
                                          </Button>
                                        </div>
                                      </>
                                    );
                                  })()}
                                </div>
                              </div>
                            );
                          })}

                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                if (isNoteOpen) {
                                  setOpenNoteReservationId(null);
                                  setNoteMessage("");
                                } else {
                                  setOpenNoteReservationId(event.id);
                                  setNoteKind("heads-up");
                                  setNoteMessage("");
                                }
                              }}
                              className="h-8 text-xs border-amber-300 text-amber-800 hover:bg-amber-50"
                            >
                              <MessageSquarePlus className="w-3.5 h-3.5 mr-1.5" />
                              {isNoteOpen ? "Close Heads-Up Note" : "Post Heads-Up Note"}
                            </Button>
                            {canMarkCleared && ["approved", "confirmed"].includes(event.status) && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={clearingId === event.id}
                                onClick={() => handleMarkCleared(event.id)}
                                className="h-8 text-xs border-violet-300 text-violet-700 hover:bg-violet-50"
                              >
                                <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                                {clearingId === event.id ? "Clearing..." : "Mark as Cleared"}
                              </Button>
                            )}
                          </div>

                          {isNoteOpen && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 space-y-2.5">
                              <div className="flex items-center gap-2">
                                <label className="text-xs font-medium text-gray-700">
                                  Note Type:
                                </label>
                                <select
                                  value={noteKind}
                                  onChange={(e) =>
                                    setNoteKind(e.target.value as "heads-up" | "damage")
                                  }
                                  className="h-7 rounded-md border border-gray-300 bg-white px-2 text-xs"
                                >
                                  <option value="heads-up">Heads-Up Alert</option>
                                  <option value="damage">Damage / Equipment Issue</option>
                                </select>
                              </div>
                              <Textarea
                                value={noteMessage}
                                onChange={(e) => setNoteMessage(e.target.value)}
                                placeholder="Alert GBMO or the requester about staffing or equipment issues before the event..."
                                className="min-h-[70px] text-xs bg-white"
                              />
                              <div className="flex justify-end gap-2">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setOpenNoteReservationId(null);
                                    setNoteMessage("");
                                  }}
                                  className="h-7 text-xs"
                                >
                                  Cancel
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={postingNote}
                                  onClick={() => handlePostHeadsUpNote(event.id)}
                                  className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white"
                                >
                                  {postingNote ? "Posting..." : "Send Note"}
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {past.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-gray-500">Past Assignments</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {past.slice(0, 5).map((event) => (
                <div
                  key={event.id}
                  className="flex items-center justify-between p-3 border rounded-lg opacity-60"
                >
                  <div>
                    <span className="font-medium text-sm">{event.purpose}</span>
                    <span className="text-sm text-gray-500 ml-3">
                      {event.facility?.name}
                    </span>
                    <span className="text-sm text-gray-400 ml-3">
                      {new Date(event.timeStart).toLocaleDateString()}
                    </span>
                  </div>
                  <Badge variant="outline">Done</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
