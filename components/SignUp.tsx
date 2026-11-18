import { fetchWithAuth } from "../lib/apiClient";
import { useState } from "react";
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  Briefcase,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import imgSeal from "../imports/asset/seal.png";
import imgCover from "../imports/asset/cover.jpg";
import {
  ACCREDITED_ORGANIZATIONS,
  OFFICER_POSITIONS,
} from "../lib/accreditedOrgs";

interface SignUpProps {
  onSignUpComplete: () => void;
  onNavigateToLogin: () => void;
}

const SUBTYPE_MAP: Record<string, { label: string; value: string }[]> = {
  admin: [
    { value: "gbmo", label: "GBMO (General Business & Management Office)" },
    { value: "vp_administration", label: "VP for Administration" },
  ],
  staff: [
    { value: "head_of_staff", label: "Head/Supervisor of Staff" },
    { value: "accountant", label: "Chief Financial Officer" },
    { value: "venue_coordinator", label: "Venue Coordinator" },
    { value: "safety_officer", label: "Safety Officer" },
    { value: "technical", label: "Technical Staff" },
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
};

const DEPARTMENTS = [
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
  "External Organization",
  "Unassigned",
  "Others",
];

export function SignUp({ onSignUpComplete, onNavigateToLogin }: SignUpProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<"student" | "faculty" | "staff" | "guest">(
    "student",
  );
  const [subtype, setSubtype] = useState("");
  const [department, setDepartment] = useState("");
  const [organizations, setOrganizations] = useState("");
  const [selectedOrg, setSelectedOrg] = useState("");
  const [officerPosition, setOfficerPosition] = useState("President");
  const [idNumber, setIdNumber] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const isInternal = ["student", "faculty", "staff"].includes(role);
    if (isInternal && !email.toLowerCase().endsWith("@unc.edu.ph")) {
      toast.error("Invalid Email Domain", {
        description: `As a ${role}, you must use a valid @unc.edu.ph university email address.`,
      });
      return;
    }

    if (role === "guest" && email.toLowerCase().endsWith("@unc.edu.ph")) {
      toast.error("Invalid Guest Email", {
        description: "Guest users should use a non-university email address.",
      });
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (password.length < 6) {
      toast.error("Password must be at least 6 characters long");
      return;
    }

    setIsSubmitting(true);

    try {
      let finalDepartment = department;
      if (role === "guest") finalDepartment = "External Organization";
      if (!finalDepartment) finalDepartment = "Unassigned";

      let finalOrgs = null;
      if (role === "student" && selectedOrg) {
        const orgLabel =
          selectedOrg === "Other"
            ? organizations.trim()
            : `${selectedOrg} (${officerPosition})`;
        if (orgLabel) finalOrgs = JSON.stringify([orgLabel]);
      } else if (organizations.trim() !== "") {
        const orgList = organizations
          .split(",")
          .map((o) => o.trim())
          .filter((o) => o.length > 0);
        finalOrgs = JSON.stringify(orgList);
      }

      const requiresVerification = role === "student" || role === "faculty" || role === "staff";

      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fullName,
          email: email.toLowerCase(),
          password,
          role,
          subtype,
          department: finalDepartment,
          idNumber,
          organizations: finalOrgs,
          isVerified: role === "guest" ? true : false,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create account");

      toast.success(
        requiresVerification
          ? "Registration submitted! Pending Head verification."
          : "Account created successfully!",
        {
          description: requiresVerification
            ? "Your Department Dean / Organization Adviser or Unit Head will verify your @unc.edu.ph membership before you can sign in."
            : "Please sign in to continue.",
        },
      );

      onSignUpComplete();
    } catch (error: any) {
      toast.error("Sign Up Failed", { description: error.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-black/95 py-12">
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-40 scale-110 blur-[2px]"
        style={{ backgroundImage: `url(${imgCover})` }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_20%,rgba(0,0,0,0.95)_100%)] pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-transparent to-black/60 pointer-events-none" />

      <div className="absolute top-1/4 left-1/4 w-[400px] h-[400px] bg-[#C41E3A]/10 rounded-full blur-[100px] mix-blend-screen animate-pulse pointer-events-none" />
      <div
        className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-[#bf3b4f]/10 rounded-full blur-[120px] mix-blend-screen animate-pulse pointer-events-none"
        style={{ animationDelay: "2s" }}
      />

      <div className="relative w-full max-w-md p-6 sm:p-8 mx-4 bg-white/[0.05] backdrop-blur-2xl border border-white/10 rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.5)] max-h-[90vh] overflow-y-auto [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-white/20 hover:[&::-webkit-scrollbar-thumb]:bg-white/40 [&::-webkit-scrollbar-thumb]:rounded-full">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center p-3 rounded-full bg-white/5 backdrop-blur-md border border-white/10 mb-3 shadow-xl">
            <img
              src={imgSeal}
              alt="UNC Logo"
              className="w-12 h-12 drop-shadow-lg"
            />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Sign Up
          </h1>
          <p className="text-[#bf3b4f] font-semibold tracking-widest text-[10px] uppercase">
            Facility Reservation Management System - UNC
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Full Name */}
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <User className="h-4 w-4 text-gray-400 group-focus-within:text-[#bf3b4f] transition-colors" />
            </div>
            <input
              id="fullName"
              type="text"
              required
              className="block w-full pl-10 pr-4 py-3 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/50 focus:border-transparent transition-all backdrop-blur-sm text-sm"
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          {/* Role Selection */}
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Briefcase className="h-4 w-4 text-gray-400 group-focus-within:text-[#bf3b4f] transition-colors" />
            </div>
            <select
              required
              className="block w-full pl-10 pr-4 py-3 bg-black/40 border border-white/10 rounded-xl text-white appearance-none focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/50 focus:border-transparent transition-all backdrop-blur-sm text-sm"
              value={role}
              onChange={(e) => {
                setRole(e.target.value as any);
                setSubtype("");
                setDepartment("");
              }}
            >
              <option value="student" className="bg-zinc-900">
                Student
              </option>
              <option value="faculty" className="bg-zinc-900">
                Faculty
              </option>
              <option value="staff" className="bg-zinc-900">
                Staff
              </option>
              <option value="guest" className="bg-zinc-900">
                External Guest
              </option>
            </select>
            <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
              <ChevronDown className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          {/* Dynamic Details based on Role */}
          {role !== "guest" && (
            <div className="p-3 bg-white/5 border border-white/10 rounded-xl space-y-3">
              <p className="text-[10px] text-gray-400 uppercase tracking-widest font-semibold ml-1">
                Additional Details
              </p>

              {/* Subtype */}
              {(role === "student" ||
                role === "faculty" ||
                role === "staff") && (
                <select
                  className="block w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-white appearance-none focus:outline-none focus:ring-1 focus:ring-[#C41E3A]/50 text-sm"
                  value={subtype}
                  onChange={(e) => setSubtype(e.target.value)}
                  required
                >
                  <option value="" className="bg-zinc-900 text-gray-400">
                    Select specific type/position...
                  </option>
                  {SUBTYPE_MAP[role]?.map((s) => (
                    <option
                      key={s.value}
                      value={s.value}
                      className="bg-zinc-900"
                    >
                      {s.label}
                    </option>
                  ))}
                </select>
              )}

              {/* Department */}
              <select
                className="block w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-white appearance-none focus:outline-none focus:ring-1 focus:ring-[#C41E3A]/50 text-sm"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                required
              >
                <option value="" className="bg-zinc-900 text-gray-400">
                  Select department/college...
                </option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d} className="bg-zinc-900">
                    {d}
                  </option>
                ))}
              </select>

              {/* ID Number */}
              {role === "student" && (
                <input
                  type="text"
                  className="block w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#C41E3A]/50 text-sm"
                  placeholder="Student ID (e.g. 24-12345)"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  required
                />
              )}

              {/* Organizations */}
              {role === "student" && (
                <div className="space-y-2">
                  <select
                    className="block w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-white appearance-none focus:outline-none focus:ring-1 focus:ring-[#C41E3A]/50 text-sm"
                    value={selectedOrg}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedOrg(val);
                      const matched = ACCREDITED_ORGANIZATIONS.find((o) => o.name === val);
                      if (matched && !department) {
                        setDepartment(matched.department);
                      }
                    }}
                    required
                  >
                    <option value="" className="bg-zinc-900 text-gray-400">
                      Select Accredited Organization...
                    </option>
                    {ACCREDITED_ORGANIZATIONS.map((org) => (
                      <option key={org.name} value={org.name} className="bg-zinc-900">
                        {org.name}
                      </option>
                    ))}
                    <option value="Other" className="bg-zinc-900">
                      Other / Unlisted Organization
                    </option>
                  </select>

                  {selectedOrg === "Other" && (
                    <input
                      type="text"
                      className="block w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#C41E3A]/50 text-sm"
                      placeholder="Enter Accredited Organization Name"
                      value={organizations}
                      onChange={(e) => setOrganizations(e.target.value)}
                      required
                    />
                  )}

                  <select
                    className="block w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-white appearance-none focus:outline-none focus:ring-1 focus:ring-[#C41E3A]/50 text-sm"
                    value={officerPosition}
                    onChange={(e) => setOfficerPosition(e.target.value)}
                    required
                  >
                    {OFFICER_POSITIONS.map((pos) => (
                      <option key={pos} value={pos} className="bg-zinc-900">
                        Officer Position: {pos}
                      </option>
                    ))}
                  </select>

                  {(() => {
                    const matched = ACCREDITED_ORGANIZATIONS.find(
                      (o) => o.name === selectedOrg,
                    );
                    if (!matched) return null;
                    return (
                      <p className="text-[11px] text-amber-300/90 bg-amber-950/40 border border-amber-500/20 rounded-md px-2.5 py-1.5">
                        Adviser: <strong>{matched.adviserName}</strong> ({matched.adviserEmail}) — your Dean / Adviser will verify your membership.
                      </p>
                    );
                  })()}
                </div>
              )}

              {role === "faculty" && (
                <div>
                  <input
                    type="text"
                    className="block w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#C41E3A]/50 text-sm"
                    placeholder="Organizations Advised (comma-separated, optional)"
                    value={organizations}
                    onChange={(e) => setOrganizations(e.target.value)}
                  />
                  <p className="text-[10px] text-gray-500 mt-1 ml-1">
                    e.g. Association of Computer Studies Students (ACSS), UNC Glee Club
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Email */}
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Mail className="h-4 w-4 text-gray-400 group-focus-within:text-[#bf3b4f] transition-colors" />
            </div>
            <input
              id="email"
              type="text"
              required
              className="block w-full pl-10 pr-4 py-3 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/50 focus:border-transparent transition-all backdrop-blur-sm text-sm"
              placeholder={
                ["student", "faculty", "staff"].includes(role)
                  ? "University Email (@unc.edu.ph)"
                  : "Email Address"
              }
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {/* Password */}
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Lock className="h-4 w-4 text-gray-400 group-focus-within:text-[#bf3b4f] transition-colors" />
            </div>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              className="block w-full pl-10 pr-10 py-3 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/50 focus:border-transparent transition-all backdrop-blur-sm text-sm"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-white"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Confirm Password */}
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Lock className="h-4 w-4 text-gray-400 group-focus-within:text-[#bf3b4f] transition-colors" />
            </div>
            <input
              id="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              required
              className="block w-full pl-10 pr-10 py-3 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/50 focus:border-transparent transition-all backdrop-blur-sm text-sm"
              placeholder="Confirm Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-white"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            >
              {showConfirmPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex justify-center py-3 px-4 border border-transparent rounded-xl shadow-lg text-sm font-bold text-white bg-[#C41E3A] hover:bg-[#A01830] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-black transition-all"
          >
            {isSubmitting ? "Creating Account..." : "Sign Up"}
          </button>
        </form>

        <div className="mt-6 text-center">
          <p className="text-gray-300 text-xs">
            Already have an account?{" "}
            <button
              onClick={onNavigateToLogin}
              className="font-bold text-white hover:text-[#bf3b4f] transition-colors"
            >
              Log In
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
