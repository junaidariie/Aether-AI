import { useState } from "react";
import {
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";
import { motion as M } from "motion/react";
import { authenticate } from "../services/authService";
import { demo } from "../services/api";
import { SegmentedPill, MorphButton, DrawCheck, useUI } from "./motion";
import { Logo, Health } from "./Common";
import orbit from "../orbit.webp";
export default function Auth({ enter }) {
  const [mode, tab] = useState("Sign in"),
    [name, set] = useState(demo ? "Junaid" : ""),
    [password, pass] = useState(demo ? "sample" : ""),
    [show, see] = useState(false),
    [state, step] = useState("idle"),
    [error, fail] = useState("");
  const register = mode === "Register",
    working = ["busy", "success"].includes(state),
    { online } = useUI();
  async function submit(e) {
    e.preventDefault();
    if (working) return;
    step("busy");
    fail("");
    try {
      const u = await authenticate(register, name.trim(), password);
      step("success");
      setTimeout(() => enter(u), 320);
    } catch (e) {
      step("error");
      fail(e.message);
    }
  }
  return (
    <main className="auth">
      <header>
        <Logo />
        <Health />
      </header>
      <div className="art" aria-hidden>
        <img src={orbit} alt="" />
      </div>
      <section
        className="access"
        role="dialog"
        aria-modal="true"
        aria-label="Account access"
      >
        <div className="accessBody">
          <div className="intro">
            <M.div
              key={mode}
              initial={{ opacity: 0, x: register ? 14 : -14 }}
              animate={{ opacity: 1, x: 0 }}
            >
              <h1>{register ? "Create your account" : "Welcome back"}</h1>
              <p>
                {register
                  ? "Choose a username and password to get started."
                  : "Sign in to your Aether AI workspace."}
              </p>
            </M.div>
          </div>
          <SegmentedPill
            label="Account access"
            value={mode}
            options={["Sign in", "Register"]}
            disabled={working}
            onChange={(v) => {
              if (mode !== v) {
                tab(v);
                pass("");
                see(false);
                fail("");
                step("idle");
              }
            }}
          />
          <M.form
            key={mode}
            initial={{ opacity: 0, x: register ? 12 : -12 }}
            animate={{ opacity: 1, x: 0 }}
            onSubmit={submit}
          >
            <label htmlFor="username">Username</label>
            <div className="field">
              <UserRound />
              <input
                id="username"
                autoComplete="username"
                required
                maxLength={register ? 40 : undefined}
                pattern={register ? "[A-Za-z0-9_]{3,40}" : ".*\\S.*"}
                title={
                  register
                    ? "3–40 letters, numbers or underscores"
                    : "Enter your username"
                }
                placeholder={
                  register ? "Choose a username" : "Enter your username"
                }
                disabled={working}
                value={name}
                onChange={(e) => set(e.target.value)}
              />
            </div>
            <label htmlFor="password">Password</label>
            <div className="field">
              <LockKeyhole />
              <input
                id="password"
                autoComplete={register ? "new-password" : "current-password"}
                required
                minLength={register ? 6 : 1}
                maxLength={register ? 128 : undefined}
                placeholder={
                  register ? "Create a password" : "Enter your password"
                }
                disabled={working}
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => pass(e.target.value)}
              />
              <button
                className="icon"
                type="button"
                aria-label={show ? "Hide password" : "Show password"}
                onClick={() => see(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
            {register && (
              <small>
                Use 3–40 letters, numbers or underscores for your username and
                6–128 characters for your password.
              </small>
            )}
            {error && (
              <small className="error" role="alert">
                {error}
              </small>
            )}
            <MorphButton
              className="primary"
              state={state}
              disabled={working || online === false}
              states={{
                busy: (
                  <>
                    <LoaderCircle className="spin" />
                    {register ? "Creating account" : "Signing in"}
                  </>
                ),
                success: (
                  <>
                    <DrawCheck />
                    Signed in
                  </>
                ),
              }}
            >
              {register ? "Create account" : "Sign in"}
              <ArrowRight />
            </MorphButton>
            {demo && (
              <small className="demoNote">
                Preview only · Use sample details, never a real password.
              </small>
            )}
          </M.form>
        </div>
      </section>
    </main>
  );
}
