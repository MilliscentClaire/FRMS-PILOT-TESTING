import sys

with open('components/SignIn.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

start_index = content.find('  return (')

new_jsx = """  return (
    <div className="flex relative min-h-screen bg-white">
      {/* Left Side */}
      <div className="flex flex-col w-full lg:w-1/2 p-8 lg:p-16 items-center overflow-y-auto justify-center">
        <div className="w-full max-w-md flex flex-col items-center">
          
          {/* UNC Seal Logo */}
          <div className="w-32 h-32 mb-6">
            <img
              alt="UNC Seal"
              className="w-full h-full object-contain"
              src={imgSealOfUniversityOfNuevaCaceres1}
            />
          </div>

          {/* Heading */}
          <div className="text-center mb-8">
            <p className="text-2xl font-['Arimo',_sans-serif] text-neutral-950 mb-2">
              Sign In to
            </p>
            <p className="font-['Averia_Serif_Libre',_sans-serif] text-[24px] text-[#8b1538]">
              F.R.E.A.S.-UNC
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="w-full flex flex-col gap-6">
            {/* Login As Field */}
            <div className="flex flex-col gap-2">
              <label className="text-[15px] text-[#4a5565] tracking-[0.3px] uppercase font-['Arimo',_sans-serif]">
                Login As
              </label>
              <div className="bg-gray-100 border border-gray-200 rounded-lg shadow-sm w-full">
                <Select value={selectedRole} onValueChange={(value) => setSelectedRole(value as UserRole)}>
                  <SelectTrigger className="bg-transparent border-0 h-12">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="student">Student</SelectItem>
                    <SelectItem value="faculty">Faculty</SelectItem>
                    <SelectItem value="admin">Administrator</SelectItem>
                    <SelectItem value="guest">Guest</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Username Field */}
            <div className="flex flex-col gap-2">
              <label htmlFor="username-input" className="text-[15px] text-[#4a5565] tracking-[0.3px] uppercase font-['Arimo',_sans-serif]">
                Username
              </label>
              <input
                id="username-input"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="bg-gray-100 border border-gray-200 h-12 rounded-lg shadow-sm w-full px-4 outline-none font-['Arimo',_sans-serif] focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a] transition-all"
                required
              />
            </div>

            {/* Password Field */}
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center w-full">
                <label htmlFor="password-input" className="text-[15px] text-[#4a5565] tracking-[0.3px] uppercase font-['Arimo',_sans-serif]">
                  Password
                </label>
                <button type="button" className="text-[#6a7282] text-sm hover:text-[#c41e3a] transition-colors font-['Arimo',_sans-serif]" onClick={() => setIsForgotPasswordOpen(true)}>
                  Forgot your password?
                </button>
              </div>
              <input
                id="password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-gray-100 border border-gray-200 h-12 rounded-lg shadow-sm w-full px-4 outline-none font-['Arimo',_sans-serif] focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a] transition-all"
                required
              />
            </div>

            {/* Sign In Button */}
            <button
              type="submit"
              className="mt-4 bg-[#c41e3a] h-12 rounded-lg text-white hover:bg-[#8b1538] transition-colors flex items-center justify-center shadow-md font-['Arimo',_sans-serif] font-medium text-[16px]"
            >
              Sign In
            </button>
          </form>

          {/* Demo Credentials */}
          <div className="mt-8 bg-gray-50 border border-gray-200 rounded-lg p-5 w-full">
            <p className="text-sm text-[#4a5565] mb-3 font-['Arimo',_sans-serif] font-bold">
              Demo Credentials:
            </p>
            <ul className="text-[13px] text-[#6a7282] flex flex-col gap-2 font-['Arimo',_sans-serif]">
              <li><strong>Student:</strong> student@unc.edu.ph / student123</li>
              <li><strong>Dean (Dept. Head):</strong> dean.studentaffairs@unc.edu.ph / dean123</li>
              <li><strong>Dean (CS):</strong> dean.cs@unc.edu.ph / dean123</li>
              <li><strong>Venue Coord:</strong> coord.sportspalace@unc.edu.ph / coord123</li>
              <li><strong>Admin (GBMO):</strong> admin.gbmo@unc.edu.ph / admin123</li>
              <li><strong>Guest:</strong> guest@example.com / guest123</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Right Side - Image with Overlay */}
      <div className="hidden lg:flex relative w-1/2 justify-center items-center overflow-hidden bg-[#131315]">
        <img
          alt="UNC Campus"
          className="absolute inset-0 w-full h-full object-cover"
          src={imgUnsplashEVgsAbL51Rk}
        />
        <div className="absolute inset-0 bg-black/50"></div>
        {/* Text Overlay */}
        <div className="relative z-10 flex flex-col items-center justify-center p-8 text-center text-white max-w-2xl mx-auto">
          <h1 className="text-5xl lg:text-6xl font-['Averia_Serif_Libre',_sans-serif] mb-6 tracking-wide drop-shadow-lg text-white">
            F.R.E.A.S-UNC
          </h1>
          <p className="text-lg lg:text-xl font-['B612_Mono',_sans-serif] max-w-lg leading-relaxed drop-shadow-md text-gray-100">
            Facility Reservation and Event Approval System for the University of Nueva Caceres
          </p>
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
