import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Checkbox } from "./ui/checkbox";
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
import { Building2, Edit2, Plus, Search, ShieldCheck, UserCheck, Users } from "lucide-react";
import { toast } from "sonner";
import type { User } from "../App";
import { fetchWithAuth } from "../lib/apiClient";
import {
  ACCREDITED_ORGANIZATIONS,
  OFFICER_POSITIONS,
  ORG_CATEGORIES,
  canManageOrgDirectory,
} from "../lib/accreditedOrgs";
import { OSA_ADVISER_FALLBACK, type AccreditedOrgRecord } from "../lib/accreditedOrgsData";

interface CandidateUser {
  id: string;
  name: string;
  email: string;
  department?: string | null;
  subtype?: string | null;
  idNumber?: string | null;
}

interface OrgDirectoryPanelProps {
  currentUser: User;
  onDirectoryUpdated?: () => void;
}

const ORG_DEPARTMENT_OPTIONS = [
  "Office of Student Affairs",
  "College of Engineering and Architecture (CEA)",
  "School of Computer and Information Sciences (SCIS)",
  "School of Business and Accountancy (SBA)",
  "School of Social and Natural Sciences (SSNS)",
  "School of Nursing and Allied Health Sciences (SNAHS)",
  "School of Teacher Education (STED)",
  "College of Criminal Justice Education (CCJE)",
  "School of Law",
  "Senior High School",
  "Junior High School",
  "Elementary",
];

const EMPTY_FORM: AccreditedOrgRecord = {
  name: "",
  category: "Academic",
  department: "Office of Student Affairs",
  presidentName: "",
  presidentEmail: "",
  presidentTitle: "President",
  adviserName: "",
  adviserEmail: "",
  adviserListed: true,
};

export function OrgDirectoryPanel({ currentUser, onDirectoryUpdated }: OrgDirectoryPanelProps) {
  const canManage = useMemo(() => canManageOrgDirectory(currentUser), [currentUser]);
  const [organizations, setOrganizations] = useState<AccreditedOrgRecord[]>(() =>
    ACCREDITED_ORGANIZATIONS.map((o) => ({
      name: o.name,
      category: o.category,
      department: o.department,
      presidentName: o.presidentName,
      presidentEmail: o.presidentEmail,
      presidentTitle: o.presidentTitle,
      adviserName: o.adviserListed ? o.adviserName : "",
      adviserEmail: o.adviserListed ? o.adviserEmail : "",
      adviserListed: o.adviserListed,
    })),
  );
  const [facultyCandidates, setFacultyCandidates] = useState<CandidateUser[]>([]);
  const [studentCandidates, setStudentCandidates] = useState<CandidateUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState<AccreditedOrgRecord>({ ...EMPTY_FORM });
  const [presidentSearch, setPresidentSearch] = useState("");
  const [adviserSearch, setAdviserSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const loadDirectory = async () => {
    try {
      const res = await fetchWithAuth("/api/organizations");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.organizations)) {
          setOrganizations(data.organizations);
        }
        if (Array.isArray(data.facultyCandidates)) {
          setFacultyCandidates(data.facultyCandidates);
        }
        if (Array.isArray(data.studentCandidates)) {
          setStudentCandidates(data.studentCandidates);
        }
      }
    } catch (e) {
      console.error("Failed to fetch /api/organizations:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canManage) {
      loadDirectory();
    } else {
      setLoading(false);
    }
  }, [canManage]);

  const filteredOrgs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return organizations.filter((org) => {
      if (categoryFilter !== "all" && org.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        org.name.toLowerCase().includes(q) ||
        org.department.toLowerCase().includes(q) ||
        org.presidentName.toLowerCase().includes(q) ||
        org.presidentEmail.toLowerCase().includes(q) ||
        (org.adviserName || "").toLowerCase().includes(q) ||
        (org.adviserEmail || "").toLowerCase().includes(q)
      );
    });
  }, [organizations, search, categoryFilter]);

  const filteredStudents = useMemo(() => {
    const q = presidentSearch.trim().toLowerCase();
    return studentCandidates
      .filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          (s.department || "").toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [studentCandidates, presidentSearch]);

  const filteredFaculty = useMemo(() => {
    const q = adviserSearch.trim().toLowerCase();
    return facultyCandidates
      .filter(
        (f) =>
          !q ||
          f.name.toLowerCase().includes(q) ||
          f.email.toLowerCase().includes(q) ||
          (f.department || "").toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [facultyCandidates, adviserSearch]);

  if (!canManage) return null;

  const openEdit = (org: AccreditedOrgRecord) => {
    setIsCreating(false);
    setForm({ ...org });
    setPresidentSearch("");
    setAdviserSearch("");
    setDialogOpen(true);
  };

  const openCreate = () => {
    setIsCreating(true);
    setForm({ ...EMPTY_FORM });
    setPresidentSearch("");
    setAdviserSearch("");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error("Please enter the organization name.");
      return;
    }
    if (!form.presidentName.trim() || !form.presidentEmail.trim()) {
      toast.error("Please specify the organization President / Head name and email.");
      return;
    }
    if (form.adviserListed && (!form.adviserName.trim() || !form.adviserEmail.trim())) {
      toast.error("Please specify the official Adviser name and email, or uncheck to use the OSA Director as Adviser of Record.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetchWithAuth("/api/organizations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to update organization directory.");
        return;
      }

      if (Array.isArray(data.organizations)) {
        setOrganizations(data.organizations);
      } else {
        await loadDirectory();
      }

      toast.success(
        isCreating
          ? `Added "${form.name.trim()}" to the OSA Accredited Organizations Directory.`
          : `Updated President & Adviser for "${form.name.trim()}".`,
      );
      if (Array.isArray(data.warnings)) {
        for (const w of data.warnings) {
          toast.info(w);
        }
      }

      setDialogOpen(false);
      onDirectoryUpdated?.();
    } catch (e) {
      console.error(e);
      toast.error("Network error while updating organization directory.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-gray-100">
      <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base text-gray-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#C41E3A]" />
              OSA Accredited Organizations Directory
            </CardTitle>
            <Badge className="bg-rose-50 text-[#C41E3A] border-rose-200 text-xs">
              <ShieldCheck className="w-3 h-3 mr-1" />
              OSA Director &amp; Global Admin Governance
            </Badge>
            <Badge variant="outline" className="text-xs text-gray-600">
              {organizations.length} Organizations
            </Badge>
          </div>
          <p className="text-xs text-gray-500">
            Update an organization&apos;s official Adviser or President here. Student reservation forms and Stage 1 approval routing lock automatically to these assignments.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={openCreate}
          className="h-8 bg-[#C41E3A] hover:bg-[#A01830] text-white text-xs"
        >
          <Plus className="w-3.5 h-3.5 mr-1.5" />
          Add Organization
        </Button>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search organization, president, adviser, or college..."
              className="pl-9 h-9 text-sm"
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-full sm:w-56 h-9 text-sm">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories ({organizations.length})</SelectItem>
              {ORG_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <div className="py-8 text-center text-sm text-gray-500">
            Loading accredited organizations directory...
          </div>
        ) : filteredOrgs.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-500 border border-dashed rounded-lg">
            No accredited organizations match your filter.
          </div>
        ) : (
          <div className="border border-gray-100 rounded-lg divide-y divide-gray-100 max-h-[420px] overflow-y-auto">
            {filteredOrgs.map((org) => {
              const usesOsaFallback = !org.adviserListed || !org.adviserName;
              const isUniWide = org.department.toLowerCase().includes("student affairs");
              return (
                <div
                  key={org.name}
                  className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-gray-50/70"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-gray-900">{org.name}</span>
                      <Badge variant="outline" className="text-[11px] bg-white">
                        {org.category}
                      </Badge>
                      <Badge
                        variant="secondary"
                        className="text-[11px] bg-zinc-100 text-zinc-700"
                      >
                        {isUniWide ? "University-wide (OSA)" : org.department}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-gray-600 pt-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Users className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">
                          <strong className="text-gray-800">{org.presidentTitle || "President"}:</strong>{" "}
                          {org.presidentName}{" "}
                          <span className="text-gray-400">({org.presidentEmail})</span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        {usesOsaFallback ? (
                          <span className="truncate text-amber-700 font-medium">
                            OSA Adviser of Record: {OSA_ADVISER_FALLBACK.name} ({OSA_ADVISER_FALLBACK.email})
                          </span>
                        ) : (
                          <span className="truncate">
                            <strong className="text-gray-800">Adviser:</strong> {org.adviserName}{" "}
                            <span className="text-gray-400">({org.adviserEmail})</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openEdit(org)}
                    className="h-8 text-xs shrink-0 self-start lg:self-center"
                  >
                    <Edit2 className="w-3.5 h-3.5 mr-1.5" />
                    Edit Officer / Adviser
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="w-[95vw] max-w-2xl sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-[#C41E3A]">
              {isCreating
                ? "Add Accredited Student Organization"
                : "Edit Organization Officer & Official Adviser"}
            </DialogTitle>
            <DialogDescription>
              Updates take effect immediately on Student Request Forms and Stage 1 Adviser Approvals.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="orgDirName">Organization Name</Label>
              <Input
                id="orgDirName"
                value={form.name}
                disabled={!isCreating}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Official organization name"
                className={!isCreating ? "bg-gray-100 text-gray-700" : ""}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={form.category}
                  onValueChange={(val) => setForm((prev) => ({ ...prev, category: val }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ORG_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>College / Scope</Label>
                <Select
                  value={form.department}
                  onValueChange={(val) => setForm((prev) => ({ ...prev, department: val }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ORG_DEPARTMENT_OPTIONS.map((dept) => (
                      <SelectItem key={dept} value={dept}>
                        {dept}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* President / Head Assignment */}
            <div className="p-3.5 rounded-lg border border-gray-200 bg-gray-50/70 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-sm font-semibold text-gray-900">
                  Organization President / Head
                </Label>
                <span className="text-[11px] text-gray-500">Pick existing student or type details</span>
              </div>

              {studentCandidates.length > 0 && (
                <div className="space-y-1.5">
                  <Input
                    value={presidentSearch}
                    onChange={(e) => setPresidentSearch(e.target.value)}
                    placeholder="Quick-pick student account by name or email..."
                    className="h-8 text-xs bg-white"
                  />
                  {presidentSearch.trim() && (
                    <div className="border rounded-md bg-white max-h-32 overflow-y-auto divide-y">
                      {filteredStudents.length === 0 ? (
                        <p className="p-2 text-xs text-gray-500">No matching student account</p>
                      ) : (
                        filteredStudents.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setForm((prev) => ({
                                ...prev,
                                presidentName: s.name,
                                presidentEmail: s.email,
                              }));
                              setPresidentSearch("");
                            }}
                            className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-rose-50 flex items-center justify-between gap-2"
                          >
                            <span className="font-medium text-gray-800">{s.name}</span>
                            <span className="text-gray-500 truncate">{s.email}</span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="orgPresName" className="text-xs">President Name</Label>
                  <Input
                    id="orgPresName"
                    value={form.presidentName}
                    onChange={(e) => setForm((prev) => ({ ...prev, presidentName: e.target.value }))}
                    className="bg-white h-9 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="orgPresTitle" className="text-xs">Position Title</Label>
                  <Select
                    value={
                      OFFICER_POSITIONS.includes(form.presidentTitle)
                        ? form.presidentTitle
                        : "President"
                    }
                    onValueChange={(val) => setForm((prev) => ({ ...prev, presidentTitle: val }))}
                  >
                    <SelectTrigger id="orgPresTitle" className="bg-white h-9 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["President", "Governor", "Editor-in-Chief", "Chairperson", ...OFFICER_POSITIONS.filter((p) => p !== "President")].map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="orgPresEmail" className="text-xs">President Email</Label>
                <Input
                  id="orgPresEmail"
                  type="email"
                  value={form.presidentEmail}
                  onChange={(e) => setForm((prev) => ({ ...prev, presidentEmail: e.target.value }))}
                  className="bg-white h-9 text-sm"
                />
              </div>
            </div>

            {/* Official Adviser Assignment */}
            <div className="p-3.5 rounded-lg border border-gray-200 bg-gray-50/70 space-y-3">
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="orgAdviserListed"
                  checked={form.adviserListed}
                  onCheckedChange={(c) =>
                    setForm((prev) => ({
                      ...prev,
                      adviserListed: c === true,
                    }))
                  }
                  className="mt-0.5"
                />
                <div>
                  <Label htmlFor="orgAdviserListed" className="text-sm font-semibold text-gray-900 cursor-pointer">
                    Organization has a designated Faculty Adviser
                  </Label>
                  <p className="text-xs text-gray-500">
                    Uncheck for Student Councils / Publication where OSA Director serves as Adviser of Record.
                  </p>
                </div>
              </div>

              {!form.adviserListed ? (
                <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Routed automatically to OSA Director <strong>{OSA_ADVISER_FALLBACK.name}</strong> ({OSA_ADVISER_FALLBACK.email}) as Adviser of Record.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {facultyCandidates.length > 0 && (
                    <div className="space-y-1.5">
                      <Input
                        value={adviserSearch}
                        onChange={(e) => setAdviserSearch(e.target.value)}
                        placeholder="Quick-pick faculty account by name or email..."
                        className="h-8 text-xs bg-white"
                      />
                      {adviserSearch.trim() && (
                        <div className="border rounded-md bg-white max-h-32 overflow-y-auto divide-y">
                          {filteredFaculty.length === 0 ? (
                            <p className="p-2 text-xs text-gray-500">No matching faculty account</p>
                          ) : (
                            filteredFaculty.map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => {
                                  setForm((prev) => ({
                                    ...prev,
                                    adviserName: f.name,
                                    adviserEmail: f.email,
                                  }));
                                  setAdviserSearch("");
                                }}
                                className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-rose-50 flex items-center justify-between gap-2"
                              >
                                <span className="font-medium text-gray-800">{f.name}</span>
                                <span className="text-gray-500 truncate">{f.email}</span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label htmlFor="orgAdvName" className="text-xs">Adviser Name</Label>
                      <Input
                        id="orgAdvName"
                        value={form.adviserName}
                        onChange={(e) => setForm((prev) => ({ ...prev, adviserName: e.target.value }))}
                        className="bg-white h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="orgAdvEmail" className="text-xs">Adviser Email</Label>
                      <Input
                        id="orgAdvEmail"
                        type="email"
                        value={form.adviserEmail}
                        onChange={(e) => setForm((prev) => ({ ...prev, adviserEmail: e.target.value }))}
                        className="bg-white h-9 text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="bg-[#C41E3A] hover:bg-[#A01830] text-white"
              >
                {saving ? "Saving..." : "Save Directory Changes"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
