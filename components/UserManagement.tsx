import { getRoleLabel } from "../lib/roleLabels";
import { getUserManagementScope } from "../lib/accreditedOrgs";
import { isSameDepartment } from "../lib/departmentUtils";
import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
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
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  ShieldOff,
} from "lucide-react";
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
  createdAt: string;
  _count?: { reservations: number };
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
const SUBTYPE_MAP: Record<string, { label: string; value: string }[]> = {
  admin: [
    { value: "gbmo", label: "GBMO (General Business & Management Office)" },
    { value: "vp_administration", label: "VP for Administration" },
  ],
  staff: [
    { value: "head_of_staff", label: "Head/Supervisor of Staff" },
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
    { value: "7-10th_grade", label: "7-10th Grade (Junior High)" },
    { value: "11-12th_grade", label: "11-12th Grade (Senior High)" },
    { value: "college", label: "College Student" },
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

function canDirectlyEditUser(actor: User, target: DBUser): boolean {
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
  idNumber: "",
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
  const [loading, setLoading] = useState(true);
  const [listFilter, setListFilter] = useState<"all" | "pending">("all");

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

  useEffect(() => {
    fetchUsers();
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

  const displayedRecentUsers = useMemo(() => {
    const base = listFilter === "pending" ? pendingUsers : scopedUsers;
    return [...base]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, listFilter === "pending" ? 50 : 12);
  }, [scopedUsers, pendingUsers, listFilter]);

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

  const availableSubtypes = useMemo(() => {
    const list = SUBTYPE_MAP[formData.role] || [];
    if (isUnitStaffScope && formData.role === "staff") {
      return list.filter((s) => scope.allowedSubtypes.includes(s.value));
    }
    if (isStudentScope && formData.role === "student") {
      return list.filter(
        (s) =>
          scope.allowedSubtypes.length === 0 ||
          scope.allowedSubtypes.includes(s.value),
      );
    }
    return list;
  }, [formData.role, isUnitStaffScope, isStudentScope, scope.allowedSubtypes]);

  // Form handlers
  const openAdd = () => {
    if (isStudentScope) {
      setFormData({
        ...EMPTY_FORM,
        role: "student",
        department: currentUser.department || "",
      });
    } else if (isUnitStaffScope) {
      setFormData({
        ...EMPTY_FORM,
        role: "staff",
        department: currentUser.department || "",
        subtype: scope.allowedSubtypes[0] || "",
      });
    } else {
      setFormData({ ...EMPTY_FORM });
    }
    setIsAddOpen(true);
  };
  const openEdit = (user: DBUser) => {
    setEditUser(user);
    setFormData({
      name: user.name,
      email: user.email,
      role: isStudentScope ? "student" : isUnitStaffScope ? "staff" : user.role,
      subtype: user.subtype || "",
      department: user.department || (isRoleLocked ? currentUser.department || "" : ""),
      idNumber: user.idNumber || "",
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
      const method = editUser ? "PATCH" : "POST";
      const body = editUser
        ? { id: editUser.id, ...formData, isVerified: editUser.isVerified }
        : { ...formData, isVerified: true }; // Admin creations are auto-verified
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
      toast.success(editUser ? `${data.name} updated` : `${data.name} added`);
      setIsAddOpen(false);
      setEditUser(null);
      fetchUsers();
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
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
        toast.success(
          isVerified
            ? `${user.name} has been verified`
            : `Verification revoked for ${user.name}`,
        );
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
    <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-gray-100 hover:border-gray-200 hover:shadow-sm transition-all">
      {/* Avatar */}
      <div
        className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-sm flex-shrink-0 ${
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
      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-gray-900 text-sm truncate">
            {user.name}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border font-medium ${getRoleBadgeColor(user.role || "")}`}
          >
            {getRoleIcon(user.role || "")}
            {user.role === "staff" || user.role === "admin" ? getRoleLabel(user) : (user.role || "user").charAt(0).toUpperCase() + (user.role || "user").slice(1)}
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
        </div>
        <p className="text-xs text-gray-500 truncate">{user.email}</p>
        {user.department && (
          <p className="text-[11px] text-gray-400 truncate">
            {user.department}
          </p>
        )}
      </div>
      {/* Stats + Actions */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {(user._count?.reservations ?? 0) > 0 && (
          <span className="text-[10px] bg-rose-50 text-rose-600 px-2 py-0.5 rounded-full border border-rose-100">
            {user._count!.reservations} request
            {user._count!.reservations !== 1 ? "s" : ""}
          </span>
        )}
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
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gray-300/50 hover:[&::-webkit-scrollbar-thumb]:bg-gray-400 [&::-webkit-scrollbar-thumb]:rounded-full">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Fill in the user's information below.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label>Full Name *</Label>
              <Input
                value={formData.name}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="e.g. Maria Santos"
              />
            </div>
            <div className="col-span-2">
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
            <div>
              <Label>Role *</Label>
              <Select
                value={formData.role}
                disabled={isRoleLocked}
                onValueChange={(v) =>
                  setFormData((p) => ({ ...p, role: v, subtype: "" }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r.charAt(0).toUpperCase() + r.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Department</Label>
              <Select
                value={formData.department || "_none"}
                onValueChange={(v) =>
                  setFormData((p) => ({
                    ...p,
                    department: v === "_none" ? "" : v,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select department..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">— Select Department —</SelectItem>
                  {Array.from(
                    new Set([
                      ...DEPARTMENT_OPTIONS,
                      ...(formData.department ? [formData.department] : []),
                    ]),
                  ).map((dept) => (
                    <SelectItem key={dept} value={dept}>
                      {dept}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {formData.role === "student" && (
              <div>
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
              <div className="col-span-2">
                <Label>Subtype / Position</Label>
                <Select
                  value={formData.subtype || "_none"}
                  onValueChange={(v) =>
                    setFormData((p) => ({
                      ...p,
                      subtype: v === "_none" ? "" : v,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select subtype..." />
                  </SelectTrigger>
                  <SelectContent>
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
            <div className="col-span-2">
              <Label>
                {editUser ? "New Password (leave blank to keep)" : "Password *"}
              </Label>
              <Input
                type="password"
                value={formData.password}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, password: e.target.value }))
                }
                placeholder={editUser ? "••••••••" : "At least 6 characters"}
              />
            </div>
          </div>
          <div className="flex gap-2 pt-2">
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
          </div>
        </CardHeader>
        <CardContent>
          {displayedRecentUsers.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              {listFilter === "pending"
                ? "No accounts pending verification in your scope."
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

      {/* ══════════════════════════════════════════════
 CATEGORY FILTER MODAL
 ══════════════════════════════════════════════ */}
      <Dialog
        open={!!categoryModal}
        onOpenChange={() => setCategoryModal(null)}
      >
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col">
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
