import React from "react";
import { JointContractBanner } from "./JointContractBanner";
import { getFormClassificationBadgeMeta } from "../lib/formTypeRules";
import { formatActivityType, formatAdviserStatus } from "../lib/displayFormatters";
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

  // Normalize equipment from Prisma `resourceRequests` relation first, falling back to legacy `equipmentNeeded`
  const structuredResources: Array<{
    label: string;
    isIct: boolean;
    quantity: number;
    status?: string;
  }> =
    Array.isArray(request.resourceRequests) && request.resourceRequests.length > 0
      ? request.resourceRequests.map((rr: any) => {
          const name = rr?.resource?.name || rr?.name || "Equipment";
          const qty = Number(rr?.quantityRequested) || 1;
          const cat = String(rr?.resource?.category || "").toLowerCase();
          const managedBy = String(rr?.resource?.managedBy || "").toLowerCase();
          const isIct =
            cat === "ict" ||
            managedBy === "ict" ||
            ICT_KEYWORDS.some((kw) => name.toLowerCase().includes(kw));
          return {
            label: `${name} × ${qty}`,
            isIct,
            quantity: qty,
            status: rr?.status,
          };
        })
      : parseArrayField(request.equipmentNeeded).map((item: string) => ({
          label: item,
          isIct: ICT_KEYWORDS.some((kw) => item.toLowerCase().includes(kw)),
          quantity: 1,
        }));

  const physicalResources = structuredResources
    .filter((item) => !item.isIct)
    .map((item) => item.label);
  const ictResources = structuredResources
    .filter((item) => item.isIct)
    .map((item) => item.label);

  // Normalize personnel from Prisma `personnel` relation first, falling back to legacy `personnelNeeded`
  const rawPersonnelEntries: Array<{
    role: string;
    minStaff: number;
    maxStaff: number | null;
    assignedNames: string[];
    assignedBy?: string | null;
  }> =
    Array.isArray(request.personnel) && request.personnel.length > 0
      ? request.personnel.map((p: any) => {
          if (typeof p === "string") {
            return { role: p, minStaff: 1, maxStaff: null, assignedNames: [] };
          }
          let assignedNames: string[] = [];
          if (p?.assignedNames) {
            try {
              const parsed =
                typeof p.assignedNames === "string"
                  ? JSON.parse(p.assignedNames)
                  : p.assignedNames;
              if (Array.isArray(parsed)) {
                assignedNames = parsed.map((n) => String(n).trim()).filter(Boolean);
              }
            } catch {
              assignedNames = String(p.assignedNames)
                .split(",")
                .map((n) => n.trim())
                .filter(Boolean);
            }
          }
          return {
            role: String(p?.role || ""),
            minStaff: Number(p?.minStaff) || 1,
            maxStaff: p?.maxStaff ? Number(p.maxStaff) : null,
            assignedNames,
            assignedBy: p?.assignedBy || null,
          };
        })
      : parseArrayField(request.personnelNeeded).map((role: string) => ({
          role,
          minStaff: 1,
          maxStaff: null,
          assignedNames: [],
        }));

  const getPersonnelLabel = (v: string) =>
    PERSONNEL_LABELS[v] ||
    SPECIAL_LABELS[v] ||
    v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const formatPersonnelBadge = (entry: {
    role: string;
    minStaff: number;
    maxStaff: number | null;
    assignedNames: string[];
  }) => {
    const baseLabel = getPersonnelLabel(entry.role);
    const countStr =
      entry.maxStaff && entry.maxStaff !== entry.minStaff
        ? `${entry.minStaff}–${entry.maxStaff} staff`
        : `${entry.minStaff || 1} staff`;
    if (entry.assignedNames.length > 0) {
      return `${baseLabel} (${countStr} · Assigned: ${entry.assignedNames.join(", ")})`;
    }
    return `${baseLabel} (${countStr})`;
  };

  const staffPersonnel = rawPersonnelEntries.filter(
    (e) => !SPECIAL_KEYS.includes(e.role),
  );
  const socialPersonnel = rawPersonnelEntries.filter((e) =>
    SPECIAL_KEYS.includes(e.role),
  );

  let parsedDates: string[] = [];
  let parsedTimes: Record<string, { start: string; end: string }> = {};
  try {
    if (request.dates) {
      parsedDates =
        typeof request.dates === "string"
          ? JSON.parse(request.dates)
          : request.dates;
    }
    if (request.dateTimes) {
      parsedTimes =
        typeof request.dateTimes === "string"
          ? JSON.parse(request.dateTimes)
          : request.dateTimes;
    }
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

  const activityTypeLabel = formatActivityType(request.activityType);

  const hasPersonnel = staffPersonnel.length > 0;
  const hasSocial = socialPersonnel.length > 0;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[95vw] max-w-3xl sm:max-w-3xl max-h-[90dvh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-3 shrink-0 border-b border-gray-100">
          <DialogTitle>Request Details</DialogTitle>
          <DialogDescription>
            Full information about the facility reservation request
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 pt-2">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <span className="text-sm font-medium text-gray-700">Status</span>
            <div className="flex items-center gap-2 flex-wrap">
              {(() => {
                const formBadge = getFormClassificationBadgeMeta(request);
                return (
                  <Badge variant="outline" className={`text-xs font-medium ${formBadge.badgeClass}`}>
                    {formBadge.shortLabel}
                  </Badge>
                );
              })()}
              {getStatusBadge(request.status)}
            </div>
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
            <InfoRow
              label="Form Classification"
              value={getFormClassificationBadgeMeta(request).shortLabel}
            />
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
              label="Requester ID / Role"
              value={
                request.user?.idNumber
                  ? `${request.user.idNumber} (${request.user?.role || ""})`
                  : request.user?.role || null
              }
            />
            {parsedDates.length > 1 && (
              <div className="py-1.5 border-b border-gray-100 text-sm">
                <p className="text-gray-500 mb-1">Per-Day Schedule</p>
                <div className="space-y-1">
                  {parsedDates.map((d: string, i: number) => {
                    const dt = new Date(d);
                    const key = dt.toDateString();
                    const slot = parsedTimes[key];
                    return (
                      <div key={i} className="flex justify-between text-xs text-gray-800">
                        <span className="font-medium">
                          {dt.toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                        <span>
                          {slot ? `${slot.start} - ${slot.end}` : timeDisplay}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <InfoRow
              label="Participants / Audiences"
              value={
                request.participants ||
                (request.expectedAttendees
                  ? `${request.expectedAttendees} expected attendees`
                  : null)
              }
            />
            <div className="py-1.5 border-b border-gray-100 last:border-0 text-sm">
              <p className="text-gray-500 mb-1">Program/Nature of Activity</p>
              <p className="text-gray-900">
                {request.programDetails || request.purpose || "—"}
              </p>
            </div>
            {request.supportingLetter && (request.supportingLetter.reference || request.supportingLetter.fileName || request.supportingLetter.fileUrl) && (
              <div className="mt-2 p-2.5 rounded border border-gray-200 bg-white text-xs text-gray-800 flex items-center justify-between gap-2">
                <span className="truncate">
                  <strong className="text-gray-700">Supporting Event Letter / Proposal:</strong>{" "}
                  {request.supportingLetter.reference || request.supportingLetter.fileName}
                </span>
                {request.supportingLetter.fileUrl && (
                  <a
                    href={request.supportingLetter.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#C41E3A] underline font-medium shrink-0"
                  >
                    View Document
                  </a>
                )}
              </div>
            )}
            {request.specialConsideration && (
              <div className="mt-2 p-2.5 rounded border border-amber-200 bg-amber-50 text-xs text-amber-900 space-y-1">
                <p className="font-semibold">
                  VIP / Immediate Event Exception &amp; Special Consideration
                  {request.reconsiderationStatus
                    ? ` (${String(request.reconsiderationStatus).toUpperCase()})`
                    : ""}
                </p>
                <p>{request.specialConsideration}</p>
              </div>
            )}
          </div>

          {/* ② Venue & Attendees */}
          <SectionTitle num={2} title="Venue & Attendees" />
          <div className="bg-gray-50 rounded-lg p-4 space-y-1">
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
            <InfoRow
              label="Suspension of Classes"
              value={request.suspendClasses ? "Requested (Yes)" : "No"}
            />
            {request.layoutDescription && (
              <InfoRow
                label="Venue Layout / Setup Notes"
                value={request.layoutDescription}
              />
            )}
            {request.layoutFileUrl && (
              <div className="py-1.5 text-sm">
                <p className="text-gray-500 mb-1">Venue Layout / Floor Plan</p>
                <button
                  type="button"
                  className="text-xs font-medium text-[#C41E3A] underline"
                  onClick={() => {
                    const w = window.open();
                    if (w) {
                      w.document.write(
                        `<img src="${request.layoutFileUrl}" style="max-width:100%;" alt="Venue Layout" />`,
                      );
                    }
                  }}
                >
                  View Attached Floor Plan / Layout
                </button>
              </div>
            )}
          </div>

          <JointContractBanner reservation={request} />

          {/* ③ Resources & Equipment */}
          <SectionTitle num={3} title="Resources & Equipment" />
          <div className="bg-gray-50 rounded-lg p-4 space-y-3">
            {Array.isArray(request.requestedAmenities) && request.requestedAmenities.length > 0 && (
              <div>
                <p className="text-xs font-medium text-emerald-700 mb-2 uppercase tracking-wider">
                  Built-In Venue Amenities Requested
                </p>
                <div className="flex flex-wrap gap-2">
                  {request.requestedAmenities.map((amenity: string, idx: number) => (
                    <Badge
                      key={`amenity-${idx}`}
                      variant="outline"
                      className="bg-emerald-50 text-emerald-800 border-emerald-200"
                    >
                      {amenity}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {structuredResources.length === 0 &&
            (!Array.isArray(request.requestedAmenities) || request.requestedAmenities.length === 0) ? (
              <p className="text-sm text-gray-500">
                No additional equipment or venue amenities requested.
              </p>
            ) : (
              <>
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
              </>
            )}
          </div>

          {/* ④ Personnel Services */}
          <SectionTitle num={4} title="Personnel Services" />
          <div className="bg-gray-50 rounded-lg p-4 space-y-3">
            {!hasPersonnel && !hasSocial ? (
              <p className="text-sm text-gray-500">
                No personnel support services requested.
              </p>
            ) : (
              <>
                {hasPersonnel && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wider">
                      Staff Support &amp; Requested Headcount
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {staffPersonnel.map((entry, idx) => (
                        <Badge
                          key={idx}
                          variant="outline"
                          className="bg-green-50 text-green-700"
                        >
                          {formatPersonnelBadge(entry)}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {hasSocial && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wider">
                      Social / Special Services
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {socialPersonnel.map((entry, idx) => (
                        <Badge
                          key={idx}
                          variant="outline"
                          className="bg-purple-50 text-purple-700"
                        >
                          {formatPersonnelBadge(entry)}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Adviser Info */}
          {request.adviserName && (
            <>
              <SectionTitle num={5} title="Adviser Information" />
              <div className="bg-gray-50 rounded-lg p-4">
                <InfoRow label="Adviser Name" value={request.adviserName} />
                <InfoRow label="Adviser Email" value={request.adviserEmail} />
                <InfoRow label="Adviser Status" value={formatAdviserStatus(request.adviserStatus)} />
              </div>
            </>
          )}

          {/* Billing & Payment Summary */}
          {Array.isArray(request.payments) && request.payments.length > 0 && (() => {
            const p = request.payments[0];
            return (
              <>
                <SectionTitle num={request.adviserName ? 6 : 5} title="Billing & Payment Summary" />
                <div className="bg-gray-50 rounded-lg p-4 space-y-1">
                  <InfoRow
                    label="Amount Due"
                    value={
                      p.amountDue !== undefined && p.amountDue !== null
                        ? `₱${Number(p.amountDue).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : p.amount !== undefined && p.amount !== null
                          ? `₱${Number(p.amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          : null
                    }
                  />
                  <InfoRow
                    label="Amount Paid"
                    value={
                      p.amountPaid !== undefined && p.amountPaid !== null
                        ? `₱${Number(p.amountPaid).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : null
                    }
                  />
                  <InfoRow
                    label="Payment Status"
                    value={p.paymentStatus ? String(p.paymentStatus).replace(/_/g, " ").toUpperCase() : null}
                  />
                  <InfoRow label="Official Receipt #" value={p.orNumber || null} />
                  {p.receiptPhotoUrl && (
                    <div className="pt-2">
                      <button
                        type="button"
                        className="text-xs font-medium text-[#C41E3A] underline"
                        onClick={() => {
                          const w = window.open();
                          if (w) {
                            w.document.write(
                              `<img src="${p.receiptPhotoUrl}" style="max-width:100%;" alt="Payment Receipt" />`,
                            );
                          }
                        }}
                      >
                        View Uploaded Receipt Proof
                      </button>
                    </div>
                  )}
                </div>
              </>
            );
          })()}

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
