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
  accountant: "Accountant",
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

export function StaffDashboard({ currentUser }: StaffDashboardProps) {
  const [assignments, setAssignments] = useState<any[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const isSafetyOfficer = currentUser.subtype === "safety_officer";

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
          currentUser.subtype === "accountant"
        ) {
          // Determine which roleType we're looking for
          const myRoleType =
            currentUser.subtype === "safety_officer"
              ? "safety-officer"
              : currentUser.subtype === "venue_coordinator"
                ? "venue-coordinator"
                : currentUser.subtype === "sports_development_office"
                  ? "sports-development-office"
                  : "accountant";

          const waiting = data.filter((b: any) => {
            if (b.status !== "pending") return false;
            const stages = b.workflowStages || [];
            return stages.some(
              (s: any) =>
                s.status === "pending" &&
                (s.roleType === myRoleType ||
                  (s.stageName || "")
                    .toLowerCase()
                    .includes(currentUser.subtype!.replace(/_/g, " "))),
            );
          });
          setPendingApprovals(waiting.length);
        } else {
          const mySubtype = currentUser.subtype;
          const relevant = data.filter((b: any) => {
            if (!b.personnel || !Array.isArray(b.personnel)) return false;
            return b.personnel.some((p: any) => p.role === mySubtype);
          });
          setAssignments(relevant);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [currentUser.subtype]);

  const now = new Date();
  const upcoming = assignments.filter(
    (a) => new Date(a.timeEnd) >= now && a.status === "approved",
  );
  const past = assignments.filter(
    (a) => new Date(a.timeEnd) < now && a.status === "approved",
  );
  const subtypeLabel =
    SUBTYPE_LABELS[currentUser.subtype || ""] || "Support Staff";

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
  const isAccountantStaff = currentUser.subtype === "accountant";
  const isICTHead = currentUser.subtype === "ict_head";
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
                  You manage Sound Systems, Projectors, Computers, Microphones,
                  LED Wall, Printers, and Projection Screens. Physical resources
                  (chairs, tables, ACs) are handled by GBMO.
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
      {!["safety_officer", "venue_coordinator", "accountant"].includes(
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
