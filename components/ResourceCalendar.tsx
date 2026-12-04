import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  Clock,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import type { User } from "../App";

interface ResourceCalendarProps {
  currentUser: User;
}

// Statuses that mean the reservation is active/confirmed and resources should be tracked
const ACTIVE_RESERVATION_STATUSES = ["approved", "confirmed"];

interface EquipmentReq {
  id: string;
  quantityRequested: number;
  status: string;
  equipment?: { name: string };
  resource?: { name: string };
  reservation: {
    status?: string;
    dates?: string;
    purpose: string;
    timeStart: string;
    timeEnd: string;
    facility: { name: string };
    user: { name: string };
  };
}

export function ResourceCalendar({ currentUser }: ResourceCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [requests, setRequests] = useState<EquipmentReq[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedReqForDetails, setSelectedReqForDetails] =
    useState<EquipmentReq | null>(null);

  const fetchRequests = async () => {
    try {
      const res = await fetchWithAuth("/api/equipment-requests");
      if (res.ok) {
        const data = await res.json();
        // Only keep approved/issued/returned/etc, basically not rejected/pending events
        // But the equipment-requests endpoint returns requests for active reservations
        setRequests(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const days = [];

    // Add empty slots for days before the 1st
    for (let i = 0; i < firstDay.getDay(); i++) {
      days.push(null);
    }

    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }

    return days;
  };

  const nextMonth = () =>
    setCurrentMonth(
      new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1),
    );
  const prevMonth = () =>
    setCurrentMonth(
      new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1),
    );

  const isSameDay = (d1: Date, d2: Date) => {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };

  const handleReturnResource = async (
    id: string,
    condition: "returned_good" | "returned_damaged" | "missing",
  ) => {
    try {
      const res = await fetchWithAuth("/api/equipment-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          status: condition,
          performedBy: currentUser.email,
        }),
      });
      if (res.ok) {
        const msg =
          condition === "returned_good"
            ? "Marked as returned (Good)"
            : condition === "returned_damaged"
              ? "Marked as returned (Damaged)"
              : "Marked as missing — inventory updated";
        toast.success(msg);
        fetchRequests();
      } else {
        toast.error("Failed to update status");
      }
    } catch (e) {
      toast.error("Network error");
    }
  };

  // ICT head only sees ICT category resources
  const isICTHead =
    currentUser.role === "staff" && currentUser.subtype === "ict_head";
  const visibleRequests = isICTHead
    ? requests.filter((r) => (r as any).resource?.category === "ict")
    : requests;

  const isDateInReservation = (r: EquipmentReq, targetDate: Date) => {
    let parsedDates: string[] = [];
    try {
      if (r.reservation.dates) {
        parsedDates = JSON.parse(r.reservation.dates);
      }
    } catch (e) { }

    if (parsedDates.length > 0) {
      return parsedDates.some((d) => isSameDay(new Date(d), targetDate));
    }

    // fallback to timeStart if dates array is empty
    return isSameDay(new Date(r.reservation.timeStart), targetDate);
  };

  const selectedDayRequests = visibleRequests.filter((r) =>
    isDateInReservation(r as any, selectedDate),
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader
          title="Resource Return Tracker"
          subtitle="Track and manage resources used on specific dates"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between py-4">
            <CardTitle className="text-lg">
              {currentMonth.toLocaleString("default", {
                month: "long",
                year: "numeric",
              })}
            </CardTitle>
            <div className="flex gap-2">
              <Button variant="outline" size="icon" onClick={prevMonth}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon" onClick={nextMonth}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-1 text-center font-medium text-sm text-gray-500 mb-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {getDaysInMonth(currentMonth).map((date, i) => {
                if (!date)
                  return (
                    <div
                      key={`empty-${i}`}
                      className="p-2 border border-transparent"
                    />
                  );

                const dayRequests = visibleRequests.filter(
                  (r) =>
                    !["rejected", "cancelled", "expired"].includes(
                      (r.reservation as any).status,
                    ) && isDateInReservation(r as any, date),
                );
                const pendingReturns = dayRequests.filter(
                  (r) =>
                    ACTIVE_RESERVATION_STATUSES.includes(
                      (r.reservation as any).status,
                    ) && !r.status.startsWith("returned") && r.status !== "missing",
                );
                const pendingApprovals = dayRequests.filter(
                  (r) => r.reservation.status === "pending",
                );
                const hasPendingReturns = pendingReturns.length > 0;
                const hasPendingApprovals = pendingApprovals.length > 0;

                const isSelected = isSameDay(date, selectedDate);
                const isToday = isSameDay(date, new Date());

                return (
                  <div
                    key={date.toISOString()}
                    onClick={() => setSelectedDate(date)}
                    className={`min-h-[80px] p-2 border rounded-md cursor-pointer transition-colors ${isSelected
                      ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50"
                      : "border-gray-200 hover:bg-gray-50"
                      } ${isToday ? "bg-blue-50" : ""}`}
                  >
                    <div className="flex justify-between items-start">
                      <span
                        className={`font-medium ${isToday ? "text-blue-600" : ""} ${isSelected ? "text-rose-600" : ""}`}
                      >
                        {date.getDate()}
                      </span>
                      <div className="flex gap-1">
                        {hasPendingApprovals && (
                          <span
                            className="flex h-2 w-2 rounded-full bg-blue-500"
                            title="Pending Approval"
                          ></span>
                        )}
                        {hasPendingReturns && (
                          <span
                            className="flex h-2 w-2 rounded-full bg-yellow-500"
                            title="Pending Return"
                          ></span>
                        )}
                      </div>
                    </div>
                    {dayRequests.length > 0 && (
                      <div className="mt-1 text-xs text-left flex flex-col gap-0.5">
                        <div className="text-gray-600 font-semibold">
                          {dayRequests.length} items total
                        </div>
                        {hasPendingApprovals && (
                          <div className="text-blue-600 font-medium">
                            {pendingApprovals.length} pending apprv
                          </div>
                        )}
                        {hasPendingReturns && (
                          <div className="text-yellow-600 font-medium">
                            {pendingReturns.length} to return
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Selected Date Details */}
        <Card className="h-fit">
          <CardHeader className="bg-gray-50 border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="w-5 h-5 text-gray-500" />
              {selectedDate.toLocaleDateString("default", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-[600px] overflow-y-auto p-4 space-y-4">
              {selectedDayRequests.length === 0 ? (
                <div className="text-center text-gray-500 py-8">
                  No resources requested for this date.
                </div>
              ) : (
                selectedDayRequests.map((req) => {
                  const isReturned = req.status.startsWith("returned");
                  return (
                    <div
                      key={req.id}
                      className={`p-4 rounded-lg border ${isReturned ? "bg-gray-50 border-gray-200" : "bg-white border-yellow-200 shadow-sm"}`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <h4 className="font-semibold text-gray-900">
                            {req.equipment?.name || req.resource?.name}{" "}
                            <span className="text-gray-500 text-sm">
                              (x{req.quantityRequested})
                            </span>
                          </h4>
                          <p className="text-xs text-gray-500">
                            {req.reservation.facility.name}
                          </p>
                        </div>
                        {(() => {
                          const resStatus = req.reservation.status as any; // pending, approved, rejected, etc.
                          const reqStatus = req.status; // pending, issued, returned_good, returned_damaged

                          if (
                            resStatus === "rejected" ||
                            resStatus === "cancelled" ||
                            resStatus === "expired"
                          ) {
                            return (
                              <Badge className="bg-gray-100 text-gray-500">
                                Cancelled/Rejected
                              </Badge>
                            );
                          }
                          if (reqStatus === "returned_good") {
                            return (
                              <Badge className="bg-green-100 text-green-800">
                                Returned (Good)
                              </Badge>
                            );
                          }
                          if (reqStatus === "returned_damaged") {
                            return (
                              <Badge className="bg-red-100 text-red-800">
                                Returned (Damaged)
                              </Badge>
                            );
                          }
                          if (resStatus === "pending") {
                            return (
                              <Badge className="bg-blue-100 text-blue-800">
                                Pending Approval
                              </Badge>
                            );
                          }
                          // If approved, but not returned
                          const now = new Date();
                          const endTime = new Date(req.reservation.timeEnd);
                          if (now > endTime) {
                            return (
                              <Badge className="bg-orange-100 text-orange-800">
                                Not Returned (Overdue)
                              </Badge>
                            );
                          }
                          return (
                            <Badge className="bg-yellow-100 text-yellow-800">
                              Currently Used / Reserved
                            </Badge>
                          );
                        })()}
                      </div>
                      <div
                        className="text-xs text-gray-600 mb-3 cursor-pointer hover:bg-gray-50 p-1 -mx-1 rounded"
                        onClick={() => setSelectedReqForDetails(req)}
                      >
                        <span className="font-medium">Event:</span>{" "}
                        {req.reservation.purpose}
                        <br />
                        <span className="font-medium">Status:</span>{" "}
                        <span className="capitalize">
                          {req.reservation.status}
                        </span>
                        <br />
                        <span className="font-medium">Requester:</span>{" "}
                        {req.reservation.user.name}
                        <br />
                        <span className="font-medium">Time:</span>{" "}
                        {new Date(req.reservation.timeStart).toLocaleTimeString(
                          [],
                          { hour: "2-digit", minute: "2-digit" },
                        )}{" "}
                        -{" "}
                        {new Date(req.reservation.timeEnd).toLocaleTimeString(
                          [],
                          { hour: "2-digit", minute: "2-digit" },
                        )}
                        <div className="text-blue-500 mt-1 flex items-center gap-1">
                          <ExternalLink className="w-3 h-3" /> View full request
                          details
                        </div>
                      </div>

                      {!isReturned &&
                        ACTIVE_RESERVATION_STATUSES.includes(
                          req.reservation.status || "",
                        ) && (
                          <div className="mt-2 pt-3 border-t space-y-1">
                            <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wide">
                              Mark as:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              <Button
                                size="sm"
                                className="flex-1 min-w-[84px] h-7 text-[11px] bg-green-600 hover:bg-green-700 px-2 gap-1"
                                onClick={() =>
                                  handleReturnResource(req.id, "returned_good")
                                }
                              >
                                <CheckCircle className="w-3 h-3 shrink-0" />
                                Returned
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex-1 min-w-[84px] h-7 text-[11px] border-red-300 text-red-600 hover:bg-red-50 px-2 gap-1"
                                onClick={() =>
                                  handleReturnResource(
                                    req.id,
                                    "returned_damaged",
                                  )
                                }
                              >
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                Damaged
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex-1 min-w-[72px] h-7 text-[11px] border-gray-300 text-gray-600 hover:bg-gray-100 px-2"
                                onClick={() =>
                                  handleReturnResource(req.id, "missing")
                                }
                              >
                                Missing
                              </Button>
                            </div>
                          </div>
                        )}
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={!!selectedReqForDetails}
        onOpenChange={(open) => !open && setSelectedReqForDetails(null)}
      >
        {selectedReqForDetails && (
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Request Details</DialogTitle>
              <DialogDescription>
                Details for{" "}
                {selectedReqForDetails.equipment?.name ||
                  selectedReqForDetails.resource?.name}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 mt-4 text-sm">
              <div className="grid grid-cols-3 gap-2 py-2 border-b">
                <div className="text-gray-500 font-medium">Event Purpose</div>
                <div className="col-span-2 font-semibold text-gray-900">
                  {selectedReqForDetails.reservation.purpose}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 py-2 border-b">
                <div className="text-gray-500 font-medium">Requester</div>
                <div className="col-span-2">
                  {selectedReqForDetails.reservation.user.name}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 py-2 border-b">
                <div className="text-gray-500 font-medium">Facility</div>
                <div className="col-span-2">
                  {selectedReqForDetails.reservation.facility.name}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 py-2 border-b">
                <div className="text-gray-500 font-medium">Date & Time</div>
                <div className="col-span-2">
                  {new Date(
                    selectedReqForDetails.reservation.timeStart,
                  ).toLocaleString([], {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {" to "}
                  {new Date(
                    selectedReqForDetails.reservation.timeEnd,
                  ).toLocaleTimeString([], { timeStyle: "short" })}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 py-2 border-b">
                <div className="text-gray-500 font-medium">Qty Requested</div>
                <div className="col-span-2">
                  {selectedReqForDetails.quantityRequested} units
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 py-2">
                <div className="text-gray-500 font-medium">
                  Reservation Status
                </div>
                <div className="col-span-2 capitalize font-medium">
                  {selectedReqForDetails.reservation.status}
                </div>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
