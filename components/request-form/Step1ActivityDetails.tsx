import { useState, useEffect } from "react";

import { Plus, Trash2, Search, ChevronDown, AlertTriangle, Check, Lock, Building2, Users } from "lucide-react";
import {
  ACCREDITED_ORGANIZATIONS,
  canStudentRequestAsDepartment,
  getUserConnectedOrganizations,
  isInstitutionalOrgAccount,
  normalizeDepartmentKey,
} from "../../lib/accreditedOrgs";
import type { AccreditedOrgRecord } from "../../lib/accreditedOrgsData.js";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Calendar } from "../ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Checkbox } from "../ui/checkbox";
import { Separator } from "../ui/separator";
import type { User } from "../../App";
import type { InvitedPerson } from "./types";
import { internalActivityTypes, guestActivityTypes } from "./constants";
import {
  isPhHoliday,
  isWeekend,
  isAfterHours,
} from "../../lib/philippineHolidays";
import {
  FACILITY_FORM_CONFIGS,
  type FacilityFormVariant,
} from "../../lib/formTypeRules";

interface Step1Props {
  isGuestUser: boolean;
  currentUser: User;
  activityType: string;
  setActivityType: (val: string) => void;
  customActivityType?: string;
  setCustomActivityType?: (val: string) => void;
  eventName: string;
  setEventName: (val: string) => void;
  programDetails: string;
  setProgramDetails: (val: string) => void;
  dates: Date | undefined;
  setDates: (val: Date | undefined) => void;
  selectedDates: Date[];
  handleDateSelect: (date: Date | undefined) => void;
  removeDate: (dateToRemove: Date) => void;
  isDateDisabled?: (date: Date) => boolean;
  timeStart: string;
  setTimeStart: (val: string) => void;
  timeEnd: string;
  setTimeEnd: (val: string) => void;
  dateTimes: Record<string, { start: string; end: string }>;
  updateDateTime: (
    dateStr: string,
    field: "start" | "end",
    value: string,
  ) => void;
  copyFirstTimeToAll: () => void;
  suspendClasses: boolean;
  setSuspendClasses: (val: boolean) => void;
  offsetDetails: string;
  setOffsetDetails: (val: string) => void;
  hasExternalGuests: boolean;
  setHasExternalGuests: (val: boolean) => void;
  invitedPersons: InvitedPerson[];
  addInvitedPerson: () => void;
  updateInvitedPerson: (
    id: string,
    field: keyof InvitedPerson,
    value: string,
  ) => void;
  removeInvitedPerson: (id: string) => void;
  requestingDept: string;
  setRequestingDept: (val: string) => void;
  requestingOrg: string;
  setRequestingOrg: (val: string) => void;
  customOrganization: string;
  setCustomOrganization: (val: string) => void;
  participants: string;
  setParticipants: (val: string) => void;
  contactPerson: string;
  setContactPerson: (val: string) => void;
  contactPhone: string;
  setContactPhone: (val: string) => void;
  contactEmail: string;
  setContactEmail: (val: string) => void;
  adviserName?: string;
  setAdviserName?: (val: string) => void;
  adviserEmail?: string;
  setAdviserEmail?: (val: string) => void;
  isFundraising?: boolean;
  setIsFundraising?: (val: boolean) => void;
  isJointSponsored?: boolean;
  setIsJointSponsored?: (val: boolean) => void;
  outsidePartnerName?: string;
  setOutsidePartnerName?: (val: string) => void;
  isVipException?: boolean;
  setIsVipException?: (val: boolean) => void;
  vipAuthority?: string;
  setVipAuthority?: (val: string) => void;
  specialConsideration?: string;
  setSpecialConsideration?: (val: string) => void;
  supportingLetterName?: string;
  setSupportingLetterName?: (val: string) => void;
  supportingLetterFileName?: string;
  setSupportingLetterFileName?: (val: string) => void;
  supportingLetterDataUrl?: string;
  setSupportingLetterDataUrl?: (val: string) => void;
  formVariant?: FacilityFormVariant;
  setFormVariant?: (val: FacilityFormVariant) => void;
  liveOrgDirectory?: AccreditedOrgRecord[];
  effectiveStudentOrgs?: string[] | null;
}

export function Step1ActivityDetails({
  isGuestUser,
  currentUser,
  activityType,
  setActivityType,
  customActivityType = "",
  setCustomActivityType,
  eventName,
  setEventName,
  programDetails,
  setProgramDetails,
  dates,
  setDates,
  selectedDates,
  handleDateSelect,
  removeDate,
  isDateDisabled,
  timeStart,
  setTimeStart,
  timeEnd,
  setTimeEnd,
  dateTimes,
  updateDateTime,
  copyFirstTimeToAll,
  suspendClasses,
  setSuspendClasses,
  offsetDetails,
  setOffsetDetails,
  hasExternalGuests,
  setHasExternalGuests,
  invitedPersons,
  addInvitedPerson,
  updateInvitedPerson,
  removeInvitedPerson,
  requestingDept,
  setRequestingDept,
  requestingOrg,
  setRequestingOrg,
  customOrganization,
  setCustomOrganization,
  participants,
  setParticipants,
  contactPerson,
  setContactPerson,
  contactPhone,
  setContactPhone,
  contactEmail,
  setContactEmail,
  adviserName,
  setAdviserName,
  adviserEmail,
  setAdviserEmail,
  isFundraising = false,
  setIsFundraising,
  isJointSponsored = false,
  setIsJointSponsored,
  outsidePartnerName = "",
  setOutsidePartnerName,
  isVipException = false,
  setIsVipException,
  vipAuthority = "University President",
  setVipAuthority,
  specialConsideration = "",
  setSpecialConsideration,
  supportingLetterName = "",
  setSupportingLetterName,
  supportingLetterFileName = "",
  setSupportingLetterFileName,
  supportingLetterDataUrl = "",
  setSupportingLetterDataUrl,
  formVariant,
  setFormVariant,
  liveOrgDirectory,
  effectiveStudentOrgs = null,
}: Step1Props) {
  const effectiveFormVariant: FacilityFormVariant =
    formVariant ?? (isGuestUser ? "external" : "internal-academic");
  const activeFormMeta = FACILITY_FORM_CONFIGS[effectiveFormVariant];
  const [orgsList, setOrgsList] = useState<{ type: string; name: string }[]>(
    [],
  );
  const [isOtherDeptOrg, setIsOtherDeptOrg] = useState(false);
  const [deptOrgOpen, setDeptOrgOpen] = useState(false);
  const [deptOrgSearch, setDeptOrgSearch] = useState("");

  const isStudentUser = currentUser?.role === "student";
  const resolvedStudentUser =
    isStudentUser && effectiveStudentOrgs !== null
      ? { ...currentUser, organizations: JSON.stringify(effectiveStudentOrgs) }
      : currentUser;
  const connectedOrgs = isStudentUser
    ? getUserConnectedOrganizations(resolvedStudentUser, liveOrgDirectory)
    : [];
  const allowDepartmentOption = canStudentRequestAsDepartment(
    resolvedStudentUser,
    connectedOrgs,
  );
  const isInstitutionalOrg = isInstitutionalOrgAccount(connectedOrgs);
  const activeConnectedOrg =
    isStudentUser && requestingOrg && requestingOrg !== "none"
      ? connectedOrgs.find(
          (o) => o.name.trim().toLowerCase() === requestingOrg.trim().toLowerCase(),
        ) || null
      : null;

  const formatOrgCategoryLabel = (category?: string | null) => {
    const c = (category || "").trim();
    if (!c) return "Student Organization";
    if (c.toLowerCase() === "non-academic") return "Non-Academic Organization";
    if (c.toLowerCase() === "fraternity / sorority") return "Fraternity / Sorority Organization";
    if (c.toLowerCase() === "academic") return "Academic Organization";
    return c;
  };

  useEffect(() => {
    if (isStudentUser) {
      setOrgsList(
        connectedOrgs.map((o) => ({
          type: o.category || "Student Organization",
          name: o.name,
        })),
      );
      return;
    }
    try {
      if (currentUser.organizations) {
        const parsed = JSON.parse(currentUser.organizations);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setOrgsList(
            parsed.map((o: string) => ({
              type: o.toLowerCase().includes("academic")
                ? "Academic Org"
                : "Non-Academic Org",
              name: o,
            })),
          );
        }
      }
    } catch (e) {
      console.error("Failed to parse organizations", e);
    }
  }, [currentUser, isStudentUser]);

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-500">
      {/* Official UNC Facility/Activity Sheet Selector (UNC-FM-GB-24 / 25 / 26) */}
      <div className="p-3.5 sm:p-4 rounded-xl border border-rose-200 bg-rose-50/60 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#C41E3A]">
              Official UNC Form Classification · Eff. {activeFormMeta.effectivityDate}
            </p>
            <h3 className="text-sm sm:text-base font-bold text-gray-900 mt-0.5">
              {activeFormMeta.title} ({activeFormMeta.docControlNo})
            </h3>
            <p className="text-xs text-gray-600 mt-0.5">{activeFormMeta.subtitle}</p>
          </div>
          <Badge className="bg-[#C41E3A] text-white text-xs font-mono">
            {activeFormMeta.docControlNo}
          </Badge>
        </div>

        {!isGuestUser && setFormVariant && (
          <div className="flex flex-wrap gap-2 pt-1">
            {(["internal-academic", "internal-non-academic"] as const).map((v) => {
              const meta = FACILITY_FORM_CONFIGS[v];
              const isSelected = effectiveFormVariant === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setFormVariant(v);
                    if (v !== "internal-academic" && suspendClasses) {
                      setSuspendClasses(false);
                    }
                  }}
                  className={`w-full sm:w-auto text-left sm:text-center px-3 py-2 rounded-lg border text-xs font-medium transition ${
                    isSelected
                      ? "bg-[#C41E3A] text-white border-[#C41E3A] shadow-sm"
                      : "bg-white text-gray-700 border-gray-300 hover:border-[#C41E3A]/60"
                  }`}
                >
                  {v === "internal-academic"
                    ? "Internal – Academic (UNC-FM-GB-24)"
                    : "Internal – Non-Academic (UNC-FM-GB-25)"}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Requesting As — Locked Student Identity (Connected Org OR Own Department) */}
      {!isGuestUser && isStudentUser && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-2">
            <h3 className="text-lg font-semibold text-zinc-900 tracking-tight">
              Requesting As
            </h3>
            <Badge
              variant="secondary"
              className="bg-rose-100 text-[#C41E3A] hover:bg-rose-100 font-medium flex items-center gap-1"
            >
              <Lock className="w-3 h-3" />
              Account-Bound Identity
            </Badge>
          </div>

          {connectedOrgs.length > 0 ? (
            (() => {
              const displayedOrg = activeConnectedOrg || connectedOrgs[0];
              const isOsaOverseen =
                !displayedOrg.department ||
                normalizeDepartmentKey(displayedOrg.department) === "osa";
              const subtitleText = `${formatOrgCategoryLabel(displayedOrg.category)} · ${
                isOsaOverseen
                  ? "Overseen by Office of Student Affairs"
                  : displayedOrg.department
              }`;

              const selectOrgCard = () => {
                setRequestingOrg(displayedOrg.name);
                setRequestingDept(displayedOrg.name);
                setAdviserName?.(displayedOrg.adviserName);
                setAdviserEmail?.(displayedOrg.adviserEmail);
              };

              if (!allowDepartmentOption) {
                return (
                  <div className="space-y-3">
                    <div
                      onClick={selectOrgCard}
                      className="text-left p-4 rounded-xl border-2 border-[#C41E3A] bg-rose-50/70 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 font-semibold text-sm text-zinc-900">
                          <Users className="w-4 h-4 text-[#C41E3A] shrink-0" />
                          <span>
                            {isInstitutionalOrg
                              ? "Official Student Organization"
                              : "Student Organization"}
                          </span>
                        </div>
                        <Badge
                          variant="outline"
                          className="text-[11px] bg-white border-rose-200 text-[#C41E3A]"
                        >
                          {displayedOrg.presidentTitle || "Connected Org"}
                        </Badge>
                      </div>
                      <p className="mt-2 text-xs font-medium text-zinc-800">
                        {displayedOrg.name}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-600">{subtitleText}</p>
                      <p className="mt-1.5 text-[11px] text-zinc-500">
                        {isInstitutionalOrg
                          ? "Official council / publication accounts submit reservations strictly under their organization identity."
                          : "Bound to your student organization under OSA oversight."}
                      </p>
                    </div>

                    {connectedOrgs.length > 1 && (
                      <div className="grid gap-1.5 pt-1">
                        <Label htmlFor="connectedOrgSelect" className="text-xs font-medium text-zinc-700">
                          Select Connected Organization
                        </Label>
                        <Select
                          value={displayedOrg.name}
                          onValueChange={(val) => {
                            const picked = connectedOrgs.find(
                              (o) => o.name.toLowerCase() === val.trim().toLowerCase(),
                            );
                            setRequestingOrg(picked ? picked.name : val);
                            setRequestingDept(picked ? picked.name : val);
                            if (picked) {
                              setAdviserName?.(picked.adviserName);
                              setAdviserEmail?.(picked.adviserEmail);
                            }
                          }}
                        >
                          <SelectTrigger id="connectedOrgSelect" className="w-full h-10 border-zinc-200 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {connectedOrgs.map((org) => (
                              <SelectItem key={org.name} value={org.name}>
                                {org.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={selectOrgCard}
                      className={`text-left p-4 rounded-xl border-2 transition ${
                        activeConnectedOrg !== null
                          ? "border-[#C41E3A] bg-rose-50/70 shadow-sm"
                          : "border-zinc-200 bg-white hover:border-zinc-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 font-semibold text-sm text-zinc-900">
                          <Users className="w-4 h-4 text-[#C41E3A] shrink-0" />
                          <span>Organization Leader / Officer</span>
                        </div>
                        <Badge
                          variant="outline"
                          className="text-[11px] bg-white border-rose-200 text-[#C41E3A]"
                        >
                          {displayedOrg.presidentTitle || "Connected Org"}
                        </Badge>
                      </div>
                      <p className="mt-2 text-xs font-medium text-zinc-800 line-clamp-2">
                        {displayedOrg.name}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        {displayedOrg.department?.toLowerCase().includes("student affairs")
                          ? "University-wide (OSA)"
                          : displayedOrg.department || currentUser.department}{" "}
                        · {displayedOrg.category}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRequestingOrg("none");
                        setRequestingDept(currentUser.department || "");
                        setAdviserName?.("");
                        setAdviserEmail?.("");
                      }}
                      className={`text-left p-4 rounded-xl border-2 transition ${
                        activeConnectedOrg === null
                          ? "border-[#C41E3A] bg-rose-50/70 shadow-sm"
                          : "border-zinc-200 bg-white hover:border-zinc-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-sm text-zinc-900">
                        <Building2 className="w-4 h-4 text-[#C41E3A] shrink-0" />
                        <span>Student of My Department</span>
                      </div>
                      <p className="mt-2 text-xs font-medium text-zinc-800">
                        {currentUser.department || "Assigned Academic Department"}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Class or departmental student activity — routes directly to your College Dean / Department Head (no organization adviser needed).
                      </p>
                    </button>
                  </div>

                  {activeConnectedOrg && connectedOrgs.length > 1 && (
                    <div className="grid gap-1.5 pt-1">
                      <Label htmlFor="connectedOrgSelect" className="text-xs font-medium text-zinc-700">
                        Select Connected Organization
                      </Label>
                      <Select
                        value={activeConnectedOrg.name}
                        onValueChange={(val) => {
                          const picked = connectedOrgs.find(
                            (o) => o.name.toLowerCase() === val.trim().toLowerCase(),
                          );
                          setRequestingOrg(picked ? picked.name : val);
                          setRequestingDept(picked ? picked.name : val);
                          if (picked) {
                            setAdviserName?.(picked.adviserName);
                            setAdviserEmail?.(picked.adviserEmail);
                          }
                        }}
                      >
                        <SelectTrigger id="connectedOrgSelect" className="w-full h-10 border-zinc-200 bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {connectedOrgs.map((org) => (
                            <SelectItem key={org.name} value={org.name}>
                              {org.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              );
            })()
          ) : (
            <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50/90 space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                <Building2 className="w-4 h-4 text-[#C41E3A]" />
                <span>
                  Student of {currentUser.department || "Your Department"}
                </span>
              </div>
              <p className="text-xs text-zinc-600">
                No accredited student organization is linked to your account. This request will be filed under your department and routed to your College Dean / Department Head.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Requesting As (Non-student accounts with linked orgs) */}
      {!isGuestUser && !isStudentUser && orgsList.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 border-b border-zinc-100 pb-2">
            <h3 className="text-lg font-semibold text-zinc-900 tracking-tight">
              Requesting As
            </h3>
            <Badge
              variant="secondary"
              className="bg-rose-100 text-rose-700 hover:bg-rose-100 font-medium"
            >
              Optional
            </Badge>
          </div>
          <div className="grid gap-2">
            <Label>Select Affiliation for this Booking</Label>
            <Select value={requestingOrg} onValueChange={setRequestingOrg}>
              <SelectTrigger className="w-full h-11 border-zinc-200">
                <SelectValue placeholder="Myself (Personal / Academic Project)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">
                  Myself (Personal / Academic Project)
                </SelectItem>
                {orgsList.map((org, idx) => (
                  <SelectItem key={idx} value={org.name}>
                    {org.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-zinc-500">
              Selecting an organization will officially tie this reservation to
              the org.
            </p>
          </div>
        </div>
      )}

      <div>
        <h3 className="text-[#C41E3A] mb-4">Activity Details</h3>
        <p className="text-sm text-gray-600 mb-6">
          {isGuestUser
            ? "Please provide details about your proposed event or activity."
            : "Please provide the basic information about your activity or event."}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="activityType">
          Activity Type <span className="text-red-600">*</span>
        </Label>
        <Select value={activityType} onValueChange={setActivityType}>
          <SelectTrigger>
            <SelectValue placeholder="Select type" />
          </SelectTrigger>
          <SelectContent>
            {isGuestUser
              ? guestActivityTypes.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))
            : internalActivityTypes.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {activityType === "others" && setCustomActivityType && (
          <div className="pt-2">
            <Label htmlFor="customActivityType" className="text-xs text-gray-700">
              Specify Activity Type <span className="text-red-600">*</span>
            </Label>
            <Input
              id="customActivityType"
              value={customActivityType}
              onChange={(e) => setCustomActivityType(e.target.value)}
              placeholder="e.g., Invitational Conference / Thanksgiving Mass"
              className="mt-1"
            />
          </div>
        )}
      </div>

      {/* Fundraising checkbox — only for Student Sponsored */}
      {activityType === "student" && setIsFundraising && (
        <div className="p-4 rounded-lg border border-zinc-200 bg-zinc-50 space-y-2">
          <div className="flex items-start gap-3">
            <Checkbox
              id="isFundraising"
              checked={isFundraising}
              onCheckedChange={(v) => setIsFundraising(!!v)}
              className="mt-0.5"
            />
            <div>
              <Label
                htmlFor="isFundraising"
                className="cursor-pointer font-medium text-zinc-900"
              >
                This is a{" "}
                <span className="text-[#C41E3A]">fundraising activity</span>{" "}
                (Student-Sponsored)
              </Label>
              <p className="text-xs text-zinc-500 mt-0.5">
                Per Rule 7 of UNC General Guidelines — fundraising activities
                are subject to facility fees and require Chief Financial Officer
                (CFO) payment verification before final approval.
              </p>
            </div>
          </div>
          {isFundraising && (
            <div className="ml-7 mt-1 flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>
                Your approval route will include a{" "}
                <strong>CFO payment verification step</strong> (6 stages total).
              </span>
            </div>
          )}
        </div>
      )}

      {isStudentUser && !isGuestUser && (
        activeConnectedOrg ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-sm font-semibold text-zinc-900">
                Organization Adviser <span className="text-red-600">*</span>
              </Label>
              <Badge
                variant="outline"
                className="text-[11px] border-emerald-200 bg-emerald-50 text-emerald-800 flex items-center gap-1"
              >
                <Lock className="w-3 h-3" />
                Locked from OSA 2026–2027 Directory
              </Badge>
            </div>
            <div className="p-3.5 rounded-lg border border-zinc-200 bg-zinc-50/90 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-zinc-900">
                  {activeConnectedOrg.adviserName}
                </p>
                <p className="text-xs text-zinc-600">
                  {activeConnectedOrg.adviserEmail}
                  {activeConnectedOrg.isOsaFallback
                    ? " · OSA Director (Adviser of Record)"
                    : ` · Official Adviser (${activeConnectedOrg.name})`}
                </p>
              </div>
              <span className="text-[11px] font-medium text-zinc-500">
                Read-only
              </span>
            </div>
            <p className="text-xs text-gray-500">
              {activeConnectedOrg.isOsaFallback
                ? "No separate adviser is listed in the 2026–2027 OSA Directory for this council/publication, so the OSA Director (Geo-Nell E. Rivera) is automatically assigned as Adviser of Record."
                : "Automatically locked from the 2026–2027 OSA Accredited Organizations Directory and cannot be manually changed. The Adviser must review and be present during the entire activity."}
            </p>
          </div>
        ) : (
          <div className="p-3.5 rounded-lg border border-blue-200 bg-blue-50/60 text-xs text-blue-900 space-y-1">
            <p className="font-semibold">
              Departmental Student Request — Routed to Your College Dean / Department Head
            </p>
            <p className="text-blue-800">
              Filed under <strong>{currentUser.department || "your assigned department"}</strong>. Organization adviser selection does not apply when requesting as a student of your department.
            </p>
          </div>
        )
      )}

      {/* Night / Holiday Warning */}
      {(() => {
        const firstDate = selectedDates[0];
        const holiday = firstDate ? isPhHoliday(firstDate) : null;
        const weekend = firstDate ? isWeekend(firstDate) : false;
        const afterHrs = isAfterHours(timeStart);
        if (!holiday && !weekend && !afterHrs) return null;
        return (
          <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-800 space-y-0.5">
              {holiday && (
                <p>
                  <strong>{holiday.name}</strong> (
                  {holiday.type === "regular"
                    ? "Regular Holiday"
                    : "Special Non-Working Day"}
                  ) — Holiday bookings are strongly discouraged due to staff holiday pay and inefficient standby generator diesel load for a single event. Extra approval applies.
                </p>
              )}
              {weekend && !holiday && (
                <p>
                  <strong>Weekend reservation</strong> — confirm availability
                  with GBMO before submitting.
                </p>
              )}
              {afterHrs && (
                <p>
                  <strong>Night/after-hours reservation</strong> — per
                  guidelines, participants must remain inside the venue.
                  Loitering is prohibited.
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {isGuestUser && (
        <div className="space-y-4 p-4 border rounded-lg bg-gray-50">
          <h4 className="font-medium text-gray-900 border-b pb-2 mb-4">
            Contact Information
          </h4>

          <div className="space-y-2">
            <Label htmlFor="contactPerson">
              Contact Person <span className="text-red-600">*</span>
            </Label>
            <Input
              id="contactPerson"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="Full Name"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="contactPhone">
                Contact Phone <span className="text-red-600">*</span>
              </Label>
              <Input
                id="contactPhone"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="e.g. 09123456789"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contactEmail">
                Contact Email <span className="text-red-600">*</span>
              </Label>
              <Input
                id="contactEmail"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="email@example.com"
              />
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="eventName">
          Name of Event/Activity <span className="text-red-600">*</span>
        </Label>
        <Input
          id="eventName"
          value={eventName}
          onChange={(e) => setEventName(e.target.value)}
          placeholder="Enter event name"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="programDetails">
          Program/Nature of Activity <span className="text-red-600">*</span>
        </Label>
        <Textarea
          id="programDetails"
          value={programDetails}
          onChange={(e) => setProgramDetails(e.target.value)}
          placeholder="Describe the nature and program of the activity"
          rows={3}
        />
      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-3 gap-4">
        <div className="space-y-2">
          <Label>
            Inclusive Date(s) <span className="text-red-600">*</span>
          </Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className="w-full justify-start text-left font-normal"
              >
                {selectedDates.length > 0
                  ? `${selectedDates.length} date(s) selected`
                  : "Select date(s)"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto max-w-[calc(100vw-24px)] max-h-[75dvh] overflow-y-auto p-0" align="start" sideOffset={6}>
              <div className="p-3">
                <Calendar
                  mode="single"
                  selected={dates}
                  onSelect={handleDateSelect}
                  initialFocus
                  disabled={(date) =>
                    isDateDisabled ? isDateDisabled(date) : date < new Date()
                  }
                />
                {selectedDates.length > 0 && (
                  <div className="mt-4 pt-4 border-t">
                    <p className="text-sm font-medium mb-2">Selected Dates:</p>
                    <div className="max-h-[150px] overflow-y-auto space-y-2">
                      {selectedDates.map((date, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between bg-gray-50 p-2 rounded text-sm"
                        >
                          <span>{date.toLocaleDateString()}</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeDate(date)}
                            className="h-6 w-6 p-0 hover:bg-red-100"
                          >
                            ×
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
          <p className="text-xs text-gray-500 mt-1">
            Requests must be submitted at least 5 days before the event (per General Guidelines Rule #2).
          </p>

          {(isGuestUser || isFundraising) &&
            selectedDates.some((d) => {
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              const diffDays = (d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
              return diffDays < 14;
            }) && (
              <div className="mt-2 p-2.5 rounded-lg border border-blue-200 bg-blue-50 text-xs text-blue-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Accounting Lead-Time Advisory:</strong> For external and fundraising bookings, Accounting recommends filing at least <strong>2 weeks (14 days)</strong> before the event so GBMO review and ~half-day billing assessment finish ahead of schedule.
                </span>
              </div>
            )}

          {/* VIP / Higher Authority Immediate Event Exception (1-4 Days Ahead Bypass) */}
          {setIsVipException && (
            <div className="mt-3 p-3 rounded-lg border border-amber-200 bg-amber-50/70 space-y-2">
              <div className="flex items-center gap-2.5">
                <Checkbox
                  id="vip-exception-toggle"
                  checked={isVipException}
                  onCheckedChange={(checked) => setIsVipException(checked === true)}
                />
                <Label htmlFor="vip-exception-toggle" className="text-xs font-semibold text-amber-900 cursor-pointer leading-none">
                  VIP / Higher Authority Immediate Event Exception (1–4 Days Ahead)
                </Label>
              </div>
              {isVipException && (
                <div className="space-y-2 pt-1 pl-6">
                  <div>
                    <Label className="text-[11px] text-amber-900">Authorizing VIP / Office</Label>
                    <Select
                      value={vipAuthority}
                      onValueChange={(v) => setVipAuthority && setVipAuthority(v)}
                    >
                      <SelectTrigger className="h-8 text-xs bg-white mt-0.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="University President">University President</SelectItem>
                        <SelectItem value="VP for Administration & Auxiliary Services">VP for Administration &amp; Auxiliary Services</SelectItem>
                        <SelectItem value="Academic Council / Urgent University Directive">Academic Council / Urgent University Directive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[11px] text-amber-900">
                      Executive Directive / Exception Justification <span className="text-red-600">*</span>
                    </Label>
                    <Input
                      value={specialConsideration}
                      onChange={(e) => setSpecialConsideration && setSpecialConsideration(e.target.value)}
                      placeholder="e.g. Memo from Office of the University President for immediate assembly"
                      className="h-8 text-xs bg-white mt-0.5"
                    />
                  </div>
                  <p className="text-[11px] text-amber-800">
                    Calendar unlocked for immediate dates (1–4 days ahead). Logged for VPAA / GBMO review.
                  </p>
                </div>
              )}
            </div>
          )}

          {selectedDates.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {selectedDates.slice(0, 2).map((date, index) => (
                <Badge
                  key={index}
                  variant="secondary"
                  className="bg-[#C41E3A] text-white"
                >
                  {date.toLocaleDateString()}
                </Badge>
              ))}
              {selectedDates.length > 2 && (
                <Badge variant="secondary">
                  +{selectedDates.length - 2} more
                </Badge>
              )}
            </div>
          )}
        </div>

        {/* Per-date time inputs */}
        {selectedDates.length > 0 && (
          <div className="2xl:col-span-2 space-y-6">
            {selectedDates.length > 1 && (
              <div className="flex justify-end -mb-4">
                <button
                  type="button"
                  onClick={copyFirstTimeToAll}
                  className="text-xs text-[#C41E3A] underline font-medium hover:text-red-800"
                >
                  Copy 1st date's time to all dates
                </button>
              </div>
            )}
            {selectedDates.map((date, index) => {
              const key = date.toDateString();
              const dt = dateTimes[key] || { start: "", end: "" };
              return (
                <div key={key} className="relative">
                  {selectedDates.length > 1 && (
                    <div className="absolute -top-5 left-0 text-xs font-semibold text-[#C41E3A]">
                      {date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-2">
                      <Label>
                        Start Time <span className="text-red-600">*</span>
                      </Label>
                      <Input
                        type="time"
                        value={dt.start}
                        onChange={(e) => updateDateTime(key, "start", e.target.value)}
                        className="bg-white h-10 text-left appearance-none"
                      />
                      {index === 0 && (
                        <p className="text-xs text-gray-500 mt-1">
                          Select a date first to set per-date times.
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label>
                        End Time <span className="text-red-600">*</span>
                      </Label>
                      <Input
                        type="time"
                        value={dt.end}
                        onChange={(e) => updateDateTime(key, "end", e.target.value)}
                        className="bg-white h-10 text-left appearance-none"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Fallback single time inputs if no dates selected yet */}
        {selectedDates.length === 0 && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 2xl:col-span-2">
            <div className="space-y-2">
              <Label htmlFor="timeStart">
                Start Time <span className="text-red-600">*</span>
              </Label>
              <Input
                id="timeStart"
                type="time"
                value={timeStart}
                onChange={(e) => setTimeStart(e.target.value)}
                className="bg-white h-10 text-left appearance-none"
              />
              <p className="text-xs text-gray-500 mt-1">
                Select a date first to set per-date times.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="timeEnd">
                End Time <span className="text-red-600">*</span>
              </Label>
              <Input
                id="timeEnd"
                type="time"
                value={timeEnd}
                onChange={(e) => setTimeEnd(e.target.value)}
                className="bg-white h-10 text-left appearance-none"
              />
            </div>
          </div>
        )}
      </div>

      {activeFormMeta.showSuspensionOfClasses && (
        <div className="space-y-3 p-4 border rounded-lg bg-gray-50">
          <div className="flex items-center space-x-2">
            <Checkbox
              id="suspend-classes"
              checked={suspendClasses}
              onCheckedChange={(checked) => setSuspendClasses(checked as boolean)}
            />
            <Label htmlFor="suspend-classes" className="cursor-pointer">
              Request for suspension of classes
            </Label>
          </div>

          {suspendClasses && (
            <div className="ml-6 space-y-2">
              <Label htmlFor="offset">Offset (specify):</Label>
              <Input
                id="offset"
                value={offsetDetails}
                onChange={(e) => setOffsetDetails(e.target.value)}
                placeholder="Specify offset details"
              />
            </div>
          )}
        </div>
      )}

      <Separator />

      <div className="space-y-3">
        <div className="flex items-center space-x-2">
          <Checkbox
            id="external-guests"
            checked={hasExternalGuests}
            onCheckedChange={(checked) =>
              setHasExternalGuests(checked as boolean)
            }
          />
          <Label htmlFor="external-guests" className="cursor-pointer">
            Will you be inviting external participants (not from UNC)?
          </Label>
        </div>

        {hasExternalGuests && (
          <div className="ml-6 space-y-3">
            <div className="flex items-center justify-between">
              <Label>Invited Persons Details</Label>
              <Button
                type="button"
                onClick={addInvitedPerson}
                size="sm"
                variant="outline"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add Person
              </Button>
            </div>

            <div className="border rounded-lg overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="text-left p-3 text-sm border-b">Name</th>
                    <th className="text-left p-3 text-sm border-b">
                      Office / Institution
                    </th>
                    <th className="text-left p-3 text-sm border-b">
                      Position / Designation
                    </th>
                    <th className="w-12 p-3 border-b"></th>
                  </tr>
                </thead>
                <tbody>
                  {invitedPersons.map((person) => (
                    <tr key={person.id}>
                      <td className="p-2 border-b">
                        <Input
                          value={person.name}
                          onChange={(e) =>
                            updateInvitedPerson(
                              person.id,
                              "name",
                              e.target.value,
                            )
                          }
                          placeholder="Name"
                          className="h-9"
                        />
                      </td>
                      <td className="p-2 border-b">
                        <Input
                          value={person.office}
                          onChange={(e) =>
                            updateInvitedPerson(
                              person.id,
                              "office",
                              e.target.value,
                            )
                          }
                          placeholder="Office / Institution"
                          className="h-9"
                        />
                      </td>
                      <td className="p-2 border-b">
                        <Input
                          value={person.position}
                          onChange={(e) =>
                            updateInvitedPerson(
                              person.id,
                              "position",
                              e.target.value,
                            )
                          }
                          placeholder="Position / Designation"
                          className="h-9"
                        />
                      </td>
                      <td className="p-2 border-b">
                        {invitedPersons.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeInvitedPerson(person.id)}
                          >
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {!isGuestUser && setIsJointSponsored && setOutsidePartnerName && (
        <div className="p-4 bg-gray-50/80 border border-gray-200 rounded-lg space-y-3">
          <div className="flex items-start space-x-2.5">
            <Checkbox
              id="joint-sponsored"
              checked={isJointSponsored}
              onCheckedChange={(checked) => {
                const next = checked === true;
                setIsJointSponsored(next);
                if (!next) setOutsidePartnerName("");
              }}
            />
            <div className="space-y-1">
              <Label
                htmlFor="joint-sponsored"
                className="text-sm font-semibold text-gray-800 cursor-pointer"
              >
                Jointly sponsored with an outside / external group (GBMO Guideline #8)
              </Label>
              <p className="text-xs text-gray-600">
                Per General Guidelines Rule #8, activities sponsored jointly with outside groups must execute a
                Facility Usage Contract indicating the facilities, date, time, and official rental amount.
              </p>
            </div>
          </div>
          {isJointSponsored && (
            <div className="space-y-2 pt-2 border-t border-gray-200">
              <Label htmlFor="outsidePartnerName" className="text-xs font-semibold text-gray-800">
                Outside Co-Sponsoring Group / Partner Name <span className="text-red-600">*</span>
              </Label>
              <Input
                id="outsidePartnerName"
                value={outsidePartnerName}
                onChange={(e) => setOutsidePartnerName(e.target.value)}
                placeholder="e.g., Naga City Youth Council, ABC Foundation, External Organization"
                className="bg-white"
              />
              <p className="text-[11px] text-gray-600">
                Workflow note: The Chief Financial Officer / Accountant will be automatically included in parallel
                to set the official rental amount. Once billed, you can print the pre-filled Facility Usage Contract
                from <strong>My Requests</strong> and upload the signed copy with your Official Receipt before VPAA final approval.
              </p>
            </div>
          )}
        </div>
      )}

      <Separator />

      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6">
        <div className="space-y-4">
          {/* Always show the user's fixed department or organization classification */}
          <div className="space-y-2">
            <Label>
              {isStudentUser && !allowDepartmentOption
                ? "Organization Classification"
                : "Your Department"}
            </Label>
            <div className="p-3 bg-gray-50 border border-gray-200 rounded-md text-gray-700">
              {isStudentUser && !allowDepartmentOption
                ? activeConnectedOrg?.department &&
                  activeConnectedOrg.department.toLowerCase() !== "office of student affairs"
                  ? activeConnectedOrg.department
                  : formatOrgCategoryLabel(activeConnectedOrg?.category) ||
                    currentUser.department ||
                    "Student Organization"
                : currentUser.department || "No department assigned"}
            </div>
          </div>

          {isStudentUser ? (
            <div className="space-y-2">
              <Label>Sponsoring Entity for This Request</Label>
              <div className="p-3 bg-gray-50 border border-gray-200 rounded-md text-gray-800 text-sm font-medium flex items-center justify-between gap-2">
                <span className="truncate">
                  {activeConnectedOrg
                    ? activeConnectedOrg.name
                    : currentUser.department || "Assigned Department"}
                </span>
                <Lock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              </div>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <Checkbox
                id="other-dept"
                checked={isOtherDeptOrg}
                onCheckedChange={(c) => {
                  const checked = c === true;
                  setIsOtherDeptOrg(checked);
                  if (!checked) {
                    // Revert back to user's department
                    setRequestingDept(currentUser.department || "Others");
                  } else {
                    // Clear it so they are forced to select
                    setRequestingDept("");
                  }
                }}
              />
              <Label
                htmlFor="other-dept"
                className="text-sm cursor-pointer font-normal text-gray-600"
              >
                Requesting on behalf of a different department / organization?
              </Label>
            </div>
          )}

          {!isStudentUser && isOtherDeptOrg && (() => {
            const academicDepartments = [
              "Elementary",
              "Junior High School",
              "Senior High School",
              "School of Computer and Information Sciences (SCIS)",
              "School of Law",
              "School of Social and Natural Sciences (SSNS)",
              "School of Business and Accountancy (SBA)",
              "School of Teacher Education (STED)",
              "School of Nursing and Allied Health Sciences (SNAHS)",
              "College of Criminal Justice Education (CCJE)",
              "College of Engineering and Architecture (CEA)",
            ];
            const query = deptOrgSearch.trim().toLowerCase();
            const matchesQuery = (text: string, extra?: string) =>
              !query ||
              text.toLowerCase().includes(query) ||
              (extra ? extra.toLowerCase().includes(query) : false);

            const filteredDepts = academicDepartments.filter((d) => matchesQuery(d));
            const myOrgNames = new Set(orgsList.map((o) => o.name.trim().toLowerCase()));
            const filteredMyOrgs = orgsList.filter((o) => matchesQuery(o.name));
            const filteredUniversityOrgs = ACCREDITED_ORGANIZATIONS.filter(
              (o) =>
                !myOrgNames.has(o.name.trim().toLowerCase()) &&
                matchesQuery(o.name, `${o.department} ${o.category}`),
            );
            const otherOptions = ["External Organization", "Others"].filter((o) =>
              matchesQuery(o),
            );
            const hasAnyMatch =
              filteredDepts.length > 0 ||
              filteredMyOrgs.length > 0 ||
              filteredUniversityOrgs.length > 0 ||
              otherOptions.length > 0;

            const handleSelectDeptOrOrg = (value: string) => {
              setRequestingDept(value);
              const matchedAccredited = ACCREDITED_ORGANIZATIONS.find(
                (o) => o.name.trim().toLowerCase() === value.trim().toLowerCase(),
              );
              if (matchedAccredited) {
                setAdviserName?.(matchedAccredited.adviserName);
                setAdviserEmail?.(matchedAccredited.adviserEmail);
              }
              setDeptOrgOpen(false);
              setDeptOrgSearch("");
            };

            return (
              <div className="space-y-2 pt-2 border-t border-gray-100">
                <Label htmlFor="requestingDept">
                  Requesting Department / Organization{" "}
                  <span className="text-red-600">*</span>
                </Label>
                <Popover open={deptOrgOpen} onOpenChange={setDeptOrgOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      id="requestingDept"
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={deptOrgOpen}
                      className="w-full justify-between font-normal h-10 px-3 text-left"
                    >
                      <span className={requestingDept ? "truncate text-gray-900" : "truncate text-gray-500"}>
                        {requestingDept || "Select department or organization"}
                      </span>
                      <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-[var(--radix-popover-trigger-width)] min-w-[280px] p-0"
                    align="start"
                  >
                    <div className="flex items-center border-b px-3 py-2 bg-white sticky top-0 z-10">
                      <Search className="h-4 w-4 text-gray-400 mr-2 shrink-0" />
                      <input
                        type="text"
                        value={deptOrgSearch}
                        onChange={(e) => setDeptOrgSearch(e.target.value)}
                        placeholder="Search department or organization..."
                        className="w-full text-sm bg-transparent outline-none placeholder:text-gray-400"
                        autoFocus
                      />
                      {deptOrgSearch && (
                        <button
                          type="button"
                          onClick={() => setDeptOrgSearch("")}
                          className="text-xs text-gray-400 hover:text-gray-600 ml-1"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto p-1">
                      {!hasAnyMatch && (
                        <div className="py-6 text-center text-xs text-gray-500">
                          No matching department or organization found.
                        </div>
                      )}

                      {filteredDepts.length > 0 && (
                        <div>
                          <div className="px-2 py-1.5 text-[11px] font-semibold text-gray-500 uppercase">
                            Academic Departments
                          </div>
                          {filteredDepts.map((dept) => {
                            const selected = requestingDept === dept;
                            return (
                              <button
                                key={dept}
                                type="button"
                                onClick={() => handleSelectDeptOrOrg(dept)}
                                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left text-sm rounded-sm hover:bg-gray-100 ${
                                  selected ? "bg-rose-50 text-[#C41E3A] font-medium" : "text-gray-800"
                                }`}
                              >
                                <span className="truncate">{dept}</span>
                                {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {filteredMyOrgs.length > 0 && (
                        <div className="mt-1 pt-1 border-t border-gray-100">
                          <div className="px-2 py-1.5 text-[11px] font-semibold text-gray-500 uppercase">
                            My Organizations
                          </div>
                          {filteredMyOrgs.map((org) => {
                            const selected = requestingDept === org.name;
                            return (
                              <button
                                key={`my-${org.name}`}
                                type="button"
                                onClick={() => handleSelectDeptOrOrg(org.name)}
                                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left text-sm rounded-sm hover:bg-gray-100 ${
                                  selected ? "bg-rose-50 text-[#C41E3A] font-medium" : "text-gray-800"
                                }`}
                              >
                                <span className="truncate">{org.name}</span>
                                {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {filteredUniversityOrgs.length > 0 && (
                        <div className="mt-1 pt-1 border-t border-gray-100">
                          <div className="px-2 py-1.5 text-[11px] font-semibold text-gray-500 uppercase">
                            University Organizations ({filteredUniversityOrgs.length})
                          </div>
                          {filteredUniversityOrgs.map((org) => {
                            const selected = requestingDept === org.name;
                            const isUniWide = org.department.toLowerCase().includes("student affairs");
                            return (
                              <button
                                key={`uni-${org.name}`}
                                type="button"
                                onClick={() => handleSelectDeptOrOrg(org.name)}
                                className={`w-full flex items-start justify-between gap-2 px-2 py-1.5 text-left text-sm rounded-sm hover:bg-gray-100 ${
                                  selected ? "bg-rose-50 text-[#C41E3A] font-medium" : "text-gray-800"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="truncate">{org.name}</div>
                                  <div className="text-[11px] text-gray-500 truncate">
                                    {isUniWide ? "University-wide (OSA)" : org.department} • {org.category}
                                  </div>
                                </div>
                                {selected && <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {otherOptions.length > 0 && (
                        <div className="mt-1 pt-1 border-t border-gray-100">
                          <div className="px-2 py-1.5 text-[11px] font-semibold text-gray-500 uppercase">
                            Other
                          </div>
                          {otherOptions.map((opt) => {
                            const selected = requestingDept === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => handleSelectDeptOrOrg(opt)}
                                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left text-sm rounded-sm hover:bg-gray-100 ${
                                  selected ? "bg-rose-50 text-[#C41E3A] font-medium" : "text-gray-800"
                                }`}
                              >
                                <span>{opt}</span>
                                {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>

                {(requestingDept === "Others" ||
                  requestingDept === "External Organization") && (
                    <Input
                      id="customOrganization"
                      value={customOrganization}
                      onChange={(e) => setCustomOrganization(e.target.value)}
                      placeholder="Specify the organization name (e.g. Glee Club)"
                      className="mt-2"
                    />
                  )}
              </div>
            );
          })()}
        </div>

        <div className="space-y-2">
          <Label htmlFor="participants">Participants / Audiences</Label>
          <Input
            id="participants"
            value={participants}
            onChange={(e) => setParticipants(e.target.value)}
            placeholder="e.g., All students, Faculty members"
          />
        </div>

        {setSupportingLetterName && (
          <div className="space-y-3 2xl:col-span-2 p-3.5 sm:p-4 bg-gray-50/80 border border-gray-200 rounded-lg">
            <div>
              <Label htmlFor="supportingLetterName" className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-1.5 font-semibold text-gray-800">
                <span>Supporting Event Letter / Activity Proposal</span>
                <span className="text-xs font-normal text-gray-500">(Upload document and/or enter reference)</span>
              </Label>
              <p className="text-xs text-gray-500 mt-0.5">
                {isGuestUser
                  ? "External requests should attach a formal Letter of Intent / email approval to VPAES alongside the accomplished facility sheet."
                  : "Internal student/academic requests should attach an approved OSA Activity Proposal or supporting letter signed by the Dean, Org, or Adviser."}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {setSupportingLetterFileName && setSupportingLetterDataUrl && (
                <div className="space-y-1.5">
                  <Label htmlFor="supportingLetterFile" className="text-xs font-medium text-gray-700">
                    Upload Document (PDF, JPG, PNG — Max 8MB)
                  </Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="supportingLetterFile"
                      type="file"
                      accept=".pdf,image/*"
                      className="bg-white text-xs cursor-pointer"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 8 * 1024 * 1024) {
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () => {
                          setSupportingLetterFileName(file.name);
                          setSupportingLetterDataUrl(String(reader.result || ""));
                          if (!supportingLetterName.trim()) {
                            setSupportingLetterName(file.name);
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                    {supportingLetterFileName && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSupportingLetterFileName("");
                          setSupportingLetterDataUrl("");
                        }}
                        className="shrink-0 h-9 px-2.5 text-xs text-red-600 border-red-200 hover:bg-red-50"
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                  {supportingLetterFileName && (
                    <p className="text-xs text-emerald-700 font-medium truncate">
                      Attached: {supportingLetterFileName}
                      {supportingLetterDataUrl ? " (Ready for approver review)" : ""}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="supportingLetterName" className="text-xs font-medium text-gray-700">
                  Reference / Memo # / Document Title
                </Label>
                <Input
                  id="supportingLetterName"
                  value={supportingLetterName}
                  onChange={(e) => setSupportingLetterName(e.target.value)}
                  className="bg-white"
                  placeholder={
                    isGuestUser
                      ? "e.g., Letter of Intent / Email Approval to VPAES"
                      : "e.g., OSA Activity Proposal #2026-041 or Signed Dean Letter"
                  }
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
