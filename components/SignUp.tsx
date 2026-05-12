import { fetchWithAuth } from '../lib/apiClient';
import { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, User, Briefcase } from 'lucide-react';
import { toast } from 'sonner';
import imgSeal from '../imports/asset/seal.png';
import imgCover from '../imports/asset/cover.jpg';

interface SignUpProps {
  onSignUpComplete: () => void;
  onNavigateToLogin: () => void;
}

export function SignUp({ onSignUpComplete, onNavigateToLogin }: SignUpProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'student' | 'faculty' | 'staff' | 'guest'>('student');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Frontend Check: UNC Domain Validation based on role
    const isInternal = ['student', 'faculty', 'staff'].includes(role);
    if (isInternal && !email.toLowerCase().endsWith('@unc.edu.ph')) {
      toast.error('Invalid Email Domain', {
        description: `As a ${role}, you must use a valid @unc.edu.ph university email address to sign up.`
      });
      return;
    }
    
    if (role === 'guest' && email.toLowerCase().endsWith('@unc.edu.ph')) {
      toast.error('Invalid Guest Email', {
        description: 'Guest users should use a non-university email address.'
      });
      return;
    }

    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      toast.error('Password must be at least 6 characters long');
      return;
    }

    setIsSubmitting(true);

    try {
      // Create user via backend API
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fullName,
          email: email.toLowerCase(),
          password,
          role, // Use selected role
          department: role === 'guest' ? 'External Organization' : 'Unassigned', // To be filled in profile phase
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to create account');
      }

      // Mock Verification process for presentation purposes
      console.log(`[SYSTEM EMAIL] Verification Link generated for ${email}`);
      console.log(`[SYSTEM EMAIL] Link: https://freas-unc.vercel.app/verify?token=mock_token_${Date.now()}`);

      toast.success('Account created successfully!', {
        description: 'Please sign in to continue.'
      });

      // Redirect to login after successful sign up
      onSignUpComplete();

    } catch (error: any) {
      toast.error('Sign Up Failed', {
        description: error.message
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-black/95">
      {/* Dynamic Background with Fisheye Vignette */}
      <div 
        className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-40 scale-110 blur-[2px]"
        style={{ backgroundImage: `url(${imgCover})` }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_20%,rgba(0,0,0,0.95)_100%)] pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-transparent to-black/60 pointer-events-none" />
      
      {/* Floating Red Orbs for Ambiance */}
      <div className="absolute top-1/4 left-1/4 w-[400px] h-[400px] bg-[#C41E3A]/10 rounded-full blur-[100px] mix-blend-screen animate-pulse pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-[#bf3b4f]/10 rounded-full blur-[120px] mix-blend-screen animate-pulse pointer-events-none" style={{ animationDelay: '2s' }} />

      {/* Glassmorphism Card (Narrower) */}
      <div className="relative w-[360px] sm:w-[400px] p-6 sm:p-8 mx-4 bg-white/[0.05] backdrop-blur-2xl border border-white/10 rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.5)]">
        
        {/* Header Section */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-3 rounded-full bg-white/5 backdrop-blur-md border border-white/10 mb-3 shadow-xl">
            <img 
              src={imgSeal} 
              alt="UNC Logo" 
              className="w-14 h-14 drop-shadow-lg"
            />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Sign Up</h1>
          <p className="text-[#bf3b4f] font-semibold tracking-widest text-[10px] uppercase">F.R.E.A.S. - UNC</p>
        </div>

        {/* Form elements */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-4">
            {/* Full Name */}
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <User className="h-5 w-5 text-gray-400 group-focus-within:text-[#bf3b4f] transition-colors" />
              </div>
              <input
                id="fullName"
                type="text"
                required
                className="block w-full pl-11 pr-4 py-3.5 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/50 focus:border-transparent transition-all backdrop-blur-sm"
                placeholder="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            {/* Role Selection */}
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Briefcase className="h-5 w-5 text-gray-400 group-focus-within:text-[#bf3b4f] transition-colors" />
              </div>
              <select
                id="role"
                required
                className="block w-full pl-11 pr-4 py-3.5 bg-black/40 border border-white/10 rounded-xl text-white appearance-none focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/50 focus:border-transparent transition-all backdrop-blur-sm"
                value={role}
                onChange={(e) => setRole(e.target.value as 'student' | 'faculty' | 'staff' | 'guest')}
              >
                <option value="student" className="bg-zinc-900">Student</option>
                <option value="faculty" className="bg-zinc-900">Faculty</option>
                <option value="staff" className="bg-zinc-900">Staff</option>
                <option value="guest" className="bg-zinc-900">External Guest</option>
              </select>
              {/* Dropdown arrow */}
              <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
                <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
              </div>
            </div>

            {/* Email */}
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Mail className="h-5 w-5 text-gray-400 group-focus-within:text-[#bf3b4f] transition-colors" />
              </div>
              <input
                id="email"
                type="text"
                required
                className="block w-full pl-11 pr-4 py-3.5 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/50 focus:border-transparent transition-all backdrop-blur-sm"
                placeholder={['student', 'faculty', 'staff'].includes(role) ? "University Email (@unc.edu.ph)" : "Email Address (e.g. @gmail.com)"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {/* Password */}
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Lock className="h-5 w-5 text-gray-400 group-focus-within:text-[#bf3b4f] transition-colors" />
              </div>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                className="block w-full pl-11 pr-12 py-3.5 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/50 focus:border-transparent transition-all backdrop-blur-sm"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-white transition-colors focus:outline-none"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>

            {/* Confirm Password */}
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Lock className="h-5 w-5 text-gray-400 group-focus-within:text-[#bf3b4f] transition-colors" />
              </div>
              <input
                id="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                className="block w-full pl-11 pr-12 py-3.5 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/50 focus:border-transparent transition-all backdrop-blur-sm"
                placeholder="Confirm Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-white transition-colors focus:outline-none"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              >
                {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex justify-center py-4 px-4 border border-transparent rounded-xl shadow-lg text-sm font-bold text-white bg-[#C41E3A] hover:bg-[#A01830] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-black focus:ring-[#C41E3A] transition-all transform hover:-translate-y-0.5"
          >
            {isSubmitting ? 'Creating Account...' : 'Sign Up'}
          </button>
        </form>

        <div className="mt-8 text-center">
          <p className="text-gray-300 text-sm">
            Already have an account?{' '}
            <button 
              onClick={onNavigateToLogin}
              className="font-bold text-white hover:text-[#bf3b4f] transition-colors focus:outline-none"
            >
              Log In
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
