"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

const copy = {
  login: {
    title: "Welcome back",
    description: "Sign in to manage your Kigali property listings.",
    endpoint: "/api/admin/login",
    submit: "Sign in",
  },
  signup: {
    title: "Create your admin account",
    description: "Set up the first administrator for HouseInKigali.",
    endpoint: "/api/admin/signup",
    submit: "Create account",
  },
  forgot: {
    title: "Recover your password",
    description: "Enter the email for your admin account and we’ll send a one-time reset link.",
    endpoint: "/api/admin/forgot-password",
    submit: "Send recovery link",
  },
  reset: {
    title: "Choose a new password",
    description: "Use at least 12 characters. Recovery links are valid for one hour.",
    endpoint: "/api/admin/reset-password",
    submit: "Update password",
  },
};

export default function AdminAccessForm({ mode }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const config = copy[mode];

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    setError("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    if (mode === "reset") {
      payload.token = new URLSearchParams(window.location.search).get("token") || "";
    }
    if (mode === "signup" || mode === "reset") {
      if (String(payload.password).length < 12) {
        setError("Use a password with at least 12 characters.");
        return;
      }
    }

    try {
      const response = await fetch(config.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Something went wrong. Please try again.");
      if (mode === "login" || mode === "signup") {
        localStorage.setItem("admin_token", result.token);
        router.replace("/admin");
        return;
      }
      if (mode === "reset") {
        form.reset();
        setMessage("Password updated. You can now sign in.");
        return;
      }
      setMessage(result.message || "If that email belongs to an admin, a recovery link will be sent.");
    } catch (cause) {
      setError(cause.message || "Something went wrong. Please try again.");
    }
  }

  return (
    <div className="access-page">
      <Link href="/" className="access-home">← Back to HouseInKigali</Link>
      <section className="access-card">
        <Link className="brand access-brand" href="/">
          <span>HOUSE<span>IN</span>KIGALI</span>
        </Link>
        <p className="eyebrow eyebrow-dark">Property desk</p>
        <h1>{config.title}</h1>
        <p className="access-description">{config.description}</p>
        <form className="admin-form" onSubmit={submit}>
          {mode === "signup" && (
            <label>
              Your name
              <input name="name" autoComplete="name" required />
            </label>
          )}
          {(mode === "login" || mode === "signup" || mode === "forgot") && (
            <label>
              Email address
              <input name="email" type="email" autoComplete="email" required />
            </label>
          )}
          {(mode === "login" || mode === "signup" || mode === "reset") && (
            <label>
              {mode === "login" ? "Password" : "New password"}
              <input
                name="password"
                type="password"
                minLength={mode === "login" ? undefined : 12}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
              />
            </label>
          )}
          <button className="button button-dark button-full" type="submit">{config.submit}</button>
          {message && <p className="form-success" role="status">{message}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
        </form>
        <div className="access-links">
          {mode === "login" && (
            <>
              <Link href="/admin/forgot-password">Forgot your password?</Link>
              <Link href="/admin/signup">First-time setup</Link>
            </>
          )}
          {mode !== "login" && mode !== "reset" && <Link href="/admin/login">Back to sign in</Link>}
          {mode === "reset" && <Link href="/admin/forgot-password">Request another reset link</Link>}
        </div>
      </section>
    </div>
  );
}
