import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
import { useState, useEffect } from "react";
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
    { value: "venue_coordinator", label: "Venue Coordinator" },
    { value: "sports_development_office", label: "Sports Development Office (Sports Palace)" },
    { value: "safety_officer", label: "Safety Officer" },
    { value: "technical", label: "Technical Staff" },
    { value: "ict_head", label: "ICT Head (Resource Manager)" },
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
    { value: "sac", label: "Dean of Student Affairs (SAC)" },
    { value: "dean", label: "Dean / Principal" },
  ],
  guest: [{ value: "external_client", label: "External Client" }],
};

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

export function UserManagement({ currentUser: _ }: UserManagementProps) {
  const [allUsers, setAllUsers] = useState<DBUser[]>([]);
  const [loading, setLoading] = useState(true);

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

  const recentUsers = [...allUsers]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 12);

  const countByRole = (role: string) =>
    allUsers.filter((u) => u.role === role).length;

  // Category modal data
  const categoryUsers = allUsers
    .filter((u) => u.role === categoryModal)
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
      allUsers
        .filter((u) => u.role === categoryModal && u.department)
        .map((u) => u.department!),
    ),
  ].sort();

  // Form handlers
  const openAdd = () => {
    setFormData({ ...EMPTY_FORM });
    setIsAddOpen(true);
  };
  const openEdit = (user: DBUser) => {
    setEditUser(user);
    setFormData({
      name: user.name,
      email: user.email,
      role: user.role,
      subtype: user.subtype || "",
      department: user.department || "",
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

  const handleVerify = async (user: DBUser) => {
    try {
      const res = await fetchWithAuth("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id, isVerified: true }),
      });
      if (res.ok) {
        toast.success(`${user.name} has been verified`);
        fetchUsers();
      } else {
        const d = await res.json();
        toast.error(d.error || "Failed to verify");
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
            {(user.role || "user").charAt(0).toUpperCase() +
              (user.role || "user").slice(1)}
          </span>
          {user.subtype && (
            <span className="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full border border-gray-200">
              {getSubtypeLabel(user.role || "", user.subtype) || user.subtype}
            </span>
          )}
          {!user.isVerified && (
            <span className="text-[10px] bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full border border-yellow-200 flex items-center gap-1 font-bold">
              <AlertTriangle className="w-3 h-3" /> Pending Verification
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
        {showActions && (
          <>
            {!user.isVerified && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2 text-green-600 hover:text-green-700 hover:bg-green-50 border-green-200 text-xs font-semibold"
                onClick={() => handleVerify(user)}
              >
                Verify
              </Button>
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
            {SUBTYPE_MAP[formData.role] && (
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
                    {SUBTYPE_MAP[formData.role].map((s) => (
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
              User Management
            </span>
          }
          subtitle={`${allUsers.length} total accounts · Click a category to view filtered list`}
        />
        <Button onClick={openAdd} className="bg-[#C41E3A] hover:bg-[#A01830]">
          <Plus className="w-4 h-4 mr-2" /> Add User
        </Button>
      </div>

      {/* Category Quick-Filter Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {CATEGORY_BUTTONS.map((cat) => {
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
        })}
      </div>

      {/* Summary Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="border-gray-100">
          <CardContent className="pt-4 pb-4">
            <p className="text-xs text-gray-500 uppercase tracking-wider">
              Total Users
            </p>
            <p className="text-3xl font-bold text-gray-900 mt-1">
              {allUsers.length}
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

      {/* Recent Users */}
      <Card className="border-gray-100">
        <CardHeader className="pb-3">
          <CardTitle className="text-base text-gray-800 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#C41E3A]" /> Recently Added Users
          </CardTitle>
        </CardHeader>
        <CardContent>
          {recentUsers.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              No users yet. Click "Add User" to get started.
            </div>
          ) : (
            <div className="space-y-2">
              {recentUsers.map((u) => (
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
              {categoryModal &&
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
                })()}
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
                  No {categoryModal}s found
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
              {categoryUsers.length} of{" "}
              {allUsers.filter((u) => u.role === categoryModal).length}{" "}
              {categoryModal}s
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
