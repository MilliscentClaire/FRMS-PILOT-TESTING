import { DollarSign, AlertCircle } from "lucide-react";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import { Badge } from "../ui/badge";
import {
  FACILITY_FORM_CONFIGS,
  type FacilityFormVariant,
} from "../../lib/formTypeRules";
import {
  physicalResources,
  quantityResources,
  ictResources,
  ictQuantityResources,
  personnelServices,
  type CatalogResourceItem,
} from "./constants";
import { resolveResourceRecord } from "../../lib/resourceAvailabilityUtils";
import { formatActivityType, formatTime12Hour } from "../../lib/displayFormatters";
import { formatPersonnelRoleLabel } from "../../lib/personnelServiceUtils";
import { FACILITY_BUNDLED_INFO } from "./Step3ResourcesEquipment";

interface Step5Props {
  isGuestUser: boolean;
  activityType: string;
  eventName: string;
  selectedDates: Date[];
  timeStart: string;
  timeEnd: string;
  requestingDept: string;
  requestingOrg?: string;
  adviserName?: string;
  adviserEmail?: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;
  participants: string;
  programDetails: string;
  getVenueDisplay: () => string;
  expectedNumber: string;
  selectedResources: { [key: string]: boolean };
  resourceQuantities: { [key: string]: string };
  otherResource: string;
  selectedICT: { [key: string]: boolean };
  ictQuantities: { [key: string]: string };
  otherICT: string;
  selectedVenueAmenities?: Record<string, boolean>;
  selectedPersonnel: { [key: string]: boolean };
  personnelCounts?: Record<string, { min: number; max: number }>;
  catalogResources?: CatalogResourceItem[];
  specialConsideration?: string;
  setSpecialConsideration?: (val: string) => void;
  agreedToGuidelines?: boolean;
  setAgreedToGuidelines?: (val: boolean) => void;
  formVariant?: FacilityFormVariant;
  isJointSponsored?: boolean;
  outsidePartnerName?: string;
}

export function Step5ReviewSubmit({
  isGuestUser,
  activityType,
  eventName,
  selectedDates,
  timeStart,
  timeEnd,
  requestingDept,
  requestingOrg,
  adviserName = "",
  adviserEmail = "",
  contactPerson,
  contactPhone,
  contactEmail,
  participants,
  programDetails,
  getVenueDisplay,
  expectedNumber,
  selectedResources,
  resourceQuantities,
  otherResource,
  selectedICT,
  ictQuantities,
  otherICT,
  selectedVenueAmenities = {},
  selectedPersonnel,
  personnelCounts = {},
  catalogResources = [],
  specialConsideration = "",
  setSpecialConsideration,
  agreedToGuidelines,
  setAgreedToGuidelines,
  formVariant,
  isJointSponsored = false,
  outsidePartnerName = "",
}: Step5Props) {
  const effectiveFormVariant: FacilityFormVariant =
    formVariant ?? (isGuestUser ? "external" : "internal-academic");
  const activeFormMeta = FACILITY_FORM_CONFIGS[effectiveFormVariant];
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-[#C41E3A] mb-4">Review & Submit</h3>
        <p className="text-sm text-gray-600 mb-6">
          Please review your request before submitting
        </p>
      </div>

      <div className="space-y-3">
        <h4 className="font-medium flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-sm shrink-0">
            1
          </div>
          Activity Details
        </h4>
        <div className="ml-0 sm:ml-8 p-3.5 sm:p-4 bg-gray-50 rounded-lg space-y-2 text-sm">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
            <span className="text-gray-600">Form Classification:</span>
            <span className="font-medium">
              {activeFormMeta.title} ({activeFormMeta.docControlNo})
            </span>
            {!isGuestUser && (
              <>
                <span className="text-gray-600">Activity Type:</span>
                <span className="font-medium">
                  {formatActivityType(activityType)}
                </span>
              </>
            )}
            {isGuestUser && (
              <>
                <span className="text-gray-600">Event Type:</span>
                <span className="font-medium">Guest Event</span>
              </>
            )}
            <span className="text-gray-600">Event Name:</span>
            <span className="font-medium">{eventName}</span>
            <span className="text-gray-600">Date(s):</span>
            <span className="font-medium">
              {selectedDates.map((d) => d.toLocaleDateString()).join(", ")}
            </span>
            <span className="text-gray-600">Time:</span>
            <span className="font-medium">
              {timeStart ? formatTime12Hour(timeStart) : timeStart} – {timeEnd ? formatTime12Hour(timeEnd) : timeEnd}
            </span>
            {(requestingOrg && requestingOrg !== "none" ? requestingOrg : requestingDept) && (
              <>
                <span className="text-gray-600">
                  {isGuestUser
                    ? "Organization:"
                    : requestingOrg && requestingOrg !== "none"
                      ? "Sponsoring Organization:"
                      : "Department:"}
                </span>
                <span className="font-medium">
                  {requestingOrg && requestingOrg !== "none" ? requestingOrg : requestingDept}
                </span>
              </>
            )}
            {!isGuestUser && adviserName && (
              <>
                <span className="text-gray-600">Organization Adviser:</span>
                <span className="font-medium">
                  {adviserName}
                  {adviserEmail ? <span className="text-gray-500 font-normal"> ({adviserEmail})</span> : null}
                </span>
              </>
            )}
            {isGuestUser && (
              <>
                <span className="text-gray-600">Contact Person:</span>
                <span className="font-medium">{contactPerson}</span>
                <span className="text-gray-600">Contact Phone:</span>
                <span className="font-medium">{contactPhone}</span>
                <span className="text-gray-600">Contact Email:</span>
                <span className="font-medium">{contactEmail}</span>
              </>
            )}
            {participants && (
              <>
                <span className="text-gray-600">Participants:</span>
                <span className="font-medium">{participants}</span>
              </>
            )}
          </div>
          {programDetails && (
            <div className="pt-2 border-t">
              <span className="text-gray-600">Program Details:</span>
              <p className="mt-1">{programDetails}</p>
            </div>
          )}
        </div>
      </div>

      {!isGuestUser && isJointSponsored && (
        <div className="space-y-3">
          <h4 className="font-medium flex items-center gap-2">
            <DollarSign className="w-6 h-6 rounded-full bg-indigo-600 text-white p-1" />
            Joint Sponsorship &amp; Contract Requirement (Rule #8)
          </h4>
          <div className="ml-0 sm:ml-8 p-3.5 sm:p-4 bg-indigo-50 border border-indigo-200 rounded-lg space-y-2 text-sm text-indigo-900">
            <p>
              <span className="text-indigo-700">Outside Co-Sponsor:</span>{" "}
              <span className="font-semibold">{outsidePartnerName || "Specified outside group"}</span>
            </p>
            <p className="text-xs text-indigo-800">
              The Chief Financial Officer / Accountant will issue the official rental billing in parallel with operational approvals.
              Once billed, print the Facility Usage Contract from <strong>My Requests</strong>, have it signed, and upload the signed contract and proof of payment before VPAA final approval.
            </p>
          </div>
        </div>
      )}

      {isGuestUser && (
        <div className="space-y-3">
          <h4 className="font-medium flex items-center gap-2">
            <DollarSign className="w-6 h-6 rounded-full bg-blue-600 text-white p-1" />
            Payment Information
          </h4>
          <div className="ml-0 sm:ml-8 p-3.5 sm:p-4 bg-blue-50 border border-blue-200 rounded-lg space-y-3 text-sm">
            <div className="flex items-center gap-2 text-blue-800">
              <AlertCircle className="w-4 h-4" />
              <p>
                Payment details will be provided after approval by GBMO
                Administrator
              </p>
            </div>
            <div className="pt-2 border-t border-blue-200">
              <p className="text-gray-700">
                Once your request is approved, you will receive an invoice with
                payment instructions. All external events require payment before
                the reservation is confirmed.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <h4 className="font-medium flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-sm">
            2
          </div>
          Venue & Attendees
        </h4>
        <div className="ml-0 sm:ml-8 p-3.5 sm:p-4 bg-gray-50 rounded-lg space-y-2 text-sm">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
            <span className="text-gray-600">Venue:</span>
            <span className="font-medium">{getVenueDisplay()}</span>
            <span className="text-gray-600">Expected Attendees:</span>
            <span className="font-medium">{expectedNumber} people</span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="font-medium flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-sm">
            3
          </div>
          Resources & Equipment
        </h4>
        <div className="ml-0 sm:ml-8 p-3.5 sm:p-4 bg-gray-50 rounded-lg space-y-3 text-sm">
          {Object.keys(selectedResources).filter((k) => selectedResources[k])
            .length > 0 && (
            <div>
              <p className="text-gray-600 mb-2">Physical Resources:</p>
              <div className="flex flex-wrap gap-2">
                {physicalResources
                  .filter((r) => selectedResources[r.id])
                  .map((r) => {
                    const cat = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
                    return (
                      <Badge
                        key={r.id}
                        variant="secondary"
                        className="bg-green-100 text-green-800"
                      >
                        {cat?.name || r.label}
                        {resourceQuantities[r.id]
                          ? `: ${resourceQuantities[r.id]} ${(r as any).unit}`
                          : ""}
                      </Badge>
                    );
                  })}
                {quantityResources
                  .filter((r) => selectedResources[r.id])
                  .map((r) => {
                    const cat = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
                    return (
                      <Badge
                        key={r.id}
                        variant="secondary"
                        className="bg-green-100 text-green-800"
                      >
                        {cat?.name || r.label}: {resourceQuantities[r.id] || "0"} {r.unit}
                      </Badge>
                    );
                  })}
                {Object.keys(selectedResources)
                  .filter((k) => selectedResources[k] && k.startsWith("db:"))
                  .map((k) => {
                    const rawId = k.slice(3);
                    const matched = catalogResources.find((c) => String(c.id) === rawId);
                    return (
                      <Badge
                        key={k}
                        variant="secondary"
                        className="bg-green-100 text-green-800"
                      >
                        {matched?.name || k}: {resourceQuantities[k] || "1"} units
                      </Badge>
                    );
                  })}
                {selectedResources["other"] && otherResource && (
                  <Badge
                    variant="secondary"
                    className="bg-green-100 text-green-800"
                  >
                    Other: {otherResource}
                  </Badge>
                )}
              </div>
            </div>
          )}
          {Object.keys(selectedICT).filter((k) => selectedICT[k]).length >
            0 && (
            <div>
              <p className="text-gray-600 mb-2">ICT Resources:</p>
              <div className="flex flex-wrap gap-2">
                {ictResources
                  .filter((r) => selectedICT[r.id])
                  .map((r) => {
                    const cat = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
                    return (
                      <Badge
                        key={r.id}
                        variant="secondary"
                        className="bg-blue-100 text-blue-800"
                      >
                        {cat?.name || r.label}
                      </Badge>
                    );
                  })}
                {ictQuantityResources
                  .filter((r) => selectedICT[r.id])
                  .map((r) => {
                    const cat = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
                    return (
                      <Badge
                        key={r.id}
                        variant="secondary"
                        className="bg-blue-100 text-blue-800"
                      >
                        {cat?.name || r.label}: {ictQuantities[r.id] || "0"} {r.unit}
                      </Badge>
                    );
                  })}
                {Object.keys(selectedICT)
                  .filter((k) => selectedICT[k] && k.startsWith("db:"))
                  .map((k) => {
                    const rawId = k.slice(3);
                    const matched = catalogResources.find((c) => String(c.id) === rawId);
                    return (
                      <Badge
                        key={k}
                        variant="secondary"
                        className="bg-blue-100 text-blue-800"
                      >
                        {matched?.name || k}: {ictQuantities[k] || "1"} units
                      </Badge>
                    );
                  })}
                {selectedICT["other"] && otherICT && (
                  <Badge
                    variant="secondary"
                    className="bg-blue-100 text-blue-800"
                  >
                    Other: {otherICT}
                  </Badge>
                )}
              </div>
            </div>
          )}
          {Object.keys(selectedVenueAmenities).filter((k) => selectedVenueAmenities[k]).length > 0 && (
            <div>
              <p className="font-medium text-gray-700 mb-1">
                Built-In Venue Amenities to Use:
              </p>
              <div className="flex flex-wrap gap-2">
                {Object.keys(selectedVenueAmenities)
                  .filter((k) => selectedVenueAmenities[k])
                  .map((amenity) => (
                    <Badge
                      key={amenity}
                      variant="secondary"
                      className="bg-emerald-100 text-emerald-800"
                    >
                      {amenity}
                    </Badge>
                  ))}
              </div>
            </div>
          )}
          {(() => {
            const venueName = getVenueDisplay();
            const venueBundle = venueName ? FACILITY_BUNDLED_INFO[venueName] : undefined;
            const bundledItems = (venueBundle?.items || []).filter((item) => {
              if (!item.resourceId) return false;
              return !selectedResources[item.resourceId] && !selectedICT[item.resourceId];
            });
            const hasExplicitResources =
              Object.keys(selectedResources).filter((k) => selectedResources[k]).length > 0;
            const hasExplicitICT =
              Object.keys(selectedICT).filter((k) => selectedICT[k]).length > 0;
            const hasVenueAmenities =
              Object.keys(selectedVenueAmenities).filter((k) => selectedVenueAmenities[k]).length > 0;

            return (
              <>
                {bundledItems.length > 0 && (
                  <div>
                    <p className="font-medium text-gray-700 mb-1">
                      Included Venue Bundle:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {bundledItems.map((item, idx) => (
                        <Badge
                          key={`${item.resourceId || item.label}-${idx}`}
                          variant="secondary"
                          className="bg-rose-100 text-[#C41E3A]"
                        >
                          {item.label} (Bundle)
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {!hasExplicitResources &&
                  !hasExplicitICT &&
                  !hasVenueAmenities &&
                  bundledItems.length === 0 && (
                    <p className="text-gray-500 italic">
                      No resources, venue amenities, or ICT selected
                    </p>
                  )}
              </>
            );
          })()}
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="font-medium flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-sm">
            4
          </div>
          Personnel Services
        </h4>
        <div className="ml-0 sm:ml-8 p-3.5 sm:p-4 bg-gray-50 rounded-lg text-sm">
          {Object.keys(selectedPersonnel).filter((k) => selectedPersonnel[k])
            .length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {Object.keys(selectedPersonnel)
                .filter((role) => selectedPersonnel[role])
                .map((role) => {
                  const builtIn = personnelServices.find((s) => s.value === role);
                  const label = builtIn?.label || formatPersonnelRoleLabel(role);
                  const counts = personnelCounts[role];
                  const rangeLabel = counts
                    ? counts.min === counts.max
                      ? ` (${counts.min})`
                      : ` (${counts.min}–${counts.max})`
                    : "";
                  return (
                    <Badge
                      key={role}
                      variant="secondary"
                      className="bg-purple-100 text-purple-800"
                    >
                      {label}
                      {rangeLabel}
                    </Badge>
                  );
                })}
            </div>
          ) : (
            <p className="text-gray-500 italic">
              No personnel services selected
            </p>
          )}
        </div>
      </div>

      {setSpecialConsideration && (
        <div className="space-y-2 pt-2">
          <Label htmlFor="specialConsideration" className="text-sm font-medium text-gray-800">
            Special Consideration / VIP / Exception Remarks{" "}
            <span className="text-xs font-normal text-gray-500">(Optional)</span>
          </Label>
          <Textarea
            id="specialConsideration"
            value={specialConsideration}
            onChange={(e) => setSpecialConsideration(e.target.value)}
            placeholder="Note any VIP guests, urgent deadline exceptions, or special considerations for GBMO/approvers..."
            rows={3}
            className="resize-y"
          />
          <p className="text-xs text-gray-500">
            If provided, your request will be flagged for special consideration during review.
          </p>
        </div>
      )}

      {setAgreedToGuidelines && (
        <div className="pt-6 border-t mt-6 flex items-start space-x-3 bg-red-50 p-4 rounded-lg border border-red-100">
          <Checkbox
            id="guidelines"
            checked={agreedToGuidelines || false}
            onCheckedChange={(c) => setAgreedToGuidelines(c === true)}
            className="mt-1"
          />
          <div className="flex-1">
            <label
              htmlFor="guidelines"
              className="text-sm font-medium leading-none cursor-pointer"
            >
              I have read and agree to the{" "}
              <Dialog>
                <DialogTrigger asChild>
                  <span className="text-[#C41E3A] hover:underline hover:text-red-800 focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2 rounded-sm cursor-pointer">
                    General Guidelines for University Activities
                  </span>
                </DialogTrigger>
                <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="text-[#C41E3A] border-b pb-2">
                      GENERAL GUIDELINES FOR UNIVERSITY ACTIVITIES
                    </DialogTitle>
                  </DialogHeader>
                  <div className="text-sm space-y-3 text-gray-700 leading-relaxed mt-4">
                    <ol className="list-decimal pl-5 space-y-3">
                      <li>
                        Secure the Activity / Facility Form from the Grounds and
                        Buildings Management Office and inquire if proposed
                        activity has any conflict of schedule.
                      </li>
                      <li>
                        Filing of Activity / Facility Sheet must be done at
                        least five (5) days prior to the start of the activity.
                      </li>
                      <li>
                        No activities sponsored by accredited student
                        organizations must be scheduled ten (10) days before
                        major examinations.
                      </li>
                      <li>
                        In case of any change in the submitted Form such as
                        date, time or use of facilities, the requesting party
                        must inform all signatories and concerned offices.
                      </li>
                      <li>
                        At least two (2) days before the scheduled activity,
                        approved copies of the Activity / Facilities Sheet
                        should be distributed as follows:
                        <ul className="list-[circle] pl-5 mt-1 space-y-1 text-gray-600">
                          <li>
                            Office of the Vice President for Administration &
                            Auxiliary Services
                          </li>
                          <li>
                            Office of the Vice President for Academic Affairs
                          </li>
                          <li>Office of the Grounds & Buildings Management</li>
                          <li>AMSCO Office</li>
                          <li>Security Office</li>
                          <li>Generator Operator (If Necessary)</li>
                          <li>Requesting Party</li>
                        </ul>
                        <em className="text-xs text-blue-600 block mt-1">
                          (Note: Facility Reservation Management System automatically distributes these via
                          email upon final approval.)
                        </em>
                      </li>
                      <li>
                        Only officers of accredited student organizations in the
                        university are authorized to make requests for the use
                        of University facilities.
                      </li>
                      <li>
                        The use of the facilities for fund raising activities
                        sponsored by the students or any other school and
                        organization shall be charged accordingly.
                      </li>
                      <li>
                        Activities sponsored jointly with outside groups are
                        required to execute a contract indicating the facilities
                        to be used, the date, the time and the amount of rental.
                      </li>
                      <li>
                        In case there is a prescribed arrangement of the
                        requested facilities such as tables, chairs, sound
                        system, ornamental plants, lights, etc., the requesting
                        party must attach a proposed layout of the arrangement.
                      </li>
                      <li>
                        The Adviser should be present during the whole duration
                        of the activity.
                      </li>
                      <li>
                        During night, after class or holiday reservations, the
                        requesting party, guests and participants are
                        discouraged to loiter inside the campus.
                      </li>
                    </ol>
                  </div>
                </DialogContent>
              </Dialog>
              .
            </label>
            <p className="text-xs text-gray-500 mt-1">
              You must agree to these guidelines to submit your request.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
