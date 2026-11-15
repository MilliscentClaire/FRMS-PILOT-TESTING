import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { ProgressTracker } from "./ProgressTracker";

const PERSONNEL_LABELS: Record<string, string> = {
  janitorial: "Janitorial",
  security: "Security",
  ict_technician: "ICT Technician",
  electrician: "Electricians",
  operator: "Operators",
  sound_operator: "Sound System Operator",
  generator_operator: "Generator Set Operator",
};
const SPECIAL_LABELS: Record<string, string> = {
  glee_club: "Glee Club",
  hs_majorettes: "H/S Majorettes",
  college_band: "College Band",
  cat_rotc_colors: "CAT/ROTC Colors",
  hs_dxmc: "H/S DXMC",
  college_majorettes: "College Majorettes",
  van_vpaas: "Van (to be approved by VPAAS)",
};
const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  student: "Student Sponsored",
  university: "University Sponsored",
  guest: "Guest Event",
  academic: "Academic",
  seminar_workshop: "Seminar / Workshop",
  sporting_event: "Sporting Event",
  university_sponsored: "University Sponsored",
  training: "Training",
  others: "Others",
};
const ICT_KEYWORDS = [
  "sound",
  "microphone",
  "mic",
  "projector",
  "laptop",
  "camera",
  "speaker",
  "screen",
  "television",
  "tv",
  "internet",
  "wifi",
  "computer",
  "printer",
  "led wall",
  "multimedia",
];
const SPECIAL_KEYS = Object.keys(SPECIAL_LABELS);
const PERSONNEL_KEYS = Object.keys(PERSONNEL_LABELS);

const getStatusBadge = (status: string) => {
  switch (status) {
    case "approved":
      return (
        <Badge className="bg-green-100 text-green-700 hover:bg-green-100 border-none">
          Approved
        </Badge>
      );
    case "rejected":
      return <Badge variant="destructive">Rejected</Badge>;
    case "expired":
      return (
        <Badge className="bg-zinc-600 text-white hover:bg-zinc-600 border-none">
          Expired
        </Badge>
      );
    case "cancelled":
      return (
        <Badge className="bg-slate-600 text-white hover:bg-slate-600 border-none">
          Cancelled by User
        </Badge>
      );
    default:
      return (
        <Badge
          variant="secondary"
          className="bg-yellow-100 text-yellow-700 hover:bg-yellow-100 border-none"
        >
          In Progress
        </Badge>
      );
  }
};

const parseArrayField = (field: any): string[] => {
  if (!field) return [];
  if (Array.isArray(field)) return field;
  try {
    const p = JSON.parse(field);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
};

const SectionTitle = ({ num, title }: { num: number; title: string }) => (
  <div className="flex items-center gap-2 mb-3 mt-4">
    <div className="w-6 h-6 rounded-full bg-[#C41E3A] text-white text-xs flex items-center justify-center font-bold shrink-0">
      {num}
    </div>
    <h4 className="font-semibold text-gray-800">{title}</h4>
  </div>
);

const InfoRow = ({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) => {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="grid grid-cols-2 gap-2 py-1.5 border-b border-gray-100 last:border-0 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="font-medium text-gray-900">{String(value)}</span>
    </div>
  );
};

interface RequestDetailsDialogProps {
  request: any | null;
  isOpen: boolean;
  onClose: (open: boolean) => void;
}

export function RequestDetailsDialog({
  request,
  isOpen,
  onClose,
}: RequestDetailsDialogProps) {
  if (!request) return null;

  const equipmentNeeded = parseArrayField(request.equipmentNeeded);
  const personnelNeeded = parseArrayField(request.personnelNeeded);

  // Split equipment into Physical and ICT
  const physicalResources = equipmentNeeded.filter(
    (item: string) =>
      !ICT_KEYWORDS.some((kw) => item.toLowerCase().includes(kw)),
  );
  const ictResources = equipmentNeeded.filter((item: string) =>
    ICT_KEYWORDS.some((kw) => item.toLowerCase().includes(kw)),
  );

  // Split personnel into staff vs social/special services
  const regularPersonnel = personnelNeeded.filter(
    (v: string) =>
      PERSONNEL_KEYS.includes(v) ||
      (!SPECIAL_KEYS.includes(v) && !PERSONNEL_KEYS.includes(v)),
  );
  const specialPersonnel = personnelNeeded.filter((v: string) =>
    SPECIAL_KEYS.includes(v),
  );
  // Separate: check both lists explicitly
  const staffPersonnel = personnelNeeded.filter((v: string) =>
    PERSONNEL_KEYS.includes(v),
  );
  const socialPersonnel = personnelNeeded.filter((v: string) =>
    SPECIAL_KEYS.includes(v),
  );
  // Any that don't match either list — show in staff section
  const unknownPersonnel = personnelNeeded.filter(
    (v: string) => !PERSONNEL_KEYS.includes(v) && !SPECIAL_KEYS.includes(v),
  );

  const getPersonnelLabel = (v: string) =>
    PERSONNEL_LABELS[v] || SPECIAL_LABELS[v] || v;

  let parsedDates: string[] = [];
  let parsedTimes: Record<string, { start: string; end: string }> = {};
  try {
    if (request.dates) parsedDates = JSON.parse(request.dates);
    if (request.dateTimes) parsedTimes = JSON.parse(request.dateTimes);
  } catch (e) {}

  const firstDateKey = parsedDates[0]
    ? new Date(parsedDates[0]).toDateString()
    : "";
  const timeDisplay = (() => {
    if (parsedTimes[firstDateKey])
      return (
        parsedTimes[firstDateKey].start + " - " + parsedTimes[firstDateKey].end
      );
    const st = request.timeStart ? new Date(request.timeStart) : null;
    const en = request.timeEnd ? new Date(request.timeEnd) : null;
    if (st && en) {
      const fmt = (d: Date) =>
        d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return fmt(st) + " - " + fmt(en);
    }
    return "";
  })();

  const dateDisplay =
    parsedDates.length > 0
      ? parsedDates
          .map((d: string) =>
            new Date(d).toLocaleDateString("en-US", {
              month: "numeric",
              day: "numeric",
              year: "numeric",
            }),
          )
          .join(", ")
      : request.timeStart
        ? new Date(request.timeStart).toLocaleDateString("en-US", {
            month: "numeric",
            day: "numeric",
            year: "numeric",
          })
        : "";

  const activityTypeLabel =
    ACTIVITY_TYPE_LABELS[request.activityType as string] ||
    request.activityType ||
    "";

  const hasPersonnel = staffPersonnel.length > 0 || unknownPersonnel.length > 0;
  const hasSocial = socialPersonnel.length > 0;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[95vw] max-w-2xl max-h-[90dvh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-3 shrink-0 border-b border-gray-100">
          <DialogTitle>Request Details</DialogTitle>
          <DialogDescription>
            Full information about the facility reservation request
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 pt-2">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-700">Status</span>
            {getStatusBadge(request.status)}
          </div>

          {request.workflowStages && request.workflowStages.length > 0 && (
            <div className="bg-gray-50 p-4 rounded-lg mb-4">
              <h4 className="font-medium text-gray-900 mb-4">
                Approval Progress
              </h4>
              <ProgressTracker
                stages={request.workflowStages}
                variant="detailed"
              />
            </div>
          )}

          {/* ① Activity Details */}
          <SectionTitle num={1} title="Activity Details" />
          <div className="bg-gray-50 rounded-lg p-4">
            <InfoRow label="Event Type" value={activityTypeLabel} />
            <InfoRow label="Event Name" value={request.purpose} />
            <InfoRow label="Date(s)" value={dateDisplay} />
            <InfoRow label="Time" value={timeDisplay} />
            <InfoRow label="Organization" value={request.requestingOrg} />
            <InfoRow
              label="Department"
              value={request.requestingDepartment || request.user?.department}
            />
            <InfoRow
              label="Contact Person"
              value={request.contactPerson || request.user?.name}
            />
            <InfoRow
              label="Contact Phone"
              value={request.contactPhone || request.user?.phone}
            />
            <InfoRow
              label="Contact Email"
              value={request.contactEmail || request.user?.email}
            />
            <InfoRow
              label="Participants / Audiences"
              value={request.participants}
            />
            <div className="py-1.5 border-b border-gray-100 last:border-0 text-sm">
              <p className="text-gray-500 mb-1">Program/Nature of Activity</p>
              <p className="text-gray-900">{request.programDetails || "—"}</p>
            </div>
          </div>

          {/* ② Venue & Attendees */}
          <SectionTitle num={2} title="Venue & Attendees" />
          <div className="bg-gray-50 rounded-lg p-4">
            <InfoRow
              label="Venue"
              value={request.facility?.name || request.facility || "Unknown"}
            />
            <InfoRow
              label="Expected Attendees"
              value={
                request.expectedAttendees
                  ? request.expectedAttendees + " people"
                  : null
              }
            />
            {request.suspendClasses && (
              <InfoRow label="Suspension of Classes" value="Requested" />
            )}
          </div>

          {/* ③ Resources & Equipment */}
          {equipmentNeeded.length > 0 && (
            <>
              <SectionTitle num={3} title="Resources & Equipment" />
              <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                {physicalResources.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wider">
                      Physical Resources
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {physicalResources.map((item: string, idx: number) => (
                        <Badge
                          key={idx}
                          variant="outline"
                          className="text-gray-700 bg-white"
                        >
                          {item}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {ictResources.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wider">
                      ICT Resources
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ictResources.map((item: string, idx: number) => (
                        <Badge
                          key={idx}
                          variant="outline"
                          className="bg-blue-50 text-blue-700"
                        >
                          {item}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ④ Personnel Services */}
          {(hasPersonnel || hasSocial) && (
            <>
              <SectionTitle num={4} title="Personnel Services" />
              <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                {hasPersonnel && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wider">
                      Staff Support
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {[...staffPersonnel, ...unknownPersonnel].map(
                        (v: string, idx: number) => (
                          <Badge
                            key={idx}
                            variant="outline"
                            className="bg-green-50 text-green-700"
                          >
                            {getPersonnelLabel(v)}
                          </Badge>
                        ),
                      )}
                    </div>
                  </div>
                )}
                {hasSocial && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wider">
                      Social / Special Services
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {socialPersonnel.map((v: string, idx: number) => (
                        <Badge
                          key={idx}
                          variant="outline"
                          className="bg-purple-50 text-purple-700"
                        >
                          {getPersonnelLabel(v)}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Adviser Info */}
          {request.adviserName && (
            <>
              <SectionTitle num={5} title="Adviser Information" />
              <div className="bg-gray-50 rounded-lg p-4">
                <InfoRow label="Adviser Name" value={request.adviserName} />
                <InfoRow label="Adviser Email" value={request.adviserEmail} />
                <InfoRow label="Adviser Status" value={request.adviserStatus} />
              </div>
            </>
          )}

          <div className="text-xs text-gray-400 pt-4 border-t border-gray-100 mt-4 space-y-1">
            {request.createdAt && (
              <p>Submitted: {new Date(request.createdAt).toLocaleString()}</p>
            )}
            {request.updatedAt && request.updatedAt !== request.createdAt && (
              <p>
                Resubmitted/Edited:{" "}
                {new Date(request.updatedAt).toLocaleString()}
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="p-6 pt-3 shrink-0 border-t border-gray-100 bg-white">
          <Button variant="outline" onClick={() => onClose(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
