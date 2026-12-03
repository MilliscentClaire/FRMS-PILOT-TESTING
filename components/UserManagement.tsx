import { getRoleLabel } from "../lib/roleLabels";
import { canManageOrgDirectory, getUserManagementScope, ACCREDITED_ORGANIZATIONS } from "../lib/accreditedOrgs";
import { parseOrganizationNames } from "../lib/rosterScopes";
import { generateSuggestedPassword } from "../lib/displayFormatters";
import { isSameDepartment } from "../lib/departmentUtils";
import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
import { OrgDirectoryPanel } from "./OrgDirectoryPanel";
import { SubProfileRosterPanel } from "./SubProfileRosterPanel";
import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  X,
  Search,
  Shield,
  GraduationCap,
  UserCog,
  Briefcase,
  UserCheck,
  Eye,
  EyeOff,
  RefreshCw,
  Copy,
  ChevronRight,
  ChevronDown,
  Check,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  ShieldOff,
  Activity,
  FileText,
  Crown,
  PauseCircle,
  Ban,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { toast } from "sonner";
import type { User } from "../App";

interface DBUser {
  id: string;
  name: string;
  email: string;
  role: string;
  subtype?: string;
  department?: string;
  idNumber?: string | null;
  organizations?: string | null;
  isVerified?: boolean;
  status?: string;
  deactivatedAt?: string | null;
  isSuperUser?: boolean;
  createdAt: string;
  updatedAt?: string;
  _count?: { reservations: number };
}

interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: string | null;
  newValue?: string | null;
  performedBy: string;
  createdAt: string;
  user?: {
    id?: string;
    name?: string;
    email?: string;
    role?: string;
    subtype?: string | null;
    department?: string | null;
  };
}

interface UserManagementProps {
  currentUser: User;
}

const ROLE_OPTIONS = ["student", "faculty", "staff", "admin", "guest"];
const DEPARTMENT_OPTIONS = [
  "School of Computer and Information Sciences (SCIS)",
  "School of Law",
  "School of Social and Natural Sciences (SSNS)",
  "School of Business and Accountancy (SBA)",
  "School of Teacher Education (STED)",
  "School of Nursing and Allied Health Sciences (SNAHS)",
  "College of Criminal Justice Education (CCJE)",
  "College of Engineering and Architecture (CEA)",
  "Elementary",
  "Junior High School",
  "Senior High School",
  "Office of Student Affairs",
  "Grounds & Buildings Management Office",
  "Sports Development Office",
  "Office of the VP for Administration & Auxiliary Services",
  "Safety & Security Office",
  "Accounting Office",
  "Information and Communications Technology Office",
  "ICT Tech Services",
  "Computer Laboratory",
  "External Organization",
  "Unassigned",
  "Others",
];
const COLLEGE_YEAR_LEVELS = [
  { value: "1st_year", label: "1st Year" },
  { value: "2nd_year", label: "2nd Year" },
  { value: "3rd_year", label: "3rd Year" },
  { value: "4th_year", label: "4th Year" },
  { value: "5th_year", label: "5th Year" },
];

const BASIC_ED_LEVELS = [
  { value: "7-10th_grade", label: "7-10th Grade (Junior High)" },
  { value: "11-12th_grade", label: "11-12th Grade (Senior High)" },
];

function isBasicEdDepartment(dept?: string | null): boolean {
  const lower = (dept || "").toLowerCase();
  return (
    lower.includes("elementary") ||
    lower.includes("junior high") ||
    lower.includes("senior high")
  );
}

const SUBTYPE_MAP: Record<string, { label: string; value: string }[]> = {
  admin: [
    { value: "global_admin", label: "Global Administrator (Super-User)" },
    { value: "gbmo", label: "GBMO (General Business & Management Office)" },
    { value: "vp_administration", label: "VP for Administration" },
  ],
  staff: [
    { value: "head_of_staff", label: "Head/Supervisor of Staff" },
    { value: "property_office", label: "Property Office Custodian (Facilities & Assets)" },
    { value: "accountant", label: "Chief Financial Officer" },
    { value: "accounting_staff", label: "Accounting Office Staff (under CFO)" },
    { value: "venue_coordinator", label: "Venue Coordinator" },
    { value: "sports_development_office", label: "Sports Development Office (Sports Palace)" },
    { value: "safety_officer", label: "Safety Officer" },
    { value: "technical", label: "Technical Staff" },
    { value: "ict_head", label: "ICT Director (Decision Maker)" },
    { value: "ict_tech_head", label: "Head of ICT Tech Services (Equipment Handler)" },
    { value: "ict_supervisor", label: "ICT Supervisor (Computer Directory / Network Comm.)" },
    { value: "lab_custodian", label: "Computer Laboratory Custodian" },
    { value: "janitorial", label: "Janitorial Staff" },
    { value: "security", label: "Security Staff" },
    { value: "electrician", label: "Electrician" },
    { value: "sound_operator", label: "Sound Operator" },
    { value: "generator_operator", label: "Generator Operator" },
    { value: "ict_technician", label: "ICT Technician" },
    { value: "operator", label: "General Operator" },
  ],
  student: [
    ...COLLEGE_YEAR_LEVELS,
    { value: "college", label: "College Student" },
    ...BASIC_ED_LEVELS,
  ],
  faculty: [
    { value: "regular", label: "Regular Faculty" },
    { value: "advisor", label: "Student Organization Advisor" },
    { value: "coordinator", label: "Activities Coordinator" },
    { value: "sac", label: "Director of Student Affairs (OSA)" },
    { value: "dean", label: "Dean / Principal" },
  ],
  guest: [{ value: "external_client", label: "External Client" }],
};

// Subordinates managed by their own office head / org adviser (admins/GBMO view only, cannot edit directly)
const UNIT_MANAGED_SUBTYPES = new Set([
  "ict_technician",
  "ict_tech_head",
  "ict_supervisor",
  "lab_custodian",
  "accounting_staff",
]);

function isGlobalAdminActor(actor: User): boolean {
  const sub = (actor.subtype || "").toLowerCase();
  return sub === "global_admin" || Boolean((actor as any).isSuperUser);
}

function canDirectlyEditUser(actor: User, target: DBUser): boolean {
  if (isGlobalAdminActor(actor)) return true;
  if ((actor.role || "").toLowerCase() !== "admin") return true;
  const targetRole = (target.role || "").toLowerCase();
  const targetSub = (target.subtype || "").toLowerCase();
  if (targetRole === "student") return false;
  if (targetRole === "staff" && UNIT_MANAGED_SUBTYPES.has(targetSub)) return false;
  return true;
}

const getRoleIcon = (role: string) => {
  switch (role) {
    case "admin":
      return <Shield className="w-4 h-4" />;
    case "faculty":
      return <GraduationCap className="w-4 h-4" />;
    case "staff":
      return <Briefcase className="w-4 h-4" />;
    case "student":
      return <UserCheck className="w-4 h-4" />;
    default:
      return <UserCog className="w-4 h-4" />;
  }
};

const getRoleBadgeColor = (role: string) => {
  switch (role) {
    case "admin":
      return "bg-purple-100 text-purple-800 border-purple-200";
    case "faculty":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "staff":
      return "bg-orange-100 text-orange-800 border-orange-200";
    case "student":
      return "bg-green-100 text-green-800 border-green-200";
    case "guest":
      return "bg-gray-100 text-gray-700 border-gray-200";
    default:
      return "bg-gray-100 text-gray-700 border-gray-200";
  }
};

const getSubtypeLabel = (role: string, subtype?: string) => {
  if (!subtype) return null;
  const map = SUBTYPE_MAP[role] || [];
  return map.find((s) => s.value === subtype)?.label || subtype;
};

const CATEGORY_BUTTONS = [
  {
    role: "student",
    label: "Students",
    icon: UserCheck,
    color: "bg-green-500 hover:bg-green-600",
    textColor: "text-white",
  },
  {
    role: "faculty",
    label: "Faculty",
    icon: GraduationCap,
    color: "bg-blue-500 hover:bg-blue-600",
    textColor: "text-white",
  },
  {
    role: "staff",
    label: "Staff",
    icon: Briefcase,
    color: "bg-orange-500 hover:bg-orange-600",
    textColor: "text-white",
  },
  {
    role: "admin",
    label: "Admins",
    icon: Shield,
    color: "bg-purple-500 hover:bg-purple-600",
    textColor: "text-white",
  },
  {
    role: "guest",
    label: "Guests",
    icon: UserCog,
    color: "bg-gray-500 hover:bg-gray-600",
    textColor: "text-white",
  },
];

const EMPTY_FORM = {
  name: "",
  email: "",
  role: "student",
  subtype: "",
  department: "",
  organization: "",
  idNumber: "",
  status: "active",
  isSuperUser: false,
  password: "",
};

function parseOrganizations(raw?: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => {
          if (typeof item === "string") return item.trim().toLowerCase();
          if (item && typeof item === "object") {
            return String(item.name || item.organization || item.org || "")
              .trim()
              .toLowerCase();
          }
          return "";
        })
        .filter(Boolean);
    }
  } catch {
    // Fallback to comma-separated or single string
  }
  return trimmed
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function deptMatches(a?: string | null, b?: string | null): boolean {
  if (isSameDepartment(a, b)) return true;
  const la = (a || "").trim().toLowerCase();
  const lb = (b || "").trim().toLowerCase();
  if (!la || !lb) return false;
  return la.includes(lb) || lb.includes(la);
}

export function UserManagement({ currentUser }: UserManagementProps) {
  const scope = useMemo(() => getUserManagementScope(currentUser), [currentUser]);
  const [allUsers, setAllUsers] = useState<DBUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logFilter, setLogFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<string>("accounts");
  const [loading, setLoading] = useState(true);
  const [listFilter, setListFilter] = useState<"all" | "pending" | "inactive">("all");

  // Category modal
  const [categoryModal, setCategoryModal] = useState<string | null>(null);
  const [modalSearch, setModalSearch] = useState("");
  const [modalDeptFilter, setModalDeptFilter] = useState("all");

  // Add / Edit / Delete dialogs
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editUser, setEditUser] = useState<DBUser | null>(null);
  const [formData, setFormData] = useState({ ...EMPTY_FORM });
  const [deleteUser, setDeleteUser] = useState<DBUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [deptPickerOpen, setDeptPickerOpen] = useState(false);
  const [deptPickerSearch, setDeptPickerSearch] = useState("");

  const fetchUsers = async () => {
    try {
      const res = await fetchWithAuth("/api/users");
      if (res.ok) {
        const data = await res.json();
        setAllUsers(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchAuditLogs = async () => {
    setLogsLoading(true);
    try {
      const res = await fetchWithAuth("/api/audit-logs");
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
    if (currentUser.role === "admin" || isGlobalAdminActor(currentUser)) {
      fetchAuditLogs();
    }
  }, []);

  const scopedUsers = useMemo(() => {
    if (scope.mode === "global") return allUsers;
    if (scope.mode === "department_students") {
      const isSac = (currentUser.subtype || "").toLowerCase() === "sac";
      return allUsers.filter((u) => {
        if (u.role !== "student") return false;
        if (isSac) return true;
        return deptMatches(currentUser.department, u.department);
      });
    }
    if (scope.mode === "org_students") {
      const advisorOrgs = parseOrganizations(currentUser.organizations);
      return allUsers.filter((u) => {
        if (u.role !== "student") return false;
        if (advisorOrgs.length > 0) {
          const studentOrgs = parseOrganizations(u.organizations);
          return studentOrgs.some((so) =>
            advisorOrgs.some(
              (ao) => so === ao || so.includes(ao) || ao.includes(so),
            ),
          );
        }
        return deptMatches(currentUser.department, u.department);
      });
    }
    if (scope.mode === "unit_staff") {
      return allUsers.filter(
        (u) =>
          u.role === "staff" &&
          !!u.subtype &&
          scope.allowedSubtypes.includes(u.subtype.toLowerCase()),
      );
    }
    return [];
  }, [allUsers, scope, currentUser.subtype, currentUser.department, currentUser.organizations]);

  const pendingUsers = useMemo(
    () => scopedUsers.filter((u) => u.isVerified === false),
    [scopedUsers],
  );

  const inactiveUsers = useMemo(
    () => scopedUsers.filter((u) => (u.status || "active") !== "active"),
    [scopedUsers],
  );

  const displayedRecentUsers = useMemo(() => {
    const base =
      listFilter === "pending"
        ? pendingUsers
        : listFilter === "inactive"
          ? inactiveUsers
          : scopedUsers;
    return [...base]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, listFilter === "all" ? 12 : 50);
  }, [scopedUsers, pendingUsers, inactiveUsers, listFilter]);

  const countByRole = (role: string) =>
    scopedUsers.filter((u) => u.role === role).length;

  const modalBaseUsers = useMemo(() => {
    if (categoryModal === "pending") return pendingUsers;
    if (categoryModal === "all_scoped") return scopedUsers;
    return scopedUsers.filter((u) => u.role === categoryModal);
  }, [scopedUsers, pendingUsers, categoryModal]);

  // Category modal data
  const categoryUsers = modalBaseUsers
    .filter((u) => {
      const q = modalSearch.toLowerCase();
      return (
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.department || "").toLowerCase().includes(q)
      );
    })
    .filter(
      (u) => modalDeptFilter === "all" || u.department === modalDeptFilter,
    );

  const uniqueDepts = [
    ...new Set(
      modalBaseUsers
        .filter((u) => u.department)
        .map((u) => u.department!),
    ),
  ].sort();

  const isStudentScope =
    scope.mode === "department_students" || scope.mode === "org_students";
  const isUnitStaffScope = scope.mode === "unit_staff";
  const isRoleLocked = isStudentScope || isUnitStaffScope;
  const isSacActor = (currentUser.subtype || "").toLowerCase() === "sac";
  const advisorManagedOrgs = useMemo(
    () =>
      scope.mode === "org_students"
        ? parseOrganizationNames(currentUser.organizations)
        : [],
    [scope.mode, currentUser.organizations],
  );
  const isDeptScopeLocked =
    scope.mode === "org_students" ||
    (scope.mode === "department_students" && !isSacActor) ||
    scope.mode === "unit_staff";

  const availableSubtypes = useMemo(() => {
    const list = SUBTYPE_MAP[formData.role] || [];
    if (isUnitStaffScope && formData.role === "staff") {
      return list.filter((s) => scope.allowedSubtypes.includes(s.value));
    }
    if (formData.role === "student") {
      const baseList = isBasicEdDepartment(formData.department)
        ? BASIC_ED_LEVELS
        : COLLEGE_YEAR_LEVELS;
      const scopedList =
        isStudentScope && scope.allowedSubtypes.length > 0
          ? baseList.filter((s) => scope.allowedSubtypes.includes(s.value))
          : baseList;
      if (
        editUser &&
        formData.subtype &&
        !scopedList.some((s) => s.value === formData.subtype)
      ) {
        const legacyMatch = list.find((s) => s.value === formData.subtype);
        if (legacyMatch) return [...scopedList, legacyMatch];
      }
      return scopedList;
    }
    return list;
  }, [
    formData.role,
    formData.department,
    formData.subtype,
    isUnitStaffScope,
    isStudentScope,
    scope.allowedSubtypes,
    editUser,
  ]);

  // Form handlers
  const openAdd = () => {
    const suggestedPassword = generateSuggestedPassword(6);
    setShowPassword(false);
    if (scope.mode === "org_students") {
      setFormData({
        ...EMPTY_FORM,
        role: "student",
        department: currentUser.department || "",
        organization: advisorManagedOrgs[0] || "",
        password: suggestedPassword,
      });
    } else if (isStudentScope) {
      setFormData({
        ...EMPTY_FORM,
        role: "student",
        department: currentUser.department || "",
        organization: "",
        password: suggestedPassword,
      });
    } else if (isUnitStaffScope) {
      setFormData({
        ...EMPTY_FORM,
        role: "staff",
        department: currentUser.department || "",
        organization: "",
        subtype: scope.allowedSubtypes[0] || "",
        password: suggestedPassword,
      });
    } else {
      setFormData({ ...EMPTY_FORM, password: suggestedPassword });
    }
    setIsAddOpen(true);
  };
  const openEdit = (user: DBUser) => {
    setEditUser(user);
    setShowPassword(false);
    setFormData({
      name: user.name,
      email: user.email,
      role: isStudentScope ? "student" : isUnitStaffScope ? "staff" : user.role,
      subtype: user.subtype || "",
      department: user.department || (isRoleLocked ? currentUser.department || "" : ""),
      organization: parseOrganizationNames(user.organizations)[0] || advisorManagedOrgs[0] || "",
      idNumber: user.idNumber || "",
      status: user.status || "active",
      isSuperUser: Boolean(user.isSuperUser || user.subtype === "global_admin"),
      password: "",
    });
  };

  const handleSave = async () => {
    if (!formData.name || !formData.email || !formData.role) {
      toast.error("Name, email, and role are required");
      return;
    }
    if (isAddOpen && !formData.password) {
      toast.error("Password is required for new users");
      return;
    }
    setSaving(true);
    try {
      const { organization, ...restForm } = formData;
      const scopedPayload: Record<string, unknown> = { ...restForm };
      if (scope.mode === "org_students") {
        const effectiveOrg = organization || advisorManagedOrgs[0] || "";
        if (effectiveOrg) {
          scopedPayload.organizations = JSON.stringify([effectiveOrg]);
        }
        if (!restForm.department && currentUser.department) {
          scopedPayload.department = currentUser.department;
        }
      } else if (isDeptScopeLocked && !restForm.department && currentUser.department) {
        scopedPayload.department = currentUser.department;
      }

      const method = editUser ? "PATCH" : "POST";
      const body = editUser
        ? { id: editUser.id, ...scopedPayload, isVerified: editUser.isVerified, performedBy: currentUser.email }
        : { ...scopedPayload, isVerified: true, sendCredentialsEmail: true, performedBy: currentUser.email }; // Admin creations are auto-verified
      const res = await fetchWithAuth("/api/users", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save user");
        return;
      }
      if (editUser) {
        toast.success(`${data.name} updated`);
      } else if (data.emailDelivery?.sent) {
        toast.success(`${data.name} added — temporary password sent to ${data.email}`);
      } else {
        toast.success(`${data.name} added — temporary password ready (email held by testing safe-mode)`);
      }
      setIsAddOpen(false);
      setEditUser(null);
      fetchUsers();
      if (currentUser.role === "admin" || isGlobalAdminActor(currentUser)) fetchAuditLogs();
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (user: DBUser, nextStatus: string) => {
    try {
      const res = await fetchWithAuth("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id, status: nextStatus }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`${user.name} status set to ${nextStatus.replace(/_/g, " ").toUpperCase()}`);
        fetchUsers();
        if (currentUser.role === "admin" || isGlobalAdminActor(currentUser)) fetchAuditLogs();
      } else {
        toast.error(d.error || "Failed to update account status");
      }
    } catch {
      toast.error("Network error");
    }
  };

  const handleDelete = async () => {
    if (!deleteUser) return;
    try {
      const res = await fetchWithAuth("/api/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deleteUser.id }),
      });
      if (res.ok) {
        toast.success(`${deleteUser.name} removed`);
        setDeleteUser(null);
        fetchUsers();
      } else {
        const d = await res.json();
        toast.error(d.error || "Failed to delete");
      }
    } catch {
      toast.error("Network error");
    }
  };

  const handleSetVerification = async (user: DBUser, isVerified: boolean) => {
    try {
      const res = await fetchWithAuth("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id, isVerified }),
      });
      if (res.ok) {
        const d = await res.json().catch(() => ({}));
        if (isVerified) {
          toast.success(
            d.emailDelivery?.sent
              ? `${user.name} verified — approval email sent to ${user.email}`
              : `${user.name} has been verified`,
          );
        } else {
          toast.success(`Verification revoked for ${user.name}`);
        }
        fetchUsers();
      } else {
        const d = await res.json();
        toast.error(d.error || "Failed to update verification");
      }
    } catch {
      toast.error("Network error");
    }
  };

  const UserRow = ({
    user,
    showActions = true,
  }: {
    user: DBUser;
    showActions?: boolean;
  }) => (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 rounded-lg border border-gray-100 bg-white hover:border-gray-200 hover:bg-gray-50/70 transition-colors">
      {/* Left: Avatar + Info */}
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div
          className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-sm shrink-0 mt-0.5 ${
            user.role === "admin"
              ? "bg-purple-500"
              : user.role === "faculty"
                ? "bg-blue-500"
                : user.role === "staff"
                  ? "bg-orange-500"
                  : user.role === "student"
                    ? "bg-green-500"
                    : "bg-gray-400"
          }`}
        >
          {(user.name || "U")
            .split(" ")
            .map((n) => n[0])
            .join("")
            .slice(0, 2)
            .toUpperCase()}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-gray-900 text-sm break-words">
              {user.name}
            </span>
            {(user._count?.reservations ?? 0) > 0 && (
              <span className="text-[10px] bg-rose-50 text-rose-600 px-2 py-0.5 rounded-full border border-rose-100">
                {user._count!.reservations} request
                {user._count!.reservations !== 1 ? "s" : ""}
              </span>
            )}
          </div>
          <p className="text-xs text-gray-600 break-all">{user.email}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
            {user.department && <span className="break-words">{user.department}</span>}
            {user.createdAt && (
              <span>Created: {new Date(user.createdAt).toLocaleDateString()}</span>
            )}
            {user.deactivatedAt && (
              <span className="text-red-500 font-medium">
                Deactivated: {new Date(user.deactivatedAt).toLocaleDateString()}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border font-medium ${getRoleBadgeColor(user.role || "")}`}
            >
              {getRoleIcon(user.role || "")}
              {user.role === "staff" || user.role === "admin"
                ? getRoleLabel(user)
                : (user.role || "user").charAt(0).toUpperCase() + (user.role || "user").slice(1)}
            </span>
            {user.subtype && (
              <span className="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full border border-gray-200">
                {getSubtypeLabel(user.role || "", user.subtype) || user.subtype}
              </span>
            )}
            {user.isVerified === false ? (
              <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-200 inline-flex items-center gap-1 font-semibold">
                <Clock className="w-3 h-3" /> Pending Verification
              </span>
            ) : (
              <span className="text-[10px] bg-green-100 text-green-800 px-2 py-0.5 rounded-full border border-green-200 inline-flex items-center gap-1 font-semibold">
                <CheckCircle2 className="w-3 h-3" /> Verified
              </span>
            )}
            {(user.isSuperUser || user.subtype === "global_admin") && (
              <span className="text-[10px] bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full border border-purple-200 inline-flex items-center gap-1 font-semibold">
                <Crown className="w-3 h-3" /> Super-User
              </span>
            )}
            {(() => {
              const st = (user.status || "active").toLowerCase();
              if (st === "temporarily_disabled") {
                return (
                  <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-300 inline-flex items-center gap-1 font-semibold">
                    <PauseCircle className="w-3 h-3" /> Temporarily Disabled
                  </span>
                );
              }
              if (st === "inactive") {
                return (
                  <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full border border-red-200 inline-flex items-center gap-1 font-semibold">
                    <Ban className="w-3 h-3" /> Inactive
                  </span>
                );
              }
              return (
                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200 inline-flex items-center gap-1 font-semibold">
                  Active
                </span>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex flex-wrap items-center gap-2 shrink-0 md:justify-end">
        {showActions && !canDirectlyEditUser(currentUser, user) && (
          <Badge className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px] inline-flex items-center gap-1 font-medium">
            <Lock className="w-3 h-3" /> Managed by Head / Adviser (View Only)
          </Badge>
        )}
        {showActions && canDirectlyEditUser(currentUser, user) && (
          <>
            {user.isVerified === false ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-green-700 hover:text-green-800 hover:bg-green-50 border-green-200 text-xs font-semibold"
                onClick={() => handleSetVerification(user, true)}
              >
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Verify
              </Button>
            ) : (
              user.id !== currentUser.id && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-2.5 text-amber-700 hover:text-amber-800 hover:bg-amber-50 border-amber-200 text-xs font-semibold"
                  onClick={() => handleSetVerification(user, false)}
                >
                  <ShieldOff className="w-3.5 h-3.5 mr-1" /> Revoke
                </Button>
              )
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-blue-500 hover:bg-blue-50"
              onClick={() => openEdit(user)}
              title="Edit"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-red-400 hover:bg-red-50"
              onClick={() => setDeleteUser(user)}
              title="Delete"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
            {user.id !== currentUser.id && (
              <Select
                value={(user.status || "active").toLowerCase()}
                onValueChange={(v) => handleStatusChange(user, v)}
              >
                <SelectTrigger className="h-8 w-[142px] text-[11px] border-gray-200 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Status: Active</SelectItem>
                  <SelectItem value="temporarily_disabled">Temp. Disabled</SelectItem>
                  <SelectItem value="inactive">Status: Inactive</SelectItem>
                </SelectContent>
              </Select>
            )}
          </>
        )}
      </div>
    </div>
  );

  const renderUserFormDialog = (
    open: boolean,
    onClose: () => void,
    title: string,
  ) => (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <DialogContent className="w-[95vw] sm:max-w-lg max-h-[88vh] overflow-y-auto [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gray-300/50 hover:[&::-webkit-scrollbar-thumb]:bg-gray-400 [&::-webkit-scrollbar-thumb]:rounded-full">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Fill in the user's information below.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <Label>Full Name *</Label>
              <Input
                value={formData.name}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="e.g. Maria Santos"
              />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <Label>Email *</Label>
              <Input
                type="email"
                value={formData.email}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, email: e.target.value }))
                }
                placeholder="user@unc.edu.ph"
              />
            </div>
            <div className="space-y-1.5 min-w-0">
              <Label>Role *</Label>
              <Select
                value={formData.role}
                disabled={isRoleLocked}
                onValueChange={(v) =>
                  setFormData((p) => ({ ...p, role: v, subtype: "" }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-60">
                  {ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r.charAt(0).toUpperCase() + r.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 min-w-0">
              <Label>
                {scope.mode === "org_students"
                  ? advisorManagedOrgs.length > 0
                    ? "Organization"
                    : "Department"
                  : isDeptScopeLocked
                    ? isUnitStaffScope
                      ? "Unit / Office"
                      : "Department"
                    : "Department / Organization"}
              </Label>
              {isDeptScopeLocked ? (
                scope.mode === "org_students" && advisorManagedOrgs.length > 1 ? (
                  <Select
                    value={formData.organization || advisorManagedOrgs[0]}
                    onValueChange={(v) =>
                      setFormData((p) => ({ ...p, organization: v }))
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select organization..." />
                    </SelectTrigger>
                    <SelectContent position="popper" className="max-h-60">
                      {advisorManagedOrgs.map((orgName) => (
                        <SelectItem key={orgName} value={orgName}>
                          {orgName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  (() => {
                    const lockedLabel =
                      scope.mode === "org_students"
                        ? formData.organization ||
                          advisorManagedOrgs[0] ||
                          currentUser.department ||
                          "Assigned Organization"
                        : currentUser.department || "Assigned Department";
                    return (
                      <div
                        className="flex items-center gap-2 h-10 px-3 rounded-md border border-gray-200 bg-gray-50 text-sm text-gray-800"
                        title={lockedLabel}
                      >
                        <Lock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">{lockedLabel}</span>
                      </div>
                    );
                  })()
                )
              ) : (() => {
                const query = deptPickerSearch.trim().toLowerCase();
                const allDeptOptions = Array.from(
                  new Set([
                    ...DEPARTMENT_OPTIONS,
                    ...(formData.department &&
                    !ACCREDITED_ORGANIZATIONS.some(
                      (o) => o.name.toLowerCase() === formData.department.toLowerCase(),
                    )
                      ? [formData.department]
                      : []),
                  ]),
                );
                const filteredDepts = allDeptOptions.filter(
                  (d) => !query || d.toLowerCase().includes(query),
                );
                const filteredOrgs = ACCREDITED_ORGANIZATIONS.filter(
                  (o) =>
                    !query ||
                    o.name.toLowerCase().includes(query) ||
                    o.department.toLowerCase().includes(query) ||
                    o.category.toLowerCase().includes(query),
                );
                const selectValue = (val: string) => {
                  setFormData((p) => ({ ...p, department: val }));
                  setDeptPickerOpen(false);
                  setDeptPickerSearch("");
                };
                return (
                  <Popover open={deptPickerOpen} onOpenChange={setDeptPickerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={deptPickerOpen}
                        className="w-full justify-between font-normal h-10 px-3 text-left"
                      >
                        <span
                          className={
                            formData.department
                              ? "truncate text-gray-900"
                              : "truncate text-gray-500"
                          }
                        >
                          {formData.department || "— Select Department / Org —"}
                        </span>
                        <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-[320px] sm:w-[380px] p-0"
                      align="end"
                    >
                      <div className="flex items-center border-b px-3 py-2 bg-white sticky top-0 z-10">
                        <Search className="h-4 w-4 text-gray-400 mr-2 shrink-0" />
                        <input
                          type="text"
                          value={deptPickerSearch}
                          onChange={(e) => setDeptPickerSearch(e.target.value)}
                          placeholder="Search department or organization..."
                          className="w-full text-sm bg-transparent outline-none placeholder:text-gray-400"
                          autoFocus
                        />
                        {deptPickerSearch && (
                          <button
                            type="button"
                            onClick={() => setDeptPickerSearch("")}
                            className="text-xs text-gray-400 hover:text-gray-600 ml-1"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="max-h-64 overflow-y-auto p-1">
                        {!query && (
                          <button
                            type="button"
                            onClick={() => selectValue("")}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left text-sm rounded-sm hover:bg-gray-100 ${
                              !formData.department
                                ? "bg-rose-50 text-[#C41E3A] font-medium"
                                : "text-gray-600"
                            }`}
                          >
                            <span>— None / Unassigned —</span>
                            {!formData.department && <Check className="h-3.5 w-3.5 shrink-0" />}
                          </button>
                        )}

                        {filteredDepts.length === 0 && filteredOrgs.length === 0 && (
                          <div className="py-6 text-center text-xs text-gray-500">
                            No matching department or organization found.
                          </div>
                        )}

                        {filteredDepts.length > 0 && (
                          <div className="mt-1">
                            <div className="px-2 py-1 text-[11px] font-semibold text-gray-500 uppercase">
                              Departments &amp; Offices ({filteredDepts.length})
                            </div>
                            {filteredDepts.map((dept) => {
                              const selected = formData.department === dept;
                              return (
                                <button
                                  key={dept}
                                  type="button"
                                  onClick={() => selectValue(dept)}
                                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left text-sm rounded-sm hover:bg-gray-100 ${
                                    selected
                                      ? "bg-rose-50 text-[#C41E3A] font-medium"
                                      : "text-gray-800"
                                  }`}
                                >
                                  <span className="truncate">{dept}</span>
                                  {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {filteredOrgs.length > 0 && (
                          <div className="mt-1 pt-1 border-t border-gray-100">
                            <div className="px-2 py-1 text-[11px] font-semibold text-gray-500 uppercase">
                              University Organizations ({filteredOrgs.length})
                            </div>
                            {filteredOrgs.map((org) => {
                              const selected = formData.department === org.name;
                              const isUniWide = org.department
                                .toLowerCase()
                                .includes("student affairs");
                              return (
                                <button
                                  key={org.name}
                                  type="button"
                                  onClick={() => selectValue(org.name)}
                                  className={`w-full flex items-start justify-between gap-2 px-2 py-1.5 text-left text-sm rounded-sm hover:bg-gray-100 ${
                                    selected
                                      ? "bg-rose-50 text-[#C41E3A] font-medium"
                                      : "text-gray-800"
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="truncate">{org.name}</div>
                                    <div className="text-[11px] text-gray-500 truncate">
                                      {isUniWide ? "University-wide (OSA)" : org.department} •{" "}
                                      {org.category}
                                    </div>
                                  </div>
                                  {selected && (
                                    <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                );
              })()}
            </div>
            {formData.role === "student" && (
              <div
                className={`space-y-1.5 min-w-0 ${
                  availableSubtypes.length === 0 ? "sm:col-span-2" : ""
                }`}
              >
                <Label>Student ID Number</Label>
                <Input
                  value={formData.idNumber}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, idNumber: e.target.value }))
                  }
                  placeholder="e.g. 24-12345"
                />
              </div>
            )}
            {availableSubtypes.length > 0 && (
              <div
                className={`space-y-1.5 min-w-0 ${
                  formData.role !== "student" ? "sm:col-span-2" : ""
                }`}
              >
                <Label>
                  {formData.role === "student" ? "Year Level" : "Subtype / Position"}
                </Label>
                <Select
                  value={formData.subtype || "_none"}
                  onValueChange={(v) =>
                    setFormData((p) => ({
                      ...p,
                      subtype: v === "_none" ? "" : v,
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue
                      placeholder={
                        formData.role === "student"
                          ? "Select year level..."
                          : "Select subtype..."
                      }
                    />
                  </SelectTrigger>
                  <SelectContent position="popper" className="max-h-60">
                    <SelectItem value="_none">— None —</SelectItem>
                    {availableSubtypes.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div
              className={`space-y-1.5 min-w-0 ${
                !isGlobalAdminActor(currentUser) ? "sm:col-span-2" : ""
              }`}
            >
              <Label>Account Status *</Label>
              <Select
                value={formData.status || "active"}
                onValueChange={(v) => setFormData((p) => ({ ...p, status: v }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-60">
                  <SelectItem value="active">Active (Allowed Transactions)</SelectItem>
                  <SelectItem value="temporarily_disabled">Temporarily Disabled (Blocked)</SelectItem>
                  <SelectItem value="inactive">Inactive / Deactivated (Blocked)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {isGlobalAdminActor(currentUser) && (
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs font-medium text-purple-900 bg-purple-50 border border-purple-200 rounded-md px-3 h-10 w-full cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(formData.isSuperUser)}
                    onChange={(e) => setFormData((p) => ({ ...p, isSuperUser: e.target.checked }))}
                    className="rounded border-purple-300 text-purple-600 shrink-0"
                  />
                  <Crown className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                  <span className="truncate">Super-User / Global Admin</span>
                </label>
              </div>
            )}
            <div className="sm:col-span-2 space-y-1.5">
              <Label>
                {editUser ? "New Password (leave blank to keep)" : "Temporary Password *"}
              </Label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Input
                    type={showPassword ? "text" : "password"}
                    value={formData.password}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, password: e.target.value }))
                    }
                    placeholder={editUser ? "••••••••" : "At least 6 characters"}
                    className="pr-10 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 px-2.5 shrink-0"
                  onClick={() => {
                    setFormData((p) => ({
                      ...p,
                      password: generateSuggestedPassword(6),
                    }));
                  }}
                  title="Suggest new 6-character alphanumeric password"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                  Suggest
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 px-2.5 shrink-0"
                  disabled={!formData.password}
                  onClick={async () => {
                    try {
                      await navigator.clipboard?.writeText(formData.password);
                      toast.success("Password copied");
                    } catch {
                      toast.error("Unable to copy password");
                    }
                  }}
                  title="Copy password"
                >
                  <Copy className="w-3.5 h-3.5 mr-1.5" />
                  Copy
                </Button>
              </div>
              {!editUser && (
                <p className="text-[11px] text-gray-500">
                  Auto-generated 6-character temporary password — automatically emailed to the user upon creation (hidden by default for privacy). The user can change it anytime in Profile.
                </p>
              )}
            </div>
          </div>
          <div className="flex gap-3 pt-3 border-t border-gray-100">
            <Button
              onClick={handleSave}
              disabled={saving}
              className="flex-1 bg-[#C41E3A] hover:bg-[#A01830]"
            >
              {saving ? "Saving…" : editUser ? "Update User" : "Add User"}
            </Button>
            <Button variant="outline" onClick={onClose} className="flex-1">
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );

  if (loading)
    return (
      <div className="text-center py-16 text-gray-500">
        Loading user directory...
      </div>
    );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <PageHeader
          title={
            <span className="inline-flex items-center gap-2">
              <Users className="w-5 h-5 sm:w-6 sm:h-6 text-[#C41E3A] shrink-0" />
              {scope.mode !== "global" ? scope.title : "User Management"}
            </span>
          }
          subtitle={
            scope.mode !== "global"
              ? scope.description
              : `${scopedUsers.length} total accounts · Click a category to view filtered list`
          }
        />
        <Button onClick={openAdd} className="bg-[#C41E3A] hover:bg-[#A01830]">
          <Plus className="w-4 h-4 mr-2" /> Add User
        </Button>
      </div>

      {/* Top Tabs: Accounts & Status | Activity & User Logs | User Governance Policies */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-white border shadow-sm flex-wrap h-auto">
          <TabsTrigger value="accounts" className="data-[state=active]:bg-rose-50 data-[state=active]:text-[#C41E3A]">
            <Users className="w-4 h-4 mr-2" />
            User Accounts &amp; Status
          </TabsTrigger>
          {(currentUser.role === "admin" || isGlobalAdminActor(currentUser)) && (
            <TabsTrigger value="logs" onClick={() => fetchAuditLogs()} className="data-[state=active]:bg-rose-50 data-[state=active]:text-[#C41E3A]">
              <Activity className="w-4 h-4 mr-2" />
              Activity &amp; User Logs
            </TabsTrigger>
          )}
          <TabsTrigger value="policies" className="data-[state=active]:bg-rose-50 data-[state=active]:text-[#C41E3A]">
            <FileText className="w-4 h-4 mr-2" />
            User Governance Policies
          </TabsTrigger>
        </TabsList>

        <TabsContent value="accounts" className="space-y-6 mt-0">

      {/* Category Quick-Filter Buttons */}
      <div
        className={`grid gap-3 ${
          scope.mode === "global"
            ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
            : "grid-cols-1 sm:grid-cols-2"
        }`}
      >
        {scope.mode === "global" ? (
          CATEGORY_BUTTONS.map((cat) => {
            const Icon = cat.icon;
            const count = countByRole(cat.role);
            return (
              <button
                key={cat.role}
                onClick={() => {
                  setCategoryModal(cat.role);
                  setModalSearch("");
                  setModalDeptFilter("all");
                }}
                className={`${cat.color} ${cat.textColor} rounded-xl p-4 flex flex-col items-center gap-2 transition-all shadow-sm hover:shadow-md active:scale-95`}
              >
                <Icon className="w-6 h-6" />
                <span className="font-semibold text-sm">{cat.label}</span>
                <span className="text-2xl font-bold">{count}</span>
                <div className="flex items-center gap-1 text-xs opacity-80">
                  <Eye className="w-3 h-3" /> View all{" "}
                  <ChevronRight className="w-3 h-3" />
                </div>
              </button>
            );
          })
        ) : (
          <button
            onClick={() => {
              setCategoryModal("all_scoped");
              setModalSearch("");
              setModalDeptFilter("all");
            }}
            className={`${
              isUnitStaffScope
                ? "bg-orange-500 hover:bg-orange-600"
                : "bg-green-500 hover:bg-green-600"
            } text-white rounded-xl p-4 flex flex-col items-center gap-2 transition-all shadow-sm hover:shadow-md active:scale-95`}
          >
            {isUnitStaffScope ? (
              <Briefcase className="w-6 h-6" />
            ) : (
              <UserCheck className="w-6 h-6" />
            )}
            <span className="font-semibold text-sm">
              {isUnitStaffScope ? "Unit Staff" : "All Scoped"}
            </span>
            <span className="text-2xl font-bold">{scopedUsers.length}</span>
            <div className="flex items-center gap-1 text-xs opacity-80">
              <Eye className="w-3 h-3" /> View all{" "}
              <ChevronRight className="w-3 h-3" />
            </div>
          </button>
        )}

        {/* Pending Verification Queue Button */}
        <button
          onClick={() => {
            setCategoryModal("pending");
            setModalSearch("");
            setModalDeptFilter("all");
          }}
          className="bg-amber-500 hover:bg-amber-600 text-white rounded-xl p-4 flex flex-col items-center gap-2 transition-all shadow-sm hover:shadow-md active:scale-95"
        >
          <Clock className="w-6 h-6" />
          <span className="font-semibold text-sm">Pending Verification</span>
          <span className="text-2xl font-bold">{pendingUsers.length}</span>
          <div className="flex items-center gap-1 text-xs opacity-80">
            <Eye className="w-3 h-3" /> Review queue{" "}
            <ChevronRight className="w-3 h-3" />
          </div>
        </button>
      </div>

      {/* Summary Stats Row */}
      {scope.mode === "global" ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card className="border-gray-100">
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider">
                Total Users
              </p>
              <p className="text-3xl font-bold text-gray-900 mt-1">
                {scopedUsers.length}
              </p>
            </CardContent>
          </Card>
          <Card className="border-gray-100">
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider">
                Admin Staff
              </p>
              <p className="text-3xl font-bold text-purple-600 mt-1">
                {countByRole("admin")}
              </p>
            </CardContent>
          </Card>
          <Card className="border-gray-100">
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider">
                Campus Staff
              </p>
              <p className="text-3xl font-bold text-orange-500 mt-1">
                {countByRole("staff")}
              </p>
            </CardContent>
          </Card>
          <Card className="border-gray-100">
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider">
                Students
              </p>
              <p className="text-3xl font-bold text-green-600 mt-1">
                {countByRole("student")}
              </p>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Card className="border-gray-100">
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider">
                {isUnitStaffScope ? "Unit Staff" : "Scoped Accounts"}
              </p>
              <p className="text-3xl font-bold text-gray-900 mt-1">
                {scopedUsers.length}
              </p>
            </CardContent>
          </Card>
          <Card className="border-gray-100">
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider">
                Verified
              </p>
              <p className="text-3xl font-bold text-green-600 mt-1">
                {scopedUsers.length - pendingUsers.length}
              </p>
            </CardContent>
          </Card>
          <Card className="border-gray-100">
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider">
                Pending Verification
              </p>
              <p className="text-3xl font-bold text-amber-600 mt-1">
                {pendingUsers.length}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* OSA Accredited Organizations Directory (editable exclusively by OSA Director / Sir Geo & Global Admin) */}
      {canManageOrgDirectory(currentUser) && (
        <OrgDirectoryPanel currentUser={currentUser} onDirectoryUpdated={fetchUsers} />
      )}

      {/* Sub-Profile Member Roster (editable by owning Head / Dean / Adviser; view-only for GBMO / VPAA / OSA) */}
      <SubProfileRosterPanel currentUser={currentUser} />

      {/* Recent / Pending Users */}
      <Card className="border-gray-100">
        <CardHeader className="pb-3 flex flex-row items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-base text-gray-800 flex items-center gap-2">
            {listFilter === "pending" ? (
              <>
                <Clock className="w-4 h-4 text-amber-600" /> Pending Verification Queue
              </>
            ) : (
              <>
                <Users className="w-4 h-4 text-[#C41E3A]" />{" "}
                {scope.mode === "global" ? "Recently Added Users" : "Scoped Accounts"}
              </>
            )}
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={listFilter === "all" ? "default" : "outline"}
              className={
                listFilter === "all"
                  ? "h-8 bg-[#C41E3A] hover:bg-[#A01830] text-xs"
                  : "h-8 text-xs"
              }
              onClick={() => setListFilter("all")}
            >
              All ({scopedUsers.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={listFilter === "pending" ? "default" : "outline"}
              className={
                listFilter === "pending"
                  ? "h-8 bg-amber-600 hover:bg-amber-700 text-xs"
                  : "h-8 text-xs border-amber-200 text-amber-700 hover:bg-amber-50"
              }
              onClick={() => setListFilter("pending")}
            >
              <AlertTriangle className="w-3.5 h-3.5 mr-1" />
              Pending Verification ({pendingUsers.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={listFilter === "inactive" ? "default" : "outline"}
              className={
                listFilter === "inactive"
                  ? "h-8 bg-red-600 hover:bg-red-700 text-xs"
                  : "h-8 text-xs border-red-200 text-red-700 hover:bg-red-50"
              }
              onClick={() => setListFilter("inactive")}
            >
              <Ban className="w-3.5 h-3.5 mr-1" />
              Disabled / Inactive ({inactiveUsers.length})
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {displayedRecentUsers.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              {listFilter === "pending"
                ? "No accounts pending verification in your scope."
                : listFilter === "inactive"
                  ? "No inactive or temporarily disabled accounts in your scope."
                  : 'No users yet. Click "Add User" to get started.'}
            </div>
          ) : (
            <div className="space-y-2">
              {displayedRecentUsers.map((u) => (
                <UserRow key={u.id} user={u} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
        </TabsContent>

        {/* TAB 2: ACTIVITY & USER LOGS */}
        <TabsContent value="logs" className="mt-0 space-y-4">
          <Card className="border-gray-100">
            <CardHeader className="pb-3 flex flex-row items-center justify-between flex-wrap gap-2">
              <div>
                <CardTitle className="text-base text-gray-800 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#C41E3A]" /> System &amp; User Activity Logs
                </CardTitle>
                <p className="text-xs text-gray-500 mt-0.5">
                  Chronological audit trail of logins, user lifecycle changes, super-user updates, bookings, approvals, and facility edits.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {["all", "USER", "BOOKING", "STAGE", "FACILITY", "PAYMENT"].map((cat) => (
                  <Button
                    key={cat}
                    type="button"
                    size="sm"
                    variant={logFilter === cat ? "default" : "outline"}
                    className={logFilter === cat ? "h-7 text-xs bg-[#C41E3A] hover:bg-[#A01830]" : "h-7 text-xs"}
                    onClick={() => setLogFilter(cat)}
                  >
                    {cat === "all" ? "All Events" : cat}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent>
              {logsLoading ? (
                <div className="text-center py-8 text-gray-400">Loading activity logs...</div>
              ) : (
                (() => {
                  const filteredLogs = auditLogs.filter((l) =>
                    logFilter === "all" ? true : l.action.toUpperCase().includes(logFilter) || l.entityType.toUpperCase().includes(logFilter)
                  );
                  if (filteredLogs.length === 0) {
                    return <div className="text-center py-8 text-gray-400">No recorded activity logs yet.</div>;
                  }
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b bg-gray-50/80 text-left text-gray-500 uppercase">
                            <th className="py-2.5 px-3">Timestamp</th>
                            <th className="py-2.5 px-3">Actor / Designation</th>
                            <th className="py-2.5 px-3">Action</th>
                            <th className="py-2.5 px-3">Entity</th>
                            <th className="py-2.5 px-3">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {filteredLogs.map((log) => (
                            <tr key={log.id} className="hover:bg-gray-50">
                              <td className="py-2.5 px-3 whitespace-nowrap text-gray-500">
                                {new Date(log.createdAt).toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3">
                                <p className="font-medium text-gray-900">{log.user?.name || log.performedBy}</p>
                                <p className="text-[11px] text-gray-400">
                                  {log.user ? `${getRoleLabel(log.user)} · ` : ""}{log.performedBy}
                                </p>
                              </td>
                              <td className="py-2.5 px-3">
                                <Badge variant="outline" className="text-[10px] font-mono bg-rose-50 text-[#C41E3A] border-rose-200">
                                  {log.action}
                                </Badge>
                              </td>
                              <td className="py-2.5 px-3 text-gray-700 font-medium">
                                {log.entityType}
                              </td>
                              <td className="py-2.5 px-3 text-gray-600 max-w-xs truncate" title={log.newValue || log.oldValue || ""}>
                                {log.newValue || log.oldValue || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: USER GOVERNANCE POLICIES */}
        <TabsContent value="policies" className="mt-0 space-y-4">
          <Card className="border-gray-100">
            <CardHeader className="pb-3">
              <CardTitle className="text-base text-gray-800 flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#C41E3A]" /> UNC F.R.M.S. User Governance Policies
              </CardTitle>
              <p className="text-xs text-gray-500">
                Standard institutional policies governing user registration, verification, status transitions, super-user privileges, and audit compliance.
              </p>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-gray-700">
              <div className="p-4 rounded-lg border bg-purple-50/50 border-purple-200">
                <h4 className="font-semibold text-purple-900 mb-1">1. Global Administrator &amp; Super-User Assignment</h4>
                <p className="text-xs leading-relaxed text-purple-950/90">
                  Only the designated <strong>Global Administrator</strong> holds unrestricted system-wide governance to manage all user tiers, assign or revoke Super-User privileges, and audit cross-office activity. Operational administrators (such as GBMO) remain scoped from altering Student Organization rosters or department subordinates.
                </p>
              </div>
              <div className="p-4 rounded-lg border bg-emerald-50/50 border-emerald-200">
                <h4 className="font-semibold text-emerald-900 mb-1">2. Account Status Lifecycle (Active, Temporarily Disabled, Inactive)</h4>
                <ul className="text-xs list-disc pl-5 space-y-1 text-emerald-950/90">
                  <li><strong>Active:</strong> Account is verified and cleared to sign in and execute system transactions.</li>
                  <li><strong>Temporarily Disabled:</strong> Suspended during investigations, semester transitions, or missing credentials; automatically records a <em>Date Deactivated</em> timestamp and blocks login/transactions until restored.</li>
                  <li><strong>Inactive:</strong> Deactivated at end of academic term, graduation, or separation; preserves historical reservations and audit trail without deleting historical records.</li>
                </ul>
              </div>
              <div className="p-4 rounded-lg border bg-rose-50/50 border-rose-200">
                <h4 className="font-semibold text-[#C41E3A] mb-1">3. Active-User-Only Transaction Rule</h4>
                <p className="text-xs leading-relaxed text-gray-800">
                  Only accounts with status <strong>Active</strong> (and internal verification completed by their Dean, Organization Adviser, or Unit Head) may submit facility bookings, approve or reject workflow stages, issue endorsement codes, or process payments.
                </p>
              </div>
              <div className="p-4 rounded-lg border bg-amber-50/50 border-amber-200">
                <h4 className="font-semibold text-amber-900 mb-1">4. Scoped Verification &amp; Activity Logging Accountability</h4>
                <p className="text-xs leading-relaxed text-amber-950/90">
                  Every login, account creation, status modification, privilege update, facility edit, and booking approval is permanently recorded in the <strong>Activity &amp; User Logs</strong> with exact timestamps and actor designations.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ══════════════════════════════════════════════
 CATEGORY FILTER MODAL
 ══════════════════════════════════════════════ */}
      <Dialog
        open={!!categoryModal}
        onOpenChange={() => setCategoryModal(null)}
      >
        <DialogContent className="w-[95vw] max-w-4xl sm:max-w-4xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {categoryModal === "pending" ? (
                <>
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-amber-500 text-white">
                    <Clock className="w-4 h-4" />
                  </span>
                  Pending Verification Queue
                  <Badge className="ml-2 bg-amber-100 text-amber-800 border border-amber-200">
                    {categoryUsers.length} shown
                  </Badge>
                </>
              ) : categoryModal === "all_scoped" ? (
                <>
                  <span
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-lg ${
                      isUnitStaffScope ? "bg-orange-500" : "bg-green-500"
                    } text-white`}
                  >
                    {isUnitStaffScope ? (
                      <Briefcase className="w-4 h-4" />
                    ) : (
                      <UserCheck className="w-4 h-4" />
                    )}
                  </span>
                  {isUnitStaffScope ? "Unit Staff Directory" : "Scoped Students Directory"}
                  <Badge className="ml-2 bg-gray-100 text-gray-700 border border-gray-200">
                    {categoryUsers.length} shown
                  </Badge>
                </>
              ) : (
                categoryModal &&
                (() => {
                  const cat = CATEGORY_BUTTONS.find(
                    (c) => c.role === categoryModal,
                  );
                  if (!cat) return null;
                  const Icon = cat.icon;
                  return (
                    <>
                      <span
                        className={`inline-flex items-center justify-center w-8 h-8 rounded-lg ${cat.color.split(" ")[0]} text-white`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      {cat.label} Directory
                      <Badge className="ml-2 bg-gray-100 text-gray-700 border border-gray-200">
                        {categoryUsers.length} shown
                      </Badge>
                    </>
                  );
                })()
              )}
            </DialogTitle>
          </DialogHeader>

          {/* Filters */}
          <div className="flex gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                className="pl-9"
                placeholder="Search name, email, department…"
                value={modalSearch}
                onChange={(e) => setModalSearch(e.target.value)}
              />
            </div>
            {uniqueDepts.length > 0 && (
              <Select
                value={modalDeptFilter}
                onValueChange={setModalDeptFilter}
              >
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="All departments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All departments</SelectItem>
                  {uniqueDepts.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* User List */}
          <div className="overflow-y-auto flex-1 space-y-2 pr-1">
            {categoryUsers.length === 0 ? (
              <div className="text-center py-12 text-gray-400 flex flex-col items-center gap-2">
                <Users className="w-10 h-10 opacity-30" />
                <p>
                  No{" "}
                  {categoryModal === "pending"
                    ? "pending accounts"
                    : categoryModal === "all_scoped"
                      ? "scoped accounts"
                      : `${categoryModal}s`}{" "}
                  found
                  {modalSearch ? ` matching "${modalSearch}"` : ""}.
                </p>
              </div>
            ) : (
              categoryUsers.map((u) => <UserRow key={u.id} user={u} />)
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between pt-2 border-t border-gray-100">
            <p className="text-xs text-gray-400">
              {categoryUsers.length} of {modalBaseUsers.length}{" "}
              {categoryModal === "pending"
                ? "pending"
                : categoryModal === "all_scoped"
                  ? "scoped"
                  : `${categoryModal}s`}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCategoryModal(null)}
            >
              <X className="w-4 h-4 mr-1" /> Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ADD DIALOG */}
      {renderUserFormDialog(
        isAddOpen,
        () => setIsAddOpen(false),
        "Add New User",
      )}

      {/* EDIT DIALOG */}
      {renderUserFormDialog(
        !!editUser,
        () => setEditUser(null),
        `Edit — ${editUser?.name}`,
      )}

      {/* DELETE CONFIRM DIALOG */}
      <Dialog open={!!deleteUser} onOpenChange={() => setDeleteUser(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-red-600">Delete User</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove{" "}
              <strong>{deleteUser?.name}</strong>? This will also delete all
              their notifications. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-3 pt-2">
            <Button
              onClick={handleDelete}
              className="flex-1 bg-red-600 hover:bg-red-700"
            >
              Yes, Delete
            </Button>
            <Button
              variant="outline"
              onClick={() => setDeleteUser(null)}
              className="flex-1"
            >
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
