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
import { Input } from "./ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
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
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import {
  Calendar,
  Clock,
  MapPin,
  Search,
  Filter,
  Download,
  Eye,
  CheckCircle2,
  XCircle,
  Clock3,
  User as UserIcon,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { buildNoticeOfActivityHtml } from "../lib/noticeOfActivityUtils";
import type { User } from "../App";

interface AllBookingsProps {
  currentUser: User;
}

const facilities = [
  "All Facilities",
  "Sports Palace",
  "Chapel",
  "Social Hall",
  "Covered Court A",
  "Covered Court B",
  "Student Pavilion",
  "AVR / E-Library",
  "Dance Studio",
  "AVR-EA",
];

export function AllBookings({ currentUser }: AllBookingsProps) {
  const [bookings, setBookings] = useState<any[]>([]);

  useEffect(() => {
    fetchWithAuth("/api/bookings")
      .then((res) => res.json())
      .then((data) => {
        const formatted = data.map((b: any) => ({
          ...b,
          userId: b.user?.id || "",
          userName: b.user?.name || "",
          userRole: b.user?.role || "student",
          eventName: b.purpose,
          facility: b.facility?.name || "",
          date: b.timeStart,
          dates: b.dates,
          dateTimes: b.dateTimes,
          timeStart: new Date(b.timeStart).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          timeEnd: new Date(b.timeEnd).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          attendees: b.expectedAttendees,
          purpose: b.purpose,
          status: b.status || "pending",
          submittedAt: b.createdAt,
        }));
        setBookings(formatted);
      })
      .catch((err) => console.error(err));
  }, []);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "approved" | "completed" | "rejected" | "expired" | "cancelled"
  >("all");
  const [clearingId, setClearingId] = useState<string | null>(null);

  const canMarkCleared =
    (currentUser.role === "admin" && ["gbmo", "global_admin"].includes(currentUser.subtype || "gbmo")) ||
    (currentUser.role === "staff" && ["security", "safety_officer"].includes(currentUser.subtype || ""));

  // Notice of Activity (UNC-FM-GB-16 — GBMO Resources Quantity) is strictly for GBMO only
  const isGbmoOnly =
    (currentUser.role === "admin" && ["gbmo", "global_admin"].includes(currentUser.subtype || "gbmo")) ||
    (currentUser.role === "staff" && currentUser.subtype === "venue_coordinator");

  const handlePrintNoticeOfActivity = (booking: any) => {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(buildNoticeOfActivityHtml(booking));
    w.document.close();
  };

  const handleMarkCleared = async (bookingId: string) => {
    setClearingId(bookingId);
    try {
      const res = await fetchWithAuth(`/api/bookings/${bookingId}/clear`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: "Marked as Cleared post-event." }),
      });
      if (res.ok) {
        setBookings((prev) =>
          prev.map((b) => (b.id === bookingId ? { ...b, status: "completed" } : b))
        );
        toast.success("Event marked as Cleared / Completed");
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to mark event as cleared");
      }
    } catch {
      toast.error("Network error while marking event cleared");
    } finally {
      setClearingId(null);
    }
  };
  const [facilityFilter, setFacilityFilter] = useState("All Facilities");
  const [dateFilter, setDateFilter] = useState<"all" | "upcoming" | "past">(
    "upcoming",
  );
  const [selectedBooking, setSelectedBooking] = useState<any | null>(null);

  const filteredBookings = bookings.filter((booking) => {
    const matchesSearch =
      booking.eventName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      booking.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      booking.facility.toLowerCase().includes(searchQuery.toLowerCase()) ||
      booking.purpose.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus =
      statusFilter === "all" || booking.status === statusFilter;
    const matchesFacility =
      facilityFilter === "All Facilities" ||
      booking.facility === facilityFilter;

    const bookingDate = new Date(booking.date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let matchesDate = true;
    if (dateFilter === "upcoming") {
      matchesDate = bookingDate >= today;
    } else if (dateFilter === "past") {
      matchesDate = bookingDate < today;
    }

    return matchesSearch && matchesStatus && matchesFacility && matchesDate;
  });

  const stats = {
    total: bookings.length,
    pending: bookings.filter((b) => b.status === "pending").length,
    approved: bookings.filter((b) => b.status === "approved").length,
    rejected: bookings.filter((b) => b.status === "rejected").length,
    expired: bookings.filter((b) => b.status === "expired").length,
    cancelled: bookings.filter((b) => b.status === "cancelled").length,
    upcoming: bookings.filter(
      (b) => new Date(b.date) >= new Date() && b.status === "approved",
    ).length,
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      approved: "bg-green-100 text-green-800 hover:bg-green-100",
      confirmed: "bg-green-100 text-green-800 hover:bg-green-100",
      completed: "bg-violet-100 text-violet-800 hover:bg-violet-100",
      pending: "bg-yellow-100 text-yellow-800 hover:bg-yellow-100",
      rejected: "bg-red-100 text-red-800 hover:bg-red-100",
      expired: "bg-zinc-200 text-zinc-800 hover:bg-zinc-200",
      cancelled: "bg-slate-200 text-slate-800 hover:bg-slate-200",
    };
    return styles[status as keyof typeof styles] || styles.pending;
  };

  const exportToCSV = () => {
    const headers = [
      "ID",
      "Event Name",
      "Requester",
      "Role",
      "Facility",
      "Date",
      "Time",
      "Attendees",
      "Status",
      "Submitted",
    ];
    const rows = filteredBookings.map((b) => [
      b.id,
      b.eventName,
      b.userName,
      b.userRole,
      b.facility,
      b.date,
      `${b.timeStart}-${b.timeEnd}`,
      b.attendees,
      b.status,
      new Date(b.submittedAt).toLocaleString(),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `facility-bookings-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader
          title="All Facility Bookings"
          subtitle="Monitor and manage all facility reservations across the university"
        />
        <Button onClick={exportToCSV} variant="outline" className="gap-2">
          <Download className="w-4 h-4" />
          Export CSV
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Total Bookings</CardDescription>
            <CardTitle className="text-3xl">{stats.total}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Calendar className="w-4 h-4" />
              <span>All time</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Pending</CardDescription>
            <CardTitle className="text-3xl text-yellow-600">
              {stats.pending}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Clock3 className="w-4 h-4" />
              <span>Awaiting review</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Approved</CardDescription>
            <CardTitle className="text-3xl text-green-600">
              {stats.approved}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirmed</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Rejected</CardDescription>
            <CardTitle className="text-3xl text-red-600">
              {stats.rejected}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <XCircle className="w-4 h-4" />
              <span>Not approved</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Upcoming Events</CardDescription>
            <CardTitle className="text-3xl text-[#C41E3A]">
              {stats.upcoming}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Calendar className="w-4 h-4" />
              <span>Scheduled</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search bookings..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(value) =>
                setStatusFilter(value as typeof statusFilter)
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="completed">Cleared / Completed</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
                <SelectItem value="cancelled">Cancelled by User</SelectItem>
              </SelectContent>
            </Select>
            <Select value={facilityFilter} onValueChange={setFacilityFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Filter by facility" />
              </SelectTrigger>
              <SelectContent>
                {facilities.map((facility) => (
                  <SelectItem key={facility} value={facility}>
                    {facility}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={dateFilter}
              onValueChange={(value) =>
                setDateFilter(value as typeof dateFilter)
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Filter by date" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Dates</SelectItem>
                <SelectItem value="upcoming">Upcoming</SelectItem>
                <SelectItem value="past">Past</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Bookings Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Bookings List</CardTitle>
              <CardDescription>
                {filteredBookings.length}{" "}
                {filteredBookings.length === 1 ? "booking" : "bookings"} found
              </CardDescription>
            </div>
            <Badge variant="outline" className="gap-2">
              <Filter className="w-3 h-3" />
              {filteredBookings.length} / {bookings.length}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event Name</TableHead>
                  <TableHead>Requester</TableHead>
                  <TableHead>Facility</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Attendees</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredBookings.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="text-center py-8 text-gray-500"
                    >
                      No bookings found matching your filters
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredBookings
                    .sort(
                      (a, b) =>
                        new Date(b.submittedAt).getTime() -
                        new Date(a.submittedAt).getTime(),
                    )
                    .map((booking) => (
                      <TableRow key={booking.id} className="hover:bg-gray-50">
                        <TableCell>
                          <div>
                            <p className="font-medium">{booking.eventName}</p>
                            <p className="text-xs text-gray-500 truncate max-w-xs">
                              {booking.purpose}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            <p>{booking.userName}</p>
                            <Badge variant="outline" className="text-xs mt-1">
                              {booking.userRole}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <MapPin className="w-4 h-4 text-gray-400" />
                            {booking.facility}
                          </div>
                        </TableCell>
                        <TableCell>
                          {(() => {
                            try {
                              if ((booking as any).dates) {
                                const parsed = JSON.parse(
                                  (booking as any).dates,
                                );
                                if (
                                  Array.isArray(parsed) &&
                                  parsed.length > 1
                                ) {
                                  return (
                                    <div className="flex flex-col gap-1 text-xs">
                                      {parsed.map((d: string, i: number) => (
                                        <div key={i}>
                                          {new Date(d).toLocaleDateString(
                                            "en-US",
                                            {
                                              month: "short",
                                              day: "numeric",
                                              year: "numeric",
                                            },
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  );
                                }
                              }
                            } catch (e) {}
                            return new Date(booking.date).toLocaleDateString(
                              "en-US",
                              {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              },
                            );
                          })()}
                        </TableCell>
                        <TableCell>
                          {(() => {
                            try {
                              if (
                                (booking as any).dates &&
                                (booking as any).dateTimes
                              ) {
                                const parsedDates = JSON.parse(
                                  (booking as any).dates,
                                );
                                const parsedTimes = JSON.parse(
                                  (booking as any).dateTimes,
                                );
                                if (
                                  Array.isArray(parsedDates) &&
                                  parsedDates.length > 1
                                ) {
                                  return (
                                    <div className="flex flex-col gap-1 text-xs text-gray-500">
                                      {parsedDates.map(
                                        (d: string, i: number) => {
                                          const dt = new Date(d);
                                          const key = dt.toDateString();
                                          const timeRange = parsedTimes[key]
                                            ? `${parsedTimes[key].start}-${parsedTimes[key].end}`
                                            : `${booking.timeStart}-${booking.timeEnd}`;
                                          return <div key={i}>{timeRange}</div>;
                                        },
                                      )}
                                    </div>
                                  );
                                }
                              }
                            } catch (e) {}
                            return (
                              <div className="flex items-center gap-1 text-sm text-gray-500">
                                <Clock className="w-3 h-3 text-gray-400" />
                                {booking.timeStart}-{booking.timeEnd}
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <UserIcon className="w-3 h-3 text-gray-400" />
                            {booking.attendees}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={getStatusBadge(booking.status)}
                          >
                            {booking.status === "cancelled"
                              ? "Cancelled by User"
                              : booking.status === "completed"
                                ? "Cleared / Completed"
                                : booking.status.charAt(0).toUpperCase() +
                                  booking.status.slice(1)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1 justify-end">
                            {isGbmoOnly && ["approved", "confirmed", "completed"].includes(booking.status) && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handlePrintNoticeOfActivity(booking)}
                                title="Print GBMO Notice of Activity (UNC-FM-GB-16)"
                                className="h-7 px-2 text-xs text-[#C41E3A] border-rose-300 hover:bg-rose-50"
                              >
                                <Printer className="w-3 h-3 mr-1" />
                                Notice (GB-16)
                              </Button>
                            )}
                            {canMarkCleared && ["approved", "confirmed"].includes(booking.status) && (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={clearingId === booking.id}
                                onClick={() => handleMarkCleared(booking.id)}
                                className="h-7 px-2 text-xs text-violet-700 border-violet-300 hover:bg-violet-50"
                              >
                                {clearingId === booking.id ? "Clearing..." : "Mark as Cleared"}
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedBooking(booking)}
                            >
                              <Eye className="w-4 h-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Booking Details Dialog */}
      <Dialog
        open={!!selectedBooking}
        onOpenChange={() => setSelectedBooking(null)}
      >
        <DialogContent className="max-w-2xl">
          {selectedBooking && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-3">
                  {selectedBooking.eventName}
                  <Badge
                    variant="outline"
                    className={getStatusBadge(selectedBooking.status)}
                  >
                    {selectedBooking.status === "cancelled"
                      ? "Cancelled by User"
                      : selectedBooking.status.charAt(0).toUpperCase() +
                        selectedBooking.status.slice(1)}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  Booking details and information
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-6 py-4">
                {/* Requester Info */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-gray-600">Requester</p>
                    <p className="font-medium">{selectedBooking.userName}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Role</p>
                    <Badge variant="outline">{selectedBooking.userRole}</Badge>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Contact Number</p>
                    <p>{selectedBooking.contactNumber}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Submitted</p>
                    <p className="text-sm">
                      {new Date(selectedBooking.submittedAt).toLocaleDateString(
                        "en-US",
                        {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        },
                      )}
                    </p>
                  </div>
                </div>

                {/* Event Details */}
                <div className="space-y-3">
                  <h4>Event Details</h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-gray-600">Facility:</span>
                      <p>{selectedBooking.facility}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">Date:</span>
                      <p>
                        {new Date(selectedBooking.date).toLocaleDateString(
                          "en-US",
                          {
                            weekday: "long",
                            month: "long",
                            day: "numeric",
                            year: "numeric",
                          },
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-gray-600">Time:</span>
                      <p>
                        {selectedBooking.timeStart} - {selectedBooking.timeEnd}
                      </p>
                    </div>
                    <div>
                      <span className="text-gray-600">Expected Attendees:</span>
                      <p>{selectedBooking.attendees} people</p>
                    </div>
                  </div>
                  <div className="mb-4">
                    <span className="text-gray-600 text-sm">Purpose:</span>
                    <p className="mt-1">{selectedBooking.purpose}</p>
                  </div>
                </div>

                {/* Review Info */}
                {selectedBooking.reviewedAt && (
                  <div className="p-4 bg-gray-50 rounded-lg">
                    <h4 className="mb-2">Review Information</h4>
                    <div className="space-y-2 text-sm">
                      <div>
                        <span className="text-gray-600">Reviewed by:</span>
                        <p>{selectedBooking.reviewedBy}</p>
                      </div>
                      <div>
                        <span className="text-gray-600">Review date:</span>
                        <p>
                          {new Date(
                            selectedBooking.reviewedAt,
                          ).toLocaleDateString("en-US", {
                            month: "long",
                            day: "numeric",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      {selectedBooking.rejectionReason && (
                        <div className="mt-3 p-3 bg-red-50 rounded border border-red-200">
                          <span className="text-gray-600">
                            Rejection reason:
                          </span>
                          <p className="text-red-800 mt-1">
                            {selectedBooking.rejectionReason}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {isGbmoOnly && (
                  <div className="pt-3 border-t flex justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePrintNoticeOfActivity(selectedBooking)}
                      className="text-[#C41E3A] border-rose-300 hover:bg-rose-50"
                    >
                      <Printer className="w-4 h-4 mr-2" />
                      Print Notice of Activity (UNC-FM-GB-16)
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
