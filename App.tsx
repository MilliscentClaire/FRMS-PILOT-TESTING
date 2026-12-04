import { useState, useEffect } from "react";
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { registerUnauthorizedHandler, clearToken, decodeToken, getToken, apiFetch } from "./lib/apiClient";
import { SignIn } from "./components/SignIn";
import { SignUp } from "./components/SignUp";
import { Dashboard } from "./components/Dashboard";
import { StaffDashboard } from "./components/StaffDashboard";
import { RequestForm } from "./components/RequestForm";
import { CalendarView } from "./components/CalendarView";
import { AdminApprovals } from "./components/AdminApprovals";
import { FacultyApprovals } from "./components/FacultyApprovals";
import { Reports } from "./components/Reports";
import { UserManagement } from "./components/UserManagement";
import { canManageUsers } from "./lib/accreditedOrgs";
import { FacilityBlocking } from "./components/FacilityBlocking";
import { FacilityManagement } from "./components/FacilityManagement";
import { EquipmentManagement } from "./components/EquipmentManagement";
import { RequestTracking } from "./components/RequestTracking";
import { AllBookings } from "./components/AllBookings";
import { PaymentManagement } from "./components/PaymentManagement";
import { ExternalServicesCatalog } from "./components/ExternalServicesCatalog";
import { EquipmentDashboard } from "./components/EquipmentDashboard";
import { ResourceCalendar } from "./components/ResourceCalendar";
import { Profile } from "./components/Profile";
import { AdviserDashboard } from "./components/AdviserDashboard";
import { Endorsements } from "./components/Endorsements";
import { Layout } from "./components/Layout";
import { Toaster } from "./components/ui/sonner";
import { toast } from "sonner";
import { ResetPassword } from "./components/ResetPassword";
import type { Notification } from "./components/NotificationCenter";

export type UserRole =
  | "student"
  | "faculty"
  | "staff"
  | "admin"
  | "guest";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  subtype?: string; // admin: 'gbmo'|'vp_administration' | staff: 'venue_coordinator'|'technical'|'janitorial'|'security'|'electrician'|...
  // Specific approver ID for faculty/admin - matches approver IDs in WorkflowEngine
  approverId?: string;
  // Department affiliation for faculty
  department?: string;
  // Organization for guests
  organization?: string;
  // Student/Faculty organizations (JSON string array)
  organizations?: string | null;
  // Phone number (required for guests)
  phone?: string;
  // Optional Student/Faculty ID number
  idNumber?: string;
  // Lifecycle status & super-user flags
  status?: string;
  deactivatedAt?: string | null;
  isSuperUser?: boolean;
  // Account creation timestamp
  createdAt?: string;
  // Temporary Endorsement Delegation metadata
  isEndorsed?: boolean;
  endorsedByName?: string;
  endorsedByEmail?: string;
  endorsedByRole?: string;
  endorsedBySubtype?: string;
  endorsedByDepartment?: string;
  originalRole?: string;
  originalSubtype?: string;
  originalDepartment?: string;
  codeExpiresAt?: string;
}

export interface ApprovalStageData {
  id?: string | number;
  stage: number; // Sequential position in the approval chain (1, 2, 3, ...)
  stageOrder?: number;
  stageName: string; // Display name for the stage
  roleType:
    | "initial-faculty"
    | "venue-coordinator"
    | "final-admin"
    | "safety-officer"
    | "sports-development-office"
    | "vp-admin"
    | "accountant"
    | "client-receipt-submission"
    | "accountant-revalidation"; // Type of approval stage
  approverRole: string; // Specific role (e.g., "Dean of Engineering", "Sports Palace Coordinator")
  approverId: string;
  approverName: string;
  approverEmail: string;
  status: "waiting" | "pending" | "approved" | "rejected" | "expired" | "cancelled";
  reviewedAt?: string;
  approvedAt?: string;
  comments?: string;
  rejectionReason?: string;
}

export interface PaymentRecord {
  amountDue: number;
  amountPaid?: number;
  paymentStatus: "unpaid" | "partial" | "paid";
  paymentMethod?: string;
  paymentDate?: string;
  receiptNumber?: string;
  notes?: string;
}

export interface FacilityRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: UserRole;
  requestingDepartment: string;
  facility: string;
  date: string;
  dates?: string;
  dateTimes?: string;
  timeStart: string;
  timeEnd: string;
  purpose: string;
  expectedAttendees?: number;
  equipmentNeeded?: string[];
  status: "pending" | "approved" | "rejected" | "confirmed" | "completed" | "expired" | "cancelled";
  currentStage: number;
  approvalStages: ApprovalStageData[];
  workflowStages?: ApprovalStageData[];
  submittedAt: string;
  createdAt?: string;
  updatedAt?: string;
  finalizedAt?: string;
  // Guest-specific fields
  isGuest?: boolean;
  contactPhone?: string;
  organization?: string;
  paymentInfo?: PaymentRecord;
}

export type Page =
  | "dashboard"
  | "request"
  | "calendar"
  | "approvals"
  | "reports"
  | "users"
  | "blocking"
  | "tracking"
  | "bookings"
  | "profile"
  | "payments"
  | "equipment"
  | "equipment-dashboard"
  | "facilities";

// Sample notifications data for demonstration
const generateSampleNotifications = (
  userId: string,
): Notification[] => {
  return [
    {
      id: "1",
      type: "approval",
      title: "Request Approved",
      message:
        "Your facility reservation request has been approved by the Dean.",
      requestId: "REQ-2025-001",
      requestName: "Annual Engineering Summit",
      timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
      read: false,
    },
    {
      id: "2",
      type: "approval",
      title: "Request Approved",
      message:
        "Your Social Hall reservation has been fully approved.",
      requestId: "REQ-2025-003",
      requestName: "Student Council Meeting",
      timestamp: new Date(Date.now() - 5 * 60 * 60 * 1000), // 5 hours ago
      read: false,
    },
    {
      id: "3",
      type: "rejection",
      title: "Request Rejected",
      message:
        "Your request was rejected. Reason: Facility already booked for selected dates.",
      requestId: "REQ-2025-002",
      requestName: "Basketball Tournament",
      timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), // 1 day ago
      read: true,
    },
    {
      id: "4",
      type: "pending",
      title: "Pending Approval",
      message:
        "Your request is now pending review by the GBMO Administrator.",
      requestId: "REQ-2025-004",
      requestName: "Workshop on Digital Marketing",
      timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), // 3 days ago
      read: true,
    },
    {
      id: "5",
      type: "payment",
      title: "Payment Required",
      message:
        "Your event has been approved. Please proceed with payment processing.",
      requestId: "REQ-2025-005",
      requestName: "Corporate Training Event",
      timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), // 4 days ago
      read: true,
    },
  ];
};

function App() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<User | null>(
    null,
  );
  const [notifications, setNotifications] = useState<
    Notification[]
  >([]);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showSignUp, setShowSignUp] = useState(false);
  const [authRestored, setAuthRestored] = useState(false);

  // ── JWT: Restore session from token on page refresh ──────────────
  useEffect(() => {
    const token = getToken();
    if (token) {
      const payload = decodeToken(token);
      if (payload) {
        // Restore basic user object from token first (fast)
        const basicUser: User = {
          id: payload.id,
          name: payload.name,
          email: payload.email,
          role: payload.role as UserRole,
          subtype: payload.subtype,
          department: payload.department,
          organizations: payload.organizations ?? null,
          idNumber: payload.idNumber || undefined,
          status: payload.status || undefined,
          isSuperUser: Boolean(payload.isSuperUser),
          createdAt: payload.createdAt || undefined,
          isEndorsed: payload.isEndorsed,
          endorsedByName: payload.endorsedByName,
          endorsedByEmail: payload.endorsedByEmail,
          endorsedByRole: payload.endorsedByRole,
          endorsedBySubtype: payload.endorsedBySubtype,
          endorsedByDepartment: payload.endorsedByDepartment,
          originalRole: payload.originalRole,
          originalSubtype: payload.originalSubtype,
          originalDepartment: payload.originalDepartment,
          codeExpiresAt: payload.codeExpiresAt,
        };
        setCurrentUser(basicUser);
        // Only overwrite role/subtype/department from DB if NOT an endorsed temporary session
        if (!payload.isEndorsed) {
          apiFetch('/api/users', { params: { email: payload.email } })
            .then(res => res.ok ? res.json() : null)
            .then(data => {
              if (data) {
                setCurrentUser(prev => prev ? {
                  ...prev,
                  department: data.department || prev.department,
                  phone: data.phone,
                  idNumber: data.idNumber ?? prev.idNumber,
                  organization: data.organization ?? prev.organization,
                  organizations:
                    data.organizations !== undefined
                      ? data.organizations
                      : prev.organizations,
                  subtype: data.subtype || prev.subtype,
                  status: data.status || prev.status,
                  isSuperUser:
                    data.isSuperUser !== undefined
                      ? Boolean(data.isSuperUser)
                      : prev.isSuperUser,
                  createdAt: data.createdAt || prev.createdAt,
                } : prev);
              }
            })
            .catch(() => {}); // Silently ignore if profile fetch fails
        }
      }
    }
    setAuthRestored(true);
  }, []);

  // ── JWT: Register auto-logout on any 401 response ────────────────
  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setCurrentUser(null);
      navigate('/calendar');
      setNotifications([]);
    });
  }, [navigate]);
  // ─────────────────────────────────────────────────────────────────

  // Load notifications from API on mount and periodically
  const fetchNotifications = async () => {
    if (!currentUser) return;
    try {
      const res = await apiFetch('/api/notifications', {
        params: { userEmail: currentUser.email }
      });
      if (res.ok) {
        const data = await res.json();
        const mapped = data.map((n: any) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          message: n.message,
          requestId: n.reservationId,
          requestName: 'Reservation Update',
          timestamp: new Date(n.createdAt),
          read: n.read,
        }));
        setNotifications((prev) => {
          if (
            prev.length === mapped.length &&
            prev.every(
              (item, idx) =>
                item.id === mapped[idx]?.id && item.read === mapped[idx]?.read,
            )
          ) {
            return prev;
          }
          return mapped;
        });
      }
    } catch (e) {
      console.error('Failed to fetch notifications', e);
    }
  };

  useEffect(() => {
    fetchNotifications();
    
    // Poll every 10 seconds for new notifications
    const interval = setInterval(fetchNotifications, 10000);
    return () => clearInterval(interval);
  }, [currentUser]);

  const handleLogin = (user: User) => {
    setCurrentUser(user);
    if (user.isEndorsed) {
      // Endorsed temporary approvers go straight to their Temporary Approval Dashboard!
      navigate('/approvals');
    } else if (user.department === 'Unassigned') {
      navigate('/profile');
      toast.info("Please complete your profile to continue.", {
        description: "Set your Department and ID Number."
      });
    } else {
      // Primary landing view is the Calendar Dashboard
      navigate('/calendar');
    }
  };

  const handleLogout = () => {
    clearToken(); // ── JWT: Remove token from localStorage on logout
    setCurrentUser(null);
    navigate('/calendar');
    setNotifications([]);
  };

  const handleMarkNotificationAsRead = async (notificationId: string) => {
    // Optimistic UI update
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
    );
    try {
      await apiFetch('/api/notifications', {
        method: 'PATCH',
        body: { id: notificationId }
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleMarkAllNotificationsAsRead = async () => {
    if (!currentUser) return;
    // Optimistic update
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await apiFetch('/api/notifications', {
        method: 'PATCH',
        body: { markAll: true, userEmail: currentUser.email }
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleClearAllNotifications = async () => {
    if (!currentUser) return;
    setNotifications([]);
    try {
      await apiFetch('/api/notifications', {
        method: 'DELETE',
        body: { userEmail: currentUser.email }
      });
    } catch (e) {
      console.error(e);
    }
  };

  // Don't render anything until we've tried to restore auth from token
  if (!authRestored) return null;

  if (!currentUser) {
    if (showSignUp) {
      return (
        <>
          <SignUp 
            onSignUpComplete={() => setShowSignUp(false)} 
            onNavigateToLogin={() => setShowSignUp(false)} 
          />
          <Toaster />
        </>
      );
    }

    return (
      <>
        <SignIn 
          onLogin={handleLogin} 
          onShowResetPassword={() => setShowResetPassword(true)} 
          onShowSignUp={() => setShowSignUp(true)}
        />
        {showResetPassword && <ResetPassword onResetComplete={() => setShowResetPassword(false)} />}
        <Toaster />
      </>
    );
  }

  return (
    <>
      <Layout
        currentUser={currentUser}
        onLogout={handleLogout}
        notifications={notifications}
        onMarkNotificationAsRead={handleMarkNotificationAsRead}
        onMarkAllNotificationsAsRead={handleMarkAllNotificationsAsRead}
        onClearAllNotifications={handleClearAllNotifications}
      >
        <Routes>
          <Route path="/" element={<Navigate to={currentUser.isEndorsed ? "/approvals" : "/calendar"} replace />} />
          <Route path="/dashboard" element={
            currentUser.isEndorsed
              ? <Navigate to="/approvals" replace />
              : currentUser.role?.toLowerCase() === 'staff'
                ? <StaffDashboard currentUser={currentUser} />
                : <Dashboard currentUser={currentUser} onNavigate={(p) => navigate(`/${p}`)} />
          } />
          <Route path="/request" element={
            // Endorsed delegates & accounting staff cannot submit new requests
            currentUser.isEndorsed
              ? <Navigate to="/approvals" replace />
              : ['accountant', 'accounting_staff'].includes(currentUser.subtype || '')
                ? <Navigate to="/dashboard" replace />
                : <RequestForm currentUser={currentUser} />
          } />
          <Route path="/calendar" element={<CalendarView currentUser={currentUser} />} />
          <Route path="/approvals" element={
            // Admin roles → AdminApprovals
            currentUser.role === 'admin' ? (
              <AdminApprovals currentUser={currentUser} />
            // CFO / Accountant / Accounting Staff (Guest payment stage) → AdminApprovals
            ) : (currentUser.role === 'staff' && ['accountant', 'accounting_staff'].includes(currentUser.subtype || '')) ? (
              <AdminApprovals currentUser={currentUser} />
            // Safety Officer, Venue Coordinator, ICT / Lab / Mechanical Roles, Sports Development Office, Faculty, or Endorsed Representative → FacultyApprovals
            ) : (currentUser.isEndorsed ||
                currentUser.role === 'faculty' ||
                (currentUser.role === 'staff' && ['safety_officer', 'venue_coordinator', 'ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian', 'mechanical_engineer', 'sports_development_office'].includes(currentUser.subtype || ''))) ? (
              <FacultyApprovals currentUser={currentUser} />
            ) : <Navigate to="/dashboard" replace />
          } />
          <Route path="/endorsements" element={
            (!currentUser.isEndorsed && (
              currentUser.role === 'faculty' ||
              currentUser.role === 'admin' ||
              (currentUser.role === 'staff' && ['ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian', 'mechanical_engineer', 'safety_officer', 'venue_coordinator', 'accountant', 'accounting_staff', 'sports_development_office'].includes(currentUser.subtype || ''))
            ))
              ? <Endorsements currentUser={currentUser} />
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />
          <Route path="/reports" element={
            !currentUser.isEndorsed && currentUser.role === 'admin'
              ? <Reports currentUser={currentUser} />
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />
          <Route path="/users" element={
            !currentUser.isEndorsed && canManageUsers(currentUser)
              ? <UserManagement currentUser={currentUser} />
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />
          <Route path="/facilities" element={
            !currentUser.isEndorsed && (
              (currentUser.role === 'admin' && ['gbmo', 'global_admin', ''].includes(currentUser.subtype || '')) ||
              (currentUser.role === 'staff' && currentUser.subtype === 'property_office')
            )
              ? <FacilityManagement currentUser={currentUser} />
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />
          <Route path="/services-fees" element={
            !currentUser.isEndorsed && (
              currentUser.role === 'guest' ||
              (currentUser.role === 'admin' && ['gbmo', 'global_admin', ''].includes(currentUser.subtype || '')) ||
              (currentUser.role === 'staff' && ['accountant', 'accounting_staff', 'property_office'].includes(currentUser.subtype || ''))
            )
              ? <ExternalServicesCatalog currentUser={currentUser} />
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />
          <Route path="/blocking" element={
            !currentUser.isEndorsed && currentUser.role === 'admin'
              ? <FacilityBlocking currentUser={currentUser} />
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />
          <Route path="/tracking" element={
            currentUser.isEndorsed
              ? <Navigate to="/approvals" replace />
              : <RequestTracking currentUser={currentUser} />
          } />
          <Route path="/bookings" element={
            !currentUser.isEndorsed && currentUser.role === 'admin'
              ? <AllBookings currentUser={currentUser} />
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />
          <Route path="/payments" element={
            // SRS: Guest submits proof; Accountant verifies; GBMO / Global Admin oversees
            !currentUser.isEndorsed && (
              currentUser.role === 'guest' ||
              (currentUser.role === 'admin' && ['gbmo', 'global_admin', ''].includes(currentUser.subtype || '')) ||
              (currentUser.role === 'staff' && ['accountant', 'accounting_staff'].includes(currentUser.subtype || '')) ||
              currentUser.role === 'student' ||
              currentUser.role === 'faculty'
            )
              ? <PaymentManagement currentUser={currentUser} />
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />
          <Route path="/profile" element={
            currentUser.isEndorsed
              ? <Navigate to="/approvals" replace />
              : <Profile currentUser={currentUser} />
          } />
          <Route path="/equipment" element={
            !currentUser.isEndorsed && (
              currentUser.role === 'admin' ||
              (currentUser.role === 'staff' && ['technical', 'ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian', 'property_office'].includes(currentUser.subtype || ''))
            )
              ? (
                <EquipmentManagement
                  currentUser={currentUser}
                  categoryFilter={
                    currentUser.role === 'staff' && currentUser.subtype === 'technical' ? 'technical'
                    : undefined // ict_head filtering handled inside component
                  }
                />
              )
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />

          <Route path="/resource-calendar" element={
            !currentUser.isEndorsed && (
              currentUser.role === 'admin' ||
              (currentUser.role === 'staff' && ['technical', 'ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian', 'gbmo', 'property_office'].includes(currentUser.subtype || ''))
            )
              ? <ResourceCalendar currentUser={currentUser} />
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />
          <Route path="/adviser-queue" element={
            !currentUser.isEndorsed && currentUser.role === 'faculty' && currentUser.subtype === 'advisor'
              ? <AdviserDashboard currentUser={currentUser} />
              : <Navigate to={currentUser.isEndorsed ? "/approvals" : "/dashboard"} replace />
          } />
          <Route path="*" element={<Navigate to={currentUser.isEndorsed ? "/approvals" : "/calendar"} replace />} />
        </Routes>
      </Layout>
      <Toaster />
    </>
  );
}

export default App;