import sys

with open('components/SignIn.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

start_index = content.find('  return (')

new_jsx = """  return (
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
            {/* Login As Field */}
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
                required
              />
            </div>

            {/* Sign In Button */}
            <button
              type="submit"
              className="mt-2 bg-zinc-900 h-11 rounded-lg text-white hover:bg-rose-600 transition-all duration-300 flex items-center justify-center shadow-lg shadow-zinc-900/20 font-medium text-sm w-full relative overflow-hidden group"
            >
              <div className="absolute inset-0 w-full h-full bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <span>Sign In to Portal</span>
            </button>
          </form>
        </div>

        {/* Demo Credentials */}
        <div className="mt-8 bg-white/50 backdrop-blur-sm border border-zinc-200 rounded-xl p-4 w-full max-w-[420px] text-center shadow-sm">
          <p className="text-xs text-zinc-500 mb-2 font-semibold uppercase tracking-wider">
            Demo Accounts for Prototype
          </p>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-zinc-500">
            <span><strong>Student:</strong> student@unc.edu.ph</span>
            <span><strong>Dean:</strong> dean.studentaffairs@unc.edu.ph</span>
            <span><strong>Admin:</strong> admin.gbmo@unc.edu.ph</span>
            <span><strong>Password:</strong> (role)123</span>
          </div>
        </div>
      </div>

      {/* Right Side - Image with Overlay */}
      <div className="hidden lg:flex relative w-1/2 justify-center items-center overflow-hidden bg-zinc-900">
        <img
          alt="UNC Campus"
          className="absolute inset-0 w-full h-full object-cover opacity-60 mix-blend-overlay"
          src={imgUnsplashEVgsAbL51Rk}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-900/50 to-transparent"></div>
        {/* Text Overlay */}
        <div className="relative z-10 flex flex-col items-center justify-end p-12 text-center text-white h-full pb-20 w-full">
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
"""

new_content = content[:start_index] + new_jsx
with open('components/SignIn.tsx', 'w', encoding='utf-8') as f:
    f.write(new_content)
