import { fetchWithAuth } from '../lib/apiClient';
import { useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { toast } from 'sonner';
import type { User, UserRole } from '../App';
import imgSealOfUniversityOfNuevaCaceres1 from '../imports/asset/seal.png';
import imgUnsplashEVgsAbL51Rk from '../imports/asset/cover.jpg';
import { ForgotPassword } from './ForgotPassword';

interface SignInProps {
  onLogin: (user: User) => void;
  onShowResetPassword: () => void;
  onShowSignUp?: () => void;
}

export function SignIn({ onLogin, onShowResetPassword, onShowSignUp }: SignInProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>('student');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: username, password, role: selectedRole }),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || 'Invalid credentials. Please try again.');
        return;
      }

      // Store JWT token for subsequent API calls
      if (data.token) {
        localStorage.setItem('freas_token', data.token);
      }

      toast.success(`Welcome back, ${data.user.name}!`);
      onLogin(data.user);
    } catch (err) {
      toast.error('Login failed — please check your connection and try again.');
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
              F.R.E.A.S.-UNC
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="w-full flex flex-col gap-5">
            {/* Login As Field — visual hint only */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-500 uppercase tracking-widest">
                Login As
              </label>
              <div className="bg-zinc-50 border border-zinc-200 hover:border-zinc-300 transition-colors rounded-lg w-full">
                <Select value={selectedRole} onValueChange={(value) => setSelectedRole(value as UserRole)}>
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
              <label htmlFor="username-input" className="text-xs font-semibold text-zinc-500 uppercase tracking-widest">
                Username
              </label>
              <input
                id="username-input"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="bg-zinc-50 border border-zinc-200 hover:border-zinc-300 h-10 rounded-lg w-full px-3 outline-none text-sm focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-all opacity-100 text-zinc-900"
                placeholder="your@unc.edu.ph"
                required
              />
            </div>

            {/* Password Field */}
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center w-full">
                <label htmlFor="password-input" className="text-xs font-semibold text-zinc-500 uppercase tracking-widest">
                  Password
                </label>
                <button type="button" className="text-xs text-zinc-400 hover:text-rose-600 transition-colors font-medium" onClick={() => setIsForgotPasswordOpen(true)}>
                  Forgot password?
                </button>
              </div>
              <input
                id="password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-zinc-50 border border-zinc-200 hover:border-zinc-300 h-10 rounded-lg w-full px-3 outline-none text-sm focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-all opacity-100 text-zinc-900"
                placeholder="••••••••"
                required
              />
            </div>

            {/* Sign In Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 bg-zinc-900 h-11 rounded-lg text-white hover:bg-rose-600 disabled:opacity-60 disabled:cursor-not-allowed transition-all duration-300 flex items-center justify-center shadow-lg shadow-zinc-900/20 font-medium text-sm w-full relative overflow-hidden group"
            >
              <div className="absolute inset-0 w-full h-full bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <span>{isLoading ? 'Signing in…' : 'Sign In to Portal'}</span>
            </button>
            
            <div className="mt-4 text-center">
              <span className="text-zinc-500 text-xs">
                New to F.R.E.A.S.?{' '}
              </span>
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

        {/* Demo Credentials */}
        <div className="mt-6 bg-white/50 backdrop-blur-sm border border-zinc-200 rounded-xl p-4 w-full max-w-[420px] shadow-sm">
          <p className="text-xs text-zinc-500 mb-3 font-semibold uppercase tracking-wider text-center">
            Demo Accounts for Prototype
          </p>
          <div className="space-y-2 text-[11px] text-zinc-600">
            {/* Student */}
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest px-1">Student</p>
            <div className="flex justify-between px-2 py-1 bg-zinc-50 rounded">
              <span className="font-semibold">College</span>
              <span>student@unc.edu.ph / <code className="text-rose-600">student123</code></span>
            </div>
            <div className="flex justify-between px-2 py-1">
              <span className="font-semibold">JHS</span>
              <span>student.jhs@unc.edu.ph / <code className="text-rose-600">student123</code></span>
            </div>
            <div className="flex justify-between px-2 py-1 bg-zinc-50 rounded">
              <span className="font-semibold">SHS</span>
              <span>student.shs@unc.edu.ph / <code className="text-rose-600">student123</code></span>
            </div>

            {/* Faculty */}
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest px-1 pt-1">Faculty</p>
            <div className="flex justify-between px-2 py-1 bg-zinc-50 rounded">
              <span className="font-semibold">SAC</span>
              <span>coordinator.sa@unc.edu.ph / <code className="text-rose-600">faculty123</code></span>
            </div>
            <div className="flex justify-between px-2 py-1">
              <span className="font-semibold">Dean (CS)</span>
              <span>dean.cs@unc.edu.ph / <code className="text-rose-600">faculty123</code></span>
            </div>
            <div className="flex justify-between px-2 py-1 bg-zinc-50 rounded">
              <span className="font-semibold">Elem Fac.</span>
              <span>faculty.elem@unc.edu.ph / <code className="text-rose-600">faculty123</code></span>
            </div>
            <div className="flex justify-between px-2 py-1">
              <span className="font-semibold">JHS Fac.</span>
              <span>faculty.jhs@unc.edu.ph / <code className="text-rose-600">faculty123</code></span>
            </div>
            <div className="flex justify-between px-2 py-1 bg-zinc-50 rounded">
              <span className="font-semibold">SHS Fac.</span>
              <span>faculty.shs@unc.edu.ph / <code className="text-rose-600">faculty123</code></span>
            </div>

            {/* Staff — Venue Coordinator (Approver) & Accountant */}
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest px-1 pt-1">Staff — Approver & Finance</p>
            <div className="flex justify-between px-2 py-1 bg-zinc-50 rounded">
              <span className="font-semibold">Venue Coord</span>
              <span>coord.sportspalace@unc.edu.ph / <code className="text-rose-600">coord123</code></span>
            </div>
            <div className="flex justify-between px-2 py-1">
              <span className="font-semibold">Accountant</span>
              <span>accountant@unc.edu.ph / <code className="text-rose-600">accountant123</code></span>
            </div>

            {/* Staff — 7 Personnel Types (notification only) */}
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest px-1 pt-1">Staff — Personnel (7 types)</p>
            {[
              ['Janitorial',  'staff.janitorial@unc.edu.ph'],
              ['Security',    'staff.security@unc.edu.ph'],
              ['Electrician', 'staff.electrician@unc.edu.ph'],
              ['Operator',    'staff.operator@unc.edu.ph'],
              ['ICT Tech',    'staff.ict@unc.edu.ph'],
              ['Sound Opr',   'staff.sound@unc.edu.ph'],
              ['Generator',   'staff.generator@unc.edu.ph'],
            ].map(([label, email], i) => (
              <div key={email} className={`flex justify-between px-2 py-1 ${i % 2 === 0 ? 'bg-zinc-50 rounded' : ''}`}>
                <span className="font-semibold">{label}</span>
                <span>{email} / <code className="text-rose-600">staff123</code></span>
              </div>
            ))}

            {/* Admin */}
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest px-1 pt-1">Admin</p>
            <div className="flex justify-between px-2 py-1 bg-zinc-50 rounded">
              <span className="font-semibold">VP for Admin</span>
              <span>admin.vp@unc.edu.ph / <code className="text-rose-600">admin123</code></span>
            </div>
            <div className="flex justify-between px-2 py-1">
              <span className="font-semibold">GBMO</span>
              <span>admin.gbmo@unc.edu.ph / <code className="text-rose-600">admin123</code></span>
            </div>

            {/* Guest */}
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest px-1 pt-1">Guest</p>
            <div className="flex justify-between px-2 py-1 bg-zinc-50 rounded">
              <span className="font-semibold">External</span>
              <span>guest@example.com / <code className="text-rose-600">guest123</code></span>
            </div>
          </div>
        </div>
      </div>{/* END Left Side */}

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
              Facility Reservation and Event Approval System.
              Streamline your bookings, track approvals, and manage campus resources from one centralized platform.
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
    </div>
  );
}
