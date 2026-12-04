import { fetchWithAuth } from '../lib/apiClient';
import { PageHeader } from './PageHeader';
import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Calendar } from './ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { Checkbox } from './ui/checkbox';
import { Badge } from './ui/badge';
import { Separator } from './ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from './ui/dialog';
import { Calendar as CalendarIcon, Plus, Trash2, ChevronRight, ChevronLeft, Check, DollarSign, AlertCircle, ChevronDown, InfoIcon, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import type { User } from '../App';
import { workflowEngine } from './WorkflowEngine';
import { getInitialWorkflowStageStatus, INITIAL_OPERATIONAL_ROLE_TYPES } from '../lib/paymentBillingUtils';
import { getInitialStageStatus } from '../lib/workflowRules';
import { Step1ActivityDetails } from './request-form/Step1ActivityDetails';
import { Step2VenueAttendees } from './request-form/Step2VenueAttendees';
import { Step3ResourcesEquipment } from './request-form/Step3ResourcesEquipment';
import { Step4PersonnelServices } from './request-form/Step4PersonnelServices';
import { Step5ReviewSubmit } from './request-form/Step5ReviewSubmit';
import { StepProgressBar } from './request-form/StepProgressBar';
import { venueCategories, physicalResources, quantityResources, ictResources, ictQuantityResources, personnelServices, type CatalogResourceItem } from './request-form/constants';
import { findBookingConflict, formatConflictMessage, type ConflictDetail } from '../lib/conflictUtils';
import { canPerformVipOverride } from '../lib/vipOverrideUtils.js';
import {
  FRONTEND_TO_DB_NAME_ALIASES,
  RESOURCE_ID_TO_DB_NAME,
  normalizeResourceKey,
  resolveResourceRecord,
} from '../lib/resourceAvailabilityUtils';
import {
  isResourceCompatibleWithVenue,
  requiresFloorLayout,
} from '../lib/venueResourceRules';
import {
  FACILITY_FORM_CONFIGS,
  getDefaultFormVariant,
  type FacilityFormVariant,
} from '../lib/formTypeRules';
import {
  getUserConnectedOrganizations,
  resolveStudentBookingIdentity,
} from '../lib/accreditedOrgs';
import type { AccreditedOrgRecord } from '../lib/accreditedOrgsData.js';
import {
  REQUEST_DRAFT_VERSION,
  clearRequestDraft,
  getRequestDraftKey,
  hasMeaningfulDraftContent,
  hydrateDraftDates,
  loadRequestDraft,
  saveRequestDraft,
  type RequestFormDraft,
} from '../lib/requestDraftUtils';

interface RequestFormProps {
  currentUser: User;
}

interface InvitedPerson {
  id: string;
  name: string;
  office: string;
  position: string;
}

const STEPS = [
  { id: 1, name: 'Activity Details', description: 'Basic event information' },
  { id: 2, name: 'Venue & Attendees', description: 'Location and capacity' },
  { id: 3, name: 'Resources & Equipment', description: 'Required items and technology' },
  { id: 4, name: 'Personnel Services', description: 'Staff and support needed' },
  { id: 5, name: 'Review & Submit', description: 'Confirm your request' },
];

const toLocalYmd = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const parseLocalDateSafe = (raw: string): Date | null => {
  const s = String(raw || '').trim();
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) {
    return new Date(parseInt(ymd[1], 10), parseInt(ymd[2], 10) - 1, parseInt(ymd[3], 10), 0, 0, 0, 0);
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? null : dt;
};

export function RequestForm({ currentUser }: RequestFormProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const requestToEdit = (location.state as any)?.requestToEdit || null;
  const [editingRequestId, setEditingRequestId] = useState<string | null>(
    requestToEdit?.id ? String(requestToEdit.id) : null,
  );
  const [currentStep, setCurrentStep] = useState(1);
  const [highestReached, setHighestReached] = useState(1);
  const isSubmittingRef = useRef(false);
  const isGuestUser = currentUser.role === 'guest';
  const [guidelinesOpen, setGuidelinesOpen] = useState(false);
  const guidelinesSeenKey = `freas_guidelines_seen_${String(currentUser.id || currentUser.email || 'user').trim().toLowerCase()}`;
  const handleGuidelinesOpenChange = (open: boolean) => {
    setGuidelinesOpen(open);
    if (!open && typeof window !== 'undefined' && window.sessionStorage) {
      try {
        window.sessionStorage.setItem(guidelinesSeenKey, '1');
      } catch {
        // Ignore storage errors
      }
    }
  };
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  // Calendar single-select state required by Step1ActivityDetails prop
  const [dates, setDates] = useState<Date | undefined>(undefined);

  useEffect(() => {
    const mainContainer = document.getElementById('main-scroll-container') || window;
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement;
      const scrollTop = target.scrollTop ?? window.scrollY;
      
      setIsScrolled(prev => {
        if (!prev && scrollTop > 180) return true;
        if (prev && scrollTop < 50) return false;
        return prev;
      });
    };

    mainContainer.addEventListener('scroll', handleScroll, { passive: true });
    return () => mainContainer.removeEventListener('scroll', handleScroll);
  }, []);

  // Step 1: Activity Details
  const [formVariant, setFormVariant] = useState<FacilityFormVariant>(() =>
    getDefaultFormVariant(currentUser.role),
  );
  const [activityType, setActivityType] = useState<string>('');
  const [customActivityType, setCustomActivityType] = useState('');
  const [eventName, setEventName] = useState('');
  const [programDetails, setProgramDetails] = useState('');
  const [selectedDates, setSelectedDates] = useState<Date[]>([]);
  const [timeStart, setTimeStart] = useState('');
  const [timeEnd, setTimeEnd] = useState('');
  // Per-date time map: { 'Mon Oct 14 2026': { start: '09:00', end: '17:00' }, ... }
  const [dateTimes, setDateTimes] = useState<Record<string, { start: string; end: string }>>({}); 
  const [suspendClasses, setSuspendClasses] = useState(false);
  const [offsetDetails, setOffsetDetails] = useState('');
  const [hasExternalGuests, setHasExternalGuests] = useState(false);
  const [invitedPersons, setInvitedPersons] = useState<InvitedPerson[]>([
    { id: '1', name: '', office: '', position: '' }
  ]);
  // Map department names to ensure compatibility with SelectItem values
  const getMappedDepartment = (dept?: string) => {
    if (!dept) return '';
    const map: Record<string, string> = {
      'College of Computer Studies': 'School of Computer and Information Sciences (SCIS)',
      'College of Engineering and Architecture': 'College of Engineering and Architecture (CEA)',
      'College of Business and Accountancy': 'School of Business and Accountancy (SBA)',
      'College of Arts and Sciences': 'School of Social and Natural Sciences (SSNS)',
      'College of Nursing': 'School of Nursing and Allied Health Sciences (SNAHS)',
      'College of Criminal Justice Education': 'College of Criminal Justice Education (CCJE)',
      'College of Education': 'School of Teacher Education (STED)'
    };
    if (map[dept]) return map[dept];
    
    const validDepts = [
      'School of Computer and Information Sciences (SCIS)',
      'School of Law',
      'School of Social and Natural Sciences (SSNS)',
      'School of Business and Accountancy (SBA)',
      'School of Teacher Education (STED)',
      'School of Nursing and Allied Health Sciences (SNAHS)',
      'College of Criminal Justice Education (CCJE)',
      'College of Engineering and Architecture (CEA)',
      'Elementary', 'Junior High School', 'Senior High School',
      'External Organization', 'Unassigned', 'Others'
    ];
    return validDepts.includes(dept) ? dept : 'Others';
  };

  const isStudentUser = currentUser.role === 'student';
  const [liveOrgDirectory, setLiveOrgDirectory] = useState<AccreditedOrgRecord[] | undefined>(undefined);
  const [liveUserOrgs, setLiveUserOrgs] = useState<string[] | null>(null);
  const effectiveStudentUser =
    isStudentUser && liveUserOrgs !== null
      ? { ...currentUser, organizations: JSON.stringify(liveUserOrgs) }
      : currentUser;

  const connectedStudentOrgs = isStudentUser
    ? getUserConnectedOrganizations(effectiveStudentUser, liveOrgDirectory)
    : [];
  const defaultStudentOrg = connectedStudentOrgs[0] || null;
  const defaultStudentOrgName = defaultStudentOrg?.name || 'none';

  const initialDept = getMappedDepartment(currentUser.department);
  const [requestingDept, setRequestingDept] = useState(
    defaultStudentOrg ? defaultStudentOrg.name : initialDept,
  );
  const [requestingOrg, setRequestingOrg] = useState(
    isStudentUser ? defaultStudentOrgName : '',
  );
  const [customOrganization, setCustomOrganization] = useState('');
  const [participants, setParticipants] = useState('');
  
  // Guest user specific fields
  const [contactPerson, setContactPerson] = useState(currentUser.name || '');
  const [contactPhone, setContactPhone] = useState(currentUser.phone || '');
  const [contactEmail, setContactEmail] = useState(currentUser.email || '');
  const [paymentAmount, setPaymentAmount] = useState('');

  // Step 2: Venue & Attendees
  const [venueCategory, setVenueCategory] = useState('');
  const [selectedVenue, setSelectedVenue] = useState('');
  // Covered Courts multi-select
  const [selectedCourts, setSelectedCourts] = useState<string[]>([]);
  // Dynamic classrooms
  const [classrooms, setClassrooms] = useState<{id:string;building:string;room:string}[]>([{id:'1',building:'',room:''}]);
  // Lobby / Grounds
  const [lobbyBldg, setLobbyBldg] = useState('');
  const [frontBldg, setFrontBldg] = useState('');
  const [expectedNumber, setExpectedNumber] = useState('');

  // Step 3: Resources & ICT (from GBM Sheet sections III & IV)
  const [selectedResources, setSelectedResources] = useState<{[key: string]: boolean}>({});
  const [resourceQuantities, setResourceQuantities] = useState<{[key: string]: string}>({});
  const [otherResource, setOtherResource] = useState('');
  const [selectedICT, setSelectedICT] = useState<{[key: string]: boolean}>({});
  const [ictQuantities, setICTQuantities] = useState<{[key: string]: string}>({});
  const [otherICT, setOtherICT] = useState('');
  const [selectedVenueAmenities, setSelectedVenueAmenities] = useState<Record<string, boolean>>({});

  // Reset selected built-in venue amenities whenever the user switches venues (after initial draft hydration)
  const prevVenueKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const nextKey = `${venueCategory}::${selectedVenue}`;
    if (prevVenueKeyRef.current !== null && prevVenueKeyRef.current !== nextKey) {
      setSelectedVenueAmenities({});
    }
    prevVenueKeyRef.current = nextKey;
  }, [selectedVenue, venueCategory]);

  // Step 4: Personnel Services
  const [selectedPersonnel, setSelectedPersonnel] = useState<{[key: string]: boolean}>({});
  const [personnelCounts, setPersonnelCounts] = useState<Record<string, { min: number; max: number }>>({});

  // Additional Back-of-Sheet Fields
  const [adviserName, setAdviserName] = useState(defaultStudentOrg?.adviserName || '');
  const [adviserEmail, setAdviserEmail] = useState(defaultStudentOrg?.adviserEmail || '');
  const [isFundraising, setIsFundraising] = useState(false); // student-sponsored fundraising
  const [isJointSponsored, setIsJointSponsored] = useState(false); // GBMO Rule #8: jointly sponsored with outside group
  const [outsidePartnerName, setOutsidePartnerName] = useState('');
  const [isVipException, setIsVipException] = useState(false); // VIP / Higher Authority 1-4 day immediate event bypass
  const [vipAuthority, setVipAuthority] = useState('University President');
  const [vipOverrideConflict, setVipOverrideConflict] = useState(false);
  const [vipOverrideReason, setVipOverrideReason] = useState('');
  const canVipOverride = canPerformVipOverride(currentUser);
  const [layoutFileUrl, setLayoutFileUrl] = useState('');
  const [layoutDescription, setLayoutDescription] = useState('');
  const [specialConsideration, setSpecialConsideration] = useState('');
  const [supportingLetterName, setSupportingLetterName] = useState('');
  const [supportingLetterFileName, setSupportingLetterFileName] = useState('');
  const [supportingLetterDataUrl, setSupportingLetterDataUrl] = useState('');
  const [agreedToGuidelines, setAgreedToGuidelines] = useState(false);

  // Per-user auto-saved draft state
  const draftKey = getRequestDraftKey(currentUser);
  const draftHydratedRef = useRef(false);
  const [draftRestoredAt, setDraftRestoredAt] = useState<number | null>(null);
  const [draftNeedsFileReattach, setDraftNeedsFileReattach] = useState(false);

  // Restore saved draft on mount (scoped per user) OR hydrate requestToEdit when editing an existing pending request
  useEffect(() => {
    if (requestToEdit?.id) {
      setEditingRequestId(String(requestToEdit.id));
      setEventName(requestToEdit.purpose || '');
      if (requestToEdit.activityType) setActivityType(requestToEdit.activityType);
      if (requestToEdit.expectedAttendees !== undefined) {
        setExpectedNumber(String(requestToEdit.expectedAttendees));
      }
      if (requestToEdit.layoutDescription) setLayoutDescription(requestToEdit.layoutDescription);
      if (requestToEdit.layoutFileUrl) setLayoutFileUrl(requestToEdit.layoutFileUrl);
      if (requestToEdit.requestingOrg) {
        setRequestingOrg(requestToEdit.requestingOrg);
        if (!isStudentUser) setRequestingDept(requestToEdit.requestingOrg);
      }

      // Hydrate dates & per-date times
      const parsedDates: Date[] = [];
      try {
        const rawDates = typeof requestToEdit.dates === 'string'
          ? JSON.parse(requestToEdit.dates)
          : requestToEdit.dates;
        if (Array.isArray(rawDates)) {
          for (const d of rawDates) {
            const dt = parseLocalDateSafe(String(d));
            if (dt) parsedDates.push(dt);
          }
        }
      } catch {}
      if (parsedDates.length === 0 && requestToEdit.timeStart) {
        const d0 = new Date(requestToEdit.timeStart);
        if (!Number.isNaN(d0.getTime())) parsedDates.push(d0);
      }
      if (parsedDates.length > 0) {
        setSelectedDates(parsedDates);
        const rawTimes: Record<string, { start: string; end: string }> = {};
        try {
          const parsed = typeof requestToEdit.dateTimes === 'string'
            ? JSON.parse(requestToEdit.dateTimes)
            : requestToEdit.dateTimes;
          if (parsed && typeof parsed === 'object') Object.assign(rawTimes, parsed);
        } catch {}
        const startFallback = requestToEdit.timeStart
          ? `${String(new Date(requestToEdit.timeStart).getHours()).padStart(2, '0')}:${String(new Date(requestToEdit.timeStart).getMinutes()).padStart(2, '0')}`
          : '';
        const endFallback = requestToEdit.timeEnd
          ? `${String(new Date(requestToEdit.timeEnd).getHours()).padStart(2, '0')}:${String(new Date(requestToEdit.timeEnd).getMinutes()).padStart(2, '0')}`
          : '';
        const hydratedTimes: Record<string, { start: string; end: string }> = {};
        parsedDates.forEach((d) => {
          const slot = rawTimes[toLocalYmd(d)] || rawTimes[d.toDateString()] || { start: startFallback, end: endFallback };
          hydratedTimes[d.toDateString()] = slot;
        });
        setDateTimes(hydratedTimes);
        const firstSlot = hydratedTimes[parsedDates[0].toDateString()];
        if (firstSlot?.start) setTimeStart(firstSlot.start);
        if (firstSlot?.end) setTimeEnd(firstSlot.end);
      }

      // Hydrate venue
      const facName = String(requestToEdit.facility?.name || requestToEdit.facility || '').trim();
      if (facName) {
        const lower = facName.toLowerCase();
        if (lower.includes('covered court')) {
          setVenueCategory('court');
          const courts: string[] = [];
          if (lower.includes('court a') || lower.includes('combined')) courts.push('Covered Court A');
          if (lower.includes('court b') || lower.includes('combined')) courts.push('Covered Court B');
          setSelectedCourts(courts.length > 0 ? courts : [facName]);
        } else if (lower.includes('lobby')) {
          setVenueCategory('lobby');
          setLobbyBldg(facName);
        } else if (lower.includes('ground') || lower.includes('front of')) {
          setVenueCategory('grounds');
          setFrontBldg(facName);
        } else if (lower.includes('sports palace')) {
          setVenueCategory('sports');
          setSelectedVenue(facName);
        } else if (lower.includes('pavilion') || lower.includes('chapel') || lower.includes('social hall')) {
          setVenueCategory('events');
          setSelectedVenue(facName);
        } else {
          setVenueCategory('academic');
          setSelectedVenue(facName);
        }
      }

      // Hydrate personnel
      if (Array.isArray(requestToEdit.personnel)) {
        const nextPers: Record<string, boolean> = {};
        const nextCounts: Record<string, { min: number; max: number }> = {};
        for (const p of requestToEdit.personnel) {
          if (p?.role) {
            nextPers[p.role] = true;
            nextCounts[p.role] = {
              min: Math.max(1, Number(p.minStaff || 1)),
              max: Math.max(1, Number(p.maxStaff || p.minStaff || 1)),
            };
          }
        }
        setSelectedPersonnel(nextPers);
        setPersonnelCounts(nextCounts);
      }
      setDraftRestoredAt(null);
      return;
    }
    const draft = loadRequestDraft(draftKey);
    if (draft && hasMeaningfulDraftContent(draft)) {
      const restoredDates = hydrateDraftDates(draft.selectedDateIsos);
      const safeStep = Math.min(5, Math.max(1, Number(draft.currentStep) || 1));
      setCurrentStep(safeStep);
      setHighestReached(safeStep);
      if (draft.formVariant) setFormVariant(draft.formVariant);
      setActivityType(draft.activityType || '');
      setCustomActivityType(draft.customActivityType || '');
      setEventName(draft.eventName || '');
      setProgramDetails(draft.programDetails || '');
      setSelectedDates(restoredDates);
      setTimeStart(draft.timeStart || '');
      setTimeEnd(draft.timeEnd || '');
      setDateTimes(draft.dateTimes || {});
      setSuspendClasses(Boolean(draft.suspendClasses));
      setOffsetDetails(draft.offsetDetails || '');
      setHasExternalGuests(Boolean(draft.hasExternalGuests));
      if (Array.isArray(draft.invitedPersons) && draft.invitedPersons.length > 0) {
        setInvitedPersons(draft.invitedPersons);
      }
      if (isStudentUser) {
        const draftOrgCandidate =
          draft.requestingOrg ||
          (draft.requestingDept && draft.requestingDept !== initialDept
            ? draft.requestingDept
            : defaultStudentOrgName);
        const identity = resolveStudentBookingIdentity(effectiveStudentUser, draftOrgCandidate, liveOrgDirectory);
        if (!identity.ok) {
          setRequestingOrg(defaultStudentOrgName);
          setRequestingDept(defaultStudentOrg ? defaultStudentOrg.name : initialDept);
          setAdviserName(defaultStudentOrg?.adviserName || '');
          setAdviserEmail(defaultStudentOrg?.adviserEmail || '');
        } else if (identity.mode === 'organization') {
          setRequestingOrg(identity.requestingOrg);
          setRequestingDept(identity.requestingOrg);
          setAdviserName(identity.adviserName || '');
          setAdviserEmail(identity.adviserEmail || '');
        } else {
          setRequestingOrg('none');
          setRequestingDept(initialDept);
          setAdviserName('');
          setAdviserEmail('');
        }
        setCustomOrganization('');
      } else {
        if (draft.requestingDept) setRequestingDept(draft.requestingDept);
        setRequestingOrg(draft.requestingOrg || '');
        setCustomOrganization(draft.customOrganization || '');
      }
      setParticipants(draft.participants || '');
      if (draft.contactPerson) setContactPerson(draft.contactPerson);
      if (draft.contactPhone) setContactPhone(draft.contactPhone);
      if (draft.contactEmail) setContactEmail(draft.contactEmail);
      setPaymentAmount(draft.paymentAmount || '');
      prevVenueKeyRef.current = `${draft.venueCategory || ''}::${draft.selectedVenue || ''}`;
      setVenueCategory(draft.venueCategory || '');
      setSelectedVenue(draft.selectedVenue || '');
      setSelectedCourts(Array.isArray(draft.selectedCourts) ? draft.selectedCourts : []);
      if (Array.isArray(draft.classrooms) && draft.classrooms.length > 0) {
        setClassrooms(draft.classrooms);
      }
      setLobbyBldg(draft.lobbyBldg || '');
      setFrontBldg(draft.frontBldg || '');
      setExpectedNumber(draft.expectedNumber || '');
      setSelectedResources(draft.selectedResources || {});
      setResourceQuantities(draft.resourceQuantities || {});
      setOtherResource(draft.otherResource || '');
      setSelectedICT(draft.selectedICT || {});
      setICTQuantities(draft.ictQuantities || {});
      setOtherICT(draft.otherICT || '');
      setSelectedVenueAmenities(draft.selectedVenueAmenities || {});
      setSelectedPersonnel(draft.selectedPersonnel || {});
      setPersonnelCounts(draft.personnelCounts || {});
      if (!isStudentUser) {
        setAdviserName(draft.adviserName || '');
        setAdviserEmail(draft.adviserEmail || '');
      }
      setIsFundraising(Boolean(draft.isFundraising));
      setIsJointSponsored(Boolean(draft.isJointSponsored));
      setOutsidePartnerName(draft.outsidePartnerName || '');
      setIsVipException(Boolean(draft.isVipException));
      if (draft.vipAuthority) setVipAuthority(draft.vipAuthority);
      setVipOverrideConflict(Boolean(draft.vipOverrideConflict));
      setVipOverrideReason(draft.vipOverrideReason || '');
      setLayoutFileUrl(draft.layoutFileUrl || '');
      setLayoutDescription(draft.layoutDescription || '');
      setSpecialConsideration(draft.specialConsideration || '');
      setSupportingLetterName(draft.supportingLetterName || '');
      setAgreedToGuidelines(Boolean(draft.agreedToGuidelines));
      setDraftRestoredAt(draft.savedAt || Date.now());
      setDraftNeedsFileReattach(Boolean(draft.hadSupportingLetterFile));
    } else if (!editingRequestId && typeof window !== 'undefined' && window.sessionStorage) {
      try {
        if (window.sessionStorage.getItem(guidelinesSeenKey) !== '1') {
          setGuidelinesOpen(true);
        }
      } catch {
        // Ignore storage errors
      }
    }
    draftHydratedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // Fetch live OSA Accredited Organizations Directory & fresh user org links from server
  useEffect(() => {
    if (isGuestUser) return;
    let active = true;
    fetchWithAuth('/api/organizations')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const nextDir = Array.isArray(data.organizations) ? data.organizations : undefined;
        const nextMyOrgs = Array.isArray(data.myOrganizations) ? data.myOrganizations : null;
        if (nextDir) setLiveOrgDirectory(nextDir);
        if (nextMyOrgs !== null) setLiveUserOrgs(nextMyOrgs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isGuestUser, currentUser.email]);

  // Authoritative sync for student accounts: keep requestingDept and OSA directory adviser strictly bound
  useEffect(() => {
    if (!isStudentUser) return;
    const identity = resolveStudentBookingIdentity(effectiveStudentUser, requestingOrg, liveOrgDirectory);
    if (!identity.ok) {
      if (requestingOrg !== defaultStudentOrgName) {
        setRequestingOrg(defaultStudentOrgName);
      }
      return;
    }
    if (identity.mode === 'organization') {
      if (requestingDept !== identity.requestingOrg) {
        setRequestingDept(identity.requestingOrg);
      }
      if (adviserName !== (identity.adviserName || '')) {
        setAdviserName(identity.adviserName || '');
      }
      if (adviserEmail !== (identity.adviserEmail || '')) {
        setAdviserEmail(identity.adviserEmail || '');
      }
    } else {
      if (requestingDept !== initialDept) {
        setRequestingDept(initialDept);
      }
      if (adviserName !== '') {
        setAdviserName('');
      }
      if (adviserEmail !== '') {
        setAdviserEmail('');
      }
    }
  }, [
    isStudentUser,
    currentUser,
    liveOrgDirectory,
    liveUserOrgs,
    requestingOrg,
    requestingDept,
    adviserName,
    adviserEmail,
    defaultStudentOrgName,
    initialDept,
  ]);

  // Debounced auto-save to localStorage (400ms) so typing never thrashes storage
  useEffect(() => {
    if (!draftHydratedRef.current || editingRequestId) return;
    const timer = window.setTimeout(() => {
      const snapshot: RequestFormDraft = {
        version: REQUEST_DRAFT_VERSION,
        savedAt: Date.now(),
        currentStep,
        formVariant,
        activityType,
        customActivityType,
        eventName,
        programDetails,
        selectedDateIsos: selectedDates.map((d) => d.toISOString()),
        timeStart,
        timeEnd,
        dateTimes,
        suspendClasses,
        offsetDetails,
        hasExternalGuests,
        invitedPersons,
        requestingDept,
        requestingOrg,
        customOrganization,
        participants,
        contactPerson,
        contactPhone,
        contactEmail,
        paymentAmount,
        venueCategory,
        selectedVenue,
        selectedCourts,
        classrooms,
        lobbyBldg,
        frontBldg,
        expectedNumber,
        selectedResources,
        resourceQuantities,
        otherResource,
        selectedICT,
        ictQuantities,
        otherICT,
        selectedVenueAmenities,
        selectedPersonnel,
        personnelCounts,
        adviserName,
        adviserEmail,
        isFundraising,
        isJointSponsored,
        outsidePartnerName,
        isVipException,
        vipAuthority,
        vipOverrideConflict,
        vipOverrideReason,
        layoutFileUrl,
        layoutDescription,
        specialConsideration,
        supportingLetterName,
        hadSupportingLetterFile: Boolean(supportingLetterFileName || supportingLetterDataUrl),
        agreedToGuidelines,
      };
      if (hasMeaningfulDraftContent(snapshot)) {
        saveRequestDraft(draftKey, snapshot);
      } else {
        clearRequestDraft(draftKey);
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    draftKey, currentStep, formVariant, activityType, customActivityType, eventName, programDetails,
    selectedDates, timeStart, timeEnd, dateTimes, suspendClasses, offsetDetails, hasExternalGuests,
    invitedPersons, requestingDept, requestingOrg, customOrganization, participants, contactPerson,
    contactPhone, contactEmail, paymentAmount, venueCategory, selectedVenue, selectedCourts, classrooms,
    lobbyBldg, frontBldg, expectedNumber, selectedResources, resourceQuantities, otherResource,
    selectedICT, ictQuantities, otherICT, selectedVenueAmenities, selectedPersonnel, personnelCounts,
    adviserName, adviserEmail, isFundraising, isJointSponsored, outsidePartnerName, isVipException,
    vipAuthority, vipOverrideConflict, vipOverrideReason, layoutFileUrl, layoutDescription,
    specialConsideration, supportingLetterName, supportingLetterFileName, supportingLetterDataUrl,
    agreedToGuidelines, editingRequestId,
  ]);

  const handleDiscardDraft = () => {
    clearRequestDraft(draftKey);
    setDraftRestoredAt(null);
    setDraftNeedsFileReattach(false);
    setCurrentStep(1);
    setHighestReached(1);
    setFormVariant(getDefaultFormVariant(currentUser.role));
    setActivityType('');
    setCustomActivityType('');
    setEventName('');
    setProgramDetails('');
    setSelectedDates([]);
    setTimeStart('');
    setTimeEnd('');
    setDateTimes({});
    setSuspendClasses(false);
    setOffsetDetails('');
    setHasExternalGuests(false);
    setInvitedPersons([{ id: '1', name: '', office: '', position: '' }]);
    setRequestingDept(defaultStudentOrg ? defaultStudentOrg.name : initialDept);
    setRequestingOrg(isStudentUser ? defaultStudentOrgName : '');
    setCustomOrganization('');
    setParticipants('');
    setContactPerson(currentUser.name || '');
    setContactPhone(currentUser.phone || '');
    setContactEmail(currentUser.email || '');
    setPaymentAmount('');
    prevVenueKeyRef.current = '::';
    setVenueCategory('');
    setSelectedVenue('');
    setSelectedCourts([]);
    setClassrooms([{ id: '1', building: '', room: '' }]);
    setLobbyBldg('');
    setFrontBldg('');
    setExpectedNumber('');
    setSelectedResources({});
    setResourceQuantities({});
    setOtherResource('');
    setSelectedICT({});
    setICTQuantities({});
    setOtherICT('');
    setSelectedVenueAmenities({});
    setSelectedPersonnel({});
    setPersonnelCounts({});
    setAdviserName(defaultStudentOrg?.adviserName || '');
    setAdviserEmail(defaultStudentOrg?.adviserEmail || '');
    setIsFundraising(false);
    setIsJointSponsored(false);
    setOutsidePartnerName('');
    setIsVipException(false);
    setVipAuthority('University President');
    setVipOverrideConflict(false);
    setVipOverrideReason('');
    setLayoutFileUrl('');
    setLayoutDescription('');
    setSpecialConsideration('');
    setSupportingLetterName('');
    setSupportingLetterFileName('');
    setSupportingLetterDataUrl('');
    setAgreedToGuidelines(false);
    toast.info('Draft discarded — starting a fresh request.');
  };

  // Availability State
  const [availableQuantities, setAvailableQuantities] = useState<Record<string, number>>({});
  const [catalogResources, setCatalogResources] = useState<CatalogResourceItem[]>([]);
  const [existingBookings, setExistingBookings] = useState<any[]>([]);

  // Refs for reading current Step 3 selections inside schedule availability fetches without retriggering effects
  const selectedResourcesRef = useRef(selectedResources);
  const resourceQuantitiesRef = useRef(resourceQuantities);
  const selectedICTRef = useRef(selectedICT);
  const ictQuantitiesRef = useRef(ictQuantities);
  selectedResourcesRef.current = selectedResources;
  resourceQuantitiesRef.current = resourceQuantities;
  selectedICTRef.current = selectedICT;
  ictQuantitiesRef.current = ictQuantities;

  const getHardcodedLabelForKey = (key: string): string => {
    const found =
      [...physicalResources, ...quantityResources, ...ictResources, ...ictQuantityResources].find(
        (r) => r.id === key
      );
    return found?.label || key;
  };

  const resolveAvailableForKey = (
    key: string,
    availMap: Record<string, number>,
    resList: CatalogResourceItem[]
  ): number | undefined => {
    if (key === 'other') return undefined;
    if (availMap[key] !== undefined) return availMap[key];
    const labelHint = getHardcodedLabelForKey(key);
    const cat =
      resolveResourceRecord(key, resList) ||
      (labelHint ? resolveResourceRecord(labelHint, resList) : null);
    if (cat) {
      if (availMap[`db:${cat.id}`] !== undefined) return availMap[`db:${cat.id}`];
      if (availMap[cat.name] !== undefined) return availMap[cat.name];
    }
    const mappedName = RESOURCE_ID_TO_DB_NAME[key];
    if (mappedName && availMap[mappedName] !== undefined) return availMap[mappedName];
    const aliasNorm =
      FRONTEND_TO_DB_NAME_ALIASES[normalizeResourceKey(labelHint)] ||
      FRONTEND_TO_DB_NAME_ALIASES[normalizeResourceKey(key)];
    if (aliasNorm) {
      const matchedKey = Object.keys(availMap).find((k) => normalizeResourceKey(k) === aliasNorm);
      if (matchedKey !== undefined) return availMap[matchedKey];
    }
    return undefined;
  };

  // Load full resource catalog on mount (captures all current & future admin-added resources)
  useEffect(() => {
    fetchWithAuth('/api/resources')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setCatalogResources(data);
        }
      })
      .catch(() => {});
  }, []);

  // Fetch existing bookings for venue conflict checking
  useEffect(() => {
    fetchWithAuth('/api/bookings')
      .then(res => (res.ok ? res.json() : []))
      .then(data => {
        if (Array.isArray(data)) {
          setExistingBookings(data);
        }
      })
      .catch(() => {});
  }, [currentStep, selectedDates, timeStart, timeEnd, dateTimes]);

  // Auto-clear selected Step 3 items when the selected venue makes them incompatible
  useEffect(() => {
    const venue = getVenueDisplay();
    if (!venue) return;
    setSelectedResources((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [k, checked] of Object.entries(next)) {
        if (!checked || k === 'other') continue;
        const labelHint = k.startsWith('db:')
          ? catalogResources.find((r) => String(r.id) === k.slice(3))?.name || k
          : k;
        if (!isResourceCompatibleWithVenue(labelHint, venue)) {
          next[k] = false;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    setSelectedICT((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [k, checked] of Object.entries(next)) {
        if (!checked || k === 'other') continue;
        const labelHint = k.startsWith('db:')
          ? catalogResources.find((r) => String(r.id) === k.slice(3))?.name || k
          : k;
        if (!isResourceCompatibleWithVenue(labelHint, venue)) {
          next[k] = false;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [venueCategory, selectedVenue, selectedCourts, catalogResources]);

  // Fetch schedule-accurate availability whenever dates/times change and reconcile stale selections
  useEffect(() => {
    if (selectedDates.length > 0 && timeStart && timeEnd) {
      const start = new Date(selectedDates[0].getTime());
      const firstKey = selectedDates[0].toDateString();
      const startStr = dateTimes[firstKey]?.start || timeStart;
      start.setHours(parseInt(startStr.split(':')[0] || '0', 10), parseInt(startStr.split(':')[1] || '0', 10), 0, 0);

      const lastDate = selectedDates[selectedDates.length - 1];
      const end = new Date(lastDate.getTime());
      const lastKey = lastDate.toDateString();
      const endStr = dateTimes[lastKey]?.end || timeEnd;
      end.setHours(parseInt(endStr.split(':')[0] || '0', 10), parseInt(endStr.split(':')[1] || '0', 10), 0, 0);

      const formattedDates = selectedDates.map(
        (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      );
      const scheduleDateTimes: Record<string, { timeStart: string; timeEnd: string }> = {};
      selectedDates.forEach((d, idx) => {
        const dt = dateTimes[d.toDateString()];
        scheduleDateTimes[formattedDates[idx]] = {
          timeStart: dt?.start || timeStart,
          timeEnd: dt?.end || timeEnd,
        };
      });

      const params = new URLSearchParams({
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        dates: JSON.stringify(formattedDates),
        dateTimes: JSON.stringify(scheduleDateTimes),
      });

      fetchWithAuth(`/api/inventory/availability?${params.toString()}`)
        .then((res) => res.json())
        .then((data) => {
          const availMap: Record<string, number> = data.availability || {};
          const resList: CatalogResourceItem[] = Array.isArray(data.resources)
            ? data.resources
            : catalogResources;

          if (data.availability) {
            setAvailableQuantities(availMap);
          }
          if (Array.isArray(data.resources)) {
            setCatalogResources(data.resources);
          }

          // Auto-deselect / clamp Step 3 selections if schedule change lowered availability
          const adjustedMessages: string[] = [];
          const nextResSel = { ...selectedResourcesRef.current };
          const nextResQty = { ...resourceQuantitiesRef.current };
          let resChanged = false;
          let resQtyChanged = false;

          Object.entries(nextResSel).forEach(([k, checked]) => {
            if (!checked || k === 'other') return;
            const avail = resolveAvailableForKey(k, availMap, resList);
            if (avail === undefined) return;
            const label =
              k.startsWith('db:')
                ? resList.find((r) => String(r.id) === k.slice(3))?.name || k
                : getHardcodedLabelForKey(k);
            const curQty = parseInt(nextResQty[k] || '1', 10) || 1;
            if (avail <= 0) {
              nextResSel[k] = false;
              resChanged = true;
              adjustedMessages.push(`${label} (unavailable)`);
            } else if (curQty > avail) {
              nextResQty[k] = String(avail);
              resQtyChanged = true;
              adjustedMessages.push(`${label} (adjusted to ${avail})`);
            }
          });

          const nextIctSel = { ...selectedICTRef.current };
          const nextIctQty = { ...ictQuantitiesRef.current };
          let ictChanged = false;
          let ictQtyChanged = false;

          Object.entries(nextIctSel).forEach(([k, checked]) => {
            if (!checked || k === 'other') return;
            const avail = resolveAvailableForKey(k, availMap, resList);
            if (avail === undefined) return;
            const label =
              k.startsWith('db:')
                ? resList.find((r) => String(r.id) === k.slice(3))?.name || k
                : getHardcodedLabelForKey(k);
            const curQty = parseInt(nextIctQty[k] || '1', 10) || 1;
            if (avail <= 0) {
              nextIctSel[k] = false;
              ictChanged = true;
              adjustedMessages.push(`${label} (unavailable)`);
            } else if (curQty > avail) {
              nextIctQty[k] = String(avail);
              ictQtyChanged = true;
              adjustedMessages.push(`${label} (adjusted to ${avail})`);
            }
          });

          if (resChanged) setSelectedResources(nextResSel);
          if (resQtyChanged) setResourceQuantities(nextResQty);
          if (ictChanged) setSelectedICT(nextIctSel);
          if (ictQtyChanged) setICTQuantities(nextIctQty);

          if (adjustedMessages.length > 0) {
            toast.warning('Selected equipment updated for new schedule', {
              description: adjustedMessages.join(', '),
            });
          }
        })
        .catch((err) => console.error('Failed to fetch availability:', err));
    }
  }, [selectedDates, timeStart, timeEnd, dateTimes]);

  const handleDateSelect = (date: Date | undefined) => {
    if (!date) return;
    const dateStr = date.toDateString();
    const exists = selectedDates.some(d => d.toDateString() === dateStr);
    
    if (exists) {
      setSelectedDates(selectedDates.filter(d => d.toDateString() !== dateStr));
      toast.info('Date removed from selection');
    } else {
      setSelectedDates([...selectedDates, date].sort((a, b) => a.getTime() - b.getTime()));
      toast.success('Date added successfully', {
        description: date.toLocaleDateString('en-US', { 
          weekday: 'long', 
          month: 'long', 
          day: 'numeric', 
          year: 'numeric' 
        }),
        classNames: {
          toast: 'bg-white border-green-200 sm:!min-w-[380px] !p-3 sm:!p-5',
          title: '!text-black !text-sm sm:!text-base',
          description: '!text-black !text-xs sm:!text-sm',
          icon: 'text-green-600'
        }
      });
    }
  };

  const removeDate = (dateToRemove: Date) => {
    setSelectedDates(selectedDates.filter(d => d.toDateString() !== dateToRemove.toDateString()));
    // Also remove its time entry
    setDateTimes(prev => {
      const next = { ...prev };
      delete next[dateToRemove.toDateString()];
      return next;
    });
  };

  const updateDateTime = (dateStr: string, field: 'start' | 'end', value: string) => {
    setDateTimes(prev => ({
      ...prev,
      [dateStr]: { ...(prev[dateStr] || { start: '', end: '' }), [field]: value },
    }));
    // Keep the global timeStart/timeEnd in sync with the first date's times
    setSelectedDates(prev => {
      if (prev[0]?.toDateString() === dateStr) {
        if (field === 'start') setTimeStart(value);
        else setTimeEnd(value);
      }
      return prev;
    });
  };

  const copyFirstTimeToAll = () => {
    if (selectedDates.length === 0) return;
    const firstKey = selectedDates[0].toDateString();
    const firstTimes = dateTimes[firstKey];
    if (!firstTimes) return;
    const updated: Record<string, { start: string; end: string }> = {};
    selectedDates.forEach(d => { updated[d.toDateString()] = { ...firstTimes }; });
    setDateTimes(updated);
  };

  const addInvitedPerson = () => {
    setInvitedPersons(prev => [...prev, {
      id: Date.now().toString(),
      name: '',
      office: '',
      position: ''
    }]);
  };

  const removeInvitedPerson = (id: string) => {
    if (invitedPersons.length > 1) {
      setInvitedPersons(prev => prev.filter(p => p.id !== id));
    }
  };

  const updateInvitedPerson = (id: string, field: keyof InvitedPerson, value: string) => {
    setInvitedPersons(prev => prev.map(p => 
      p.id === id ? { ...p, [field]: value } : p
    ));
  };

  const handleResourceToggle = (id: string) => {
    const willCheck = !selectedResources[id];
    setSelectedResources(prev => ({
      ...prev,
      [id]: willCheck
    }));
    if (willCheck && id !== 'other' && !resourceQuantities[id]) {
      setResourceQuantities(prev => ({ ...prev, [id]: '1' }));
    }
    if (willCheck && id === 'standbyGenerator') {
      setSelectedPersonnel(prev => ({ ...prev, generator_operator: true }));
      setPersonnelCounts(prev => prev.generator_operator ? prev : { ...prev, generator_operator: { min: 1, max: 1 } });
      toast.info('Generator Set Operator automatically included with Standby Generator.');
    }
  };

  const handleICTToggle = (id: string) => {
    const willCheck = !selectedICT[id];
    setSelectedICT(prev => ({
      ...prev,
      [id]: willCheck
    }));
    if (willCheck && id !== 'other' && !ictQuantities[id]) {
      setICTQuantities(prev => ({ ...prev, [id]: '1' }));
    }
    if (willCheck && id === 'ledWall') {
      setSelectedPersonnel(prev => ({ ...prev, ict_technician: true }));
      setPersonnelCounts(prev => prev.ict_technician ? prev : { ...prev, ict_technician: { min: 1, max: 1 } });
      toast.info('ICT Technician automatically included to operate the LED Wall (NSTP approval also required).');
    }
  };


  const handlePersonnelToggle = (value: string) => {
    const willCheck = !selectedPersonnel[value];
    setSelectedPersonnel(prev => ({
      ...prev,
      [value]: willCheck
    }));
    if (willCheck) {
      setPersonnelCounts(prev => prev[value] ? prev : { ...prev, [value]: { min: 1, max: 1 } });
    }
  };

  const handleApplySuggestedDates = (isoDates: string[]) => {
    const nextDates = isoDates
      .map(iso => new Date(iso))
      .filter(d => !Number.isNaN(d.getTime()))
      .sort((a, b) => a.getTime() - b.getTime());
    if (nextDates.length === 0) return;

    const nextDateTimes: Record<string, { start: string; end: string }> = {};
    nextDates.forEach((d, idx) => {
      const oldDate = selectedDates[idx];
      const existing = oldDate ? dateTimes[oldDate.toDateString()] : undefined;
      nextDateTimes[d.toDateString()] = existing
        ? { ...existing }
        : { start: timeStart || '08:00', end: timeEnd || '17:00' };
    });

    setSelectedDates(nextDates);
    setDateTimes(nextDateTimes);
    toast.success('Event dates updated to suggested open slot');
  };

  const getVenueDisplay = (): string => {
    if (venueCategory === 'court') {
      return selectedCourts.join(' & ') || 'Covered Court';
    } else if (venueCategory === 'classroom') {
      return classrooms.map(c => `Room ${c.room}, ${c.building}`).join(' | ');
    } else if (venueCategory === 'lobby') {
      return lobbyBldg.toLowerCase().includes('lobby') ? lobbyBldg : `Lobby - ${lobbyBldg}`;
    } else if (venueCategory === 'grounds') {
      return frontBldg.toLowerCase().includes('grounds') ? frontBldg : `Grounds in front of ${frontBldg}`;
    } else {
      return selectedVenue;
    }
  };

  const getConflictForVenue = (venueNameOverride?: string): ConflictDetail | null => {
    if (selectedDates.length === 0) return null;
    if (!timeStart && Object.keys(dateTimes).length === 0) return null;

    let venueName = venueNameOverride;
    if (venueName === undefined) {
      if (!venueCategory) return null;
      if (venueCategory === 'court' && selectedCourts.length === 0) return null;
      if (venueCategory === 'classroom' && classrooms.some(c => !c.building || !c.room)) return null;
      if (venueCategory === 'lobby' && !lobbyBldg) return null;
      if (venueCategory === 'grounds' && !frontBldg) return null;
      if (!['classroom', 'lobby', 'grounds', 'court'].includes(venueCategory) && !selectedVenue) return null;
      venueName = getVenueDisplay();
    }
    if (!venueName) return null;

    const firstDate = selectedDates[0];
    const lastDate = selectedDates[selectedDates.length - 1];
    const firstKey = firstDate.toDateString();
    const lastKey = lastDate.toDateString();
    const startStr = dateTimes[firstKey]?.start || timeStart || '00:00';
    const endStr = dateTimes[lastKey]?.end || timeEnd || '23:59';

    const startDateObj = new Date(firstDate.getTime());
    startDateObj.setHours(
      parseInt(startStr.split(':')[0] || '0', 10),
      parseInt(startStr.split(':')[1] || '0', 10),
      0,
      0,
    );
    const endDateObj = new Date(lastDate.getTime());
    endDateObj.setHours(
      parseInt(endStr.split(':')[0] || '0', 10),
      parseInt(endStr.split(':')[1] || '0', 10),
      0,
      0,
    );

    return findBookingConflict(
      {
        facilityName: venueName,
        timeStart: startDateObj,
        timeEnd: endDateObj,
        dates: JSON.stringify(selectedDates.map(d => d.toISOString())),
        dateTimes: JSON.stringify(dateTimes),
      },
      existingBookings,
    );
  };

  const validateStep = (step: number): boolean => {
    switch (step) {
      case 1:
        // Different validation for guest users
        if (isGuestUser) {
          if (!contactPerson.trim()) {
            toast.error('Please enter the contact person name');
            return false;
          }
          if (!contactPhone.trim()) {
            toast.error('Please enter the contact phone number');
            return false;
          }
          if (!/^09\d{9}$/.test(contactPhone.trim())) {
            toast.error('Contact phone must be a valid 11-digit Philippine mobile number starting with 09 (e.g. 09171234567)');
            return false;
          }
          if (!contactEmail.trim()) {
            toast.error('Please enter the contact email');
            return false;
          }
        } else {
          if (!activityType) {
            toast.error('Please select an activity type');
            return false;
          }
        }
        if (activityType === 'others' && !customActivityType.trim()) {
          toast.error('Please specify the activity type');
          return false;
        }
        if (!eventName.trim()) {
          toast.error('Please enter the activity title');
          return false;
        }
        if (selectedDates.length === 0) {
          toast.error('Please select at least one date');
          return false;
        }
        if (!timeStart || !timeEnd) {
          toast.error('Please enter time duration');
          return false;
        }
        {
          const sortedDates = [...selectedDates].sort((a, b) => a.getTime() - b.getTime());
          const todayMidnight = new Date();
          todayMidnight.setHours(0, 0, 0, 0);
          const minLeadDate = new Date(todayMidnight);
          minLeadDate.setDate(minLeadDate.getDate() + 5);

          for (const d of sortedDates) {
            const slot = dateTimes[d.toDateString()] || { start: timeStart, end: timeEnd };
            const sStr = (slot.start || '').trim();
            const eStr = (slot.end || '').trim();
            if (!sStr || !eStr) {
              toast.error(`Please enter both Start Time and End Time for ${d.toLocaleDateString()}.`);
              return false;
            }
            const [sH, sM] = sStr.split(':').map((p) => parseInt(p || '0', 10));
            const [eH, eM] = eStr.split(':').map((p) => parseInt(p || '0', 10));
            const startMins = (Number.isNaN(sH) ? 0 : sH) * 60 + (Number.isNaN(sM) ? 0 : sM);
            const endMins = (Number.isNaN(eH) ? 0 : eH) * 60 + (Number.isNaN(eM) ? 0 : eM);
            if (endMins <= startMins) {
              toast.error(`End Time must be later than Start Time for ${d.toLocaleDateString()}.`);
              return false;
            }
            const endDateTime = new Date(d.getTime());
            endDateTime.setHours(Number.isNaN(eH) ? 0 : eH, Number.isNaN(eM) ? 0 : eM, 0, 0);
            if (endDateTime.getTime() <= Date.now()) {
              toast.error(`Event date/time ${d.toLocaleDateString()} has already passed.`);
              return false;
            }
            const dayMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate());
            if (!isVipException && dayMidnight < minLeadDate) {
              toast.error(
                `Per General Guidelines Rule #2, ${d.toLocaleDateString()} must be at least 5 days ahead unless a VIP / Higher Authority exception is checked.`,
              );
              return false;
            }
          }
        }
        if (!requestingDept.trim()) {
          toast.error('Please enter your requesting department or organization');
          return false;
        }
        if (requestingDept === 'Others' && !customOrganization.trim()) {
          toast.error('Please specify your organization');
          return false;
        }
        if (isVipException && !specialConsideration.trim()) {
          toast.error('Please provide the VIP / Executive Directive reason for the 1–4 day immediate-event exception.');
          return false;
        }
        if (!isGuestUser && isJointSponsored && !outsidePartnerName.trim()) {
          toast.error('Please enter the outside co-sponsoring group / partner name (GBMO Guideline #8).');
          return false;
        }
        return true;
      case 2:
        if (!venueCategory) {
          toast.error('Please select a venue category');
          return false;
        }
        if (venueCategory === 'classroom' && classrooms.some(c => !c.building || !c.room)) {
          toast.error('Please fill in all classroom details');
          return false;
        }
        if (venueCategory === 'court' && selectedCourts.length === 0) {
          toast.error('Please select at least one covered court');
          return false;
        }
        if (venueCategory === 'lobby' && !lobbyBldg) {
          toast.error('Please select a lobby building');
          return false;
        }
        if (venueCategory === 'grounds' && !frontBldg) {
          toast.error('Please select a building for the grounds');
          return false;
        }
        if (!['classroom', 'lobby', 'grounds', 'court'].includes(venueCategory) && !selectedVenue) {
          toast.error('Please select a venue');
          return false;
        }
        if (!expectedNumber) {
          toast.error('Please enter expected number of participants');
          return false;
        }
        {
          const conflict = getConflictForVenue();
          if (conflict) {
            if (canVipOverride && isVipException && vipOverrideConflict) {
              const reasonText = (vipOverrideReason || specialConsideration).trim();
              if (reasonText.length < 10) {
                toast.error('Please enter a VIP override justification (at least 10 characters) explaining why the conflicting event must be displaced.');
                return false;
              }
            } else {
              toast.error('Venue Schedule Conflict', {
                description: formatConflictMessage(conflict),
              });
              return false;
            }
          }
        }
        return true;
      case 3: {
        for (const [key, checked] of Object.entries(selectedResources)) {
          if (!checked || key === 'other') continue;
          const avail = resolveAvailableForKey(key, availableQuantities, catalogResources);
          const qty = parseInt(resourceQuantities[key] || '1', 10);
          const label = key.startsWith('db:')
            ? catalogResources.find((r) => String(r.id) === key.slice(3))?.name || key
            : getHardcodedLabelForKey(key);
          if (Number.isNaN(qty) || qty < 1) {
            toast.error(`Please enter a valid quantity (at least 1) for ${label}`);
            return false;
          }
          if (avail !== undefined && qty > avail) {
            toast.error(`Insufficient stock for ${label}: only ${avail} available for the selected schedule`);
            return false;
          }
        }
        for (const [key, checked] of Object.entries(selectedICT)) {
          if (!checked || key === 'other') continue;
          const avail = resolveAvailableForKey(key, availableQuantities, catalogResources);
          const qty = parseInt(ictQuantities[key] || '1', 10);
          const label = key.startsWith('db:')
            ? catalogResources.find((r) => String(r.id) === key.slice(3))?.name || key
            : getHardcodedLabelForKey(key);
          if (Number.isNaN(qty) || qty < 1) {
            toast.error(`Please enter a valid quantity (at least 1) for ${label}`);
            return false;
          }
          if (avail !== undefined && qty > avail) {
            toast.error(`Insufficient stock for ${label}: only ${avail} available for the selected schedule`);
            return false;
          }
        }
        if (!layoutFileUrl.trim() && !layoutDescription.trim()) {
          toast.error('A proposed floor layout (upload a layout file or provide a layout description) is mandatory to proceed.');
          return false;
        }
        return true;
      }
      default:
        return true;
    }
  };

  const scrollToTop = () => {
    // Scroll the main layout container and the window
    const main = document.getElementById('main-scroll-container');
    if (main) main.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const nextStep = () => {
    if (validateStep(currentStep)) {
      const next = Math.min(currentStep + 1, 5);
      setCurrentStep(next);
      setHighestReached(prev => Math.max(prev, next));
      scrollToTop();
    }
  };

  const goToStep = (stepId: number) => {
    if (stepId < currentStep) {
      setCurrentStep(stepId);
      scrollToTop();
    } else if (stepId === currentStep + 1 && validateStep(currentStep)) {
      setCurrentStep(stepId);
      setHighestReached(prev => Math.max(prev, stepId));
      scrollToTop();
    }
  };

  const prevStep = () => {
    setCurrentStep(prev => Math.max(prev - 1, 1));
    scrollToTop();
  };

const confirmSubmit = async () => {
    // Prevent double-submission
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsConfirmModalOpen(false);
    const success = await handleSubmit();
    isSubmittingRef.current = false;
    if (success) {
      setCurrentStep(1);
      setHighestReached(1);
      setEditingRequestId(null);
      setActivityType('');
      setEventName('');
      setProgramDetails('');
      setSelectedDates([]);
      setDateTimes({});
      setTimeStart('');
      setTimeEnd('');
      setSuspendClasses(false);
      setOffsetDetails('');
      setHasExternalGuests(false);
      setInvitedPersons([{ id: '1', name: '', office: '', position: '' }]);
      setParticipants('');
      setExpectedNumber('');
      setSelectedPersonnel({});
      setPersonnelCounts({});
      setSpecialConsideration('');
      setSelectedResources({});
      setSelectedICT({});
      setResourceQuantities({});
      setICTQuantities({});
      setOtherResource('');
      setOtherICT('');
      setSelectedVenueAmenities({});
      setLayoutDescription('');
      setLayoutFileUrl('');
      setVenueCategory('');
      setSelectedVenue('');
      setSelectedCourts([]);
      setLobbyBldg('');
      setFrontBldg('');
      setCustomActivityType('');
      setIsFundraising(false);
      setIsJointSponsored(false);
      setOutsidePartnerName('');
      setIsVipException(false);
      setSupportingLetterName('');
      setSupportingLetterFileName('');
      setSupportingLetterDataUrl('');
      setAgreedToGuidelines(false);
      setClassrooms([{id:'1',building:'',room:''}]);
      if (isStudentUser) {
        setRequestingDept(defaultStudentOrg ? defaultStudentOrg.name : initialDept);
        setRequestingOrg(defaultStudentOrgName);
        setAdviserName(defaultStudentOrg?.adviserName || '');
        setAdviserEmail(defaultStudentOrg?.adviserEmail || '');
      }
      clearRequestDraft(draftKey);
    }
  };

  const handleSubmit = async (): Promise<boolean> => {
    const conflict = getConflictForVenue();
    const effectiveOverrideReason = (vipOverrideReason || specialConsideration).trim();
    const hasAuthorizedVipOverride = Boolean(
      conflict &&
      canVipOverride &&
      isVipException &&
      vipOverrideConflict &&
      effectiveOverrideReason.length >= 10
    );
    if (conflict && !hasAuthorizedVipOverride) {
      toast.error('Venue Schedule Conflict', {
        description: formatConflictMessage(conflict),
      });
      return false;
    }

    const facilityValue = getVenueDisplay();
    const studentIdentity = isStudentUser
      ? resolveStudentBookingIdentity(effectiveStudentUser, requestingOrg, liveOrgDirectory)
      : null;
    if (studentIdentity && !studentIdentity.ok) {
      toast.error(studentIdentity.error);
      return false;
    }

    const explicitDeptOrCustom =
      (requestingDept === 'Others' || requestingDept === 'External Organization')
        ? customOrganization
        : requestingDept;
    const finalOrganization = isStudentUser && studentIdentity?.ok
      ? (studentIdentity.requestingOrg || initialDept)
      : (requestingOrg && requestingOrg !== 'none' && (!explicitDeptOrCustom || explicitDeptOrCustom === (currentUser.department || ''))
          ? requestingOrg
          : explicitDeptOrCustom);
    const submitAdviserName = isStudentUser && studentIdentity?.ok
      ? (studentIdentity.adviserName || '')
      : adviserName;
    const submitAdviserEmail = isStudentUser && studentIdentity?.ok
      ? (studentIdentity.adviserEmail || '')
      : adviserEmail;
    
    // Generate dynamic approval workflow based on request data
    const workflowChain = workflowEngine.generateApprovalChain({
      requestingDepartment: finalOrganization,
      activityType: isGuestUser ? 'guest' : (activityType === 'university' ? 'university' : 'student'),
      facility: facilityValue,
      expectedAttendees: parseInt(expectedNumber) || undefined,
      suspendClasses: formVariant === 'internal-academic' ? suspendClasses : false,
      isGuest: isGuestUser,
      isFundraising: !isGuestUser && activityType === 'student' && isFundraising,
      isJointSponsored: !isGuestUser && isJointSponsored,
      formVariant,
      includeOrganizationAdviser: isStudentUser && studentIdentity?.ok
        ? studentIdentity.includeOrganizationAdviser
        : undefined,
    });
    
    // Convert workflow chain to Prisma format using shared stage-gating rules
    const approvalStages = workflowChain.map((stage, index) => ({
      stageOrder: index + 1,
      stageName: stage.stageName,
      roleType: stage.roleType,
      status: getInitialStageStatus(stage.roleType, workflowChain),
    }));

    const normalizedDateTimes: Record<string, { start: string; end: string }> = {};
    for (const d of selectedDates) {
      const slot = dateTimes[d.toDateString()] || dateTimes[toLocalYmd(d)] || { start: timeStart, end: timeEnd };
      normalizedDateTimes[d.toDateString()] = slot;
      normalizedDateTimes[toLocalYmd(d)] = slot;
    }
    const serializedDates = JSON.stringify(selectedDates.map((d) => toLocalYmd(d)));
    const serializedDateTimes = JSON.stringify(normalizedDateTimes);
    const computedTimeStart = (() => {
      if (!selectedDates[0]) return new Date().toISOString();
      const d = new Date(selectedDates[0].getTime());
      const firstKey = selectedDates[0].toDateString();
      const startStr = dateTimes[firstKey]?.start || timeStart;
      d.setHours(parseInt(startStr.split(':')[0] || '0'), parseInt(startStr.split(':')[1] || '0'), 0, 0);
      return d.toISOString();
    })();
    const computedTimeEnd = (() => {
      if (!selectedDates[0]) return new Date().toISOString();
      const lastDate = selectedDates[selectedDates.length - 1];
      const d = new Date(lastDate.getTime());
      const lastKey = lastDate.toDateString();
      const endStr = dateTimes[lastKey]?.end || timeEnd;
      d.setHours(parseInt(endStr.split(':')[0] || '0'), parseInt(endStr.split(':')[1] || '0'), 0, 0);
      return d.toISOString();
    })();
    const personnelPayload = Object.entries(selectedPersonnel)
      .filter(([, checked]) => checked)
      .map(([role]) => {
        const counts = personnelCounts[role] || { min: 1, max: 1 };
        const min = Math.max(1, counts.min || 1);
        const max = Math.max(min, counts.max || min);
        return { role, min, max };
      });

    try {
      if (editingRequestId) {
        const editRes = await fetchWithAuth('/api/bookings', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('freas_token')}`,
          },
          body: JSON.stringify({
            id: editingRequestId,
            purpose: eventName,
            facilityName: facilityValue,
            timeStart: computedTimeStart,
            timeEnd: computedTimeEnd,
            dates: serializedDates,
            dateTimes: serializedDateTimes,
            expectedAttendees: parseInt(expectedNumber) || 0,
            personnelNeeded: personnelPayload,
            layoutFileUrl,
            layoutDescription,
          }),
        });
        if (!editRes.ok) {
          const errBody = await editRes.json().catch(() => ({}));
          toast.error(`Update failed: ${errBody.error || editRes.statusText}`);
          return false;
        }
        toast.success('Request updated successfully!', {
          description: 'Your changes were saved and pending approval stages were refreshed.',
        });
        navigate('/tracking');
        return true;
      }

      const response = await fetchWithAuth('/api/bookings', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('freas_token')}`
        },
        body: JSON.stringify({
          purpose: eventName,
          activityType: activityType === 'others' ? customActivityType.trim() : (activityType || (isGuestUser ? 'guest' : 'student')),
          requestingOrg: finalOrganization,
          expectedAttendees: parseInt(expectedNumber) || 0,
          suspendClasses: suspendClasses,
          timeStart: computedTimeStart,
          timeEnd: computedTimeEnd,
          dateTimes: serializedDateTimes,
          dates: serializedDates,
          facilityName: facilityValue,
          userEmail: currentUser.email,
          workflowStages: approvalStages,
          personnelNeeded: personnelPayload,
          equipmentRequests: (() => {
            const reqs: Record<string, number> = {};
            const getInventoryName = (id: string, fallback: string) => {
              const cat = resolveResourceRecord(id, catalogResources) || resolveResourceRecord(fallback, catalogResources);
              return cat?.name || fallback;
            };
            physicalResources.forEach((r) => {
              if (selectedResources[r.id]) {
                reqs[getInventoryName(r.id, r.label)] = parseInt(resourceQuantities[r.id] || '1', 10) || 1;
              }
            });
            quantityResources.forEach((r) => {
              if (selectedResources[r.id]) {
                reqs[getInventoryName(r.id, r.label)] = parseInt(resourceQuantities[r.id] || '1', 10) || 1;
              }
            });
            ictResources.forEach((r) => {
              if (selectedICT[r.id]) {
                reqs[getInventoryName(r.id, r.label)] = parseInt(ictQuantities[r.id] || '1', 10) || 1;
              }
            });
            ictQuantityResources.forEach((r) => {
              if (selectedICT[r.id]) {
                reqs[getInventoryName(r.id, r.label)] = parseInt(ictQuantities[r.id] || '1', 10) || 1;
              }
            });
            Object.entries(selectedResources).forEach(([k, checked]) => {
              if (!checked || !k.startsWith('db:')) return;
              const matched = catalogResources.find((c) => `db:${c.id}` === k);
              const reqKey = matched?.name || k;
              reqs[reqKey] = parseInt(resourceQuantities[k] || '1', 10) || 1;
            });
            Object.entries(selectedICT).forEach(([k, checked]) => {
              if (!checked || !k.startsWith('db:')) return;
              const matched = catalogResources.find((c) => `db:${c.id}` === k);
              const reqKey = matched?.name || k;
              reqs[reqKey] = parseInt(ictQuantities[k] || '1', 10) || 1;
            });
            return reqs;
          })(),
          adviserName: submitAdviserName,
          adviserEmail: submitAdviserEmail,
          layoutFileUrl,
          layoutDescription,
          requestedVenueAmenities: Object.entries(selectedVenueAmenities)
            .filter(([, checked]) => checked)
            .map(([name]) => name),
          specialConsideration: specialConsideration.trim() || null,
          isVipException,
          vipAuthority: isVipException ? vipAuthority : null,
          vipOverrideConflict: hasAuthorizedVipOverride,
          vipOverrideReason: hasAuthorizedVipOverride ? effectiveOverrideReason : null,
          agreedToGuidelines,
          isFundraising: !isGuestUser && activityType === 'student' && isFundraising,
          isJointSponsored: !isGuestUser && isJointSponsored,
          outsidePartnerName: !isGuestUser && isJointSponsored ? outsidePartnerName.trim() : null,
          supportingLetterName: supportingLetterName.trim() || null,
          supportingLetterFileName: supportingLetterFileName.trim() || null,
          supportingLetterDataUrl: supportingLetterDataUrl || null,
          formVariant,
          docControlNo: FACILITY_FORM_CONFIGS[formVariant].docControlNo,
        })

      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        console.error('Booking API error:', errBody);
        toast.error(`Submission failed: ${errBody.error || response.statusText}`);
        return false;
      }

      const createdBody = await response.json().catch(() => ({}));
      const displacedCount = Array.isArray(createdBody?.preemptedEvents) ? createdBody.preemptedEvents.length : 0;
      clearRequestDraft(draftKey);
      setDraftRestoredAt(null);
      setDraftNeedsFileReattach(false);

      toast.success('Request submitted successfully!', {
        description: displacedCount > 0
          ? `VIP override applied: ${displacedCount} conflicting approved event(s) were displaced and notified with alternative venues/dates.`
          : isGuestUser
            ? 'Your request will be reviewed. Payment instructions will follow after approval.'
            : `Your request will go through ${approvalStages.length} approval stage(s).`,
        classNames: {
          toast: 'bg-white border-green-200 sm:!min-w-[380px] !p-3 sm:!p-5',
          title: '!text-black !text-sm sm:!text-base',
          description: '!text-black !text-xs sm:!text-sm',
          icon: 'text-green-600'
        }
      });
      return true;
      
    } catch (error) {
      console.error('Submission network error:', error);
      toast.error('Submission failed. Please check your internet connection and try again.');
      return false;
    }
  };

  // 5-day lead time (General Guidelines Rule #2): disable dates within 5 days from today
  // unless an authorized VIP / University President immediate-event exception (1-4 days ahead) is active.
  const getLeadTimeDisabled = (date: Date): boolean => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (isVipException) {
      return date < today;
    }
    const leadTimeDate = new Date(today);
    leadTimeDate.setDate(today.getDate() + 5);
    return date < leadTimeDate;
  };

  return (
    <div className="max-w-6xl mx-auto pb-8 relative">
      {/* Header — full version (not sticky to prevent glitching) */}
      <div className="bg-gray-50/95 backdrop-blur-md -mx-3 px-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 border-b border-gray-200 shadow-sm pt-3 pb-3 sm:pt-4 sm:pb-5 mb-3 sm:mb-6 -mt-3 sm:-mt-6 lg:-mt-8">
        <div className="max-w-5xl mx-auto">
          {/* Title + Guidelines */}
          <div className="flex items-center justify-between gap-2 mb-3 sm:mb-6">
            <PageHeader
              title={editingRequestId ? "Edit Facility Request" : "New Facility Request"}
              subtitle={editingRequestId ? "Update your pending facility reservation request" : "Submit a request to reserve a university facility"}
              subtitleClassName="hidden sm:block"
            />
            <Button onClick={() => setGuidelinesOpen(true)} variant="outline" className="text-[#C41E3A] border-[#C41E3A]/30 hover:bg-rose-50 hover:text-[#A01830] transition-colors rounded-full shadow-sm h-9 w-9 sm:w-auto p-0 sm:px-4 shrink-0" aria-label="View General Guidelines">
              <InfoIcon className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Guidelines</span>
            </Button>
          </div>


          {/* Progress Stepper — uses extracted component, stable height to prevent flicker */}
          <div className="py-1 sm:py-2">
            <StepProgressBar
              steps={STEPS}
              currentStep={currentStep}
              highestReached={highestReached}
              onStepClick={goToStep}
            />
          </div>
        </div>
      </div>

      {/* Mobile Scrolled Compact Bar — docked cleanly edge-to-edge under header (never overlaps form cards) */}
      {isScrolled && (
        <div className="md:hidden sticky -top-3 z-30 h-0 overflow-visible -mx-3">
          <div className="bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-sm px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-5 h-5 rounded-full bg-[#C41E3A] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                {currentStep}
              </span>
              <span className="text-xs font-semibold text-gray-900 truncate">
                {STEPS[currentStep - 1]?.name}
              </span>
              <span className="text-[10px] text-gray-500 shrink-0">({currentStep}/{STEPS.length})</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {STEPS.map((step) => {
                const canClick = currentStep > step.id || step.id <= highestReached + 1;
                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={!canClick || step.id === currentStep}
                    onClick={(e) => { e.stopPropagation(); canClick && goToStep(step.id); }}
                    className={`w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center border transition-colors ${
                      currentStep > step.id ? 'bg-[#C41E3A] text-white border-[#C41E3A]' :
                      currentStep === step.id ? 'bg-[#C41E3A] text-white border-[#C41E3A] ring-2 ring-[#C41E3A]/25' :
                      canClick ? 'bg-white text-gray-600 border-gray-300' :
                      'bg-white text-gray-300 border-gray-200'
                    }`}
                    aria-label={`Go to step ${step.id}: ${step.name}`}
                  >
                    {currentStep > step.id ? <Check className="w-2.5 h-2.5" /> : step.id}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setGuidelinesOpen(true); }}
                className="ml-1 w-6 h-6 rounded-full flex items-center justify-center border border-[#C41E3A]/40 text-[#C41E3A] bg-white hover:bg-rose-50 transition-colors shrink-0"
                title="Guidelines"
                aria-label="Guidelines"
              >
                <InfoIcon className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Floating mini stepper — top-right small box, only when scrolled */}
      {isScrolled && (
        <div 
          className="hidden md:flex fixed top-20 right-6 z-50 items-center gap-1.5 bg-white/95 backdrop-blur-sm border border-gray-200 shadow-md p-1.5 rounded-full hover:shadow-lg transition-shadow"
        >
          {/* separator line between circles */}
          <div className="absolute left-3 right-[100px] top-1/2 -translate-y-1/2 h-[1px] bg-gray-300 z-0" />
          {STEPS.map((step) => (
            <button
              key={step.id}
              title={step.name}
              onClick={(e) => { e.stopPropagation(); currentStep > step.id && setCurrentStep(step.id); }}
              className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center transition-all shadow-sm border relative z-10 ${
                currentStep > step.id ? 'bg-[#C41E3A] text-white border-[#C41E3A] cursor-pointer' :
                currentStep === step.id ? 'bg-[#C41E3A] text-white border-[#C41E3A] ring-2 ring-[#C41E3A]/30' :
                'bg-white text-gray-400 border-gray-300'
              }`}
            >
              {currentStep > step.id ? <Check className="w-3 h-3" /> : step.id}
            </button>
          ))}
          <button
            onClick={(e) => { 
              e.stopPropagation(); 
              const container = document.getElementById('main-scroll-container') || window;
              container.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="ml-1 px-2 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-[#C41E3A] text-xs font-semibold relative z-10 cursor-pointer transition-colors"
            title="Click to expand steps"
          >
            Expand
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setGuidelinesOpen(true); }}
            className="w-6 h-6 rounded-full flex items-center justify-center border border-[#C41E3A]/40 text-[#C41E3A] bg-white hover:bg-rose-50 shadow-sm transition-colors relative z-10"
            title="Guidelines"
          >
            <InfoIcon className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Guidelines Modal */}
      <Dialog open={guidelinesOpen} onOpenChange={handleGuidelinesOpenChange}>
        <DialogContent className="w-[95vw] sm:w-full mx-auto max-w-2xl max-h-[85dvh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-6 pb-4 shrink-0 border-b border-gray-100">
            <DialogTitle className="text-[#C41E3A] text-xl font-serif pr-6">General Guidelines for University Activities</DialogTitle>
            <DialogDescription>
              Please read these important protocols regarding facility reservation.
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto p-6 pt-4 space-y-4 text-sm text-gray-700 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[#C41E3A]/40 hover:[&::-webkit-scrollbar-thumb]:bg-[#C41E3A]/60 [&::-webkit-scrollbar-thumb]:rounded-full">
            <div className="space-y-6">
              {/* Section 1 */}
              <div className="space-y-3">
                <h4 className="font-semibold text-[#C41E3A]">1. Submission & Scheduling Protocols</h4>
                <div className="ml-4 space-y-2">
                  <p><span className="font-medium">Online Filing (Rule 2):</span> Filing of the Activity / Facility Sheet must be done at least five (5) days prior to the start of the activity (30 days recommended as best practice). Exceptions (1–4 days ahead) are restricted to documented VIP / University President executive directives.</p>
                  <p><span className="font-medium">OSA Proposal Prerequisite &amp; Availability Check:</span> Student organization activities require an approved Activity Proposal from OSA prior to facility sheet release. Users must check the system calendar first; minimum 1-hour preparation/reset interval is enforced between separate events at the same venue.</p>
                  <p><span className="font-medium">Examination Ban (Updated Policy):</span> Activities sponsored by student organizations are strictly prohibited five (5) days prior to major examination periods (shortened from 10 days per Academic Council policy).</p>
                  <p><span className="font-medium">Scope Notice:</span> Separate university processes not handled in this system include <em>DSAA Talent Engagements, HR University Vans, AMSCO Equipment, and Off-Campus Activities</em>.</p>
                </div>
              </div>

              {/* Section 2 */}
              <div className="space-y-3">
                <h4 className="font-semibold text-[#C41E3A]">2. Eligibility & Accounts</h4>
                <div className="ml-4 space-y-2">
                  <p><span className="font-medium">Authorized Users:</span> Only registered officers of accredited student organizations or authorized faculty/staff may access the reservation system to file requests.</p>
                  <p><span className="font-medium">Adviser Approval:</span> For student-sponsored activities, the designated Adviser must review and approve the request digitally before it is routed to the GBMO. The Adviser must also be physically present during the entire duration of the actual activity.</p>
                </div>
              </div>

              {/* Section 3 */}
              <div className="space-y-3">
                <h4 className="font-semibold text-[#C41E3A]">3. Event Details & Logistics</h4>
                <div className="ml-4 space-y-2">
                  <p><span className="font-medium">Layout Requirements:</span> If your event requires a specific arrangement (tables, chairs, sound system, plants, etc.), you must describe this in the "Program Details" section.</p>
                  <p><span className="font-medium">External Participants:</span> If inviting participants outside the university (non-UNC), you must check the "External Participants" box. Joint activities with outside groups require a contract/MOA uploaded to the system indicating rental fees and usage terms.</p>
                  <p><span className="font-medium">Fees:</span> Fund-raising activities and external joint sponsorships are subject to facility usage fees. These will be calculated and reflected in the system upon approval.</p>
                </div>
              </div>

              {/* Section 4 */}
              <div className="space-y-3">
                <h4 className="font-semibold text-[#C41E3A]">4. Security & Conduct</h4>
                <div className="ml-4 space-y-2">
                  <p><span className="font-medium">Loitering Policy:</span> For night events, post-class activities, or holiday reservations, participants must remain within the reserved venue. Loitering around other university premises is prohibited for security reasons.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 px-6 border-t border-gray-100 bg-gray-50/70 shrink-0 flex justify-end">
            <Button
              type="button"
              onClick={() => handleGuidelinesOpenChange(false)}
              className="bg-[#C41E3A] hover:bg-[#A01830] text-white"
            >
              I Understand — Continue to Form
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Restored Draft Banner */}
      {draftRestoredAt && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/85 px-4 py-2.5 text-xs text-blue-900">
          <div className="space-y-0.5">
            <p className="font-semibold">
              Unsaved draft restored (last saved {new Date(draftRestoredAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })})
            </p>
            {draftNeedsFileReattach && (
              <p className="text-blue-800">
                Note: Please re-attach your Supporting Event Letter file in Step 1 before submitting.
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDiscardDraft}
            className="h-7 px-2.5 text-xs bg-white border-blue-300 text-blue-800 hover:bg-blue-100"
          >
            Discard Draft
          </Button>
        </div>
      )}

      {/* Step Content */}
      <div className="pt-2 sm:pt-6">
        <Card className="shadow-sm py-0">
          <CardContent className="p-4 sm:p-6 [&:last-child]:pb-5 sm:[&:last-child]:pb-6">
          {/* Step 1: Activity Details */}
          {currentStep === 1 && (
            <Step1ActivityDetails 
              isGuestUser={isGuestUser} currentUser={currentUser} activityType={activityType} setActivityType={(val) => setActivityType(val)}
              customActivityType={customActivityType} setCustomActivityType={setCustomActivityType}
              eventName={eventName} setEventName={setEventName} programDetails={programDetails} setProgramDetails={setProgramDetails}
              dates={dates} setDates={setDates} selectedDates={selectedDates} handleDateSelect={handleDateSelect} removeDate={removeDate}
              isDateDisabled={getLeadTimeDisabled}
              timeStart={timeStart} setTimeStart={setTimeStart} timeEnd={timeEnd} setTimeEnd={setTimeEnd}
              dateTimes={dateTimes} updateDateTime={updateDateTime} copyFirstTimeToAll={copyFirstTimeToAll}
              suspendClasses={suspendClasses} setSuspendClasses={setSuspendClasses} offsetDetails={offsetDetails} setOffsetDetails={setOffsetDetails}
              hasExternalGuests={hasExternalGuests} setHasExternalGuests={setHasExternalGuests} invitedPersons={invitedPersons}
              addInvitedPerson={addInvitedPerson} updateInvitedPerson={updateInvitedPerson} removeInvitedPerson={removeInvitedPerson}
              requestingDept={requestingDept} setRequestingDept={setRequestingDept} customOrganization={customOrganization}
              setCustomOrganization={setCustomOrganization} requestingOrg={requestingOrg} setRequestingOrg={setRequestingOrg} participants={participants} setParticipants={setParticipants}
              contactPerson={contactPerson} setContactPerson={setContactPerson} contactPhone={contactPhone} setContactPhone={setContactPhone}
              contactEmail={contactEmail} setContactEmail={setContactEmail}
              adviserName={adviserName} setAdviserName={setAdviserName}
              adviserEmail={adviserEmail} setAdviserEmail={setAdviserEmail}
              isFundraising={isFundraising} setIsFundraising={setIsFundraising}
              isJointSponsored={isJointSponsored} setIsJointSponsored={setIsJointSponsored}
              outsidePartnerName={outsidePartnerName} setOutsidePartnerName={setOutsidePartnerName}
              isVipException={isVipException} setIsVipException={setIsVipException}
              vipAuthority={vipAuthority} setVipAuthority={setVipAuthority}
              specialConsideration={specialConsideration} setSpecialConsideration={setSpecialConsideration}
              supportingLetterName={supportingLetterName} setSupportingLetterName={setSupportingLetterName}
              supportingLetterFileName={supportingLetterFileName} setSupportingLetterFileName={setSupportingLetterFileName}
              supportingLetterDataUrl={supportingLetterDataUrl} setSupportingLetterDataUrl={setSupportingLetterDataUrl}
              formVariant={formVariant} setFormVariant={setFormVariant}
              liveOrgDirectory={liveOrgDirectory}
              effectiveStudentOrgs={liveUserOrgs}
            />
          )}

          {currentStep === 2 && (
            <Step2VenueAttendees
              venueCategory={venueCategory} setVenueCategory={setVenueCategory}
              selectedVenue={selectedVenue} setSelectedVenue={setSelectedVenue}
              selectedCourts={selectedCourts} setSelectedCourts={setSelectedCourts}
              classrooms={classrooms} setClassrooms={setClassrooms}
              lobbyBldg={lobbyBldg} setLobbyBldg={setLobbyBldg}
              frontBldg={frontBldg} setFrontBldg={setFrontBldg}
              expectedNumber={expectedNumber} setExpectedNumber={setExpectedNumber}
              conflict={getConflictForVenue()}
              checkVenueConflict={(v) => getConflictForVenue(v)}
              selectedDates={selectedDates}
              dateTimes={dateTimes}
              timeStart={timeStart}
              timeEnd={timeEnd}
              facilityName={getVenueDisplay()}
              onApplySuggestedDates={handleApplySuggestedDates}
              canVipOverride={canVipOverride}
              isVipException={isVipException}
              vipAuthority={vipAuthority}
              vipOverrideConflict={vipOverrideConflict}
              setVipOverrideConflict={setVipOverrideConflict}
              vipOverrideReason={vipOverrideReason}
              setVipOverrideReason={setVipOverrideReason}
            />
          )}

          {currentStep === 3 && (
            <Step3ResourcesEquipment 
              selectedFacility={getVenueDisplay()}
              selectedResources={selectedResources} handleResourceToggle={handleResourceToggle}
              resourceQuantities={resourceQuantities} setResourceQuantities={setResourceQuantities}
              otherResource={otherResource} setOtherResource={setOtherResource}
              selectedICT={selectedICT} handleICTToggle={handleICTToggle}
              ictQuantities={ictQuantities} setICTQuantities={setICTQuantities}
              otherICT={otherICT} setOtherICT={setOtherICT}
              layoutFileUrl={layoutFileUrl} setLayoutFileUrl={setLayoutFileUrl}
              layoutDescription={layoutDescription} setLayoutDescription={setLayoutDescription}
              availableQuantities={availableQuantities}
              catalogResources={catalogResources}
              resourceFees={Object.fromEntries(
                catalogResources
                  .filter((r) => Number(r.rentalFee) > 0)
                  .flatMap((r) => [
                    [r.name, Number(r.rentalFee)],
                    [`db:${r.id}`, Number(r.rentalFee)],
                  ])
              )}
              currentUserRole={currentUser.role}
              selectedVenueAmenities={selectedVenueAmenities}
              onToggleVenueAmenity={(amenityName) =>
                setSelectedVenueAmenities((prev) => ({
                  ...prev,
                  [amenityName]: !prev[amenityName],
                }))
              }
            />
          )}

          {currentStep === 4 && (
            <Step4PersonnelServices 
              isGuestUser={isGuestUser}
              selectedPersonnel={selectedPersonnel} 
              handlePersonnelToggle={handlePersonnelToggle}
              personnelCounts={personnelCounts}
              setPersonnelCounts={setPersonnelCounts}
            />
          )}

          {currentStep === 5 && (
            <Step5ReviewSubmit 
              isGuestUser={isGuestUser} activityType={activityType} eventName={eventName}
              selectedDates={selectedDates} timeStart={timeStart} timeEnd={timeEnd}
              requestingDept={requestingDept} requestingOrg={requestingOrg} contactPerson={contactPerson} contactPhone={contactPhone}
              adviserName={adviserName} adviserEmail={adviserEmail}
              contactEmail={contactEmail} participants={participants} programDetails={programDetails}
              getVenueDisplay={getVenueDisplay} expectedNumber={expectedNumber}
              selectedResources={selectedResources} resourceQuantities={resourceQuantities}
              otherResource={otherResource} selectedICT={selectedICT} ictQuantities={ictQuantities}
              otherICT={otherICT} selectedVenueAmenities={selectedVenueAmenities} selectedPersonnel={selectedPersonnel}
              personnelCounts={personnelCounts}
              catalogResources={catalogResources}
              specialConsideration={specialConsideration}
              setSpecialConsideration={setSpecialConsideration}
              agreedToGuidelines={agreedToGuidelines} setAgreedToGuidelines={setAgreedToGuidelines}
              formVariant={formVariant}
              isJointSponsored={!isGuestUser && isJointSponsored}
              outsidePartnerName={outsidePartnerName}
            />
          )}
        </CardContent>
      </Card>

      {/* Navigation Buttons */}
      <div className="flex justify-between mt-5 gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={prevStep}
          disabled={currentStep === 1}
          className="h-10 px-4 sm:px-5"
        >
          <ChevronLeft className="w-4 h-4 mr-2" />
          Back
        </Button>

        {currentStep < 5 ? (
          <Button
            type="button"
            onClick={nextStep}
            className="bg-[#C41E3A] hover:bg-[#8B1538] h-10 px-4 sm:px-5"
          >
            Next
            <ChevronRight className="w-4 h-4 ml-2" />
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => setIsConfirmModalOpen(true)}
            className="bg-green-600 hover:bg-green-700 disabled:opacity-50 h-10 px-4 sm:px-5"
            disabled={!agreedToGuidelines}
          >
            <Check className="w-4 h-4 mr-2" />
            {editingRequestId ? "Update Request" : "Submit Request"}
          </Button>
        )}
      </div>

      {/* Submit Confirmation Modal */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] max-w-md w-full p-6 animate-in fade-in zoom-in duration-200">
            <h3 className="text-xl font-bold text-gray-900 mb-2">Confirm Submission</h3>
            <p className="text-sm text-gray-600 mb-6 leading-relaxed">
              Do you really want to submit this facility reservation request? It will be sent to the GBMO and appropriate departments for approval.
            </p>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => setIsConfirmModalOpen(false)}>
                Cancel
              </Button>
              <Button type="button" className="bg-green-600 hover:bg-green-700 text-white" onClick={confirmSubmit}>
                Yes, Submit Request
              </Button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

