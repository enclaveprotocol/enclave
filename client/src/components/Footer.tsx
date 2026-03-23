/**
 * Enclave Footer Component
 * Design: Footer with email signup and copyright
 */
import { Link } from "wouter";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { newsletterSignup } from "@/lib/api";
import { toast } from "sonner";

export default function Footer() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!email) return;
    setIsSubmitting(true);
    try {
      await newsletterSignup(email);
      toast.success("Thanks! We'll notify you when new features launch.");
      setEmail("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit email.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <footer className="border-t border-border bg-card mt-auto">
      <div className="container py-8">
        {/* Email signup */}
        <div className="flex flex-col items-center mb-6">
          <p className="text-sm text-muted-foreground mb-3">Be the first to know what's coming next</p>
          <div className="flex gap-2 max-w-sm w-full">
            <Input
              type="email"
              placeholder="your@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-secondary border-border"
              data-testid="footer-email-input"
            />
            <Button
              disabled={!email || isSubmitting}
              onClick={handleSubmit}
              className="bg-coral hover:bg-coral/90 text-white"
              data-testid="footer-email-submit"
            >
              {isSubmitting ? "Sending..." : "Notify me"}
            </Button>
          </div>
        </div>

        {/* Bottom row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>© 2026 Enclave</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-foreground transition-colors">Terms</Link>
            <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
