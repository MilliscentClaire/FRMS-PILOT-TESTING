import { fetchWithAuth } from "../lib/apiClient";
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { toast } from "sonner";
import type { User, UserRole } from "../App";
import {
  Eye,
  EyeOff,
  Lock,
  User as UserIcon,
  RefreshCw,
  KeyRound,
  X,
} from "lucide-react";
import imgSealOfUniversityOfNuevaCaceres1 from "../imports/asset/seal.png";
import imgLoginIllustration from "../imports/asset/login-illustration.png";
import { ForgotPassword } from "./ForgotPassword";

interface SignInProps {
  onLogin: (user: User) => void;
  onShowResetPassword: () => void;
  onShowSignUp?: () => void;
}

export function SignIn({
  onLogin,
  onShowResetPassword,
  onShowSignUp,
}: SignInProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>("student");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const SHOW_DEMO_CREDENTIALS = import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === "true";
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loginMode, setLoginMode] = useState<"email" | "endorsement">("email");
  const [endorsementEmail, setEndorsementEmail] = useState("");
  const [endorsementCode, setEndorsementCode] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const payload = loginMode === "email" 
        ? { email: username.trim().toLowerCase(), password, role: selectedRole }
        : { email: endorsementEmail.trim().toLowerCase(), endorsementCode: endorsementCode.trim().toUpperCase() };

      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Invalid credentials. Please try again.");
        return;
      }

      // Store JWT token for subsequent API calls
      if (data.token) {
        localStorage.setItem("freas_token", data.token);
      }

      toast.success(`Welcome back, ${data.user.name}!`);
      onLogin(data.user);
    } catch (err) {
      toast.error("Login failed — please check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col lg:flex-row items-center justify-center px-4 py-8 pb-20 sm:p-6 lg:p-8 font-sans bg-[#F1F2F4] overflow-x-hidden overflow-y-auto">
      {/* Mobile-Only 50/50 Horizontal Split Top Crimson Half (mirrors desktop 50/50 split) */}
      <div
        aria-hidden="true"
        className="lg:hidden absolute inset-x-0 top-0 h-1/2 bg-[#8B1522]"
      />
      {/* 1. Outer Page Background: 50/50 Vertical Split (Plain Solid Gray / Deep UNC Crimson) */}
      <div
        aria-hidden="true"
        className="hidden lg:block absolute inset-y-0 left-0 w-1/2 bg-[#F1F2F4]"
      />
      <div
        aria-hidden="true"
        className="hidden lg:block absolute inset-y-0 right-0 w-1/2 bg-[#8B1522]"
      />

      {/* 2. Main Floating Card Container — compact 80%-equivalent proportions on desktop & crimson hero banner on mobile */}
      <div className="relative z-10 w-full max-w-[440px] lg:max-w-[820px] xl:max-w-[850px] bg-white rounded-2xl shadow-xl lg:shadow-2xl ring-1 ring-white/25 lg:ring-0 overflow-hidden grid grid-cols-1 lg:grid-cols-2 my-auto">
        {/* Mobile-Only UNC Crimson Hero Header Banner (matching desktop right half artwork & branding) */}
        <div className="flex lg:hidden relative items-center justify-between gap-2 bg-[#8B1522] px-5 pt-5 pb-4 overflow-hidden">
          <svg
            aria-hidden="true"
            viewBox="0 0 400 180"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            <path
              d="M90,-20 C170,-30 230,-5 225,45 C220,90 135,95 85,65 C40,40 35,-10 90,-20 Z"
              fill="#6B0F1A"
            />
            <path
              d="M250,-25 C340,-50 420,10 420,105 C420,175 340,190 275,155 C215,120 190,5 250,-25 Z"
              fill="#590B14"
            />
            <circle cx="20" cy="145" r="55" fill="#6B0F1A" />
          </svg>
          <div className="relative z-10 flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <img
                alt="UNC Seal"
                className="w-7 h-7 object-contain bg-white/95 rounded-full p-0.5 shadow-sm shrink-0"
                src={imgSealOfUniversityOfNuevaCaceres1}
              />
              <span className="text-[9px] font-bold uppercase tracking-wider text-white/90 leading-tight">
                UNIVERSITY OF NUEVA CACERES
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold leading-[1.12] tracking-tight text-white mt-2">
              Welcome to UNC F.R.M.S.
            </h2>
            <p className="text-[11px] text-white/85 leading-snug mt-1">
              Facility Reservation Management System
            </p>
          </div>
          <div className="relative z-10 shrink-0 self-end -mb-1">
            <img
              alt="UNC F.R.M.S. Student Portal Illustration"
              src={imgLoginIllustration}
              className="w-[112px] sm:w-[132px] h-auto object-contain select-none drop-shadow-sm"
            />
          </div>
        </div>

        {/* 3. Left Half — White Login Form Panel */}
        <div className="bg-[#FFFFFF] px-5 py-5 sm:p-7 lg:p-8 flex flex-col justify-between">
          <div>
            {/* Brand Header (Desktop only; mobile displays unified seal + title in the Crimson Hero Banner above) */}
            <div className="hidden lg:flex items-center gap-2.5">
              <img
                alt="UNC Seal"
                className="w-10 h-10 object-contain shrink-0"
                src={imgSealOfUniversityOfNuevaCaceres1}
              />
              <div>
                <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#8B1522]">
                  UNIVERSITY OF NUEVA CACERES
                </p>
                <p className="text-[11px] sm:text-xs text-[#374151]">
                  Facility Reservation Management System
                </p>
              </div>
            </div>

            {/* Heading */}
            <div className="mt-0 lg:mt-5 mb-3.5">
              <h1 className="text-xl sm:text-2xl lg:text-[26px] font-bold text-[#18181B] tracking-tight">
                Login
              </h1>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Enter your account details
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3">
              {/* Auth Mode Toggle (Full-Width Rounded Pill Track) */}
              <div className="flex bg-[#E5E7EB] rounded-full p-1">
                <button
                  type="button"
                  className={`flex-1 py-2 lg:py-1.5 text-xs lg:text-[11px] font-semibold rounded-full transition-all ${
                    loginMode === "email"
                      ? "bg-[#8B1522] text-white shadow-sm"
                      : "text-[#374151] hover:text-[#18181B]"
                  }`}
                  onClick={() => setLoginMode("email")}
                >
                  Email
                </button>
                <button
                  type="button"
                  className={`flex-1 py-2 lg:py-1.5 text-xs lg:text-[11px] font-semibold rounded-full transition-all ${
                    loginMode === "endorsement"
                      ? "bg-[#8B1522] text-white shadow-sm"
                      : "text-[#374151] hover:text-[#18181B]"
                  }`}
                  onClick={() => setLoginMode("endorsement")}
                >
                  Endorsement Code
                </button>
              </div>

              {loginMode === "email" ? (
                <>
                  {/* LOGIN AS Dropdown — visual hint only */}
                  <div className="flex flex-col gap-1 mt-0.5">
                    <label className="text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider">
                      LOGIN AS
                    </label>
                    <div className="bg-[#F3F4F6] border border-[#D1D5DB] hover:border-gray-400 transition-colors rounded-lg w-full">
                      <Select
                        value={selectedRole}
                        onValueChange={(value) => setSelectedRole(value as UserRole)}
                      >
                        <SelectTrigger className="bg-transparent border-0 h-10 lg:h-9 rounded-lg text-xs sm:text-[13px] text-[#18181B] shadow-none focus:ring-2 focus:ring-[#8B1522]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white border-zinc-200">
                          <SelectItem value="student">Student / Student Organization</SelectItem>
                          <SelectItem value="faculty">Faculty / Adviser / Dean / OSA</SelectItem>
                          <SelectItem value="staff">Staff / Service Unit</SelectItem>
                          <SelectItem value="admin">Administrator (GBMO / VPAA)</SelectItem>
                          <SelectItem value="guest">Guest / External Client</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* USERNAME Input */}
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="username-input"
                      className="text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider"
                    >
                      USERNAME
                    </label>
                    <input
                      id="username-input"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="bg-[#F3F4F6] border border-[#D1D5DB] hover:border-gray-400 h-10 lg:h-9 rounded-lg w-full px-3 outline-none text-xs sm:text-[13px] text-[#18181B] focus:bg-white focus:border-[#8B1522] focus:ring-2 focus:ring-[#8B1522]/25 transition-all"
                      placeholder={
                        selectedRole === "guest"
                          ? "guest@example.com or external email"
                          : "your@unc.edu.ph"
                      }
                      required={loginMode === "email"}
                    />
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-3 mt-0.5">
                  <div className="bg-rose-50 border border-rose-200 rounded-lg p-2.5 text-[11px] text-rose-900">
                    <strong>Temporary Approver Access:</strong> Enter the Email/Gmail address assigned to you by your Approving Head (e.g., ICT Head, Dean, Officer) and the 6-character Endorsement Code sent to your Gmail.
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="endorsement-email-input"
                      className="text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider"
                    >
                      ASSIGNED EMAIL / GMAIL
                    </label>
                    <input
                      id="endorsement-email-input"
                      type="email"
                      value={endorsementEmail}
                      onChange={(e) => setEndorsementEmail(e.target.value)}
                      className="bg-[#F3F4F6] border border-[#D1D5DB] hover:border-gray-400 h-10 lg:h-9 rounded-lg w-full px-3 outline-none text-xs sm:text-[13px] text-[#18181B] focus:bg-white focus:border-[#8B1522] focus:ring-2 focus:ring-[#8B1522]/25 transition-all"
                      placeholder="e.g. staff.ict@unc.edu.ph"
                      required={loginMode === "endorsement"}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="endorsement-input"
                      className="text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider"
                    >
                      ENDORSEMENT CODE
                    </label>
                    <input
                      id="endorsement-input"
                      type="text"
                      value={endorsementCode}
                      onChange={(e) => setEndorsementCode(e.target.value.toUpperCase())}
                      className="bg-[#F3F4F6] border border-[#D1D5DB] hover:border-gray-400 h-10 lg:h-9 rounded-lg w-full px-3 outline-none font-mono text-center tracking-[0.2em] text-base text-[#18181B] uppercase focus:bg-white focus:border-[#8B1522] focus:ring-2 focus:ring-[#8B1522]/25 transition-all"
                      placeholder="XXXXXX"
                      required={loginMode === "endorsement"}
                      maxLength={6}
                    />
                  </div>
                </div>
              )}

              {loginMode === "email" && (
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between items-center w-full">
                    <label
                      htmlFor="password-input"
                      className="text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider"
                    >
                      PASSWORD
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsForgotPasswordOpen(true)}
                      className="text-[11px] font-medium text-[#18181B] hover:text-[#8B1522] transition-colors py-0.5"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="password-input"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="bg-[#F3F4F6] border border-[#D1D5DB] hover:border-gray-400 h-10 lg:h-9 rounded-lg w-full pl-3 pr-9 outline-none text-xs sm:text-[13px] text-[#18181B] focus:bg-white focus:border-[#8B1522] focus:ring-2 focus:ring-[#8B1522]/25 transition-all"
                      placeholder="Enter your password"
                      required={loginMode === "email"}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#18181B] transition-colors p-1"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                      ) : (
                        <Eye className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Primary CTA */}
              <button
                type="submit"
                disabled={isLoading}
                className="mt-1 bg-[#8B1522] hover:bg-[#72111C] h-10 lg:h-9 rounded-lg text-white disabled:opacity-60 disabled:cursor-not-allowed transition-colors duration-200 flex items-center justify-center shadow-sm font-bold text-sm lg:text-[13px] w-full"
              >
                <span>{isLoading ? "Signing in…" : "Sign In to Portal"}</span>
              </button>
            </form>
          </div>

          {/* Bottom Footer Row */}
          <div className="mt-4 lg:mt-5 pt-3.5 border-t border-gray-200 flex items-center justify-between gap-2 flex-wrap text-xs lg:text-[11px]">
            <div>
              <span className="text-[#6B7280]">Don&apos;t have an account?</span>
              <button
                type="button"
                onClick={onShowSignUp}
                className="ml-1.5 font-semibold text-[#8B1522] hover:text-[#72111C] hover:underline transition-colors"
              >
                Sign up
              </button>
            </div>
            {SHOW_DEMO_CREDENTIALS && (
              <button
                type="button"
                onClick={() => setShowDemoAccounts(true)}
                className="inline-flex items-center gap-1.5 font-medium text-[#18181B] hover:text-[#8B1522] transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Demo Credentials</span>
              </button>
            )}
          </div>
        </div>

        {/* 4. Right Half — Deep UNC Crimson Illustration Panel */}
        <div className="hidden lg:flex relative flex-col justify-between bg-[#8B1522] overflow-hidden p-7 xl:p-8">
          {/* Subtle Darker Maroon Organic Curved Blobs Strictly Inside Right Half */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 720"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            <path
              d="M150,-40 C260,-60 360,-20 355,60 C350,130 220,145 140,100 C70,60 65,-25 150,-40 Z"
              fill="#6B0F1A"
            />
            <path
              d="M360,-30 C490,-70 640,10 640,170 C640,305 510,335 415,280 C315,225 270,5 360,-30 Z"
              fill="#590B14"
            />
            <circle cx="35" cy="405" r="115" fill="#6B0F1A" />
            <path
              d="M-30,545 C80,535 160,605 170,740 L-30,740 Z"
              fill="#590B14"
            />
            <path
              d="M380,435 C470,350 610,355 640,465 L640,740 L260,740 C265,610 315,500 380,435 Z"
              fill="#6B0F1A"
            />
          </svg>

          {/* Top Text Block */}
          <div className="relative z-10 text-left">
            <h2 className="text-3xl xl:text-[36px] font-bold leading-[1.08] tracking-tight text-white">
              <span className="block">Welcome to</span>
              <span className="block mt-1">UNC F.R.M.S.</span>
            </h2>
            <p className="mt-2.5 text-xs xl:text-[13px] text-white/90 leading-relaxed max-w-xs">
              Login to access the Facility Reservation Management System.
            </p>
          </div>

          {/* Middle-Bottom Illustration */}
          <div className="relative z-10 flex-1 flex items-end justify-center pt-3 pb-2">
            <img
              alt="UNC F.R.M.S. Student Portal Illustration"
              src={imgLoginIllustration}
              className="w-full max-w-[310px] max-h-[255px] object-contain select-none"
            />
          </div>

          {/* Bottom Caption */}
          <p className="relative z-10 text-center text-[11px] text-white/80">
            University of Nueva Caceres - Campus Venues, Approvals &amp;
            Resources
          </p>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <ForgotPassword
        isOpen={isForgotPasswordOpen}
        onClose={() => setIsForgotPasswordOpen(false)}
        onShowResetPage={onShowResetPassword}
      />

      {/* Demo Credentials Modal (Moved outside layout containers for z-index) */}
      {SHOW_DEMO_CREDENTIALS && showDemoAccounts && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 pb-20 sm:pb-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[82dvh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in duration-200 relative z-[101]">
            <div className="sticky top-0 bg-white/90 backdrop-blur-md border-b border-zinc-100 p-4 flex justify-between items-center z-10">
              <h3 className="text-lg font-bold text-zinc-900">
                Demo Accounts for Prototype
              </h3>
              <button
                onClick={() => setShowDemoAccounts(false)}
                className="text-zinc-400 hover:text-zinc-600 p-1 rounded-full hover:bg-zinc-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-zinc-600">
              {/* Student & Guest */}
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
                  Student & Guest
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">College</span>
                    <span>
                      student@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">
                        student123
                      </code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2">
                    <span className="font-semibold">JHS</span>
                    <span>
                      student.jhs@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">
                        student123
                      </code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">SHS</span>
                    <span>
                      student.shs@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">
                        student123
                      </code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-indigo-50 border border-indigo-100 rounded-lg">
                    <span className="font-semibold text-indigo-700">
                      LGU Naga (Guest)
                    </span>
                    <span className="text-indigo-900">
                      events@nagacity.gov.ph /{" "}
                      <code className="text-indigo-600 font-bold">
                        password123
                      </code>
                    </span>
                  </div>
                </div>
              </div>

              {/* Faculty — Deans & Approvers */}
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
                  Faculty — Deans (Approvers)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="flex flex-col bg-zinc-50 px-3 py-2 rounded-lg">
                    <span className="font-semibold">Dean (SCIS)</span>
                    <span>dean.cs@unc.edu.ph</span>
                  </div>
                  <div className="flex flex-col border border-zinc-100 px-3 py-2 rounded-lg">
                    <span className="font-semibold">Dean (EA)</span>
                    <span>dean.ea@unc.edu.ph</span>
                  </div>
                  <div className="flex flex-col bg-zinc-50 px-3 py-2 rounded-lg">
                    <span className="font-semibold">Dean (BA)</span>
                    <span>dean.ba@unc.edu.ph</span>
                  </div>
                  <div className="flex flex-col border border-zinc-100 px-3 py-2 rounded-lg">
                    <span className="font-semibold">Dean (AS)</span>
                    <span>dean.as@unc.edu.ph</span>
                  </div>
                  <div className="flex flex-col bg-zinc-50 px-3 py-2 rounded-lg">
                    <span className="font-semibold">Dean (NUR)</span>
                    <span>dean.nur@unc.edu.ph</span>
                  </div>
                  <div className="flex flex-col border border-zinc-100 px-3 py-2 rounded-lg">
                    <span className="font-semibold">Dean (CJE)</span>
                    <span>dean.cje@unc.edu.ph</span>
                  </div>
                  <div className="flex flex-col bg-zinc-50 px-3 py-2 rounded-lg">
                    <span className="font-semibold">Dean (EDU)</span>
                    <span>dean.edu@unc.edu.ph</span>
                  </div>
                  <div className="flex flex-col px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 justify-center">
                    <span className="font-semibold text-rose-700">
                      All Deans Password
                    </span>
                    <code className="text-rose-700 font-bold">faculty123</code>
                  </div>
                </div>
              </div>

              {/* Faculty — Other */}
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
                  Faculty — Other & Student Affairs
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">SAC / Dean SA</span>
                    <span>
                      coordinator.sa@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">
                        faculty123
                      </code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2">
                    <span className="font-semibold">JHS Fac.</span>
                    <span>
                      faculty.jhs@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">
                        faculty123
                      </code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">SHS Fac.</span>
                    <span>
                      faculty.shs@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">
                        faculty123
                      </code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2">
                    <span className="font-semibold text-indigo-700">
                      Advisor
                    </span>
                    <span>
                      faculty.advisor@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">
                        faculty123
                      </code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">Elem Fac.</span>
                    <span>
                      faculty.elem@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">
                        faculty123
                      </code>
                    </span>
                  </div>
                </div>
              </div>

              {/* Staff */}
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
                  Staff
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">Accountant</span>
                    <span>
                      accountant@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">
                        accountant123
                      </code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2">
                    <span className="font-semibold">Venue Coord.</span>
                    <span>
                      coord.sportspalace@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">coord123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">Safety Officer</span>
                    <span>
                      safety.officer@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">safety123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2">
                    <span className="font-semibold">ICT Technician</span>
                    <span>
                      staff.ict@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">staff123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-blue-50 rounded-lg">
                    <span className="font-semibold text-blue-700">
                      ICT Head (Computer Labs)
                    </span>
                    <span>
                      ict.head@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">staff123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-blue-50 rounded-lg">
                    <span className="font-semibold text-blue-700">
                      ICT Technical Services
                    </span>
                    <span>
                      ict.tech@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">staff123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">Janitorial</span>
                    <span>
                      staff.janitorial@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">staff123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2">
                    <span className="font-semibold">Security</span>
                    <span>
                      staff.security@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">staff123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">Electrician</span>
                    <span>
                      staff.electrician@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">staff123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2">
                    <span className="font-semibold">Sound Operator</span>
                    <span>
                      staff.sound@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">staff123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">Generator</span>
                    <span>
                      staff.generator@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">staff123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2">
                    <span className="font-semibold">Sports Dev. Office</span>
                    <span>
                      sportsdev@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">sports123</code>
                    </span>
                  </div>
                </div>
              </div>

              {/* Admin */}
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
                  Admin
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                    <span className="font-semibold">GBMO</span>
                    <span>
                      admin.gbmo@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">admin123</code>
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-2">
                    <span className="font-semibold">VP Admin</span>
                    <span>
                      admin.vp@unc.edu.ph /{" "}
                      <code className="text-rose-600 font-bold">admin123</code>
                    </span>
                  </div>
                </div>
              </div>

              {/* Guest */}
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
                  Guest
                </p>
                <div className="flex justify-between px-3 py-2 bg-zinc-50 rounded-lg">
                  <span className="font-semibold">External</span>
                  <span>
                    guest@example.com /{" "}
                    <code className="text-rose-600 font-bold">guest123</code>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
