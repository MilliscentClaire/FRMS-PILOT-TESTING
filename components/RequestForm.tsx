import { fetchWithAuth } from '../lib/apiClient';
import { useState, useEffect, useRef } from 'react';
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
import { Step1ActivityDetails } from './request-form/Step1ActivityDetails';
import { Step2VenueAttendees } from './request-form/Step2VenueAttendees';
import { Step3ResourcesEquipment } from './request-form/Step3ResourcesEquipment';
import { Step4PersonnelServices } from './request-form/Step4PersonnelServices';
import { Step5ReviewSubmit } from './request-form/Step5ReviewSubmit';
import { StepProgressBar } from './request-form/StepProgressBar';
import { venueCategories, physicalResources, quantityResources, ictResources, ictQuantityResources, personnelServices } from './request-form/constants';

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

export function RequestForm({ currentUser }: RequestFormProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const [highestReached, setHighestReached] = useState(1);
  const isSubmittingRef = useRef(false);
  const isGuestUser = currentUser.role === 'guest';
  const [guidelinesOpen, setGuidelinesOpen] = useState(false);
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
        if (!prev && scrollTop > 250) return true;
        if (prev && scrollTop < 50) return false;
        return prev;
      });
    };

    mainContainer.addEventListener('scroll', handleScroll, { passive: true });
    return () => mainContainer.removeEventListener('scroll', handleScroll);
  }, []);

  // Step 1: Activity Details
  const [activityType, setActivityType] = useState<'student' | 'university' | ''>('');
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

  const initialDept = getMappedDepartment(currentUser.department);
  const [requestingDept, setRequestingDept] = useState(initialDept);
  const [requestingOrg, setRequestingOrg] = useState('');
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

  // Step 4: Personnel Services
  const [selectedPersonnel, setSelectedPersonnel] = useState<{[key: string]: boolean}>({});

  // Additional Back-of-Sheet Fields
  const [adviserName, setAdviserName] = useState('');
  const [adviserEmail, setAdviserEmail] = useState('');
  const [isFundraising, setIsFundraising] = useState(false); // student-sponsored fundraising
  const [layoutFileUrl, setLayoutFileUrl] = useState('');
  const [layoutDescription, setLayoutDescription] = useState('');
  const [agreedToGuidelines, setAgreedToGuidelines] = useState(false);

  // Availability State
  const [availableQuantities, setAvailableQuantities] = useState<Record<string, number>>({});

  // Fetch availability when dates/times change
  useEffect(() => {
    if (selectedDates.length > 0 && timeStart && timeEnd) {
      const start = new Date(selectedDates[0].getTime());
      start.setHours(parseInt(timeStart.split(':')[0] || '0'), parseInt(timeStart.split(':')[1] || '0'));
      
      const end = new Date(selectedDates[selectedDates.length - 1].getTime());
      end.setHours(parseInt(timeEnd.split(':')[0] || '0'), parseInt(timeEnd.split(':')[1] || '0'));

      fetch(`/api/inventory/availability?startDate=${start.toISOString()}&endDate=${end.toISOString()}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('freas_token')}` }
      })
      .then(res => res.json())
      .then(data => {
        if (data.availability) {
          setAvailableQuantities(data.availability);
        }
      })
      .catch(err => console.error("Failed to fetch availability:", err));
    }
  }, [selectedDates, timeStart, timeEnd]);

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
          toast: 'bg-white border-green-200 !min-w-[400px] !p-5',
          title: '!text-black !text-base',
          description: '!text-black !text-sm',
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
    setSelectedResources(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleICTToggle = (id: string) => {
    setSelectedICT(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };


  const handlePersonnelToggle = (value: string) => {
    setSelectedPersonnel(prev => ({
      ...prev,
      [value]: !prev[value]
    }));
  };

  const getVenueDisplay = (): string => {
    if (venueCategory === 'court') {
      return selectedCourts.join(' & ') || 'Covered Court';
    } else if (venueCategory === 'classroom') {
      return classrooms.map(c => `Room ${c.room}, ${c.building}`).join(' | ');
    } else if (venueCategory === 'lobby') {
      return `Lobby - ${lobbyBldg}`;
    } else if (venueCategory === 'grounds') {
      return `Grounds in front of ${frontBldg}`;
    } else {
      return selectedVenue;
    }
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
        if (!requestingDept.trim()) {
          toast.error('Please enter your requesting department or organization');
          return false;
        }
        if (requestingDept === 'Others' && !customOrganization.trim()) {
          toast.error('Please specify your organization');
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
        return true;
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
      setEventName('');
      setSelectedDates([]);
      setDateTimes({});
      setTimeStart('');
      setTimeEnd('');
      setSelectedPersonnel({});
      setSelectedResources({});
      setSelectedICT({});
      setResourceQuantities({});
      setICTQuantities({});
      setVenueCategory('');
      setSelectedVenue('');
      setSelectedCourts([]);
      setClassrooms([{id:'1',building:'',room:''}]);
    }
  };

  const handleSubmit = async (): Promise<boolean> => {
    const facilityValue = getVenueDisplay();
    const finalOrganization = (requestingDept === 'Others' || requestingDept === 'External Organization') ? customOrganization : requestingDept;
    
    // Generate dynamic approval workflow based on request data
    const workflowChain = workflowEngine.generateApprovalChain({
      requestingDepartment: finalOrganization,
      activityType: isGuestUser ? 'guest' : (activityType === 'university' ? 'university' : 'student'),
      facility: facilityValue,
      expectedAttendees: parseInt(expectedNumber) || undefined,
      suspendClasses: suspendClasses,
      isGuest: isGuestUser,
      isFundraising: !isGuestUser && activityType === 'student' && isFundraising,
    });
    
    // Convert workflow chain to Prisma format
    const approvalStages = workflowChain.map((stage, index) => {
      const isFinal = stage.roleType === 'final-admin' || stage.roleType === 'vp-admin';
      return {
        stageOrder: index + 1,
        stageName: stage.stageName,
        roleType: stage.roleType,
        status: isFinal ? 'waiting' : 'pending'
      };
    });

    try {
      const response = await fetchWithAuth('/api/bookings', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('freas_token')}`
        },
        body: JSON.stringify({
          purpose: eventName,
          activityType: activityType || (isGuestUser ? 'guest' : 'student'),
          requestingOrg: finalOrganization,
          expectedAttendees: parseInt(expectedNumber) || 0,
          suspendClasses: suspendClasses,
          timeStart: (() => {
            if (!selectedDates[0]) return new Date().toISOString();
            const d = new Date(selectedDates[0].getTime());
            const firstKey = selectedDates[0].toDateString();
            const startStr = dateTimes[firstKey]?.start || timeStart;
            d.setHours(parseInt(startStr.split(':')[0] || '0'), parseInt(startStr.split(':')[1] || '0'));
            return d.toISOString();
          })(),
          timeEnd: (() => {
            if (!selectedDates[0]) return new Date().toISOString();
            const lastDate = selectedDates[selectedDates.length - 1];
            const d = new Date(lastDate.getTime());
            const lastKey = lastDate.toDateString();
            const endStr = dateTimes[lastKey]?.end || timeEnd;
            d.setHours(parseInt(endStr.split(':')[0] || '0'), parseInt(endStr.split(':')[1] || '0'));
            return d.toISOString();
          })(),
          dateTimes: JSON.stringify(dateTimes),
          dates: JSON.stringify(selectedDates.map(d => d.toISOString())),
          facilityName: facilityValue,
          userEmail: currentUser.email,
          workflowStages: approvalStages,
          personnelNeeded: Object.entries(selectedPersonnel)
            .filter(([, checked]) => checked)
            .map(([value]) => value),
          equipmentRequests: (() => {
            const reqs: Record<string, number> = {};
            // Physical resources: qty comes from resourceQuantities (user-entered)
            physicalResources.forEach(r => {
              if (selectedResources[r.id] && resourceQuantities[r.id]) {
                reqs[r.label] = parseInt(resourceQuantities[r.id]) || 0;
              }
            });
            // Quantity-based resources
            quantityResources.forEach(r => { if (selectedResources[r.id] && resourceQuantities[r.id]) reqs[r.label] = parseInt(resourceQuantities[r.id]) || 0; });
            // ICT single-count (no quantity input, stays at 1)
            ictResources.forEach(r => { if (selectedICT[r.id]) reqs[r.label] = 1; });
            // ICT quantity-based
            ictQuantityResources.forEach(r => { if (selectedICT[r.id] && ictQuantities[r.id]) reqs[r.label] = parseInt(ictQuantities[r.id]) || 0; });
            return reqs;
          })(),
          adviserName,
          adviserEmail,
          layoutFileUrl,
          layoutDescription,
          agreedToGuidelines,
          isFundraising: !isGuestUser && activityType === 'student' && isFundraising,
        })

      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        console.error('Booking API error:', errBody);
        toast.error(`Submission failed: ${errBody.error || response.statusText}`);
        return false;
      }

      toast.success('Request submitted successfully!', {
        description: isGuestUser 
          ? 'Your request will be reviewed. Payment instructions will follow after approval.'
          : `Your request will go through ${approvalStages.length} approval stage(s).`,
        classNames: {
          toast: 'bg-white border-green-200 !min-w-[400px] !p-5',
          title: '!text-black !text-base',
          description: '!text-black !text-sm',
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

  // 3-day lead time: disable dates within next 3 days from today
  const getLeadTimeDisabled = (date: Date): boolean => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const leadTimeDate = new Date(today);
    leadTimeDate.setDate(today.getDate() + 3);
    return date < leadTimeDate;
  };

  return (
    <div className="max-w-6xl mx-auto pb-8 relative">
      {/* Header — full version (not sticky to prevent glitching) */}
      <div className="bg-gray-50/95 backdrop-blur-md -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 border-b border-gray-200 shadow-sm pt-2 pb-2 sm:pt-4 sm:pb-6 mb-4 sm:mb-8 -mt-2 sm:-mt-6 lg:-mt-8">
        <div className="max-w-5xl mx-auto">
          {/* Title + Guidelines */}
          <div className="flex items-center justify-between mb-4 sm:mb-6">
            <div>
              <h2 className="text-xl sm:text-2xl font-serif text-[#1e1b1e]">New Facility Request</h2>
              <p className="text-gray-500 mt-1 text-xs sm:text-sm hidden sm:block">
                Submit a request to reserve a university facility
              </p>
            </div>
            <Button onClick={() => setGuidelinesOpen(true)} variant="outline" className="text-[#C41E3A] border-[#C41E3A]/30 hover:bg-rose-50 hover:text-[#A01830] transition-colors rounded-full shadow-sm pr-3 sm:pr-5">
              <InfoIcon className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Guidelines</span>
            </Button>
          </div>


          {/* Progress Stepper — uses extracted component, stable height to prevent flicker */}
          <div className="py-2">
            <StepProgressBar
              steps={STEPS}
              currentStep={currentStep}
              highestReached={highestReached}
              onStepClick={goToStep}
            />
          </div>
        </div>
      </div>

      {/* Floating mini stepper — top-right small box, only when scrolled */}
      {isScrolled && (
        <div 
          className="fixed top-20 right-4 sm:right-8 z-50 flex items-center gap-1.5 bg-white/95 backdrop-blur-sm border border-gray-200 shadow-md p-1.5 rounded-full hover:shadow-lg transition-shadow"
        >
          {/* separator line between circles */}
          <div className="absolute left-3 right-[88px] sm:right-[100px] top-1/2 -translate-y-1/2 h-[1px] bg-gray-300 z-0" />
          {STEPS.map((step) => (
            <button
              key={step.id}
              title={step.name}
              onClick={(e) => { e.stopPropagation(); currentStep > step.id && setCurrentStep(step.id); }}
              className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full text-[9px] sm:text-[10px] font-bold flex items-center justify-center transition-all shadow-sm border relative z-10 ${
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
            className="ml-1 px-2 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-[#C41E3A] text-[10px] sm:text-xs font-semibold relative z-10 cursor-pointer transition-colors"
            title="Click to expand steps"
          >
            Expand
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setGuidelinesOpen(true); }}
            className="w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center border border-[#C41E3A]/40 text-[#C41E3A] bg-white hover:bg-rose-50 shadow-sm transition-colors relative z-10"
            title="Guidelines"
          >
            <InfoIcon className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Guidelines Modal */}
      <Dialog open={guidelinesOpen} onOpenChange={setGuidelinesOpen}>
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
                  <p><span className="font-medium">Online Filing:</span> All requests must be submitted through the Facility Reservation Portal at least three (3) days prior to the event date. The system will automatically lock dates that do not meet this lead time.</p>
                  <p><span className="font-medium">Availability Check:</span> Users must check the system calendar for venue availability before proceeding. The system prevents double-booking; however, conflicts with major university events will be flagged during review.</p>
                  <p><span className="font-medium">Examination Ban:</span> Activities sponsored by student organizations are strictly prohibited ten (10) days prior to major examination periods. The system will disable booking during these dates.</p>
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
        </DialogContent>
      </Dialog>

      {/* Step Content */}
      <div className="pt-4 sm:pt-8">
        <Card className="shadow-sm">
          <CardContent className="pt-6">
          {/* Step 1: Activity Details */}
          {currentStep === 1 && (
            <Step1ActivityDetails 
              isGuestUser={isGuestUser} currentUser={currentUser} activityType={activityType} setActivityType={setActivityType}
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
            />
          )}

          {currentStep === 4 && (
            <Step4PersonnelServices 
              isGuestUser={isGuestUser}
              selectedPersonnel={selectedPersonnel} 
              handlePersonnelToggle={handlePersonnelToggle} 
            />
          )}

          {currentStep === 5 && (
            <Step5ReviewSubmit 
              isGuestUser={isGuestUser} activityType={activityType} eventName={eventName}
              selectedDates={selectedDates} timeStart={timeStart} timeEnd={timeEnd}
              requestingDept={requestingDept} requestingOrg={requestingOrg} contactPerson={contactPerson} contactPhone={contactPhone}
              contactEmail={contactEmail} participants={participants} programDetails={programDetails}
              getVenueDisplay={getVenueDisplay} expectedNumber={expectedNumber}
              selectedResources={selectedResources} resourceQuantities={resourceQuantities}
              otherResource={otherResource} selectedICT={selectedICT} ictQuantities={ictQuantities}
              otherICT={otherICT} selectedPersonnel={selectedPersonnel}
              agreedToGuidelines={agreedToGuidelines} setAgreedToGuidelines={setAgreedToGuidelines}
            />
          )}
        </CardContent>
      </Card>

      {/* Navigation Buttons */}
      <div className="flex justify-between mt-6">
        <Button
          type="button"
          variant="outline"
          onClick={prevStep}
          disabled={currentStep === 1}
        >
          <ChevronLeft className="w-4 h-4 mr-2" />
          Back
        </Button>

        {currentStep < 5 ? (
          <Button
            type="button"
            onClick={nextStep}
            className="bg-[#C41E3A] hover:bg-[#8B1538]"
          >
            Next
            <ChevronRight className="w-4 h-4 ml-2" />
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => setIsConfirmModalOpen(true)}
            className="bg-green-600 hover:bg-green-700 disabled:opacity-50"
            disabled={!agreedToGuidelines}
          >
            <Check className="w-4 h-4 mr-2" />
            Submit Request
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

