import { fetchWithAuth } from "../lib/apiClient";
import { formatBlockedEventTypesLabel } from "../lib/blockedDateUtils";
import { PageHeader } from "./PageHeader";
import { isSameDepartment, getRequesterDepartment } from "../lib/departmentUtils";
import { canManageOrgDirectory } from "../lib/accreditedOrgs";
import { formatPersonnelRole } from "../lib/displayFormatters";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  AlertTriangle,
  Building2,
  Package,
  CheckSquare,
  Plus,
  Users,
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
  facilityType: string;
  date: Date;
  timeStart: string;
  timeEnd: string;
  purpose: string;
  status: string;
  requester: string;
  attendees?: number;
  equipment?: string[];
  personnel?: string[];
  description?: string;
  department?: string;
  activityType?: string;
  approvalStage?: string;
  pendingApprovers?: string[];
  needsMyApproval: boolean;
  dates?: string;
  dateTimes?: string;
  requestingOrg?: string;
  adviserName?: string;
  adviserEmail?: string;
  adviserStatus?: string;
  requestedAmenities?: string[];
  jointSponsorship?: {
    isJointSponsored: boolean;
    partnerName?: string | null;
    contractFileName?: string | null;
    contractUrl?: string | null;
  } | null;
  supportingLetter?: {
    reference?: string | null;
    fileName?: string | null;
    fileUrl?: string | null;
  } | null;
  specialConsideration?: string | null;
  layoutDescription?: string | null;
  layoutFileUrl?: string | null;
  formVariant?: string | null;
  docControlNo?: string | null;
  suspendClasses?: boolean;
}

interface FacilityAvailability {
  id: string;
  name: string;
  type: string;
  isAvailable: boolean;
}

export function CalendarView({ currentUser }: CalendarViewProps) {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [selectedEvent, setSelectedEvent] = useState<EventDetails | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [events, setEvents] = useState<EventDetails[]>([]);
  const [blockedDates, setBlockedDates] = useState<
    Array<{
      id: string;
      facilityId: string;
      facility?: { id: string; name: string };
      dateStart: string;
      dateEnd: string;
      reason: string;
      blockedEventTypes?: string;
    }>
  >([]);
  const [facilities, setFacilities] = useState<FacilityAvailability[]>([]);
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [facilityTypeFilter, setFacilityTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [staffNeededDates, setStaffNeededDates] = useState<
    { date: Date; eventName: string; facility: string; reservationId: string }[]
  >([]);

  const isStaff = currentUser.role === "staff";
  const canCreateRequest = ["student", "faculty", "admin", "guest"].includes(currentUser.role);
  const canReviewApprovals =
    currentUser.role === "admin" ||
    currentUser.role === "faculty" ||
    (currentUser.role === "staff" &&
      ["accountant", "accounting_staff", "safety_officer", "venue_coordinator", "sports_development_office", "mechanical_engineer", "ict_head"].includes(currentUser.subtype || ""));

  const canActOnStage = (stage: any, booking?: any): boolean => {
    if (booking?.status && !["pending", "confirmed"].includes(booking.status)) return false;
    if (stage.status !== "pending") return false;
    if (currentUser.role === "faculty") {
      const userEmailLower = (currentUser.email || "").toLowerCase();
      if (
        stage.roleType === "organization-adviser" &&
        booking?.endorsedAdviserEmail &&
        booking.endorsedAdviserEmail.toLowerCase() === userEmailLower
      ) {
        return true;
      }
      if (currentUser.subtype === "sac" && stage.roleType === "organization-adviser") {
        return Boolean(
          booking?.adviserEmail &&
            booking.adviserEmail.toLowerCase() === userEmailLower,
        );
      }
      if ((currentUser.department || "").toUpperCase().includes("NSTP")) {
        return ["nstp-coordinator", "resource-nstp"].includes(stage.roleType);
      }
      if (currentUser.subtype === "advisor") {
        if (stage.roleType !== "organization-adviser") return false;
        if (booking?.adviserEmail || booking?.endorsedAdviserEmail) {
          return (
            (booking.adviserEmail || "").toLowerCase() === userEmailLower ||
            (booking.endorsedAdviserEmail || "").toLowerCase() === userEmailLower
          );
        }
        let adviserOrgs: string[] = [];
        try {
          const parsed = currentUser.organizations ? JSON.parse(currentUser.organizations) : [];
          if (Array.isArray(parsed)) {
            adviserOrgs = parsed.map((o: any) => String(o).toLowerCase().trim()).filter(Boolean);
          }
        } catch {}
        if (adviserOrgs.length === 0) return true;
        const reqOrg = (booking?.requestingOrg || booking?.user?.organization || "").toLowerCase();
        const approverDept = currentUser.endorsedByDepartment || currentUser.department;
        const requesterDept = getRequesterDepartment(booking);
        const matchesOrg = Boolean(reqOrg && adviserOrgs.some((o) => reqOrg.includes(o) || o.includes(reqOrg)));
        const matchesDept = Boolean(approverDept && requesterDept && isSameDepartment(approverDept, requesterDept));
        return matchesOrg || matchesDept;
      }
      const approverDept = currentUser.endorsedByDepartment || currentUser.department;
      const requesterDept = getRequesterDepartment(booking);
      return stage.roleType === "initial-faculty" && isSameDepartment(approverDept, requesterDept);
    }
    if (currentUser.role === "staff") {
      const roleTypesBySubtype: Record<string, string[]> = {
        safety_officer: ["safety-officer"],
        venue_coordinator: ["venue-coordinator"],
        sports_development_office: ["sports-development-office"],
        mechanical_engineer: ["mechanical-engineer"],
        ict_head: ["ict-director", "resource-ict"],
        ict_tech_head: ["ict-director", "resource-ict"],
        ict_supervisor: ["ict-director", "resource-ict"],
        accountant: ["accountant", "accountant-revalidation"],
        accounting_staff: ["accountant", "accountant-revalidation"],
      };
      return roleTypesBySubtype[currentUser.subtype || ""]?.includes(stage.roleType) || false;
    }
    if (currentUser.role === "admin") {
      if (currentUser.subtype === "vp_administration") {
        return ["vp-admin", "final-admin-final"].includes(stage.roleType);
      }
      if (currentUser.subtype === "gbmo") {
        return ["final-admin", "sports-development-office"].includes(stage.roleType);
      }
    }
    return false;
  };

  useEffect(() => {
    fetchWithAuth("/api/blocked-dates")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setBlockedDates(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchWithAuth("/api/bookings")
      .then((res) => res.json())
      .then((data) => {
        if (!Array.isArray(data)) {
          setEvents([]);
          return;
        }
        const mapped: EventDetails[] = [];

        data.forEach((b: any) => {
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
          } catch (e) { }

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
              facilityType: b.facility?.type || "other",
              date: date,
              timeStart: timeStart,
              timeEnd: timeEnd,
              purpose: b.purpose,
              status: b.status || "pending",
              requester: b.user?.name || "Unknown",
              attendees: b.expectedAttendees,
              department: b.user?.department || "",
              activityType: b.activityType || "student",
              description: b.programDetails || b.purpose,
              equipment: (() => {
                if (Array.isArray(b.resourceRequests)) {
                  return b.resourceRequests.map((request: any) => {
                    const name = request.resource?.name || request.equipment?.name;
                    return name
                      ? `${name}${request.quantityRequested > 1 ? ` ×${request.quantityRequested}` : ""}`
                      : null;
                  }).filter(Boolean);
                }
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
                if (Array.isArray(b.personnel)) {
                  return b.personnel
                    .map((item: any) => {
                      if (!item?.role) return null;
                      const roleLabel = formatPersonnelRole(item.role);
                      const countStr =
                        item.maxStaff && item.maxStaff !== item.minStaff
                          ? `${item.minStaff || 1}–${item.maxStaff}`
                          : `${item.minStaff || 1}`;
                      return `${roleLabel} (${countStr} staff)`;
                    })
                    .filter(Boolean);
                }
                if (!b.personnelNeeded) return [];
                if (Array.isArray(b.personnelNeeded)) return b.personnelNeeded.map((r: string) => formatPersonnelRole(r));
                try {
                  const p = JSON.parse(b.personnelNeeded);
                  return Array.isArray(p) ? p.map((r: string) => formatPersonnelRole(r)) : [];
                } catch {
                  return [];
                }
              })(),
              approvalStage: b.workflowStages?.find((stage: any) => stage.status === "pending")?.stageName,
              pendingApprovers: Array.isArray(b.workflowStages)
                ? b.workflowStages.filter((s: any) => s.status === "pending").map((s: any) => s.stageName).filter(Boolean)
                : [],
              needsMyApproval: b.workflowStages?.some((stage: any) => canActOnStage(stage, b)) || false,
              dates: b.dates,
              dateTimes: b.dateTimes,
              requestingOrg: b.requestingOrg || "",
              adviserName: b.adviserName || "",
              adviserEmail: b.adviserEmail || "",
              adviserStatus: b.adviserStatus || "",
              requestedAmenities: Array.isArray(b.requestedAmenities) ? b.requestedAmenities : [],
              jointSponsorship: b.jointSponsorship || null,
              supportingLetter: b.supportingLetter || null,
              specialConsideration: b.specialConsideration || null,
              layoutDescription: b.layoutDescription || null,
              layoutFileUrl: b.layoutFileUrl || null,
              formVariant: b.formVariant || null,
              docControlNo: b.docControlNo || null,
              suspendClasses: Boolean(b.suspendClasses),
            });
          });
        });
        setEvents(mapped);
      })
      .catch((err) => console.error("Failed to fetch calendar events:", err));
  }, [currentUser.email, currentUser.role, currentUser.subtype, currentUser.department, currentUser.endorsedByDepartment]);

  useEffect(() => {
    fetchWithAuth("/api/facilities")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setFacilities(data);
      })
      .catch((err) => console.error("Failed to fetch facility availability:", err));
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
      .catch(() => { });
  }, [isStaff, currentUser.email]);

  const departments = Array.from(
    new Set(events.map((event) => event.department).filter((department): department is string => Boolean(department))),
  ).sort((a, b) => a.localeCompare(b));
  const facilityTypes = Array.from(
    new Set(facilities.map((facility) => facility.type).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));
  const visibleEvents = events.filter((event) => {
    if (departmentFilter !== "all" && event.department !== departmentFilter) return false;
    if (facilityTypeFilter !== "all" && event.facilityType !== facilityTypeFilter) return false;
    if (statusFilter === "needs-action" && !event.needsMyApproval) return false;
    if (statusFilter === "pending" && !["pending", "confirmed"].includes(event.status)) return false;
    if (statusFilter === "approved" && !["approved", "confirmed"].includes(event.status)) return false;
    if (statusFilter === "completed" && event.status !== "completed") return false;
    if (statusFilter === "rejected" && event.status !== "rejected") return false;
    if (statusFilter === "expired" && event.status !== "expired") return false;
    if (statusFilter === "cancelled" && event.status !== "cancelled") return false;
    return true;
  });
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const nextWeek = new Date(startOfToday);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const todayEventCount = visibleEvents.filter((event) => event.date.toDateString() === startOfToday.toDateString()).length;
  const nextSevenDaysCount = visibleEvents.filter((event) => event.date >= startOfToday && event.date < nextWeek).length;
  const pendingApprovalCount = visibleEvents.filter((event) => ["pending", "confirmed"].includes(event.status)).length;
  const myActionCount = visibleEvents.filter((event) => event.needsMyApproval).length;
  const availableFacilityCount = facilities.filter((facility) => facility.isAvailable).length;

  const getEventColorClass = (event: EventDetails, isStaffNeeded = false) => {
    if (event.status === "completed") return "bg-violet-600 hover:bg-violet-700";
    if (event.status === "rejected" || event.status === "expired" || event.status === "cancelled") return "bg-zinc-600 hover:bg-zinc-700";
    if (event.needsMyApproval) return "bg-rose-600 hover:bg-rose-700";
    if (isStaffNeeded) return "bg-yellow-400 hover:bg-yellow-500 !text-yellow-900 font-medium";
    if (event.status === "approved" || event.status === "confirmed") return "bg-[#4CAF50] hover:bg-[#45a049]";
    if (event.status === "pending") return "bg-[#2196F3] hover:bg-[#1e88e5]";
    return "bg-gray-400 hover:bg-gray-500";
  };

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
    return visibleEvents.some(
      (event) => event.date.toDateString() === date.toDateString(),
    );
  };

  // Get events for a specific date
  const getEventsForDate = (date: Date) => {
    return visibleEvents.filter(
      (event) => event.date.toDateString() === date.toDateString(),
    );
  };

  // Get grouped blocked-date notices for a specific date
  const getBlockedGroupsForDate = (date: Date) => {
    const toYmd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const dayYmd = toYmd(date);
    const matches = blockedDates.filter((b) => {
      const start = new Date(b.dateStart);
      const end = new Date(b.dateEnd);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
      return dayYmd >= toYmd(start) && dayYmd <= toYmd(end);
    });
    const grouped = new Map<
      string,
      { reason: string; blockedEventTypes: string; facilities: string[] }
    >();
    for (const b of matches) {
      const types = b.blockedEventTypes || "all";
      const key = `${b.reason}|${types}`;
      const existing = grouped.get(key);
      const facName = b.facility?.name || "Facility";
      if (existing) {
        if (!existing.facilities.includes(facName)) existing.facilities.push(facName);
      } else {
        grouped.set(key, { reason: b.reason, blockedEventTypes: types, facilities: [facName] });
      }
    }
    return Array.from(grouped.values());
  };

  // Get events for a specific date and time slot (HH:MM string comparison)
  const getEventForTimeSlot = (date: Date, timeSlot: string) => {
    return visibleEvents.find((event) => {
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
      <PageHeader
        title={currentUser.name ? `Welcome, ${currentUser.name}` : "Facility Calendar"}
        subtitle="Your overall view of campus schedules, availability, and approval activity"
        actions={
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto">
            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] sm:text-xs py-0.5 sm:py-1 px-2 sm:px-3 shadow-2xs font-medium whitespace-nowrap">
              <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-500 inline-block mr-1 sm:mr-1.5" />
              {events.filter(e => e.status === "approved").length} Confirmed
            </Badge>
            <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] sm:text-xs py-0.5 sm:py-1 px-2 sm:px-3 shadow-2xs font-medium whitespace-nowrap">
              <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-blue-500 inline-block mr-1 sm:mr-1.5" />
              {events.filter(e => e.status === "pending").length} Incoming for Approval
            </Badge>
            {canCreateRequest && (
              <button
                type="button"
                onClick={() => navigate("/request")}
                className="ml-auto sm:ml-0 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md bg-[#C41E3A] hover:bg-[#8B1538] text-white text-[10px] sm:text-xs h-6 sm:h-auto py-0.5 sm:py-1 px-2 sm:px-3 shadow-2xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                New Request
              </button>
            )}
          </div>
        }
      />

      {/* At-a-glance schedule and approval overview */}
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-2.5 sm:gap-3">
        <Card className="gap-1 sm:gap-1.5 py-3 px-3.5 sm:p-4 shadow-2xs">
          <CardHeader className="p-0 gap-0.5">
            <CardDescription className="text-[11px] sm:text-xs font-medium">Events Today</CardDescription>
            <CardTitle className="text-xl sm:text-2xl font-bold leading-tight">{todayEventCount}</CardTitle>
          </CardHeader>
          <CardContent className="p-0 [&:last-child]:pb-0 text-[11px] sm:text-xs text-gray-500 leading-snug">On the selected filters</CardContent>
        </Card>
        <Card className="gap-1 sm:gap-1.5 py-3 px-3.5 sm:p-4 shadow-2xs">
          <CardHeader className="p-0 gap-0.5">
            <CardDescription className="text-[11px] sm:text-xs font-medium">Next 7 Days</CardDescription>
            <CardTitle className="text-xl sm:text-2xl font-bold leading-tight">{nextSevenDaysCount}</CardTitle>
          </CardHeader>
          <CardContent className="p-0 [&:last-child]:pb-0 text-[11px] sm:text-xs text-gray-500 leading-snug">Upcoming reservations</CardContent>
        </Card>
        <Card className="gap-1 sm:gap-1.5 py-3 px-3.5 sm:p-4 shadow-2xs">
          <CardHeader className="p-0 gap-0.5">
            <CardDescription className="text-[11px] sm:text-xs font-medium">Pending Approval</CardDescription>
            <CardTitle className="text-xl sm:text-2xl font-bold leading-tight text-amber-600">{pendingApprovalCount}</CardTitle>
          </CardHeader>
          <CardContent className="p-0 [&:last-child]:pb-0 text-[11px] sm:text-xs text-gray-500 leading-snug">Requests in the approval workflow</CardContent>
        </Card>
        <Card className={`gap-1 sm:gap-1.5 py-3 px-3.5 sm:p-4 shadow-2xs ${myActionCount > 0 ? "border-rose-300 bg-rose-50" : ""}`}>
          <CardHeader className="p-0 gap-0.5">
            <CardDescription className="text-[11px] sm:text-xs font-medium">{canReviewApprovals ? "Needs Your Review" : "Approval Bottlenecks"}</CardDescription>
            <CardTitle className={`text-xl sm:text-2xl font-bold leading-tight ${myActionCount > 0 ? "text-rose-700" : "text-gray-900"}`}>
              {canReviewApprovals ? myActionCount : pendingApprovalCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 [&:last-child]:pb-0 text-[11px] sm:text-xs text-gray-600 leading-snug">
            {canReviewApprovals ? "Pending at a stage you can review" : "Waiting on an approver"}
          </CardContent>
        </Card>
        <Card className="col-span-2 xl:col-span-1 gap-1 sm:gap-1.5 py-3 px-3.5 sm:p-4 shadow-2xs">
          <div className="flex flex-row items-center justify-between xl:flex-col xl:items-stretch gap-2 xl:gap-1">
            <CardHeader className="p-0 gap-0.5">
              <CardDescription className="text-[11px] sm:text-xs font-medium">Facilities Available</CardDescription>
              <CardTitle className="text-xl sm:text-2xl font-bold leading-tight">{availableFacilityCount} / {facilities.length}</CardTitle>
            </CardHeader>
            <CardContent className="p-0 [&:last-child]:pb-0 text-[11px] sm:text-xs text-gray-500 leading-snug text-right xl:text-left">Current facility availability</CardContent>
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {canReviewApprovals && (
          <Button variant="outline" onClick={() => navigate("/approvals")}>
            <CheckSquare className="w-4 h-4 mr-2" />
            Open Approval List
            {myActionCount > 0 && (
              <Badge className="ml-2 bg-rose-600 text-white">{myActionCount}</Badge>
            )}
          </Button>
        )}
        {currentUser.role === "admin" && currentUser.subtype === "gbmo" && (
          <Button variant="outline" onClick={() => navigate("/facilities")}>
            <Building2 className="w-4 h-4 mr-2" />
            Facility Management
          </Button>
        )}
        {(currentUser.role === "admin" ||
          (currentUser.role === "staff" && ["technical", "ict_head", "gbmo"].includes(currentUser.subtype || ""))) && (
            <Button variant="outline" onClick={() => navigate("/resource-calendar")}>
              <Package className="w-4 h-4 mr-2" />
              Resource Tracking
            </Button>
          )}
        {canManageOrgDirectory(currentUser) && (
          <Button variant="outline" onClick={() => navigate("/users")}>
            <Users className="w-4 h-4 mr-2" />
            Manage Org Directory
          </Button>
        )}
      </div>

      {/* Calendar filters */}
      <Card className="py-0 shadow-2xs">
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 p-3.5 sm:p-5 [&:last-child]:pb-3.5 sm:[&:last-child]:pb-5">
          <div className="space-y-1">
            <label className="text-xs font-medium text-gray-600" htmlFor="calendar-department-filter">
              Office / Department
            </label>
            <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
              <SelectTrigger id="calendar-department-filter">
                <SelectValue placeholder="All offices / departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All offices / departments</SelectItem>
                {departments.map((department) => (
                  <SelectItem key={department} value={department}>{department}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-gray-600" htmlFor="calendar-facility-type-filter">
              Facility Type
            </label>
            <Select value={facilityTypeFilter} onValueChange={setFacilityTypeFilter}>
              <SelectTrigger id="calendar-facility-type-filter">
                <SelectValue placeholder="All facility types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All facility types</SelectItem>
                {facilityTypes.map((type) => (
                  <SelectItem key={type} value={type}>{type.replace(/^\w/, (letter) => letter.toUpperCase())}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-gray-600" htmlFor="calendar-status-filter">
              Approval Status
            </label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger id="calendar-status-filter">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="needs-action">Needs my action</SelectItem>
                <SelectItem value="pending">Pending approval</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
                <SelectItem value="cancelled">Cancelled by User</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Main Calendar Card */}
      <Card className="border-rose-950/10 shadow-sm shadow-rose-900/5 bg-white/95 backdrop-blur py-0 gap-3 sm:gap-5">
        <CardHeader className="flex flex-col md:flex-row items-start md:items-center justify-between p-3.5 sm:p-6 pb-2 sm:pb-3 gap-3">
          <div className="flex-1">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight uppercase">
              {viewMode === "week"
                ? `${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${weekEnd.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                : currentMonth.toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
            </h2>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-4 w-full md:w-auto overflow-hidden">
            {/* View Mode Toggle */}
            <div
              className="flex items-center bg-gray-100/70 p-1 rounded-lg flex-1 sm:flex-none sm:w-auto overflow-x-auto [&::-webkit-scrollbar]:hidden"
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
            <div className="flex items-center gap-1.5 shrink-0">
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

        <CardContent className="px-3 pb-4 sm:px-6 sm:pb-6 [&:last-child]:pb-4 sm:[&:last-child]:pb-6">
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
                            className={`h-full relative ${event
                              ? "bg-white"
                              : isToday
                                ? "bg-red-50/30"
                                : "bg-white"
                              } hover:bg-gray-50 transition-colors`}
                          >
                            {event &&
                              isEventStart(event, timeSlot) &&
                              (() => {
                                return (
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    className={`absolute inset-0 ${getEventColorClass(event)} text-white p-2 rounded-sm overflow-hidden m-0.5 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2`}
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
                                    aria-label={`View details for ${event.purpose} at ${event.facility}, ${event.status}${event.needsMyApproval ? ", needs your review" : ""}`}
                                  >
                                    <p className="text-xs truncate flex items-center gap-1">
                                      {event.status === "pending" && (
                                        <span
                                          className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-red-600 text-white text-[9px] font-bold shrink-0"
                                          title={event.pendingApprovers?.length ? `Pending: ${event.pendingApprovers.join(", ")}` : "Pending approval"}
                                        >
                                          !
                                        </span>
                                      )}
                                      <span className="truncate">{event.purpose}</span>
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
                                      department={event.department}
                                      status={event.status}
                                      equipment={event.equipment}
                                      approvalStage={event.approvalStage}
                                      pendingApprovers={event.pendingApprovers}
                                      needsMyApproval={event.needsMyApproval}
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
                  const dayBlockedGroups = getBlockedGroupsForDate(day);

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
                      className={`min-h-[75px] md:min-h-[85px] lg:min-h-[95px] xl:min-h-[105px] flex flex-col ${isToday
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
                          className={`text-xs font-semibold ${isToday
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
                        {dayBlockedGroups.slice(0, 2).map((bg, bgIdx) => {
                          const scopeLabel =
                            bg.facilities.length >= 10
                              ? `All Facilities (${bg.facilities.length})`
                              : bg.facilities.length === 1
                                ? bg.facilities[0]
                                : `${bg.facilities.length} Facilities`;
                          const typesLabel = formatBlockedEventTypesLabel(bg.blockedEventTypes);
                          return (
                            <div
                              key={`blk-${bgIdx}`}
                              onClick={(e) => e.stopPropagation()}
                              className="bg-red-100 text-red-800 border border-red-200 text-[10px] font-medium px-1.5 py-0.5 rounded-sm truncate w-full"
                              title={`Blocked: ${bg.reason} • ${scopeLabel} • ${typesLabel}`}
                            >
                              Blocked: {bg.reason} ({scopeLabel})
                            </div>
                          );
                        })}
                        {dayHasEvents &&
                          dayEvents.slice(0, 3).map((event, eventIndex) => {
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
                                className={`${getEventColorClass(event, isThisEventNeeded)} cursor-pointer text-white text-[10px] px-1.5 py-0.5 rounded-sm truncate transition-colors w-full flex items-center gap-1`}
                                title={`${event.purpose} - ${event.facility} - ${event.status}${event.pendingApprovers?.length ? ` - Pending: ${event.pendingApprovers.join(", ")}` : ""}${event.department ? ` - ${event.department}` : ""}${event.equipment?.length ? ` - Resources: ${event.equipment.join(", ")}` : ""}${event.needsMyApproval ? " - Needs your review" : ""}${isThisEventNeeded ? " - You are needed" : ""}`}
                              >
                                {event.status === "pending" && (
                                  <span
                                    className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-red-600 text-white text-[9px] font-bold shrink-0"
                                    aria-label="Pending approval alert"
                                  >
                                    !
                                  </span>
                                )}
                                <span className="truncate">{event.facility} - {event.purpose}</span>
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
              <div className="flex items-center gap-4 mt-6 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 bg-green-600 rounded"></div>
                  <span className="text-sm text-gray-600">Approved</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 bg-[#2196F3] rounded"></div>
                  <span className="text-sm text-gray-600">Pending</span>
                </div>
                {canReviewApprovals && (
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 bg-rose-600 rounded"></div>
                    <span className="text-sm text-gray-600">Needs your review</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 bg-violet-600 rounded"></div>
                  <span className="text-sm text-gray-600">Completed</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 bg-zinc-600 rounded"></div>
                  <span className="text-sm text-gray-600">Rejected / Expired / Cancelled</span>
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
                  <div className="w-5 h-5 bg-red-100 border border-red-300 rounded"></div>
                  <span className="text-sm text-gray-600">Blocked Date</span>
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
          <CardDescription>Upcoming events matching the selected calendar filters</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {visibleEvents
              .filter((event) => {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                return event.date >= today;
              })
              .sort((a, b) => a.date.getTime() - b.date.getTime())
              .slice(0, 12)
              .map((event, index) => (
                <div
                  key={`${event.id}-${event.date.toISOString()}-${index}`}
                  className="flex flex-wrap items-start justify-between gap-3 p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h4>{event.purpose}</h4>
                      <Badge
                        variant="secondary"
                        className={
                          event.status === "approved" || event.status === "confirmed"
                            ? "bg-green-100 text-green-800 hover:bg-green-100"
                            : event.status === "completed"
                              ? "bg-violet-100 text-violet-800 hover:bg-violet-100"
                              : event.status === "rejected" || event.status === "expired" || event.status === "cancelled"
                                ? "bg-zinc-100 text-zinc-800 hover:bg-zinc-100"
                                : event.needsMyApproval
                                  ? "bg-rose-100 text-rose-800 hover:bg-rose-100"
                                  : "bg-blue-100 text-blue-800 hover:bg-blue-100"
                        }
                      >
                        {event.needsMyApproval && <AlertTriangle className="w-3 h-3 mr-1" />}
                        {event.status === "cancelled"
                          ? "Cancelled by User"
                          : event.status.charAt(0).toUpperCase() +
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
                      {event.department && <div className="text-gray-500">{event.department}</div>}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedEvent(event);
                      setIsModalOpen(true);
                    }}
                  >
                    Quick view
                  </Button>
                </div>
              ))}
            {visibleEvents.filter((event) => event.date >= startOfToday).length === 0 && (
              <p className="text-sm text-gray-500 py-4 text-center">
                No upcoming reservations match these filters.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Reservation Details Modal */}
      {isModalOpen && selectedEvent && (
        <ReservationDetailsModal
          event={selectedEvent}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          canReview={canReviewApprovals && selectedEvent.needsMyApproval}
          onOpenApprovals={() => navigate(`/approvals?reservationId=${encodeURIComponent(selectedEvent.id)}`)}
        />
      )}
    </div>
  );
}
