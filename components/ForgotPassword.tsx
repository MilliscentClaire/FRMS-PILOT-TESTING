import { useState } from "react";
import { X, Mail, ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

interface ForgotPasswordProps {
  isOpen: boolean;
  onClose: () => void;
  onShowResetPage?: () => void;
}

export function ForgotPassword({
  isOpen,
  onClose,
  onShowResetPage,
}: ForgotPasswordProps) {
  const [email, setEmail] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    // Simulate API call
    setTimeout(() => {
      setIsLoading(false);
      setIsSubmitted(true);
      toast.success("Password reset link sent successfully!");
    }, 1500);
  };

  const handleClose = () => {
    setEmail("");
    setIsSubmitted(false);
    onClose();
  };

  const handleBackToLogin = () => {
    handleClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="forgot-password-title"
    >
      <div
        className="relative bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#C41E3A] to-[#A01830] px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <h2 id="forgot-password-title" className="text-xl">
              {isSubmitted ? "Check Your Email" : "Reset Password"}
            </h2>
            <button
              onClick={handleClose}
              className="p-2 hover:bg-white/20 rounded-lg transition-colors"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          {!isSubmitted ? (
            // Request Form
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <Mail className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-sm text-gray-700">
                    Enter your registered email address and we'll send you a
                    link to reset your password.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="reset-email"
                  className="block text-sm text-gray-700"
                >
                  Email Address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your.email@unc.edu.ph"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C41E3A] focus:border-transparent transition-all"
                  required
                  autoFocus
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 px-4 py-3 bg-[#C41E3A] hover:bg-[#A01830] text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Sending...
                    </>
                  ) : (
                    "Send Reset Link"
                  )}
                </button>
              </div>
            </form>
          ) : (
            // Success State
            <div className="space-y-5">
              <div className="flex flex-col items-center text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8 text-green-600" />
                </div>

                <div className="space-y-2">
                  <h3 className="text-lg text-gray-900">
                    Email Sent Successfully!
                  </h3>
                  <p className="text-sm text-gray-600">
                    We've sent a password reset link to:
                  </p>
                  <p className="text-sm text-[#C41E3A]">{email}</p>
                </div>

                <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg w-full">
                  <p className="text-xs text-gray-700 text-left">
                    <strong>Important:</strong> The reset link will expire in 24
                    hours. If you don't see the email, please check your spam
                    folder.
                  </p>
                </div>

                {onShowResetPage && (
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg w-full">
                    <p className="text-xs text-gray-600 text-center mb-2">
                      Demo: Click the link below to simulate accessing the reset
                      password page
                    </p>
                    <button
                      onClick={() => {
                        onShowResetPage();
                        handleClose();
                      }}
                      className="w-full px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg transition-colors"
                    >
                      Open Reset Password Page (Demo)
                    </button>
                  </div>
                )}
              </div>

              <button
                onClick={handleBackToLogin}
                className="w-full px-4 py-3 bg-[#C41E3A] hover:bg-[#A01830] text-white rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Login
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
