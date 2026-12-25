import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  Shield,
  Mail,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { BackgroundGradient } from "../components/ui/background-gradient";
import {
  MouseFollowerBackground,
  PrimaryButton,
  PremiumInput,
  TextAccent,
  FloatingElement,
} from "../components/ui/aceternity";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { login, isAuthenticated, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Redirect if already authenticated
  const from = location.state?.from?.pathname || "/";

  const [isOutage, setIsOutage] = useState(false);

  const attemptLogin = async () => {
    setError("");
    setIsOutage(false);

    if (!email.trim()) {
      setError("Email is required");
      return;
    }
    if (!password.trim()) {
      setError("Password is required");
      return;
    }

    setIsLoading(true);

    try {
      const result = await login(email, password);
      if (result.success) {
        // Use a small delay to ensure state is fully propagated
        setTimeout(() => {
          navigate(from, { replace: true });
        }, 100);
      } else if (result.status === 503) {
        setIsOutage(true);
        setError("Login service is temporarily unavailable. Please try again.");
      } else if (result.status === 401) {
        setIsOutage(false);
        setError(
          result.error ||
            "Invalid credentials. Please check your email and password."
        );
      } else {
        setIsOutage(false);
        setError(
          result.error || "Unable to sign in right now. Please try again."
        );
      }
    } catch (err) {
      const status = err.response?.status;
      if (status === 503) {
        setIsOutage(true);
        setError("Login service is temporarily unavailable. Please try again.");
      } else if (status === 401) {
        setIsOutage(false);
        setError(
          err.response?.data?.error ||
            err.response?.data?.message ||
            "Invalid credentials. Please check your email and password."
        );
      } else {
        setIsOutage(false);
        setError("An unexpected error occurred. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await attemptLogin();
  };

  // Show loading while auth context is initializing
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-border border-t-[rgb(var(--accent-rgb))] rounded-full animate-spin" />
          <span className="text-sm text-muted-foreground">Loading...</span>
        </div>
      </div>
    );
  }

  // If already authenticated, redirect
  if (isAuthenticated) {
    navigate(from, { replace: true });
    return null;
  }

  return (
    <div className="flex items-center justify-center min-h-screen relative">
      {/* Mouse Follower Background - Only on Login */}
      <MouseFollowerBackground />

      {/* Login Card with Animated Gradient Border */}
      <BackgroundGradient containerClassName="w-full max-w-md z-10 m-4">
        <div className="bg-card rounded-3xl p-10 border border-border">
          {/* Header Section */}
          <div className="text-center space-y-6 mb-10">
            {/* Icon */}
            <FloatingElement className="flex justify-center">
              <div className="relative">
                <div className="icon-box icon-box-lg">
                  <Shield className="h-10 w-10" />
                </div>
                {/* Subtle glow */}
                <div className="absolute inset-0 rounded-2xl bg-[rgba(var(--accent-rgb),0.2)] blur-2xl opacity-50" />
              </div>
            </FloatingElement>

            {/* Title */}
            <div className="space-y-3">
              <h1 className="text-3xl font-bold text-foreground">
                Welcome <TextAccent bold>Back</TextAccent>
              </h1>
              <p className="text-muted-foreground">
                Sign in to your admin account
              </p>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email Field */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Mail className="h-4 w-4" />
                Email Address
              </label>
              <PremiumInput
                type="email"
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                autoFocus
              />
            </div>

            {/* Password Field */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Lock className="h-4 w-4" />
                Password
              </label>
              <div className="relative">
                <PremiumInput
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1 rounded-lg hover:bg-secondary z-10"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="flex items-center justify-between gap-3 p-4 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-sm fade-in">
                <div className="flex items-center gap-3">
                  <AlertCircle className="h-5 w-5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
                {isOutage && (
                  <button
                    type="button"
                    onClick={attemptLogin}
                    disabled={isLoading}
                    className="px-3 py-1 rounded-lg bg-destructive/20 hover:bg-destructive/30 text-destructive text-xs font-medium transition-colors disabled:opacity-50"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {/* Submit Button */}
            <PrimaryButton
              type="submit"
              disabled={isLoading}
              className="w-full h-14 text-base"
            >
              {isLoading ? (
                <>
                  <div className="relative w-5 h-5">
                    <div className="absolute inset-0 rounded-full border-2 border-white/30" />
                    <div className="absolute inset-0 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  </div>
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <span>Access Dashboard</span>
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </PrimaryButton>
          </form>

          {/* Divider */}
          <div className="divider my-8" />

          {/* Footer Info */}
          <div className="text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              Secure admin access for <TextAccent bold>ResoEvents</TextAccent>{" "}
              platform
            </p>
            <div className="flex items-center justify-center gap-6 text-xs text-muted-foreground/60">
              <div className="flex items-center gap-1.5">
                <Lock className="h-3 w-3" />
                <span>256-bit SSL</span>
              </div>
              <div className="w-1 h-1 rounded-full bg-muted-foreground/30" />
              <div className="flex items-center gap-1.5">
                <Shield className="h-3 w-3" />
                <span>Encrypted</span>
              </div>
            </div>
          </div>
        </div>
      </BackgroundGradient>
    </div>
  );
};

export default Login;
