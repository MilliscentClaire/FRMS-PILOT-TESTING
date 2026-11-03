import { fetchWithAuth } from "../lib/apiClient";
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
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
} from "lucide-react";
import type { User } from "../App";
import { ReservationDetailsModal } from "./ReservationDetailsModal";
import { EventTooltip } from "./EventTooltip";

interface CalendarViewProps {
  currentUser: User;
}

type ViewMode = "week" | "month" | "threeDay";

interface EventDetails {
  id: string;
  facility: string;
  date: Date;
  timeStart: string;
  timeEnd: string;
  purpose: string;
  status: "approved" | "pending" | "rejected";
  requester: string;
  attendees?: number;
  equipment?: string[];
  personnel?: string[];
  description?: string;
  department?: string;
}

export function CalendarView({ currentUser }: CalendarViewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [selectedEvent, setSelectedEvent] = useState<EventDetails | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [events, setEvents] = useState<EventDetails[]>([]);
  const [staffNeededDates, setStaffNeededDates] = useState<
    { date: Date; eventName: string; facility: string; reservationId: string }[]
  >([]);

  const isStaff = currentUser.role === "staff";

  useEffect(() => {
    fetchWithAuth("/api/bookings")
      .then((res) => res.json())
      .then((data) => {
        if (!Array.isArray(data)) {
          setEvents([]);
          return;
        }
        const active = data.filter((b: any) => b.status !== "rejected");
        const mapped: EventDetails[] = [];

        active.forEach((b: any) => {
          // Use local time (getHours) not UTC so weekly grid slots match displayed hours
          const padHM = (h: number, m: number) =>
            String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");

          let datesToMap = [new Date(b.timeStart)];
          let parsedTimes = {} as Record<
            string,
            { start: string; end: string }
          >;

          try {
            if (b.dates) {
              const parsed = JSON.parse(b.dates);
              if (Array.isArray(parsed) && parsed.length > 0) {
                datesToMap = parsed.map((d) => new Date(d));
              }
            }
            if (b.dateTimes) {
              parsedTimes = JSON.parse(b.dateTimes);
            }
          } catch (e) {}

          datesToMap.forEach((date) => {
            const dateKey = date.toDateString();

            let timeStart = "";
            let timeEnd = "";

            if (parsedTimes[dateKey]) {
              timeStart = parsedTimes[dateKey].start;
              timeEnd = parsedTimes[dateKey].end;
            } else {
              const st = new Date(b.timeStart);
              const en = new Date(b.timeEnd);
              timeStart = padHM(st.getHours(), st.getMinutes());
              timeEnd = padHM(en.getHours(), en.getMinutes());
            }

            mapped.push({
              id: b.id,
              facility: b.facility?.name || "Unknown",
              date: date,
              timeStart: timeStart,
              timeEnd: timeEnd,
              purpose: b.purpose,
              status: b.status as "approved" | "pending" | "rejected",
              requester: b.user?.name || "Unknown",
              attendees: b.expectedAttendees,
              department: b.user?.department || "",
              activityType: b.activityType || "student",
              description: b.programDetails || b.purpose,
              equipment: (() => {
                if (!b.equipmentNeeded) return [];
                if (Array.isArray(b.equipmentNeeded)) return b.equipmentNeeded;
                try {
                  const p = JSON.parse(b.equipmentNeeded);
                  return Array.isArray(p) ? p : [];
                } catch {
                  return [];
                }
              })(),
              personnel: (() => {
                if (!b.personnelNeeded) return [];
                if (Array.isArray(b.personnelNeeded)) return b.personnelNeeded;
                try {
                  const p = JSON.parse(b.personnelNeeded);
                  return Array.isArray(p) ? p : [];
                } catch {
                  return [];
                }
              })(),
              dates: b.dates,
              dateTimes: b.dateTimes,
            });
          });
        });
        setEvents(mapped);
      })
      .catch((err) => console.error("Failed to fetch calendar events:", err));
  }, []);

  useEffect(() => {
    if (!isStaff) return;
    fetchWithAuth(
      "/api/notifications?userEmail=" + encodeURIComponent(currentUser.email),
    )
      .then((res) => res.json())
      .then((data) => {
        if (!Array.isArray(data)) return;
        const assignments = data.filter(
          (n: any) =>
            n.type === "personnel" ||
            n.type === "staff_assignment" ||
            (n.message &&
              (n.message.toLowerCase().includes("needed") ||
                n.message.toLowerCase().includes("assigned"))),
        );
        const dates = assignments
          .filter(
            (n: any) =>
              n.reservation && n.reservation.timeStart && n.reservationId,
          )
          .map((n: any) => ({
            date: new Date(n.reservation.timeStart),
            eventName: n.reservation.purpose || "Event",
            facility:
              (n.reservation.facility && n.reservation.facility.name) ||
              "Venue",
            reservationId: n.reservationId,
          }));
        setStaffNeededDates(dates);
      })
      .catch(() => {});
  }, [isStaff, currentUser.email]);

  const timeSlots = [
    "05:00",
    "06:00",
    "07:00",
    "08:00",
    "09:00",
    "10:00",
    "11:00",
    "12:00",
    "13:00",
    "14:00",
    "15:00",
    "16:00",
    "17:00",
    "18:00",
    "19:00",
    "20:00",
    "21:00",
    "22:00",
  ];

  // Get the start of the week for a given date (Sunday)
  const getWeekStart = (date: Date): Date => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day;
    return new Date(d.setDate(diff));
  };

  // Get all days in the current week
  const getWeekDays = (date: Date): Date[] => {
    const start = getWeekStart(date);
    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const day = new Date(start);
      day.setDate(start.getDate() + i);
      days.push(day);
    }
    return days;
  };

  // Get all days in the current month for calendar grid
  const getMonthDays = (date: Date): Date[] => {
    const year = date.getFullYear();
    const month = date.getMonth();

    const firstDay = new Date(year, month, 1);
    const startingDayOfWeek = firstDay.getDay();

    const lastDay = new Date(year, month + 1, 0);
    const endingDayOfWeek = lastDay.getDay();

    const days: Date[] = [];

    // Days from previous month
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      days.push(new Date(year, month - 1, prevMonthLastDay - i));
    }

    // Days from current month
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }

    // Days from next month
    for (let i = 1; i <= 6 - endingDayOfWeek; i++) {
      days.push(new Date(year, month + 1, i));
    }

    return days;
  };

  // Check if a date has events
  const hasEvents = (date: Date): boolean => {
    return events.some(
      (event) => event.date.toDateString() === date.toDateString(),
    );
  };

  // Get events for a specific date
  const getEventsForDate = (date: Date) => {
    return events.filter(
      (event) => event.date.toDateString() === date.toDateString(),
    );
  };

  // Get events for a specific date and time slot (HH:MM string comparison)
  const getEventForTimeSlot = (date: Date, timeSlot: string) => {
    return events.find((event) => {
      if (event.date.toDateString() !== date.toDateString()) return false;
      return event.timeStart <= timeSlot && event.timeEnd > timeSlot;
    });
  };

  // Check if event starts at this time slot (or should be rendered here as the first visible slot)
  const isEventStart = (event: any, timeSlot: string): boolean => {
    const slotIndex = timeSlots.indexOf(timeSlot);
    if (slotIndex === 0) {
      // Render here if event starts at or before the first visible slot
      return event.timeStart <= timeSlot;
    }
    const prevSlot = timeSlots[slotIndex - 1];
    // Render here if event starts after the previous slot and at/before this slot
    return event.timeStart > prevSlot && event.timeStart <= timeSlot;
  };

  // Calculate event span in time slots (minimum 1)
  const getEventSpan = (event: any): number => {
    const startHour = parseInt(event.timeStart.split(":")[0]);
    const endHour = parseInt(event.timeEnd.split(":")[0]);
    return Math.max(1, endHour - startHour);
  };

  // Navigate week
  const handlePreviousWeek = () => {
    const newDate = new Date(selectedDate);
    newDate.setDate(selectedDate.getDate() - 7);
    setSelectedDate(newDate);
  };

  const handleNextWeek = () => {
    const newDate = new Date(selectedDate);
    newDate.setDate(selectedDate.getDate() + 7);
    setSelectedDate(newDate);
  };

  // Navigate month
  const handlePreviousMonth = () => {
    const newDate = new Date(currentMonth);
    newDate.setMonth(currentMonth.getMonth() - 1);
    setCurrentMonth(newDate);
  };

  const handleNextMonth = () => {
    const newDate = new Date(currentMonth);
    newDate.setMonth(currentMonth.getMonth() + 1);
    setCurrentMonth(newDate);
  };

  // Format time for display
  const formatTime = (time: string): string => {
    const hour = parseInt(time.split(":")[0]);
    if (hour === 0) return "12 AM";
    if (hour < 12) return `${hour} AM`;
    if (hour === 12) return "12 PM";
    return `${hour - 12} PM`;
  };

  const weekDays = getWeekDays(selectedDate);
  const weekStart = weekDays[0];
  const weekEnd = weekDays[6];
  const monthDays = getMonthDays(currentMonth);

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-serif text-[#1e1b1e]">Interactive Calendar Dashboard</h2>
          <p className="text-gray-500 text-xs sm:text-sm mt-0.5">
            Real-time campus venue availability, confirmed schedules, and incoming pending approvals
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs py-1 px-3 shadow-2xs font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block mr-1.5" />
            {events.filter(e => e.status === "approved").length} Confirmed
          </Badge>
          <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-xs py-1 px-3 shadow-2xs font-medium">
            <span className="w-2 h-2 rounded-full bg-blue-500 inline-block mr-1.5" />
            {events.filter(e => e.status === "pending").length} Incoming for Approval
          </Badge>
        </div>
      </div>

      {/* Main Calendar Card */}
      <Card className="border-rose-950/10 shadow-sm shadow-rose-900/5 bg-white/95 backdrop-blur">
        <CardHeader className="flex flex-col md:flex-row items-start md:items-center justify-between pb-3 pt-4 gap-4">
          <div className="flex-1">
            <h2 className="text-xl font-bold tracking-tight uppercase">
              {viewMode === "week"
                ? `${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${weekEnd.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                : currentMonth.toLocaleDateString("en-US", {
                    month: "long",
                    year: "numeric",
                  })}
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 w-full md:w-auto overflow-hidden">
            {/* View Mode Toggle */}
            <div
              className="flex items-center bg-gray-100/50 p-1 rounded-lg w-full sm:w-auto overflow-x-auto [&::-webkit-scrollbar]:hidden"
              style={{ scrollbarWidth: "none" }}
            >
              <Button
                variant={viewMode === "week" ? "default" : "ghost"}
                size="sm"
                onClick={() => setViewMode("week")}
                className={`flex-1 sm:flex-none whitespace-nowrap px-2 sm:px-3 ${viewMode === "week" ? "bg-[#C41E3A] hover:bg-[#A01830] text-white shadow-sm" : "hover:bg-gray-200/50 text-gray-600"}`}
              >
                <CalendarIcon className="w-4 h-4 mr-1 sm:mr-2 flex-shrink-0" />
                <span className="text-xs sm:text-sm">Weekly Schedule</span>
              </Button>
              <Button
                variant={viewMode === "month" ? "default" : "ghost"}
                size="sm"
                onClick={() => setViewMode("month")}
                className={`flex-1 sm:flex-none whitespace-nowrap px-2 sm:px-3 ${viewMode === "month" ? "bg-[#C41E3A] hover:bg-[#A01830] text-white shadow-sm" : "hover:bg-gray-200/50 text-gray-600"}`}
              >
                <CalendarIcon className="w-4 h-4 mr-1 sm:mr-2 flex-shrink-0" />
                <span className="text-xs sm:text-sm">Monthly Overview</span>
              </Button>
            </div>

            {/* Navigation */}
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="icon"
                onClick={
                  viewMode === "week" ? handlePreviousWeek : handlePreviousMonth
                }
                className="h-9 w-9 bg-gray-50 hover:bg-gray-100 hover:border-[#C41E3A] transition-colors"
                aria-label="Previous"
              >
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={viewMode === "week" ? handleNextWeek : handleNextMonth}
                className="h-9 w-9 bg-gray-50 hover:bg-gray-100 hover:border-[#C41E3A] transition-colors"
                aria-label="Next"
              >
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {/* Weekly Schedule View */}
          {viewMode === "week" && (
            <div className="overflow-x-auto">
              <div className="min-w-[800px]">
                {/* Day headers */}
                <div className="grid grid-cols-8 gap-px bg-rose-950/5 border border-rose-950/10 rounded-t-lg">
                  <div className="bg-gray-50 p-3 text-xs text-gray-500"></div>
                  {weekDays.map((day, index) => {
                    const isToday =
                      day.toDateString() === new Date().toDateString();
                    return (
                      <div
                        key={index}
                        className={`bg-white p-3 text-center ${isToday ? "bg-red-50" : ""}`}
                      >
                        <div
                          className={`text-sm ${isToday ? "text-[#C41E3A]" : "text-gray-900"}`}
                        >
                          {day.toLocaleDateString("en-US", {
                            weekday: "short",
                          })}
                        </div>
                        <div
                          className={`text-xs ${isToday ? "text-[#C41E3A]" : "text-gray-500"}`}
                        >
                          {day.toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Time slots grid */}
                <div className="border-x border-b border-rose-950/10 rounded-b-lg overflow-hidden">
                  {timeSlots.map((timeSlot) => (
                    <div
                      key={timeSlot}
                      className="grid grid-cols-8 gap-px bg-rose-950/10"
                      style={{ height: "60px" }}
                    >
                      {/* Time label */}
                      <div className="bg-gray-50 px-4 flex items-center justify-start h-full">
                        <span
                          className="text-base text-gray-900"
                          style={{ lineHeight: "1" }}
                        >
                          {formatTime(timeSlot)}
                        </span>
                      </div>

                      {/* Day columns */}
                      {weekDays.map((day, dayIndex) => {
                        const event = getEventForTimeSlot(day, timeSlot);
                        const isToday =
                          day.toDateString() === new Date().toDateString();

                        return (
                          <div
                            key={dayIndex}
                            className={`h-full relative ${
                              event
                                ? "bg-white"
                                : isToday
                                  ? "bg-red-50/30"
                                  : "bg-white"
                            } hover:bg-gray-50 transition-colors`}
                          >
                            {event &&
                              isEventStart(event, timeSlot) &&
                              (() => {
                                const now = new Date();
                                const [endHour, endMinute] =
                                  event.timeEnd.split(":");
                                const endDate = new Date(event.date);
                                endDate.setHours(
                                  parseInt(endHour) || 0,
                                  parseInt(endMinute) || 0,
                                  0,
                                  0,
                                );
                                const isPast = endDate < now;
                                const bgColorClass = isPast
                                  ? "bg-gray-400 hover:bg-gray-500"
                                  : event.status === "approved"
                                    ? "bg-[#4CAF50] hover:bg-[#45a049]"
                                    : event.status === "rejected"
                                      ? "bg-zinc-600 hover:bg-zinc-700"
                                      : "bg-[#2196F3] hover:bg-[#1e88e5]";

                                return (
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    className={`absolute inset-0 ${bgColorClass} text-white p-2 rounded-sm overflow-hidden m-0.5 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2`}
                                    style={{
                                      height: `${getEventSpan(event) * 60 - 2}px`,
                                      zIndex: 10,
                                    }}
                                    onMouseEnter={() =>
                                      setHoveredEventId(event.id)
                                    }
                                    onMouseLeave={() => setHoveredEventId(null)}
                                    onClick={() => {
                                      setSelectedEvent(event);
                                      setIsModalOpen(true);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        setSelectedEvent(event);
                                        setIsModalOpen(true);
                                      }
                                    }}
                                    aria-label={`View details for ${event.purpose} at ${event.facility}`}
                                  >
                                    <p className="text-xs truncate">
                                      {event.purpose}
                                    </p>
                                    <p className="text-[10px] opacity-90 mt-1">
                                      <Clock className="w-3 h-3 inline mr-1" />
                                      {formatTime(event.timeStart)} -{" "}
                                      {formatTime(event.timeEnd)}
                                    </p>
                                    <p className="text-[10px] opacity-90 truncate">
                                      {event.facility}
                                    </p>

                                    {/* Tooltip */}
                                    <EventTooltip
                                      purpose={event.purpose}
                                      facility={event.facility}
                                      timeStart={event.timeStart}
                                      timeEnd={event.timeEnd}
                                      requester={event.requester}
                                      isVisible={hoveredEventId === event.id}
                                    />
                                  </div>
                                );
                              })()}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Monthly Overview */}
          {viewMode === "month" && (
            <div>
              {/* Day of week headers */}
              <div className="grid grid-cols-7 gap-px bg-rose-950/5 border border-rose-950/10 rounded-t-lg mb-px">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (day) => (
                    <div
                      key={day}
                      className="bg-gray-50 p-3 text-center text-xs text-gray-600"
                    >
                      {day}
                    </div>
                  ),
                )}
              </div>

              {/* Calendar grid */}
              <div className="grid grid-cols-7 gap-px bg-rose-950/20 border border-rose-950/20 rounded-b-lg">
                {monthDays.map((day, index) => {
                  const isCurrentMonth =
                    day.getMonth() === currentMonth.getMonth();
                  const isToday =
                    day.toDateString() === new Date().toDateString();
                  const dayHasEvents = hasEvents(day);
                  const dayEvents = getEventsForDate(day);

                  const staffNeededToday = staffNeededDates.filter(
                    (sn) =>
                      new Date(sn.date).toDateString() === day.toDateString(),
                  );
                  const isStaffNeeded = staffNeededToday.length > 0;

                  return (
                    <div
                      key={index}
                      role="button"
                      tabIndex={0}
                      className={`min-h-[75px] md:min-h-[85px] lg:min-h-[95px] xl:min-h-[105px] flex flex-col ${
                        isToday
                          ? "bg-rose-50/50"
                          : isStaffNeeded
                            ? "bg-yellow-50"
                            : isCurrentMonth
                              ? "bg-white"
                              : "bg-gray-50/80"
                      } hover:bg-gray-100 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C41E3A] focus:ring-inset`}
                      onClick={() => {
                        setSelectedDate(day);
                        setViewMode("week");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedDate(day);
                          setViewMode("week");
                        }
                      }}
                      aria-label={`${day.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}${dayHasEvents ? ` - ${dayEvents.length} event${dayEvents.length > 1 ? "s" : ""}` : ""}${isStaffNeeded ? " - You are needed" : ""}`}
                    >
                      {/* Day Number Header */}
                      <div className="flex justify-between items-center px-1.5 py-0.5">
                        <div
                          className={`text-xs font-semibold ${
                            isToday
                              ? "text-white bg-[#C41E3A] w-5 h-5 rounded-full flex items-center justify-center"
                              : isCurrentMonth
                                ? "text-gray-700"
                                : "text-gray-400"
                          }`}
                        >
                          {day.getDate()}
                        </div>
                      </div>

                      {/* Events Container */}
                      <div className="flex-1 flex flex-col gap-0.5 px-0.5 pb-1">
                        {dayHasEvents &&
                          dayEvents.slice(0, 3).map((event, eventIndex) => {
                            const now = new Date();
                            const [endHour, endMinute] =
                              event.timeEnd.split(":");
                            const endDate = new Date(event.date);
                            endDate.setHours(
                              parseInt(endHour) || 0,
                              parseInt(endMinute) || 0,
                              0,
                              0,
                            );
                            const isPast = endDate < now;
                            const isThisEventNeeded =
                              isStaff &&
                              staffNeededToday.some(
                                (sn) => sn.reservationId === event.id,
                              );
                            return (
                              <div
                                key={`ev-${eventIndex}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedEvent(event);
                                  setIsModalOpen(true);
                                }}
                                className={`${
                                  isPast
                                    ? "bg-gray-400 hover:bg-gray-500"
                                    : isThisEventNeeded
                                      ? "bg-yellow-400 hover:bg-yellow-500 !text-yellow-900 font-medium"
                                      : event.status === "approved"
                                        ? "bg-[#4CAF50] hover:bg-[#45a049]"
                                        : event.status === "rejected"
                                          ? "bg-zinc-600 hover:bg-zinc-700"
                                          : "bg-[#2196F3] hover:bg-[#1e88e5]"
                                } cursor-pointer text-white text-[10px] px-1.5 py-0.5 rounded-sm truncate transition-colors w-full`}
                                title={`${event.purpose} - ${event.facility}${isThisEventNeeded ? " (You are needed!)" : isPast ? " (Past)" : ""}`}
                              >
                                {event.facility} - {event.purpose}
                              </div>
                            );
                          })}

                        {dayEvents.length > 3 && (
                          <div className="text-[10px] text-gray-500 px-1 font-medium mt-auto">
                            +{dayEvents.length - 3} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex items-center gap-6 mt-6 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 bg-green-600 rounded"></div>
                  <span className="text-sm text-gray-600">Approved</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 bg-[#2196F3] rounded"></div>
                  <span className="text-sm text-gray-600">Pending</span>
                </div>
                {isStaff && (
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 bg-yellow-400 rounded"></div>
                    <span className="text-sm text-gray-600">
                      You Are Needed
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 bg-gray-400 rounded"></div>
                  <span className="text-sm text-gray-600">Past</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 bg-white border border-gray-300 rounded"></div>
                  <span className="text-sm text-gray-600">Available</span>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Upcoming Events List */}
      <Card className="border-rose-950/10 shadow-sm shadow-rose-900/5 bg-white/95 backdrop-blur">
        <CardHeader>
          <CardTitle>Upcoming Reservations</CardTitle>
          <CardDescription>All scheduled facility reservations</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {events
              .filter((event) => {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                return event.date >= today;
              })
              .sort((a, b) => a.date.getTime() - b.date.getTime())
              .map((event) => (
                <div
                  key={event.id}
                  className="flex items-start justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h4>{event.purpose}</h4>
                      <Badge
                        variant={
                          event.status === "approved" ? "default" : "secondary"
                        }
                        className={
                          event.status === "approved"
                            ? "bg-green-100 text-green-800 hover:bg-green-100"
                            : "bg-yellow-100 text-yellow-800 hover:bg-yellow-100"
                        }
                      >
                        {event.status.charAt(0).toUpperCase() +
                          event.status.slice(1)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                      <div className="flex items-center gap-1">
                        <CalendarIcon className="w-4 h-4" />
                        <span>
                          {event.date.toLocaleDateString("en-US", {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="w-4 h-4" />
                        <span>
                          {formatTime(event.timeStart)} -{" "}
                          {formatTime(event.timeEnd)}
                        </span>
                      </div>
                      <div className="text-gray-500">{event.facility}</div>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </CardContent>
      </Card>

      {/* Reservation Details Modal */}
      {isModalOpen && selectedEvent && (
        <ReservationDetailsModal
          event={selectedEvent}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </div>
  );
}
