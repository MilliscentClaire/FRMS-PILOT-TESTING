import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  canStudentRequestAsDepartment,
  getUserConnectedOrganizations,
  isInstitutionalOrgAccount,
  resolveOrganizationAdviser,
  resolveStudentBookingIdentity,
} from '../lib/accreditedOrgs';
import { resolveSponsorRouting } from '../lib/sponsorRoutingUtils';
import { OSA_ADVISER_FALLBACK } from '../lib/accreditedOrgsData';
import { Step1ActivityDetails } from '../components/request-form/Step1ActivityDetails';
import { workflowEngine } from '../components/WorkflowEngine';
import type { User } from '../App';

afterEach(() => {
  vi.restoreAllMocks();
});

function makeStep1Props(overrides: Partial<React.ComponentProps<typeof Step1ActivityDetails>> = {}) {
  const defaultUser: User = {
    id: 'stu-1',
    name: 'Xyrene Jen Quinto',
    email: 'xyrenejen.quinto@unc.edu.ph',
    role: 'student',
    department: 'College of Engineering and Architecture (CEA)',
    organizations: JSON.stringify([
      'American Concrete Institute Philippines - University of Nueva Caceres Student Chapter',
    ]),
  };
  return {
    isGuestUser: false,
    currentUser: defaultUser,
    activityType: 'student',
    setActivityType: vi.fn(),
    eventName: 'Engineering Seminar',
    setEventName: vi.fn(),
    programDetails: '',
    setProgramDetails: vi.fn(),
    dates: undefined,
    setDates: vi.fn(),
    selectedDates: [],
    handleDateSelect: vi.fn(),
    removeDate: vi.fn(),
    timeStart: '',
    setTimeStart: vi.fn(),
    timeEnd: '',
    setTimeEnd: vi.fn(),
    dateTimes: {},
    updateDateTime: vi.fn(),
    copyFirstTimeToAll: vi.fn(),
    suspendClasses: false,
    setSuspendClasses: vi.fn(),
    offsetDetails: '',
    setOffsetDetails: vi.fn(),
    hasExternalGuests: false,
    setHasExternalGuests: vi.fn(),
    invitedPersons: [],
    addInvitedPerson: vi.fn(),
    updateInvitedPerson: vi.fn(),
    removeInvitedPerson: vi.fn(),
    requestingDept: 'American Concrete Institute Philippines - University of Nueva Caceres Student Chapter',
    setRequestingDept: vi.fn(),
    requestingOrg: 'American Concrete Institute Philippines - University of Nueva Caceres Student Chapter',
    setRequestingOrg: vi.fn(),
    customOrganization: '',
    setCustomOrganization: vi.fn(),
    participants: '',
    setParticipants: vi.fn(),
    contactPerson: '',
    setContactPerson: vi.fn(),
    contactPhone: '',
    setContactPhone: vi.fn(),
    contactEmail: '',
    setContactEmail: vi.fn(),
    adviserName: 'Samuel E. Bulalacao',
    setAdviserName: vi.fn(),
    adviserEmail: 'samuel.bulalacao@gmail.com',
    setAdviserEmail: vi.fn(),
    ...overrides,
  };
}

describe('Student Organization & Locked Directory Adviser Binding', () => {
  it('resolves Xyrene Jen Quinto connected org and official adviser even without organizations JSON', () => {
    const orgs = getUserConnectedOrganizations({
      email: 'xyrenejen.quinto@unc.edu.ph',
      department: 'College of Engineering and Architecture (CEA)',
      organizations: null,
    });
    expect(orgs).toHaveLength(1);
    expect(orgs[0].name).toBe(
      'American Concrete Institute Philippines - University of Nueva Caceres Student Chapter',
    );
    expect(orgs[0].adviserName).toBe('Samuel E. Bulalacao');
    expect(orgs[0].adviserEmail).toBe('samuel.bulalacao@gmail.com');
    expect(orgs[0].isOsaFallback).toBe(false);
  });

  it('assigns real directory advisers to councils/publication and falls back to OSA Director only when Excel adviser cell is blank', () => {
    const usg = resolveOrganizationAdviser('University Student Government (USG)');
    expect(usg).not.toBeNull();
    expect(usg!.adviserName).toBe('Earl Dwight Serrado');
    expect(usg!.adviserListed).toBe(true);
    expect(usg!.isOsaFallback).toBe(false);
    expect(usg!.department).toBe('Student Government & Councils');

    const fsofs = resolveOrganizationAdviser('FSOFS');
    expect(fsofs).not.toBeNull();
    expect(fsofs!.adviserName).toBe('Kenjie E. Jimenea');
    expect(fsofs!.adviserListed).toBe(true);
    expect(fsofs!.department).toBe('Student Government & Councils');

    const democrat = resolveOrganizationAdviser('The Democrat');
    expect(democrat).not.toBeNull();
    expect(democrat!.adviserName).toBe('Daisy Castañeda-Senosin');
    expect(democrat!.adviserEmail).toBe('daisy.castaneda-senosin@unc.edu.ph');
    expect(democrat!.adviserListed).toBe(true);
    expect(democrat!.isOsaFallback).toBe(false);
    expect(democrat!.department).toBe('School Publication');

    // CIS College Council has a blank Adviser cell in the Excel directory -> falls back to OSA Director
    const cis = resolveOrganizationAdviser('Computer and Information Sciences College Council');
    expect(cis).not.toBeNull();
    expect(cis!.adviserName).toBe(OSA_ADVISER_FALLBACK.name);
    expect(cis!.adviserEmail).toBe(OSA_ADVISER_FALLBACK.email);
    expect(cis!.adviserListed).toBe(false);
    expect(cis!.isOsaFallback).toBe(true);
  });

  it('resolveStudentBookingIdentity locks org adviser, supports own department, and rejects foreign orgs/depts', () => {
    const xyrene = {
      role: 'student',
      email: 'xyrenejen.quinto@unc.edu.ph',
      department: 'College of Engineering and Architecture (CEA)',
      organizations: JSON.stringify([
        'American Concrete Institute Philippines - University of Nueva Caceres Student Chapter',
      ]),
    };

    const orgMode = resolveStudentBookingIdentity(
      xyrene,
      'American Concrete Institute Philippines - University of Nueva Caceres Student Chapter',
    );
    expect(orgMode.ok).toBe(true);
    if (orgMode.ok) {
      expect(orgMode.mode).toBe('organization');
      expect(orgMode.adviserName).toBe('Samuel E. Bulalacao');
      expect(orgMode.adviserEmail).toBe('samuel.bulalacao@gmail.com');
      expect(orgMode.includeOrganizationAdviser).toBe(true);
    }

    const deptMode = resolveStudentBookingIdentity(xyrene, 'none');
    expect(deptMode.ok).toBe(true);
    if (deptMode.ok) {
      expect(deptMode.mode).toBe('department');
      expect(deptMode.requestingOrg).toBe('College of Engineering and Architecture (CEA)');
      expect(deptMode.adviserName).toBeNull();
      expect(deptMode.adviserEmail).toBeNull();
      expect(deptMode.includeOrganizationAdviser).toBe(false);
    }

    const foreignOrg = resolveStudentBookingIdentity(xyrene, 'Black Box Society');
    expect(foreignOrg.ok).toBe(false);

    const foreignDept = resolveStudentBookingIdentity(xyrene, 'School of Law');
    expect(foreignDept.ok).toBe(false);
  });

  it('renders locked read-only adviser for org president and hides searchable adviser & other-dept picker', () => {
    const props = makeStep1Props();
    const { container } = render(<Step1ActivityDetails {...props} />);

    expect(screen.getByText('Organization Leader / Officer')).toBeInTheDocument();
    expect(screen.getByText('Student of My Department')).toBeInTheDocument();
    expect(screen.getByText('Samuel E. Bulalacao')).toBeInTheDocument();
    expect(screen.getByText(/Locked from OSA 2026–2027 Directory/i)).toBeInTheDocument();

    // No searchable adviser input or university-wide org/department override for students
    expect(container.querySelector('#adviserSearch')).toBeNull();
    expect(container.querySelector('#other-dept')).toBeNull();
    expect(
      screen.queryByText(/Requesting on behalf of a different department \/ organization\?/i),
    ).toBeNull();

    // Clicking "Student of My Department" clears adviser and locks to student's department
    fireEvent.click(screen.getByText('Student of My Department'));
    expect(props.setRequestingOrg).toHaveBeenCalledWith('none');
    expect(props.setRequestingDept).toHaveBeenCalledWith('College of Engineering and Architecture (CEA)');
    expect(props.setAdviserName).toHaveBeenCalledWith('');
    expect(props.setAdviserEmail).toHaveBeenCalledWith('');
  });

  it('renders departmental-only routing card for a student without organizations and keeps other-dept checkbox for faculty', () => {
    const studentProps = makeStep1Props({
      currentUser: {
        id: 'stu-2',
        name: 'Juan Dela Cruz',
        email: 'student@unc.edu.ph',
        role: 'student',
        department: 'School of Computer and Information Sciences (SCIS)',
        organizations: null,
      },
      requestingOrg: 'none',
      requestingDept: 'School of Computer and Information Sciences (SCIS)',
      adviserName: '',
      adviserEmail: '',
    });

    const { container, unmount } = render(<Step1ActivityDetails {...studentProps} />);
    expect(
      screen.getByText(/Departmental Student Request — Routed to Your College Dean \/ Department Head/i),
    ).toBeInTheDocument();
    expect(container.querySelector('#adviserSearch')).toBeNull();
    expect(container.querySelector('#other-dept')).toBeNull();
    unmount();

    const facultyProps = makeStep1Props({
      currentUser: {
        id: 'fac-1',
        name: 'Dr. Roberto Cruz',
        email: 'dean.cs@unc.edu.ph',
        role: 'faculty',
        subtype: 'dean',
        department: 'School of Computer and Information Sciences (SCIS)',
      },
      activityType: 'university',
      requestingOrg: '',
      requestingDept: 'School of Computer and Information Sciences (SCIS)',
    });
    render(<Step1ActivityDetails {...facultyProps} />);
    expect(
      screen.getByText(/Requesting on behalf of a different department \/ organization\?/i),
    ).toBeInTheDocument();
  });

  it('WorkflowEngine omits organization-adviser stage only when includeOrganizationAdviser is false', () => {
    const deptChain = workflowEngine.generateApprovalChain({
      requestingDepartment: 'College of Engineering and Architecture (CEA)',
      activityType: 'student',
      facility: 'Social Hall',
      includeOrganizationAdviser: false,
    });
    expect(deptChain.some((s) => s.roleType === 'organization-adviser')).toBe(false);
    expect(deptChain.some((s) => s.roleType === 'initial-faculty')).toBe(true);

    const orgChain = workflowEngine.generateApprovalChain({
      requestingDepartment: 'American Concrete Institute Philippines - University of Nueva Caceres Student Chapter',
      activityType: 'student',
      facility: 'Social Hall',
      includeOrganizationAdviser: true,
    });
    expect(orgChain.some((s) => s.roleType === 'organization-adviser')).toBe(true);
    expect(orgChain.some((s) => s.roleType === 'initial-faculty')).toBe(true);
  });

  it('locks institutional (The Democrat, SCIS Council) and OSA-overseen orgs (Alpha Phi Omega) to org-only Requesting As', () => {
    const democratUser: User = {
      id: 'stu-democrat',
      name: 'Earl Lawrence Bacsain',
      email: 'thedemocrat@unc.edu.ph',
      role: 'student',
      department: 'School Publication',
      organizations: JSON.stringify(['The Democrat (Editor-in-Chief)']),
    };
    const democratOrgs = getUserConnectedOrganizations(democratUser);
    expect(democratOrgs).toHaveLength(1);
    expect(democratOrgs[0].name).toBe('The Democrat');
    expect(democratOrgs[0].category).toBe('School Publication');
    expect(democratOrgs[0].department).toBe('School Publication');
    expect(democratOrgs[0].adviserName).toBe('Daisy Castañeda-Senosin');
    expect(democratOrgs[0].presidentTitle).toBe('Editor-in-Chief');
    expect(isInstitutionalOrgAccount(democratOrgs)).toBe(true);
    expect(canStudentRequestAsDepartment(democratUser, democratOrgs)).toBe(false);
    expect(resolveStudentBookingIdentity(democratUser, 'none').ok).toBe(false);
    expect(resolveStudentBookingIdentity(democratUser, 'The Democrat').ok).toBe(true);
    expect(resolveSponsorRouting('The Democrat', 'School Publication').shouldSkipDeanStage).toBe(true);

    const { unmount } = render(
      <Step1ActivityDetails
        {...makeStep1Props({
          currentUser: democratUser,
          requestingOrg: 'The Democrat',
          requestingDept: 'The Democrat',
          adviserName: 'Daisy Castañeda-Senosin',
          adviserEmail: 'daisy.castaneda-senosin@unc.edu.ph',
        })}
      />,
    );
    expect(screen.getByText('Official Student Organization')).toBeInTheDocument();
    expect(screen.getByText('Editor-in-Chief')).toBeInTheDocument();
    expect(screen.getByText('Daisy Castañeda-Senosin')).toBeInTheDocument();
    expect(screen.getByText('Organization Classification')).toBeInTheDocument();
    expect(screen.getByText('School Publication')).toBeInTheDocument();
    expect(screen.queryByText('Student of My Department')).not.toBeInTheDocument();
    expect(
      screen.getByText(/School Publication · Overseen by Office of Student Affairs/i),
    ).toBeInTheDocument();
    unmount();

    const scisCouncilUser: User = {
      id: 'stu-scis-council',
      name: 'Leo Angelo Larre P. Agpoon',
      email: 'cs.council@unc.edu.ph',
      role: 'student',
      department: 'School of Computer and Information Sciences (SCIS)',
      organizations: JSON.stringify([
        'Computer and Information Sciences College Council (President / Chairperson)',
      ]),
    };
    const scisOrgs = getUserConnectedOrganizations(scisCouncilUser);
    expect(scisOrgs[0].name).toBe('Computer and Information Sciences College Council');
    expect(isInstitutionalOrgAccount(scisOrgs)).toBe(true);
    expect(canStudentRequestAsDepartment(scisCouncilUser, scisOrgs)).toBe(false);
    expect(resolveStudentBookingIdentity(scisCouncilUser, 'none').ok).toBe(false);

    const apoUser: User = {
      id: 'stu-apo',
      name: 'Francis Sairt I Dumada-ug',
      email: 'francissairt.dumada-ug@unc.edu.ph',
      role: 'student',
      department: 'Fraternity / Sorority Organization',
      organizations: JSON.stringify(['Alpha Phi Omega (President)']),
    };
    const apoOrgs = getUserConnectedOrganizations(apoUser);
    expect(isInstitutionalOrgAccount(apoOrgs)).toBe(false);
    expect(canStudentRequestAsDepartment(apoUser, apoOrgs)).toBe(false);
    expect(resolveStudentBookingIdentity(apoUser, 'none').ok).toBe(false);
    expect(resolveSponsorRouting('Alpha Phi Omega', 'Fraternity / Sorority Organization').shouldSkipDeanStage).toBe(true);

    render(
      <Step1ActivityDetails
        {...makeStep1Props({
          currentUser: apoUser,
          requestingOrg: 'Alpha Phi Omega',
          requestingDept: 'Alpha Phi Omega',
          adviserName: 'Gloria O. Labuanan',
          adviserEmail: 'gloria.labuanan@unc.edu.ph',
        })}
      />,
    );
    expect(screen.getByText('Student Organization')).toBeInTheDocument();
    expect(screen.queryByText('Student of My Department')).not.toBeInTheDocument();
    expect(screen.getByText('Fraternity / Sorority Organization')).toBeInTheDocument();
    expect(
      screen.getByText(/Fraternity \/ Sorority Organization · Overseen by Office of Student Affairs/i),
    ).toBeInTheDocument();

    const cba = resolveOrganizationAdviser('CBA College Council');
    expect(cba?.department).toBe('School of Business and Accountancy (SBA)');
    expect(cba?.adviserName).toBe('Gil Jose S. Sarte');
  });
});
