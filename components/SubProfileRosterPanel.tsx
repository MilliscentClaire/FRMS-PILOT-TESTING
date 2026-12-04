import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Contact,
  Edit2,
  Eye,
  Lock,
  Plus,
  Search,
  Trash2,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import type { User } from "../App";
import { fetchWithAuth } from "../lib/apiClient";
import { ACCREDITED_ORGANIZATIONS } from "../lib/accreditedOrgs";
import {
  getRosterAccess,
  ROSTER_POSITION_SUGGESTIONS,
  type RosterScopeType,
} from "../lib/rosterScopes";

export interface RosterMemberItem {
  id: string;
  scopeType: RosterScopeType | string;
  scopeName: string;
  fullName: string;
  position: string;
  email?: string | null;
  idNumber?: string | null;
  contactNo?: string | null;
  notes?: string | null;
  isActive: boolean;
  addedByName?: string | null;
  addedByEmail?: string | null;
}

interface SubProfileRosterPanelProps {
  currentUser: User;
}

const EMPTY_MEMBER_FORM = {
  scopeName: "",
  fullName: "",
  position: "",
  email: "",
  idNumber: "",
  contactNo: "",
  notes: "",
};

const CUSTOM_POSITION_VALUE = "__custom__";

const SCOPE_LABELS: Record<string, string> = {
  org: "Organization",
  department: "Department",
  unit: "Service Unit",
};

function buildDirectoryPreview(
  scopeType: RosterScopeType | "all" | null,
  scopeNames: string[],
): RosterMemberItem[] {
  const list = ACCREDITED_ORGANIZATIONS.filter((org) => {
    if (scopeType === "all") return true;
    if (scopeType === "org") {
      return scopeNames.some(
        (n) => n.toLowerCase() === org.name.toLowerCase(),
      );
    }
    if (scopeType === "department") {
      return scopeNames.some(
        (n) => n.toLowerCase() === org.department.toLowerCase(),
      );
    }
    return false;
  });

  return list.map((org, idx) => ({
    id: `preview-${idx}`,
    scopeType: "org",
    scopeName: org.name,
    fullName: org.presidentName,
    position: org.presidentTitle || "President",
    email: org.presidentEmail,
    notes: "Directory preview (from OSA 2026-2027 Masterlist)",
    isActive: true,
    addedByName: "OSA Directory",
  }));
}

/**
 * Sub-Profile Member Roster Panel:
 * Each Organization Adviser, Dean, or Unit Head can add/edit/remove members under their own
 * organization, department, or unit with roles & details (used for liability).
 * GBMO / VPAA / OSA Director can view all sub-profile rosters read-only without editing directly.
 */
export function SubProfileRosterPanel({ currentUser }: SubProfileRosterPanelProps) {
  const access = useMemo(() => getRosterAccess(currentUser), [currentUser]);
  const [members, setMembers] = useState<RosterMemberItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [usingPreview, setUsingPreview] = useState(false);

  const [search, setSearch] = useState("");
  const [scopeTypeFilter, setScopeTypeFilter] = useState<string>("all");
  const [scopeNameFilter, setScopeNameFilter] = useState<string>("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<RosterMemberItem | null>(null);
  const [form, setForm] = useState({ ...EMPTY_MEMBER_FORM });
  const [isCustomPosition, setIsCustomPosition] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RosterMemberItem | null>(null);

  const loadRoster = async () => {
    if (access.mode === "none") {
      setLoading(false);
      return;
    }
    try {
      const res = await fetchWithAuth("/api/roster");
      if (res.ok) {
        const data = await res.json();
        const rows = Array.isArray(data?.members) ? data.members : [];
        if (rows.length > 0 || access.mode === "edit") {
          setMembers(rows);
          setUsingPreview(false);
          return;
        }
      }
      // Fallback preview so UI remains informative before DB push / in offline tests
      const preview = buildDirectoryPreview(access.scopeType, access.scopeNames);
      setMembers(preview);
      setUsingPreview(preview.length > 0);
    } catch {
      const preview = buildDirectoryPreview(access.scopeType, access.scopeNames);
      setMembers(preview);
      setUsingPreview(preview.length > 0);
    } finally {
      setLoading(false);
    }
  };

  const scopeNamesKey = access.scopeNames.join("|");

  useEffect(() => {
    loadRoster();
  }, [currentUser.id, access.mode, scopeNamesKey]);

  const isEditMode = access.mode === "edit";
  const isViewOnly = access.mode === "view";

  const availableScopeNames = useMemo(() => {
    const names = new Set<string>(access.scopeNames);
    members.forEach((m) => {
      if (scopeTypeFilter === "all" || m.scopeType === scopeTypeFilter) {
        names.add(m.scopeName);
      }
    });
    return Array.from(names).filter(Boolean).sort();
  }, [access.scopeNames, members, scopeTypeFilter]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (scopeTypeFilter !== "all" && m.scopeType !== scopeTypeFilter) return false;
      if (scopeNameFilter !== "all" && m.scopeName !== scopeNameFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q) ||
        m.scopeName.toLowerCase().includes(q) ||
        (m.email || "").toLowerCase().includes(q) ||
        (m.idNumber || "").toLowerCase().includes(q)
      );
    });
  }, [members, scopeTypeFilter, scopeNameFilter, search]);

  const positionSuggestions = useMemo(() => {
    if (access.scopeType && access.scopeType !== "all") {
      return ROSTER_POSITION_SUGGESTIONS[access.scopeType] || [];
    }
    return ROSTER_POSITION_SUGGESTIONS.unit;
  }, [access.scopeType]);

  if (access.mode === "none") return null;

  const openAddDialog = () => {
    setEditingMember(null);
    setIsCustomPosition(false);
    setForm({
      ...EMPTY_MEMBER_FORM,
      scopeName: access.scopeNames[0] || "",
      position: "",
    });
    setDialogOpen(true);
  };

  const openEditDialog = (m: RosterMemberItem) => {
    setEditingMember(m);
    setIsCustomPosition(Boolean(m.position && !positionSuggestions.includes(m.position)));
    setForm({
      scopeName: m.scopeName,
      fullName: m.fullName,
      position: m.position,
      email: m.email || "",
      idNumber: m.idNumber || "",
      contactNo: m.contactNo || "",
      notes: m.notes || "",
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.fullName.trim() || !form.position.trim()) {
      toast.error("Full name and role / position are required.");
      return;
    }
    if (!form.scopeName.trim()) {
      toast.error("Please choose your organization / department / unit scope.");
      return;
    }
    if (form.contactNo.trim() && !/^09\d{9}$/.test(form.contactNo.trim())) {
      toast.error("Contact number must be a valid 11-digit Philippine mobile number starting with 09 (e.g. 09171234567).");
      return;
    }
    setSaving(true);
    try {
      const method = editingMember ? "PATCH" : "POST";
      const payload = editingMember
        ? { id: editingMember.id, ...form }
        : { ...form };
      const res = await fetchWithAuth("/api/roster", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to save sub-profile member.");
        return;
      }
      toast.success(
        editingMember
          ? `${data.fullName} updated in your roster.`
          : `${data.fullName} added to your roster.`,
      );
      setDialogOpen(false);
      setEditingMember(null);
      loadRoster();
    } catch {
      toast.error("Network error while saving member.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetchWithAuth("/api/roster", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deleteTarget.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to remove member.");
        return;
      }
      toast.success(`${deleteTarget.fullName} removed from roster.`);
      setDeleteTarget(null);
      loadRoster();
    } catch {
      toast.error("Network error while removing member.");
    }
  };

  return (
    <Card className="border-gray-200 shadow-sm">
      <CardHeader className="pb-3 space-y-3">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <CardTitle className="text-base text-gray-900 flex items-center gap-2 flex-wrap">
              <UsersRound className="w-4 h-4 text-[#C41E3A]" />
              {access.title || "Sub-Profile Member Roster"}
              {isEditMode ? (
                <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px]">
                  Editable — Your Sub-Profile Scope
                </Badge>
              ) : (
                <Badge className="bg-amber-100 text-amber-800 border border-amber-200 text-[11px] inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" /> View Only
                </Badge>
              )}
            </CardTitle>
            <p className="text-xs text-gray-500 mt-1">{access.description}</p>
          </div>

          {isEditMode && (
            <Button
              size="sm"
              onClick={openAddDialog}
              disabled={access.scopeNames.length === 0}
              className="bg-[#C41E3A] hover:bg-[#A01830]"
            >
              <Plus className="w-4 h-4 mr-1.5" /> Add Member
            </Button>
          )}
        </div>

        {isViewOnly && (
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
            <Eye className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>View Only — GBMO / Admin Cannot Edit Sub-Profile Rosters Directly.</strong>{" "}
              Each Organization Adviser, College Dean, or Unit Head maintains their own members and
              assigned crew details. {usingPreview && "(Showing OSA 2026-2027 directory preview.)"}
            </div>
          </div>
        )}

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member name, role, org, or unit..."
              className="pl-9 h-9 text-sm"
            />
          </div>

          {isViewOnly && (
            <Select
              value={scopeTypeFilter}
              onValueChange={(v) => {
                setScopeTypeFilter(v);
                setScopeNameFilter("all");
              }}
            >
              <SelectTrigger className="w-[165px] h-9 text-xs">
                <SelectValue placeholder="Scope type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Scopes</SelectItem>
                <SelectItem value="org">Organizations</SelectItem>
                <SelectItem value="department">Departments</SelectItem>
                <SelectItem value="unit">Service Units</SelectItem>
              </SelectContent>
            </Select>
          )}

          {availableScopeNames.length > 1 && (
            <Select value={scopeNameFilter} onValueChange={setScopeNameFilter}>
              <SelectTrigger className="w-[240px] h-9 text-xs">
                <SelectValue placeholder="All organizations / units" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All ({availableScopeNames.length})</SelectItem>
                {availableScopeNames.map((n) => (
                  <SelectItem key={n} value={n}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="py-6 text-center text-xs text-gray-500">
            Loading sub-profile roster...
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-400 flex flex-col items-center gap-2">
            <Contact className="w-8 h-8 opacity-40" />
            <p>
              {isEditMode
                ? 'No members recorded under your scope yet. Click "Add Member" to register officers or staff.'
                : "No roster members match your current filter."}
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
            {filteredMembers.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg border border-gray-100 bg-white hover:border-gray-200 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm text-gray-900">{m.fullName}</span>
                    <Badge className="bg-red-50 text-[#991B1B] border border-red-200 text-[11px]">
                      {m.position}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] text-gray-600">
                      {SCOPE_LABELS[m.scopeType] || m.scopeType}: {m.scopeName}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap text-xs text-gray-500 mt-0.5">
                    {m.email && <span>{m.email}</span>}
                    {m.idNumber && <span>ID: {m.idNumber}</span>}
                    {m.contactNo && <span>Contact: {m.contactNo}</span>}
                    {m.notes && <span className="italic text-gray-400">"{m.notes}"</span>}
                  </div>
                </div>

                {isEditMode && !usingPreview ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-blue-600 hover:bg-blue-50"
                      onClick={() => openEditDialog(m)}
                      title="Edit member"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-red-500 hover:bg-red-50"
                      onClick={() => setDeleteTarget(m)}
                      title="Remove member"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ) : (
                  <Badge className="bg-gray-100 text-gray-600 border border-gray-200 text-[10px] shrink-0 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Owner-Managed
                  </Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {/* Add / Edit Member Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingMember ? `Edit Member — ${editingMember.fullName}` : "Add Sub-Profile Member"}
            </DialogTitle>
            <DialogDescription>
              Members added here belong to your managed organization, department, or unit roster.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            {access.scopeNames.length > 1 ? (
              <div>
                <Label>Organization / Unit Scope *</Label>
                <Select
                  value={form.scopeName}
                  onValueChange={(v) => setForm((p) => ({ ...p, scopeName: v }))}
                  disabled={!!editingMember}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose scope..." />
                  </SelectTrigger>
                  <SelectContent>
                    {access.scopeNames.map((n) => (
                      <SelectItem key={n} value={n}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div>
                <Label>Scope</Label>
                <Input value={form.scopeName} disabled className="bg-gray-50" />
              </div>
            )}

            <div>
              <Label>Full Name *</Label>
              <Input
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="e.g. Juan Dela Cruz"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Role / Position *</Label>
              <Select
                value={
                  isCustomPosition
                    ? CUSTOM_POSITION_VALUE
                    : positionSuggestions.includes(form.position)
                      ? form.position
                      : undefined
                }
                onValueChange={(v) => {
                  if (v === CUSTOM_POSITION_VALUE) {
                    setIsCustomPosition(true);
                    setForm((p) => ({
                      ...p,
                      position: positionSuggestions.includes(p.position) ? "" : p.position,
                    }));
                  } else {
                    setIsCustomPosition(false);
                    setForm((p) => ({ ...p, position: v }));
                  }
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a role / position..." />
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-64">
                  <SelectItem
                    value={CUSTOM_POSITION_VALUE}
                    className="font-medium text-[#C41E3A]"
                  >
                    + Custom Role (Enter your own)...
                  </SelectItem>
                  {positionSuggestions.map((pos) => (
                    <SelectItem key={pos} value={pos}>
                      {pos}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isCustomPosition ? (
                <Input
                  value={form.position}
                  onChange={(e) => setForm((p) => ({ ...p, position: e.target.value }))}
                  placeholder="Enter custom role / position (e.g. Project Lead, Sports Head)"
                  autoFocus
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomPosition(true);
                    setForm((p) => ({
                      ...p,
                      position: positionSuggestions.includes(p.position) ? "" : p.position,
                    }));
                  }}
                  className="text-xs text-[#C41E3A] hover:underline mt-1"
                >
                  Role not listed? Enter a custom role
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Email</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="name@unc.edu.ph"
                />
              </div>
              <div>
                <Label>ID Number</Label>
                <Input
                  value={form.idNumber}
                  onChange={(e) => setForm((p) => ({ ...p, idNumber: e.target.value }))}
                  placeholder="e.g. 24-12345"
                />
              </div>
            </div>

            <div>
              <Label>Contact Number</Label>
              <Input
                type="tel"
                inputMode="numeric"
                maxLength={11}
                value={form.contactNo}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    contactNo: e.target.value.replace(/\D/g, "").slice(0, 11),
                  }))
                }
                placeholder="09XXXXXXXXX (11 digits)"
              />
            </div>

            <div>
              <Label>Shift / Liability Notes</Label>
              <Input
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="e.g. Shift hours, lab assignment, or officer term"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 bg-[#C41E3A] hover:bg-[#A01830]"
              >
                {saving ? "Saving..." : editingMember ? "Update Member" : "Add Member"}
              </Button>
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="flex-1">
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-red-600">Remove Roster Member</DialogTitle>
            <DialogDescription>
              Remove <strong>{deleteTarget?.fullName}</strong> from{" "}
              <strong>{deleteTarget?.scopeName}</strong>?
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 pt-2">
            <Button onClick={handleDelete} className="flex-1 bg-red-600 hover:bg-red-700">
              Remove
            </Button>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} className="flex-1">
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
