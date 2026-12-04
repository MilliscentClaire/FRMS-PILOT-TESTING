import { getRoleLabel } from "../lib/roleLabels";
import { fetchWithAuth } from "../lib/apiClient";
import { PageHeader } from "./PageHeader";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Separator } from "./ui/separator";
import {
  User,
  Mail,
  Phone,
  Building2,
  Users as UsersIcon,
  Briefcase,
  Edit2,
  Save,
  X,
  Hash,
  AlertTriangle,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import type { User as UserType } from "../App";

interface ProfileProps {
  currentUser: UserType;
}

export function Profile({ currentUser }: ProfileProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Initialize form state
  const [profileData, setProfileData] = useState({
    name: currentUser.name,
    email: currentUser.email,
    department: currentUser.department || "",
    idNumber: currentUser.idNumber || "",
    subtype: currentUser.subtype || "",
    phone: currentUser.phone || "",
    organizations: (() => {
      try {
        if (currentUser.organizations) {
          const parsed = JSON.parse(currentUser.organizations);
          return Array.isArray(parsed) ? parsed.join(", ") : "";
        }
      } catch (e) {
        return currentUser.organizations || "";
      }
      return "";
    })(),
  });

  const handleSave = async () => {
    if (profileData.phone.trim() && !/^09\d{9}$/.test(profileData.phone.trim())) {
      toast.error("Contact number must be a valid 11-digit Philippine mobile number starting with 09 (e.g. 09171234567).");
      return;
    }
    setIsSaving(true);
    try {
      let finalOrgs = null;
      if (profileData.organizations.trim() !== "") {
        const orgList = profileData.organizations
          .split(",")
          .map((o) => o.trim())
          .filter((o) => o.length > 0);
        finalOrgs = JSON.stringify(orgList);
      }

      const payload: any = {
        id: currentUser.id,
        phone: profileData.phone,
        organizations: finalOrgs,
      };

      // Only admins can change restricted fields
      if (currentUser.role === "admin") {
        payload.name = profileData.name;
        payload.email = profileData.email;
        payload.department = profileData.department;
        payload.idNumber = profileData.idNumber;
        payload.subtype = profileData.subtype;
      }

      const res = await fetchWithAuth("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error("Failed to update profile");
      }

      toast.success("Profile updated successfully!", {
        description: "Your changes have been saved.",
      });
      setIsEditing(false);

      // Update local storage if needed to refresh App state (optional)
      setTimeout(() => window.location.reload(), 1500);
    } catch (error) {
      console.error(error);
      toast.error("Could not save changes. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    // Reset to original data
    setProfileData({
      name: currentUser.name,
      email: currentUser.email,
      department: currentUser.department || "",
      idNumber: currentUser.idNumber || "",
      subtype: currentUser.subtype || "",
      phone: currentUser.phone || "",
      organizations: (() => {
        try {
          if (currentUser.organizations) {
            const parsed = JSON.parse(currentUser.organizations);
            return Array.isArray(parsed) ? parsed.join(", ") : "";
          }
        } catch (e) {
          return currentUser.organizations || "";
        }
        return "";
      })(),
    });
    setIsEditing(false);
  };

  const canEditRestricted = currentUser.role === "admin";

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast.error("Please fill in all password fields.");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      toast.error("New password must be different from your current password.");
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await fetchWithAuth("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to update password.");
        return;
      }
      toast.success("Password updated successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowCurrentPw(false);
      setShowNewPw(false);
      setShowConfirmPw(false);
    } catch {
      toast.error("Network error while updating password.");
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader
          title="My Profile"
          subtitle="Manage your personal information and contact details"
        />
        {!isEditing ? (
          <Button
            onClick={() => setIsEditing(true)}
            className="bg-[#C41E3A] hover:bg-[#8B1538]"
          >
            <Edit2 className="w-4 h-4 mr-2" />
            Edit Profile
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button onClick={handleCancel} variant="outline">
              <X className="w-4 h-4 mr-2" /> Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={isSaving}
              className="bg-green-600 hover:bg-green-700"
            >
              <Save className="w-4 h-4 mr-2" />{" "}
              {isSaving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="w-5 h-5 text-[#C41E3A]" />
            Personal Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {isEditing && !canEditRestricted && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-lg text-sm flex gap-3 items-start">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
              <p>
                <strong>Restricted Fields:</strong> Name, Email, Department, and
                Position are locked after registration. To change these core
                identity fields, please contact the GBMO Administrator. You can
                freely update your Organizations and Phone Number.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label htmlFor="name">Full Name</Label>
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-gray-400" />
                <Input
                  id="name"
                  value={profileData.name}
                  onChange={(e) =>
                    setProfileData({ ...profileData, name: e.target.value })
                  }
                  disabled={!isEditing || !canEditRestricted}
                  className={
                    !isEditing || !canEditRestricted
                      ? "bg-gray-100 text-gray-600 font-medium border-gray-200"
                      : ""
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-gray-400" />
                <Input
                  id="email"
                  type="email"
                  value={profileData.email}
                  onChange={(e) =>
                    setProfileData({ ...profileData, email: e.target.value })
                  }
                  disabled={!isEditing || !canEditRestricted}
                  className={
                    !isEditing || !canEditRestricted
                      ? "bg-gray-100 text-gray-600 font-medium border-gray-200"
                      : ""
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="department">Department / College</Label>
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-gray-400" />
                <Input
                  id="department"
                  value={profileData.department}
                  onChange={(e) =>
                    setProfileData({
                      ...profileData,
                      department: e.target.value,
                    })
                  }
                  disabled={!isEditing || !canEditRestricted}
                  className={
                    !isEditing || !canEditRestricted
                      ? "bg-gray-100 text-gray-600 font-medium border-gray-200"
                      : ""
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="subtype">Role / Position</Label>
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-gray-400" />
                <Input
                  id="subtype"
                  value={profileData.subtype || "N/A"}
                  onChange={(e) =>
                    setProfileData({ ...profileData, subtype: e.target.value })
                  }
                  disabled={!isEditing || !canEditRestricted}
                  className={
                    !isEditing || !canEditRestricted
                      ? "bg-gray-100 text-gray-600 font-medium border-gray-200"
                      : ""
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="idNumber">ID Number</Label>
              <div className="flex items-center gap-2">
                <Hash className="w-4 h-4 text-gray-400" />
                <Input
                  id="idNumber"
                  value={profileData.idNumber || "N/A"}
                  onChange={(e) =>
                    setProfileData({ ...profileData, idNumber: e.target.value })
                  }
                  disabled={!isEditing || !canEditRestricted}
                  className={
                    !isEditing || !canEditRestricted
                      ? "bg-gray-100 text-gray-600 font-medium border-gray-200"
                      : ""
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Contact Number</Label>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-gray-400" />
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={11}
                  value={profileData.phone}
                  onChange={(e) =>
                    setProfileData({
                      ...profileData,
                      phone: e.target.value.replace(/\D/g, "").slice(0, 11),
                    })
                  }
                  disabled={!isEditing}
                  placeholder="09XXXXXXXXX (11 digits)"
                  className={!isEditing ? "bg-gray-50" : ""}
                />
              </div>
            </div>
          </div>

          <Separator />

          {(currentUser.role === "student" ||
            currentUser.role === "faculty") && (
            <div className="space-y-2">
              <Label htmlFor="organizations">
                Organizations / Affiliations
              </Label>
              <div className="flex items-center gap-2">
                <UsersIcon className="w-4 h-4 text-gray-400" />
                <Input
                  id="organizations"
                  value={profileData.organizations}
                  onChange={(e) =>
                    setProfileData({
                      ...profileData,
                      organizations: e.target.value,
                    })
                  }
                  disabled={!isEditing}
                  className={!isEditing ? "bg-gray-50" : ""}
                  placeholder="e.g., CS Council, Glee Club, Red Cross"
                />
              </div>
              <p className="text-xs text-gray-500">
                List all organizations you are a member of, separated by commas.
                These will appear as booking options.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Account Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="flex justify-between border-b pb-2 border-gray-100">
              <span className="text-gray-500">Account Role:</span>
              <span className="font-medium text-gray-900">
                {getRoleLabel(currentUser)}
              </span>
            </div>
            <div className="flex justify-between border-b pb-2 border-gray-100">
              <span className="text-gray-500">System ID:</span>
              <span className="font-mono text-xs text-gray-400">
                {currentUser.id}
              </span>
            </div>
            <div className="flex justify-between border-b pb-2 border-gray-100">
              <span className="text-gray-500">Verification Status:</span>
              <span className="text-green-600 font-bold bg-green-50 px-2 py-0.5 rounded text-xs border border-green-200">
                Verified by Admin
              </span>
            </div>
            <div className="flex justify-between border-b pb-2 border-gray-100">
              <span className="text-gray-500">Member Since:</span>
              <span className="font-medium text-gray-900">
                {currentUser.createdAt
                  ? new Date(currentUser.createdAt).toLocaleDateString(
                      "en-US",
                      { month: "long", year: "numeric" },
                    )
                  : "May 2026"}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {!currentUser.isEndorsed && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#C41E3A]" />
              Security &amp; Change Password
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <p className="text-sm text-gray-600">
                If your account was created with a temporary password, update it here to keep your account secure.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="current-password">Current Password</Label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      id="current-password"
                      type={showCurrentPw ? "text" : "password"}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      className="pl-9 pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw((p) => !p)}
                      aria-label={showCurrentPw ? "Hide current password" : "Show current password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    >
                      {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="new-password">New Password</Label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      id="new-password"
                      type={showNewPw ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="pl-9 pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((p) => !p)}
                      aria-label={showNewPw ? "Hide new password" : "Show new password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirm-new-password">Confirm New Password</Label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      id="confirm-new-password"
                      type={showConfirmPw ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="pl-9 pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw((p) => !p)}
                      aria-label={showConfirmPw ? "Hide confirm password" : "Show confirm password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    >
                      {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={isChangingPassword}
                  className="bg-[#C41E3A] hover:bg-[#8B1538]"
                >
                  {isChangingPassword ? "Updating..." : "Update Password"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
