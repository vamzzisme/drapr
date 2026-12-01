import { useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { backend } from "@/lib/backend";
import { pageSeo } from "@/lib/seo";

export const Route = createFileRoute("/auth")({
  head: () => {
    const seo = pageSeo("/auth");
    return {
      meta: [
        { title: "Sign in · Drapr" },
        {
          name: "description",
          content:
            "Create a Drapr account to keep your wardrobe, body shots and saved looks across every device.",
        },
        { property: "og:title", content: "Sign in · Drapr" },
        {
          property: "og:description",
          content: "Keep your digital wardrobe with you on every device.",
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...seo.meta,
      ],
      links: seo.links,
    };
  },
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    void backend.auth.getUser().then(({ data }) => {
      if (data.user) void navigate({ to: "/studio", replace: true });
    });
  }, [navigate]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await backend.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: name || null },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setSent(true);
          return;
        }
      } else {
        const { error } = await backend.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      await queryClient.invalidateQueries();
      toast.success("Welcome to Drapr");
      void navigate({ to: "/studio", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not sign you in");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    // Neon Auth sends Google back here; the effect above then moves on to the studio.
    const { error } = await backend.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth` },
    });
    if (error) {
      toast.error(error.message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-[1600px] gap-10 px-4 py-10 sm:px-8 sm:py-16 lg:gap-14 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="hidden lg:block">
        <p className="micro text-muted-foreground">Accounts</p>
        <h1 className="display mt-2 text-display-md leading-[0.95] tracking-tight">
          Claim your closet.
        </h1>
        <p className="copy mt-4 text-muted-foreground">
          Sign in to save your wardrobe across all your devices. The pieces you have already
          added in this browser will be saved to your account.
        </p>
      </div>

      <div className="border border-border p-5 sm:p-8">
        <h1 className="display mb-6 text-display-sm lg:hidden">Your closet, everywhere.</h1>
        <div className="flex gap-6 border-b border-border pb-4">
          {(["signin", "signup"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setMode(value);
                setSent(false);
              }}
              className={`micro border-b pb-1 transition-colors ${
                mode === value
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {value === "signin" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        {mode === "reset" ? (
          <ResetPassword
            email={email}
            setEmail={setEmail}
            onDone={() => {
              setMode("signin");
              void queryClient.invalidateQueries();
              void navigate({ to: "/studio", replace: true });
            }}
          />
        ) : sent ? (
          <div className="py-10">
            <h2 className="display text-display-sm">Check your inbox.</h2>
            <p className="copy mt-4 text-muted-foreground">
              We sent a confirmation link to {email}. Open it to finish creating your account.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 pt-6">
            {mode === "signup" ? (
              <div className="space-y-1.5">
                <Label className="micro" htmlFor="auth-name">Name</Label>
                <Input id="auth-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label className="micro" htmlFor="auth-email">Email</Label>
              <Input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="micro" htmlFor="auth-password">Password</Label>
              <Input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="micro w-full bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert disabled:opacity-40"
            >
              {busy ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
            </button>
            {mode === "signin" ? (
              <button
                type="button"
                onClick={() => setMode("reset")}
                className="micro w-full text-center text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Forgot password?
              </button>
            ) : null}
          </form>
        )}

        <div className="my-6 flex items-center gap-4">
          <span className="h-px flex-1 bg-border" />
          <span className="micro text-muted-foreground">or</span>
          <span className="h-px flex-1 bg-border" />
        </div>

        <button
          type="button"
          onClick={() => void google()}
          disabled={busy}
          className="micro inline-flex w-full items-center justify-center gap-2.5 border border-foreground px-6 py-3 ink-fill disabled:opacity-40"
        >
          <img src="/google.svg" alt="" aria-hidden="true" className="h-4 w-4 shrink-0" />
          Continue with Google
        </button>

        <p className="micro mt-4 text-center text-muted-foreground">
          By continuing you agree to the{" "}
          <Link to="/terms" className="underline underline-offset-4 hover:text-foreground">
            Terms
          </Link>{" "}
          and{" "}
          <Link to="/privacy" className="underline underline-offset-4 hover:text-foreground">
            Privacy policy
          </Link>
          .
        </p>

        <p className="copy-sm text-center text-muted-foreground">
          No account? Keep browsing. This device already has a private closet.
        </p>
      </div>
    </div>
  );
}

type OtpResult = Promise<{ error: { message?: string } | null }>;
type EmailOtpClient = {
  emailOtp: {
    sendVerificationOtp(input: { email: string; type: "forget-password" }): OtpResult;
    resetPassword(input: { email: string; otp: string; password: string }): OtpResult;
  };
};

/**
 * Password reset by emailed code. Codes work with Neon Auth's built-in sender,
 * and this is also how accounts moved from the old backend (whose passwords
 * could not be carried over) set a new password.
 */
function ResetPassword({
  email,
  setEmail,
  onDone,
}: {
  email: string;
  setEmail: (value: string) => void;
  onDone: () => void;
}) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      // The adapter's own Better Auth client carries the email-OTP plugin
      // (signInWithOtp uses it); its published type just leaves it out.
      const auth = backend.auth.getBetterAuthInstance() as unknown as EmailOtpClient;
      if (step === "email") {
        const { error } = await auth.emailOtp.sendVerificationOtp({ email, type: "forget-password" });
        if (error) throw new Error(error.message ?? "Could not send the code");
        toast.success(`We sent a code to ${email}`);
        setStep("code");
        return;
      }
      const { error } = await auth.emailOtp.resetPassword({ email, otp: code.trim(), password });
      if (error) throw new Error(error.message ?? "That code didn't work");
      const signIn = await backend.auth.signInWithPassword({ email, password });
      if (signIn.error) throw signIn.error;
      toast.success("Password set. Welcome back.");
      onDone();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reset your password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 pt-6">
      <p className="copy-sm text-muted-foreground">
        {step === "email"
          ? "Enter your email and we'll send you a code to set a new password."
          : `Enter the code we sent to ${email} and choose a new password.`}
      </p>
      <div className="space-y-1.5">
        <Label className="micro" htmlFor="reset-email">Email</Label>
        <Input
          id="reset-email"
          type="email"
          required
          readOnly={step === "code"}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
      </div>
      {step === "code" ? (
        <>
          <div className="space-y-1.5">
            <Label className="micro" htmlFor="reset-code">Code</Label>
            <Input
              id="reset-code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="micro" htmlFor="reset-password">New password</Label>
            <Input
              id="reset-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
            />
          </div>
        </>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="micro w-full bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert disabled:opacity-40"
      >
        {busy ? "One moment…" : step === "email" ? "Send code" : "Set password"}
      </button>
    </form>
  );
}
