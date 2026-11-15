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
import imgUnsplashEVgsAbL51Rk from "../imports/asset/cover.jpg";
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
    <div className="flex relative min-h-screen bg-zinc-50 font-sans">
      {/* Left Side */}
      <div className="flex flex-col w-full lg:w-1/2 items-center justify-center p-6 lg:p-12 relative z-10">
        {/* Main Login Card */}
        <div className="w-full max-w-[420px] bg-white rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.08)] p-8 border border-zinc-100 flex flex-col items-center">
          {/* UNC Seal Logo */}
          <div className="w-24 h-24 mb-4">
            <img
              alt="UNC Seal"
              className="w-full h-full object-contain filter drop-shadow-sm"
              src={imgSealOfUniversityOfNuevaCaceres1}
            />
          </div>

          {/* Heading */}
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-zinc-900 tracking-tight mb-1">
              Welcome Back
            </h1>
            <p className="text-sm font-medium text-rose-600 tracking-wide uppercase">
              Facility Reservation Management System-UNC
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="w-full flex flex-col gap-5">
            {/* Login Mode Toggle */}
            <div className="flex bg-zinc-100 rounded-lg p-1 mt-4">
              <button
                type="button"
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition ${loginMode === 'email' ? 'bg-white shadow-sm text-zinc-900' : 'text-zinc-500 hover:text-zinc-700'}`}
                onClick={() => setLoginMode('email')}
              >
                Email
              </button>
              <button
                type="button"
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition ${loginMode === 'endorsement' ? 'bg-white shadow-sm text-zinc-900' : 'text-zinc-500 hover:text-zinc-700'}`}
                onClick={() => setLoginMode('endorsement')}
              >
                Endorsement Code
              </button>
            </div>

            {loginMode === "email" ? (
              <>
                {/* Login As Field — visual hint only */}
                <div className="flex flex-col gap-1.5 mt-2">
                  <label className="text-xs font-semibold text-zinc-500 uppercase tracking-widest">
                    Login As
                  </label>
                  <div className="bg-zinc-50 border border-zinc-200 hover:border-zinc-300 transition-colors rounded-lg w-full">
                    <Select
                      value={selectedRole}
                      onValueChange={(value) => setSelectedRole(value as UserRole)}
                    >
                      <SelectTrigger className="bg-transparent border-0 h-10 shadow-none focus:ring-1 focus:ring-rose-500">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-zinc-200">
                        <SelectItem value="student">Student</SelectItem>
                        <SelectItem value="faculty">Faculty</SelectItem>
                        <SelectItem value="staff">Staff</SelectItem>
                        <SelectItem value="admin">Administrator</SelectItem>
                        <SelectItem value="guest">Guest</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Username Field */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="username-input"
                    className="text-xs font-semibold text-zinc-500 uppercase tracking-widest"
                  >
                    Username
                  </label>
                  <input
                    id="username-input"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="bg-zinc-50 border border-zinc-200 hover:border-zinc-300 h-10 rounded-lg w-full px-3 outline-none text-sm focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-all opacity-100 text-zinc-900"
                    placeholder={
                      selectedRole === "guest"
                        ? "guest@example.com or external email"
                        : "your@unc.edu.ph"
                    }
                    required={loginMode === 'email'}
                  />
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-4 mt-2">
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-900">
                  <strong>Temporary Approver Access:</strong> Enter the Email/Gmail address assigned to you by your Approving Head (e.g., ICT Head, Dean, Officer) and the 6-character Endorsement Code sent to your Gmail.
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="endorsement-email-input"
                    className="text-xs font-semibold text-zinc-500 uppercase tracking-widest"
                  >
                    Assigned Email / Gmail
                  </label>
                  <input
                    id="endorsement-email-input"
                    type="email"
                    value={endorsementEmail}
                    onChange={(e) => setEndorsementEmail(e.target.value)}
                    className="bg-zinc-50 border border-zinc-200 hover:border-zinc-300 h-10 rounded-lg w-full px-3 outline-none text-sm focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-all opacity-100 text-zinc-900"
                    placeholder="e.g. staff.ict@unc.edu.ph"
                    required={loginMode === 'endorsement'}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="endorsement-input"
                    className="text-xs font-semibold text-zinc-500 uppercase tracking-widest"
                  >
                    Endorsement Code
                  </label>
                  <input
                    id="endorsement-input"
                    type="text"
                    value={endorsementCode}
                    onChange={(e) => setEndorsementCode(e.target.value.toUpperCase())}
                    className="bg-zinc-50 border border-zinc-200 hover:border-zinc-300 h-10 rounded-lg w-full px-3 outline-none font-mono text-center tracking-[0.2em] text-lg focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-all opacity-100 text-zinc-900 uppercase"
                    placeholder="XXXXXX"
                    required={loginMode === 'endorsement'}
                    maxLength={6}
                  />
                </div>
              </div>
            )}

            {loginMode === "email" && (
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between items-center w-full">
                  <label
                    htmlFor="password-input"
                    className="text-xs font-semibold text-zinc-500 uppercase tracking-widest"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsForgotPasswordOpen(true)}
                    className="text-xs font-medium text-rose-600 hover:text-rose-500 transition-colors"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="password-input"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="bg-zinc-50 border border-zinc-200 hover:border-zinc-300 h-10 rounded-lg w-full pl-3 pr-10 outline-none text-sm focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-all opacity-100 text-zinc-900"
                    placeholder="Enter your password"
                    required={loginMode === 'email'}
                  />
                </div>
              </div>
            )}

            {/* Sign In Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 bg-zinc-900 h-11 rounded-lg text-white hover:bg-rose-600 disabled:opacity-60 disabled:cursor-not-allowed transition-all duration-300 flex items-center justify-center shadow-lg shadow-zinc-900/20 font-medium text-sm w-full relative overflow-hidden group"
            >
              <div className="absolute inset-0 w-full h-full bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <span>{isLoading ? "Signing in…" : "Sign In to Portal"}</span>
            </button>

            <div className="mt-4 text-center">
              <span className="text-zinc-500 text-xs">New to Facility Reservation Management System? </span>
              <button
                type="button"
                onClick={onShowSignUp}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline transition-colors focus:outline-none"
              >
                Sign up here
              </button>
            </div>
          </form>
        </div>

        {/* View Demo Accounts Button */}
        <div className="mt-4 flex justify-center">
          <button
            onClick={() => setShowDemoAccounts(true)}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-200 hover:bg-zinc-300 border border-zinc-300 rounded-full text-zinc-700 text-xs font-semibold transition-all"
          >
            <KeyRound className="w-3.5 h-3.5" />
            View Demo Credentials
          </button>
        </div>
      </div>
      {/* END Left Side */}

      {/* Right Side - Image with Overlay */}
      <div className="hidden lg:flex relative w-1/2 justify-center items-center overflow-hidden bg-zinc-900">
        <img
          alt="UNC Campus"
          className="absolute inset-0 w-full h-full object-cover opacity-60 mix-blend-overlay"
          src={imgUnsplashEVgsAbL51Rk}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-900/50 to-transparent"></div>
        {/* Text Overlay */}
        <div className="relative z-10 flex flex-col items-center justify-center p-12 text-center text-white h-full w-full">
          <div className="bg-zinc-950/40 backdrop-blur-sm border border-white/10 p-8 rounded-2xl shadow-2xl max-w-lg">
            <h2 className="text-4xl font-bold mb-4 tracking-tight text-white drop-shadow-sm font-serif">
              University of Nueva Caceres
            </h2>
            <p className="text-zinc-200 text-sm leading-relaxed">
              Facility and Event Management System. Streamline your bookings,
              track approvals, and manage campus resources from one centralized
              platform.
            </p>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <ForgotPassword
        isOpen={isForgotPasswordOpen}
        onClose={() => setIsForgotPasswordOpen(false)}
        onShowResetPage={onShowResetPassword}
      />

      {/* Demo Credentials Modal (Moved outside layout containers for z-index) */}
      {showDemoAccounts && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in duration-200 relative z-[101]">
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
                      ICT Head
                    </span>
                    <span>
                      ict.head@unc.edu.ph /{" "}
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
