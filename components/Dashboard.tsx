import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
import { isSameDepartment, getRequesterDepartment } from "../lib/departmentUtils";
import { useState, useEffect } from "react";
import {
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Plus,
  BookOpen,
  Ban,
  BarChart3,
  FileText,
  CheckSquare,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import type { User, Page } from "../App";

interface DashboardProps {
  currentUser: User;
  onNavigate: (page: Page) => void;
}

export function Dashboard({ currentUser, onNavigate }: DashboardProps) {
  const [requests, setRequests] = useState<any[]>([]);

  useEffect(() => {
    fetchWithAuth("/api/bookings")
      .then((res) => res.json())
      .then((data) => {
        if (!Array.isArray(data)) {
          setRequests([]);
          return;
        }
        const formatted = data.map((b: any) => ({
          ...b,
          userEmail: b.user?.email || "",
          userName: b.user?.name || "",
          facility: b.facility?.name || "",
          requestingDepartment: b.user?.department || "",
          date: b.timeStart,
          status: b.status || "pending",
          workflowStages: b.workflowStages || [],
        }));
        // Store all formatted data for computations
        setRequests(formatted);
      })
      .catch((err) => console.error(err));
  }, []);

  const [facilitiesCount, setFacilitiesCount] = useState(0);
  const [usersCount, setUsersCount] = useState(0);

  useEffect(() => {
    fetchWithAuth("/api/facilities")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d)) setFacilitiesCount(d.length);
      })
      .catch(() => {});
  }, []);

  // 1. Calculate my own requests
  const myRequests = requests.filter(
    (r: any) => r.userEmail === currentUser.email,
  );

  const stats = {
    total: myRequests.length,
    pending: myRequests.filter((r: any) => r.status === "pending").length,
    approved: myRequests.filter((r: any) => r.status === "approved").length,
    rejected: myRequests.filter((r: any) => r.status === "rejected").length,
  };

  // 2. Calculate pending approvals for me
  // Mimics the logic in FacultyApprovals.tsx / AdminApprovals.tsx
  const isSafetyOfficer =
    currentUser.role === "staff" && currentUser.subtype === "safety_officer";
  const isAccountant =
    currentUser.role === "staff" &&
    ["accountant", "accounting_staff"].includes(currentUser.subtype || "");
  const isVenueCoord =
    currentUser.role === "staff" && currentUser.subtype === "venue_coordinator";
  const isVPAdmin = currentUser.subtype === "vp_administration";
  const isSportsDevelopmentOffice =
    currentUser.subtype === "sports_development_office";
  const isGBMO = currentUser.subtype === "gbmo";

  const getMyStage = (request: any) => {
    const stages = request.workflowStages || [];
    const userEmailLower = (currentUser.email || "").toLowerCase();
    if (isSportsDevelopmentOffice) {
      return stages.find(
        (s: any) =>
          s.status === "pending" && s.roleType === "sports-development-office",
      );
    }
    if (currentUser.role === "admin") {
      if (isVPAdmin)
        return stages.find(
          (s: any) =>
            s.status === "pending" &&
            (s.roleType === "vp-admin" || s.roleType === "final-admin-final"),
        );
      if (isGBMO)
        return stages.find(
          (s: any) =>
            s.status === "pending" &&
            (s.roleType === "final-admin" || s.roleType === "sports-development-office"),
        );
      return stages.find((s: any) => s.status === "pending");
    }
    if (isSafetyOfficer) {
      return stages.find(
        (s: any) => s.status === "pending" && s.roleType === "safety-officer",
      );
    }
    if (isVenueCoord) {
      return stages.find(
        (s: any) =>
          s.status === "pending" &&
          (s.roleType === "venue-coordinator" ||
            (s.stageName || "").toLowerCase().includes("venue")),
      );
    }
    if (isAccountant) {
      return stages.find(
        (s: any) =>
          s.status === "pending" &&
          (s.roleType === "accountant" || s.roleType === "accountant-revalidation"),
      );
    }
    if (currentUser.role === "faculty") {
      const isEndorsedReplacement = Boolean(
        request.endorsedAdviserEmail &&
          request.endorsedAdviserEmail.toLowerCase() === userEmailLower,
      );
      const isNamedAdviser = Boolean(
        request.adviserEmail &&
          request.adviserEmail.toLowerCase() === userEmailLower,
      );
      if (isEndorsedReplacement || isNamedAdviser) {
        const adviserStage = stages.find(
          (s: any) =>
            s.status === "pending" &&
            (s.roleType === "organization-adviser" ||
              (s.stageName || "").toLowerCase().includes("organization adviser")),
        );
        if (adviserStage) return adviserStage;
      }
      if (currentUser.subtype === "advisor") {
        const adviserStage = stages.find(
          (s: any) =>
            s.status === "pending" &&
            (s.roleType === "organization-adviser" ||
              (s.stageName || "").toLowerCase().includes("organization adviser")),
        );
        if (!adviserStage) return null;
        if (request.adviserEmail || request.endorsedAdviserEmail) {
          return isEndorsedReplacement || isNamedAdviser ? adviserStage : null;
        }
        let adviserOrgs: string[] = [];
        try {
          const parsed = currentUser.organizations ? JSON.parse(currentUser.organizations) : [];
          if (Array.isArray(parsed)) {
            adviserOrgs = parsed.map((o: any) => String(o).toLowerCase().trim()).filter(Boolean);
          }
        } catch {}
        if (adviserOrgs.length === 0) return adviserStage;
        const reqOrg = (request.requestingOrg || request.user?.organization || "").toLowerCase();
        const approverDept = currentUser.endorsedByDepartment || currentUser.department;
        const requesterDept = getRequesterDepartment(request);
        const matchesOrg = Boolean(
          reqOrg && adviserOrgs.some((o) => reqOrg.includes(o) || o.includes(reqOrg)),
        );
        const matchesDept = Boolean(
          approverDept && requesterDept && isSameDepartment(approverDept, requesterDept),
        );
        return matchesOrg || matchesDept ? adviserStage : null;
      }
      const approverDept = currentUser.endorsedByDepartment || currentUser.department;
      const requesterDept = getRequesterDepartment(request);
      if (!isSameDepartment(approverDept, requesterDept)) {
        return null;
      }
      return stages.find(
        (s: any) =>
          s.status === "pending" &&
          (s.roleType === "initial-faculty" ||
            (s.stageName || "").toLowerCase().includes("dean") ||
            (s.stageName || "").toLowerCase().includes("sac") ||
            (s.stageName || "").toLowerCase().includes("faculty")),
      );
    }
    return null;
  };

  const isMyTurn = (request: any) => {
    // Treat 'confirmed' as part of the active pipeline (for Stage 6/7)
    if (request.status !== "pending" && request.status !== "confirmed")
      return false;
    const stage = getMyStage(request);
    return stage && stage.status === "pending";
  };

  const pendingApprovalsCount = requests.filter(
    (r) => (r.status === "pending" || r.status === "confirmed") && isMyTurn(r),
  ).length;

  const adminStats = {
    totalRequests: requests.length,
    pendingApprovals: pendingApprovalsCount,
    facilities: facilitiesCount,
    activeUsers: usersCount || 7,
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Formal Overview Header */}
      <PageHeader
        title="Analytics Overview"
        subtitle={
          currentUser.role === "admin"
            ? "Campus reservation metrics, approval workload, and facility overview"
            : currentUser.role === "guest"
              ? "Overview of your event proposals, bookings, and payment status"
              : currentUser.role === "faculty" && currentUser.subtype === "advisor"
                ? "Summary of your organization's pending reviews and personal reservation requests"
                : currentUser.role === "faculty"
                  ? "Summary of your facility reservation requests and pending departmental approvals"
                  : "Summary of your facility reservation requests and approval status"
        }
      />

      {/* Quick Actions */}
      {currentUser.role !== "admin" && (
        <Card className="bg-gradient-to-br from-[#C41E3A] to-[#8B1538] text-white border-0 py-0">
          <CardContent className="p-4 sm:p-6 [&:last-child]:pb-4 sm:[&:last-child]:pb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-white mb-1 sm:mb-2">
                  {currentUser.role === "guest"
                    ? "Need to reserve a facility for your event?"
                    : "Need to reserve a facility?"}
                </h3>
                <p className="text-white/90 text-xs sm:text-sm">
                  {currentUser.role === "guest"
                    ? "Submit a proposal and receive payment details after approval"
                    : "Submit a new request in just a few clicks"}
                </p>
              </div>
              <Button
                onClick={() => onNavigate("request")}
                className="bg-white text-[#C41E3A] hover:bg-gray-100 self-start sm:self-auto shrink-0"
              >
                <Plus className="w-4 h-4 mr-2" />
                New Request
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 2xl:grid-cols-4 gap-2.5 sm:gap-4">
        {currentUser.role === "admin" ? (
          <>
            <Card>
              <CardHeader className="pb-1 sm:pb-2">
                <CardDescription className="text-xs sm:text-sm">Total Requests</CardDescription>
                <CardTitle className="text-2xl sm:text-3xl font-bold">
                  {adminStats.totalRequests}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-600">
                  <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>This month</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1 sm:pb-2">
                <CardDescription className="text-xs sm:text-sm">Pending Approvals</CardDescription>
                <CardTitle className="text-2xl sm:text-3xl font-bold text-[#C41E3A]">
                  {adminStats.pendingApprovals}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-600">
                  <AlertCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>Needs attention</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1 sm:pb-2">
                <CardDescription className="text-xs sm:text-sm">Active Facilities</CardDescription>
                <CardTitle className="text-2xl sm:text-3xl font-bold">
                  {adminStats.facilities}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-600">
                  <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>Available for booking</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1 sm:pb-2">
                <CardDescription className="text-xs sm:text-sm">Active Users</CardDescription>
                <CardTitle className="text-2xl sm:text-3xl font-bold">
                  {adminStats.activeUsers}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-600">
                  <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>Registered</span>
                </div>
              </CardContent>
            </Card>
          </>
        ) : (
          <>
            <Card>
              <CardHeader className="pb-1 sm:pb-2">
                <CardDescription className="text-xs sm:text-sm">Total Requests</CardDescription>
                <CardTitle className="text-2xl sm:text-3xl font-bold">{stats.total}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-600">
                  <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>All time</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1 sm:pb-2">
                <CardDescription className="text-xs sm:text-sm">Pending</CardDescription>
                <CardTitle className="text-2xl sm:text-3xl font-bold text-[#C41E3A]">
                  {stats.pending}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-600">
                  <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>Awaiting review</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1 sm:pb-2">
                <CardDescription className="text-xs sm:text-sm">Approved</CardDescription>
                <CardTitle className="text-2xl sm:text-3xl font-bold text-green-600">
                  {stats.approved}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-600">
                  <CheckCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>Confirmed</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1 sm:pb-2">
                <CardDescription className="text-xs sm:text-sm">Rejected</CardDescription>
                <CardTitle className="text-2xl sm:text-3xl font-bold text-gray-600">
                  {stats.rejected}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-600">
                  <XCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>Not approved</span>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Recent Requests */}
      {currentUser.role !== "admin" && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Requests</CardTitle>
            <CardDescription>
              Your latest facility reservation requests
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {myRequests.slice(0, 5).map((request: any) => (
                <div
                  key={request.id}
                  className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h4>{request.facility}</h4>
                      <Badge
                        variant={
                          request.status === "approved"
                            ? "default"
                            : request.status === "pending"
                              ? "secondary"
                              : "outline"
                        }
                        className={
                          request.status === "approved"
                            ? "bg-green-100 text-green-800 hover:bg-green-100"
                            : request.status === "pending"
                              ? "bg-yellow-100 text-yellow-800 hover:bg-yellow-100"
                              : request.status === "expired"
                                ? "bg-zinc-200 text-zinc-800 hover:bg-zinc-200"
                                : request.status === "cancelled"
                                  ? "bg-slate-200 text-slate-800 hover:bg-slate-200"
                                  : "bg-red-100 text-red-800 hover:bg-red-100"
                        }
                      >
                        {request.status === "cancelled"
                          ? "Cancelled by User"
                          : request.status.charAt(0).toUpperCase() +
                            request.status.slice(1)}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-gray-600">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        <span>
                          {new Date(request.date).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-gray-600 mt-1">
                      {request.purpose}
                    </p>
                  </div>
                </div>
              ))}
              {myRequests.length === 0 && (
                <p className="text-sm text-gray-500 py-4 text-center">
                  No recent requests found.
                </p>
              )}
            </div>
            <Button
              onClick={() => onNavigate("tracking")}
              variant="outline"
              className="w-full mt-4"
            >
              View All Requests
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Faculty/Staff Quick Links */}
      {(currentUser.role === "faculty" || currentUser.role === "staff") && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card
            className="cursor-pointer hover:shadow-lg transition-shadow"
            onClick={() => onNavigate("approvals")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate("approvals");
              }
            }}
            tabIndex={0}
            role="button"
            aria-label="Navigate to pending approvals"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckSquare className="w-5 h-5 text-[#C41E3A]" />
                Pending Approvals
              </CardTitle>
              <CardDescription>
                Review and approve facility requests
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl">
                {pendingApprovalsCount} requests waiting
              </p>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer hover:shadow-lg transition-shadow"
            onClick={() => onNavigate("tracking")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate("tracking");
              }
            }}
            tabIndex={0}
            role="button"
            aria-label="Navigate to my requests"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#C41E3A]" />
                My Requests
              </CardTitle>
              <CardDescription>
                Track your facility reservations
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl">{stats.total} total requests</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Admin Quick Actions Banner */}
      {currentUser.role === "admin" && (
        <Card className="bg-gradient-to-br from-[#C41E3A] to-[#8B1538] text-white border-0">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-white mb-2">Administrator Controls</h3>
                <p className="text-white/90 text-sm">
                  Manage facilities, approvals, and system settings
                </p>
              </div>
              <Button
                onClick={() => onNavigate("request")}
                className="bg-white text-[#C41E3A] hover:bg-gray-100"
              >
                <Plus className="w-4 h-4 mr-2" />
                New Request
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Admin Quick Links */}
      {currentUser.role === "admin" && (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
          <Card
            className="cursor-pointer hover:shadow-lg transition-shadow border-l-4 border-l-[#C41E3A]"
            onClick={() => onNavigate("approvals")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate("approvals");
              }
            }}
            tabIndex={0}
            role="button"
            aria-label="Navigate to pending approvals"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div className="p-2 bg-[#C41E3A]/10 rounded-lg">
                  <CheckCircle className="w-5 h-5 text-[#C41E3A]" />
                </div>
                Pending Approvals
              </CardTitle>
              <CardDescription>
                Review and approve facility requests
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl">{adminStats.pendingApprovals}</p>
              <p className="text-sm text-gray-500 mt-1">requests waiting</p>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer hover:shadow-lg transition-shadow border-l-4 border-l-blue-500"
            onClick={() => onNavigate("bookings")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate("bookings");
              }
            }}
            tabIndex={0}
            role="button"
            aria-label="Navigate to all bookings"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <BookOpen className="w-5 h-5 text-blue-600" />
                </div>
                All Bookings
              </CardTitle>
              <CardDescription>
                Monitor all facility reservations
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl">{adminStats.totalRequests}</p>
              <p className="text-sm text-gray-500 mt-1">total bookings</p>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer hover:shadow-lg transition-shadow border-l-4 border-l-orange-500"
            onClick={() => onNavigate("blocking")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate("blocking");
              }
            }}
            tabIndex={0}
            role="button"
            aria-label="Navigate to block dates"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div className="p-2 bg-orange-100 rounded-lg">
                  <Ban className="w-5 h-5 text-orange-600" />
                </div>
                Block Dates
              </CardTitle>
              <CardDescription>Manage maintenance and closures</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl">—</p>
              <p className="text-sm text-gray-500 mt-1">manage blocks</p>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer hover:shadow-lg transition-shadow border-l-4 border-l-purple-500"
            onClick={() => onNavigate("reports")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate("reports");
              }
            }}
            tabIndex={0}
            role="button"
            aria-label="Navigate to reports"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div className="p-2 bg-purple-100 rounded-lg">
                  <BarChart3 className="w-5 h-5 text-purple-600" />
                </div>
                Reports
              </CardTitle>
              <CardDescription>View facility usage statistics</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl">{adminStats.totalRequests}</p>
              <p className="text-sm text-gray-500 mt-1">this month</p>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer hover:shadow-lg transition-shadow border-l-4 border-l-green-500"
            onClick={() => onNavigate("calendar")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate("calendar");
              }
            }}
            tabIndex={0}
            role="button"
            aria-label="Navigate to calendar"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div className="p-2 bg-green-100 rounded-lg">
                  <Calendar className="w-5 h-5 text-green-600" />
                </div>
                Calendar
              </CardTitle>
              <CardDescription>View facility schedule</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl">{adminStats.facilities}</p>
              <p className="text-sm text-gray-500 mt-1">facilities available</p>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer hover:shadow-lg transition-shadow border-l-4 border-l-gray-500"
            onClick={() => onNavigate("users")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate("users");
              }
            }}
            tabIndex={0}
            role="button"
            aria-label="Navigate to user management"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div className="p-2 bg-gray-100 rounded-lg">
                  <CheckCircle className="w-5 h-5 text-gray-600" />
                </div>
                User Management
              </CardTitle>
              <CardDescription>Manage system users</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl">{adminStats.activeUsers}</p>
              <p className="text-sm text-gray-500 mt-1">active users</p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
