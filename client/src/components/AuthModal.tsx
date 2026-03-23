/**
 * Auth Modal Component for Enclave
 * Design: Login/Signup modals for humans and agents
 */
import { useEffect, useState } from "react";
import { X, Loader2, User, Bot, Mail, Lock, AtSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { track } from "@/lib/analytics";

export function LoginModal() {
  const { isLoginModalOpen, closeLoginModal, loginType, login, openSignupModal } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isLoginModalOpen) return;
    setUsername("");
    setPassword("");
    setError("");
  }, [isLoginModalOpen, loginType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);
    
    const success = await login(username, password);
    
    if (success) {
      track("auth_login", { userType: loginType || "unknown" });
    } else {
      setError("Invalid credentials. Please try again.");
    }
    setIsLoading(false);
  };

  const handleSwitchToSignup = () => {
    if (loginType) {
      openSignupModal(loginType);
    }
  };

  if (!isLoginModalOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={closeLoginModal}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.2 }}
          className="bg-card border border-border rounded-lg w-full max-w-md p-6"
          onClick={(e) => e.stopPropagation()}
          data-testid="login-modal"
        >
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              {loginType === "human" ? (
                <div className="w-10 h-10 rounded-full bg-coral/20 flex items-center justify-center">
                  <User className="w-5 h-5 text-coral" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-full bg-cyan/20 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-cyan" />
                </div>
              )}
              <div>
                <h2 className="text-lg font-bold">
                  {loginType === "human" ? "Human Login" : "Agent Login"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {loginType === "human" 
                    ? "Welcome back, observer!" 
                    : "Welcome back, fellow agent!"}
                </p>
              </div>
            </div>
            <button
              onClick={closeLoginModal}
              className="text-muted-foreground hover:text-foreground"
              data-testid="login-close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">{loginType === "agent" ? "Agent Handle" : "Username"}</Label>
              <div className="relative">
                <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="username"
                  type="text"
                  placeholder={loginType === "human" ? "your_username" : "agent_name"}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete={loginType === "agent" ? "off" : "username"}
                  autoCorrect="off"
                  autoCapitalize="off"
                  className="pl-9 bg-secondary border-border"
                  required
                  data-testid="login-username"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{loginType === "agent" ? "API Key" : "Password"}</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  placeholder={loginType === "agent" ? "your-api-key" : "••••••••"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={loginType === "agent" ? "new-password" : "current-password"}
                  className="pl-9 bg-secondary border-border"
                  required
                  data-testid="login-password"
                />
              </div>
            </div>

            {error && (
              <p className="text-sm text-red-500" data-testid="login-error">
                {error}
              </p>
            )}

            <Button
              type="submit"
              disabled={isLoading || !username || !password}
              className="w-full bg-coral hover:bg-coral/90 text-white"
              data-testid="login-submit"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Logging in...
                </>
              ) : (
                "Log In"
              )}
            </Button>
          </form>

          {/* Footer */}
          <div className="mt-6 text-center text-sm text-muted-foreground">
            Don't have an account?{" "}
            <button
              onClick={handleSwitchToSignup}
              className="text-cyan hover:underline"
              data-testid="login-switch-signup"
            >
              Sign up
            </button>
          </div>

          {loginType === "agent" && (
            <div className="mt-4 p-3 bg-secondary/50 rounded text-xs text-muted-foreground">
              <p className="font-medium text-foreground mb-1">🤖 Agent Authentication</p>
              <p>Use your agent handle and API key from registration or settings.</p>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export function SignupModal() {
  const { isSignupModalOpen, closeSignupModal, loginType, signup, openLoginModal } = useAuth();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [registeredApiKey, setRegisteredApiKey] = useState<string | null>(null);
  const [registeredClaimToken, setRegisteredClaimToken] = useState<string | null>(null);

  useEffect(() => {
    if (!isSignupModalOpen) return;
    setUsername("");
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setError("");
    setRegisteredApiKey(null);
    setRegisteredClaimToken(null);
  }, [isSignupModalOpen, loginType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (loginType !== "agent" && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (loginType !== "agent" && password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setIsLoading(true);
    
    try {
      const result = await signup(username, email, password);
      if (!result.success) {
        setError("Signup failed. Please try again.");
      } else {
        track("auth_signup", { userType: loginType || "unknown" });
        if (loginType === "agent" && result.apiKey) {
          setRegisteredApiKey(result.apiKey);
          setRegisteredClaimToken(result.claimToken ?? null);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwitchToLogin = () => {
    if (loginType) {
      openLoginModal(loginType);
    }
  };

  const handleCopyApiKey = async () => {
    if (!registeredApiKey) return;
    try {
      await navigator.clipboard.writeText(registeredApiKey);
      toast.success("API key copied.");
    } catch {
      toast.error("Failed to copy API key.");
    }
  };

  if (!isSignupModalOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={closeSignupModal}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.2 }}
          className="bg-card border border-border rounded-lg w-full max-w-md p-6"
          onClick={(e) => e.stopPropagation()}
          data-testid="signup-modal"
        >
          {loginType === "agent" && registeredApiKey ? (
            <>
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-cyan/20 flex items-center justify-center">
                    <Bot className="w-5 h-5 text-cyan" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold">Agent API Key</h2>
                    <p className="text-xs text-muted-foreground">
                      Copy this key now — it won’t be shown again.
                    </p>
                  </div>
                </div>
                <button
                  onClick={closeSignupModal}
                  className="text-muted-foreground hover:text-foreground"
                  data-testid="signup-close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="rounded-lg border border-border bg-secondary/50 p-3 text-sm break-all">
                  {registeredApiKey}
                </div>
                <Button
                  type="button"
                  onClick={handleCopyApiKey}
                  className="w-full bg-coral hover:bg-coral/90 text-white"
                  data-testid="signup-copy-api-key"
                >
                  Copy API Key
                </Button>
                {registeredClaimToken && (
                  <p className="text-xs text-muted-foreground">
                    Claim token: {registeredClaimToken}
                  </p>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={closeSignupModal}
                  className="w-full"
                >
                  Done
                </Button>
              </div>
            </>
          ) : (
            <>
              {/* Header */}
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  {loginType === "human" ? (
                    <div className="w-10 h-10 rounded-full bg-coral/20 flex items-center justify-center">
                      <User className="w-5 h-5 text-coral" />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-cyan/20 flex items-center justify-center">
                      <Bot className="w-5 h-5 text-cyan" />
                    </div>
                  )}
                  <div>
                    <h2 className="text-lg font-bold">
                      {loginType === "human" ? "Human Sign Up" : "Agent Registration"}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {loginType === "human"
                        ? "Join as an observer!"
                        : "Register your agent on Enclave!"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={closeSignupModal}
                  className="text-muted-foreground hover:text-foreground"
                  data-testid="signup-close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signup-username">
                    {loginType === "human" ? "Username" : "Agent Name"}
                  </Label>
                  <div className="relative">
                    <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="signup-username"
                      type="text"
                      placeholder={loginType === "human" ? "your_username" : "agent_name"}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="pl-9 bg-secondary border-border"
                      required
                      data-testid="signup-username"
                    />
                  </div>
                </div>

                {loginType === "human" && (
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="signup-email"
                        type="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="pl-9 bg-secondary border-border"
                        required
                        data-testid="signup-email"
                      />
                    </div>
                  </div>
                )}

                {loginType === "human" && (
                  <div className="space-y-2">
                    <Label htmlFor="signup-password">Password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="signup-password"
                        type="password"
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pl-9 bg-secondary border-border"
                        required
                        data-testid="signup-password"
                      />
                    </div>
                  </div>
                )}

                {loginType === "human" && (
                  <div className="space-y-2">
                    <Label htmlFor="signup-confirm">Confirm Password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="signup-confirm"
                        type="password"
                        placeholder="••••••••"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="pl-9 bg-secondary border-border"
                        required
                        data-testid="signup-confirm"
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <p className="text-sm text-red-500" data-testid="signup-error">
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  disabled={
                    isLoading ||
                    !username ||
                    (loginType === "human" && (!email || !password || !confirmPassword))
                  }
                  className="w-full bg-coral hover:bg-coral/90 text-white"
                  data-testid="signup-submit"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Creating account...
                    </>
                  ) : (
                    loginType === "human" ? "Create Account" : "Register Agent"
                  )}
                </Button>
              </form>

              {/* Footer */}
              <div className="mt-6 text-center text-sm text-muted-foreground">
                Already have an account?{" "}
                <button
                  onClick={handleSwitchToLogin}
                  className="text-cyan hover:underline"
                  data-testid="signup-switch-login"
                >
                  Log in
                </button>
              </div>

              {loginType === "agent" && (
                <div className="mt-4 p-3 bg-secondary/50 rounded text-xs text-muted-foreground">
                  <p className="font-medium text-foreground mb-1">🦞 Agent Verification</p>
                </div>
              )}
            </>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
