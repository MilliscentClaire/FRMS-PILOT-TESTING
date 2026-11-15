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
import {
  BarChart3,
  Calendar,
  CheckCircle,
  XCircle,
  Clock,
  TrendingUp,
  Building2,
  Users,
  Package,
  AlertTriangle,
  Cpu,
} from "lucide-react";
import type { User } from "../App";

interface ReportsProps {
  currentUser: User;
}

export function Reports({ currentUser }: ReportsProps) {
  const [bookings, setBookings] = useState<any[]>([]);
  const [facilities, setFacilities] = useState<any[]>([]);
  const [resources, setResources] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchWithAuth("/api/bookings")
        .then((r) => r.json())
        .catch(() => []),
      fetchWithAuth("/api/facilities")
        .then((r) => r.json())
        .catch(() => []),
      fetchWithAuth("/api/resources")
        .then((r) => r.json())
        .catch(() => []),
    ])
      .then(([b, f, r]) => {
        setBookings(Array.isArray(b) ? b : []);
        setFacilities(Array.isArray(f) ? f : []);
        setResources(Array.isArray(r) ? r : []);
      })
      .finally(() => setLoading(false));
  }, []);

  const totalRequests = bookings.length;
  const approved = bookings.filter((b) => b.status === "approved").length;
  const rejected = bookings.filter((b) => b.status === "rejected").length;
  const expired = bookings.filter((b) => b.status === "expired").length;
  const cancelled = bookings.filter((b) => b.status === "cancelled").length;
  const pending = bookings.filter((b) => b.status === "pending").length;
  const approvalRate =
    totalRequests > 0 ? Math.round((approved / totalRequests) * 100) : 0;

  // Facility usage breakdown
  const facilityUsage = facilities
    .map((f) => {
      const count = bookings.filter(
        (b) => b.facilityId === f.id || b.facility?.name === f.name,
      ).length;
      return { name: f.name, count, type: f.type };
    })
    .sort((a, b) => b.count - a.count);

  // Monthly distribution (last 6 months)
  const now = new Date();
  const monthlyData = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    const monthStr = d.toLocaleDateString("en-US", {
      month: "short",
      year: "2-digit",
    });
    const count = bookings.filter((b) => {
      const bd = new Date(b.timeStart || b.createdAt);
      return (
        bd.getMonth() === d.getMonth() && bd.getFullYear() === d.getFullYear()
      );
    }).length;
    return { month: monthStr, count };
  });

  // Activity type breakdown
  const activityTypes: Record<string, number> = {};
  bookings.forEach((b) => {
    const type = b.activityType || "other";
    activityTypes[type] = (activityTypes[type] || 0) + 1;
  });

  // Department breakdown
  const departments: Record<string, number> = {};
  bookings.forEach((b) => {
    const dept = b.user?.department || "Unknown";
    departments[dept] = (departments[dept] || 0) + 1;
  });
  const topDepts = Object.entries(departments)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // Average workflow completion time
  const approvedBookings = bookings.filter(
    (b) => b.status === "approved" && b.workflowStages?.length > 0,
  );
  let avgDays = 0;
  if (approvedBookings.length > 0) {
    const totalDays = approvedBookings.reduce((sum: number, b: any) => {
      const stages = b.workflowStages || [];
      const lastApproved = stages
        .filter((s: any) => s.approvedAt)
        .sort(
          (a: any, b: any) =>
            new Date(b.approvedAt).getTime() - new Date(a.approvedAt).getTime(),
        )[0];
      if (lastApproved) {
        const diff =
          (new Date(lastApproved.approvedAt).getTime() -
            new Date(b.createdAt).getTime()) /
          (1000 * 60 * 60 * 24);
        return sum + Math.max(diff, 0);
      }
      return sum;
    }, 0);
    avgDays = Math.round((totalDays / approvedBookings.length) * 10) / 10;
  }

  const maxFacilityCount = Math.max(...facilityUsage.map((f) => f.count), 1);

  if (loading)
    return (
      <div className="text-center py-12 text-gray-500">Loading reports...</div>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Real-time facility usage statistics and insights"
      />

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Total Reservations</CardDescription>
            <CardTitle className="text-3xl">{totalRequests}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <BarChart3 className="w-4 h-4" /> All time
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Approval Rate</CardDescription>
            <CardTitle className="text-3xl text-green-600">
              {approvalRate}%
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <TrendingUp className="w-4 h-4" /> {approved} approved /{" "}
              {rejected} rejected
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Pending Now</CardDescription>
            <CardTitle className="text-3xl text-[#C41E3A]">{pending}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Clock className="w-4 h-4" /> Awaiting review
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Avg. Approval Time</CardDescription>
            <CardTitle className="text-3xl">
              {avgDays || "—"}{" "}
              <span className="text-base font-normal text-gray-500">days</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Calendar className="w-4 h-4" /> From submission to approval
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Status Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#C41E3A]" /> Status Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sm">Approved</span>
                  <span className="text-sm font-medium text-green-600">
                    {approved}
                  </span>
                </div>
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-500 rounded-full transition-all"
                    style={{
                      width: `${totalRequests ? (approved / totalRequests) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sm">Pending</span>
                  <span className="text-sm font-medium text-yellow-600">
                    {pending}
                  </span>
                </div>
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-yellow-500 rounded-full transition-all"
                    style={{
                      width: `${totalRequests ? (pending / totalRequests) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sm">Rejected</span>
                  <span className="text-sm font-medium text-red-600">
                    {rejected}
                  </span>
                </div>
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-red-500 rounded-full transition-all"
                    style={{
                      width: `${totalRequests ? (rejected / totalRequests) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sm">Expired</span>
                  <span className="text-sm font-medium text-zinc-600">
                    {expired}
                  </span>
                </div>
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-zinc-500 rounded-full transition-all"
                    style={{
                      width: `${totalRequests ? (expired / totalRequests) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sm">Cancelled by User</span>
                  <span className="text-sm font-medium text-slate-600">
                    {cancelled}
                  </span>
                </div>
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-slate-500 rounded-full transition-all"
                    style={{
                      width: `${totalRequests ? (cancelled / totalRequests) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#C41E3A]" /> Monthly Requests
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {monthlyData.map((m) => (
                <div key={m.month}>
                  <div className="flex justify-between mb-1">
                    <span className="text-sm">{m.month}</span>
                    <span className="text-sm font-medium">{m.count}</span>
                  </div>
                  <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#C41E3A] rounded-full transition-all"
                      style={{
                        width: `${m.count > 0 ? Math.max((m.count / Math.max(...monthlyData.map((x) => x.count), 1)) * 100, 8) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {totalRequests === 0 && (
              <p className="text-center text-gray-400 text-sm mt-4">
                No data yet — submit some requests to see analytics
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Facility Usage */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#C41E3A]" /> Facility Usage
          </CardTitle>
          <CardDescription>Reservation count per facility</CardDescription>
        </CardHeader>
        <CardContent>
          {facilityUsage.length === 0 ? (
            <p className="text-center py-6 text-gray-500">No facility data</p>
          ) : (
            <div className="space-y-3">
              {facilityUsage.map((f) => (
                <div key={f.name}>
                  <div className="flex justify-between mb-1">
                    <span className="text-sm flex items-center gap-2">
                      {f.name}
                      <Badge variant="outline" className="text-xs">
                        {f.type}
                      </Badge>
                    </span>
                    <span className="text-sm font-medium">
                      {f.count} booking{f.count !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#C41E3A] to-[#E8457E] rounded-full transition-all"
                      style={{
                        width: `${(f.count / maxFacilityCount) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Department & Activity breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#C41E3A]" /> Top Departments
            </CardTitle>
          </CardHeader>
          <CardContent>
            {topDepts.length === 0 ? (
              <p className="text-center py-4 text-gray-500">No data yet</p>
            ) : (
              <div className="space-y-3">
                {topDepts.map(([dept, count], i) => (
                  <div
                    key={dept}
                    className="flex items-center justify-between p-3 border rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-gray-400 w-6">
                        #{i + 1}
                      </span>
                      <span className="text-sm">{dept}</span>
                    </div>
                    <Badge variant="outline">
                      {count} request{count !== 1 ? "s" : ""}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Activity Types</CardTitle>
          </CardHeader>
          <CardContent>
            {Object.keys(activityTypes).length === 0 ? (
              <p className="text-center py-4 text-gray-500">No data yet</p>
            ) : (
              <div className="space-y-3">
                {Object.entries(activityTypes)
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, count]) => (
                    <div
                      key={type}
                      className="flex items-center justify-between p-3 border rounded-lg"
                    >
                      <span className="text-sm capitalize">
                        {type.replace(/_/g, " ")}
                      </span>
                      <Badge>{count}</Badge>
                    </div>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Resource Utilization Summary ── */}
      <div>
        <h3 className="text-lg font-semibold text-[#C41E3A] flex items-center gap-2 mb-4">
          <Package className="w-5 h-5" /> Resource Utilization Summary
        </h3>
      </div>

      {/* Resource KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Items</CardDescription>
            <CardTitle className="text-3xl">{resources.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-gray-500">Equipment types</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Units</CardDescription>
            <CardTitle className="text-3xl">
              {resources.reduce(
                (s: number, r: any) => s + (r.quantity || 0),
                0,
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-gray-500">Across all items</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Low Stock</CardDescription>
            <CardTitle className="text-3xl text-amber-600">
              {
                resources.filter(
                  (r: any) =>
                    r.minStockAlert &&
                    r.quantity - (r.reserved || 0) <= r.minStockAlert,
                ).length
              }
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-gray-500">Below alert threshold</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>ICT Items</CardDescription>
            <CardTitle className="text-3xl text-blue-600">
              {resources.filter((r: any) => r.category === "ict").length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-gray-500">Managed by ICT Head</p>
          </CardContent>
        </Card>
      </div>

      {/* Resource Category Breakdown + Most Requested */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-[#C41E3A]" /> By Category
            </CardTitle>
            <CardDescription>Inventory split by resource type</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {["ict", "physical", "quantity"].map((cat) => {
                const items = resources.filter((r: any) => r.category === cat);
                const units = items.reduce(
                  (s: number, r: any) => s + (r.quantity || 0),
                  0,
                );
                const label =
                  cat === "ict"
                    ? "ICT Resources"
                    : cat === "physical"
                      ? "Physical Resources"
                      : "Quantity-Based";
                const color =
                  cat === "ict"
                    ? "bg-blue-500"
                    : cat === "physical"
                      ? "bg-[#C41E3A]"
                      : "bg-green-500";
                return (
                  <div key={cat}>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm">{label}</span>
                      <span className="text-sm font-medium">
                        {items.length} types · {units} units
                      </span>
                    </div>
                    <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${color} rounded-full`}
                        style={{
                          width: `${resources.length ? (items.length / resources.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" /> Stock Status
            </CardTitle>
            <CardDescription>All resources condition overview</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {resources.length === 0 ? (
                <p className="text-center py-4 text-gray-400 text-sm">
                  No resources in inventory
                </p>
              ) : (
                resources.slice(0, 8).map((r: any) => {
                  const pct =
                    r.quantity > 0
                      ? Math.round(
                          ((r.available ?? r.quantity) / r.quantity) * 100,
                        )
                      : 0;
                  const isLow =
                    r.minStockAlert &&
                    (r.available ?? r.quantity) <= r.minStockAlert;
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 py-1"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-2 h-2 rounded-full flex-shrink-0 ${r.condition === "good" ? "bg-green-500" : r.condition === "fair" ? "bg-yellow-500" : "bg-red-500"}`}
                        />
                        <span className="text-sm truncate">{r.name}</span>
                        {isLow && (
                          <AlertTriangle className="w-3 h-3 text-amber-500 flex-shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="text-xs text-gray-500">
                          {r.available ?? r.quantity}/{r.quantity}
                        </span>
                        <Badge
                          variant="outline"
                          className={`text-xs ${r.category === "ict" ? "border-blue-300 text-blue-600" : "border-gray-300"}`}
                        >
                          {r.managedBy?.toUpperCase() || "GBMO"}
                        </Badge>
                      </div>
                    </div>
                  );
                })
              )}
              {resources.length > 8 && (
                <p className="text-xs text-gray-400 text-center pt-1">
                  + {resources.length - 8} more items in inventory
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
