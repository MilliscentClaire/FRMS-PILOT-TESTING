import { getRoleLabel } from "../lib/roleLabels";
import { canManageUsers } from "../lib/accreditedOrgs";
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, Home, FileText, Calendar, CheckSquare, BarChart3, Users, LogOut, Ban, ClipboardList, BookOpen, UserCircle, DollarSign, Package, ChevronLeft, ChevronRight, LayoutDashboard, UserCheck, Building2, KeyRound, ShieldAlert } from 'lucide-react';
import { Button } from './ui/button';
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from './ui/sheet';
import type { User, Page } from '../App';
import logoImage from '../imports/asset/seal.png';
import { NotificationCenter, type Notification } from './NotificationCenter';

interface LayoutProps {
  currentUser: User;
  onLogout: () => void;
  children: React.ReactNode;
  notifications: Notification[];
  onMarkNotificationAsRead: (notificationId: string) => void;
  onMarkAllNotificationsAsRead: () => void;
  onClearAllNotifications: () => void;
}

export function Layout({ 
  currentUser, 
  onLogout, 
  children, 
  notifications,
  onMarkNotificationAsRead,
  onMarkAllNotificationsAsRead,
  onClearAllNotifications
}: LayoutProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  
  const currentPage = location.pathname.replace(/^\/+|\/+$/g, '') || 'calendar';

  // Count unread notifications that require action (for Approvals badge)
  const pendingApprovalCount = notifications.filter(
    n => !n.read && (n.type === 'pending' || n.type === 'submission' || n.type === 'approval')
  ).length;

  // Count unread payment notifications
  const paymentNotificationCount = notifications.filter(
    n => !n.read && (n.type === 'payment' || n.type === 'payment_required' || n.message.toLowerCase().includes('payment') || n.message.toLowerCase().includes('invoice'))
  ).length;

  const isVenueCoordStaff = currentUser.role === 'staff' && currentUser.subtype === 'venue_coordinator';
  const isTechnicalStaff = currentUser.role === 'staff' && currentUser.subtype === 'technical';
  const isAccountant = currentUser.role === 'staff' && currentUser.subtype === 'accountant';
  const isSafetyOfficer = currentUser.role === 'staff' && currentUser.subtype === 'safety_officer';
  const isSupportOnlyStaff = currentUser.role === 'staff' && !['venue_coordinator', 'technical', 'accountant', 'safety_officer', 'sports_development_office', 'ict_head'].includes(currentUser.subtype || '');

  const isGBMO = currentUser.role === 'admin' && currentUser.subtype === 'gbmo';

  const menuItems = [
    { id: 'calendar',            label: 'Calendar Dashboard',    icon: Calendar,       roles: ['student', 'faculty', 'staff', 'admin', 'guest'] },
    { id: 'request',             label: 'New Request',           icon: FileText,       roles: ['student', 'faculty', 'admin', 'guest'] },
    { id: 'tracking',            label: 'My Requests',           icon: ClipboardList,  roles: ['student', 'faculty', 'guest', 'admin', 'staff'] },
    { id: 'dashboard',           label: 'Analytics Overview',    icon: Home,           roles: ['student', 'faculty', 'staff', 'admin', 'guest'] },
    { id: 'approvals',           label: currentUser.isEndorsed ? 'Temporary Approval Dashboard' : 'Approvals', icon: CheckSquare, roles: ['faculty', 'admin', 'staff'] },
    { id: 'endorsements',        label: 'Endorse Approver',      icon: KeyRound,       roles: ['faculty', 'admin', 'staff'] },
    { id: 'bookings',            label: 'All Bookings',          icon: BookOpen,       roles: ['admin'] },
    { id: 'facilities',          label: 'Facility Management',   icon: Building2,      roles: ['admin'] },
    // SRS 3.1.5: GBMO oversees; Accountant verifies payments; guest submits proof. Now also for fundraising students/faculty.
    { id: 'services-fees',       label: 'Services & Applicable Fees', icon: DollarSign, roles: ['guest', 'admin', 'staff'] },
    { id: 'payments',            label: 'Payments',              icon: DollarSign,     roles: ['admin', 'guest', 'staff', 'student', 'faculty'] },
    // SRS 2.1.3: Inventory management — admin only (or technical staff)
    { id: 'equipment',           label: 'Resource Inventory',    icon: Package,        roles: ['admin', 'staff'] },
    { id: 'resource-calendar',   label: 'Resource Tracking',     icon: Calendar,       roles: ['admin', 'staff'] },
    { id: 'blocking',            label: 'Block Dates',           icon: Ban,            roles: ['admin'] },
    { id: 'reports',             label: 'Reports',               icon: BarChart3,      roles: ['admin'] },
    { id: 'users',               label: 'Account Management',    icon: Users,          roles: ['admin', 'faculty', 'staff'] },
    { id: 'adviser-queue',      label: 'Adviser Queue',         icon: UserCheck,      roles: ['faculty'] },
    { id: 'profile',             label: 'Profile',               icon: UserCircle,     roles: ['student', 'faculty', 'staff', 'admin', 'guest'] },
  ];

  const visibleItems = menuItems.filter(item => {
    // ── ENDORSED TEMPORARY APPROVER SESSION ─────────────────────────────
    // When logged in via an Endorsement Code, restrict the user strictly to the Temporary Approval Dashboard!
    if (currentUser.isEndorsed) {
      return ['approvals', 'calendar'].includes(item.id);
    }

    const sub = currentUser.subtype || '';

    if (currentUser.role === 'staff') {
      // ── SAFETY OFFICER (Stage 1 Approver) ──────────────────────────────
      if (sub === 'safety_officer') {
        return ['dashboard', 'calendar', 'approvals', 'endorsements', 'users', 'profile'].includes(item.id);
      }
      // ── VENUE COORDINATOR (Stage 3 Approver) ────────────────────────────
      if (sub === 'venue_coordinator') {
        return ['dashboard', 'request', 'tracking', 'calendar', 'approvals', 'endorsements', 'profile'].includes(item.id);
      }
      // ── SPORTS DEVELOPMENT OFFICE (Sports Palace Approver) ──────────────
      if (sub === 'sports_development_office') {
        return ['dashboard', 'calendar', 'approvals', 'endorsements', 'users', 'profile'].includes(item.id);
      }
      // ── ACCOUNTANT / CFO & ACCOUNTING STAFF ─────────────────────────────
      if (sub === 'accountant' || sub === 'accounting_staff') {
        return ['dashboard', 'services-fees', 'payments', 'calendar', 'approvals', 'endorsements', 'users', 'profile'].includes(item.id);
      }
      // ── PROPERTY OFFICE CUSTODIAN (Encodes facilities & inventory) ──────
      if (sub === 'property_office') {
        return ['dashboard', 'calendar', 'facilities', 'services-fees', 'equipment', 'resource-calendar', 'profile'].includes(item.id);
      }
      // ── TECHNICAL STAFF ─────────────────────────────────────────────────
      if (sub === 'technical') {
        return ['dashboard', 'calendar', 'equipment', 'resource-calendar', 'users', 'profile'].includes(item.id);
      }
      // ── ICT OFFICE (Director, Tech Services Head, Supervisor, Lab Custodian)
      if (['ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian'].includes(sub)) {
        return ['dashboard', 'calendar', 'approvals', 'endorsements', 'equipment', 'resource-calendar', 'users', 'profile'].includes(item.id);
      }
      // ── MECHANICAL ENGINEER (Standby Generator Signatory — Engr. Badiola) ──
      if (sub === 'mechanical_engineer') {
        return ['dashboard', 'calendar', 'approvals', 'endorsements', 'profile'].includes(item.id);
      }
      // ── SUPPORT ONLY (janitorial, security, etc.) ───────────────────────
      if (canManageUsers(currentUser)) return ['dashboard', 'calendar', 'users', 'profile'].includes(item.id);
      return ['dashboard', 'calendar', 'profile'].includes(item.id);
    }

    if (currentUser.role === 'admin') {
      // GBMO and Global Administrator see payments + facility management + services catalog; VP Admin hides internal ops menus
      if (currentUser.subtype === 'gbmo' || currentUser.subtype === 'global_admin') {
        return item.roles.includes('admin');
      }
      // Non-GBMO admins: hide payments and facility management
      return !['payments', 'facilities', 'services-fees'].includes(item.id) && item.roles.includes('admin');
    }

    if (currentUser.role === 'guest') {
      return item.roles.includes('guest');
    }

    // Faculty: adviser subtype gets adviser-queue instead of approvals/endorsements
    if (currentUser.role === 'faculty') {
      if (currentUser.subtype === 'advisor') {
        // Advisors can submit requests + track, calendar, approvals, adviser queue, scoped org users, profile
        return ['dashboard', 'request', 'tracking', 'calendar', 'approvals', 'adviser-queue', 'users', 'profile'].includes(item.id);
      }
      // Other faculty (deans, sac, coordinators) see approvals & endorsements
      if (item.id === 'users') return canManageUsers(currentUser);
      return item.roles.includes(currentUser.role) && item.id !== 'adviser-queue';
    }

    // Student, other roles: use roles array (exclude adviser-queue and endorsements)
    return item.roles.includes(currentUser.role) && !['adviser-queue', 'endorsements'].includes(item.id);
  });

  const NavigationContent = ({ isMobile = false }) => (
    <nav className="space-y-0.5 w-full">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        const collapsed = !isMobile && isSidebarCollapsed;
        
        let badgeCount = 0;
        if (item.id === 'approvals' || item.id === 'adviser-queue') {
          badgeCount = pendingApprovalCount;
        } else if (item.id === 'payments') {
          badgeCount = paymentNotificationCount;
        }
        
        const showBadge = badgeCount > 0;

        return (
          <button
            key={item.id}
            title={collapsed ? item.label : undefined}
            onClick={() => {
              navigate(`/${item.id}`);
              if (isMobile) setMobileNavOpen(false);
            }}
            className={`w-full flex items-center ${collapsed ? 'justify-center px-1' : 'justify-start px-4'} gap-3 py-2.5 rounded-lg transition-all duration-300 ${
              currentPage === item.id
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-gray-300 hover:bg-[#2a2426] hover:text-white'
            }`}
          >
            {/* Icon with dot-badge when collapsed */}
            <span className="relative flex-shrink-0">
              <Icon className="w-5 h-5" />
              {showBadge && collapsed && (
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-400 ring-1 ring-[#1e1b1e]" />
              )}
            </span>
            {(!collapsed) && (
              <span className="font-medium tracking-wide truncate flex-1 text-left">{item.label}</span>
            )}
            {/* Full count badge when sidebar is expanded */}
            {showBadge && !collapsed && (
              <span className="ml-auto flex-shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center leading-none">
                {badgeCount > 9 ? '9+' : badgeCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="fixed inset-0 h-[100dvh] w-full bg-gray-50 flex flex-col overflow-hidden">
      {/* Header */}
      <header className="flex-none bg-[#1e1b1e] border-b border-[#2a2426] z-[60] shadow-lg pt-[env(safe-area-inset-top)]">
        <div className="flex items-center justify-between px-3 py-2.5 sm:px-4 sm:py-3 gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Mobile Menu */}
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="xl:hidden h-9 w-9 text-white hover:bg-neutral-800 shrink-0" aria-label="Open navigation menu">
                  <Menu className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[280px] flex flex-col h-full p-0 overflow-hidden bg-[#1e1b1e] border-r-neutral-800 text-white z-[70] pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
                <SheetDescription className="sr-only">
                  Access the main navigation options for the F.R.M.S.-UNC system
                </SheetDescription>
                <div className="px-4 pb-4 flex flex-col items-center border-b border-[#2a2426]">
                  <img src={logoImage} alt="UNC Logo" className="h-14 w-14 mb-2.5 filter drop-shadow-md" />
                  <h2 className="freas-brand-title text-rose-500 tracking-widest text-lg">F.R.M.S.</h2>
                  <p className="text-[11px] text-gray-400 mt-0.5 uppercase tracking-wider text-center">UNC Facility Reservation System</p>
                  <div className="mt-3 w-full rounded-lg bg-[#2a2426]/80 px-3 py-2 text-center">
                    <p className="text-xs font-semibold text-white truncate">{currentUser.name}</p>
                    <p className="text-[10px] text-rose-400 font-semibold uppercase tracking-wider truncate mt-0.5">
                      {currentUser.isEndorsed ? `Endorsed by ${currentUser.endorsedByName}` : getRoleLabel(currentUser)}
                    </p>
                    {currentUser.approverId && (
                      <p className="text-[10px] text-gray-400 font-mono mt-0.5 truncate">{currentUser.approverId}</p>
                    )}
                  </div>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
                  <NavigationContent isMobile={true} />
                </div>
                <div className="px-4 pt-3 border-t border-[#2a2426]">
                  <Button 
                    onClick={() => {
                      setMobileNavOpen(false);
                      onLogout();
                    }}
                    variant="ghost" 
                    className="w-full justify-start text-red-500 hover:text-red-400 hover:bg-red-950/30 transition-colors"
                  >
                    <LogOut className="w-5 h-5 mr-3" />
                    Logout
                  </Button>
                </div>
              </SheetContent>
            </Sheet>

            {/* Logo and Title */}
            <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
              <img src={logoImage} alt="UNC Logo" className="h-8 w-8 sm:h-10 sm:w-10 filter drop-shadow-sm shrink-0" />
              <div className="min-w-0">
                <h1 className="freas-brand-title text-base sm:text-lg text-white tracking-wider sm:tracking-widest truncate">F.R.M.S.-UNC</h1>
                <p className="text-xs text-gray-400 hidden sm:block uppercase tracking-wider">Facility Reservation Management System</p>
              </div>
            </div>
          </div>

          {/* User Info and Actions */}
          <div className="flex items-center gap-1.5 sm:gap-4 shrink-0">
            <div className="text-gray-300 hover:text-white transition-colors">
              <NotificationCenter
                notifications={notifications}
                onMarkAsRead={onMarkNotificationAsRead}
                onMarkAllAsRead={onMarkAllNotificationsAsRead}
                onClearAll={onClearAllNotifications}
              />
            </div>
            <div className="text-right hidden sm:block border-l border-[#2a2426] pl-4">
              <p className="text-sm font-medium text-white">{currentUser.name}</p>
              <p className="text-xs text-rose-500 font-semibold uppercase tracking-wider">
                {currentUser.isEndorsed ? `Endorsed by ${currentUser.endorsedByName}` : getRoleLabel(currentUser)}
              </p>
              {currentUser.approverId && (
                <p className="text-[10px] text-gray-500 font-mono mt-1">{currentUser.approverId}</p>
              )}
            </div>
            <Button 
              onClick={onLogout}
              variant="ghost"
              className="text-gray-400 hover:text-rose-500 hover:bg-red-950/20 flex items-center gap-2 transition-colors h-9 px-2 sm:px-3 ml-0 sm:ml-2"
            >
              <LogOut className="w-5 h-5" />
              <span className="font-semibold text-sm hidden md:block tracking-wide">LOGOUT</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Sidebar - Desktop */}
        <aside className={`hidden xl:flex flex-col bg-[#1e1b1e] border-r border-[#2a2426] ${isSidebarCollapsed ? 'w-20 px-2' : 'w-[280px] px-5'} py-5 shadow-[4px_0_24px_rgba(0,0,0,0.2)] z-[60] transition-all duration-300 flex-shrink-0 relative`}>
          <button 
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="absolute -right-3 top-1/2 -translate-y-1/2 bg-[#2a2426] text-gray-300 hover:text-white rounded-full p-1 border border-zinc-700 shadow-md z-40 transition-colors"
          >
            {isSidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          
          <div className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden pb-8 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            <div className={`mb-8 pt-2 ${isSidebarCollapsed ? 'items-center' : ''}`}>
              {!isSidebarCollapsed && (
                <p className="text-xs font-semibold text-neutral-500 uppercase tracking-widest mb-4 px-2">Navigation</p>
              )}
              <NavigationContent isMobile={false} />
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main id="main-scroll-container" className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain bg-gray-50 px-3 pt-3 pb-28 sm:px-6 sm:pt-6 sm:pb-12 lg:p-8">
          <div className="max-w-7xl mx-auto">
            {currentUser.isEndorsed && (
              <div className="mb-6 bg-gradient-to-r from-amber-600 via-rose-600 to-purple-700 text-white rounded-xl p-4 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="w-6 h-6 shrink-0 mt-0.5 text-amber-200" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                      Temporary Endorsement Dashboard
                      <span className="text-[11px] bg-white/20 px-2 py-0.5 rounded-full font-mono uppercase">
                        Delegated Authority
                      </span>
                    </h3>
                    <p className="text-xs sm:text-sm text-white/90 mt-0.5">
                      You are logged in as <strong>{currentUser.name}</strong> ({currentUser.email}), temporarily assigned to review and approve requests on behalf of{" "}
                      <strong>{currentUser.endorsedByName}</strong> ({currentUser.endorsedByDepartment || currentUser.endorsedBySubtype || currentUser.endorsedByRole}).
                    </p>
                  </div>
                </div>
                {currentUser.codeExpiresAt && (
                  <div className="text-xs bg-black/25 px-3 py-1.5 rounded-lg shrink-0 font-mono">
                    Expires: {new Date(currentUser.codeExpiresAt).toLocaleString()}
                  </div>
                )}
              </div>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}